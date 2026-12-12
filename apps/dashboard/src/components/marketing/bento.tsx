/**
 * The capability grid ("bento"): seven cards, each with a small looping
 * illustration of what the SDK or dashboard actually does. Cards light up
 * around the pointer (Spotlight); every loop stops under reduced motion.
 * Copy is kept to what the SDK and dashboard really do — see the SDK's
 * README and src/core/redact.ts before changing a claim.
 */
import type { ReactNode } from 'react';
import { CheckIcon, EnvelopeIcon, TeamIcon, WarningIcon } from '@/components/icons';
import { Spotlight } from './motion';
import { Reveal } from './reveal';

function Card({
  title,
  body,
  visual,
  className = '',
}: {
  title: string;
  body: string;
  visual: ReactNode;
  className?: string;
}) {
  return (
    <Reveal className={className}>
      <article className="m-spot flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-panel">
        <div className="relative flex min-h-44 flex-1 items-center justify-center overflow-hidden border-b border-line bg-night/50 p-5 sm:p-6">
          {visual}
        </div>
        <div className="flex flex-col gap-1.5 p-5 sm:p-6">
          <h3 className="text-base font-semibold text-ink">{title}</h3>
          <p className="text-sm leading-relaxed text-ink-2">{body}</p>
        </div>
      </article>
    </Reveal>
  );
}

/** A minified frame resolving into its source line, on a loop. */
function SymbolicationVisual() {
  return (
    <div className="w-full max-w-lg font-mono text-[0.6875rem] leading-relaxed sm:text-xs">
      <div className="mb-3 flex items-center gap-2">
        <span className="rounded-md bg-critical/10 px-1.5 py-0.5 font-semibold text-critical">
          TypeError
        </span>
        <span className="truncate text-ink-2">
          Cannot read property &apos;total&apos; of undefined
        </span>
      </div>
      <div className="relative h-6">
        <p className="m-swap-a absolute inset-0 truncate text-ink-3">
          at anonymous (index.android.bundle:1:48213)
        </p>
        <p className="m-swap-b absolute inset-0 truncate text-ink">
          at <span className="text-series">applyPromo</span> (src/cart/CartView.tsx:42:18)
        </p>
      </div>
      <p className="truncate text-ink-3/70">at commitHookEffectListMount (react-native:1:20871)</p>
      <p className="truncate text-ink-3/70">at flushPassiveEffects (react-native:1:31642)</p>
      <div className="mt-3 flex items-center gap-2 text-2xs">
        <span className="relative h-5 w-32 shrink-0 whitespace-nowrap">
          <span className="m-swap-a absolute inset-0 inline-flex items-center rounded-full border border-line px-2 text-ink-3">
            minified
          </span>
          <span className="m-swap-b absolute inset-0 inline-flex items-center gap-1 rounded-full bg-good/10 px-2 font-semibold text-good ring-1 ring-good/30 ring-inset">
            <CheckIcon className="size-3" />
            symbolicated
          </span>
        </span>
        <span className="text-ink-3">source map for update 6f1c, Android</span>
      </div>
    </div>
  );
}

/** Envelopes stack up offline, then leave when the signal comes back. */
function OfflineVisual() {
  return (
    <div className="flex w-full max-w-56 flex-col gap-3">
      <div className="flex items-center justify-between text-2xs text-ink-3">
        <span>Queue on device</span>
        <span className="m-signal inline-flex items-center gap-1 font-medium text-good">
          <span className="size-1.5 rounded-full bg-good" />
          online
        </span>
      </div>
      {['3 session events', '1 error in CartView', '12 requests'].map((label, index) => (
        <span
          key={label}
          className={`m-queue ${['', 'm-queue-2', 'm-queue-3'][index]} flex items-center gap-2 rounded-lg border border-line bg-panel px-3 py-2 font-mono text-2xs text-ink-2`}
        >
          <EnvelopeIcon className="size-3.5 shrink-0 text-ink-3" />
          {label}
        </span>
      ))}
    </div>
  );
}

