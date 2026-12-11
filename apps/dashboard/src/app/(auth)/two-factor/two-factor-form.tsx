'use client';

import { useActionState, useState } from 'react';
import { type TwoFactorFormState, verifyTwoFactorSignIn } from '@/app/actions/auth';
import { FormError, labelClass } from '@/components/ui';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const initialState: TwoFactorFormState = {};

/** Authenticator code by default; a single-use backup code as the fallback. */
export function TwoFactorForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(verifyTwoFactorSignIn, initialState);
  const [method, setMethod] = useState<'totp' | 'backup'>('totp');
  const totp = method === 'totp';
  return (
    <form action={action} className="flex flex-col gap-5">
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <input type="hidden" name="method" value={method} />
      <label className={labelClass} htmlFor="two-factor-code">
        {totp ? 'Authentication code' : 'Backup code'}
        <Input
          key={method}
          id="two-factor-code"
          name="code"
          required
          autoFocus
          autoComplete="one-time-code"
          inputMode={totp ? 'numeric' : 'text'}
          pattern={totp ? '[0-9 ]{6,8}' : undefined}
          maxLength={totp ? 8 : 32}
          placeholder={totp ? '123 456' : 'xxxxx-xxxxx'}
          className="mt-1.5 font-mono tracking-widest"
        />
      </label>
      <label className="flex items-center gap-2.5 text-sm text-ink-2">
        <input type="checkbox" name="trustDevice" className="size-4 accent-ink" />
        Trust this browser for 30 days
      </label>
      <FormError message={state.error} />
      <Button
        type="submit"
        disabled={pending}
        className="h-10 w-full px-4 text-[0.9375rem] font-semibold"
      >
        {pending ? 'Checking' : 'Verify and sign in'}
      </Button>
      <Button
        type="button"
        variant="link"
        onClick={() => setMethod(totp ? 'backup' : 'totp')}
        className="h-auto self-start justify-start px-0 text-xs font-medium text-ink-2 underline underline-offset-4 hover:text-ink"
      >
        {totp ? 'Use a backup code instead' : 'Use your authenticator app instead'}
      </Button>
    </form>
  );
}
