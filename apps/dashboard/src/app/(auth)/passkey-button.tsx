'use client';

import { useState } from 'react';
import { KeyIcon } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { authClient } from '@/lib/auth/client';

/**
 * "Sign in with a passkey": a WebAuthn ceremony in the browser (discoverable
 * credentials, so no email is needed), then a full navigation so the new
 * session cookie is picked up by the server components. `next` was already
 * sanitised by the page.
 */
export function PasskeySignInButton({ next }: { next: string }) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signIn(): Promise<void> {
    setPending(true);
    setError(null);
    const result = await authClient.signIn.passkey();
    if (result?.error) {
      setPending(false);
      setError(
        /cancel|abort|not allowed/i.test(result.error.message ?? '')
          ? null
          : 'That passkey could not sign you in. Try another sign-in method.',
      );
      return;
    }
    window.location.assign(next);
  }

  return (
    <div className="mb-3">
      <Button
        type="button"
        variant="outline"
        onClick={signIn}
        disabled={pending}
        className="h-10 w-full gap-2 bg-panel text-[0.9375rem] font-medium text-ink dark:bg-panel dark:hover:bg-panel"
      >
        <KeyIcon className="size-4" />
        {pending ? 'Waiting for your passkey' : 'Sign in with a passkey'}
      </Button>
      {error ? (
        <p role="alert" className="mt-2 text-xs text-critical">
          {error}
        </p>
      ) : null}
    </div>
  );
}
