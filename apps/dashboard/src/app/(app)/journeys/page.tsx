import Link from 'next/link';
import { Suspense } from 'react';
import { ArrowRightIcon } from '@/components/icons';
import { PageHeader, Panel } from '@/components/ui';
import { UpgradePanel } from '@/features/billing/upgrade-panel';
import { JourneyForm } from '@/features/journeys/journey-form';
import { ratio } from '@/features/journeys/model';
import {
  type Journey,
  type JourneySummary,
  journeySuggestions,
  listJourneys,
  summarizeJourney,
} from '@/features/journeys/service';
import { StepChips } from '@/features/journeys/step-chips';
import {
  parseOverviewFilters,
  rangeLabel,
  resolveWindow,
  toSearchParams,
} from '@/features/overview/filters';
import { OverviewFrame } from '@/features/overview/overview-frame';
import { getFilterOptions } from '@/features/overview/service';
import { OverviewToolbar } from '@/features/overview/toolbar';
import { getOrgContext } from '@/features/projects/access';
import { formatCount } from '@/features/telemetry/format';
import { getEntitlements } from '@/lib/billing/entitlements';

export const metadata = { title: 'Journeys' };

/** Journeys analysed on the list page; the rest still link to their page. */
const SUMMARIZED = 12;

export default function JourneysPage({ searchParams }: PageProps<'/journeys'>) {
  return (
    <>
      <PageHeader
        title="Journeys"
        description="Your critical flows, step by step: how many sessions got through, and for those that gave up, the crash, API error, network failure, rage tap or slow screen that came right before."
        aside="Times in UTC"
      />
      <Suspense fallback={<JourneysSkeleton />}>
        <JourneysContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function JourneysContent({ searchParams }: Pick<PageProps<'/journeys'>, 'searchParams'>) {
  const context = await getOrgContext();
  if (!context) {
    return (
      <div className="px-5 py-8 sm:px-8">
        <p className="text-sm text-ink-2">This account is not part of a workspace yet.</p>
      </div>
    );
  }
  const entitlements = await getEntitlements(context.organizationId);
  if (!entitlements.features.journeys) {
    return (
      <UpgradePanel
        feature="Journeys"
        description="Define your signup, KYC or checkout flow and see, for every step, why users gave up: the crash, the failing API, the dead network or the button they kept tapping."
        currentPlanId={entitlements.planId}
        canManage={context.role === 'owner'}
      />
    );
  }

  const params = await searchParams;
  const now = new Date();
  const parsed = parseOverviewFilters(params, now);
  const options = await getFilterOptions(context.organizationId);
  if (options.projects.length === 0) {
    return (
      <div className="px-5 py-8 sm:px-8">
        <Panel title="No projects yet" className="max-w-2xl">
          <p className="px-5 pt-2 pb-5 text-sm text-ink-2">
            Create a project in Settings, then define the journeys your users take in its apps.
          </p>
        </Panel>
      </div>
    );
  }
  const filters = options.projects.some((project) => project.id === parsed.project)
    ? parsed
    : { ...parsed, project: null };
  const window = resolveWindow(filters.range, now);
  const projectIds = filters.project ? [filters.project] : options.projects.map((p) => p.id);

  const [journeys, suggestions] = await Promise.all([
    listJourneys(context.organizationId, filters.project),
    journeySuggestions(projectIds),
  ]);
  const summaries = await Promise.all(
    journeys
      .slice(0, SUMMARIZED)
      .map((journey) => summarizeJourney(journey, filters, window).then((s) => [journey.id, s])),
  );
  const summaryById = new Map(summaries as [string, JourneySummary][]);
  const query = toSearchParams(filters).toString();

  return (
    <OverviewFrame
      filters={filters}
      toolbar={<OverviewToolbar options={options} asOf={now.toISOString()} />}
    >
      <div className="flex flex-col gap-4 px-5 py-6 sm:px-8">
        <Panel
          title={journeys.length === 0 ? 'No journeys yet' : 'Journeys'}
          description={
            journeys.length === 0
              ? 'A journey is the path users take to get something done. Start with the one that makes you money.'
              : `${rangeLabel(filters.range)}. Conversion counts sessions that started the journey in the range.`
          }
        >
          {journeys.length > 0 ? (
            <ul className="mt-3 divide-y divide-line border-t border-line">
              {journeys.map((journey) => (
                <JourneyRow
                  key={journey.id}
                  journey={journey}
                  summary={summaryById.get(journey.id) ?? null}
                  href={`/journeys/${journey.id}${query ? `?${query}` : ''}`}
                />
              ))}
            </ul>
          ) : (
            <p className="px-5 pt-2 pb-5 text-sm text-ink-2">
              Steps are screens your navigation integration already reports and events you send with{' '}
              <code className="font-mono text-xs text-ink">Observe.logEvent</code>. Both SDKs (React
              Native, Expo and Flutter) work the same way.
            </p>
          )}
        </Panel>

        <Panel
          title="New journey"
          description="Steps must happen in order within one session. Sessions still running are never counted as drop-offs."
        >
          <JourneyForm
            projects={options.projects
              .filter((project) => !filters.project || project.id === filters.project)
              .map((project) => ({ id: project.id, name: project.name }))}
            screens={suggestions.screens}
            events={suggestions.events}
          />
        </Panel>
      </div>
    </OverviewFrame>
  );
}

function JourneyRow({
  journey,
  summary,
  href,
}: {
  journey: Journey;
  summary: JourneySummary | null;
  href: string;
}) {
  const conversion = summary ? ratio(summary.completed, summary.started) : null;
  return (
    <li>
      <Link
        href={href}
        className="group flex flex-col gap-3 px-5 py-4 transition-colors hover:bg-raised/40 lg:flex-row lg:items-center lg:gap-6"
      >
        <div className="min-w-0 flex-1">
          <p className="flex items-center gap-2 text-sm font-semibold text-ink">
            {journey.name}
            <span className="text-2xs font-normal text-ink-3">{journey.projectName}</span>
          </p>
          <StepChips steps={journey.steps} className="mt-2" />
        </div>
        {summary && (
          <dl className="grid shrink-0 grid-cols-3 gap-6 text-right">
            <div>
              <dt className="text-2xs text-ink-3">Started</dt>
              <dd className="text-sm font-semibold text-ink tabular">
                {formatCount(summary.started)}
              </dd>
            </div>
            <div>
              <dt className="text-2xs text-ink-3">Completed</dt>
              <dd className="text-sm font-semibold text-ink tabular">
                {formatCount(summary.completed)}
              </dd>
            </div>
            <div>
              <dt className="text-2xs text-ink-3">Conversion</dt>
              <dd className="text-sm font-semibold text-ink tabular">
                {conversion === null ? '–' : `${Math.round(conversion * 100)}%`}
              </dd>
            </div>
          </dl>
        )}
        <ArrowRightIcon className="hidden size-4 shrink-0 text-ink-3 transition-transform group-hover:translate-x-0.5 lg:block" />
      </Link>
    </li>
  );
}

function JourneysSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-4 px-5 py-6 sm:px-8">
      <div className="h-48 motion-safe:animate-pulse rounded-[10px] border border-line bg-panel" />
      <div className="h-72 motion-safe:animate-pulse rounded-[10px] border border-line bg-panel" />
    </div>
  );
}
