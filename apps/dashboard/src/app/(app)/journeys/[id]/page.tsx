import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { deleteJourneyAction } from '@/app/actions/journeys';
import { ArrowLeftIcon } from '@/components/icons';
import { dangerButtonClass, PageHeader, Panel } from '@/components/ui';
import { UpgradePanel } from '@/features/billing/upgrade-panel';
import {
  CAUSE_HINTS,
  CAUSE_LABELS,
  type DropOffCause,
  type JourneyStep,
  ratio,
} from '@/features/journeys/model';
import {
  type AbandonedSession,
  analyzeJourney,
  type Culprit,
  getJourney,
  type JourneyAnalysis,
  type StepDropOff,
} from '@/features/journeys/service';
import { StepChips } from '@/features/journeys/step-chips';
import { parseOverviewFilters, rangeLabel, resolveWindow } from '@/features/overview/filters';
import { OverviewFrame } from '@/features/overview/overview-frame';
import { getFilterOptions } from '@/features/overview/service';
import { OverviewToolbar } from '@/features/overview/toolbar';
import { getOrgContext } from '@/features/projects/access';
import { formatCount, formatDateTime, timeAgo } from '@/features/telemetry/format';
import { getEntitlements } from '@/lib/billing/entitlements';

export const metadata = { title: 'Journey' };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default function JourneyPage(props: PageProps<'/journeys/[id]'>) {
  return (
    <Suspense fallback={<DetailSkeleton />}>
      <JourneyContent {...props} />
    </Suspense>
  );
}

async function JourneyContent({ params, searchParams }: PageProps<'/journeys/[id]'>) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const context = await getOrgContext();
  if (!context) notFound();
  const entitlements = await getEntitlements(context.organizationId);
  if (!entitlements.features.journeys) {
    return (
      <UpgradePanel
        feature="Journeys"
        description="See, for every step of a critical flow, why users gave up."
        currentPlanId={entitlements.planId}
        canManage={context.role === 'owner'}
      />
    );
  }
  const journey = await getJourney(context.organizationId, id);
  if (!journey) notFound();

  const query = await searchParams;
  const now = new Date();
  const parsed = parseOverviewFilters(query, now);
  const options = await getFilterOptions(context.organizationId);
  // The journey fixes the project; the other filters still apply.
  const filters = { ...parsed, project: journey.projectId };
  const window = resolveWindow(filters.range, now);
  const analysis = await analyzeJourney(journey, filters, window);

  return (
    <>
      <PageHeader
        title={journey.name}
        description={
          <>
            <Link
              href="/journeys"
              className="mb-2 inline-flex items-center gap-1 text-xs text-ink-3 hover:text-ink"
            >
              <ArrowLeftIcon className="size-3.5" /> All journeys
            </Link>
            <span className="block text-xs text-ink-3">{journey.projectName}</span>
            <StepChips steps={journey.steps} className="mt-2" />
          </>
        }
        aside={
          <form action={deleteJourneyAction}>
            <input type="hidden" name="journeyId" value={journey.id} />
            <button type="submit" className={dangerButtonClass}>
              Delete journey
            </button>
          </form>
        }
      />
      <OverviewFrame
        filters={filters}
        toolbar={<OverviewToolbar options={options} asOf={now.toISOString()} />}
      >
        <div className="flex flex-col gap-4 px-5 py-6 sm:px-8">
          <Totals analysis={analysis} rangeText={rangeLabel(filters.range)} />
          {analysis.started === 0 ? (
            <Panel title="No session started this journey in the range">
              <p className="px-5 pt-2 pb-5 text-sm text-ink-2">
                Check that the first step matches what the app reports: screen names come from the
                navigation integration (Expo Router, React Navigation or the Flutter{' '}
                <code className="font-mono text-xs text-ink">navigatorObserver</code>), events from{' '}
                <code className="font-mono text-xs text-ink">Observe.logEvent</code>. Or widen the
                time range.
              </p>
            </Panel>
          ) : (
            <>
              <Impact analysis={analysis} />
              <Funnel steps={journey.steps} analysis={analysis} />
              {analysis.dropOffs.map((drop) => (
                <DropOffPanel
                  key={drop.step}
                  drop={drop}
                  steps={journey.steps}
                  projectId={journey.projectId}
                />
              ))}
              <RecentAbandoned rows={analysis.recent} steps={journey.steps} now={now.getTime()} />
            </>
          )}
        </div>
      </OverviewFrame>
    </>
  );
}

