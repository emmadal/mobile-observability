import Link from 'next/link';
import { MarkIcon } from '@/components/icons';

const YEAR = new Date().getFullYear();

const SECTIONS: { title: string; links: { href: string; label: string }[] }[] = [
  {
    title: 'Product',
    links: [
      { href: '/features/crashes', label: 'Crashes & errors' },
      { href: '/features/network', label: 'Network' },
      { href: '/features/sessions', label: 'Sessions & users' },
      { href: '/features/performance', label: 'Performance & releases' },
      { href: '/pricing', label: 'Pricing' },
    ],
  },
  {
    title: 'Developers',
    links: [{ href: '/docs/quickstart', label: 'Quickstart' }],
  },
  {
    title: 'Company',
    links: [
      { href: '/legal/terms', label: 'Terms' },
      { href: '/legal/privacy', label: 'Privacy' },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="relative border-t border-line bg-panel/40">
      <div className="mx-auto grid w-full max-w-7xl gap-12 px-5 py-14 sm:px-8 md:grid-cols-[1.4fr_repeat(3,auto)] md:gap-16">
        <div className="flex flex-col items-start gap-4">
          <Link href="/" className="flex items-center gap-2.5 rounded-md">
            <MarkIcon className="size-7 shrink-0 text-ink" />
            <span className="font-wide text-sm font-semibold tracking-tight text-ink">
              Mobile Observability
            </span>
          </Link>
          <p className="max-w-xs text-sm leading-relaxed text-ink-3">
            Crashes, errors and startup performance for React Native and Expo apps — self-hosted or
            on our cloud. Your telemetry stays yours.
          </p>
          <p className="inline-flex items-center gap-2 rounded-full border border-line bg-night px-3 py-1 text-2xs font-medium text-ink-2">
            <span className="relative flex size-2">
              <span className="relative inline-flex size-2 rounded-full bg-good" />
            </span>
            Self-hosted: nothing leaves your database
          </p>
        </div>
        {SECTIONS.map((section) => (
          <nav key={section.title} aria-label={section.title} className="flex flex-col gap-3">
            <h2 className="text-xs font-semibold tracking-widest text-ink-3 uppercase">
              {section.title}
            </h2>
            {section.links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="m-nav-link w-fit rounded text-sm text-ink-2 transition-colors hover:text-ink"
              >
                {link.label}
              </Link>
            ))}
          </nav>
        ))}
      </div>
      <div className="border-t border-line">
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-5 text-2xs text-ink-3 sm:px-8">
          <p>© {YEAR} Mobile Observability. All rights reserved.</p>
          <p>Built with care — MIT-licensed SDKs, one container, your own database.</p>
        </div>
      </div>
    </footer>
  );
}
