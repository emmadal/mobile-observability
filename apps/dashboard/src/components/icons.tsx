import type { SVGProps } from 'react';

type IconProps = SVGProps<SVGSVGElement>;

/** 16px stroke icons drawn for this dashboard; decorative unless labelled. */
function Icon({ children, ...props }: IconProps) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {children}
    </svg>
  );
}

/** Product mark: a handset outline carrying a heartbeat trace. */
export function MarkIcon(props: IconProps) {
  return (
    <svg width="28" height="28" viewBox="0 0 28 28" fill="none" aria-hidden="true" {...props}>
      <rect
        x="7"
        y="2.75"
        width="14"
        height="22.5"
        rx="3.25"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path
        d="M3 14.5h6.2l1.8-4.2 2.6 8.4 2.4-6.2 1.4 2h7.6"
        className="stroke-series"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function OverviewIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M2.5 11.5a5.5 5.5 0 1 1 11 0" />
      <path d="M8 11.5 10.5 7" />
      <path d="M2.5 13.5h11" />
    </Icon>
  );
}

export function IssuesIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M8 2.2 14.2 13H1.8Z" />
      <path d="M8 6.5v3" />
      <path d="M8 11.4v.1" />
    </Icon>
  );
}

export function SessionsIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="4.25" y="1.75" width="7.5" height="12.5" rx="1.75" />
      <path d="M7 11.75h2" />
    </Icon>
  );
}

export function EventsIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3 4.25h10M3 8h10M3 11.75h6" />
      <circle cx="12.25" cy="11.75" r="1.25" />
    </Icon>
  );
}

export function UsersIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="6" cy="5.75" r="2.25" />
      <path d="M2 14c0-2.5 1.8-4.25 4-4.25s4 1.75 4 4.25" />
      <circle cx="11.75" cy="6.75" r="1.75" />
      <path d="M11.75 9.5c1.9 0 3.25 1.5 3.25 3.5" />
    </Icon>
  );
}

/** Request up, response down: app-to-API traffic. */
export function NetworkIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5 13.25V2.75" />
      <path d="M2.5 5.25 5 2.75l2.5 2.5" />
      <path d="M11 2.75v10.5" />
      <path d="M8.5 10.75 11 13.25l2.5-2.5" />
    </Icon>
  );
}

export function PerformanceIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="8" cy="9" r="5.25" />
      <path d="M8 9V6.25" />
      <path d="M6.5 1.75h3" />
    </Icon>
  );
}

export function ReleasesIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M2 2.75h5.25L14 9.5 9.5 14 2.75 7.25V2.75Z" />
      <circle cx="5.25" cy="5.25" r=".9" />
    </Icon>
  );
}

/** A path through three steps: the Journeys page. */
export function JourneyIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="3.5" cy="12" r="1.75" />
      <circle cx="8" cy="4" r="1.75" />
      <circle cx="12.5" cy="12" r="1.75" />
      <path d="M4.4 10.4 7.1 5.6M8.9 5.6l2.7 4.8" />
    </Icon>
  );
}

/** Signal bars with a gap: connectivity and data cost. */
export function SignalIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M2.5 13.5v-2M6 13.5v-4.5M9.5 13.5V6.5M13 13.5v-10" />
    </Icon>
  );
}

/** A finger tap with burst lines: frustration signals. */
export function TapIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="8" cy="9" r="2.25" />
      <path d="M8 2.5v1.5M3.4 4.4l1 1M12.6 4.4l-1 1M2.5 9H4M12 9h1.5M5.5 13.5h5" />
    </Icon>
  );
}

export function SettingsIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M2.5 4.5h11M2.5 11.5h11" />
      <circle cx="6" cy="4.5" r="1.75" className="fill-panel" />
      <circle cx="10.5" cy="11.5" r="1.75" className="fill-panel" />
    </Icon>
  );
}

export function MenuIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M2.5 4.5h11M2.5 8h11M2.5 11.5h11" />
    </Icon>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 4l8 8M12 4l-8 8" />
    </Icon>
  );
}

export function BillingIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="1.75" y="3.25" width="12.5" height="9.5" rx="1.75" />
      <path d="M1.75 6.5h12.5M4.5 10.25h2.5" />
    </Icon>
  );
}

export function AccountIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="8" cy="5.5" r="2.75" />
      <path d="M2.75 14a5.25 5.25 0 0 1 10.5 0" />
    </Icon>
  );
}

export function SignOutIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M6.5 2.5h-3a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h3" />
      <path d="M10.5 5 13.5 8l-3 3M13.5 8H6.5" />
    </Icon>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m3.5 8.5 3 3 6-7" />
    </Icon>
  );
}

export function WarningIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M8 2.2 14.2 13H1.8Z" />
      <path d="M8 6.5v3M8 11.4v.1" />
    </Icon>
  );
}

export function CrashIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="8" cy="8" r="6" />
      <path d="m5.75 5.75 4.5 4.5M10.25 5.75l-4.5 4.5" />
    </Icon>
  );
}

export function CopyIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="5.25" y="5.25" width="8" height="8" rx="1.5" />
      <path d="M10.75 5.25V3.5a1 1 0 0 0-1-1H3.5a1 1 0 0 0-1 1v6.25a1 1 0 0 0 1 1h1.75" />
    </Icon>
  );
}

