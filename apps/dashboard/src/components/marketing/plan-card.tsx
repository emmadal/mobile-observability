import Link from 'next/link';
import { CheckIcon } from '@/components/icons';
import type { PlanCard as PlanCardData } from './pricing-data';

/**
 * A pricing card in the Expo/Sentry style: plan name, big price, one CTA,
 * then the feature checklist. The featured card (Starter) carries an accent
 * border and a "most popular" badge. Hover lift and entrance animation come
 * from the .m-lift / in-view classes.
 */
export function PlanCard({
  plan,
  featured = false,
  cta,
}: {
  plan: PlanCardData;
  featured?: boolean;
  cta: { href: string; label: string; primary?: boolean };
}) {
  return (
    <div
      className={`m-lift relative flex h-full flex-col gap-5 rounded-2xl border bg-panel p-8 ${
        featured ? 'm-card-featured border-series/60 shadow-lg shadow-series/10' : 'border-line'
      }`}
    >
      {featured && (
        <span className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-series px-3 py-1 text-2xs font-semibold tracking-wide text-white">
          Most popular
        </span>
      )}
      <div className="flex flex-col gap-1">
        <h3 className="text-lg font-semibold text-ink">{plan.name}</h3>
        <p className="flex items-baseline gap-1.5">
          <span className="font-wide text-4xl font-semibold tracking-tight text-ink tabular">
            ${plan.priceUsd}
          </span>
          <span className="text-sm text-ink-3">/ month</span>
        </p>
        {plan.trialDays > 0 ? (
          <p className="text-xs font-medium text-good">
            {plan.trialDays}-day trial, no charge during it
          </p>
        ) : (
          <p className="text-xs text-ink-3">Free forever</p>
        )}
      </div>
      <p className="text-sm leading-relaxed text-ink-2">{plan.tagline}</p>
      <Link
        href={cta.href}
        className={`flex h-11 w-full items-center justify-center gap-2 rounded-full text-sm font-semibold transition-colors ${
          cta.primary
            ? 'bg-ink text-night hover:bg-white'
            : 'border border-line-strong text-ink-2 hover:border-ink-3 hover:text-ink'
        }`}
      >
        {cta.label}
        <span aria-hidden="true">→</span>
      </Link>
      <ul className="flex flex-col gap-2.5 border-t border-line pt-5">
        {plan.rows.map((row) => (
          <li
            key={row.text}
            className={`flex items-start gap-2.5 text-sm ${
              row.included ? 'text-ink-2' : 'text-ink-3/70'
            }`}
          >
            {row.included ? (
              <CheckIcon className="mt-0.5 size-4 shrink-0 text-good" />
            ) : (
              <span aria-hidden="true" className="mt-0.5 w-4 shrink-0 text-center text-ink-3">
                —
              </span>
            )}
            <span className={row.included ? '' : 'line-through decoration-line-strong'}>
              {row.text}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
