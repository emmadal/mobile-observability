import 'server-only';

import { INTERNAL_EVENTS } from '@mobile-observability/protocol';
import { type SQL, sql } from 'drizzle-orm';
import { getDb } from '@/db/client';
import type { OverviewFilters, ResolvedWindow } from '@/features/overview/filters';
import type { FilterOptions } from '@/features/overview/service';
import { selectedProjectIds } from '@/features/performance/service';
import { NO_SEGMENT } from '@/features/users/service';
import { experienceScore, FAILED_REQUESTS_THRESHOLD, type SessionSignals } from './model';

export interface SegmentExperience {
  segment: string | null;
  sessions: number;
  frustrated: number;
  score: number | null;
}

export interface UserToCallBack {
  userId: string;
  phone: string | null;
  segment: string | null;
  sessions: number;
  frustrated: number;
  crashed: number;
  hangs: number;
  rageTaps: number;
  failedRequests: number;
  lastSeen: Date;
}

export interface Experience {
  sessions: number;
  frustrated: number;
  score: number | null;
  /** Sessions per reason; a session can count under several. */
  reasons: { crashed: number; froze: number; rageTap: number; failingNetwork: number };
  segments: SegmentExperience[];
  callBack: UserToCallBack[];
}

const EMPTY: Experience = {
  sessions: 0,
  frustrated: 0,
  score: null,
  reasons: { crashed: 0, froze: 0, rageTap: 0, failingNetwork: 0 },
  segments: [],
  callBack: [],
};

/** Later signals of sessions that started in the window are still read for this long. */
const SIGNAL_TAIL = sql`interval '6 hours'`;
const CALL_BACK_LIMIT = 10;
const SEGMENT_LIMIT = 12;

function idList(ids: string[]): SQL {
  return sql.join(
    ids.map((id) => sql`${id}::uuid`),
    sql`, `,
  );
}

/**
 * Sessions that started in the window, each with its frustration signals:
 * crashed, hangs/ANRs, rage taps and failed requests (no response or 5xx).
 */
function flaggedSessions(
  projectIds: string[],
  filters: OverviewFilters,
  window: ResolvedWindow,
  segment: string | null,
): SQL {
  const ids = idList(projectIds);
  const from = window.from.toISOString();
  const to = window.to.toISOString();
  const dims: SQL[] = [];
  if (filters.platform) dims.push(sql`and s.platform = ${filters.platform}`);
  if (filters.environment) dims.push(sql`and s.environment = ${filters.environment}`);
  if (filters.version) dims.push(sql`and s.app_version = ${filters.version}`);
  if (segment) {
    dims.push(
      segment === NO_SEGMENT
        ? sql`and s.user_segment is null`
        : sql`and s.user_segment = ${segment}`,
    );
  }
  return sql`
    with scoped as (
      select s.project_id, s.session_id, s.user_id, s.user_phone, s.user_segment,
        s.status, s.last_seen_at
      from sessions s
      where s.project_id in (${ids})
        and s.started_at >= ${from}::timestamptz and s.started_at < ${to}::timestamptz
        ${sql.join(dims, sql` `)}
    ),
    hangs as (
      select project_id, session_id, count(*)::int as n from error_events
      where project_id in (${ids}) and kind in ('hang', 'anr') and session_id is not null
        and timestamp >= ${from}::timestamptz and timestamp < ${to}::timestamptz + ${SIGNAL_TAIL}
      group by project_id, session_id
    ),
    rage as (
      select project_id, session_id, count(*)::int as n from log_events
      where project_id in (${ids}) and name = ${INTERNAL_EVENTS.rageTap} and session_id is not null
        and timestamp >= ${from}::timestamptz and timestamp < ${to}::timestamptz + ${SIGNAL_TAIL}
      group by project_id, session_id
    ),
    failed as (
      select project_id, session_id, count(*)::int as n from requests
      where project_id in (${ids}) and session_id is not null
        and (status_code = 0 or status_code >= 500 or error is not null)
        and timestamp >= ${from}::timestamptz and timestamp < ${to}::timestamptz + ${SIGNAL_TAIL}
      group by project_id, session_id
    ),
    flagged as (
      select sc.*,
        (sc.status = 'crashed') as crashed,
        coalesce(h.n, 0) as hangs,
        coalesce(r.n, 0) as rage_taps,
        coalesce(f.n, 0) as failed_requests,
        (sc.status = 'crashed' or coalesce(h.n, 0) > 0 or coalesce(r.n, 0) > 0
          or coalesce(f.n, 0) >= ${FAILED_REQUESTS_THRESHOLD}) as frustrated
      from scoped sc
      left join hangs h on h.project_id = sc.project_id and h.session_id = sc.session_id
      left join rage r on r.project_id = sc.project_id and r.session_id = sc.session_id
      left join failed f on f.project_id = sc.project_id and f.session_id = sc.session_id
    )
  `;
}

