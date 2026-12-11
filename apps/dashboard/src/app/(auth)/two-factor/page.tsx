import { cookies } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { ArrowLeftIcon } from '@/components/icons';
import { DASHBOARD_HOME } from '@/features/signup/service';
import { getSessionUser } from '@/lib/auth/session';
import { TwoFactorForm } from './two-factor-form';

export const metadata = { title: 'Two-factor sign-in' };

/** The challenge cookie the twoFactor plugin sets after a correct password. */
const CHALLENGE_COOKIES = ['better-auth.two_factor', '__Secure-better-auth.two_factor'];

export default function TwoFactorPage({ searchParams }: PageProps<'/two-factor'>) {
  return (
    <>
      <h1 className="font-wide text-xl font-semibold tracking-tight text-ink">
        Two-factor sign-in
      </h1>
      <p className="mt-1.5 mb-8 text-sm text-ink-2">
        Enter the 6-digit code from your authenticator app.
      </p>
      <Suspense fallback={<div className="h-48" />}>
        <TwoFactorContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function TwoFactorContent({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  await connection();
  const [user, jar, params] = await Promise.all([getSessionUser(), cookies(), searchParams]);
  if (user) redirect(DASHBOARD_HOME);
  // Without a pending challenge there is nothing to verify: start over.
  if (!CHALLENGE_COOKIES.some((name) => jar.has(name))) redirect('/login');
  return (
    <>
      <TwoFactorForm next={params.next} />
      <p className="mt-8 border-t border-line pt-5 text-xs text-ink-3">
        <Link
          href="/login"
          className="inline-flex items-center gap-1.5 rounded font-medium text-ink-2 hover:text-ink"
        >
          <ArrowLeftIcon className="size-3.5" />
          Use another account
        </Link>
      </p>
    </>
  );
}
