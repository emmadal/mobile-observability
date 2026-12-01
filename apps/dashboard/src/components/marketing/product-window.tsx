/**
 * Miniature product UIs for the marketing pages: a chart, an issue list, a
 * session timeline and a launch report — drawn in SVG/HTML and animated by
 * the in-view classes the Reveal wrapper adds (bars grow, rows slide in).
 * All decorative; the real numbers live in the dashboard.
 *
 * No SSR inline style attributes — the nonce CSP refuses them — so charts
 * are SVG (geometry lives in attributes, not styles) and every animation
 * value is a class from ../(marketing)/marketing.css.
 */

import { ChevronRightIcon, CloseIcon, NetworkIcon } from '@/components/icons';

/** Shared bar-chart bits. Bars grow from the baseline when in view. */
function Bars({
  values,
  targetPercent,
  targetLabel,
  classFor,
}: {
  values: number[];
  /** Dashed target line height, percent. */
  targetPercent?: number;
  targetLabel?: string;
  classFor?: (value: number) => string;
}) {
  const width = 280;
  const height = 110;
  const gap = 6;
  const barWidth = (width - gap * (values.length - 1)) / values.length;
  return (
    <svg
      viewBox={`0 0 ${width} ${height + 16}`}
      className="w-full"
      role="img"
      aria-label={targetLabel ? `Bar chart with ${targetLabel}` : 'Bar chart'}
    >
      {targetPercent !== undefined && (
        <>
          <line
            x1="0"
            x2={width}
            y1={(100 - targetPercent) * 0.01 * height}
            y2={(100 - targetPercent) * 0.01 * height}
            className="stroke-warning"
            strokeWidth="1.5"
            strokeDasharray="5 4"
          />
          {targetLabel && (
            <text
              x="2"
              y={(100 - targetPercent) * 0.01 * height - 6}
              textAnchor="start"
              className="fill-warning font-semibold"
              fontSize="10"
              fontWeight="600"
            >
              {targetLabel}
            </text>
          )}
        </>
      )}
      {values.map((value, index) => {
        const barHeight = (value / 100) * height;
        return (
          <rect
            key={value}
            className={`m-bar ${['m-i-1', 'm-i-2', 'm-i-3', 'm-i-4', 'm-i-5', 'm-i-6'][index % 6]} ${classFor?.(value) ?? 'fill-series/80'}`}
            x={index * (barWidth + gap)}
            y={height - barHeight}
            width={barWidth}
            height={barHeight}
            rx="2"
          />
        );
      })}
    </svg>
  );
}

const targetClass = (value: number) =>
  value >= 80 ? 'fill-good/70' : value >= 55 ? 'fill-series/80' : 'fill-warning/70';

/** Sessions chart with a target line, for the hero window. */
export function SessionsChart() {
  return (
    <Bars
      values={[34, 48, 42, 58, 52, 68, 62, 78, 72, 86, 80, 94]}
      targetPercent={62}
      targetLabel="target"
      classFor={targetClass}
    />
  );
}

/** Cold launch p75 per release, against the target. */
export function LaunchChart() {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex justify-between text-2xs text-ink-3">
        <span>2.4.0</span>
        <span>2.4.1</span>
        <span>2.5.0</span>
        <span>2.5.1</span>
      </div>
      <Bars
        values={[46, 52, 88, 66]}
        targetPercent={58}
        targetLabel="target 900 ms"
        classFor={(value) => (value > 70 ? 'fill-critical/70' : 'fill-series/80')}
      />
      <p className="text-2xs text-ink-3">
        2.5.0 regressed past the target, and 2.5.1 shipped the fix.
      </p>
    </div>
  );
}

