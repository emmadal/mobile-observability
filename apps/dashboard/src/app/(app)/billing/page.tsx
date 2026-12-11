import Link from 'next/link';
import { Suspense } from 'react';
import { openBillingPortal } from '@/app/actions/billing';
import { ArrowRightIcon } from '@/components/icons';
import { PageHeader, Panel, secondaryButtonClass } from '@/components/ui';
import { InvoicesPanel, PaymentMethodPanel } from '@/features/billing/invoices';
import { PlanOptions } from '@/features/billing/plan-options';
import { type BillingOverview, getBillingOverview } from '@/features/billing/service';
import {
  getStripeBillingDetails,
  INVOICE_PAGE_SIZE,
  MAX_INVOICES,
  type StripeBillingDetails,
} from '@/features/billing/stripe-read';
import { getOrgContext } from '@/features/projects/access';
import { formatLimit } from '@/lib/billing/plans';
import { isStripeConfigured } from '@/lib/billing/stripe';
import { isBillingEnabled } from '@/lib/flags';

export const metadata = { title: 'Billing' };

const integer = new Intl.NumberFormat('en');
const day = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

const MESSAGES: Record<string, string> = {
  success: 'Payment received. Your plan updates as soon as Stripe confirms the subscription.',
  updated: 'Your plan has been updated. Any prorated amount appears on the next invoice.',
  cancelled: 'Checkout was cancelled. Nothing was charged.',
  owner: 'Only the workspace owner can manage billing.',
  unconfigured: 'Payments are not connected on this instance yet.',
  portal: 'The billing portal could not be opened. Please try again in a moment.',
};

