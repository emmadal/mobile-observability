'use client';

import { useRouter } from 'next/navigation';
import { useActionState, useState } from 'react';
import {
  confirmTwoFactorSetup,
  deletePasskeyAction,
  disableTwoFactorAction,
  type PasswordActionState,
  recordPasskeyAddedAction,
  regenerateBackupCodesAction,
  startTwoFactorSetup,
  type TwoFactorSetupState,
} from '@/app/actions/security';
import { CheckIcon, KeyIcon } from '@/components/icons';
import { FormError, HealthBadge, labelClass } from '@/components/ui';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { PasskeyView } from '@/features/account/security';
import { CopyButton } from '@/features/telemetry/copy-button';
import { authClient } from '@/lib/auth/client';

const initialSetup: TwoFactorSetupState = {};
const initialPassword: PasswordActionState = {};

function BackupCodes({ codes }: { codes: string[] }) {
  return (
    <div className="rounded-md border border-warning/40 bg-warning/5 p-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm font-medium text-ink">Backup codes</p>
        <CopyButton value={codes.join('\n')} label="Copy all" />
      </div>
      <p className="mt-1 text-xs text-ink-2">
        Each code signs you in once if you lose your phone. They are shown only now: store them in
        your password manager.
      </p>
      <ul className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 font-mono text-sm text-ink sm:grid-cols-5">
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
    </div>
  );
}

function PasswordField({ id }: { id: string }) {
  return (
    <label htmlFor={id} className={labelClass}>
      Password
      <Input
        id={id}
        name="password"
        type="password"
        required
        autoComplete="current-password"
        className="mt-1.5"
      />
    </label>
  );
}

/** Off: password, then scan and confirm. On: regenerate codes or turn it off. */
export function TwoFactorSection({
  enabled,
  hasPassword,
}: {
  enabled: boolean;
  hasPassword: boolean;
}) {
  const [setup, setupAction, setupPending] = useActionState(startTwoFactorSetup, initialSetup);
  const [confirm, confirmAction, confirmPending] = useActionState(
    confirmTwoFactorSetup,
    initialSetup,
  );
  const [disable, disableAction, disablePending] = useActionState(
    disableTwoFactorAction,
    initialPassword,
  );
  const [codes, codesAction, codesPending] = useActionState(
    regenerateBackupCodesAction,
    initialPassword,
  );
  const [mode, setMode] = useState<'idle' | 'disable' | 'codes'>('idle');

  if (!hasPassword) {
    return (
      <p className="px-5 py-4 text-sm text-ink-2">
        Authenticator codes protect password sign-in. This account signs in with a provider only;
        add a passkey below, or set a password first.
      </p>
    );
  }

  if (enabled || confirm.done) {
    return (
      <div className="flex flex-col gap-4 px-5 py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <HealthBadge health="good" label="On: password sign-in asks for a code" />
          {mode === 'idle' && (
            <div className="flex gap-2">
              <Button type="button" variant="outline" size="lg" onClick={() => setMode('codes')}>
                New backup codes
              </Button>
              <Button
                type="button"
                variant="destructive"
                size="lg"
                onClick={() => setMode('disable')}
              >
                Turn off
              </Button>
            </div>
          )}
        </div>
        {confirm.done && setup.setup && <BackupCodes codes={setup.setup.backupCodes} />}
        {mode === 'codes' &&
          (codes.backupCodes ? (
            <BackupCodes codes={codes.backupCodes} />
          ) : (
            <form action={codesAction} className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <PasswordField id="codes-password" />
              </div>
              <Button
                type="submit"
                disabled={codesPending}
                className="h-10 px-4 text-[0.9375rem] font-semibold"
              >
                Replace backup codes
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-xs text-ink-3"
                onClick={() => setMode('idle')}
              >
                Cancel
              </Button>
            </form>
          ))}
        {mode === 'codes' && <FormError message={codes.error} />}
        {mode === 'disable' && (
          <>
            <form action={disableAction} className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <div className="flex-1">
                <PasswordField id="disable-password" />
              </div>
              <Button type="submit" variant="destructive" size="lg" disabled={disablePending}>
                Turn off two-factor
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="text-xs text-ink-3"
                onClick={() => setMode('idle')}
              >
                Cancel
              </Button>
            </form>
            <FormError message={disable.error} />
          </>
        )}
      </div>
    );
  }

  if (setup.setup) {
    const { qr, secret, backupCodes } = setup.setup;
    return (
      <div className="flex flex-col gap-5 px-5 py-4">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
          <svg
            viewBox={`-2 -2 ${qr.size + 4} ${qr.size + 4}`}
            role="img"
            aria-label="QR code for your authenticator app"
            className="size-44 shrink-0 rounded-lg bg-white p-1"
            shapeRendering="crispEdges"
          >
            <path d={qr.d} fill="#0b0d10" />
          </svg>
          <div className="flex flex-col gap-2 text-sm text-ink-2">
            <p>
              Scan the code with an authenticator app (1Password, Google Authenticator, Authy…),
              then enter the 6-digit code it shows.
            </p>
            <p className="text-xs text-ink-3">Can&apos;t scan? Enter this key in the app:</p>
            <p className="flex items-center gap-2">
              <code className="rounded bg-raised px-2 py-1 font-mono text-xs break-all text-ink">
                {secret}
              </code>
              <CopyButton value={secret} />
            </p>
          </div>
        </div>
        <BackupCodes codes={backupCodes} />
        <form action={confirmAction} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className={`${labelClass} flex-1`} htmlFor="totp-confirm-code">
            Code from the app
            <Input
              id="totp-confirm-code"
              name="code"
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9 ]{6,8}"
              maxLength={8}
              className="mt-1.5 font-mono tracking-widest"
            />
          </label>
          <Button
            type="submit"
            disabled={confirmPending}
            className="h-10 px-4 text-[0.9375rem] font-semibold"
          >
            Turn on
          </Button>
        </form>
        <FormError message={confirm.error} />
      </div>
    );
  }

  return (
    <div className="px-5 py-4">
      <p className="mb-3 text-sm text-ink-2">
        Off. Add an authenticator app so a stolen password is not enough to sign in.
      </p>
      <form action={setupAction} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <PasswordField id="setup-password" />
        </div>
        <Button
          type="submit"
          disabled={setupPending}
          className="h-10 px-4 text-[0.9375rem] font-semibold"
        >
          Set up
        </Button>
      </form>
      <div className="mt-3">
        <FormError message={setup.error} />
      </div>
    </div>
  );
}

