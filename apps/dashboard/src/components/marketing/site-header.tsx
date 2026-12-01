import { cookies } from 'next/headers';
import Link from 'next/link';
import { ArrowRightIcon, MarkIcon } from '@/components/icons';
import { MarketingMobileMenu, MarketingNav } from './nav-links';

const SESSION_COOKIES = [
  'better-auth.session_token',
  '__Secure-better-auth.session_token',
  '__Host-better-auth.session_token',
];

/**
 * Header of the public site: brand and mega menu on the left, account
 * actions on the right. Signed-in detection is the same optimistic cookie
 * check the proxy uses (the dashboard re-verifies the session). It turns to
 * glass once the page scrolls (.m-header), with a reading-progress hairline
 * above it (.m-progress).
 */
export async function SiteHeader() {
  const jar = await cookies();
  const signedIn = SESSION_COOKIES.some((name) => jar.has(name));
  return (
    <>
      <a
        href="#main"
        className="sr-only z-50 rounded-full bg-ink px-4 py-2 text-sm font-semibold text-night focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <div aria-hidden="true" className="m-progress" />
      <header className="m-header sticky top-0 z-30">
        <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
          <div className="flex items-center gap-8">
            <Link href="/" className="group flex items-center gap-2.5 rounded-md">
              <MarkIcon className="size-7 shrink-0 text-ink transition-transform duration-300 group-hover:scale-105" />
              <span className="font-wide text-sm font-semibold tracking-tight text-ink">
                Mobile Observability
              </span>
            </Link>
            <MarketingNav />
          </div>
          <div className="flex items-center gap-2">
            {signedIn ? (
              <Link href="/overview" className={`${primaryClass} hidden sm:inline-flex`}>
                Open dashboard
                <ArrowRightIcon className="size-3.5" />
              </Link>
            ) : (
              <>
                <Link
                  href="/login"
                  className="hidden h-9 items-center rounded-full px-3.5 text-sm font-medium text-ink-2 transition-colors hover:text-ink lg:inline-flex"
                >
                  Sign in
                </Link>
                <Link href="/signup" className={`${primaryClass} hidden sm:inline-flex`}>
                  Sign up free
                  <ArrowRightIcon className="size-3.5" />
                </Link>
              </>
            )}
            <MarketingMobileMenu signedIn={signedIn} />
          </div>
        </div>
      </header>
    </>
  );
}

const primaryClass =
  'm-shine m-cta h-9 items-center gap-1.5 rounded-full bg-ink px-4 text-sm font-semibold text-night transition-colors hover:bg-white';
