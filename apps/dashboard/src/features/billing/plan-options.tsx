import { randomUUID } from 'node:crypto';
import Link from 'next/link';
import { CheckIcon } from '@/components/icons';
import { formatLimit, type Plan, type PlanId, upgradePlansFor } from '@/lib/billing/plans';
import { isStripeConfigured } from '@/lib/billing/stripe';
import { CheckoutButton } from './checkout-button';

function ctaClass(featured: boolean): string {
  return featured
    ? 'inline-flex h-10 w-full items-center justify-center rounded-md bg-ink px-4 text-sm font-semibold text-night transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-50'
    : 'inline-flex h-10 w-full items-center justify-center rounded-md border border-line-strong px-4 text-sm font-semibold text-ink transition-colors hover:border-ink-3 hover:bg-raised/60 disabled:cursor-not-allowed disabled:opacity-50';
}

function planRows(plan: Plan): string[] {
  return [
    `${formatLimit(plan.limits.monthlyItems, { compact: true })} telemetry items / month`,
    `${formatLimit(plan.limits.projects)} project${plan.limits.projects === 1 ? '' : 's'}`,
    `${formatLimit(plan.limits.members)} member${plan.limits.members === 1 ? '' : 's'}`,
    `${formatLimit(plan.limits.retentionDays)}-day retention`,
    plan.limits.alertRules === 0
      ? 'No alert rules'
      : `${formatLimit(plan.limits.alertRules)} alert rule${plan.limits.alertRules === 1 ? '' : 's'}`,
    ...(plan.features.detailedPages ? ['Sessions, Network & Events'] : []),
    ...(plan.features.releases ? ['Releases'] : []),
    ...(plan.features.fullRequestDetails ? ['Full request URLs & bodies'] : []),
    ...(plan.features.auditLog ? ['Audit log'] : []),
  ];
}

/** The trial is for a workspace's first subscription only. */
function trialNote(plan: Plan, trialAvailable: boolean | undefined): string {
  if (trialAvailable === false || !plan.trialDays) return 'Billed monthly, cancel anytime';
  if (trialAvailable) return `${plan.trialDays}-day free trial, cancel anytime`;
  return `${plan.trialDays}-day free trial on a first subscription, cancel anytime`;
}

/**
 * The plans above the current one, cheapest first. Used by the billing page
 * and by the feature upgrade panels, so a Free workspace always sees both
 * paid plans (never just Starter). `compact` drops the tagline and long
 * checklist for the in-page panels.
 */
export function PlanOptions({
  currentPlanId,
  canManage,
  compact = false,
  trialAvailable,
}: {
  currentPlanId: PlanId | null;
  canManage: boolean;
  compact?: boolean;
  /** Whether a new subscription still gets the free trial; unknown if unset. */
  trialAvailable?: boolean;
}) {
  const plans = upgradePlansFor(currentPlanId);
  const stripeReady = isStripeConfigured();

  if (plans.length === 0) {
    return (
      <p className="px-5 py-5 text-sm text-ink-2">
        This workspace is on the highest plan. Thank you for supporting the project.
      </p>
    );
  }

  return (
    <div className={`grid gap-4 p-5 ${plans.length > 1 ? 'md:grid-cols-2' : 'max-w-xl'}`}>
      {plans.map((plan) => {
        const featured = plan.id === 'starter';
        const rows = planRows(plan);
        return (
          <article
            key={plan.id}
            className={`relative flex flex-col rounded-xl border p-5 ${
              featured ? 'border-series/50 bg-series/[0.04]' : 'border-line bg-night/30'
            }`}
          >
            {featured && (
              <span className="absolute -top-2.5 left-5 rounded-full bg-series px-2.5 py-0.5 text-2xs font-semibold tracking-wide text-white">
                Most popular
              </span>
            )}
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <h3 className="font-wide text-lg font-semibold tracking-tight text-ink">
                  {plan.name}
                </h3>
                {!compact && <p className="mt-1 text-sm text-ink-2">{plan.tagline}</p>}
              </div>
              <p className="shrink-0 text-right">
                <span className="font-wide text-3xl font-semibold tracking-tight text-ink tabular">
                  ${plan.priceUsd}
                </span>
                <span className="text-xs text-ink-3"> / mo</span>
              </p>
            </div>

            <ul className="mt-4 flex flex-col gap-2 border-t border-line pt-4 text-sm text-ink-2">
              {(compact ? rows.slice(0, 5) : rows).map((row) => (
                <li key={row} className="flex items-start gap-2.5">
                  <CheckIcon className="mt-0.5 size-4 shrink-0 text-good" />
                  <span>{row}</span>
                </li>
              ))}
            </ul>

            <div className="mt-auto pt-5">
              {canManage && stripeReady ? (
                <CheckoutButton
                  planId={plan.id}
                  requestKey={randomUUID()}
                  className={ctaClass(featured)}
                >
                  Upgrade to {plan.name}
                </CheckoutButton>
              ) : (
                <button
                  type="button"
                  disabled
                  className={ctaClass(featured)}
                  title={
                    canManage
                      ? 'Payments are not connected on this instance yet'
                      : 'Only the workspace owner can change the plan'
                  }
                >
                  Upgrade to {plan.name}
                </button>
              )}
              <p className="mt-2 text-2xs text-ink-3">
                {canManage
                  ? stripeReady
                    ? trialNote(plan, trialAvailable)
                    : 'Payments are not connected on this instance yet.'
                  : 'Ask the workspace owner to change the plan.'}
              </p>
            </div>
          </article>
        );
      })}
    </div>
  );
}

/** Small footer link shared by the billing page and the upgrade panels. */
export function ComparePlansLink({ className = '' }: { className?: string }) {
  return (
    <Link href="/pricing" className={className}>
      Compare all plans
    </Link>
  );
}