/** A request body before and after on-device redaction. */
function RedactionVisual() {
  return (
    <div className="w-full max-w-60 rounded-lg border border-line bg-panel p-3 font-mono text-2xs leading-relaxed text-ink-2">
      <p className="text-ink-3">{'{'}</p>
      <p className="relative h-4 pl-3">
        <span className="m-swap-a absolute inset-0 pl-3">
          &quot;otp&quot;: <span className="text-warning">&quot;482913&quot;</span>,
        </span>
        <span className="m-swap-b absolute inset-0 pl-3">
          &quot;otp&quot;: <span className="text-good">&quot;[redacted]&quot;</span>,
        </span>
      </p>
      <p className="relative h-4 pl-3">
        <span className="m-swap-a absolute inset-0 pl-3">
          &quot;card&quot;: <span className="text-warning">&quot;4242424242424242&quot;</span>,
        </span>
        <span className="m-swap-b absolute inset-0 pl-3">
          &quot;card&quot;: <span className="text-good">&quot;[redacted]&quot;</span>,
        </span>
      </p>
      <p className="pl-3">
        &quot;amount&quot;: <span className="text-series">5000</span>
      </p>
      <p className="text-ink-3">{'}'}</p>
    </div>
  );
}

/** A launch-time series crossing its threshold, and the bell that rings. */
function AlertVisual() {
  return (
    <div className="flex w-full max-w-60 flex-col gap-3">
      <div className="flex items-center gap-2.5">
        <span className="m-ring flex size-8 items-center justify-center rounded-lg bg-warning/15 text-warning">
          <WarningIcon className="size-4" />
        </span>
        <span className="min-w-0 text-2xs">
          <span className="block font-semibold text-ink">Cold launch p75 &gt; 900 ms</span>
          <span className="block text-ink-3">Firing, shown first on the overview</span>
        </span>
      </div>
      <svg viewBox="0 0 200 56" className="w-full" aria-hidden="true">
        <line
          x1="0"
          x2="200"
          y1="22"
          y2="22"
          className="stroke-warning"
          strokeDasharray="4 4"
          strokeWidth="1.25"
        />
        <path
          d="M0 44 L30 40 L60 42 L90 36 L120 38 L150 20 L175 12 L200 14"
          fill="none"
          pathLength="1"
          className="stroke-series motion-safe:animate-trace"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="150" cy="20" r="3.5" className="fill-warning motion-safe:animate-marker" />
      </svg>
    </div>
  );
}

/** Adoption per release, with crash-free rate. */
function ReleasesVisual() {
  const releases = [
    { version: '2.5.1', share: 'w-[64%]', label: '64%', crashFree: '99.9%', tone: 'bg-series' },
    {
      version: '2.5.0',
      share: 'w-[28%]',
      label: '28%',
      crashFree: '98.1%',
      tone: 'bg-critical/70',
    },
    { version: '2.4.1', share: 'w-[8%]', label: '8%', crashFree: '99.7%', tone: 'bg-ink-3/60' },
  ];
  return (
    <ul className="flex w-full max-w-64 flex-col gap-3">
      {releases.map((release, index) => (
        <li key={release.version} className={`m-row ${['m-i-1', 'm-i-2', 'm-i-3'][index]}`}>
          <div className="mb-1 flex items-center justify-between font-mono text-2xs">
            <span className="text-ink">v{release.version}</span>
            <span className="text-ink-3">crash-free {release.crashFree}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-raised">
            <div className={`h-full rounded-full ${release.share} ${release.tone}`} />
          </div>
          <span className="sr-only">{release.label} of sessions</span>
        </li>
      ))}
    </ul>
  );
}

