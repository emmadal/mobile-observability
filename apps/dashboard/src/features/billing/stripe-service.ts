import 'server-only';

import { and, eq, isNull } from 'drizzle-orm';
import type Stripe from 'stripe';
import { type Database, getDb } from '@/db/client';
import { organization, stripeEvents, trialCards } from '@/db/schema';
import { recordAudit } from '@/features/audit/service';
import { subscriptionKeepsPlan } from '@/lib/billing/entitlements';
import {
  isPlanId,
  isUpgrade,
  PLANS,
  type Plan,
  type PlanId,
  planForLookupKey,
} from '@/lib/billing/plans';
import { getStripe, isStripeConfigured } from '@/lib/billing/stripe';

/** A Drizzle transaction or the pool itself. */
type Executor = Parameters<Parameters<Database['transaction']>[0]>[0] | Database;

const DAY_MS = 24 * 60 * 60 * 1000;
/** How long a downgraded workspace keeps its old plan's retention. */
const RETENTION_GRACE_MS = 30 * DAY_MS;

/** Lookup-key → Price id, refreshed periodically so a price change lands. */
const PRICE_TTL_MS = 10 * 60 * 1000;
const priceCache = new Map<string, { id: string; expiresAt: number }>();

/**
 * The Stripe Price id for a plan's lookup key. Prices live in Stripe so the
 * owner can change them without a deploy; the lookup key is the stable name.
 */
async function priceIdFor(plan: Plan, now: number = Date.now()): Promise<string> {
  if (!plan.lookupKey) throw new Error(`${plan.name} has no Stripe price`);
  const cached = priceCache.get(plan.lookupKey);
  if (cached && cached.expiresAt > now) return cached.id;
  const prices = await getStripe().prices.list({
    lookup_keys: [plan.lookupKey],
    active: true,
    limit: 1,
  });
  const price = prices.data[0];
  if (!price) {
    throw new Error(
      `No active Stripe price with lookup key "${plan.lookupKey}". Run scripts/stripe-setup.ts.`,
    );
  }
  priceCache.set(plan.lookupKey, { id: price.id, expiresAt: now + PRICE_TTL_MS });
  return price.id;
}

/**
 * The organization's Stripe customer, created once. The idempotency key is
 * derived from the organization id, so two concurrent checkouts (or a retry
 * after a timeout) return the same customer instead of creating duplicates.
 */
export async function getOrCreateCustomer(organizationId: string): Promise<string> {
  const db = getDb();
  const [row] = await db
    .select({ name: organization.name, customerId: organization.stripeCustomerId })
    .from(organization)
    .where(eq(organization.id, organizationId))
    .limit(1);
  if (!row) throw new Error('Organization not found');
  if (row.customerId) return row.customerId;

  const customer = await getStripe().customers.create(
    {
      name: row.name,
      metadata: { organizationId },
    },
    { idempotencyKey: `customer-create:${organizationId}` },
  );
  await db
    .update(organization)
    .set({ stripeCustomerId: customer.id })
    .where(eq(organization.id, organizationId));
  return customer.id;
}

/**
 * Trial days a new subscription gets: the plan's trial for a workspace that
 * never had a subscription, none otherwise. The database flag covers
 * subscriptions the webhooks already reported; Stripe's own history for the
 * customer covers the ones whose events are still on their way.
 */
export async function trialDaysFor(
  organizationId: string,
  customer: string,
  plan: Plan,
): Promise<number> {
  if (!plan.trialDays) return 0;
  const [row] = await getDb()
    .select({ trialUsedAt: organization.trialUsedAt })
    .from(organization)
    .where(eq(organization.id, organizationId))
    .limit(1);
  if (row?.trialUsedAt) return 0;
  const earlier = await getStripe().subscriptions.list({ customer, status: 'all', limit: 1 });
  return earlier.data.length > 0 ? 0 : plan.trialDays;
}

/** Checkout links expire after 30 to 40 minutes (Stripe's minimum is 30). */
const CHECKOUT_BUCKET_SECONDS = 10 * 60;
const CHECKOUT_LIFETIME_SECONDS = 40 * 60;

/**
 * Creates a Checkout Session. `requestKey` comes from the form render, so a
 * double submit or a retry of the same form reuses the Stripe session rather
 * than opening two subscriptions. The caller supplies the origin for the
 * success and cancel URLs.
 *
 * The session expires within the hour (not Stripe's default 24 hours), so a
 * link opened while the workspace still qualified for a trial cannot be
 * completed long after another subscription used it. The expiry is rounded
 * to a 10-minute bucket that is part of the idempotency key, so a retry
 * always sends the same parameters for its key.
 */
