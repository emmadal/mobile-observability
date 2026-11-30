import { cookies } from 'next/headers';
import Link from 'next/link';
import { MarkIcon } from '@/components/icons';
import { MarketingNav } from './nav-links';

const SESSION_COOKIES = [
  'better-auth.session_token',
  '__Secure-better-auth.session_token',
  '__Host-better-auth.session_token',
];

/**
 * Header of the public site. Signed-in detection is the same optimistic
 * cookie check the proxy uses: a link for the dashboard shows when a session
 * cookie is present, and the dashboard itself re-verifies the session.
 * The mobile menu is a <details> element — no JavaScript anywhere.
 */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-night/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 w-full max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
        <Link href="/" className="flex items-center gap-2.5 rounded-md">
          <MarkIcon className="size-7 shrink-0 text-ink" />
          <span className="font-wide text-sm font-semibold tracking-tight text-ink">
            Mobile Observability
          </span>
        </Link>
        <MarketingNav />
        <SignedActions />
      </div>
    </header>
  );
}

async function SignedActions() {
  const jar = await cookies();
  const signedIn = SESSION_COOKIES.some((name) => jar.has(name));
  return (
    <div className="flex items-center gap-1.5">
      {signedIn ? (
        <Link href="/overview" className={headerButtonPrimary}>
          Open dashboard
        </Link>
      ) : (
        <>
          <Link
            href="/login"
            className="hidden h-8 items-center rounded-full px-3.5 text-sm font-medium text-ink-2 transition-colors hover:text-ink sm:inline-flex"
          >
            Sign in
          </Link>
          <Link href="/signup" className={headerButtonPrimary}>
            Sign up
          </Link>
        </>
      )}
    </div>
  );
}

const headerButtonPrimary =
  'inline-flex h-8 items-center rounded-full bg-ink px-4 text-sm font-semibold text-night transition-colors hover:bg-white';
