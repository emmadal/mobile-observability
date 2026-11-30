import 'server-only';

import Stripe from 'stripe';

/**
 * The Stripe client is built lazily so self-hosted instances never need the
 * dependency at runtime (billing off) and a missing key fails at the point of
 * use with a clear error instead of at import time.
 */
let client: Stripe | null = null;

export function isStripeConfigured(): boolean {
  return Boolean(process.env.STRIPE_SECRET_KEY);
}

export function stripeWebhookSecret(): string | null {
  return process.env.STRIPE_WEBHOOK_SECRET || null;
}

export function getStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new Error('STRIPE_SECRET_KEY is not set');
  client ??= new Stripe(key, {
    appInfo: { name: 'Mobile Observability', version: '0.1.0' },
    // Retried requests reuse the idempotency key passed by the caller, so a
    // network retry can never create a second customer or Checkout session.
    maxNetworkRetries: 2,
    timeout: 15_000,
  });
  return client;
}
