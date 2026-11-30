import Link from 'next/link';
import { ForgotPasswordForm } from '../auth-form';

export const metadata = { title: 'Reset your password' };

export default function ForgotPasswordPage() {
  return (
    <>
      <h1 className="font-wide text-xl font-semibold tracking-tight text-ink">
        Reset your password
      </h1>
      <p className="mt-1.5 mb-8 text-sm text-ink-2">
        Enter your account email and we will send you a link to choose a new password.
      </p>
      <ForgotPasswordForm />
      <p className="mt-8 border-t border-line pt-5 text-xs text-ink-3">
        Remembered it?{' '}
        <Link href="/login" className="rounded font-medium text-ink underline underline-offset-4">
          Sign in
        </Link>
      </p>
    </>
  );
}
