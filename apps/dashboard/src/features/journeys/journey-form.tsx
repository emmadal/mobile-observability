'use client';

import { useActionState, useId, useState } from 'react';
import { type CreateJourneyState, createJourneyAction } from '@/app/actions/journeys';
import { CloseIcon } from '@/components/icons';
import {
  FieldError,
  FormError,
  inputClass,
  labelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from '@/components/ui';
import { MAX_JOURNEY_NAME_LENGTH, MAX_JOURNEY_STEPS, MAX_STEP_NAME_LENGTH } from './model';

const initialState: CreateJourneyState = {};

interface StepRow {
  key: number;
  kind: 'screen' | 'event';
}

const selectClass =
  'block h-10 rounded-md border border-line-strong bg-night px-2.5 text-sm text-ink outline-none transition-colors hover:border-ink-3 focus:border-focus focus:ring-2 focus:ring-focus/30';

/**
 * New journey: a project, a name and 2 to 8 ordered steps, each a screen
 * (route name) or an event (logEvent name). Names seen in the last 7 days
 * are offered as suggestions.
 */
export function JourneyForm({
  projects,
  screens,
  events,
}: {
  projects: { id: string; name: string }[];
  screens: string[];
  events: string[];
}) {
  const [state, action, pending] = useActionState(createJourneyAction, initialState);
  const [rows, setRows] = useState<StepRow[]>([
    { key: 1, kind: 'screen' },
    { key: 2, kind: 'screen' },
    { key: 3, kind: 'event' },
  ]);
  const [nextKey, setNextKey] = useState(4);
  const baseId = useId();

  const addRow = () => {
    if (rows.length >= MAX_JOURNEY_STEPS) return;
    setRows([...rows, { key: nextKey, kind: 'screen' }]);
    setNextKey(nextKey + 1);
  };
  const removeRow = (key: number) => setRows(rows.filter((row) => row.key !== key));
  const setKind = (key: number, kind: StepRow['kind']) =>
    setRows(rows.map((row) => (row.key === key ? { ...row, kind } : row)));

  return (
    <form action={action} className="flex flex-col gap-4 px-5 pt-3 pb-5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className={labelClass}>
          Project
          <select name="projectId" required className={`${selectClass} mt-1.5 w-full`}>
            {projects.map((project) => (
              <option key={project.id} value={project.id}>
                {project.name}
              </option>
            ))}
          </select>
        </label>
        <label className={labelClass}>
          Journey name
          <input
            name="name"
            required
            minLength={2}
            maxLength={MAX_JOURNEY_NAME_LENGTH}
            placeholder="Checkout"
            aria-describedby={state.fieldErrors?.name ? `${baseId}-name-error` : undefined}
            className={inputClass}
          />
          <FieldError id={`${baseId}-name-error`} message={state.fieldErrors?.name} />
        </label>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className={labelClass}>Steps, in the order users take them</legend>
        <p className="text-2xs text-ink-3">
          A screen is the route name your navigation integration reports (for example{' '}
          <code className="font-mono text-ink-2">/checkout</code>). An event is the name passed to{' '}
          <code className="font-mono text-ink-2">Observe.logEvent</code>.
        </p>
        <ol className="mt-1 flex flex-col gap-2">
          {rows.map((row, index) => (
            <li key={row.key} className="flex items-center gap-2">
              <span className="w-5 shrink-0 text-right text-xs font-semibold text-ink-3 tabular">
                {index + 1}
              </span>
              <label className="sr-only" htmlFor={`${baseId}-kind-${row.key}`}>
                Step {index + 1} kind
              </label>
              <select
                id={`${baseId}-kind-${row.key}`}
                name="stepKind"
                value={row.kind}
                onChange={(event) => setKind(row.key, event.target.value as StepRow['kind'])}
                className={`${selectClass} w-28 shrink-0`}
              >
                <option value="screen">Screen</option>
                <option value="event">Event</option>
              </select>
              <label className="sr-only" htmlFor={`${baseId}-name-${row.key}`}>
                Step {index + 1} name
              </label>
              <input
                id={`${baseId}-name-${row.key}`}
                name="stepName"
                maxLength={MAX_STEP_NAME_LENGTH}
                list={row.kind === 'screen' ? `${baseId}-screens` : `${baseId}-events`}
                placeholder={row.kind === 'screen' ? '/checkout' : 'payment.success'}
                className={`${inputClass} mt-0 min-w-0 flex-1 font-mono text-sm`}
              />
              <button
                type="button"
                onClick={() => removeRow(row.key)}
                disabled={rows.length <= 2}
                aria-label={`Remove step ${index + 1}`}
                className="flex h-10 shrink-0 items-center rounded-md px-2.5 text-ink-3 transition-colors hover:text-critical disabled:opacity-40"
              >
                <CloseIcon className="size-4" />
              </button>
            </li>
          ))}
        </ol>
        <FieldError message={state.fieldErrors?.steps} />
        <div>
          <button
            type="button"
            onClick={addRow}
            disabled={rows.length >= MAX_JOURNEY_STEPS}
            className={secondaryButtonClass}
          >
            Add a step
          </button>
        </div>
        <datalist id={`${baseId}-screens`}>
          {screens.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
        <datalist id={`${baseId}-events`}>
          {events.map((name) => (
            <option key={name} value={name} />
          ))}
        </datalist>
      </fieldset>

      {state.error && <FormError message={state.error} />}
      <div>
        <button type="submit" disabled={pending} className={primaryButtonClass}>
          {pending ? 'Creating…' : 'Create journey'}
        </button>
      </div>
    </form>
  );
}
