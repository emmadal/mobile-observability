import Link from 'next/link';
import { ArrowRightIcon, MarkIcon } from '@/components/icons';

const YEAR = new Date().getFullYear();

const SECTIONS: { title: string; links: { href: string; label: string }[] }[] = [
  {
    title: 'Product',
    links: [
      { href: '/features/crashes', label: 'Crashes & errors' },
      { href: '/features/sessions', label: 'Sessions & users' },
      { href: '/features/network', label: 'Network' },
      { href: '/features/performance', label: 'Performance & releases' },
      { href: '/features/journeys', label: 'Journeys' },
      { href: '/features/frustration', label: 'Rage taps & experience' },
      { href: '/features/connectivity', label: 'Connectivity' },
      { href: '/pricing', label: 'Pricing' },
    ],
  },
  {
    title: 'Developers',
    links: [
      { href: '/docs/quickstart', label: 'Quickstart' },
      { href: '/platforms/expo', label: 'Expo' },
      { href: '/platforms/react-native', label: 'React Native' },
      { href: '/platforms/flutter', label: 'Flutter' },
      { href: '/docs/quickstart#configure', label: 'Install the SDK' },
      { href: '/docs/quickstart#source-maps', label: 'Source maps' },
    ],
  },
  {
    title: 'Account',
    links: [
      { href: '/signup', label: 'Create an account' },
      { href: '/login', label: 'Sign in' },
      { href: '/forgot-password', label: 'Reset your password' },
    ],
  },
];

/**
 * The wordmark is SVG text stretched to the full width with textLength, so
 * it always shows whole, from 320 px phones to wide screens, without
 * guessing a font size per breakpoint.
 */
function Wordmark() {
  return (
    <svg
      viewBox="0 0 1200 210"
      aria-hidden="true"
      focusable="false"
      className="block w-full select-none"
    >
      <defs>
        <linearGradient id="footer-wordmark" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" className="[stop-color:var(--color-ink-3)]" stopOpacity="0.55" />
          <stop offset="100%" className="[stop-color:var(--color-ink-3)]" stopOpacity="0.04" />
        </linearGradient>
      </defs>
      <text
        x="600"
        y="168"
        textAnchor="middle"
        textLength="1180"
        lengthAdjust="spacingAndGlyphs"
        fill="url(#footer-wordmark)"
        className="font-wide font-semibold"
        fontSize="200"
        letterSpacing="-4"
      >
        OBSERVABILITY
      </text>
    </svg>
  );
}

export function SiteFooter() {
  return (
    <footer className="relative overflow-hidden border-t border-line bg-panel/40">
      <div className="mx-auto w-full max-w-7xl px-5 pt-16 sm:px-8">
        <div className="grid grid-cols-2 gap-x-6 gap-y-12 md:grid-cols-[1.3fr_repeat(3,auto)] md:gap-16">
          <div className="col-span-2 flex flex-col items-start gap-5 md:col-span-1">
            <Link href="/" className="flex items-center gap-2.5 rounded-md">
              <MarkIcon className="size-7 shrink-0 text-ink" />
              <span className="font-wide text-sm font-semibold tracking-tight text-ink">
                Mobile Observability
              </span>
            </Link>
            <p className="max-w-xs text-sm leading-relaxed text-ink-3">
              Crash reporting, sessions, network and performance monitoring for React Native, Expo
              and Flutter apps.
            </p>
            <Link
              href="/signup"
              className="m-cta inline-flex items-center gap-1.5 rounded-full border border-line-strong px-4 py-2 text-sm font-medium text-ink transition-colors hover:border-ink-3"
            >
              Start free
              <ArrowRightIcon className="size-3.5" />
            </Link>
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

        <div className="mt-16">
          <Wordmark />
        </div>
      </div>

      <div className="border-t border-line">
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-5 text-xs text-ink-3 sm:px-8">
          <p>© {YEAR} Mobile Observability. All rights reserved.</p>
          <nav aria-label="Legal" className="flex items-center gap-5">
            <Link href="/legal/terms" className="transition-colors hover:text-ink">
              Terms
            </Link>
            <Link href="/legal/privacy" className="transition-colors hover:text-ink">
              Privacy
            </Link>
          </nav>
        </div>
      </div>
    </footer>
  );
}
