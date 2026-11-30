/** Small shared pieces of the marketing pages. */
import Link from 'next/link';
import type { ReactNode } from 'react';
import { CheckIcon } from '@/components/icons';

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
  'inline-flex h-12 items-center justify-center gap-2 rounded-full bg-ink px-7 text-base font-semibold text-night transition-colors hover:bg-white';

export const quietButtonClass =
  'inline-flex h-12 items-center justify-center gap-2 rounded-full border border-line-strong px-7 text-base font-medium text-ink-2 transition-colors hover:border-ink-3 hover:text-ink';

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
        <p className="text-xs font-semibold tracking-[0.2em] text-series uppercase">{kicker}</p>
      )}
      <h2
        className={`font-wide mt-3 text-3xl leading-[1.1] font-semibold tracking-tight text-ink sm:text-4xl ${center ? 'text-balance' : ''}`}
      >
        {title}
      </h2>
      {body && <p className="mt-4 text-base leading-relaxed text-ink-2 sm:text-lg">{body}</p>}
    </div>
  );
}

/** The primary call to action block at the bottom of marketing pages. */
export function CtaBlock({
  title,
  body,
  href = '/signup',
  label = 'Start free',
}: {
  title: string;
  body: string;
  href?: string;
  label?: string;
}) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col items-center gap-6 px-5 py-24 text-center sm:px-8">
      <h2 className="font-wide text-3xl leading-[1.1] font-semibold tracking-tight text-ink text-balance sm:text-4xl">
        {title}
      </h2>
      <p className="max-w-xl text-base text-ink-2 sm:text-lg">{body}</p>
      <Link href={href} className={`${heroButtonClass} m-cta`}>
        {label}
        <span aria-hidden="true">→</span>
      </Link>
    </div>
  );
}
