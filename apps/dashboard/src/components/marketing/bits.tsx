/** Small shared pieces of the marketing pages. */
import Link from 'next/link';
import type { ReactNode } from 'react';
import { ArrowRightIcon, CheckIcon } from '@/components/icons';
import { Reveal } from './reveal';

/** A ticked checklist row used across the marketing pages. */
export function IncludedPoint({ children }: { children: ReactNode }) {
  return (
    <li className="flex items-start gap-2.5 text-sm leading-relaxed text-ink-2">
      <CheckIcon className="mt-1 size-4 shrink-0 text-good" />
      <span>{children}</span>
    </li>
  );
}

export const heroButtonClass =
  'm-shine inline-flex h-12 items-center justify-center gap-2 rounded-full bg-ink px-7 text-base font-semibold text-night shadow-lg shadow-series/20 transition-colors hover:bg-white';

export const quietButtonClass =
  'inline-flex h-12 items-center justify-center gap-2 rounded-full border border-line-strong bg-panel/40 px-7 text-base font-medium text-ink-2 backdrop-blur transition-colors hover:border-ink-3 hover:text-ink';

/** Kicker + title + optional body, the section opener every marketing page uses. */
export function SectionHeading({
  kicker,
  title,
  body,
  center,
}: {
  kicker?: string;
  title: string;
  body?: ReactNode;
  center?: boolean;
}) {
  return (
    <div className={center ? 'mx-auto max-w-2xl text-center' : 'max-w-2xl'}>
      {kicker && (
        <p
          className={`flex items-center gap-2.5 text-xs font-semibold tracking-[0.2em] text-series uppercase ${center ? 'justify-center' : ''}`}
        >
          <span aria-hidden="true" className="h-px w-6 bg-linear-to-r from-transparent to-series" />
          {kicker}
          {center && (
            <span
              aria-hidden="true"
              className="h-px w-6 bg-linear-to-l from-transparent to-series"
            />
          )}
        </p>
      )}
      <h2
        className={`font-wide mt-3 text-3xl leading-[1.1] font-semibold tracking-tight text-ink text-balance sm:text-4xl lg:text-[2.75rem]`}
      >
        {title}
      </h2>
      {body && <p className="mt-4 text-base leading-relaxed text-ink-2 sm:text-lg">{body}</p>}
    </div>
  );
}

/** The closing call to action: a lit panel with a beam around it. */
export function CtaBlock({
  title,
  body,
  href = '/signup',
  label = 'Start free',
  secondary = { href: '/docs/quickstart', label: 'Read the quickstart' },
}: {
  title: string;
  body: string;
  href?: string;
  label?: string;
  secondary?: { href: string; label: string } | null;
}) {
  return (
    <div className="mx-auto w-full max-w-7xl px-5 py-20 sm:px-8 lg:py-24">
      <Reveal>
        <div className="m-beam rounded-3xl">
          <div className="m-cta-panel relative overflow-hidden rounded-3xl border border-line px-6 py-16 text-center sm:px-12 lg:py-20">
            <div
              aria-hidden="true"
              className="m-grid-bg pointer-events-none absolute inset-0 opacity-70"
            />
            <div className="relative mx-auto flex max-w-2xl flex-col items-center gap-6">
              <h2 className="font-wide text-3xl leading-[1.08] font-semibold tracking-tight text-ink text-balance sm:text-5xl">
                {title}
              </h2>
              <p className="max-w-xl text-base text-ink-2 sm:text-lg">{body}</p>
              <div className="mt-2 flex flex-wrap items-center justify-center gap-3">
                <Link href={href} className={`${heroButtonClass} m-cta`}>
                  {label}
                  <ArrowRightIcon className="size-4" />
                </Link>
                {secondary && (
                  <Link href={secondary.href} className={quietButtonClass}>
                    {secondary.label}
                  </Link>
                )}
              </div>
            </div>
          </div>
        </div>
      </Reveal>
    </div>
  );
}