/** Grouped issues, most recent first. */
export function IssueRows({ limit }: { limit?: number } = {}) {
  const rows = [
    {
      badge: 'Crash',
      tone: 'bg-critical/10 text-critical',
      type: 'FatalException',
      where: 'CartView.tsx, checkout',
      sessions: 14,
    },
    {
      badge: 'Error',
      tone: 'bg-warning/10 text-warning',
      type: 'NetworkTimeout',
      where: 'Identity API, /token',
      sessions: 9,
    },
    {
      badge: 'Error',
      tone: 'bg-warning/10 text-warning',
      type: 'KeyNotFound',
      where: 'SyncEngine, push',
      sessions: 3,
    },
  ];
  return (
    <ul className="flex flex-col gap-2">
      {rows.slice(0, limit ?? rows.length).map((row, index) => (
        <li
          key={row.type}
          className={`m-row ${['m-i-1', 'm-i-2', 'm-i-3'][index]} flex items-center gap-3 rounded-lg border border-line bg-night px-3 py-2`}
        >
          <span className={`rounded-full px-2 py-0.5 text-2xs font-semibold ${row.tone}`}>
            {row.badge}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-mono text-xs font-semibold text-ink">
              {row.type}
            </span>
            <span className="block truncate text-2xs text-ink-3">{row.where}</span>
          </span>
          <span className="shrink-0 text-2xs text-ink-3 tabular">{row.sessions} sessions</span>
        </li>
      ))}
    </ul>
  );
}

/** A session's timeline: navigation, network and errors interleaved. */
export function SessionTimeline() {
  const rows = [
    { icon: <ChevronRightIcon />, text: 'Screen Catalog', fatal: false },
    { icon: <NetworkIcon />, text: 'GET /api/catalog 200 (118 ms)', fatal: false },
    { icon: <ChevronRightIcon />, text: 'Screen CartView', fatal: false },
    { icon: <NetworkIcon />, text: 'GET /api/cart 200 (96 ms)', fatal: false },
    { icon: <CloseIcon />, text: 'FatalException in CartView', fatal: true },
  ];
  return (
    <ol className="flex flex-col gap-2.5">
      {rows.map((row, index) => (
        <li
          key={row.text}
          className={`m-row ${['m-i-1', 'm-i-2', 'm-i-3', 'm-i-4', 'm-i-5'][index]} flex items-center gap-2.5 text-xs`}
        >
          <span
            aria-hidden="true"
            className={`flex size-5 shrink-0 items-center justify-center rounded-full border border-line [&>svg]:size-3 ${
              row.fatal ? 'text-critical' : 'text-ink-3'
            }`}
          >
            {row.icon}
          </span>
          <span
            className={`truncate font-mono ${row.fatal ? 'font-semibold text-critical' : 'text-ink-2'}`}
          >
            {row.text}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** Network requests: the API error and the network failure look different. */
export function RequestRows() {
  const rows = [
    { status: '200', tone: 'bg-good/10 text-good', text: 'GET /api/catalog', ms: '118 ms' },
    {
      status: '500',
      tone: 'bg-critical/10 text-critical',
      text: 'POST /api/identity/token',
      ms: '412 ms',
    },
    { status: 'ERR', tone: 'bg-warning/10 text-warning', text: 'GET /api/cart', ms: 'timed out' },
    { status: '200', tone: 'bg-good/10 text-good', text: 'GET /api/session', ms: '96 ms' },
  ];
  return (
    <ul className="flex flex-col gap-2">
      {rows.map((row, index) => (
        <li
          key={row.text}
          className={`m-row ${['m-i-1', 'm-i-2', 'm-i-3', 'm-i-4'][index]} flex items-center gap-3 text-xs`}
        >
          <span
            className={`w-11 shrink-0 rounded-md px-1.5 py-0.5 text-center font-mono text-2xs font-semibold ${row.tone}`}
          >
            {row.status}
          </span>
          <span className="min-w-0 flex-1 truncate font-mono text-ink-2">{row.text}</span>
          <span className="shrink-0 text-2xs text-ink-3 tabular">{row.ms}</span>
        </li>
      ))}
      <li className="m-row m-i-5 flex items-center gap-2 pt-1 text-2xs text-ink-3">
        <span className="rounded-md bg-critical/10 px-1.5 py-0.5 font-mono font-semibold text-critical">
          500
        </span>
        is the API&apos;s answer. The timeout is the network&apos;s.
      </li>
    </ul>
  );
}