export default function BillingPage({ searchParams }: PageProps<'/billing'>) {
  return (
    <>
      <PageHeader
        title="Billing"
        description="Your plan, this month's usage and what upgrading unlocks."
        aside={
          <Link
            href="/pricing"
            className="inline-flex items-center gap-1.5 rounded text-ink-2 hover:text-ink"
          >
            Compare all plans
            <ArrowRightIcon className="size-3.5" />
          </Link>
        }
      />
      <Suspense fallback={<BillingSkeleton />}>
        <BillingContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function BillingContent({ searchParams }: Pick<PageProps<'/billing'>, 'searchParams'>) {
  if (!isBillingEnabled()) {
    return (
      <div className="px-5 py-8 sm:px-8">
        <Panel title="Billing is off on this instance" className="max-w-2xl">
          <p className="px-5 pt-2 pb-5 text-sm text-ink-2">
            This dashboard runs self-hosted, so every feature is included and there is nothing to
            pay for.
          </p>
        </Panel>
      </div>
    );
  }

  const [context, params] = await Promise.all([getOrgContext(), searchParams]);
  if (!context) {
    return (
      <div className="px-5 py-8 sm:px-8">
        <p className="text-sm text-ink-2">This account is not part of a workspace yet.</p>
      </div>
    );
  }
  if (context.role !== 'owner') {
    return (
      <div className="px-5 py-8 sm:px-8">
        <Panel title="Billing is managed by the workspace owner" className="max-w-2xl">
          <p className="px-5 pt-2 pb-5 text-sm text-ink-2">
            Ask the owner of{' '}
            <span className="font-medium text-ink">{context.organizationName}</span> to change the
            plan or update the payment method.
          </p>
        </Panel>
      </div>
    );
  }

  const overview = await getBillingOverview(context.organizationId);
  const plan = overview.plan ?? null;
  const message = MESSAGES[String(params.checkout ?? params.error ?? '')];
  const stripeReady = isStripeConfigured();
  const pastDue = overview.subscription.status === 'past_due';

  const requestedInvoices = Number.parseInt(String(params.invoices ?? INVOICE_PAGE_SIZE), 10);
  const invoiceLimit = Number.isFinite(requestedInvoices)
    ? Math.min(Math.max(requestedInvoices, INVOICE_PAGE_SIZE), MAX_INVOICES)
    : INVOICE_PAGE_SIZE;

  let stripeDetails: StripeBillingDetails | null = null;
  let stripeDetailsError = false;
  if (stripeReady && overview.subscription.customerId) {
    try {
      stripeDetails = await getStripeBillingDetails({
        customerId: overview.subscription.customerId,
        invoiceLimit,
      });
    } catch (error) {
      console.error('[billing] could not load Stripe billing details', error);
      stripeDetailsError = true;
    }
  }

  return (
    <div className="flex flex-col gap-4 px-5 py-6 sm:px-8">
      {message && (
        <p
          role={params.error ? 'alert' : 'status'}
          className={`rounded-[10px] border px-4 py-3 text-sm ${
            params.error
              ? 'border-critical/40 bg-critical/10 text-ink'
              : 'border-good/30 bg-good/5 text-ink-2'
          }`}
        >
          {message}
        </p>
      )}

      {pastDue && (
        <p
          role="alert"
          className="rounded-[10px] border border-warning/40 bg-warning/10 px-4 py-3 text-sm text-ink-2"
        >
          <span className="font-semibold text-warning">Payment failed.</span> Stripe is retrying the
          card. Update the payment method to keep your plan; data is kept while it retries.
        </p>
      )}

      <Panel className="overflow-hidden">
        <div className="grid gap-6 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="flex min-w-0 flex-col gap-5">
            <div>
              <p className="text-2xs font-semibold tracking-widest text-ink-3 uppercase">
                Current plan
              </p>
              <div className="mt-2 flex flex-wrap items-end gap-x-3 gap-y-1">
                <h2 className="font-wide text-3xl font-semibold tracking-tight text-ink">
                  {plan?.name ?? 'Free'}
                </h2>
                <p className="pb-1 text-sm text-ink-2">
                  {plan && plan.priceUsd > 0 ? `$${plan.priceUsd} / month` : 'Free forever'}
                </p>
              </div>
              {plan && <p className="mt-1 text-sm text-ink-2">{plan.tagline}</p>}
            </div>

            <SubscriptionLine overview={overview} />

            <div className="flex flex-wrap items-center gap-2">
              {stripeReady && overview.subscription.customerId ? (
                <form action={openBillingPortal}>
                  <button type="submit" className={secondaryButtonClass}>
                    Manage billing
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  disabled
                  className={secondaryButtonClass}
                  title={
                    stripeReady
                      ? 'A payment method appears here after your first upgrade'
                      : 'Payments are not connected on this instance yet'
                  }
                >
                  Manage billing
                </button>
              )}
              <Link href="/pricing" className={secondaryButtonClass}>
                Compare plans
              </Link>
            </div>
          </div>

          <Usage overview={overview} />
        </div>
      </Panel>

      {overview.subscription.customerId && (
        <PaymentMethodPanel paymentMethod={stripeDetails?.paymentMethod ?? null} />
      )}

      <InvoicesPanel
        invoices={stripeDetails?.invoices ?? []}
        hasMore={stripeDetails?.hasMore ?? false}
        shown={invoiceLimit}
        error={stripeDetailsError}
      />

      <Panel
        title={overview.entitlements.planId === 'free' ? 'Upgrade your plan' : 'Change your plan'}
        description={
          overview.entitlements.planId === 'free'
            ? overview.subscription.trialAvailable
              ? 'Both paid plans start with a 7-day free trial. Cancel anytime.'
              : 'Paid plans are billed monthly. Cancel anytime.'
            : 'Move up when you need more projects, retention or detail.'
        }
      >
        <PlanOptions
          currentPlanId={overview.entitlements.planId}
          canManage={context.role === 'owner'}
          trialAvailable={overview.subscription.trialAvailable}
        />
        <div className="border-t border-line px-5 py-3 text-xs text-ink-3">
          Payments, invoices and cancellation are handled by Stripe. Your telemetry stays in this
          database.
        </div>
      </Panel>
    </div>
  );
}

function SubscriptionLine({ overview }: { overview: BillingOverview }) {
  const { entitlements, subscription } = overview;
  const badges: string[] = [];
  if (entitlements.source === 'full-access') badges.push('Full access, nothing limited');
  if (entitlements.source === 'override') badges.push('Plan granted by an admin');
  if (entitlements.source === 'subscription') badges.push('Paid subscription');
  if (entitlements.source === 'default') badges.push('Free plan');

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-2">
      {badges.map((badge) => (
        <span
          key={badge}
          className="rounded-full bg-raised px-2.5 py-1 font-medium text-ink-2 ring-1 ring-line-strong ring-inset"
        >
          {badge}
        </span>
      ))}
      {subscription.status === 'trialing' && subscription.trialEndsAt && (
        <span>Trial ends {day.format(subscription.trialEndsAt)} UTC</span>
      )}
      {subscription.status === 'active' && subscription.currentPeriodEnd && (
        <span>
          {subscription.cancelAtPeriodEnd ? 'Cancels' : 'Renews'}{' '}
          {day.format(subscription.currentPeriodEnd)} UTC
        </span>
      )}
      {subscription.status === 'past_due' && (
        <span className="font-medium text-warning">Payment past due</span>
      )}
      {entitlements.planId === null && <span>Self-hosted: everything included</span>}
    </div>
  );
}

function Usage({ overview }: { overview: BillingOverview }) {
  const { limits } = overview.entitlements;
  return (
    <div className="border-t border-line pt-5 lg:border-t-0 lg:border-l lg:pl-6 lg:pt-0">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-semibold text-ink">This month</h3>
        <p className="text-2xs text-ink-3">Resets on the 1st, UTC</p>
      </div>
      <UsageBar label="Telemetry items" used={overview.usage.items} limit={limits.monthlyItems} />
      <dl className="mt-5 grid grid-cols-3 gap-3">
        <UsageStat label="Projects" used={overview.usage.projects} limit={limits.projects} />
        <UsageStat label="Members" used={overview.usage.members} limit={limits.members} />
        <UsageStat label="Alert rules" used={overview.usage.alertRules} limit={limits.alertRules} />
      </dl>
      <p className="mt-4 text-2xs text-ink-3">
        Retention:{' '}
        {Number.isFinite(limits.retentionDays)
          ? `${formatLimit(limits.retentionDays)} days`
          : 'as set on each project'}
      </p>
    </div>
  );
}

function UsageBar({ label, used, limit }: { label: string; used: number; limit: number }) {
  const finite = Number.isFinite(limit);
  const percent = finite ? Math.min(100, Math.round((used / Math.max(limit, 1)) * 100)) : 0;
  const tone = percent >= 100 ? 'critical' : percent >= 80 ? 'warning' : 'series';
  return (
    <div className="mt-4">
      <div className="flex items-baseline justify-between gap-3 text-xs">
        <p className="font-medium text-ink-2">{label}</p>
        <p className="text-ink-3 tabular">
          {integer.format(used)}
          {finite ? ` / ${formatLimit(limit, { compact: true })}` : ' / Unlimited'}
        </p>
      </div>
      {finite ? (
        <progress
          aria-label={`${label} used this month`}
          className="usage-bar mt-2 w-full"
          data-tone={tone}
          max={Math.max(limit, 1)}
          value={Math.min(used, limit)}
        />
      ) : (
        <div className="mt-2 h-2 rounded-full bg-raised" aria-hidden="true" />
      )}
    </div>
  );
}

function UsageStat({ label, used, limit }: { label: string; used: number; limit: number }) {
  return (
    <div>
      <dt className="text-2xs text-ink-3">{label}</dt>
      <dd className="mt-0.5 text-sm font-semibold text-ink tabular">
        {integer.format(used)}
        <span className="font-normal text-ink-3">
          {Number.isFinite(limit) ? ` / ${formatLimit(limit)}` : ' / ∞'}
        </span>
      </dd>
    </div>
  );
}

function BillingSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-4 px-5 py-6 sm:px-8">
      <div className="h-56 motion-safe:animate-pulse rounded-[10px] border border-line bg-panel" />
      <div className="h-80 motion-safe:animate-pulse rounded-[10px] border border-line bg-panel" />
    </div>
  );
}
