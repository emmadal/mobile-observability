'use client';

import { useActionState } from 'react';
import { type RotateKeyState, rotateKeyAction } from '@/app/actions/projects';
import { secondaryButtonClass } from '@/components/ui';
import type { KeyFramework } from '@/server/keys/keys';
import { CopyField } from './copy-field';
import { envLine, FLUTTER_ENV } from './env-snippet';

const initialState: RotateKeyState = {};

interface RotateKeyFormProps {
  projectId: string;
  kind: 'ingest' | 'upload';
  framework?: KeyFramework;
  label: string;
  description: string;
  /** The row around it names the key: show `description` as a small hint beside the button. */
  buttonOnly?: boolean;
}

/** Owner-only rotation. The new key is rendered once, from the action state. */
export function RotateKeyForm({
  projectId,
  kind,
  framework,
  label,
  description,
  buttonOnly = false,
}: RotateKeyFormProps) {
  const [state, action, pending] = useActionState(rotateKeyAction, initialState);
  const flutter = kind === 'ingest' && framework === 'flutter';
  const value =
    kind === 'upload'
      ? envLine('uploadToken', state.key ?? '')
      : flutter
        ? `--dart-define=${FLUTTER_ENV.ingestKey}=${state.key}`
        : envLine('ingestKey', state.key ?? '');

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {buttonOnly ? (
          <p className="text-2xs text-ink-3">{description}</p>
        ) : (
          <div>
            <p className="text-xs font-medium text-ink">{label}</p>
            <p className="text-2xs text-ink-3">{description}</p>
          </div>
        )}
        <form action={action}>
          <input type="hidden" name="projectId" value={projectId} />
          <input type="hidden" name="kind" value={kind} />
          {kind === 'ingest' && framework && (
            <input type="hidden" name="framework" value={framework} />
          )}
          <button
            type="submit"
            disabled={pending}
            aria-label={buttonOnly ? `Rotate the ${label}` : undefined}
            className={secondaryButtonClass}
          >
            {pending ? 'Rotating…' : kind === 'ingest' ? 'Rotate key' : 'New token'}
          </button>
        </form>
      </div>

      {state.error && (
        <p role="alert" className="text-2xs text-critical">
          {state.error}
        </p>
      )}

      {state.key && (
        <CopyField
          label={
            kind === 'upload'
              ? 'New secret upload token'
              : flutter
                ? 'New Flutter public ingest key'
                : 'New React Native public ingest key'
          }
          value={value}
          note="Shown once. The previous key for this SDK stopped working."
        />
      )}
    </div>
  );
}
