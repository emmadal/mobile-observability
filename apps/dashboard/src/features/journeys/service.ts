import 'server-only';

import { INTERNAL_EVENTS } from '@mobile-observability/protocol';
import { and, desc, eq, gte, inArray, type SQL, sql } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { issues, journeys, logEvents, metrics, projects } from '@/db/schema';
import type { OverviewFilters, ResolvedWindow } from '@/features/overview/filters';
import {
  DROP_OFF_CAUSES,
  type DropOffCause,
  IN_PROGRESS_MS,
  isDropOffCause,
  type JourneyStep,
  SLOW_SCREEN_MS,
} from './model';

export interface Journey {
  id: string;
  projectId: string;
  projectName: string;
  name: string;
  steps: JourneyStep[];
  createdAt: Date;
}

export class JourneyProjectError extends Error {
  constructor() {
    super('Project not found in this workspace');
  }
}

const journeyColumns = {
  id: journeys.id,
  projectId: journeys.projectId,
  projectName: projects.name,
  name: journeys.name,
  steps: journeys.steps,
  createdAt: journeys.createdAt,
};

/** The workspace's journeys, newest first, optionally for one project. */
export async function listJourneys(
  organizationId: string,
  projectId: string | null = null,
): Promise<Journey[]> {
  return getDb()
    .select(journeyColumns)
    .from(journeys)
    .innerJoin(projects, eq(projects.id, journeys.projectId))
    .where(
      and(
        eq(projects.organizationId, organizationId),
        projectId ? eq(journeys.projectId, projectId) : undefined,
      ),
    )
    .orderBy(desc(journeys.createdAt), desc(journeys.id));
}

/** One journey, only when it belongs to the workspace. */
export async function getJourney(organizationId: string, id: string): Promise<Journey | null> {
  const [row] = await getDb()
    .select(journeyColumns)
    .from(journeys)
    .innerJoin(projects, eq(projects.id, journeys.projectId))
    .where(and(eq(journeys.id, id), eq(projects.organizationId, organizationId)))
    .limit(1);
  return row ?? null;
}

export async function createJourney(input: {
  organizationId: string;
  projectId: string;
  name: string;
  steps: JourneyStep[];
  createdBy: string | null;
}): Promise<string> {
  const db = getDb();
  const [project] = await db
    .select({ id: projects.id })
    .from(projects)
    .where(and(eq(projects.id, input.projectId), eq(projects.organizationId, input.organizationId)))
    .limit(1);
  if (!project) throw new JourneyProjectError();
  const [row] = await db
    .insert(journeys)
    .values({
      projectId: project.id,
      name: input.name,
      steps: input.steps,
      createdBy: input.createdBy,
    })
    .returning({ id: journeys.id });
  if (!row) throw new Error('Journey not created');
  return row.id;
}

/** Deletes a journey of the workspace; false when there was none. */
export async function deleteJourney(organizationId: string, id: string): Promise<boolean> {
  const deleted = await getDb()
    .delete(journeys)
    .where(
      and(
        eq(journeys.id, id),
        inArray(
          journeys.projectId,
          getDb()
            .select({ id: projects.id })
            .from(projects)
            .where(eq(projects.organizationId, organizationId)),
        ),
      ),
    )
    .returning({ id: journeys.id });
  return deleted.length > 0;
}

export interface JourneySuggestions {
  screens: string[];
  events: string[];
}

const SUGGESTION_LIMIT = 60;

/** Screens and events seen in the project over the last 7 days, busiest first. */
export async function journeySuggestions(projectIds: string[]): Promise<JourneySuggestions> {
  if (projectIds.length === 0) return { screens: [], events: [] };
  const db = getDb();
  const since = sql`now() - interval '7 days'`;
  const [screens, events] = await Promise.all([
    db
      .select({ name: sql<string>`${metrics.routeName}` })
      .from(metrics)
      .where(
        and(
          inArray(metrics.projectId, projectIds),
          inArray(metrics.name, ['navigation.cold_ttr', 'navigation.warm_ttr']),
          gte(metrics.timestamp, since),
          sql`${metrics.routeName} is not null`,
        ),
      )
      .groupBy(metrics.routeName)
      .orderBy(desc(sql`count(*)`))
      .limit(SUGGESTION_LIMIT),
    db
      .select({ name: logEvents.name })
      .from(logEvents)
      .where(
        and(
          inArray(logEvents.projectId, projectIds),
          gte(logEvents.timestamp, since),
          sql`left(${logEvents.name}, 1) <> '$'`,
        ),
      )
      .groupBy(logEvents.name)
      .orderBy(desc(sql`count(*)`))
      .limit(SUGGESTION_LIMIT),
  ]);
  return { screens: screens.map((row) => row.name), events: events.map((row) => row.name) };
}

