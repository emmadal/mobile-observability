'use client';

import Link from 'next/link';
import { useActionState, useEffect, useRef, useState } from 'react';
import { type CreateProjectState, createProjectAction } from '@/app/actions/projects';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckIcon,
  IssuesIcon,
  JourneyIcon,
  KeyIcon,
  MarkIcon,
  SignalIcon,
  WarningIcon,
} from '@/components/icons';
import { FieldError, FormError, inputClass, labelClass } from '@/components/ui';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { CopyField } from './copy-field';
import { appEnv, envLine, flutterDefines } from './env-snippet';
import {
  PLATFORM_INFO,
  PROJECT_NAME_MAX,
  PROJECT_NAME_MIN,
  PROJECT_PLATFORMS,
  type ProjectPlatform,
} from './platform';
import { PlatformMark } from './platform-mark';

type Step = 'intro' | 'platform' | 'details' | 'creating' | 'keys';

const STEPS: { id: Exclude<Step, 'intro' | 'creating'>; label: string }[] = [
  { id: 'platform', label: 'Platform' },
  { id: 'details', label: 'Name' },
  { id: 'keys', label: 'Keys' },
];

/** The loader stays up at least this long, so its steps can be read. */
const MIN_CREATING_MS = 1400;

const primary =
  'inline-flex h-10 items-center justify-center gap-2 rounded-full bg-ink px-5 text-sm font-semibold text-night transition-colors hover:bg-white disabled:cursor-not-allowed disabled:opacity-50';
const quiet =
  'inline-flex h-10 items-center justify-center gap-2 rounded-full px-4 text-sm font-medium text-ink-2 transition-colors hover:bg-raised hover:text-ink';

/**
 * Project creation as a guided sheet: a short presentation, the platform the
 * app is built with, its name, a loader while the keys are issued, then the
 * keys for that platform (shown once).
 */