interface TotalsRow extends Record<string, unknown> {
  sessions: number;
  frustrated: number;
  crashed: number;
  froze: number;
  rage: number;
  failing: number;
}

interface SegmentRow extends Record<string, unknown> {
  segment: string | null;
  sessions: number;
  frustrated: number;
}

interface CallBackRow extends Record<string, unknown> {
  user_id: string;
  phone: string | null;
  segment: string | null;
  sessions: number;
  frustrated: number;
  crashed: number;
  hangs: number;
  rage_taps: number;
  failed_requests: number;
  last_seen: string | Date;
}

/**
 * The experience score of the selection, per segment, and the users with the
 * most frustrated sessions (the people support should call back).
 */
export async function getExperience(
  options: FilterOptions,
  filters: OverviewFilters,
  window: ResolvedWindow,
  params: { segment?: string | null } = {},
): Promise<Experience> {
  const projectIds = selectedProjectIds(options, filters);
  if (projectIds.length === 0) return EMPTY;
  const db = getDb();
  const segment = params.segment ?? null;
  const base = flaggedSessions(projectIds, filters, window, segment);
  const allSegments = flaggedSessions(projectIds, filters, window, null);

  const [totalsResult, segmentResult, callBackResult] = await Promise.all([
    db.execute<TotalsRow>(sql`${base}
      select count(*)::int as sessions,
        (count(*) filter (where frustrated))::int as frustrated,
        (count(*) filter (where crashed))::int as crashed,
        (count(*) filter (where hangs > 0))::int as froze,
        (count(*) filter (where rage_taps > 0))::int as rage,
        (count(*) filter (where failed_requests >= ${FAILED_REQUESTS_THRESHOLD}))::int as failing
      from flagged`),
    db.execute<SegmentRow>(sql`${allSegments}
      select user_segment as segment, count(*)::int as sessions,
        (count(*) filter (where frustrated))::int as frustrated
      from flagged where user_id is not null
      group by user_segment
      order by count(*) desc, count(*) filter (where frustrated) desc, user_segment nulls last
      limit ${SEGMENT_LIMIT}`),
    db.execute<CallBackRow>(sql`${base}
      select user_id,
        (array_agg(user_phone order by last_seen_at desc) filter (where user_phone is not null))[1] as phone,
        (array_agg(user_segment order by last_seen_at desc) filter (where user_segment is not null))[1] as segment,
        count(*)::int as sessions,
        (count(*) filter (where frustrated))::int as frustrated,
        (count(*) filter (where crashed))::int as crashed,
        sum(hangs)::int as hangs,
        sum(rage_taps)::int as rage_taps,
        sum(failed_requests)::int as failed_requests,
        max(last_seen_at) as last_seen
      from flagged
      where user_id is not null
      group by user_id
      having count(*) filter (where frustrated) > 0
      order by count(*) filter (where frustrated) desc, max(last_seen_at) desc
      limit ${CALL_BACK_LIMIT}`),
  ]);

  const totals = totalsResult.rows[0];
  const sessions = Number(totals?.sessions ?? 0);
  const frustrated = Number(totals?.frustrated ?? 0);
  return {
    sessions,
    frustrated,
    score: experienceScore(sessions, frustrated),
    reasons: {
      crashed: Number(totals?.crashed ?? 0),
      froze: Number(totals?.froze ?? 0),
      rageTap: Number(totals?.rage ?? 0),
      failingNetwork: Number(totals?.failing ?? 0),
    },
    segments: segmentResult.rows.map((row) => ({
      segment: row.segment,
      sessions: Number(row.sessions),
      frustrated: Number(row.frustrated),
      score: experienceScore(Number(row.sessions), Number(row.frustrated)),
    })),
    callBack: callBackResult.rows.map((row) => ({
      userId: row.user_id,
      phone: row.phone,
      segment: row.segment,
      sessions: Number(row.sessions),
      frustrated: Number(row.frustrated),
      crashed: Number(row.crashed),
      hangs: Number(row.hangs),
      rageTaps: Number(row.rage_taps),
      failedRequests: Number(row.failed_requests),
      lastSeen: new Date(row.last_seen),
    })),
  };
}