/** Navigation p75 per screen; the slow one names itself. */
function ScreensVisual() {
  const screens = [
    { name: 'Home', ms: '180 ms', bar: 'w-[20%]', slow: false },
    { name: 'Catalog', ms: '240 ms', bar: 'w-[27%]', slow: false },
    { name: 'CartView', ms: '910 ms', bar: 'w-[100%]', slow: true },
    { name: 'Checkout', ms: '310 ms', bar: 'w-[34%]', slow: false },
  ];
  return (
    <ul className="flex w-full max-w-72 flex-col gap-2.5">
      {screens.map((screen, index) => (
        <li
          key={screen.name}
          className={`m-row ${['m-i-1', 'm-i-2', 'm-i-3', 'm-i-4'][index]} grid grid-cols-[4.5rem_minmax(0,1fr)_3.5rem] items-center gap-3 font-mono text-2xs`}
        >
          <span className={screen.slow ? 'font-semibold text-warning' : 'text-ink-2'}>
            {screen.name}
          </span>
          <span className="h-1.5 overflow-hidden rounded-full bg-raised">
            <span
              className={`block h-full rounded-full ${screen.bar} ${screen.slow ? 'bg-warning/80' : 'bg-series/70'}`}
            />
          </span>
          <span className={`text-right tabular ${screen.slow ? 'text-warning' : 'text-ink-3'}`}>
            {screen.ms}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** Teammates and their roles. */
function TeamVisual() {
  const members = [
    { initials: 'AK', name: 'Ama K.', role: 'Owner', tone: 'bg-series/20 text-series' },
    { initials: 'JM', name: 'Jules M.', role: 'Member', tone: 'bg-good/20 text-good' },
    { initials: 'SN', name: 'Sara N.', role: 'Member', tone: 'bg-warning/20 text-warning' },
  ];
  return (
    <div className="w-full max-w-sm rounded-xl border border-line bg-panel p-3">
      <ul className="flex flex-col gap-1">
        {members.map((member, index) => (
          <li
            key={member.name}
            className={`m-row ${['m-i-1', 'm-i-2', 'm-i-3'][index]} flex items-center gap-3 rounded-lg px-2 py-1.5`}
          >
            <span
              aria-hidden="true"
              className={`flex size-7 items-center justify-center rounded-full text-[0.6875rem] font-semibold ${member.tone}`}
            >
              {member.initials}
            </span>
            <span className="flex-1 text-xs font-medium text-ink">{member.name}</span>
            <span className="rounded-full border border-line px-2 py-0.5 text-[0.6875rem] text-ink-3">
              {member.role}
            </span>
          </li>
        ))}
      </ul>
      <div className="m-row m-i-4 mt-2 flex items-center gap-2 rounded-lg border border-dashed border-line-strong px-3 py-2 text-xs text-ink-3">
        <TeamIcon className="size-3.5" />
        Invite a teammate by email
      </div>
    </div>
  );
}

export function Bento() {
  return (
    <Spotlight className="grid grid-cols-1 gap-4 md:grid-cols-6">
      <Card
        className="md:col-span-4"
        title="Stack traces you can read"
        body="Minified JavaScript frames are matched to the source maps from your builds, per platform and per update. Dart frames arrive with their file and line. Either way the top frame names the code to open."
        visual={<SymbolicationVisual />}
      />
      <Card
        className="md:col-span-2"
        title="Offline first"
        body="Events wait on the device and are sent when the connection comes back. A phone on a plane loses nothing."
        visual={<OfflineVisual />}
      />
      <Card
        className="md:col-span-2"
        title="Secrets stay on the phone"
        body="Passwords, one-time codes and card numbers are removed on the device, before anything is sent."
        visual={<RedactionVisual />}
      />
      <Card
        className="md:col-span-2"
        title="Alerts that check themselves"
        body="Rules on crash-free rate, API error rate and cold launch, re-checked on the server as data arrives. Firing alerts lead the overview."
        visual={<AlertVisual />}
      />
      <Card
        className="md:col-span-2"
        title="Release health"
        body="Adoption, crash-free rate and launch time per version: the regression names its release."
        visual={<ReleasesVisual />}
      />
      <Card
        className="md:col-span-3"
        title="Every screen timed"
        body="Navigation p75 per screen, against a target. The slow screen shows up before the reviews do."
        visual={<ScreensVisual />}
      />
      <Card
        className="md:col-span-3"
        title="Built for teams"
        body="Invite your team by email. Owners manage projects and billing; everyone else gets straight to the dashboards."
        visual={<TeamVisual />}
      />
    </Spotlight>
  );
}
