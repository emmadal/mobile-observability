import { CheckIcon } from '@/components/icons';

/**
 * The hero's product mock: a miniature dashboard drawn as SVG and animated
 * with CSS only (a crash trace draws itself, live sessions pulse, a launch
 * bar fills). Decorative; the real numbers live in the dashboard.
 *
 * No SSR inline style attributes — the nonce CSP refuses them — so every
 * animation value is a class from ../(marketing)/marketing.css.
 */
export function ProductMock() {
  return (
    <div className="relative mx-auto w-full max-w-xl rounded-[10px] border border-line bg-panel p-4 shadow-2xl shadow-black/40">
      <div className="flex items-center justify-between border-b border-line px-2 pb-3">
        <div className="flex items-center gap-2">
          <span className="size-2 rounded-full bg-critical/70" />
          <span className="size-2 rounded-full bg-warning/70" />
          <span className="size-2 rounded-full bg-good/70" />
        </div>
        <span className="font-wide text-2xs font-semibold tracking-tight text-ink-3">
          checkout-flow · last 24 hours
        </span>
      </div>

      <div className="grid grid-cols-3 gap-3 px-2 py-4">
        <MockStat label="Crash-free" value="99.97%" tone="good" delayClass="m-delay-1" />
        <MockStat label="Cold launch p75" value="860 ms" tone="good" delayClass="m-delay-2" />
        <MockStat label="Open issues" value="2" tone="warning" delayClass="m-delay-3" />
      </div>

      <svg viewBox="0 0 560 190" fill="none" aria-hidden="true" className="w-full px-2 pb-2">
        {[38, 82, 126, 170].map((y) => (
          <line key={y} x1="0" x2="560" y1={y} y2={y} className="stroke-line/60" strokeWidth="1" />
        ))}
        {/* Sessions: a calm series, drawn once on load. */}
        <path
          pathLength="1"
          className="m-draw stroke-series"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={600}
          d="M0 150 C 40 148, 60 120, 90 122 S 150 96, 180 100 S 250 74, 280 80 S 360 60, 390 64 S 480 44, 560 40"
        />
        {/* The crash: a spike the product catches. */}
        <path
          pathLength="1"
          className="m-draw stroke-critical m-delay-crash"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={120}
          d="M300 78 L 318 30 L 336 92 L 352 70"
        />
        <circle cx="318" cy="30" r="9" className="fill-critical/20" />
        <circle cx="318" cy="30" r="4.5" className="fill-critical" />
      </svg>

      <div className="flex items-center justify-between rounded-md border border-line bg-night px-3 py-2.5">
        <div className="flex items-center gap-2.5">
          <span className="m-pulse inline-flex size-2 rounded-full bg-good" />
          <span className="text-2xs text-ink-2">
            FatalException in <span className="font-mono text-ink">CartView.swift</span> — grouped
            from 14 sessions
          </span>
        </div>
        <span className="hidden text-2xs text-ink-3 sm:block">source map applied</span>
      </div>
    </div>
  );
}

function MockStat({
  label,
  value,
  tone,
  delayClass,
}: {
  label: string;
  value: string;
  tone: 'good' | 'warning';
  delayClass: string;
}) {
  return (
    <div className={`m-rise ${delayClass}`}>
      <p className="text-2xs text-ink-3">{label}</p>
      <p
        className={`font-wide text-lg font-semibold tracking-tight ${
          tone === 'good' ? 'text-good' : 'text-warning'
        }`}
      >
        {value}
      </p>
    </div>
  );
}

/** A ticked checklist row used across the marketing pages. */
export function IncludedPoint({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-2 text-sm text-ink-2">
      <CheckIcon className="mt-0.5 size-3.5 shrink-0 text-good" />
      <span>{children}</span>
    </li>
  );
}