export interface SessionFrustration extends SessionSignals {
  /** Time spent offline during the session, from $net.offline / $net.online. */
  offlineMs: number;
  offlinePeriods: number;
}

interface SessionRow extends Record<string, unknown> {
  hangs: number;
  rage_taps: number;
  failed_requests: number;
  offline_ms: number | null;
  offline_periods: number;
}

/** Frustration signals and offline time of one session, for its page. */
export async function getSessionFrustration(
  projectId: string,
  sessionId: string,
  session: { crashed: boolean; startedAt: Date; endedAt: Date | null; lastSeenAt: Date },
): Promise<SessionFrustration> {
  const end = (session.endedAt ?? session.lastSeenAt).toISOString();
  // Requests have no session index: bound the scan by the session's lifetime.
  const from = new Date(session.startedAt.getTime() - 60_000).toISOString();
  const result = await getDb().execute<SessionRow>(sql`
    with transitions as (
      select name, timestamp as ts, lead(timestamp) over (order by timestamp, id) as next_ts
      from log_events
      where project_id = ${projectId} and session_id = ${sessionId}
        and name in (${INTERNAL_EVENTS.offline}, ${INTERNAL_EVENTS.online})
    )
    select
      (select count(*) from error_events
        where project_id = ${projectId} and session_id = ${sessionId}
          and kind in ('hang', 'anr'))::int as hangs,
      (select count(*) from log_events
        where project_id = ${projectId} and session_id = ${sessionId}
          and name = ${INTERNAL_EVENTS.rageTap})::int as rage_taps,
      (select count(*) from requests
        where project_id = ${projectId} and session_id = ${sessionId}
          and timestamp >= ${from}::timestamptz and timestamp < ${end}::timestamptz + ${SIGNAL_TAIL}
          and (status_code = 0 or status_code >= 500 or error is not null))::int as failed_requests,
      (select sum(greatest(0, extract(epoch from (
          least(coalesce(next_ts, greatest(${end}::timestamptz, ts)), ts + interval '1 day') - ts
        )) * 1000))
        from transitions where name = ${INTERNAL_EVENTS.offline}) as offline_ms,
      (select count(*) from transitions where name = ${INTERNAL_EVENTS.offline})::int as offline_periods
  `);
  const row = result.rows[0];
  return {
    crashed: session.crashed,
    hangs: Number(row?.hangs ?? 0),
    rageTaps: Number(row?.rage_taps ?? 0),
    failedRequests: Number(row?.failed_requests ?? 0),
    offlineMs: Math.round(Number(row?.offline_ms ?? 0)),
    offlinePeriods: Number(row?.offline_periods ?? 0),
  };
}
