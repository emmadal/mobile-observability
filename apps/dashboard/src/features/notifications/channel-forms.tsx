'use client';

import { useActionState, useState } from 'react';
import {
  type ChannelFormState,
  type ChannelTestState,
  createChannelAction,
  deleteChannelAction,
  testChannelAction,
} from '@/app/actions/notifications';
import {
  dangerButtonClass,
  FormError,
  inputClass,
  labelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from '@/components/ui';
import { CopyField } from '@/features/projects/copy-field';

type Kind = 'email' | 'slack' | 'webhook' | 'pagerduty';

const KINDS: { id: Kind; label: string; help: string }[] = [
  { id: 'email', label: 'Email', help: 'Members of this workspace receive an email.' },
  {
    id: 'slack',
    label: 'Slack',
    help: 'Create an incoming webhook in Slack (Apps, Incoming Webhooks) and paste its URL.',
  },
  {
    id: 'webhook',
    label: 'Webhook',
    help: 'We POST a signed JSON body to your HTTPS endpoint. The signing secret is shown once.',
  },
  {
    id: 'pagerduty',
    label: 'PagerDuty',
    help: 'Add an Events API v2 integration to a PagerDuty service and paste its integration key.',
  },
];

const initialCreate: ChannelFormState = {};
const initialTest: ChannelTestState = {};

/** Owner-only form that adds a channel; the kind decides which fields show. */
export function AddChannelForm({
  members,
}: {
  members: { userId: string; name: string; email: string }[];
}) {
  const [kind, setKind] = useState<Kind>('email');
  const [state, action, pending] = useActionState(createChannelAction, initialCreate);
  const current = KINDS.find((entry) => entry.id === kind) ?? KINDS[0];

  return (
    <div className="border-t border-line px-5 py-4">
      {/* React resets the form after the action: bring the kind back with it. */}
      <form action={action} onReset={() => setKind('email')} className="flex flex-col gap-4">
        <fieldset>
          <legend className={labelClass}>Add a channel</legend>
          <div className="mt-2 flex flex-wrap gap-2">
            {KINDS.map((entry) => (
              <label
                key={entry.id}
                className="cursor-pointer rounded-full border border-line-strong px-3 py-1.5 text-xs font-medium text-ink-2 transition-colors hover:text-ink has-checked:border-ink has-checked:bg-raised has-checked:text-ink has-focus-visible:outline-2 has-focus-visible:outline-focus"
              >
                <input
                  type="radio"
                  name="kind"
                  value={entry.id}
                  defaultChecked={entry.id === 'email'}
                  onChange={() => setKind(entry.id)}
                  className="sr-only"
                />
                {entry.label}
              </label>
            ))}
          </div>
          <p className="mt-2 text-xs text-ink-3">{current?.help}</p>
        </fieldset>

        <label className={labelClass}>
          Name
          <input
            name="name"
            required
            maxLength={60}
            placeholder={kind === 'email' ? 'On-call engineers' : `${current?.label} alerts`}
            className={inputClass}
          />
        </label>

        {kind === 'email' ? (
          <fieldset>
            <legend className={labelClass}>Recipients</legend>
            <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
              {members.map((entry) => (
                <label key={entry.userId} className="flex items-center gap-2 text-sm text-ink-2">
                  <input
                    type="checkbox"
                    name="recipientUserIds"
                    value={entry.userId}
                    className="size-4 accent-ink"
                  />
                  <span className="truncate">
                    {entry.name || entry.email}
                    <span className="ml-1.5 text-xs text-ink-3">{entry.email}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        ) : (
          <label className={labelClass}>
            {kind === 'pagerduty' ? 'Integration key' : 'Webhook URL'}
            <input
              name="target"
              required
              type={kind === 'pagerduty' ? 'password' : 'url'}
              autoComplete="off"
              spellCheck={false}
              placeholder={
                kind === 'slack'
                  ? 'https://hooks.slack.com/services/...'
                  : kind === 'webhook'
                    ? 'https://example.com/hooks/alerts'
                    : '32 characters'
              }
              className={`${inputClass} font-mono text-sm`}
            />
          </label>
        )}

        <div className="flex items-center gap-3">
          <button type="submit" disabled={pending} className={primaryButtonClass}>
            {pending ? 'Adding' : 'Add channel'}
          </button>
        </div>
      </form>

      {state.error && (
        <div className="mt-3">
          <FormError message={state.error} />
        </div>
      )}
      {state.created && (
        <div className="mt-4 rounded-md border border-good/40 bg-good/5 p-4 text-sm text-ink-2">
          <p>
            <span className="font-medium text-ink">{state.created.name}</span> is ready. Send a test
            to check it.
          </p>
          {state.created.signingSecret && (
            <div className="mt-3">
              <CopyField
                label="Signing secret"
                value={state.created.signingSecret}
                note="Shown once. To verify a request, compute HMAC-SHA256 of t, a dot and the raw body with this secret, and compare it with v1 in the X-Mobs-Signature header."
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Test and remove buttons of one channel (owner-only). */
export function ChannelActions({ channelId, name }: { channelId: string; name: string }) {
  const [state, action, pending] = useActionState(testChannelAction, initialTest);
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="flex flex-col items-end gap-1.5">
      <div className="flex items-center gap-2">
        <form action={action}>
          <input type="hidden" name="channelId" value={channelId} />
          <button type="submit" disabled={pending} className={secondaryButtonClass}>
            {pending ? 'Sending' : 'Send test'}
          </button>
        </form>
        {confirming ? (
          <form action={deleteChannelAction} className="flex items-center gap-2">
            <input type="hidden" name="channelId" value={channelId} />
            <button type="submit" className={dangerButtonClass}>
              Remove {name}
            </button>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="text-xs text-ink-3 hover:text-ink"
            >
              Cancel
            </button>
          </form>
        ) : (
          <button type="button" onClick={() => setConfirming(true)} className={dangerButtonClass}>
            Remove
          </button>
        )}
      </div>
      {state.message && (
        <p role="status" className={`text-2xs ${state.ok ? 'text-good' : 'text-critical'}`}>
          {state.message}
        </p>
      )}
    </div>
  );
}