export function KeyIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="5" cy="8" r="2.75" />
      <path d="M7.75 8H14M11.75 8v2.5M14 8v2" />
    </Icon>
  );
}

export function ArrowRightIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M3 8h10M9 4l4 4-4 4" />
    </Icon>
  );
}

export function ArrowLeftIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M13 8H3M7 4 3 8l4 4" />
    </Icon>
  );
}

export function ChevronDownIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m4 6 4 4 4-4" />
    </Icon>
  );
}

export function ChevronRightIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="m6 4 4 4-4 4" />
    </Icon>
  );
}

export function MinusIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M4 8h8" />
    </Icon>
  );
}

export function EnvelopeIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="1.75" y="3.25" width="12.5" height="9.5" rx="1.5" />
      <path d="m2.25 4 5.75 4.5L13.75 4" />
    </Icon>
  );
}

export function LockIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <rect x="2.75" y="7" width="10.5" height="7" rx="1.5" />
      <path d="M5.25 7V5a2.75 2.75 0 0 1 5.5 0v2M8 10v1.25" />
    </Icon>
  );
}

export function ShieldIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M8 1.75 13.25 3.75v4c0 3.1-2.2 5.4-5.25 6.5-3.05-1.1-5.25-3.4-5.25-6.5v-4Z" />
      <path d="m5.75 8 1.6 1.6 2.9-3.2" />
    </Icon>
  );
}

export function ClockIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="8" cy="8" r="6" />
      <path d="M8 4.75V8l2.25 1.5" />
    </Icon>
  );
}

export function BookIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M2.5 3.25A1.25 1.25 0 0 1 3.75 2H13.5v10.5H3.75a1.25 1.25 0 0 0-1.25 1.25Z" />
      <path d="M2.5 13.75A1.25 1.25 0 0 0 3.75 15H13.5v-2.5M5.5 5h5" />
    </Icon>
  );
}

export function CodeIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M5.5 4.5 2 8l3.5 3.5M10.5 4.5 14 8l-3.5 3.5M9 3 7 13" />
    </Icon>
  );
}

export function LayersIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M8 1.75 14.25 5 8 8.25 1.75 5Z" />
      <path d="m1.75 8 6.25 3.25L14.25 8M1.75 11 8 14.25 14.25 11" />
    </Icon>
  );
}

export function SparkIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <path d="M8 1.75v3M8 11.25v3M1.75 8h3M11.25 8h3M3.6 3.6l2.1 2.1M10.3 10.3l2.1 2.1M3.6 12.4l2.1-2.1M10.3 5.7l2.1-2.1" />
    </Icon>
  );
}

export function TeamIcon(props: IconProps) {
  return (
    <Icon {...props}>
      <circle cx="6" cy="5.5" r="2.25" />
      <path d="M1.75 13.5a4.25 4.25 0 0 1 8.5 0" />
      <circle cx="11.5" cy="6.25" r="1.75" />
      <path d="M11 9.6a3.5 3.5 0 0 1 3.75 3.4" />
    </Icon>
  );
}

function GoogleMark(props: IconProps) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" focusable="false" {...props}>
      <path
        fill="#4285F4"
        d="M22.6 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h5.9a5 5 0 0 1-2.2 3.3v2.7h3.6c2.1-1.9 3.3-4.8 3.3-8.1Z"
      />
      <path
        fill="#34A853"
        d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.7c-1 .7-2.2 1.1-3.7 1.1-2.9 0-5.3-1.9-6.2-4.5H2.1v2.8A11 11 0 0 0 12 23Z"
      />
      <path fill="#FBBC05" d="M5.8 14.2a6.6 6.6 0 0 1 0-4.3V7H2.1a11 11 0 0 0 0 9.9l3.7-2.8Z" />
      <path
        fill="#EA4335"
        d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.2-3.2A11 11 0 0 0 2.1 7l3.7 2.9C6.7 7.3 9.1 5.4 12 5.4Z"
      />
    </svg>
  );
}

function GitHubMark(props: IconProps) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      focusable="false"
      className="fill-current"
      {...props}
    >
      <path d="M12 .5a11.5 11.5 0 0 0-3.6 22.4c.6.1.8-.3.8-.6v-2c-3.2.7-3.9-1.5-3.9-1.5-.5-1.3-1.3-1.7-1.3-1.7-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.7-1.6-2.6-.3-5.3-1.3-5.3-5.7 0-1.3.5-2.3 1.2-3.1-.1-.3-.5-1.5.1-3.1 0 0 1-.3 3.2 1.2a11 11 0 0 1 5.8 0c2.2-1.5 3.2-1.2 3.2-1.2.6 1.6.2 2.8.1 3.1.7.8 1.2 1.8 1.2 3.1 0 4.4-2.7 5.4-5.3 5.7.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A11.5 11.5 0 0 0 12 .5Z" />
    </svg>
  );
}

/** The brand mark of a sign-in provider, by its Better Auth provider id. */
export function ProviderMark({ provider }: { provider: 'google' | 'github' | 'credential' }) {
  if (provider === 'google') return <GoogleMark className="size-4" />;
  if (provider === 'github') return <GitHubMark className="size-4" />;
  return <KeyIcon className="size-4" />;
}