/** Passkeys: register one here (WebAuthn in the browser), remove from the list. */
export function PasskeysSection({ passkeys }: { passkeys: PasskeyView[] }) {
  const router = useRouter();
  const [name, setName] = useState('');
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function add(): Promise<void> {
    setPending(true);
    setMessage(null);
    const trimmed = name.trim() || undefined;
    const result = await authClient.passkey.addPasskey({ name: trimmed });
    if (result?.error) {
      setPending(false);
      if (/cancel|abort|not allowed/i.test(result.error.message ?? '')) return;
      setMessage({ ok: false, text: 'The passkey was not added. Try again.' });
      return;
    }
    setPending(false);
    // The registration itself runs in the browser; the audit entry is written
    // server-side (spec 1.3). Best-effort: it must not block the UI.
    const audit = new FormData();
    if (trimmed) audit.set('name', trimmed);
    await recordPasskeyAddedAction(audit);
    setName('');
    setMessage({ ok: true, text: 'Passkey added. You can now sign in with it.' });
    router.refresh();
  }

  return (
    <div className="flex flex-col">
      {passkeys.length === 0 ? (
        <p className="px-5 py-4 text-sm text-ink-2">
          No passkey yet. A passkey signs you in with your fingerprint, face or device PIN, and
          cannot be phished.
        </p>
      ) : (
        <ul>
          {passkeys.map((key) => (
            <li
              key={key.id}
              className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3"
            >
              <div className="flex items-center gap-3">
                <span className="flex size-8 items-center justify-center rounded-md border border-line text-ink-2">
                  <KeyIcon className="size-4" />
                </span>
                <span>
                  <span className="block text-sm font-medium text-ink">{key.name}</span>
                  <span className="block text-2xs text-ink-3">
                    {key.synced ? 'Synced passkey' : 'This device only'}
                    {key.createdAt ? `, added ${key.createdAt.toISOString().slice(0, 10)}` : ''}
                  </span>
                </span>
              </div>
              <form action={deletePasskeyAction}>
                <input type="hidden" name="passkeyId" value={key.id} />
                <Button type="submit" variant="destructive" aria-label={`Remove ${key.name}`}>
                  Remove
                </Button>
              </form>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-end">
        <label className={`${labelClass} flex-1`} htmlFor="passkey-name">
          Name (optional)
          <Input
            id="passkey-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={60}
            placeholder="MacBook, iPhone, YubiKey"
            className="mt-1.5"
          />
        </label>
        <Button
          type="button"
          onClick={add}
          disabled={pending}
          className="h-10 px-4 text-[0.9375rem] font-semibold"
        >
          {pending ? 'Waiting for your device' : 'Add a passkey'}
        </Button>
      </div>
      {message && (
        <p
          role="status"
          className={`flex items-center gap-1.5 px-5 pb-4 text-xs ${message.ok ? 'text-good' : 'text-critical'}`}
        >
          {message.ok && <CheckIcon className="size-3.5" />}
          {message.text}
        </p>
      )}
    </div>
  );
}
