import { eq } from 'drizzle-orm';
import type Stripe from 'stripe';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { organization, trialCards } from '@/db/schema';
import { getEntitlements } from '@/lib/billing/entitlements';
import { createTestProject, db, resetDatabase } from '../../../test/fixtures';

const mocks = vi.hoisted(() => ({
  checkoutCreate: vi.fn(),
  pricesList: vi.fn(),
  subscriptionsList: vi.fn(),
  subscriptionsRetrieve: vi.fn(),
  subscriptionsUpdate: vi.fn(),
  paymentMethodsRetrieve: vi.fn(),
}));

vi.mock('@/lib/billing/stripe', () => ({
  getStripe: () => ({
    checkout: { sessions: { create: mocks.checkoutCreate } },
    prices: { list: mocks.pricesList },
    subscriptions: {
      list: mocks.subscriptionsList,
      retrieve: mocks.subscriptionsRetrieve,
      update: mocks.subscriptionsUpdate,
    },
    paymentMethods: { retrieve: mocks.paymentMethodsRetrieve },
  }),
  isStripeConfigured: () => true,
  stripeWebhookSecret: () => 'whsec_test',
}));

import { createCheckoutSession, handleStripeEvent } from './stripe-service';

const CUSTOMER = 'cus_trial';
let organizationId: string;
let eventSeq = 0;

function subscription(
  overrides: { status?: string; card?: string | null; id?: string; organization?: string } = {},
): Stripe.Subscription {
  const { status = 'trialing', card = 'fp_card_a', id = 'sub_trial' } = overrides;
  return {
    id,
    object: 'subscription',
    customer: CUSTOMER,
    status,
    metadata: { organizationId: overrides.organization ?? organizationId, planId: 'enterprise' },
    cancel_at_period_end: false,
    trial_end: status === 'trialing' ? 1_900_000_000 : null,
    default_payment_method: card ? { id: 'pm_1', card: { fingerprint: card } } : null,
    items: {
      data: [
        {
          id: 'si_trial',
          current_period_end: 1_900_000_000,
          price: { lookup_key: 'enterprise_monthly' },
        },
      ],
    },
  } as unknown as Stripe.Subscription;
}

function event(type: string, object: unknown): Stripe.Event {
  eventSeq += 1;
  return {
    id: `evt_trial_${eventSeq}`,
    object: 'event',
    created: 1_000 + eventSeq,
    type,
    data: { object },
  } as unknown as Stripe.Event;
}

async function checkout(): Promise<Stripe.Checkout.SessionCreateParams> {
  await createCheckoutSession({
    organizationId,
    planId: 'enterprise',
    origin: 'http://localhost:3000',
    requestKey: crypto.randomUUID(),
  });
  const params = mocks.checkoutCreate.mock.calls.at(-1)?.[0];
  if (!params) throw new Error('no checkout session created');
  return params;
}

async function orgRow() {
  const [row] = await db.select().from(organization).where(eq(organization.id, organizationId));
  return row;
}

beforeEach(async () => {
  vi.clearAllMocks();
  vi.stubEnv('BILLING_ENABLED', 'true');
  await resetDatabase();
  organizationId = (await createTestProject()).organizationId;
  await db
    .update(organization)
    .set({ stripeCustomerId: CUSTOMER })
    .where(eq(organization.id, organizationId));
  mocks.pricesList.mockResolvedValue({ data: [{ id: 'price_enterprise' }] });
  mocks.subscriptionsList.mockResolvedValue({ data: [] });
  mocks.checkoutCreate.mockResolvedValue({ url: 'https://checkout.stripe.test/c' });
});

