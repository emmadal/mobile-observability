import { cookies } from 'next/headers';
import { CheckIcon, MinusIcon } from '@/components/icons';
import { CtaBlock, SectionHeading } from '@/components/marketing/bits';
import { PlanCard } from '@/components/marketing/plan-card';
import { planCards } from '@/components/marketing/pricing-data';
import { Reveal } from '@/components/marketing/reveal';
import { formatLimit, PLAN_IDS, PLANS } from '@/lib/billing/plans';
import { isBillingEnabled } from '@/lib/flags';

export const metadata = {
  title: 'Pricing',
  description:
    'Free, Starter ($5/mo) and Enterprise ($20/mo). Start free, then unlock Sessions, Network, Events, Releases and longer retention. Paid plans start with a 7-day trial.',
};

const SESSION_COOKIES = [
  'better-auth.session_token',
  '__Secure-better-auth.session_token',
  '__Host-better-auth.session_token',
];

export default function PricingPage() {
  return (
    <>
      <section className="relative isolate overflow-hidden border-b border-line">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
          <div className="m-grid-bg absolute inset-0" />
          <div className="m-drift-a absolute -top-40 left-1/3 h-96 w-[36rem] rounded-full bg-series/12 blur-3xl" />
        </div>
        <div className="mx-auto w-full max-w-6xl px-5 py-16 sm:px-8 lg:py-24">
          <div className="mx-auto max-w-2xl text-center">
            <p className="m-fade text-xs font-semibold tracking-[0.2em] text-series uppercase">
              Pricing
            </p>
            <h1 className="font-wide m-rise m-delay-1 mt-4 text-4xl leading-[1.02] font-semibold tracking-tight text-ink text-balance sm:text-6xl">
              Start free. Pay when it sticks.
            </h1>
            <p className="m-rise m-delay-2 mt-6 text-lg text-ink-2">
              Free covers crashes, errors and launch times for one project. Paid plans add sessions,
              network, events and releases, raise the ceilings, and start with a 7-day trial. Per
              workspace, not per seat.
            </p>
          </div>
          <Cards />
        </div>
      </section>

      <section className="border-b border-line">
        <div className="mx-auto w-full max-w-6xl px-5 py-16 sm:px-8 lg:py-20">
          <Reveal>
            <SectionHeading kicker="Compare" title="Every line, side by side" />
          </Reveal>
          <Reveal className="m-delay-2">
            <CompareTable />
          </Reveal>
        </div>
      </section>

      <section className="border-b border-line bg-panel/30">
        <div className="mx-auto w-full max-w-4xl px-5 py-16 sm:px-8 lg:py-20">
          <Reveal>
            <SectionHeading kicker="Good to know" title="No seats, no overage surprises" />
            <ul className="mt-8 grid gap-3 sm:grid-cols-2">
              {[
                'Cancel any time; the plan stays until the period ends.',
                'A failed payment keeps the plan for a while, then falls back to Free.',
                'Over the item quota, collection pauses instead of deleting or billing extra.',
                'Need more than Enterprise? Contact us and we will size a plan with you.',
              ].map((item) => (
                <li
                  key={item}
                  className="flex items-start gap-3 rounded-xl border border-line bg-panel p-4 text-sm leading-relaxed text-ink-2"
                >
                  <CheckIcon className="mt-0.5 size-4 shrink-0 text-good" />
                  {item}
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
      </section>

      <section>
        <CtaBlock
          title="Try it on a real crash."
          body="The free plan needs no card and never expires. Upgrade when your apps outgrow it."
        />
      </section>
    </>
  );
}

async function Cards() {
  const jar = await cookies();
  const signedIn = SESSION_COOKIES.some((name) => jar.has(name));
  const cards = planCards();
  return (
    <div className="mt-14 grid grid-cols-1 items-stretch gap-6 md:grid-cols-3">
      {cards.map((plan, index) => (
        <Reveal key={plan.id} className={['', 'm-delay-2 lg:-my-4', 'm-delay-4'][index]}>
          <PlanCard plan={plan} featured={plan.id === 'starter'} cta={ctaFor(plan.id, signedIn)} />
        </Reveal>
      ))}
    </div>
  );
}

/** The call to action per plan (AC-7). Signed-in visitors pick the plan on /billing. */
function ctaFor(
  planId: string,
  signedIn: boolean,
): { href: string; label: string; primary?: boolean } {
  if (planId === 'free') {
    return signedIn
      ? { href: '/overview', label: 'Open dashboard' }
      : { href: '/signup', label: 'Start free', primary: true };
  }
  if (signedIn) {
    return isBillingEnabled()
      ? { href: '/billing', label: `Choose ${planName(planId)}`, primary: planId === 'starter' }
      : { href: '/overview', label: 'Open dashboard' };
  }
  return {
    href: `/signup?plan=${planId}`,
    label: `Start with ${planName(planId)}`,
    primary: planId === 'starter',
  };
}

// Tiny local helper (plan display name) so ctaFor stays readable above.
function planName(planId: string): string {
  return planId.charAt(0).toUpperCase() + planId.slice(1);
}

/** The full comparison, straight from the plan catalog (AC-6). */
function CompareTable() {
  const plans = PLAN_IDS.map((id) => PLANS[id]);
  const rows: { label: string; cell: (plan: (typeof plans)[number]) => string }[] = [
    { label: 'Projects', cell: (p) => formatLimit(p.limits.projects) },
    { label: 'Members', cell: (p) => formatLimit(p.limits.members) },
    { label: 'Telemetry items / month', cell: (p) => formatLimit(p.limits.monthlyItems) },
    { label: 'Data retention', cell: (p) => `${formatLimit(p.limits.retentionDays)} days` },
    { label: 'Alert rules', cell: (p) => formatLimit(p.limits.alertRules) },
    {
      label: 'Sessions, network, connectivity & events',
      cell: (p) => (p.features.detailedPages ? 'yes' : 'no'),
    },
    {
      label: 'Journeys with drop-off causes',
      cell: (p) => (p.features.journeys ? 'yes' : 'no'),
    },
    { label: 'Rage taps & experience score', cell: () => 'yes' },
    { label: 'Releases page', cell: (p) => (p.features.releases ? 'yes' : 'no') },
    {
      label: 'Full request URLs & bodies',
      cell: (p) => (p.features.fullRequestDetails ? 'yes' : 'no'),
    },
    { label: 'Audit log', cell: (p) => (p.features.auditLog ? 'yes' : 'no') },
    { label: 'Support', cell: (p) => p.support },
  ];
  return (
    <div className="relative mt-8 overflow-x-auto rounded-2xl border border-line bg-panel">
      <table className="m-compare w-full min-w-160 border-collapse text-left text-sm">
        <thead>
          <tr className="border-b border-line">
            <th scope="col" className="px-4 py-3 text-xs font-medium text-ink-3">
              Feature
            </th>
            {plans.map((plan) => (
              <th
                key={plan.id}
                scope="col"
                className={`px-4 py-3 text-xs font-semibold ${plan.id === 'starter' ? 'text-series' : 'text-ink'}`}
              >
                {plan.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.label} className="border-b border-line last:border-b-0">
              <th scope="row" className="px-4 py-2.5 text-xs font-medium text-ink-2">
                {row.label}
              </th>
              {plans.map((plan) => (
                <td key={plan.id} className="px-4 py-2.5 text-ink-2 tabular">
                  <Cell value={row.cell(plan)} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Yes/no cells read as a tick or a dash, with words for screen readers. */
function Cell({ value }: { value: string }) {
  if (value === 'yes') {
    return (
      <>
        <CheckIcon className="size-4 text-good" />
        <span className="sr-only">Included</span>
      </>
    );
  }
  if (value === 'no') {
    return (
      <>
        <MinusIcon className="size-4 text-ink-3" />
        <span className="sr-only">Not included</span>
      </>
    );
  }
  return value;
}