export async function createCheckoutSession({
  organizationId,
  planId,
  origin,
  requestKey,
}: {
  organizationId: string;
  planId: PlanId;
  origin: string;
  requestKey: string;
}): Promise<string> {
  const plan = PLANS[planId];
  if (!plan.lookupKey) throw new Error('The Free plan does not need checkout');

  const customer = await getOrCreateCustomer(organizationId);
  const [price, trialDays] = await Promise.all([
    priceIdFor(plan),
    trialDaysFor(organizationId, customer, plan),
  ]);
  const bucket = Math.floor(Date.now() / 1000 / CHECKOUT_BUCKET_SECONDS) * CHECKOUT_BUCKET_SECONDS;
  const session = await getStripe().checkout.sessions.create(
    {
      mode: 'subscription',
      customer,
      client_reference_id: organizationId,
      line_items: [{ price, quantity: 1 }],
      allow_promotion_codes: false,
      billing_address_collection: 'auto',
      subscription_data: {
        ...(trialDays > 0 ? { trial_period_days: trialDays } : {}),
        metadata: { organizationId, planId },
      },
      metadata: { organizationId, planId },
      expires_at: bucket + CHECKOUT_LIFETIME_SECONDS,
      success_url: `${origin}/billing?checkout=success`,
      cancel_url: `${origin}/billing?checkout=cancelled`,
    },
    { idempotencyKey: `checkout:${organizationId}:${planId}:${requestKey}:${bucket}` },
  );
  if (!session.url) throw new Error('Stripe did not return a Checkout URL');
  return session.url;
}

/** Customer Portal: payment method, invoices and cancellation. */
export async function createPortalSession({
  organizationId,
  origin,
}: {
  organizationId: string;
  origin: string;
}): Promise<string> {
  const [row] = await getDb()
    .select({ customerId: organization.stripeCustomerId })
    .from(organization)
    .where(eq(organization.id, organizationId))
    .limit(1);
  if (!row?.customerId) throw new Error('This workspace has no Stripe customer yet');
  const configuration = process.env.STRIPE_PORTAL_CONFIGURATION_ID;
  const session = await getStripe().billingPortal.sessions.create(
    {
      customer: row.customerId,
      return_url: `${origin}/billing`,
      ...(configuration ? { configuration } : {}),
    },
    // A portal session is cheap to recreate; one per minute per workspace is
    // enough and keeps a double click from opening two tabs.
    { idempotencyKey: `portal:${organizationId}:${Math.floor(Date.now() / 60_000)}` },
  );
  return session.url;
}

export type PlanChangeResult = 'updated' | 'no-subscription' | 'past-due';

/**
 * Moves an existing subscription to a higher plan in place. Creating a second
 * Checkout subscription for a workspace that already has one would double
 * bill it, so Checkout is only used when there is no live subscription.
 *
 * The update is prorated and keyed by the form render, so a double submit
 * applies the same price change once.
 */
export async function changeSubscriptionPlan({
  organizationId,
  planId,
  requestKey,
}: {
  organizationId: string;
  planId: PlanId;
  requestKey: string;
}): Promise<PlanChangeResult> {
  const [row] = await getDb()
    .select({ subscriptionId: organization.stripeSubscriptionId })
    .from(organization)
    .where(eq(organization.id, organizationId))
    .limit(1);
  if (!row?.subscriptionId) return 'no-subscription';

  const subscription = await getStripe().subscriptions.retrieve(row.subscriptionId);
  if (subscription.status === 'past_due') return 'past-due';
  if (!subscriptionKeepsPlan(subscription.status)) return 'no-subscription';
  if (!isUpgrade(planFromSubscription(subscription), planId)) {
    throw new Error(`${planId} is not an upgrade for subscription ${subscription.id}`);
  }

  const item = subscription.items.data[0];
  if (!item) throw new Error(`Subscription ${subscription.id} has no items`);
  const price = await priceIdFor(PLANS[planId]);

  const updated = await getStripe().subscriptions.update(
    subscription.id,
    {
      items: [{ id: item.id, price }],
      proration_behavior: 'create_prorations',
      // An upgrade also undoes a pending cancellation.
      cancel_at_period_end: false,
      metadata: { organizationId, planId },
    },
    { idempotencyKey: `plan-change:${subscription.id}:${planId}:${requestKey}` },
  );
  // The webhook will confirm this, but the owner should see the new plan on
  // the redirect. Stripe's update response is the same source of truth, and
  // the newer webhook event still wins if it carries more detail.
  await getDb().transaction(async (tx) => {
    await syncSubscription(tx, updated, Math.floor(Date.now() / 1000));
  });
  return 'updated';
}

