'use client';

import { useActionState, useState } from 'react';
import {
  connectSignInMethod,
  type UnlinkMethodState,
  unlinkSignInMethod,
} from '@/app/actions/account';
import { CheckIcon, ProviderMark } from '@/components/icons';
import { FormError, secondaryButtonClass } from '@/components/ui';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import type { SignInMethodRow } from './service';

function StatusBadge({ connected }: { connected: boolean }) {
  return connected ? (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-good/10 px-2 py-0.5 text-2xs font-medium text-good ring-1 ring-good/30 ring-inset">
      <CheckIcon className="size-3" />
      Connected
    </span>
  ) : (
    <span className="inline-flex items-center rounded-full px-2 py-0.5 text-2xs font-medium text-ink-3 ring-1 ring-line ring-inset">
      Not connected
    </span>
  );
}

/** Confirms, then removes one sign-in method through the Server Action. */
function UnlinkMethod({ label, accountId }: { label: string; accountId: string }) {
  const [state, action, pending] = useActionState<UnlinkMethodState, FormData>(
    unlinkSignInMethod,
    {},
  );
  return (
    <>
      <AlertDialog>
        <AlertDialogTrigger className={secondaryButtonClass}>Remove</AlertDialogTrigger>
        <AlertDialogContent size="sm">
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {label}?</AlertDialogTitle>
            <AlertDialogDescription>
              You will no longer be able to sign in with {label.toLowerCase()}. This cannot be
              undone here — connect it again to undo.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <form action={action} className="contents">
              <input type="hidden" name="accountId" value={accountId} />
              <AlertDialogAction type="submit" variant="destructive" disabled={pending}>
                {pending ? 'Removing…' : 'Remove'}
              </AlertDialogAction>
            </form>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {state.error && <FormError message={state.error} />}
    </>
  );
}

/**
 * Settings → Account: every way in, with connect and remove actions. Removing
 * the last method is refused server-side; its button is not rendered here.
 */
export function SignInMethodsPanel({ methods }: { methods: SignInMethodRow[] }) {
  const [connecting, setConnecting] = useState<string | null>(null);
  return (
    <ul className="mt-4 border-t border-line">
      {methods.map((method) => (
        <li
          key={method.id}
          className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line px-5 py-3 last:border-b-0"
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-md border border-line text-ink-2">
            <ProviderMark provider={method.id} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-medium text-ink">{method.label}</span>
            {method.id === 'credential' && (
              <span className="block text-2xs text-ink-3">The address and password on file.</span>
            )}
          </span>
          <StatusBadge connected={method.connected} />
          {method.connected ? (
            method.canDisconnect && method.accountId ? (
              <UnlinkMethod label={method.label} accountId={method.accountId} />
            ) : null
          ) : (
            <form action={connectSignInMethod}>
              <input type="hidden" name="provider" value={method.id} />
              <button
                type="submit"
                disabled={connecting !== null}
                onClick={() => setConnecting(method.id)}
                className={secondaryButtonClass}
              >
                {connecting === method.id ? 'Redirecting…' : 'Connect'}
              </button>
            </form>
          )}
        </li>
      ))}
    </ul>
  );
}