/* -------------------------------- analysis -------------------------------- */

export type Culprit =
  | { kind: 'issue'; issueId: string; label: string }
  | { kind: 'endpoint'; label: string }
  | { kind: 'screen'; label: string };

export interface CauseShare {
  cause: DropOffCause;
  /** Dropped sessions at this step that showed the signal after reaching it. */
  sessions: number;
  /** The most frequent issue, endpoint or screen behind the signal. */
  culprit: Culprit | null;
}

export interface StepDropOff {
  /** 1-based index of the last step the sessions reached. */
  step: number;
  /** Sessions that reached this step, never the next one, and are over. */
  sessions: number;
  causes: CauseShare[];
  /** Dropped sessions with no technical signal: product or UX, not a bug. */
  noSignal: number;
}

export interface AbandonedSession {
  sessionId: string;
  /** Row id of the session page, when the session row exists. */
  sessionRowId: number | null;
  step: number;
  causes: DropOffCause[];
  at: Date;
  userId: string | null;
  phone: string | null;
  segment: string | null;
  platform: string | null;
  appVersion: string | null;
}

export interface JourneyAnalysis {
  /** Sessions that reached each step (index 0 is step 1). */
  reached: number[];
  started: number;
  completed: number;
  /** Started, not completed and possibly still going. */
  inProgress: number;
  medianCompletionMs: number | null;
  dropOffs: StepDropOff[];
  /** Conversion with and without a technical problem after the journey started. */
  impact: {
    withProblem: { sessions: number; completed: number };
    withoutProblem: { sessions: number; completed: number };
  };
  recent: AbandonedSession[];
}

const SCREEN_METRICS = sql`('navigation.cold_ttr', 'navigation.warm_ttr')`;
/** How long after the window a started session's later steps and signals are still read. */
const SIGNAL_TAIL = sql`interval '6 hours'`;

function dimensionFilter(alias: string, filters: OverviewFilters): SQL {
  const parts: SQL[] = [];
  const column = (name: string) => sql.raw(`${alias}.${name}`);
  if (filters.platform) parts.push(sql`and ${column('platform')} = ${filters.platform}`);
  if (filters.environment) parts.push(sql`and ${column('environment')} = ${filters.environment}`);
  if (filters.version) parts.push(sql`and ${column('app_version')} = ${filters.version}`);
  return sql.join(parts, sql` `);
}

/**
 * The shared CTEs of every analysis query: ordered step matching per session
 * (`progress`), session state (`enriched`), technical signals after the
 * journey started (`signals`) and the sessions that dropped (`dropped`).
 */
