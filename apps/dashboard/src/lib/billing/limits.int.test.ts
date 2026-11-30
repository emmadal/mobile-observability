import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { alertRules, invitation, organization, projects } from '@/db/schema';
import { createAlertRule } from '@/features/alerts/service';
import { createProject } from '@/features/projects/service';
import { auth } from '@/lib/auth/server';
import { db, resetDatabase } from '../../../test/fixtures';
import { PlanLimitError } from './limits';

const signUp = (email: string) =>
  auth.api.signUpEmail({
    body: { name: email, email, password: 'correct horse battery' },
    asResponse: true,
  }) as unknown as Promise<Response>;

const sessionHeaders = (response: Response) =>
  new Headers({
    cookie: response.headers
      .getSetCookie()
      .map((value) => value.split(';')[0])
      .join('; '),
  });

/** The first account owns the workspace (invite-only flow, as in auth tests). */
async function setUpOwner() {
  const response = await signUp('owner@example.com');
  const headers = sessionHeaders(response);
  const { user } = (await response.json()) as { user: { id: string } };
  const org = await auth.api.createOrganization({
    body: { name: 'Acme Inc', slug: 'acme-inc' },
    headers,
  });
  if (!org) throw new Error('organization was not created');
  return { headers, organizationId: org.id, userId: user.id };
}

const setPlan = (organizationId: string, plan: 'free' | 'starter' | 'enterprise') =>
  db.update(organization).set({ planOverride: plan }).where(eq(organization.id, organizationId));

beforeEach(async () => {
  await resetDatabase();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('plan limits (AC-17, AC-21)', () => {
  it('refuses a second project on Free and writes nothing', async () => {
    vi.stubEnv('BILLING_ENABLED', 'true');
    const owner = await setUpOwner();
    await createProject({
      organizationId: owner.organizationId,
      userId: owner.userId,
      name: 'One',
    });
    await expect(
      createProject({ organizationId: owner.organizationId, userId: owner.userId, name: 'Two' }),
    ).rejects.toBeInstanceOf(PlanLimitError);
    expect(await db.select().from(projects)).toHaveLength(1);
  });

  it('allows three projects on Starter', async () => {
    vi.stubEnv('BILLING_ENABLED', 'true');
    const owner = await setUpOwner();
    await setPlan(owner.organizationId, 'starter');
    for (const name of ['One', 'Two', 'Three']) {
      await createProject({ organizationId: owner.organizationId, userId: owner.userId, name });
    }
    await expect(
      createProject({ organizationId: owner.organizationId, userId: owner.userId, name: 'Four' }),
    ).rejects.toThrow(/3 projects/);
  });

  it('never limits a self-hosted instance', async () => {
    const owner = await setUpOwner();
    for (const name of ['One', 'Two', 'Three', 'Four']) {
      await createProject({ organizationId: owner.organizationId, userId: owner.userId, name });
    }
    expect(await db.select().from(projects)).toHaveLength(4);
  });

  it('counts pending invitations against the member limit', async () => {
    vi.stubEnv('BILLING_ENABLED', 'true');
    const owner = await setUpOwner();
    const invite = (email: string) =>
      auth.api.createInvitation({
        body: { email, role: 'member', organizationId: owner.organizationId, resend: true },
        headers: owner.headers,
      });

    // Free: the owner is the only member.
    await expect(invite('one@example.com')).rejects.toMatchObject({ statusCode: 403 });
    expect(await db.select().from(invitation)).toHaveLength(0);

    // Starter: 5 members = owner + 4 invitations; renewing one is not a new seat.
    await setPlan(owner.organizationId, 'starter');
    for (const email of ['a@example.com', 'b@example.com', 'c@example.com', 'd@example.com']) {
      await invite(email);
    }
    await expect(invite('a@example.com')).resolves.toBeTruthy();
    await expect(invite('e@example.com')).rejects.toMatchObject({ statusCode: 403 });
  });

  it('refuses alert rules on Free and caps them at 3 on Starter', async () => {
    vi.stubEnv('BILLING_ENABLED', 'true');
    const owner = await setUpOwner();
    const project = await createProject({
      organizationId: owner.organizationId,
      userId: owner.userId,
      name: 'App',
    });
    const rule = {
      organizationId: owner.organizationId,
      projectId: project.id,
      metric: 'crash_free_rate' as const,
      window: '1h' as const,
      threshold: 0.99,
    };
    await expect(createAlertRule(rule)).rejects.toBeInstanceOf(PlanLimitError);

    await setPlan(owner.organizationId, 'starter');
    for (let index = 0; index < 3; index += 1) await createAlertRule(rule);
    await expect(createAlertRule(rule)).rejects.toBeInstanceOf(PlanLimitError);
    expect(await db.select().from(alertRules)).toHaveLength(3);
  });
});
