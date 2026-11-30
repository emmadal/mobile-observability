/** Small shared pieces of the marketing pages. */
import Link from 'next/link';
import type { ReactNode } from 'react';

export const heroButtonClass =
  'inline-flex h-11 items-center justify-center rounded-md bg-ink px-6 text-sm font-semibold text-night transition-colors hover:bg-white';

export const quietButtonClass =
  'inline-flex h-11 items-center justify-center rounded-md border border-line-strong px-6 text-sm font-medium text-ink-2 transition-colors hover:border-ink-3 hover:text-ink';

/** Kicker + title + optional body, the section opener every marketing page uses. */
export function SectionHeading({
  kicker,
  title,
  body,
}: {
  kicker?: string;
  title: string;
  body?: ReactNode;
}) {
  return (
    <div className="max-w-2xl">
      {kicker && (
        <p className="text-2xs font-semibold tracking-widest text-series uppercase">{kicker}</p>
      )}
      <h2 className="font-wide mt-2 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
        {title}
      </h2>
      {body && <p className="mt-3 text-sm text-ink-2">{body}</p>}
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
    <div className="mx-auto flex w-full max-w-3xl flex-col items-center gap-5 px-5 py-20 text-center sm:px-8">
      <h2 className="font-wide text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
        {title}
      </h2>
      <p className="max-w-xl text-sm text-ink-2">{body}</p>
      <Link href={href} className={heroButtonClass}>
        {label}
      </Link>
    </div>
  );
}
