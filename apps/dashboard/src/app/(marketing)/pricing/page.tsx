import { cookies } from 'next/headers';
import Link from 'next/link';
import {
  CtaBlock,
  heroButtonClass,
  quietButtonClass,
  SectionHeading,
} from '@/components/marketing/bits';
import { planCards } from '@/components/marketing/pricing-data';

export const metadata = {
  title: 'Pricing',
  description:
    'Free, Starter ($5/mo) and Enterprise ($20/mo). Every plan includes the whole product; paid plans raise the ceilings and start with a 7-day trial.',
};

const SESSION_COOKIES = [
  'better-auth.session_token',
  '__Secure-better-auth.session_token',
  '__Host-better-auth.session_token',
];

export default function PricingPage() {
  return (
    <>
      <section className="border-b border-line">
        <div className="mx-auto w-full max-w-5xl px-5 py-16 sm:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="m-fade text-2xs font-semibold tracking-widest text-series uppercase">
              Pricing
            </p>
            <h1 className="font-wide m-rise m-delay-1 mt-4 text-4xl leading-[1.02] font-semibold tracking-tight text-ink text-balance sm:text-5xl">
              The whole product on every plan.
            </h1>
            <p className="m-rise m-delay-2 mt-5 text-lg text-ink-2">
              Paid plans only raise the ceilings — more projects, more items, longer retention — and
              every subscription starts with a 7-day trial. Prices are per month, billed through
              Stripe.
            </p>
          </div>
          <Cards />
        </div>
      </section>

      <section className="border-b border-line bg-panel/30">
        <div className="mx-auto w-full max-w-3xl px-5 py-12 sm:px-8">
          <SectionHeading
            kicker="Good to know"
            title="No seats, no overage surprises"
            body="A plan is per workspace, not per seat: invite the whole team. When a limit is reached the app tells you what to do; nothing is ever deleted because of a downgrade."
          />
          <ul className="mt-6 grid gap-2.5 text-sm text-ink-2 sm:grid-cols-2">
            <li>· Cancel any time; the plan stays until the period ends.</li>
            <li>· A failed payment keeps the plan for a while, then falls back to Free.</li>
            <li>· Over the item quota, collection pauses instead of deleting or billing extra.</li>
            <li>· Self-hosted? Plans and limits are simply off; everything is unlimited.</li>
          </ul>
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
    <div className="mt-12 grid gap-4 md:grid-cols-3">
      {cards.map((card, index) => (
        <div
          key={card.id}
          className={`m-rise ${['m-delay-1', 'm-delay-2', 'm-delay-3'][index]} m-lift flex flex-col gap-4 rounded-2xl border bg-panel p-8 ${
            card.id === 'starter' ? 'border-series' : 'border-line'
          }`}
        >
          <div className="flex items-baseline justify-between gap-2">
            <h2 className="text-lg font-semibold text-ink">{card.name}</h2>
            <p className="font-wide text-2xl font-semibold tracking-tight text-ink">
              ${card.priceUsd}
              <span className="text-2xs font-normal text-ink-3">/mo</span>
            </p>
          </div>
          <p className="text-xs text-ink-2">{card.tagline}</p>
          {card.trialDays > 0 && (
            <p className="text-2xs font-medium text-good">
              {card.trialDays}-day trial, no charge during it
            </p>
          )}
          <ul className="flex flex-col gap-1.5 border-t border-line pt-4 text-2xs text-ink-2">
            {card.rows.map((row) => (
              <li key={row} className="flex items-start gap-2">
                <span aria-hidden="true" className="mt-px text-series">
                  ·
                </span>
                {row}
              </li>
            ))}
          </ul>
          <PlanCta cardId={card.id} signedIn={signedIn} />
        </div>
      ))}
    </div>
  );
}

/**
 * The call to action per plan (AC-7). Free goes to sign-up. A paid plan goes
 * to sign-up with the picked plan; after verifying, the workspace continues
 * to Stripe Checkout. Once billing is enabled (T16), a signed-in owner goes
 * straight to Checkout instead.
 */
function PlanCta({ cardId, signedIn }: { cardId: string; signedIn: boolean }) {
  if (cardId === 'free') {
    return (
      <Link
        href={signedIn ? '/overview' : '/signup'}
        className={signedIn ? quietButtonClass : heroButtonClass}
      >
        {signedIn ? 'Open dashboard' : 'Start free'}
      </Link>
    );
  }
  if (signedIn) {
    // T17 routes owners straight to Checkout once Stripe is configured; until
    // then the billing section is where the plan is picked up.
    return (
      <Link href="/settings#billing" className={quietButtonClass}>
        Choose {cardId === 'starter' ? 'Starter' : 'Enterprise'} in Settings
      </Link>
    );
  }
  return (
    <Link
      href={`/signup?plan=${cardId}`}
      className={cardId === 'starter' ? heroButtonClass : quietButtonClass}
    >
      Start with {cardId === 'starter' ? 'Starter' : 'Enterprise'}
    </Link>
  );
}
