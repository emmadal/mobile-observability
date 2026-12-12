import Link from 'next/link';
import { Suspense } from 'react';
import { PageHeader, Panel } from '@/components/ui';
import { UpgradePanel } from '@/features/billing/upgrade-panel';
import { formatBytes, formatOfflineTime } from '@/features/connectivity/format';
import { type Connectivity, getConnectivity } from '@/features/connectivity/service';
import { parseOverviewFilters, rangeLabel, resolveWindow } from '@/features/overview/filters';
import { formatDuration } from '@/features/overview/format';
import { OverviewFrame } from '@/features/overview/overview-frame';
import { getFilterOptions } from '@/features/overview/service';
import { OverviewToolbar } from '@/features/overview/toolbar';
import { getOrgContext } from '@/features/projects/access';
import { formatCount } from '@/features/telemetry/format';
import { getEntitlements } from '@/lib/billing/entitlements';

export const metadata = { title: 'Connectivity' };

export default function ConnectivityPage({ searchParams }: PageProps<'/connectivity'>) {
  return (
    <>
      <PageHeader
        title="Connectivity"
        description="The network your users actually live on: how long they are offline, how much of their mobile data your app spends, and which countries, connection types and endpoints fail or weigh the most."
        aside="Times in UTC"
      />
      <Suspense fallback={<ConnectivitySkeleton />}>
        <ConnectivityContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function ConnectivityContent({
  searchParams,
}: Pick<PageProps<'/connectivity'>, 'searchParams'>) {
  const context = await getOrgContext();
  if (!context) {
    return (
      <div className="px-5 py-8 sm:px-8">
        <p className="text-sm text-ink-2">This account is not part of a workspace yet.</p>
      </div>
    );
  }
  const entitlements = await getEntitlements(context.organizationId);
  if (!entitlements.features.detailedPages) {
    return (
      <UpgradePanel
        feature="Connectivity"
        description="Time offline per session, mobile data per session, and failures by country, connection type and endpoint."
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
            Create a project in Settings, then network conditions appear here as your apps report.
          </p>
        </Panel>
      </div>
    );
  }
  const filters = options.projects.some((project) => project.id === parsed.project)
    ? parsed
    : { ...parsed, project: null };
  const data = await getConnectivity(options, filters, resolveWindow(filters.range, now));

  return (
    <OverviewFrame
      filters={filters}
      toolbar={<OverviewToolbar options={options} asOf={now.toISOString()} />}
    >
      <div className="flex flex-col gap-4 px-5 py-6 sm:px-8">
        <Headline data={data} rangeText={rangeLabel(filters.range)} />
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <ConnectionTypes rows={data.connectionTypes} />
          <HeavyEndpoints data={data} />
        </div>
        <Countries data={data} />
      </div>
    </OverviewFrame>
  );
}

const share = (part: number, whole: number) =>
  whole > 0 ? `${Math.round((part / whole) * 1000) / 10}%` : '–';

function Headline({ data, rangeText }: { data: Connectivity; rangeText: string }) {
  const stats = [
    {
      label: 'Sessions that went offline',
      value: share(data.offline.offlineSessions, data.offline.sessions),
      detail: `${formatCount(data.offline.offlineSessions)} of ${formatCount(data.offline.sessions)} sessions, ${rangeText.toLowerCase()}`,
    },
    {
      label: 'Time offline per affected session',
      value: formatOfflineTime(data.offline.medianOfflineMs),
      detail: `Median; 1 in 10 over ${formatOfflineTime(data.offline.p90OfflineMs)}`,
    },
    {
      label: 'API data per session',
      value: formatBytes(data.data.medianBytes),
      detail: `Median; 1 in 20 over ${formatBytes(data.data.p95Bytes)}`,
    },
    {
      label: 'Over cellular',
      value: data.data.cellularShare === null ? '–' : share(data.data.cellularShare, 1),
      detail: `of API data; ${formatBytes(data.data.medianCellularBytes)} per cellular session`,
    },
  ];
  return (
    <Panel>
      <dl className="grid grid-cols-1 divide-line sm:grid-cols-2 sm:divide-x lg:grid-cols-4">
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
      <p className="border-t border-line px-5 py-3 text-2xs text-ink-3">
        Offline time comes from the SDK&apos;s connectivity transitions; data is what the requests
        it records sent and received (images and video loaded natively are not counted).
      </p>
    </Panel>
  );
}

const TYPE_LABELS: Record<string, string> = {
  wifi: 'Wi-Fi',
  cellular: 'Cellular',
  ethernet: 'Ethernet',
  none: 'No connection',
  unknown: 'Unknown',
};

function ConnectionTypes({ rows }: { rows: Connectivity['connectionTypes'] }) {
  return (
    <Panel
      title="By connection type"
      description="Network failures (no answer) are the network's fault; API errors are the backend's."
    >
      {rows.length === 0 ? (
        <Empty />
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[36rem] text-left text-xs">
            <thead className="border-y border-line text-ink-3">
              <tr>
                <th scope="col" className="px-5 py-2 font-medium">
                  Connection
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  Requests
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  Network failures
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  API errors
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  p50 / p95
                </th>
                <th scope="col" className="px-5 py-2 text-right font-medium">
                  Avg response
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.type} className="border-b border-line last:border-b-0">
                  <td className="px-5 py-3 font-medium text-ink">
                    {TYPE_LABELS[row.type] ?? row.type}
                  </td>
                  <td className="px-3 py-3 text-right text-ink-2 tabular">
                    {formatCount(row.requests)}
                  </td>
                  <td
                    className={`px-3 py-3 text-right tabular ${row.networkFailures > 0 ? 'text-critical' : 'text-ink-3'}`}
                  >
                    {share(row.networkFailures, row.requests)}
                  </td>
                  <td
                    className={`px-3 py-3 text-right tabular ${row.apiErrors > 0 ? 'text-warning' : 'text-ink-3'}`}
                  >
                    {share(row.apiErrors, row.requests)}
                  </td>
                  <td className="px-3 py-3 text-right whitespace-nowrap text-ink-2 tabular">
                    {row.p50Ms === null ? '–' : formatDuration(row.p50Ms)} /{' '}
                    {row.p95Ms === null ? '–' : formatDuration(row.p95Ms)}
                  </td>
                  <td className="px-5 py-3 text-right text-ink-2 tabular">
                    {formatBytes(row.avgResponseBytes)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

function HeavyEndpoints({ data }: { data: Connectivity }) {
  return (
    <Panel
      title="Heaviest endpoints on cellular"
      description="What your app costs users on a data plan, per endpoint. Compress, paginate or cache the top ones first."
    >
      {data.heavyEndpoints.length === 0 ? (
        <Empty text="No cellular traffic with a known size in this range." />
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[36rem] text-left text-xs">
            <thead className="border-y border-line text-ink-3">
              <tr>
                <th scope="col" className="w-1/2 px-5 py-2 font-medium">
                  Endpoint
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  Total
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  Per response
                </th>
                <th scope="col" className="px-5 py-2 text-right font-medium">
                  Per 1,000 sessions
                </th>
              </tr>
            </thead>
            <tbody>
              {data.heavyEndpoints.map((row) => (
                <tr
                  key={`${row.method} ${row.host}${row.path}`}
                  className="border-b border-line last:border-b-0"
                >
                  <td className="px-5 py-3">
                    <Link
                      href={`/network?q=${encodeURIComponent(row.path)}`}
                      className="font-mono wrap-anywhere text-ink hover:underline"
                    >
                      <span className="text-ink-3">{row.method}</span> {row.host}
                      {row.path}
                    </Link>
                    <p className="mt-0.5 text-2xs text-ink-3">
                      {formatCount(row.requests)} requests in {formatCount(row.sessions)} sessions
                    </p>
                  </td>
                  <td className="px-3 py-3 text-right text-ink tabular">
                    {formatBytes(row.totalBytes)}
                  </td>
                  <td className="px-3 py-3 text-right text-ink-2 tabular">
                    {formatBytes(row.avgResponseBytes)}
                  </td>
                  <td className="px-5 py-3 text-right text-ink-2 tabular">
                    {data.sessionsWithTraffic > 0
                      ? formatBytes((row.totalBytes / data.sessionsWithTraffic) * 1000)
                      : '–'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });

function countryName(code: string | null): string {
  if (!code) return 'Unknown';
  try {
    return regionNames.of(code.toUpperCase()) ?? code;
  } catch {
    return code;
  }
}

function Countries({ data }: { data: Connectivity }) {
  return (
    <Panel
      title="By country"
      description="Where users go offline, where requests never get an answer, and what a session costs on cellular. Country comes from the ingest edge."
    >
      {data.countries.length === 0 ? (
        <Empty />
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[44rem] text-left text-xs">
            <thead className="border-y border-line text-ink-3">
              <tr>
                <th scope="col" className="px-5 py-2 font-medium">
                  Country
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  Sessions
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  Went offline
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  Network failures
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  p75 latency
                </th>
                <th scope="col" className="px-5 py-2 text-right font-medium">
                  Cellular data / session
                </th>
              </tr>
            </thead>
            <tbody>
              {data.countries.map((row) => (
                <tr key={row.country ?? 'unknown'} className="border-b border-line last:border-b-0">
                  <td className="px-5 py-3 font-medium text-ink">
                    {countryName(row.country)}
                    {row.country && (
                      <span className="ml-1.5 font-mono text-2xs text-ink-3">{row.country}</span>
                    )}
                  </td>
                  <td className="px-3 py-3 text-right text-ink-2 tabular">
                    {formatCount(row.sessions)}
                  </td>
                  <td className="px-3 py-3 text-right text-ink-2 tabular">
                    {share(row.offlineSessions, row.sessions)}
                  </td>
                  <td
                    className={`px-3 py-3 text-right tabular ${row.networkFailures > 0 ? 'text-critical' : 'text-ink-3'}`}
                  >
                    {share(row.networkFailures, row.requests)}
                  </td>
                  <td className="px-3 py-3 text-right text-ink-2 tabular">
                    {row.p75Ms === null ? '–' : formatDuration(row.p75Ms)}
                  </td>
                  <td className="px-5 py-3 text-right text-ink-2 tabular">
                    {formatBytes(row.cellularBytesPerSession)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

function Empty({ text = 'No requests in this range.' }: { text?: string }) {
  return <p className="px-5 pt-2 pb-5 text-sm text-ink-2">{text}</p>;
}

function ConnectivitySkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-4 px-5 py-6 sm:px-8">
      <div className="h-28 motion-safe:animate-pulse rounded-[10px] border border-line bg-panel" />
      <div className="h-72 motion-safe:animate-pulse rounded-[10px] border border-line bg-panel" />
    </div>
  );
}