function percent(value: number | null): string {
  return value === null ? '–' : `${Math.round(value * 100)}%`;
}

function formatSpan(ms: number | null): string {
  if (ms === null) return '–';
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.round(seconds / 60);
  return minutes < 60 ? `${minutes} min` : `${(minutes / 60).toFixed(1)} h`;
}

function Totals({ analysis, rangeText }: { analysis: JourneyAnalysis; rangeText: string }) {
  const finished = analysis.started - analysis.inProgress;
  const stats = [
    { label: 'Started', value: formatCount(analysis.started), detail: rangeText.toLowerCase() },
    {
      label: 'Completed',
      value: formatCount(analysis.completed),
      detail: `${formatCount(analysis.inProgress)} still in progress`,
    },
    {
      label: 'Conversion',
      value: percent(ratio(analysis.completed, finished)),
      detail: 'Of sessions that are over',
    },
    {
      label: 'Median time to complete',
      value: formatSpan(analysis.medianCompletionMs),
      detail: 'First step to last',
    },
  ];
  return (
    <Panel>
      <dl className="grid grid-cols-2 divide-line sm:grid-cols-4 sm:divide-x">
        {stats.map((stat) => (
          <div key={stat.label} className="flex flex-col gap-1 px-5 py-4">
            <dt className="text-xs text-ink-3">{stat.label}</dt>
            <dd className="font-wide text-lg font-semibold tracking-tight text-ink tabular">
              {stat.value}
            </dd>
            <dd className="text-2xs text-ink-3">{stat.detail}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

/** What bugs cost: conversion with and without a technical problem. */
function Impact({ analysis }: { analysis: JourneyAnalysis }) {
  const { withProblem, withoutProblem } = analysis.impact;
  const rateWith = ratio(withProblem.completed, withProblem.sessions);
  const rateWithout = ratio(withoutProblem.completed, withoutProblem.sessions);
  const lost =
    rateWith !== null && rateWithout !== null && rateWithout > rateWith
      ? Math.round(withProblem.sessions * (rateWithout - rateWith))
      : 0;
  return (
    <Panel
      title="What technical problems cost this journey"
      description="Sessions that hit a crash, freeze, failed request, rage tap, offline period or slow screen after starting, against those that did not."
    >
      <div className="grid grid-cols-1 gap-px border-t border-line bg-line sm:grid-cols-3 mt-3">
        <ImpactCell
          label="With a technical problem"
          rate={rateWith}
          detail={`${formatCount(withProblem.completed)} of ${formatCount(withProblem.sessions)} sessions completed`}
          tone="critical"
        />
        <ImpactCell
          label="Without"
          rate={rateWithout}
          detail={`${formatCount(withoutProblem.completed)} of ${formatCount(withoutProblem.sessions)} sessions completed`}
          tone="good"
        />
        <div className="flex flex-col gap-1 bg-panel px-5 py-4">
          <span className="text-xs text-ink-3">Completions lost to technical problems</span>
          <span className="font-wide text-2xl font-semibold tracking-tight text-ink tabular">
            {lost > 0 ? `≈ ${formatCount(lost)}` : '0'}
          </span>
          <span className="text-2xs text-ink-3">
            {lost > 0
              ? 'Had they converted like the sessions without a problem.'
              : 'Sessions with problems converted as well as the others.'}
          </span>
        </div>
      </div>
    </Panel>
  );
}

function ImpactCell({
  label,
  rate,
  detail,
  tone,
}: {
  label: string;
  rate: number | null;
  detail: string;
  tone: 'critical' | 'good';
}) {
  return (
    <div className="flex flex-col gap-1 bg-panel px-5 py-4">
      <span className="text-xs text-ink-3">{label}</span>
      <span
        className={`font-wide text-2xl font-semibold tracking-tight tabular ${tone === 'critical' ? 'text-critical' : 'text-good'}`}
      >
        {percent(rate)}
      </span>
      <span className="text-2xs text-ink-3">{detail}</span>
    </div>
  );
}

function Funnel({ steps, analysis }: { steps: JourneyStep[]; analysis: JourneyAnalysis }) {
  const started = Math.max(analysis.started, 1);
  return (
    <Panel title="Funnel" description="Sessions that reached each step, in order.">
      <ol className="mt-3 flex flex-col gap-3 border-t border-line px-5 py-4">
        {steps.map((step, index) => {
          const count = analysis.reached[index] ?? 0;
          const previous = index === 0 ? count : (analysis.reached[index - 1] ?? 0);
          const lostHere = previous - count;
          return (
            // biome-ignore lint/suspicious/noArrayIndexKey: stored steps never reorder; a name may repeat.
            <li key={`${step.kind}:${step.name}:${index}`} className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                <span className="flex min-w-0 items-center gap-2">
                  <span className="font-semibold text-ink-3 tabular">{index + 1}</span>
                  <span className="text-2xs font-medium text-ink-3 uppercase">
                    {step.kind === 'screen' ? 'Screen' : 'Event'}
                  </span>
                  <span className="truncate font-mono text-ink" title={step.name}>
                    {step.name}
                  </span>
                </span>
                <span className="text-ink-2 tabular">
                  {formatCount(count)}{' '}
                  <span className="text-ink-3">({percent(count / started)})</span>
                  {index > 0 && lostHere > 0 && (
                    <span className="ml-2 text-critical">−{formatCount(lostHere)}</span>
                  )}
                </span>
              </div>
              <progress
                aria-label={`Sessions that reached step ${index + 1}`}
                className="usage-bar w-full"
                max={started}
                value={count}
              />
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}

function DropOffPanel({
  drop,
  steps,
  projectId,
}: {
  drop: StepDropOff;
  steps: JourneyStep[];
  projectId: string;
}) {
  const step = steps[drop.step - 1];
  const next = steps[drop.step];
  if (!step || !next) return null;
  const rows: {
    key: string;
    label: string;
    hint: string;
    sessions: number;
    culprit: Culprit | null;
  }[] = [
    ...drop.causes.map((cause) => ({
      key: cause.cause,
      label: CAUSE_LABELS[cause.cause],
      hint: CAUSE_HINTS[cause.cause],
      sessions: cause.sessions,
      culprit: cause.culprit,
    })),
    ...(drop.noSignal > 0
      ? [
          {
            key: 'none',
            label: 'No technical signal',
            hint: 'Nothing broke: look at the product, the copy or the price.',
            sessions: drop.noSignal,
            culprit: null,
          },
        ]
      : []),
  ];
  return (
    <Panel
      title={`${formatCount(drop.sessions)} ${drop.sessions === 1 ? 'session' : 'sessions'} stopped after step ${drop.step}`}
      description={`Reached ${step.name} and never got to ${next.name}. A session can show several causes.`}
    >
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[44rem] text-left text-xs">
          <thead className="border-y border-line text-ink-3">
            <tr>
              <th scope="col" className="w-[38%] px-5 py-2 font-medium">
                Cause after the step
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                Share of drop-offs
              </th>
              <th scope="col" className="px-5 py-2 font-medium">
                Most frequent culprit
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const share = Math.round((row.sessions / Math.max(drop.sessions, 1)) * 100);
              return (
                <tr key={row.key} className="border-b border-line last:border-b-0">
                  <td className="px-5 py-3">
                    <p className={`font-medium ${row.key === 'none' ? 'text-ink-2' : 'text-ink'}`}>
                      {row.label}
                    </p>
                    <p className="mt-0.5 text-2xs text-ink-3">{row.hint}</p>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex items-center gap-2">
                      {/* A progress bar, not a styled div: the nonce CSP blocks inline widths. */}
                      <progress
                        aria-label={`${row.label}: ${share}% of drop-offs`}
                        className="usage-bar w-28"
                        data-tone={row.key === 'none' ? 'muted' : 'critical'}
                        max={100}
                        value={share}
                      />
                      <span className="text-ink-2 tabular">
                        {share}% <span className="text-ink-3">({formatCount(row.sessions)})</span>
                      </span>
                    </div>
                  </td>
                  <td className="px-5 py-3">
                    <CulpritLink culprit={row.culprit} projectId={projectId} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

function CulpritLink({ culprit, projectId }: { culprit: Culprit | null; projectId: string }) {
  if (!culprit) return <span className="text-ink-3">–</span>;
  if (culprit.kind === 'issue') {
    return (
      <Link
        href={`/issues/${culprit.issueId}`}
        className="line-clamp-2 wrap-anywhere text-ink hover:underline"
      >
        {culprit.label}
      </Link>
    );
  }
  if (culprit.kind === 'endpoint') {
    const path = culprit.label.split(' ').slice(1).join(' ');
    return (
      <Link
        href={`/network?project=${projectId}&status=failed&q=${encodeURIComponent(path)}`}
        className="font-mono wrap-anywhere text-ink hover:underline"
      >
        {culprit.label}
      </Link>
    );
  }
  return <span className="font-mono wrap-anywhere text-ink">{culprit.label}</span>;
}

function CauseChip({ cause }: { cause: DropOffCause }) {
  return (
    <span className="rounded bg-critical/10 px-1.5 py-0.5 text-2xs font-medium text-critical ring-1 ring-critical/25 ring-inset">
      {CAUSE_LABELS[cause]}
    </span>
  );
}

function RecentAbandoned({
  rows,
  steps,
  now,
}: {
  rows: AbandonedSession[];
  steps: JourneyStep[];
  now: number;
}) {
  if (rows.length === 0) return null;
  return (
    <Panel
      title="Recent abandoned sessions"
      description="Open one to read what happened, in order."
    >
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[48rem] text-left text-xs">
          <thead className="border-y border-line text-ink-3">
            <tr>
              <th scope="col" className="px-5 py-2 font-medium">
                Session
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                User
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                Last step
              </th>
              <th scope="col" className="px-3 py-2 font-medium">
                Causes
              </th>
              <th scope="col" className="px-5 py-2 text-right font-medium">
                When
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.sessionId} className="border-b border-line last:border-b-0">
                <td className="px-5 py-3">
                  {row.sessionRowId ? (
                    <Link
                      href={`/sessions/${row.sessionRowId}`}
                      className="font-mono text-ink hover:underline"
                    >
                      {row.sessionId.slice(0, 8)}
                    </Link>
                  ) : (
                    <span className="font-mono text-ink-2">{row.sessionId.slice(0, 8)}</span>
                  )}
                  <p className="mt-0.5 text-2xs text-ink-3">
                    {[row.platform, row.appVersion].filter(Boolean).join(', ') || 'n/a'}
                  </p>
                </td>
                <td className="px-3 py-3">
                  <span className="font-mono text-ink-2">
                    {row.phone ?? row.userId ?? 'Anonymous'}
                  </span>
                  {row.segment && (
                    <span className="ml-1.5 rounded bg-raised px-1.5 py-0.5 text-2xs font-medium text-ink-2 uppercase">
                      {row.segment}
                    </span>
                  )}
                </td>
                <td className="px-3 py-3 font-mono text-ink-2">
                  {row.step}. {steps[row.step - 1]?.name ?? ''}
                </td>
                <td className="px-3 py-3">
                  {row.causes.length === 0 ? (
                    <span className="text-ink-3">No technical signal</span>
                  ) : (
                    <span className="flex flex-wrap gap-1">
                      {row.causes.map((cause) => (
                        <CauseChip key={cause} cause={cause} />
                      ))}
                    </span>
                  )}
                </td>
                <td className="px-5 py-3 text-right whitespace-nowrap text-ink-3 tabular">
                  <time dateTime={row.at.toISOString()} title={formatDateTime(row.at)}>
                    {timeAgo(row.at, now)}
                  </time>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

function DetailSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-4 px-5 py-6 sm:px-8">
      <div className="h-20 motion-safe:animate-pulse rounded-[10px] border border-line bg-panel" />
      <div className="h-40 motion-safe:animate-pulse rounded-[10px] border border-line bg-panel" />
      <div className="h-72 motion-safe:animate-pulse rounded-[10px] border border-line bg-panel" />
    </div>
  );
}