describe('free trial (one per workspace)', () => {
  it('gives a first subscription the trial, on a link that expires within the hour', async () => {
    const before = Math.floor(Date.now() / 1000);
    const params = await checkout();
    expect(params.subscription_data?.trial_period_days).toBe(7);
    expect(params.expires_at).toBeGreaterThanOrEqual(before + 30 * 60);
    expect(params.expires_at).toBeLessThanOrEqual(before + 40 * 60);
  });

  it('gives no new trial after cancelling one and subscribing again', async () => {
    await handleStripeEvent(event('customer.subscription.created', subscription()));
    await handleStripeEvent(
      event('customer.subscription.deleted', subscription({ status: 'canceled' })),
    );
    const row = await orgRow();
    expect(row?.subscriptionPlan).toBe('free');
    expect(row?.trialUsedAt).toBeInstanceOf(Date);

    const params = await checkout();
    expect(params.subscription_data).not.toHaveProperty('trial_period_days');
  });

  it('gives no trial when Stripe knows an earlier subscription the webhooks did not report', async () => {
    mocks.subscriptionsList.mockResolvedValue({ data: [{ id: 'sub_old' }] });
    const params = await checkout();
    expect(params.subscription_data).not.toHaveProperty('trial_period_days');
    expect(mocks.subscriptionsList).toHaveBeenCalledWith({
      customer: CUSTOMER,
      status: 'all',
      limit: 1,
    });
  });
});

describe('past due', () => {
  it('drops a trial that ends on a declined card to Free until a payment goes through', async () => {
    await handleStripeEvent(event('customer.subscription.created', subscription()));
    await handleStripeEvent(
      event('customer.subscription.updated', subscription({ status: 'past_due' })),
    );
    expect((await getEntitlements(organizationId)).planId).toBe('free');

    // A zero-amount (trial) invoice is not a payment.
    await handleStripeEvent(event('invoice.paid', { customer: CUSTOMER, amount_paid: 0 }));
    expect((await orgRow())?.firstPaidAt).toBeNull();

    await handleStripeEvent(event('invoice.paid', { customer: CUSTOMER, amount_paid: 2000 }));
    await handleStripeEvent(
      event('customer.subscription.updated', subscription({ status: 'active' })),
    );
    expect((await orgRow())?.firstPaidAt).toBeInstanceOf(Date);

    // From now on a failed renewal keeps the plan during Stripe's retries.
    await handleStripeEvent(
      event('customer.subscription.updated', subscription({ status: 'past_due' })),
    );
    expect((await getEntitlements(organizationId)).planId).toBe('enterprise');
  });
});

describe('free trial (one per card)', () => {
  async function completeCheckout(forOrganization: string, card: string | null) {
    mocks.subscriptionsRetrieve.mockResolvedValue(
      subscription({ card, organization: forOrganization }),
    );
    await handleStripeEvent(
      event('checkout.session.completed', {
        customer: CUSTOMER,
        client_reference_id: forOrganization,
        subscription: 'sub_trial',
      }),
    );
  }

  it('records the first trial of a card and leaves it running', async () => {
    await completeCheckout(organizationId, 'fp_card_a');
    expect(await db.select().from(trialCards)).toMatchObject([
      { fingerprint: 'fp_card_a', organizationId },
    ]);
    expect(mocks.subscriptionsUpdate).not.toHaveBeenCalled();
    expect(mocks.subscriptionsRetrieve).toHaveBeenCalledWith('sub_trial', {
      expand: ['default_payment_method'],
    });
  });

  it("ends the trial at once when the card already started another workspace's trial", async () => {
    const { organizationId: other } = await createTestProject('Other');
    await db.insert(trialCards).values({ fingerprint: 'fp_card_a', organizationId: other });
    mocks.subscriptionsUpdate.mockResolvedValue(subscription({ status: 'active' }));

    await completeCheckout(organizationId, 'fp_card_a');

    expect(mocks.subscriptionsUpdate).toHaveBeenCalledWith(
      'sub_trial',
      { trial_end: 'now' },
      { idempotencyKey: 'trial-reused-card:sub_trial' },
    );
    expect((await orgRow())?.subscriptionStatus).toBe('active');
  });

  it('still counts a card whose first workspace was deleted', async () => {
    await db.insert(trialCards).values({ fingerprint: 'fp_card_a', organizationId: null });
    mocks.subscriptionsUpdate.mockResolvedValue(subscription({ status: 'active' }));
    await completeCheckout(organizationId, 'fp_card_a');
    expect(mocks.subscriptionsUpdate).toHaveBeenCalledOnce();
  });

  it('does not end the trial of the workspace that first used the card', async () => {
    await db.insert(trialCards).values({ fingerprint: 'fp_card_a', organizationId });
    await completeCheckout(organizationId, 'fp_card_a');
    expect(mocks.subscriptionsUpdate).not.toHaveBeenCalled();
  });
});
