import { HEADERS } from '@mobile-observability/protocol';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { requests, usageCounters } from '@/db/schema';
import { PLANS } from '@/lib/billing/plans';
import {
  createTestProject,
  db,
  envelope,
  ingestRequest,
  resetDatabase,
  type TestProject,
} from '../../../test/fixtures';
import { handleConfig } from './handle-config';
import { handleEnvelope } from './handle-envelope';
import { periodOf } from './quota';
import { RateLimiter } from './rate-limit';

const FREE_QUOTA = PLANS.free.limits.monthlyItems;
const NOV_15 = Date.UTC(2026, 10, 15, 12);
const DEC_01 = Date.UTC(2026, 11, 1, 0, 0, 1);

let project: TestProject;

beforeEach(async () => {
  await resetDatabase();
  project = await createTestProject();
  vi.stubEnv('BILLING_ENABLED', 'true'); // Free plan: 10k items a month
});

afterEach(() => {
  vi.unstubAllEnvs();
});

const request = (eventId: string, timestamp: number) => ({
  type: 'request' as const,
  eventId,
  timestamp,
  method: 'GET',
  host: 'api.example.com',
  path: '/ping',
  statusCode: 200,
  durationMs: 10,
});

const send = (eventIds: string[], at = NOV_15) =>
  handleEnvelope(
    ingestRequest(
      project.ingestKey,
      envelope(
        eventIds.map((id) => request(id, at)),
        { sentAt: at },
      ),
    ),
    db,
    { limiter: new RateLimiter(10_000, 10_000), now: () => at },
  );

const seedUsage = (items: number, at = NOV_15) =>
  db
    .insert(usageCounters)
    .values({ organizationId: project.organizationId, period: periodOf(at), items });

const config = (at = NOV_15) =>
  handleConfig(
    new Request('http://localhost/api/v1/config', {
      headers: { [HEADERS.apiKey]: project.ingestKey },
    }),
    db,
    { now: () => at },
  ).then((response) => response.json() as Promise<{ enabled: boolean }>);

const storedCount = async () => (await db.select({ id: requests.eventId }).from(requests)).length;

describe('monthly item quota (AC-18)', () => {
  it('uses the first day of the UTC month as the period', () => {
    expect(periodOf(NOV_15)).toBe('2026-11-01');
    expect(periodOf(Date.UTC(2026, 10, 30, 23, 59, 59))).toBe('2026-11-01');
    expect(periodOf(DEC_01)).toBe('2026-12-01');
  });

  it('counts accepted items per organization and month', async () => {
    await send(['a', 'b', 'c']);
    const [row] = await db.select().from(usageCounters);
    expect(row).toMatchObject({ period: '2026-11-01', items: 3 });
  });

  it('admits the envelope that crosses the quota, then drops and switches the SDK off', async () => {
    await seedUsage(FREE_QUOTA - 1);
    expect((await send(['under-1', 'under-2'])).status).toBe(202);
    expect(await storedCount()).toBe(2);

    const over = await send(['over']);
    expect(over.status).toBe(202);
    expect(over.headers.get('x-mobs-quota')).toBe('exceeded');
    expect(await over.json()).toMatchObject({ accepted: 0, dropped: 1 });
    expect(await storedCount()).toBe(2);
    expect((await config()).enabled).toBe(false);
  });

  it('resets with the next UTC month', async () => {
    await seedUsage(FREE_QUOTA);
    expect((await send(['november'])).headers.get('x-mobs-quota')).toBe('exceeded');
    expect((await config(DEC_01)).enabled).toBe(true);
    expect((await send(['december'], DEC_01)).headers.get('x-mobs-quota')).toBeNull();
    expect(await storedCount()).toBe(1);
  });

  it('overshoots by at most one envelope under parallel ingest', async () => {
    await seedUsage(FREE_QUOTA - 10);
    const ids = Array.from({ length: 30 }, (_, index) => `parallel-${index}`);
    await Promise.all(ids.map((id) => send([id])));
    expect(await storedCount()).toBe(10);
    const [row] = await db
      .select({ items: usageCounters.items })
      .from(usageCounters)
      .where(eq(usageCounters.organizationId, project.organizationId));
    expect(row?.items).toBe(FREE_QUOTA);
  });

  it('neither counts nor limits on a self-hosted instance', async () => {
    vi.stubEnv('BILLING_ENABLED', '');
    await send(['self-hosted']);
    expect(await db.select().from(usageCounters)).toHaveLength(0);
    expect((await config()).enabled).toBe(true);
  });
});
