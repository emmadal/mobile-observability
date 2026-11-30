import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { member, organization, projects, requests, user } from '@/db/schema';
import { handleEnvelope } from '@/server/ingest/handle-envelope';
import { RateLimiter } from '@/server/ingest/rate-limit';
import { clearKeyCache } from '@/server/keys/resolve';
import {
  createTestProject,
  db,
  envelope,
  ingestRequest,
  resetDatabase,
  type TestProject,
} from '../../../test/fixtures';
import { handleRetention } from './handle-retention';
import { purgeExpired } from './purge';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 10, 30, 3);

let project: TestProject;

beforeEach(async () => {
  await resetDatabase();
  project = await createTestProject();
  // Ingest accepts anything up to 120 days old while seeding.
  await db.update(projects).set({ retentionDays: 120 }).where(eq(projects.id, project.projectId));
  clearKeyCache();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

/** Seeds one request per age (in days), through the real ingest path. */
async function seedRequests(ages: number[]) {
  const items = ages.map((age) => ({
    type: 'request' as const,
    eventId: `r-${age}d`,
    timestamp: NOW - age * DAY,
    method: 'GET',
    host: 'api.example.com',
    path: '/ping',
    statusCode: 200,
    durationMs: 5,
  }));
  await handleEnvelope(ingestRequest(project.ingestKey, envelope(items, { sentAt: NOW })), db, {
    limiter: new RateLimiter(1_000, 1_000),
    now: () => NOW,
  });
}

const remaining = async () =>
  (await db.select({ id: requests.eventId }).from(requests)).map((row) => row.id).sort();

const setRetention = (days: number) =>
  db.update(projects).set({ retentionDays: days }).where(eq(projects.id, project.projectId));

describe('retention purge (AC-20)', () => {
  it('keeps data in dry-run mode and reports what it would delete', async () => {
    await seedRequests([6, 8]);
    vi.stubEnv('BILLING_ENABLED', 'true'); // Free: 7 days
    const report = await purgeExpired(db, { now: NOW, dryRun: true });
    expect(report.dryRun).toBe(true);
    expect(report.projects[0]).toMatchObject({ retentionDays: 7, rows: { requests: 1 } });
    expect(await remaining()).toEqual(['r-6d', 'r-8d']);
  });

  it('deletes data older than the Free plan retention', async () => {
    await seedRequests([6, 8]);
    vi.stubEnv('BILLING_ENABLED', 'true');
    await purgeExpired(db, { now: NOW, dryRun: false });
    expect(await remaining()).toEqual(['r-6d']);
  });

  it('applies the project retention when it is shorter than the plan', async () => {
    await seedRequests([2, 4]);
    vi.stubEnv('BILLING_ENABLED', 'true');
    await db
      .update(organization)
      .set({ planOverride: 'enterprise' })
      .where(eq(organization.id, project.organizationId));
    await setRetention(3);
    await purgeExpired(db, { now: NOW, dryRun: false });
    expect(await remaining()).toEqual(['r-2d']);
  });

  it('keeps the old retention during a downgrade grace period', async () => {
    await seedRequests([8, 40]);
    vi.stubEnv('BILLING_ENABLED', 'true');
    await db
      .update(organization)
      .set({ retentionGraceDays: 30, retentionGraceUntil: new Date(NOW + DAY) })
      .where(eq(organization.id, project.organizationId));
    await purgeExpired(db, { now: NOW, dryRun: false });
    expect(await remaining()).toEqual(['r-8d']);

    // Once the grace period is over, Free's 7 days apply.
    await purgeExpired(db, { now: NOW + 2 * DAY, dryRun: false });
    expect(await remaining()).toEqual([]);
  });

  it('uses each project retention on a self-hosted instance', async () => {
    await seedRequests([20, 40]);
    await setRetention(30);
    await purgeExpired(db, { now: NOW, dryRun: false });
    expect(await remaining()).toEqual(['r-20d']);
  });

  it('deletes in batches until nothing expired is left', async () => {
    await seedRequests([10, 11, 12, 13, 14]);
    await setRetention(5);
    const report = await purgeExpired(db, { now: NOW, dryRun: false, batchSize: 2 });
    expect(report.projects[0]?.rows.requests).toBe(5);
    expect(await remaining()).toEqual([]);
  });
});

describe('unverified account cleanup', () => {
  async function addUser(id: string, options: { verified: boolean; ageDays: number }) {
    const createdAt = new Date(NOW - options.ageDays * DAY);
    await db.insert(user).values({
      id,
      name: id,
      email: `${id}@example.com`,
      emailVerified: options.verified,
      createdAt,
      updatedAt: createdAt,
    });
  }

  it('deletes week-old unverified accounts without a membership under public sign-up', async () => {
    vi.stubEnv('PUBLIC_SIGNUP_ENABLED', 'true');
    await addUser('stale', { verified: false, ageDays: 8 });
    await addUser('fresh', { verified: false, ageDays: 2 });
    await addUser('verified', { verified: true, ageDays: 30 });
    await addUser('member', { verified: false, ageDays: 30 });
    await db.insert(member).values({
      id: 'm1',
      organizationId: project.organizationId,
      userId: 'member',
      role: 'member',
      createdAt: new Date(NOW),
    });

    const report = await purgeExpired(db, { now: NOW, dryRun: false });
    expect(report.unverifiedUsers).toBe(1);
    const ids = (await db.select({ id: user.id }).from(user)).map((row) => row.id).sort();
    expect(ids).toEqual(['fresh', 'member', 'verified']);
  });

  it('leaves accounts alone on an invite-only instance', async () => {
    await addUser('stale', { verified: false, ageDays: 8 });
    const report = await purgeExpired(db, { now: NOW, dryRun: false });
    expect(report.unverifiedUsers).toBe(0);
    expect(await db.select().from(user)).toHaveLength(1);
  });
});

describe('GET /api/cron/retention', () => {
  const call = (authorization?: string) =>
    handleRetention(
      new Request('http://localhost/api/cron/retention', {
        headers: authorization ? { authorization } : {},
      }),
      db,
    );

  it('rejects calls without the cron secret', async () => {
    vi.stubEnv('CRON_SECRET', 'a-cron-secret-of-32-characters!!');
    expect((await call()).status).toBe(401);
    expect((await call('Bearer wrong')).status).toBe(401);
  });

  it('refuses to run when no secret is configured', async () => {
    vi.stubEnv('CRON_SECRET', '');
    expect((await call('Bearer ')).status).toBe(401);
  });

  it('runs a dry run unless RETENTION_DELETE=true', async () => {
    vi.stubEnv('CRON_SECRET', 'a-cron-secret-of-32-characters!!');
    await seedRequests([40]);
    await setRetention(30);
    const response = await call('Bearer a-cron-secret-of-32-characters!!');
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ dryRun: true });
    expect(await remaining()).toEqual(['r-40d']);
  });
});