export function NewProjectSheet({
  origin,
  triggerLabel = 'New project',
  triggerClassName = primary,
}: {
  origin: string;
  triggerLabel?: string;
  triggerClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>('intro');
  const [platform, setPlatform] = useState<ProjectPlatform | null>(null);
  const [name, setName] = useState('');
  const [state, action] = useActionState(createProjectAction, {} as CreateProjectState);
  const submittedAt = useRef(0);

  // The answer arrives: keys after the loader's minimum time, errors at once.
  useEffect(() => {
    if (state.created) {
      const wait = Math.max(0, MIN_CREATING_MS - (Date.now() - submittedAt.current));
      const timer = window.setTimeout(() => setStep('keys'), wait);
      return () => window.clearTimeout(timer);
    }
    if (state.error || state.fieldErrors) {
      setStep(state.fieldErrors?.platform ? 'platform' : 'details');
    }
  }, [state]);

  function reset() {
    setStep('intro');
    setPlatform(null);
    setName('');
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        // The loader cannot be dismissed half way: the keys would be lost.
        if (!next && step === 'creating') return;
        setOpen(next);
      }}
      onOpenChangeComplete={(isOpen) => {
        if (!isOpen) reset();
      }}
    >
      <SheetTrigger className={triggerClassName}>{triggerLabel}</SheetTrigger>
      <SheetContent
        side="right"
        showCloseButton={step !== 'creating'}
        className="w-full gap-0 border-line bg-panel p-0 text-ink data-[side=right]:sm:max-w-xl"
      >
        {step !== 'intro' && step !== 'creating' && <Progress step={step} />}
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          {step === 'intro' && <Intro onStart={() => setStep('platform')} />}
          {step === 'platform' && (
            <PlatformStep
              value={platform}
              error={state.fieldErrors?.platform}
              onChange={setPlatform}
              onBack={() => setStep('intro')}
              onNext={() => setStep('details')}
            />
          )}
          {(step === 'details' || step === 'creating') && platform && (
            <form
              action={action}
              onSubmit={() => {
                submittedAt.current = Date.now();
                setStep('creating');
              }}
              className="flex flex-1 flex-col"
            >
              <input type="hidden" name="platform" value={platform} />
              {step === 'details' ? (
                <DetailsStep
                  platform={platform}
                  name={name}
                  onName={setName}
                  nameError={state.fieldErrors?.name}
                  error={state.error}
                  onBack={() => setStep('platform')}
                />
              ) : (
                <>
                  <input type="hidden" name="name" value={name} />
                  <Creating platform={platform} name={name} />
                </>
              )}
            </form>
          )}
          {step === 'keys' && state.created && (
            <KeysStep created={state.created} origin={origin} onDone={() => setOpen(false)} />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function Progress({ step }: { step: Step }) {
  const current = STEPS.findIndex((item) => item.id === step);
  return (
    <ol className="flex items-center gap-2 border-b border-line px-6 py-4 pr-14 text-2xs">
      {STEPS.map((item, index) => {
        const done = index < current;
        const active = index === current;
        return (
          <li key={item.id} className="flex items-center gap-2">
            {index > 0 && (
              <span
                aria-hidden="true"
                className={`h-px w-6 ${done || active ? 'bg-series/60' : 'bg-line-strong'}`}
              />
            )}
            <span
              aria-current={active ? 'step' : undefined}
              className={`flex items-center gap-1.5 font-medium ${active ? 'text-ink' : done ? 'text-series' : 'text-ink-3'}`}
            >
              <span
                className={`flex size-5 items-center justify-center rounded-full border text-2xs ${
                  done
                    ? 'border-series bg-series/15 text-series'
                    : active
                      ? 'border-ink bg-ink text-night'
                      : 'border-line-strong text-ink-3'
                }`}
              >
                {done ? <CheckIcon className="size-3" /> : index + 1}
              </span>
              {item.label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function Intro({ onStart }: { onStart: () => void }) {
  const promises = [
    {
      icon: <IssuesIcon />,
      title: 'Crashes you can read',
      body: 'Grouped issues with symbolicated traces, breadcrumbs and the session around them.',
      tone: 'bg-critical/12 text-critical',
    },
    {
      icon: <JourneyIcon />,
      title: 'Why users give up',
      body: 'Journeys name the failing request, freeze or rage tap behind every drop-off.',
      tone: 'bg-good/12 text-good',
    },
    {
      icon: <SignalIcon />,
      title: 'The network they live on',
      body: 'Offline time and mobile data per session, by country and connection type.',
      tone: 'bg-series/12 text-series',
    },
  ];
  return (
    <div className="flex flex-1 flex-col">
      <div className="relative isolate overflow-hidden border-b border-line px-6 pt-12 pb-8">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
          <div className="absolute -top-24 -left-16 h-64 w-80 rounded-full bg-series/20 blur-3xl" />
          <div className="absolute -top-10 right-0 h-48 w-64 rounded-full bg-good/10 blur-3xl" />
          <div className="sheet-grid absolute inset-0" />
        </div>
        <span className="flex size-12 items-center justify-center rounded-2xl border border-line-strong bg-night/80 shadow-lg shadow-series/10">
          <MarkIcon className="size-7 text-ink" />
        </span>
        <SheetTitle className="font-wide mt-6 text-2xl font-semibold tracking-tight text-ink">
          Create a project
        </SheetTitle>
        <SheetDescription className="mt-2 max-w-md text-sm leading-relaxed text-ink-2">
          A project is one app: its keys, issues, sessions, journeys and alerts. Three short steps,
          and the first session can land before your coffee cools.
        </SheetDescription>
      </div>
      <ul className="flex flex-col gap-3 px-6 py-6">
        {promises.map((item) => (
          <li
            key={item.title}
            className="flex items-start gap-3.5 rounded-xl border border-line bg-night/40 p-4"
          >
            <span
              className={`flex size-9 shrink-0 items-center justify-center rounded-lg [&>svg]:size-4.5 ${item.tone}`}
            >
              {item.icon}
            </span>
            <span>
              <span className="block text-sm font-semibold text-ink">{item.title}</span>
              <span className="mt-0.5 block text-xs leading-relaxed text-ink-3">{item.body}</span>
            </span>
          </li>
        ))}
      </ul>
      <div className="mx-6 rounded-xl border border-dashed border-line-strong px-4 py-3 text-xs text-ink-3">
        <p className="font-medium text-ink-2">What happens next</p>
        <ol className="mt-2 flex flex-col gap-1">
          <li>1. Pick the platform: Expo, React Native or Flutter.</li>
          <li>2. Name the app, as your team calls it.</li>
          <li>3. Copy the keys into the app and run it.</li>
        </ol>
      </div>
      <div className="mt-auto flex items-center justify-end gap-2 border-t border-line px-6 py-4">
        <button type="button" onClick={onStart} className={primary}>
          Get started
          <ArrowRightIcon className="size-4" />
        </button>
      </div>
    </div>
  );
}

function PlatformStep({
  value,
  error,
  onChange,
  onBack,
  onNext,
}: {
  value: ProjectPlatform | null;
  error?: string;
  onChange: (platform: ProjectPlatform) => void;
  onBack: () => void;
  onNext: () => void;
}) {
  return (
    <div className="flex flex-1 flex-col">
      <div className="px-6 pt-6">
        <SheetTitle className="font-wide text-xl font-semibold tracking-tight text-ink">
          What is the app built with?
        </SheetTitle>
        <SheetDescription className="mt-1.5 text-sm text-ink-2">
          This decides which key and setup you see first. Both SDK keys are issued, so the project
          can take an app from either framework later.
        </SheetDescription>
      </div>
      <fieldset className="flex flex-col gap-3 px-6 py-6">
        <legend className="sr-only">Platform</legend>
        {PROJECT_PLATFORMS.map((platform) => {
          const info = PLATFORM_INFO[platform];
          const selected = value === platform;
          return (
            <label
              key={platform}
              className={`group flex cursor-pointer items-center gap-4 rounded-xl border p-4 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-series ${
                selected
                  ? 'border-series bg-series/8'
                  : 'border-line bg-night/40 hover:border-line-strong hover:bg-night/70'
              }`}
            >
              <input
                type="radio"
                name="platform-choice"
                value={platform}
                checked={selected}
                onChange={() => onChange(platform)}
                className="sr-only"
              />
              <PlatformMark platform={platform} size="lg" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-ink">{info.label}</span>
                <span className="mt-0.5 block text-xs text-ink-3">{info.tagline}</span>
                <span className="mt-2 inline-block rounded-full border border-line px-2 py-0.5 text-2xs text-ink-3">
                  {info.requirement}
                </span>
              </span>
              <span
                aria-hidden="true"
                className={`flex size-5 shrink-0 items-center justify-center rounded-full border ${
                  selected ? 'border-series bg-series text-night' : 'border-line-strong'
                }`}
              >
                {selected && <CheckIcon className="size-3" />}
              </span>
            </label>
          );
        })}
        <FieldError message={error} />
      </fieldset>
      <div className="mt-auto flex items-center justify-between gap-2 border-t border-line px-6 py-4">
        <button type="button" onClick={onBack} className={quiet}>
          <ArrowLeftIcon className="size-4" />
          Back
        </button>
        <button type="button" onClick={onNext} disabled={!value} className={primary}>
          Continue
          <ArrowRightIcon className="size-4" />
        </button>
      </div>
    </div>
  );
}

function DetailsStep({
  platform,
  name,
  onName,
  nameError,
  error,
  onBack,
}: {
  platform: ProjectPlatform;
  name: string;
  onName: (value: string) => void;
  nameError?: string;
  error?: string;
  onBack: () => void;
}) {
  const info = PLATFORM_INFO[platform];
  const valid = name.trim().length >= PROJECT_NAME_MIN;
  return (
    <div className="flex flex-1 flex-col">
      <div className="px-6 pt-6">
        <SheetTitle className="font-wide text-xl font-semibold tracking-tight text-ink">
          Name your {info.label} app
        </SheetTitle>
        <SheetDescription className="mt-1.5 text-sm text-ink-2">
          Use the name your team says out loud. It shows in alerts, in the project switcher and in
          the project&apos;s URL slug.
        </SheetDescription>
      </div>
      <div className="flex flex-col gap-5 px-6 py-6">
        <div className="flex items-center gap-3 rounded-xl border border-line bg-night/40 p-3">
          <PlatformMark platform={platform} />
          <span className="min-w-0 flex-1 text-xs">
            <span className="block font-semibold text-ink">{info.label}</span>
            <span className="block truncate font-mono text-ink-3">{info.install}</span>
          </span>
          <button
            type="button"
            onClick={onBack}
            className="text-xs font-medium text-series hover:underline"
          >
            Change
          </button>
        </div>
        <label className={labelClass}>
          Project name
          <input
            name="name"
            value={name}
            onChange={(event) => onName(event.target.value)}
            required
            minLength={PROJECT_NAME_MIN}
            maxLength={PROJECT_NAME_MAX}
            placeholder={platform === 'flutter' ? 'Wallet app' : 'Shop app'}
            autoComplete="off"
            // biome-ignore lint/a11y/noAutofocus: the sheet's only field, reached by an explicit step.
            autoFocus
            aria-invalid={nameError ? true : undefined}
            aria-describedby={nameError ? 'new-project-name-error' : undefined}
            className={`${inputClass} mt-1.5`}
          />
        </label>
        <FieldError id="new-project-name-error" message={nameError} />
        {error && <FormError message={error} />}
      </div>
      <div className="mt-auto flex items-center justify-between gap-2 border-t border-line px-6 py-4">
        <button type="button" onClick={onBack} className={quiet}>
          <ArrowLeftIcon className="size-4" />
          Back
        </button>
        <button type="submit" disabled={!valid} className={primary}>
          Create project
          <ArrowRightIcon className="size-4" />
        </button>
      </div>
    </div>
  );
}

function Creating({ platform, name }: { platform: ProjectPlatform; name: string }) {
  const tasks = [
    `Creating ${name.trim() || 'the project'}`,
    'Issuing the React Native and Flutter keys',
    'Sealing the secret upload token',
    `Preparing the ${PLATFORM_INFO[platform].label} setup`,
  ];
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-8 px-6 py-16 text-center">
      <SheetTitle className="sr-only">Creating the project</SheetTitle>
      <div className="relative flex size-20 items-center justify-center" role="status">
        <span className="absolute inset-0 rounded-full border-2 border-line-strong" />
        <span className="absolute inset-0 rounded-full border-2 border-transparent border-t-series motion-safe:animate-spin" />
        <PlatformMark platform={platform} size="lg" />
        <span className="sr-only">Creating the project…</span>
      </div>
      <ol className="flex w-full max-w-xs flex-col gap-2.5 text-left text-sm">
        {tasks.map((task, index) => (
          <li
            key={task}
            className={`creating-task flex items-center gap-2.5 text-ink-2 creating-task-${index + 1}`}
          >
            <span className="flex size-5 shrink-0 items-center justify-center rounded-full border border-line-strong">
              <span className="size-1.5 rounded-full bg-series motion-safe:animate-pulse" />
            </span>
            {task}
          </li>
        ))}
      </ol>
    </div>
  );
}

function KeysStep({
  created,
  origin,
  onDone,
}: {
  created: NonNullable<CreateProjectState['created']>;
  origin: string;
  onDone: () => void;
}) {
  const info = PLATFORM_INFO[created.platform];
  const isFlutter = created.platform === 'flutter';
  const mainKey = isFlutter ? created.flutterIngestKey : created.reactNativeIngestKey;
  return (
    <div className="flex flex-1 flex-col">
      <div className="px-6 pt-6">
        <span className="flex size-10 items-center justify-center rounded-full bg-good/15 text-good">
          <CheckIcon className="size-5" />
        </span>
        <SheetTitle className="font-wide mt-4 text-xl font-semibold tracking-tight text-ink">
          {created.name} is ready
        </SheetTitle>
        <SheetDescription className="mt-1.5 text-sm text-ink-2">
          Add these values to the {info.label} app, install the SDK and run it: the first session
          appears on the overview within seconds.
        </SheetDescription>
      </div>
      <div className="flex flex-col gap-5 px-6 py-6">
        <Section number={1} title="Install the SDK">
          <CopyField label="Terminal" value={info.install} />
        </Section>
        <Section number={2} title="Add the two values">
          {created.platform === 'expo' && (
            <CopyField
              label="App .env"
              value={appEnv(origin, mainKey)}
              multiline
              note="Expo inlines EXPO_PUBLIC_ values. Safe to ship: this key can only send telemetry."
            />
          )}
          {created.platform === 'react-native' && (
            <CopyField
              label="Endpoint and key for Observe.configure"
              value={`endpoint: '${origin.replace(/\/+$/, '')}',\napiKey: '${mainKey}',`}
              multiline
              note="Pass them to Observe.configure from your own config. Safe to ship: this key can only send telemetry."
            />
          )}
          {isFlutter && (
            <CopyField
              label="--dart-define flags"
              value={flutterDefines(origin, mainKey)}
              multiline
              note="Use the same flags for flutter run, flutter build and CI. Safe to ship: this key only works from Flutter."
            />
          )}
        </Section>
        {!isFlutter && (
          <Section number={3} title="Keep the upload token for CI">
            <div className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/8 px-3 py-2 text-xs text-ink-2">
              <WarningIcon className="mt-0.5 size-3.5 shrink-0 text-warning" />
              Shown once. Store it as a CI secret for source map uploads; never put it in the app.
            </div>
            <CopyField
              label="Secret upload token (.env.local or CI secret)"
              value={envLine('uploadToken', created.uploadToken)}
            />
          </Section>
        )}
        <details className="group rounded-xl border border-line bg-night/40 px-4 py-3 text-xs">
          <summary className="flex cursor-pointer items-center gap-2 font-medium text-ink-2 marker:content-['']">
            <KeyIcon className="size-3.5 text-ink-3" />
            Other keys of this project
          </summary>
          <div className="mt-3 flex flex-col gap-3">
            {isFlutter ? (
              <>
                <CopyField
                  label="React Native / Expo key"
                  value={created.reactNativeIngestKey}
                  note="For a React Native or Expo app in the same project."
                />
                <CopyField
                  label="Secret upload token (shown once)"
                  value={envLine('uploadToken', created.uploadToken)}
                  note="Only for React Native source maps. Flutter needs no upload."
                />
              </>
            ) : (
              <CopyField
                label="Flutter key"
                value={created.flutterIngestKey}
                note="For a Flutter app in the same project. Rejected by the React Native SDK."
              />
            )}
          </div>
        </details>
      </div>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-line px-6 py-4">
        <Link href={info.guide} target="_blank" className={quiet}>
          {info.label} setup guide
        </Link>
        <button type="button" onClick={onDone} className={primary}>
          Done
        </button>
      </div>
    </div>
  );
}

function Section({
  number,
  title,
  children,
}: {
  number: number;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2.5">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
        <span className="flex size-5 items-center justify-center rounded-full bg-raised text-2xs text-ink-2">
          {number}
        </span>
        {title}
      </h3>
      {children}
    </section>
  );
}
