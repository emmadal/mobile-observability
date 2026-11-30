'use client';

import { useActionState } from 'react';
import { type BillingActionState, startPlanChange } from '@/app/actions/billing';

/**
 * The Checkout submit button. The hidden request key is generated once per
 * form render on the server, so a double click reuses the same Stripe
 * idempotency key instead of creating two subscriptions.
 */
export function CheckoutButton({
  planId,
  requestKey,
  className,
  children,
}: {
  planId: string;
  requestKey: string;
  className: string;
  children: React.ReactNode;
}) {
  const [state, action, pending] = useActionState<BillingActionState | null, FormData>(
    startPlanChange,
    null,
  );
  return (
    <form action={action} className="flex flex-col gap-2">
      <input type="hidden" name="plan" value={planId} />
      <input type="hidden" name="requestKey" value={requestKey} />
      <button type="submit" disabled={pending} className={className}>
        {pending ? 'Opening checkout…' : children}
      </button>
      {state?.error && (
        <p role="alert" className="text-xs text-critical">
          {state.error}
        </p>
      )}
    </form>
  );
}