function analysisBase(
  journey: Pick<Journey, 'projectId' | 'steps'>,
  filters: OverviewFilters,
  window: ResolvedWindow,
): SQL {
  const projectId = journey.projectId;
  const from = window.from.toISOString();
  const to = window.to.toISOString();
  const total = journey.steps.length;
  const definitions = sql.join(
    journey.steps.map(
      (step, index) => sql`(${index + 1}::int, ${step.kind}::text, ${step.name}::text)`,
    ),
    sql`, `,
  );
  const stepCtes = journey.steps.map((_, index) => {
    const name = sql.raw(`s${index + 1}`);
    if (index === 0) {
      return sql`${name} as (
        select session_id, min(ts) as t from touches
        where idx = 1 and ts < ${window.to.toISOString()}::timestamptz
        group by session_id
      )`;
    }
    const previous = sql.raw(`s${index}`);
    return sql`${name} as (
      select x.session_id, min(x.ts) as t
      from touches x join ${previous} p on p.session_id = x.session_id
      where x.idx = ${index + 1} and x.ts >= p.t
      group by x.session_id
    )`;
  });
  const stepColumns = sql.join(
    journey.steps.map((_, index) => sql.raw(`s${index + 1}.t as t${index + 1}`)),
    sql`, `,
  );
  const stepJoins = sql.join(
    journey.steps
      .slice(1)
      .map((_, index) =>
        sql.raw(`left join s${index + 2} on s${index + 2}.session_id = s1.session_id`),
      ),
    sql` `,
  );
  const reachedCase = sql.raw(
    `case ${journey.steps
      .map((_, index) => total - index)
      .map((step) => `when s${step}.t is not null then ${step}`)
      .join(' ')} else 1 end`,
  );
  const reachedAt = sql.raw(
    `coalesce(${journey.steps.map((_, index) => `s${total - index}.t`).join(', ')})`,
  );
  const lastStep = sql.raw(`t${total}`);
  const inProgressCutoff = new Date(window.to.getTime() - IN_PROGRESS_MS).toISOString();

  return sql`
    with step_defs(idx, kind, name) as (values ${definitions}),
    touches as (
      select m.session_id, m.timestamp as ts, d.idx
      from metrics m
      join step_defs d on d.kind = 'screen' and d.name = m.route_name
      where m.project_id = ${projectId}
        and m.name in ${SCREEN_METRICS}
        and m.timestamp >= ${from}::timestamptz and m.timestamp < ${to}::timestamptz + ${SIGNAL_TAIL}
        and m.session_id is not null
        ${dimensionFilter('m', filters)}
      union all
      select e.session_id, e.timestamp as ts, d.idx
      from log_events e
      join step_defs d on d.kind = 'event' and d.name = e.name
      where e.project_id = ${projectId}
        and e.timestamp >= ${from}::timestamptz and e.timestamp < ${to}::timestamptz + ${SIGNAL_TAIL}
        and e.session_id is not null
        ${dimensionFilter('e', filters)}
    ),
    ${sql.join(stepCtes, sql`, `)},
    progress as (
      select s1.session_id, ${stepColumns}, ${reachedCase} as reached, ${reachedAt} as t_reached
      from s1 ${stepJoins}
    ),
    enriched as (
      select p.*, s.id as row_id, s.user_id, s.user_phone, s.user_segment, s.platform::text as platform,
        s.app_version,
        (p.reached < ${total} and s.id is not null and s.ended_at is null
          and s.last_seen_at > ${inProgressCutoff}::timestamptz) as in_progress
      from progress p
      left join sessions s on s.project_id = ${projectId} and s.session_id = p.session_id
    ),
    signals as (
      select e.session_id, e.timestamp as ts,
        case when e.fatal then 'crash' when e.kind in ('hang', 'anr') then 'freeze' else 'error' end as cause,
        e.issue_id::text as detail
      from error_events e join progress p on p.session_id = e.session_id
      where e.project_id = ${projectId} and e.timestamp >= p.t1
        and e.timestamp < ${to}::timestamptz + ${SIGNAL_TAIL}
      union all
      select r.session_id, r.timestamp,
        case when r.status_code = 0 or r.error is not null then 'network_failure' else 'api_error' end,
        r.method || ' ' || r.host || r.path
      from requests r join progress p on p.session_id = r.session_id
      where r.project_id = ${projectId}
        and r.timestamp >= ${from}::timestamptz and r.timestamp < ${to}::timestamptz + ${SIGNAL_TAIL}
        and r.timestamp >= p.t1
        and (r.status_code >= 400 or r.status_code = 0 or r.error is not null)
      union all
      select l.session_id, l.timestamp,
        case when l.name = ${INTERNAL_EVENTS.rageTap} then 'rage_tap' else 'offline' end,
        case when l.name = ${INTERNAL_EVENTS.rageTap} then l.attributes ->> 'routeName' end
      from log_events l join progress p on p.session_id = l.session_id
      where l.project_id = ${projectId}
        and l.name in (${INTERNAL_EVENTS.rageTap}, ${INTERNAL_EVENTS.offline})
        and l.timestamp >= ${from}::timestamptz and l.timestamp < ${to}::timestamptz + ${SIGNAL_TAIL}
        and l.timestamp >= p.t1
      union all
      select m.session_id, m.timestamp, 'slow_screen', m.route_name
      from metrics m join progress p on p.session_id = m.session_id
      where m.project_id = ${projectId} and m.name = 'navigation.cold_ttr'
        and m.value_ms > ${SLOW_SCREEN_MS}
        and m.timestamp >= ${from}::timestamptz and m.timestamp < ${to}::timestamptz + ${SIGNAL_TAIL}
        and m.timestamp >= p.t1
    ),
    dropped as (
      select * from enriched where reached < ${total} and not in_progress
    ),
    finished as (
      select e.*, ${lastStep} is not null as done,
        exists (select 1 from signals g where g.session_id = e.session_id) as had_problem
      from enriched e
      where not (e.in_progress)
    )
  `;
}

