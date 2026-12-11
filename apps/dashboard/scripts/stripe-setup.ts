/**
 * One-time Stripe setup for the hosted product. Safe to run repeatedly: every
 * object is found by its stable metadata or lookup key before it is created.
 *
 *   STRIPE_SECRET_KEY=sk_test_… pnpm --filter @mobile-observability/dashboard stripe:setup
 *
 * Creates:
 * - one Product per paid plan, with metadata `app` and `plan`;
 * - one monthly Price per plan with lookup key `starter_monthly` /
 *   `enterprise_monthly` (the app resolves prices by lookup key, so changing a
 *   price means creating a new Price with the same key);
 * - a Customer Portal configuration (printed as STRIPE_PORTAL_CONFIGURATION_ID);
 * - the webhook endpoint at <origin>/api/stripe/webhook with the events the
 *   handler consumes (the signing secret is printed once, on creation).
 *
 * Set APP_ORIGIN when the public URL is not BETTER_AUTH_URL (for example a
 * preview deployment). Live keys work the same way; run it against the live
 * account only when you are ready to take payments.
 */
import Stripe from 'stripe';
import { PLANS, type Plan } from '../src/lib/billing/plans';

const APP = 'mobile-observability';
const WEBHOOK_EVENTS: Stripe.WebhookEndpointCreateParams.EnabledEvent[] = [
  'checkout.session.completed',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
  'invoice.paid',
  'invoice.payment_failed',
];

const secretKey = process.env.STRIPE_SECRET_KEY;
if (!secretKey) {
  console.error('Set STRIPE_SECRET_KEY (test mode is fine) before running this script.');
  process.exit(1);
}
const stripeKey: string = secretKey;
const origin = (
  process.env.APP_ORIGIN ??
  process.env.BETTER_AUTH_URL ??
  'http://localhost:3000'
).replace(/\/$/, '');

const stripe = new Stripe(stripeKey, {
  appInfo: { name: 'Mobile Observability', version: '0.1.0' },
  maxNetworkRetries: 2,
});

function paidPlans(): Plan[] {
  return [PLANS.starter, PLANS.enterprise];
}

async function ensureProduct(plan: Plan): Promise<Stripe.Product> {
  const products = await stripe.products.list({ limit: 100, active: true });
  const existing = products.data.find(
    (product) => product.metadata?.app === APP && product.metadata?.plan === plan.id,
  );
  if (existing) return existing;
  return stripe.products.create(
    {
      name: plan.name,
      description: plan.tagline,
      metadata: { app: APP, plan: plan.id },
    },
    { idempotencyKey: `setup:product:${plan.id}` },
  );
}

async function ensurePrice(plan: Plan): Promise<Stripe.Price> {
  if (!plan.lookupKey) throw new Error(`${plan.name} has no lookup key`);
  const prices = await stripe.prices.list({
    lookup_keys: [plan.lookupKey],
    active: true,
    limit: 1,
  });
  const existing = prices.data[0];
  if (existing) {
    const expected = plan.priceUsd * 100;
    if (existing.unit_amount !== expected || existing.currency !== 'usd') {
      console.warn(
        `! ${plan.lookupKey} exists but is ${existing.currency} ${existing.unit_amount ?? '?'} ` +
          `instead of usd ${expected}. Create a new Price with this lookup key to change it.`,
      );
    }
    return existing;
  }
  const product = await ensureProduct(plan);
  return stripe.prices.create(
    {
      product: product.id,
      unit_amount: plan.priceUsd * 100,
      currency: 'usd',
      recurring: { interval: 'month' },
      lookup_key: plan.lookupKey,
      nickname: `${plan.name} monthly`,
      metadata: { app: APP, plan: plan.id },
    },
    { idempotencyKey: `setup:price:${plan.id}:${plan.priceUsd}` },
  );
}

async function ensurePortalConfiguration(): Promise<Stripe.BillingPortal.Configuration> {
  const configurations = await stripe.billingPortal.configurations.list({ limit: 100 });
  const existing = configurations.data.find((configuration) => configuration.metadata?.app === APP);
  if (existing) return existing;
  return stripe.billingPortal.configurations.create(
    {
      business_profile: {
        headline: 'Mobile Observability',
        privacy_policy_url: `${origin}/legal/privacy`,
        terms_of_service_url: `${origin}/legal/terms`,
      },
      features: {
        customer_update: {
          enabled: true,
          allowed_updates: ['email', 'name', 'address', 'phone'],
        },
        invoice_history: { enabled: true },
        payment_method_update: { enabled: true },
        subscription_cancel: {
          enabled: true,
          mode: 'at_period_end',
          cancellation_reason: {
            enabled: true,
            options: ['too_expensive', 'missing_features', 'switched_service', 'unused', 'other'],
          },
        },
      },
      default_return_url: `${origin}/billing`,
      metadata: { app: APP },
    },
    { idempotencyKey: `setup:portal:${APP}` },
  );
}

async function ensureWebhook(): Promise<{
  endpoint: Stripe.WebhookEndpoint;
  createdSecret: string | null;
}> {
  const url = `${origin}/api/stripe/webhook`;
  const endpoints = await stripe.webhookEndpoints.list({ limit: 100 });
  const existing = endpoints.data.find((endpoint) => endpoint.url === url);
  if (existing) {
    const current = new Set(existing.enabled_events);
    const missing = WEBHOOK_EVENTS.filter((event) => !current.has(event));
    if (missing.length > 0) {
      const enabled = [...new Set<string>([...existing.enabled_events, ...WEBHOOK_EVENTS])];
      const updated = await stripe.webhookEndpoints.update(existing.id, {
        enabled_events: enabled as Stripe.WebhookEndpointUpdateParams.EnabledEvent[],
      });
      return { endpoint: updated, createdSecret: null };
    }
    return { endpoint: existing, createdSecret: null };
  }
  const created = await stripe.webhookEndpoints.create(
    {
      url,
      enabled_events: WEBHOOK_EVENTS,
      description: 'Mobile Observability billing',
      metadata: { app: APP },
    },
    { idempotencyKey: `setup:webhook:${origin}` },
  );
  return { endpoint: created, createdSecret: created.secret ?? null };
}

async function main(): Promise<void> {
  const mode = stripeKey.startsWith('sk_live_') ? 'LIVE' : 'test';
  console.log(`Configuring Stripe in ${mode} mode for ${origin}\n`);

  for (const plan of paidPlans()) {
    const price = await ensurePrice(plan);
    console.log(
      `Price ${plan.lookupKey}: ${price.id} (${price.currency.toUpperCase()} ${
        (price.unit_amount ?? 0) / 100
      }/month)`,
    );
  }

  const portal = await ensurePortalConfiguration();
  console.log(`\nPortal configuration: ${portal.id}`);
  console.log(`Add to .env: STRIPE_PORTAL_CONFIGURATION_ID=${portal.id}`);

  const { endpoint, createdSecret } = await ensureWebhook();
  console.log(`\nWebhook endpoint: ${endpoint.id} -> ${endpoint.url}`);
  if (createdSecret) {
    console.log(`Add to .env: STRIPE_WEBHOOK_SECRET=${createdSecret}`);
  } else {
    console.log(
      'The endpoint already existed; use its existing signing secret as STRIPE_WEBHOOK_SECRET.',
    );
  }
  console.log('\nDone. Run this again any time; it will not create duplicates.');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
