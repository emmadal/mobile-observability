import Link from 'next/link';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { DASHBOARD_HOME } from '@/features/signup/service';
import { isWorkspaceUnclaimed } from '@/lib/auth/access-policy';
import { enabledSocialProviders } from '@/lib/auth/server';
import { getSessionUser } from '@/lib/auth/session';
import { isPublicSignupEnabled } from '@/lib/flags';
import { safeNextPath } from '@/lib/safe-next';
import { SignInForm } from '../auth-form';
import { PasskeySignInButton } from '../passkey-button';
import { SocialButtons } from '../social-buttons';

export const metadata = { title: 'Sign in' };

/** Messages for the ?error= codes Better Auth sends back from Google / GitHub. */
const OAUTH_ERRORS: Record<string, string> = {
  account_not_linked:
    'An account already uses this email. Sign in with your password (or reset it), then connect the provider from your Account page.',
  email_not_verified:
    'Your email is not verified with that provider. Verify it there, then try again.',
  unable_to_create_user:
    'Accounts are created by invitation. Ask the workspace owner for an invite link.',
  signup_disabled:
    'Accounts are created by invitation. Ask the workspace owner for an invite link.',
  access_denied: 'Sign-in was cancelled.',
  email_not_found:
    'That provider did not share an email address with us. Use another sign-in method.',
};

/** searchParams and the session are request-time reads, streamed in Suspense. */
export default function LoginPage({ searchParams }: PageProps<'/login'>) {
  return (
    <>
      <h1 className="font-wide text-xl font-semibold tracking-tight text-ink">Sign in</h1>
      <p className="mt-1.5 mb-8 text-sm text-ink-2">
        {isPublicSignupEnabled()
          ? 'Welcome back. Sign in to your workspace.'
          : 'Use the account your workspace owner gave you.'}
      </p>
      <Suspense fallback={<div className="h-56" />}>
        <LoginContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function LoginContent({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; reset?: string; error?: string }>;
}) {
  // Request-time render before any database read (the pool reads the clock).
  await connection();
  const [user, params, unclaimed] = await Promise.all([
    getSessionUser(),
    searchParams,
    isWorkspaceUnclaimed(),
  ]);
  // The proxy already redirects authenticated users away; this is the
  // server-verified backstop for direct visits and stale cookies.
  if (user) redirect(DASHBOARD_HOME);
  const linkClass = 'rounded font-medium text-ink underline underline-offset-4';
  return (
    <>
      {params.reset === '1' ? (
        <p
          role="status"
          className="mb-6 rounded-md border border-line bg-panel px-4 py-3 text-sm text-ink-2"
        >
          Password saved. Sign in with it to continue.
        </p>
      ) : null}
      {params.error ? (
        <p
          role="alert"
          className="mb-6 rounded-md border border-critical/40 bg-critical/10 px-4 py-3 text-sm text-ink"
        >
          {OAUTH_ERRORS[params.error] ?? 'Sign-in failed. Please try again.'}
        </p>
      ) : null}
      <PasskeySignInButton next={safeNextPath(params.next, DASHBOARD_HOME)} />
      <SocialButtons next={params.next} />
      {enabledSocialProviders().length === 0 ? (
        <div className="mt-3 mb-6 flex items-center gap-3 text-xs text-ink-3">
          <span className="h-px flex-1 bg-line" />
          or with email
          <span className="h-px flex-1 bg-line" />
        </div>
      ) : null}
      <SignInForm next={params.next} />
      <p className="mt-4 text-right text-xs">
        <Link href="/forgot-password" className={linkClass}>
          Forgot password?
        </Link>
      </p>
      <p className="mt-8 border-t border-line pt-5 text-xs text-ink-3">
        {isPublicSignupEnabled() ? (
          <>
            No account yet?{' '}
            <Link href="/signup" className={linkClass}>
              Create one for free
            </Link>
          </>
        ) : unclaimed ? (
          <>
            New instance with no account yet?{' '}
            <Link
              href="/signup"
              className="rounded font-medium text-ink underline underline-offset-4"
            >
              Set up this workspace
            </Link>
          </>
        ) : (
          'No account? Accounts are created by invitation. Ask the workspace owner for an invite link.'
        )}
      </p>
    </>
  );
}