interface TotalsRow extends Record<string, unknown> {
  started: number;
  completed: number;
  in_progress: number;
  median_ms: number | null;
  reached: number[];
}

interface CauseRow extends Record<string, unknown> {
  reached: number;
  cause: string;
  sessions: number;
  culprit: string | null;
}

interface DropRow extends Record<string, unknown> {
  reached: number;
  sessions: number;
  no_signal: number;
}

interface ImpactRow extends Record<string, unknown> {
  had_problem: boolean;
  sessions: number;
  completed: number;
}

interface RecentRow extends Record<string, unknown> {
  session_id: string;
  row_id: string | number | null;
  reached: number;
  causes: string[] | null;
  t_reached: string | Date;
  user_id: string | null;
  user_phone: string | null;
  user_segment: string | null;
  platform: string | null;
  app_version: string | null;
}

const RECENT_LIMIT = 12;

/**
 * Funnel of one journey in the window: sessions per step, drop-offs per step
 * with their technical causes and culprits, conversion with and without a
 * technical problem, and the latest abandoned sessions.
 */
export async function analyzeJourney(
  journey: Pick<Journey, 'projectId' | 'steps'>,
  filters: OverviewFilters,
  window: ResolvedWindow,
): Promise<JourneyAnalysis> {
  const db = getDb();
  const total = journey.steps.length;
  const base = analysisBase(journey, filters, window);
  const reachedCounts = sql.join(
    journey.steps.map((_, index) =>
      sql.raw(`(count(*) filter (where reached >= ${index + 1}))::int`),
    ),
    sql`, `,
  );
  const lastStep = sql.raw(`t${total}`);

  const [totalsResult, causeResult, dropResult, impactResult, recentResult] = await Promise.all([
    db.execute<TotalsRow>(sql`${base}
      select count(*)::int as started,
        (count(*) filter (where reached = ${total}))::int as completed,
        (count(*) filter (where in_progress))::int as in_progress,
        percentile_cont(0.5) within group (
          order by extract(epoch from (${lastStep} - t1)) * 1000
        ) filter (where reached = ${total}) as median_ms,
        array[${reachedCounts}] as reached
      from enriched`),
    db.execute<CauseRow>(sql`${base}
      select d.reached, g.cause, count(distinct d.session_id)::int as sessions,
        mode() within group (order by g.detail) as culprit
      from dropped d join signals g on g.session_id = d.session_id and g.ts >= d.t_reached
      group by d.reached, g.cause`),
    db.execute<DropRow>(sql`${base}
      select d.reached, count(*)::int as sessions,
        (count(*) filter (where not exists (
          select 1 from signals g where g.session_id = d.session_id and g.ts >= d.t_reached
        )))::int as no_signal
      from dropped d group by d.reached`),
    db.execute<ImpactRow>(sql`${base}
      select had_problem, count(*)::int as sessions, (count(*) filter (where done))::int as completed
      from finished group by had_problem`),
    db.execute<RecentRow>(sql`${base}
      select d.session_id, d.row_id, d.reached, d.t_reached, d.user_id, d.user_phone,
        d.user_segment, d.platform, d.app_version,
        array_remove(array_agg(distinct g.cause), null) as causes
      from dropped d
      left join signals g on g.session_id = d.session_id and g.ts >= d.t_reached
      group by d.session_id, d.row_id, d.reached, d.t_reached, d.user_id, d.user_phone,
        d.user_segment, d.platform, d.app_version
      order by d.t_reached desc
      limit ${RECENT_LIMIT}`),
  ]);

  const totals = totalsResult.rows[0];
  const causeRows = causeResult.rows.filter((row) => isDropOffCause(row.cause));
  const issueIds = [
    ...new Set(
      causeRows
        .filter((row) => ['crash', 'freeze', 'error'].includes(row.cause) && row.culprit)
        .map((row) => row.culprit as string),
    ),
  ];
  const issueLabels = await issueTitles(issueIds);

  const dropOffs: StepDropOff[] = dropResult.rows
    .map((row) => {
      const step = Number(row.reached);
      const causes = causeRows
        .filter((cause) => Number(cause.reached) === step)
        .map((cause) => ({
          cause: cause.cause as DropOffCause,
          sessions: Number(cause.sessions),
          culprit: toCulprit(cause.cause as DropOffCause, cause.culprit, issueLabels),
        }))
        .sort(
          (a, b) =>
            b.sessions - a.sessions ||
            DROP_OFF_CAUSES.indexOf(a.cause) - DROP_OFF_CAUSES.indexOf(b.cause),
        );
      return { step, sessions: Number(row.sessions), causes, noSignal: Number(row.no_signal) };
    })
    .sort((a, b) => a.step - b.step);

  const impact = {
    withProblem: { sessions: 0, completed: 0 },
    withoutProblem: { sessions: 0, completed: 0 },
  };
  for (const row of impactResult.rows) {
    const bucket = row.had_problem ? impact.withProblem : impact.withoutProblem;
    bucket.sessions = Number(row.sessions);
    bucket.completed = Number(row.completed);
  }

  return {
    reached: (totals?.reached ?? journey.steps.map(() => 0)).map(Number),
    started: Number(totals?.started ?? 0),
    completed: Number(totals?.completed ?? 0),
    inProgress: Number(totals?.in_progress ?? 0),
    medianCompletionMs:
      totals?.median_ms === null || totals?.median_ms === undefined
        ? null
        : Number(totals.median_ms),
    dropOffs,
    impact,
    recent: recentResult.rows.map((row) => ({
      sessionId: row.session_id,
      sessionRowId: row.row_id === null ? null : Number(row.row_id),
      step: Number(row.reached),
      causes: (row.causes ?? [])
        .filter(isDropOffCause)
        .sort((a, b) => DROP_OFF_CAUSES.indexOf(a) - DROP_OFF_CAUSES.indexOf(b)),
      at: new Date(row.t_reached),
      userId: row.user_id,
      phone: row.user_phone,
      segment: row.user_segment,
      platform: row.platform,
      appVersion: row.app_version,
    })),
  };
}

