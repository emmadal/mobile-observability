import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { organization } from '@/db/schema';
import { createTestProject, db, resetDatabase } from '../../../test/fixtures';

const mocks = vi.hoisted(() => ({
  retrieve: vi.fn(),
  update: vi.fn(),
  pricesList: vi.fn(),
}));

vi.mock('@/lib/billing/stripe', () => ({
  getStripe: () => ({
    subscriptions: { retrieve: mocks.retrieve, update: mocks.update },
    prices: { list: mocks.pricesList },
  }),
  isStripeConfigured: () => true,
  stripeWebhookSecret: () => 'whsec_test',
}));

import { changeSubscriptionPlan } from './stripe-service';

let organizationId: string;

function subscription(overrides: { status?: string; lookupKey?: string } = {}) {
  const { status = 'active', lookupKey = 'starter_monthly' } = overrides;
  return {
    id: 'sub_test',
    object: 'subscription',
    customer: 'cus_test',
    status,
    metadata: { organizationId },
    cancel_at_period_end: false,
    trial_end: null,
    items: {
      data: [
        {
          id: 'si_test',
          current_period_end: 1_800_000_000,
          price: { id: `price_${lookupKey}`, lookup_key: lookupKey },
        },
      ],
    },
  };
}

beforeEach(async () => {
  vi.clearAllMocks();
  await resetDatabase();
  const project = await createTestProject();
  organizationId = project.organizationId;
  await db
    .update(organization)
    .set({
      stripeCustomerId: 'cus_test',
      stripeSubscriptionId: 'sub_test',
      subscriptionPlan: 'starter',
      subscriptionStatus: 'active',
    })
    .where(eq(organization.id, organizationId));

  mocks.pricesList.mockResolvedValue({
    data: [{ id: 'price_enterprise', lookup_key: 'enterprise_monthly', active: true }],
  });
  mocks.retrieve.mockResolvedValue(subscription());
  mocks.update.mockResolvedValue(subscription({ lookupKey: 'enterprise_monthly' }));
});

describe('changeSubscriptionPlan', () => {
  it('upgrades an existing subscription in place with proration', async () => {
    const result = await changeSubscriptionPlan({
      organizationId,
      planId: 'enterprise',
      requestKey: 'render-1',
    });

    expect(result).toBe('updated');
    expect(mocks.update).toHaveBeenCalledWith(
      'sub_test',
      {
        items: [{ id: 'si_test', price: 'price_enterprise' }],
        proration_behavior: 'create_prorations',
        cancel_at_period_end: false,
        metadata: { organizationId, planId: 'enterprise' },
      },
      { idempotencyKey: 'plan-change:sub_test:enterprise:render-1' },
    );

    const [row] = await db.select().from(organization).where(eq(organization.id, organizationId));
    expect(row).toMatchObject({
      subscriptionPlan: 'enterprise',
      subscriptionStatus: 'active',
    });
  });

  it('asks for the portal instead of charging a past-due subscription', async () => {
    mocks.retrieve.mockResolvedValue(subscription({ status: 'past_due' }));

    const result = await changeSubscriptionPlan({
      organizationId,
      planId: 'enterprise',
      requestKey: 'render-1',
    });

    expect(result).toBe('past-due');
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it('falls back to Checkout when there is no live subscription', async () => {
    await db
      .update(organization)
      .set({ stripeSubscriptionId: null, subscriptionPlan: null, subscriptionStatus: null })
      .where(eq(organization.id, organizationId));

    const result = await changeSubscriptionPlan({
      organizationId,
      planId: 'starter',
      requestKey: 'render-1',
    });

    expect(result).toBe('no-subscription');
    expect(mocks.retrieve).not.toHaveBeenCalled();
  });

  it('refuses to move a subscription down through this path', async () => {
    mocks.retrieve.mockResolvedValue(subscription({ lookupKey: 'enterprise_monthly' }));
    await db
      .update(organization)
      .set({ subscriptionPlan: 'enterprise' })
      .where(eq(organization.id, organizationId));

    await expect(
      changeSubscriptionPlan({ organizationId, planId: 'starter', requestKey: 'render-1' }),
    ).rejects.toThrow('starter is not an upgrade');
    expect(mocks.update).not.toHaveBeenCalled();
  });
});
