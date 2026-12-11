import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { member, organization, user } from '@/db/schema';
import { createTestProject, db, resetDatabase } from '../../../test/fixtures';
import { FULL_ACCESS_ENTITLEMENTS, fullAccessEmails, getEntitlements } from './entitlements';
import { PLANS, SELF_HOSTED_FEATURES, SELF_HOSTED_LIMITS } from './plans';

/** Adds an account to the organization with this role, and returns its user id. */
async function addMember(
  organizationId: string,
  email: string,
  options: { role?: 'owner' | 'member'; verified?: boolean } = {},
): Promise<string> {
  const userId = randomUUID();
  await db.insert(user).values({
    id: userId,
    name: 'Someone',
    email,
    emailVerified: options.verified ?? true,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  await db.insert(member).values({
    id: randomUUID(),
    organizationId,
    userId,
    role: options.role ?? 'owner',
    createdAt: new Date(),
  });
  return userId;
}

/**
 * Adds the account as the workspace's creator, which is what full access
 * requires (an account merely invited in as owner unlocks nothing).
 */
async function makeCreator(
  organizationId: string,
  email: string,
  options: { verified?: boolean } = {},
): Promise<void> {
  const userId = await addMember(organizationId, email, options);
  await db
    .update(organization)
    .set({ createdBy: userId })
    .where(eq(organization.id, organizationId));
}

beforeEach(async () => {
  await resetDatabase();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('getEntitlements', () => {
  it('is unlimited with every feature when billing is off (self-hosted, AC-22)', async () => {
    const { organizationId } = await createTestProject();
    const entitlements = await getEntitlements(organizationId);
    expect(entitlements).toMatchObject({
      planId: null,
      source: 'self-hosted',
      limits: SELF_HOSTED_LIMITS,
      features: { fullRequestDetails: true, releases: true },
    });
  });

  it('falls back to Free when billing is on and nothing else applies', async () => {
    vi.stubEnv('BILLING_ENABLED', 'true');
    const { organizationId } = await createTestProject();
    const entitlements = await getEntitlements(organizationId);
    expect(entitlements).toMatchObject({ planId: 'free', source: 'default' });
    expect(entitlements.limits).toEqual(PLANS.free.limits);
  });

  it('applies a plan override (comped workspace)', async () => {
    vi.stubEnv('BILLING_ENABLED', 'true');
    const { organizationId } = await createTestProject();
    await db
      .update(organization)
      .set({ planOverride: 'enterprise' })
      .where(eq(organization.id, organizationId));
    const entitlements = await getEntitlements(organizationId);
    expect(entitlements).toMatchObject({ planId: 'enterprise', source: 'override' });
    expect(entitlements.features.fullRequestDetails).toBe(true);
  });

  it('rejects an unknown plan override at the database', async () => {
    const { organizationId } = await createTestProject();
    await expect(
      db
        .update(organization)
        .set({ planOverride: 'gold' })
        .where(eq(organization.id, organizationId)),
    ).rejects.toThrow();
  });

  it('applies an active subscription between the override and Free', async () => {
    vi.stubEnv('BILLING_ENABLED', 'true');
    const { organizationId } = await createTestProject();
    await db
      .update(organization)
      .set({ subscriptionPlan: 'starter', subscriptionStatus: 'active' })
      .where(eq(organization.id, organizationId));
    const entitlements = await getEntitlements(organizationId);
    expect(entitlements).toMatchObject({ planId: 'starter', source: 'subscription' });
    expect(entitlements.limits).toEqual(PLANS.starter.limits);
  });

  it('keeps the plan while a renewal is past due for a workspace that has paid', async () => {
    vi.stubEnv('BILLING_ENABLED', 'true');
    const { organizationId } = await createTestProject();
    await db
      .update(organization)
      .set({
        subscriptionPlan: 'enterprise',
        subscriptionStatus: 'past_due',
        firstPaidAt: new Date(),
      })
      .where(eq(organization.id, organizationId));
    const entitlements = await getEntitlements(organizationId);
    expect(entitlements).toMatchObject({ planId: 'enterprise', source: 'subscription' });
  });

  it('drops to Free when a trial ends past due without any payment', async () => {
    vi.stubEnv('BILLING_ENABLED', 'true');
    const { organizationId } = await createTestProject();
    await db
      .update(organization)
      .set({ subscriptionPlan: 'enterprise', subscriptionStatus: 'past_due' })
      .where(eq(organization.id, organizationId));
    expect(await getEntitlements(organizationId)).toMatchObject({
      planId: 'free',
      source: 'default',
    });
  });

  it('falls back to Free once the subscription ends', async () => {
    vi.stubEnv('BILLING_ENABLED', 'true');
    const { organizationId } = await createTestProject();
    await db
      .update(organization)
      .set({ subscriptionPlan: 'starter', subscriptionStatus: 'canceled' })
      .where(eq(organization.id, organizationId));
    const entitlements = await getEntitlements(organizationId);
    expect(entitlements).toMatchObject({ planId: 'free', source: 'default' });
  });

  it('lets a manual override win over a subscription', async () => {
    vi.stubEnv('BILLING_ENABLED', 'true');
    const { organizationId } = await createTestProject();
    await db
      .update(organization)
      .set({
        planOverride: 'enterprise',
        subscriptionPlan: 'starter',
        subscriptionStatus: 'active',
      })
      .where(eq(organization.id, organizationId));
    const entitlements = await getEntitlements(organizationId);
    expect(entitlements).toMatchObject({ planId: 'enterprise', source: 'override' });
  });
});

describe('full-access accounts', () => {
  beforeEach(() => {
    vi.stubEnv('FULL_ACCESS_EMAILS', 'root@example.com');
  });

  it('grants a listed account every feature with nothing limited', async () => {
    vi.stubEnv('BILLING_ENABLED', 'true');
    const { organizationId } = await createTestProject();
    await makeCreator(organizationId, 'Root@Example.com');
    const entitlements = await getEntitlements(organizationId);
    expect(entitlements).toEqual(FULL_ACCESS_ENTITLEMENTS);
    expect(entitlements).toMatchObject({
      planId: 'enterprise',
      limits: SELF_HOSTED_LIMITS,
      features: SELF_HOSTED_FEATURES,
    });
  });

  it('wins over a lower plan override and an ended subscription', async () => {
    vi.stubEnv('BILLING_ENABLED', 'true');
    const { organizationId } = await createTestProject();
    await db
      .update(organization)
      .set({ planOverride: 'free', subscriptionPlan: 'starter', subscriptionStatus: 'canceled' })
      .where(eq(organization.id, organizationId));
    await makeCreator(organizationId, 'root@example.com');
    expect(await getEntitlements(organizationId)).toEqual(FULL_ACCESS_ENTITLEMENTS);
  });

  it('needs a verified address, so registering it grants nothing', async () => {
    vi.stubEnv('BILLING_ENABLED', 'true');
    const { organizationId } = await createTestProject();
    await makeCreator(organizationId, 'root@example.com', { verified: false });
    expect(await getEntitlements(organizationId)).toMatchObject({ planId: 'free' });
  });

  it('applies to workspaces the account owns, not to ones it only joined', async () => {
    vi.stubEnv('BILLING_ENABLED', 'true');
    const { organizationId } = await createTestProject();
    await addMember(organizationId, 'owner@example.com');
    await addMember(organizationId, 'root@example.com', { role: 'member' });
    expect(await getEntitlements(organizationId)).toMatchObject({ planId: 'free' });
  });

  it('grants nothing when the account was invited as owner into another workspace', async () => {
    vi.stubEnv('BILLING_ENABLED', 'true');
    const { organizationId } = await createTestProject();
    const ownerId = await addMember(organizationId, 'owner@example.com');
    await db
      .update(organization)
      .set({ createdBy: ownerId })
      .where(eq(organization.id, organizationId));
    await addMember(organizationId, 'root@example.com');
    expect(await getEntitlements(organizationId)).toMatchObject({
      planId: 'free',
      source: 'default',
    });
  });

  it('grants nobody unless FULL_ACCESS_EMAILS lists the address', async () => {
    vi.stubEnv('BILLING_ENABLED', 'true');
    vi.stubEnv('FULL_ACCESS_EMAILS', undefined);
    const { organizationId } = await createTestProject();
    await addMember(organizationId, 'root@example.com');
    expect(fullAccessEmails()).toEqual([]);
    expect(await getEntitlements(organizationId)).toMatchObject({ planId: 'free' });
  });

  it('follows FULL_ACCESS_EMAILS, which can also grant nobody', async () => {
    vi.stubEnv('BILLING_ENABLED', 'true');
    const { organizationId } = await createTestProject();
    await makeCreator(organizationId, 'ops@example.com');

    vi.stubEnv('FULL_ACCESS_EMAILS', ' ops@example.com , other@example.com');
    expect(fullAccessEmails()).toEqual(['ops@example.com', 'other@example.com']);
    expect(await getEntitlements(organizationId)).toEqual(FULL_ACCESS_ENTITLEMENTS);

    vi.stubEnv('FULL_ACCESS_EMAILS', '');
    expect(fullAccessEmails()).toEqual([]);
    expect(await getEntitlements(organizationId)).toMatchObject({ planId: 'free' });
  });

  it('changes nothing on a self-hosted instance, already unlimited', async () => {
    const { organizationId } = await createTestProject();
    await addMember(organizationId, 'root@example.com');
    expect(await getEntitlements(organizationId)).toMatchObject({ source: 'self-hosted' });
  });
});
