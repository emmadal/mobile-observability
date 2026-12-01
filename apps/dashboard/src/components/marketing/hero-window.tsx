/**
 * The hero's product window: KPI tiles, a sessions trace with the crash that
 * broke it, the top issues and a live event stream. Decorative — the real
 * numbers live in the dashboard. Geometry lives in SVG attributes and motion
 * in marketing.css classes; nothing here sets a style attribute (nonce CSP).
 */
import { CheckIcon, WarningIcon } from '@/components/icons';
import { IssueRows } from './product-window';

/** Sessions per hour over a day, a dip and a spike where the crash landed. */
const SERIES = [
  38, 34, 31, 30, 33, 41, 52, 61, 66, 70, 72, 74, 71, 69, 73, 77, 80, 46, 58, 71, 79, 84, 81, 76,
];
const WIDTH = 560;
const HEIGHT = 132;
const CRASH_INDEX = 17;

function point(index: number): [number, number] {
  const x = (index / (SERIES.length - 1)) * WIDTH;
  const y = HEIGHT - ((SERIES[index] ?? 0) / 100) * HEIGHT;
  return [x, y];
}

/** A smooth path through the points (Catmull-Rom as cubic Béziers). */
function smoothPath(): string {
  const points = SERIES.map((_, index) => point(index));
  let path = `M${points[0]?.[0] ?? 0} ${points[0]?.[1] ?? 0}`;
  for (let index = 0; index < points.length - 1; index++) {
    const [x0, y0] = points[Math.max(index - 1, 0)] ?? [0, 0];
    const [x1, y1] = points[index] ?? [0, 0];
    const [x2, y2] = points[index + 1] ?? [0, 0];
    const [x3, y3] = points[Math.min(index + 2, points.length - 1)] ?? [0, 0];
    const c1x = x1 + (x2 - x0) / 6;
    const c1y = y1 + (y2 - y0) / 6;
    const c2x = x2 - (x3 - x1) / 6;
    const c2y = y2 - (y3 - y1) / 6;
    path += ` C${c1x.toFixed(1)} ${c1y.toFixed(1)} ${c2x.toFixed(1)} ${c2y.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  }
  return path;
}

const LINE = smoothPath();
const AREA = `${LINE} L${WIDTH} ${HEIGHT} L0 ${HEIGHT} Z`;
const [CRASH_X, CRASH_Y] = point(CRASH_INDEX);

function TraceChart() {
  return (
    <svg
      viewBox={`0 0 ${WIDTH} ${HEIGHT + 4}`}
      className="w-full overflow-visible"
      role="img"
      aria-label="Sessions over 24 hours, with a dip where a crash landed"
    >
      <defs>
        <linearGradient id="hero-area" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" className="[stop-color:var(--color-series)]" stopOpacity="0.28" />
          <stop offset="100%" className="[stop-color:var(--color-series)]" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0.25, 0.5, 0.75].map((ratio) => (
        <line
          key={ratio}
          x1="0"
          x2={WIDTH}
          y1={HEIGHT * ratio}
          y2={HEIGHT * ratio}
          className="stroke-line"
          strokeDasharray="2 6"
        />
      ))}
      <path d={AREA} fill="url(#hero-area)" className="m-fade m-delay-6" />
      <path
        d={LINE}
        pathLength="1"
        fill="none"
        className="stroke-series motion-safe:animate-trace"
        strokeWidth="2.25"
        strokeLinecap="round"
      />
      <line
        x1={CRASH_X}
        x2={CRASH_X}
        y1="4"
        y2={HEIGHT}
        className="stroke-critical/50 motion-safe:animate-marker"
        strokeDasharray="3 4"
      />
      <g className="motion-safe:animate-marker">
        <circle cx={CRASH_X} cy={CRASH_Y} r="9" className="fill-critical/20" />
        <circle cx={CRASH_X} cy={CRASH_Y} r="4" className="fill-critical" />
      </g>
    </svg>
  );
}

const KPIS = [
  { label: 'Crash-free', value: '99.62%', delta: '+0.4', tone: 'text-good' },
  { label: 'Sessions, 24 h', value: '12.4k', delta: '+8%', tone: 'text-good' },
  { label: 'Cold launch p75', value: '812 ms', delta: 'on target', tone: 'text-ink-3' },
];

const STREAM = [
  { dot: 'bg-series', name: 'session.start', detail: 'iPhone 15, iOS 18.2' },
  { dot: 'bg-good', name: 'GET /api/catalog', detail: '200 in 118 ms' },
  { dot: 'bg-ink-3', name: 'screen CartView', detail: 'rendered in 212 ms' },
  { dot: 'bg-critical', name: 'FatalException', detail: 'CartView.tsx:42:18' },
  { dot: 'bg-good', name: 'cold launch', detail: '812 ms, under target' },
  { dot: 'bg-series', name: 'source map resolved', detail: 'v2.5.1 for iOS' },
];

/** One line at a time, sliding up; the first line repeats for a seamless loop. */
function LiveStream() {
  return (
    <div className="flex items-center gap-3 border-t border-line bg-night/60 px-4 py-2.5 sm:px-5">
      <span className="inline-flex shrink-0 items-center gap-1.5 text-2xs font-semibold tracking-widest text-good uppercase">
        <span className="m-pulse size-1.5 rounded-full bg-good" />
        Live
      </span>
      <div className="m-ticker min-w-0 flex-1">
        <ul>
          {[...STREAM, STREAM[0]].map((event, index) => (
            <li
              // biome-ignore lint/suspicious/noArrayIndexKey: the list is static; the last row repeats the first.
              key={index}
              aria-hidden={index === STREAM.length ? true : undefined}
              className="flex h-7 items-center gap-2 font-mono text-2xs text-ink-2"
            >
              <span className={`size-1.5 shrink-0 rounded-full ${event?.dot}`} />
              <span className="truncate">
                <span className="text-ink">{event?.name}</span>
                <span className="ml-2 text-ink-3">{event?.detail}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function HeroWindow() {
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-panel">
      <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2">
          <span className="size-2.5 rounded-full bg-critical/70" />
          <span className="size-2.5 rounded-full bg-warning/70" />
          <span className="size-2.5 rounded-full bg-good/70" />
        </div>
        <span className="truncate font-mono text-2xs text-ink-3">checkout-flow / Overview</span>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-good/10 px-2 py-0.5 text-2xs font-medium text-good">
          <span className="m-pulse size-1.5 rounded-full bg-good" />
          live
        </span>
      </div>

      <div className="flex flex-col gap-5 p-4 sm:p-5">
        <dl className="grid grid-cols-3 gap-2 sm:gap-3">
          {KPIS.map((kpi, index) => (
            <div
              key={kpi.label}
              className={`m-rise rounded-xl border border-line bg-night/60 px-2.5 py-2 sm:px-3 ${['m-delay-3', 'm-delay-4', 'm-delay-5'][index]}`}
            >
              <dt className="truncate text-[0.6875rem] text-ink-3">{kpi.label}</dt>
              <dd className="font-wide mt-0.5 text-sm font-semibold tracking-tight text-ink tabular sm:text-lg">
                {kpi.value}
              </dd>
              <dd className={`truncate text-[0.6875rem] font-medium ${kpi.tone}`}>{kpi.delta}</dd>
            </div>
          ))}
        </dl>

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between text-2xs">
            <span className="font-semibold tracking-widest text-ink-3 uppercase">
              Sessions, last 24 h
            </span>
            <span className="inline-flex items-center gap-1.5 text-critical">
              <span className="size-1.5 rounded-full bg-critical" />
              FatalException in v2.5.0
            </span>
          </div>
          <TraceChart />
        </div>

        <div className="m-rise m-delay-7 hidden flex-col gap-2 sm:flex">
          <p className="text-2xs font-semibold tracking-widest text-ink-3 uppercase">Top issues</p>
          <IssueRows limit={2} />
        </div>
      </div>

      <LiveStream />
    </div>
  );
}

/** The two notifications floating around the hero window (md and up). */
export function HeroToasts() {
  return (
    <>
      <div
        aria-hidden="true"
        className="m-toast m-toast-a absolute -bottom-7 -left-8 z-10 hidden w-64 items-start gap-3 rounded-xl border border-line bg-panel/95 p-3.5 shadow-xl shadow-black/20 backdrop-blur md:flex"
      >
        <span className="m-ring flex size-8 shrink-0 items-center justify-center rounded-lg bg-warning/15 text-warning">
          <WarningIcon className="size-4" />
        </span>
        <span className="min-w-0">
          <span className="block text-xs font-semibold text-ink">Alert: cold launch p75</span>
          <span className="block text-2xs text-ink-3">1.12 s, above the 900 ms target</span>
        </span>
      </div>
      <div
        aria-hidden="true"
        className="m-toast m-toast-b absolute -top-20 -right-4 z-10 hidden w-60 items-start gap-3 rounded-xl border border-line bg-panel/95 p-3.5 shadow-xl shadow-black/20 backdrop-blur md:flex"
      >
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-good/15 text-good">
          <CheckIcon className="size-4" />
        </span>
        <span className="min-w-0">
          <span className="block text-xs font-semibold text-ink">Resolved in v2.5.1</span>
          <span className="block text-2xs text-ink-3">No new FatalException events</span>
        </span>
      </div>
    </>
  );
}
