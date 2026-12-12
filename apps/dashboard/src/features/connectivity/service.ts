import 'server-only';

import { INTERNAL_EVENTS } from '@mobile-observability/protocol';
import { type SQL, sql } from 'drizzle-orm';
import { getDb } from '@/db/client';
import type { OverviewFilters, ResolvedWindow } from '@/features/overview/filters';
import type { FilterOptions } from '@/features/overview/service';
import { selectedProjectIds } from '@/features/performance/service';

export interface OfflineStats {
  /** Sessions that started in the window. */
  sessions: number;
  /** Of those, sessions that lost connectivity at least once. */
  offlineSessions: number;
  /** Median and p90 time offline per affected session, ms. */
  medianOfflineMs: number | null;
  p90OfflineMs: number | null;
}

export interface DataStats {
  /** Sessions with at least one recorded request. */
  sessions: number;
  /** API bytes (sent + received) per session: median and p95. */
  medianBytes: number | null;
  p95Bytes: number | null;
  /** Share of the bytes that went over cellular, 0..1. */
  cellularShare: number | null;
  /** Cellular bytes per session with cellular traffic: median. */
  medianCellularBytes: number | null;
}

export interface ConnectionTypeRow {
  type: string;
  requests: number;
  networkFailures: number;
  apiErrors: number;
  p50Ms: number | null;
  p95Ms: number | null;
  avgResponseBytes: number | null;
}

export interface CountryRow {
  country: string | null;
  sessions: number;
  offlineSessions: number;
  requests: number;
  networkFailures: number;
  p75Ms: number | null;
  /** Cellular bytes per session that used cellular. */
  cellularBytesPerSession: number | null;
}

export interface HeavyEndpoint {
  method: string;
  host: string;
  path: string;
  requests: number;
  totalBytes: number;
  avgResponseBytes: number | null;
  sessions: number;
}

export interface Connectivity {
  offline: OfflineStats;
  data: DataStats;
  connectionTypes: ConnectionTypeRow[];
  countries: CountryRow[];
  heavyEndpoints: HeavyEndpoint[];
  /** Data the heaviest endpoints cost per 1,000 sessions with traffic. */
  sessionsWithTraffic: number;
}

const EMPTY: Connectivity = {
  offline: { sessions: 0, offlineSessions: 0, medianOfflineMs: null, p90OfflineMs: null },
  data: {
    sessions: 0,
    medianBytes: null,
    p95Bytes: null,
    cellularShare: null,
    medianCellularBytes: null,
  },
  connectionTypes: [],
  countries: [],
  heavyEndpoints: [],
  sessionsWithTraffic: 0,
};

/** Offline windows of sessions that started in the window are read this far past it. */
const TAIL = sql`interval '6 hours'`;
const COUNTRY_LIMIT = 15;
const ENDPOINT_LIMIT = 10;
const networkFailure = sql`(r.status_code = 0 or r.error is not null)`;
const apiError = sql`(r.status_code >= 400 and r.error is null)`;
const bytes = sql`(coalesce(r.bytes_received, 0) + coalesce(r.bytes_sent, 0))`;

function scopeOf(projectIds: string[], filters: OverviewFilters, alias: string): SQL {
  const column = (name: string) => sql.raw(`${alias}.${name}`);
  const parts: SQL[] = [
    sql`${column('project_id')} in (${sql.join(
      projectIds.map((id) => sql`${id}::uuid`),
      sql`, `,
    )})`,
  ];
  if (filters.platform) parts.push(sql`${column('platform')} = ${filters.platform}`);
  if (filters.environment) parts.push(sql`${column('environment')} = ${filters.environment}`);
  if (filters.version) parts.push(sql`${column('app_version')} = ${filters.version}`);
  return sql.join(parts, sql` and `);
}

const num = (value: unknown): number | null =>
  value === null || value === undefined ? null : Number(value);

/**
 * The network conditions users live in: time offline per session, API data
 * per session and over cellular, failures and latency per connection type
 * and per country, and the endpoints that cost the most cellular data.
 */
