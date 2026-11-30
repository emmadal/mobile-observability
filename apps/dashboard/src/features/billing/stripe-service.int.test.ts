import { eq } from 'drizzle-orm';
import type Stripe from 'stripe';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { organization } from '@/db/schema';
import { createTestProject, db, resetDatabase } from '../../../test/fixtures';
import { handleStripeEvent } from './stripe-service';

const CUSTOMER = 'cus_test';
let organizationId: string;

function subscription(
  overrides: {
    status?: string;
    planId?: string;
    metadataOrganization?: string | null;
    customer?: string;
  } = {},
): Stripe.Subscription {
  const {
    status = 'active',
    planId = 'starter',
    metadataOrganization = organizationId,
    customer = CUSTOMER,
  } = overrides;
  const metadata: Record<string, string> = { planId };
  if (metadataOrganization !== null) metadata.organizationId = metadataOrganization;
  return {
    id: 'sub_test',
    object: 'subscription',
    customer,
    status,
    metadata,
    cancel_at_period_end: false,
    trial_end: null,
    items: {
      data: [
        {
          id: 'si_test',
          current_period_end: 1_800_000_000,
          price: { lookup_key: `${planId}_monthly` },
        },
      ],
    },
  } as unknown as Stripe.Subscription;
}

function stripeEvent(id: string, type: string, created: number, object: unknown): Stripe.Event {
  return {
    id,
    object: 'event',
    api_version: '2026-11-18.endive',
    created,
    livemode: false,
    pending_webhooks: 0,
    request: null,
    type,
    data: { object },
  } as unknown as Stripe.Event;
}

async function organizationRow() {
  const [row] = await db
    .select()
    .from(organization)
    .where(eq(organization.id, organizationId))
    .limit(1);
  return row;
}

beforeEach(async () => {
  vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_fake');
  vi.stubEnv('BILLING_ENABLED', 'true');
  await resetDatabase();
  const project = await createTestProject();
  organizationId = project.organizationId;
  await db
    .update(organization)
    .set({ stripeCustomerId: CUSTOMER })
    .where(eq(organization.id, organizationId));
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('handleStripeEvent', () => {
  it('applies an active subscription to the organization', async () => {
    await handleStripeEvent(
      stripeEvent('evt_1', 'customer.subscription.created', 1_000, subscription()),
    );
    const row = await organizationRow();
    expect(row).toMatchObject({
      stripeSubscriptionId: 'sub_test',
      subscriptionPlan: 'starter',
      subscriptionStatus: 'active',
      cancelAtPeriodEnd: false,
    });
    expect(row?.lastStripeEventAt?.getTime()).toBe(1_000_000);
  });

  it('does nothing when the same event is delivered twice', async () => {
    const event = stripeEvent('evt_1', 'customer.subscription.created', 1_000, subscription());
    await handleStripeEvent(event);
    // A newer state, as if a later event had already been applied.
    await db
      .update(organization)
      .set({ subscriptionPlan: 'enterprise' })
      .where(eq(organization.id, organizationId));

    await handleStripeEvent(event);

    expect((await organizationRow())?.subscriptionPlan).toBe('enterprise');
  });

  it('does not let an older event roll back a newer one', async () => {
    await handleStripeEvent(
      stripeEvent(
        'evt_new',
        'customer.subscription.updated',
        2_000,
        subscription({ planId: 'enterprise' }),
      ),
    );
    await handleStripeEvent(
      stripeEvent(
        'evt_old',
        'customer.subscription.updated',
        1_000,
        subscription({ planId: 'starter' }),
      ),
    );
    expect((await organizationRow())?.subscriptionPlan).toBe('enterprise');
  });

  it('drops to Free on cancellation and keeps the old retention for a month', async () => {
    await handleStripeEvent(
      stripeEvent('evt_1', 'customer.subscription.created', 1_000, subscription()),
    );
    await handleStripeEvent(
      stripeEvent(
        'evt_2',
        'customer.subscription.deleted',
        2_000,
        subscription({ status: 'canceled' }),
      ),
    );
    const row = await organizationRow();
    expect(row).toMatchObject({
      subscriptionPlan: 'free',
      subscriptionStatus: 'canceled',
      retentionGraceDays: 30,
    });
    expect(row?.retentionGraceUntil?.getTime()).toBeGreaterThan(Date.now());
  });

  it('marks a failed payment past due without an older failure undoing it', async () => {
    await handleStripeEvent(
      stripeEvent('evt_1', 'customer.subscription.created', 1_000, subscription()),
    );
    await handleStripeEvent(
      stripeEvent('evt_2', 'invoice.payment_failed', 2_000, { customer: CUSTOMER }),
    );
    expect((await organizationRow())?.subscriptionStatus).toBe('past_due');

    await handleStripeEvent(
      stripeEvent('evt_3', 'invoice.payment_failed', 1_500, { customer: CUSTOMER }),
    );
    const row = await organizationRow();
    expect(row?.subscriptionStatus).toBe('past_due');
    expect(row?.lastStripeEventAt?.getTime()).toBe(2_000_000);
  });

  it('ignores a subscription that cannot be linked to an organization', async () => {
    await handleStripeEvent(
      stripeEvent(
        'evt_1',
        'customer.subscription.created',
        1_000,
        subscription({ metadataOrganization: null, customer: 'cus_other' }),
      ),
    );
    expect((await organizationRow())?.subscriptionPlan).toBeNull();
  });
});
