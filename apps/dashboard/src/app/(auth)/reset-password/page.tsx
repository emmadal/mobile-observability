import Link from 'next/link';
import { Suspense } from 'react';
import { ResetPasswordForm } from '../auth-form';

export const metadata = { title: 'Choose a new password' };

/** Better Auth redirects the emailed link here with ?token= (or ?error=). */
export default function ResetPasswordPage({ searchParams }: PageProps<'/reset-password'>) {
  return (
    <>
      <h1 className="font-wide text-xl font-semibold tracking-tight text-ink">
        Choose a new password
      </h1>
      <Suspense fallback={<div className="h-40" />}>
        <ResetContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function ResetContent({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[]; error?: string | string[] }>;
}) {
  const { token, error } = await searchParams;
  if (typeof token !== 'string' || error) {
    return (
      <p className="mt-4 text-sm text-ink-2">
        This reset link has expired or was already used.{' '}
        <Link
          href="/forgot-password"
          className="rounded font-medium text-ink underline underline-offset-4"
        >
          Ask for a new one
        </Link>
        .
      </p>
    );
  }
  return (
    <>
      <p className="mt-1.5 mb-8 text-sm text-ink-2">
        Every other session is signed out once you save.
      </p>
      <ResetPasswordForm token={token.slice(0, 256)} />
    </>
  );
}
