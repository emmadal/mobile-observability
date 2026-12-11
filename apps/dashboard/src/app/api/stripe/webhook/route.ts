import type Stripe from 'stripe';
import { handleStripeEvent } from '@/features/billing/stripe-service';
import { getStripe, isStripeConfigured, stripeWebhookSecret } from '@/lib/billing/stripe';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Stripe webhook endpoint. The raw body is required for signature
 * verification; `request.text()` is used before any JSON parsing. Bad
 * signatures change nothing. Replayed events are a no-op inside the handler.
 */
export async function POST(request: Request) {
  if (!isStripeConfigured()) {
    return new Response('Billing is not configured', { status: 503 });
  }
  const secret = stripeWebhookSecret();
  if (!secret) {
    return new Response('STRIPE_WEBHOOK_SECRET is not set', { status: 503 });
  }
  const signature = request.headers.get('stripe-signature');
  if (!signature) return new Response('Missing Stripe signature', { status: 400 });

  const body = await request.text();
  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(body, signature, secret);
  } catch (error) {
    console.error('[stripe] rejected a webhook with a bad signature', error);
    return new Response('Invalid signature', { status: 400 });
  }

  try {
    await handleStripeEvent(event);
  } catch (error) {
    // A 500 tells Stripe to retry; the event row was rolled back with the
    // failed transaction, so the retry can apply it.
    console.error('[stripe] webhook failed', event.id, event.type, error);
    return new Response('Webhook handler failed', { status: 500 });
  }
  return Response.json({ received: true });
}