export interface JourneySummary {
  started: number;
  completed: number;
  inProgress: number;
  reached: number[];
}

/** Totals only (one query), for the journey list. */
export async function summarizeJourney(
  journey: Pick<Journey, 'projectId' | 'steps'>,
  filters: OverviewFilters,
  window: ResolvedWindow,
): Promise<JourneySummary> {
  const total = journey.steps.length;
  const reachedCounts = sql.join(
    journey.steps.map((_, index) =>
      sql.raw(`(count(*) filter (where reached >= ${index + 1}))::int`),
    ),
    sql`, `,
  );
  const result = await getDb().execute<TotalsRow>(sql`${analysisBase(journey, filters, window)}
    select count(*)::int as started,
      (count(*) filter (where reached = ${total}))::int as completed,
      (count(*) filter (where in_progress))::int as in_progress,
      null as median_ms,
      array[${reachedCounts}] as reached
    from enriched`);
  const row = result.rows[0];
  return {
    started: Number(row?.started ?? 0),
    completed: Number(row?.completed ?? 0),
    inProgress: Number(row?.in_progress ?? 0),
    reached: (row?.reached ?? journey.steps.map(() => 0)).map(Number),
  };
}

async function issueTitles(ids: string[]): Promise<Map<string, string>> {
  if (ids.length === 0) return new Map();
  const rows = await getDb()
    .select({ id: issues.id, type: issues.type, message: issues.message })
    .from(issues)
    .where(inArray(issues.id, ids));
  return new Map(rows.map((row) => [row.id, `${row.type}: ${row.message}`]));
}

function toCulprit(
  cause: DropOffCause,
  detail: string | null,
  issueLabels: Map<string, string>,
): Culprit | null {
  if (!detail) return null;
  switch (cause) {
    case 'crash':
    case 'freeze':
    case 'error': {
      const label = issueLabels.get(detail);
      return label ? { kind: 'issue', issueId: detail, label } : null;
    }
    case 'api_error':
    case 'network_failure':
      return { kind: 'endpoint', label: detail };
    case 'rage_tap':
    case 'slow_screen':
      return { kind: 'screen', label: detail };
    default:
      return null;
  }
}
