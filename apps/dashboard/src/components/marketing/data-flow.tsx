/**
 * "Your telemetry stays yours": the journey of an event in three steps
 * (on the device, on the way, in your workspace), joined by connectors with
 * packets flowing along them. Written as promises to the customer, never as
 * a description of our infrastructure. Horizontal from md, vertical below.
 */
import type { ReactNode } from 'react';
import { CheckIcon, ClockIcon, LockIcon, ShieldIcon } from '@/components/icons';
import { SectionHeading } from './bits';
import { Reveal } from './reveal';

function Step({
  icon,
  eyebrow,
  title,
  lines,
}: {
  icon: ReactNode;
  eyebrow: string;
  title: string;
  lines: string[];
}) {
  return (
    <div className="m-shadow relative flex w-full flex-col gap-4 rounded-2xl border border-line bg-panel p-6 md:w-auto md:flex-1">
      <div className="flex items-center gap-3">
        <span className="flex size-11 items-center justify-center rounded-xl border border-line bg-night text-series [&>svg]:size-5">
          {icon}
        </span>
        <span>
          <span className="block text-2xs font-semibold tracking-widest text-ink-3 uppercase">
            {eyebrow}
          </span>
          <span className="block text-base font-semibold text-ink">{title}</span>
        </span>
      </div>
      <ul className="flex flex-col gap-2">
        {lines.map((line) => (
          <li key={line} className="flex items-start gap-2 text-sm leading-relaxed text-ink-2">
            <CheckIcon className="mt-1 size-3.5 shrink-0 text-good" />
            {line}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Connector() {
  return (
    <div
      aria-hidden="true"
      className="flex shrink-0 items-center justify-center py-1 md:w-16 md:py-0"
    >
      <span className="m-flow-y h-8 rounded-full opacity-80 md:hidden" />
      <span className="m-flow-x hidden w-full rounded-full opacity-80 md:block" />
    </div>
  );
}

export function DataFlow() {
  return (
    <section className="relative overflow-hidden border-b border-line bg-panel/30">
      <div
        aria-hidden="true"
        className="m-grid-bg pointer-events-none absolute inset-0 opacity-60"
      />
      <div className="relative mx-auto w-full max-w-7xl px-5 py-20 sm:px-8 lg:py-28">
        <Reveal>
          <SectionHeading
            kicker="Privacy by design"
            title="Your telemetry stays yours"
            body="Built so that sensitive data never has to leave the phone, and so that you decide how long the rest is kept."
            center
          />
        </Reveal>
        <Reveal className="m-delay-2 mt-14">
          <div className="relative flex flex-col items-stretch md:flex-row md:items-center">
            <Step
              icon={<ShieldIcon />}
              eyebrow="On the device"
              title="Sensitive values removed"
              lines={[
                'Passwords, codes and card numbers never leave the phone',
                'Personal data only when you choose to send it',
                'Events wait safely while the phone is offline',
              ]}
            />
            <Connector />
            <Step
              icon={<LockIcon />}
              eyebrow="On the way"
              title="Encrypted in transit"
              lines={[
                'Every event travels over an encrypted connection',
                'Each project has its own key',
                'Replace a key at any time from Settings',
              ]}
            />
            <Connector />
            <Step
              icon={<ClockIcon />}
              eyebrow="In your workspace"
              title="Kept on your terms"
              lines={[
                'Retention you choose for each project',
                'Older data deleted automatically',
                'Access by invitation only',
              ]}
            />
          </div>
        </Reveal>
      </div>
    </section>
  );
}
