'use server';

import { redirect } from 'next/navigation';
import {
  changeSubscriptionPlan,
  createCheckoutSession,
  createPortalSession,
  type PlanChangeResult,
} from '@/features/billing/stripe-service';
import { getOrgContext } from '@/features/projects/access';
import { getEntitlements } from '@/lib/billing/entitlements';
import { isPlanId, upgradePlansFor } from '@/lib/billing/plans';
import { isStripeConfigured } from '@/lib/billing/stripe';
import { getRequestOrigin } from '@/lib/request-origin';

export interface BillingActionState {
  error?: string;
}

const REQUEST_KEY = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Moves the organization to a higher plan. An existing live subscription is
 * updated in place (prorated); Checkout is used only when there is no
 * subscription to update. The hidden `requestKey` is generated once per form
 * render, so a double click or a retry reuses the same Stripe idempotency key
 * instead of opening two subscriptions.
 */
export async function startPlanChange(
  _previous: BillingActionState | null,
  formData: FormData,
): Promise<BillingActionState> {
  const planId = formData.get('plan');
  const requestKey = formData.get('requestKey');
  if (!isPlanId(planId) || !REQUEST_KEY.test(String(requestKey))) {
    return { error: 'That upgrade request is not valid. Reload the page and try again.' };
  }
  if (!isStripeConfigured()) {
    return { error: 'Payments are not connected on this instance yet.' };
  }

  const context = await getOrgContext();
  if (!context || context.role !== 'owner') {
    return { error: 'Only the workspace owner can change the plan.' };
  }
  const { planId: currentPlan } = await getEntitlements(context.organizationId);
  if (!upgradePlansFor(currentPlan).some((plan) => plan.id === planId)) {
    return { error: 'That plan is not an upgrade for this workspace.' };
  }

  let change: PlanChangeResult;
  try {
    change = await changeSubscriptionPlan({
      organizationId: context.organizationId,
      planId,
      requestKey: String(requestKey),
    });
  } catch (error) {
    console.error('[billing] could not change the subscription', error);
    return { error: 'The plan change could not be applied. Please try again in a moment.' };
  }
  if (change === 'past-due') {
    return {
      error:
        'The last payment did not go through. Update the payment method in Manage billing, then try again.',
    };
  }
  if (change === 'updated') {
    // redirect() throws its own control-flow error, so it runs outside try.
    redirect('/billing?checkout=updated');
  }

  let url: string;
  try {
    const origin = await getRequestOrigin();
    url = await createCheckoutSession({
      organizationId: context.organizationId,
      planId,
      origin,
      requestKey: String(requestKey),
    });
  } catch (error) {
    console.error('[billing] could not start checkout', error);
    return { error: 'Checkout could not be started. Please try again in a moment.' };
  }
  redirect(url);
}

/** Opens the Stripe Customer Portal (payment method, invoices, cancellation). */
export async function openBillingPortal(): Promise<void> {
  const context = await getOrgContext();
  if (!context || context.role !== 'owner') {
    redirect('/billing?error=owner');
  }
  if (!isStripeConfigured()) {
    redirect('/billing?error=unconfigured');
  }
  let url: string;
  try {
    const origin = await getRequestOrigin();
    url = await createPortalSession({ organizationId: context.organizationId, origin });
  } catch (error) {
    console.error('[billing] could not open the customer portal', error);
    redirect('/billing?error=portal');
  }
  redirect(url);
}