function customerIdOf(customer: string | Stripe.Customer | Stripe.DeletedCustomer): string | null {
  return typeof customer === 'string' ? customer : customer.deleted ? null : customer.id;
}

function planFromSubscription(subscription: Stripe.Subscription): PlanId {
  // The price is authoritative: it is what the customer is actually billed
  // for. Metadata is only a fallback for prices outside this catalog.
  const price = subscription.items.data[0]?.price;
  const fromLookup = price?.lookup_key ? planForLookupKey(price.lookup_key) : null;
  if (fromLookup) return fromLookup.id;
  const fromMetadata = subscription.metadata?.planId;
  if (isPlanId(fromMetadata)) return fromMetadata;
  return 'free';
}

/**
 * Applies one subscription's current state to its organization. Called for
 * every subscription event; the Stripe object is the source of truth, so
 * duplicate or out-of-order deliveries converge on the same row.
 */
async function syncSubscription(
  tx: Executor,
  subscription: Stripe.Subscription,
  eventCreated: number,
): Promise<void> {
  const customerId = customerIdOf(subscription.customer);
  let organizationId = subscription.metadata?.organizationId;
  if (!organizationId && customerId) {
    const [byCustomer] = await tx
      .select({ id: organization.id })
      .from(organization)
      .where(eq(organization.stripeCustomerId, customerId))
      .limit(1);
    organizationId = byCustomer?.id;
  }
  if (!organizationId) {
    console.warn(`[stripe] subscription ${subscription.id} has no organization`);
    return;
  }

  const [row] = await tx
    .select({
      subscriptionPlan: organization.subscriptionPlan,
      lastStripeEventAt: organization.lastStripeEventAt,
      trialUsedAt: organization.trialUsedAt,
      firstPaidAt: organization.firstPaidAt,
    })
    .from(organization)
    .where(eq(organization.id, organizationId))
    .for('update');
  if (!row) return;

  // Webhooks can arrive out of order. A newer event has already set the
  // state, so an older one must not roll it back. Equal timestamps are
  // distinct events (Stripe timestamps are whole seconds), so they apply.
  if (row.lastStripeEventAt && eventCreated * 1000 < row.lastStripeEventAt.getTime()) return;

  const nextPlan = planFromSubscription(subscription);
  const keepsPlan =
    subscriptionKeepsPlan(subscription.status, row.firstPaidAt !== null) && nextPlan !== 'free';
  const effectivePlan: PlanId = keepsPlan ? nextPlan : 'free';
  const previousPlan: PlanId = isPlanId(row.subscriptionPlan) ? row.subscriptionPlan : 'free';

  const update: Partial<typeof organization.$inferInsert> = {
    stripeCustomerId: customerId ?? undefined,
    stripeSubscriptionId: subscription.id,
    subscriptionPlan: effectivePlan,
    subscriptionStatus: subscription.status,
    trialEndsAt: subscription.trial_end ? new Date(subscription.trial_end * 1000) : null,
    currentPeriodEnd: subscription.items.data[0]?.current_period_end
      ? new Date(subscription.items.data[0].current_period_end * 1000)
      : null,
    cancelAtPeriodEnd: subscription.cancel_at_period_end,
    // Any subscription, whatever its state, uses up the one free trial.
    trialUsedAt: row.trialUsedAt ?? new Date(),
    lastStripeEventAt: new Date(eventCreated * 1000),
  };

  // A shorter plan must not delete data without notice: keep the old plan's
  // retention for a month while the owner decides what to do.
  const previousDays = PLANS[previousPlan].limits.retentionDays;
  const nextDays = PLANS[effectivePlan].limits.retentionDays;
  if (nextDays < previousDays) {
    update.retentionGraceDays = previousDays;
    update.retentionGraceUntil = new Date(Date.now() + RETENTION_GRACE_MS);
  }

  await tx.update(organization).set(update).where(eq(organization.id, organizationId));

  // Webhook-driven plan changes have no human actor; the log shows Stripe.
  if (effectivePlan !== previousPlan) {
    await recordAudit(tx, {
      organizationId,
      actorId: null,
      actorEmail: 'Stripe',
      action: 'billing.plan_changed',
      target: `${previousPlan} → ${effectivePlan}`,
    });
  }
}

/** The fingerprint of the card a subscription charges, when it has one. */
async function cardFingerprint(subscription: Stripe.Subscription): Promise<string | null> {
  const method = subscription.default_payment_method;
  if (!method) return null;
  const paymentMethod =
    typeof method === 'string' ? await getStripe().paymentMethods.retrieve(method) : method;
  return paymentMethod.card?.fingerprint ?? null;
}

