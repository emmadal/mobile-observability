import Link from 'next/link';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { emailForResetToken } from '@/features/signup/service';
import { ResetPasswordForm } from '../auth-form';

export const metadata = { title: 'Choose a password' };

type Params = {
  token?: string | string[];
  error?: string | string[];
  welcome?: string | string[];
  next?: string | string[];
};

/**
 * Better Auth redirects emailed links here with ?token= (or ?error=). Sign-up
 * links add welcome=1 and the page to continue to once the password is set.
 */
export default function ResetPasswordPage({ searchParams }: PageProps<'/reset-password'>) {
  return (
    <Suspense fallback={<div className="h-40" />}>
      <ResetContent searchParams={searchParams as Promise<Params>} />
    </Suspense>
  );
}

async function ResetContent({ searchParams }: { searchParams: Promise<Params> }) {
  // Request-time render before any database read (the pool reads the clock).
  await connection();
  const { token, error, welcome, next } = await searchParams;
  const isWelcome = welcome === '1';
  const title = isWelcome ? 'Choose your password' : 'Choose a new password';
  if (typeof token !== 'string' || error) {
    return (
      <>
        <h1 className="font-wide text-xl font-semibold tracking-tight text-ink">{title}</h1>
        <p className="mt-4 text-sm text-ink-2">
          This link has expired or was already used.{' '}
          <Link
            href={isWelcome ? '/signup' : '/forgot-password'}
            className="rounded font-medium text-ink underline underline-offset-4"
          >
            Ask for a new one
          </Link>
          .
        </p>
      </>
    );
  }
  const email = await emailForResetToken(token.slice(0, 256));
  return (
    <>
      <h1 className="font-wide text-xl font-semibold tracking-tight text-ink">{title}</h1>
      {email ? (
        <p className="mt-1.5 text-sm text-ink">
          For <span className="font-medium">{email}</span>
        </p>
      ) : null}
      <p className="mt-1.5 mb-8 text-sm text-ink-2">
        {isWelcome
          ? 'One last step: pick a password of at least 10 characters, then sign in with it.'
          : 'Every other session is signed out once you save. Then sign in with the new password.'}
      </p>
      <ResetPasswordForm
        token={token.slice(0, 256)}
        next={typeof next === 'string' ? next.slice(0, 512) : undefined}
      />
    </>
  );
}
