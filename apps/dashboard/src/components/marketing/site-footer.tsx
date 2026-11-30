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
    <footer className="border-t border-line bg-panel/40">
      <div className="mx-auto grid w-full max-w-7xl gap-12 px-5 py-16 sm:px-8 md:grid-cols-[1.2fr_repeat(3,auto)]">
        <div className="flex flex-col gap-3">
          <span className="flex items-center gap-2.5">
            <MarkIcon className="size-6 shrink-0 text-ink" />
            <span className="font-wide text-sm font-semibold tracking-tight text-ink">
              Mobile Observability
            </span>
          </span>
          <p className="max-w-xs text-sm leading-relaxed text-ink-3">
            Crashes, errors and startup performance for React Native and Expo apps. Self-hosted or
            on our cloud, your telemetry stays yours.
          </p>
        </div>
        {SECTIONS.map((section) => (
          <nav key={section.title} aria-label={section.title} className="flex flex-col gap-2.5">
            <h2 className="text-xs font-semibold tracking-widest text-ink-3 uppercase">
              {section.title}
            </h2>
            {section.links.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="w-fit rounded text-sm text-ink-2 transition-colors hover:text-ink"
              >
                {link.label}
              </Link>
            ))}
          </nav>
        ))}
      </div>
      <div className="border-t border-line">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-5 py-4 text-2xs text-ink-3 sm:px-8">
          <p>© {YEAR} Mobile Observability</p>
          <p>Built with care. Your telemetry never leaves your database unless you say so.</p>
        </div>
      </div>
    </footer>
  );
}