/**
 * One free trial per card: a card that already started a trial for another
 * workspace (another account, or a workspace since deleted) ends this
 * subscription's trial at once, so Stripe charges the first invoice now.
 * Returns the subscription as it stands after the check.
 */
async function enforceOneTrialPerCard(
  tx: Executor,
  organizationId: string,
  subscription: Stripe.Subscription,
): Promise<Stripe.Subscription> {
  if (subscription.status !== 'trialing') return subscription;
  const fingerprint = await cardFingerprint(subscription);
  if (!fingerprint) return subscription;

  const inserted = await tx
    .insert(trialCards)
    .values({ fingerprint, organizationId })
    .onConflictDoNothing()
    .returning({ fingerprint: trialCards.fingerprint });
  if (inserted.length > 0) return subscription;
  const [first] = await tx
    .select({ organizationId: trialCards.organizationId })
    .from(trialCards)
    .where(eq(trialCards.fingerprint, fingerprint))
    .limit(1);
  if (first?.organizationId === organizationId) return subscription;

  console.warn(`[stripe] card already used for a trial; ending trial of ${subscription.id}`);
  return getStripe().subscriptions.update(
    subscription.id,
    { trial_end: 'now' },
    { idempotencyKey: `trial-reused-card:${subscription.id}` },
  );
}

/**
 * Idempotent webhook handler: the event id is the primary key of
 * `stripe_events`, so a replay inserts nothing and returns. The insert and the
 * plan update share one transaction: if the update fails, the event row is
 * rolled back and Stripe's retry can apply it.
 */
export async function handleStripeEvent(event: Stripe.Event): Promise<void> {
  if (!isStripeConfigured()) return;
  const db = getDb();
  await db.transaction(async (tx) => {
    const inserted = await tx
      .insert(stripeEvents)
      .values({ id: event.id, type: event.type })
      .onConflictDoNothing()
      .returning({ id: stripeEvents.id });
    if (inserted.length === 0) return;

    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session;
        const customerId = session.customer ? customerIdOf(session.customer) : null;
        if (customerId && session.client_reference_id) {
          await tx
            .update(organization)
            .set({ stripeCustomerId: customerId })
            .where(eq(organization.id, session.client_reference_id));
        }
        if (session.subscription) {
          const subscriptionId =
            typeof session.subscription === 'string'
              ? session.subscription
              : session.subscription.id;
          const subscription = await getStripe().subscriptions.retrieve(subscriptionId, {
            expand: ['default_payment_method'],
          });
          const organizationId =
            session.client_reference_id ?? subscription.metadata?.organizationId;
          const current = organizationId
            ? await enforceOneTrialPerCard(tx, organizationId, subscription)
            : subscription;
          await syncSubscription(tx, current, event.created);
        }
        break;
      }
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted': {
        await syncSubscription(tx, event.data.object as Stripe.Subscription, event.created);
        break;
      }
      case 'invoice.paid': {
        // The first real payment: from now on a failed renewal keeps the plan
        // during Stripe's retries (past due). Trial invoices are 0 and do not
        // count. Monotonic, so event order does not matter.
        const invoice = event.data.object as Stripe.Invoice;
        const customerId = invoice.customer ? customerIdOf(invoice.customer) : null;
        if (!customerId || invoice.amount_paid <= 0) break;
        await tx
          .update(organization)
          .set({ firstPaidAt: new Date(event.created * 1000) })
          .where(
            and(eq(organization.stripeCustomerId, customerId), isNull(organization.firstPaidAt)),
          );
        break;
      }
      case 'invoice.payment_failed': {
        const invoice = event.data.object as Stripe.Invoice;
        const customerId = invoice.customer ? customerIdOf(invoice.customer) : null;
        if (!customerId) break;
        const [row] = await tx
          .select({ id: organization.id, lastStripeEventAt: organization.lastStripeEventAt })
          .from(organization)
          .where(eq(organization.stripeCustomerId, customerId))
          .for('update');
        if (!row) break;
        // An older failure must not overwrite a newer subscription state.
        if (row.lastStripeEventAt && event.created * 1000 < row.lastStripeEventAt.getTime()) break;
        await tx
          .update(organization)
          .set({
            subscriptionStatus: 'past_due',
            lastStripeEventAt: new Date(event.created * 1000),
          })
          .where(eq(organization.id, row.id));
        break;
      }
      default:
        break;
    }
  });
}