export async function getConnectivity(
  options: FilterOptions,
  filters: OverviewFilters,
  window: ResolvedWindow,
): Promise<Connectivity> {
  const projectIds = selectedProjectIds(options, filters);
  if (projectIds.length === 0) return EMPTY;
  const db = getDb();
  const from = window.from.toISOString();
  const to = window.to.toISOString();
  const requestWindow = sql`r.timestamp >= ${from}::timestamptz and r.timestamp < ${to}::timestamptz`;

  /** Sessions in the window with their offline time (null when never offline). */
  const offlineBase = sql`
    with scoped as (
      select s.project_id, s.session_id, s.client_country,
        coalesce(s.ended_at, s.last_seen_at) as session_end
      from sessions s
      where ${scopeOf(projectIds, filters, 's')}
        and s.started_at >= ${from}::timestamptz and s.started_at < ${to}::timestamptz
    ),
    transitions as (
      select l.project_id, l.session_id, l.name, l.timestamp as ts,
        lead(l.timestamp) over (
          partition by l.project_id, l.session_id order by l.timestamp, l.id
        ) as next_ts
      from log_events l
      where ${scopeOf(projectIds, filters, 'l')}
        and l.name in (${INTERNAL_EVENTS.offline}, ${INTERNAL_EVENTS.online})
        and l.session_id is not null
        and l.timestamp >= ${from}::timestamptz and l.timestamp < ${to}::timestamptz + ${TAIL}
    ),
    offline as (
      select t.project_id, t.session_id,
        sum(greatest(0, extract(epoch from (
          least(coalesce(t.next_ts, greatest(sc.session_end, t.ts)), t.ts + interval '1 day') - t.ts
        )) * 1000)) as ms
      from transitions t
      join scoped sc on sc.project_id = t.project_id and sc.session_id = t.session_id
      where t.name = ${INTERNAL_EVENTS.offline}
      group by t.project_id, t.session_id
    ),
    per_session as (
      select sc.*, o.ms as offline_ms
      from scoped sc
      left join offline o on o.project_id = sc.project_id and o.session_id = sc.session_id
    )
  `;

  /** API bytes per session in the window, split cellular / other. */
  const dataBase = sql`
    with per_session as (
      select r.project_id, r.session_id,
        sum(${bytes}) as total,
        sum(${bytes}) filter (where r.network_type = 'cellular') as cellular
      from requests r
      where ${scopeOf(projectIds, filters, 'r')} and ${requestWindow} and r.session_id is not null
      group by r.project_id, r.session_id
    )
  `;

  const [
    offlineResult,
    dataResult,
    typeResult,
    countryResult,
    countryOfflineResult,
    endpointResult,
  ] = await Promise.all([
    db.execute<{
      sessions: number;
      offline_sessions: number;
      median_ms: number | null;
      p90_ms: number | null;
    }>(sql`${offlineBase}
        select count(*)::int as sessions,
          (count(*) filter (where offline_ms is not null))::int as offline_sessions,
          percentile_cont(0.5) within group (order by offline_ms) filter (where offline_ms is not null) as median_ms,
          percentile_cont(0.9) within group (order by offline_ms) filter (where offline_ms is not null) as p90_ms
        from per_session`),
    db.execute<{
      sessions: number;
      median_bytes: number | null;
      p95_bytes: number | null;
      total: number | null;
      cellular: number | null;
      median_cellular: number | null;
    }>(sql`${dataBase}
        select count(*)::int as sessions,
          percentile_cont(0.5) within group (order by total) as median_bytes,
          percentile_cont(0.95) within group (order by total) as p95_bytes,
          sum(total)::float8 as total,
          sum(cellular)::float8 as cellular,
          percentile_cont(0.5) within group (order by cellular) filter (where cellular > 0) as median_cellular
        from per_session`),
    db.execute<{
      type: string;
      requests: number;
      network_failures: number;
      api_errors: number;
      p50: number | null;
      p95: number | null;
      avg_bytes: number | null;
    }>(sql`
        select coalesce(nullif(r.network_type, ''), 'unknown') as type,
          count(*)::int as requests,
          (count(*) filter (where ${networkFailure}))::int as network_failures,
          (count(*) filter (where ${apiError}))::int as api_errors,
          percentile_cont(0.5) within group (order by r.duration_ms) as p50,
          percentile_cont(0.95) within group (order by r.duration_ms) as p95,
          avg(r.bytes_received) as avg_bytes
        from requests r
        where ${scopeOf(projectIds, filters, 'r')} and ${requestWindow}
        group by 1
        order by count(*) desc`),
    db.execute<{
      country: string | null;
      requests: number;
      network_failures: number;
      p75: number | null;
      cellular_per_session: number | null;
    }>(sql`
        with by_session as (
          select r.client_country as country, r.project_id, r.session_id,
            sum(${bytes}) filter (where r.network_type = 'cellular') as cellular
          from requests r
          where ${scopeOf(projectIds, filters, 'r')} and ${requestWindow}
          group by 1, 2, 3
        ),
        cellular as (
          select country, avg(cellular) filter (where cellular > 0) as per_session
          from by_session group by country
        )
        select r.client_country as country, count(*)::int as requests,
          (count(*) filter (where ${networkFailure}))::int as network_failures,
          percentile_cont(0.75) within group (order by r.duration_ms) as p75,
          (select c.per_session from cellular c where c.country is not distinct from r.client_country) as cellular_per_session
        from requests r
        where ${scopeOf(projectIds, filters, 'r')} and ${requestWindow}
        group by r.client_country`),
    db.execute<{
      country: string | null;
      sessions: number;
      offline_sessions: number;
    }>(sql`${offlineBase}
        select client_country as country, count(*)::int as sessions,
          (count(*) filter (where offline_ms is not null))::int as offline_sessions
        from per_session group by client_country
        order by count(*) desc
        limit ${COUNTRY_LIMIT}`),
    db.execute<{
      method: string;
      host: string;
      path: string;
      requests: number;
      total_bytes: number;
      avg_bytes: number | null;
      sessions: number;
    }>(sql`
        select r.method, r.host, r.path, count(*)::int as requests,
          sum(${bytes})::float8 as total_bytes,
          avg(r.bytes_received) as avg_bytes,
          count(distinct (r.project_id, r.session_id))::int as sessions
        from requests r
        where ${scopeOf(projectIds, filters, 'r')} and ${requestWindow}
          and r.network_type = 'cellular'
        group by r.method, r.host, r.path
        having sum(${bytes}) > 0
        order by sum(${bytes}) desc
        limit ${ENDPOINT_LIMIT}`),
  ]);

  const offline = offlineResult.rows[0];
  const data = dataResult.rows[0];
  const dataTotal = num(data?.total) ?? 0;
  const requestsByCountry = new Map(countryResult.rows.map((row) => [row.country, row]));

  // Countries come from sessions (offline share) and requests; keep the busiest by sessions.
  const countryKeys = new Set<string | null>(countryOfflineResult.rows.map((row) => row.country));
  for (const row of [...countryResult.rows].sort((a, b) => b.requests - a.requests)) {
    if (countryKeys.size >= COUNTRY_LIMIT) break;
    countryKeys.add(row.country);
  }
  const offlineByCountry = new Map(countryOfflineResult.rows.map((row) => [row.country, row]));
  const countries: CountryRow[] = [...countryKeys]
    .map((country) => {
      const sessions = offlineByCountry.get(country);
      const traffic = requestsByCountry.get(country);
      return {
        country,
        sessions: Number(sessions?.sessions ?? 0),
        offlineSessions: Number(sessions?.offline_sessions ?? 0),
        requests: Number(traffic?.requests ?? 0),
        networkFailures: Number(traffic?.network_failures ?? 0),
        p75Ms: num(traffic?.p75),
        cellularBytesPerSession: num(traffic?.cellular_per_session),
      };
    })
    .sort((a, b) => b.sessions - a.sessions || b.requests - a.requests);

  return {
    offline: {
      sessions: Number(offline?.sessions ?? 0),
      offlineSessions: Number(offline?.offline_sessions ?? 0),
      medianOfflineMs: num(offline?.median_ms),
      p90OfflineMs: num(offline?.p90_ms),
    },
    data: {
      sessions: Number(data?.sessions ?? 0),
      medianBytes: num(data?.median_bytes),
      p95Bytes: num(data?.p95_bytes),
      cellularShare: dataTotal > 0 ? (num(data?.cellular) ?? 0) / dataTotal : null,
      medianCellularBytes: num(data?.median_cellular),
    },
    connectionTypes: typeResult.rows.map((row) => ({
      type: row.type,
      requests: Number(row.requests),
      networkFailures: Number(row.network_failures),
      apiErrors: Number(row.api_errors),
      p50Ms: num(row.p50),
      p95Ms: num(row.p95),
      avgResponseBytes: num(row.avg_bytes),
    })),
    countries,
    heavyEndpoints: endpointResult.rows.map((row) => ({
      method: row.method,
      host: row.host,
      path: row.path,
      requests: Number(row.requests),
      totalBytes: Number(row.total_bytes),
      avgResponseBytes: num(row.avg_bytes),
      sessions: Number(row.sessions),
    })),
    sessionsWithTraffic: Number(data?.sessions ?? 0),
  };
}
