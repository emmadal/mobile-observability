import { eq } from 'drizzle-orm';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { organization } from '@/db/schema';
import { createTestProject, db, resetDatabase } from '../../../test/fixtures';
import { getEntitlements } from './entitlements';
import { PLANS, SELF_HOSTED_LIMITS } from './plans';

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

  it('keeps the plan while a payment is past due', async () => {
    vi.stubEnv('BILLING_ENABLED', 'true');
    const { organizationId } = await createTestProject();
    await db
      .update(organization)
      .set({ subscriptionPlan: 'enterprise', subscriptionStatus: 'past_due' })
      .where(eq(organization.id, organizationId));
    const entitlements = await getEntitlements(organizationId);
    expect(entitlements).toMatchObject({ planId: 'enterprise', source: 'subscription' });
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
