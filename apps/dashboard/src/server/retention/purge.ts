import { eq, type SQL, sql } from 'drizzle-orm';
import type { Database } from '@/db/client';
import { organization, projects } from '@/db/schema';
import { getEntitlements } from '@/lib/billing/entitlements';
import { isPublicSignupEnabled } from '@/lib/flags';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Unverified sign-ups are removed after a week (they squat an address). */
const UNVERIFIED_USER_TTL_DAYS = 7;
/** Usage counters back the billing page; keep a year of history. */
const USAGE_HISTORY_MONTHS = 13;
/** Applied Stripe webhook ids; Stripe retries for days, 90 is generous. */
const STRIPE_EVENT_TTL_DAYS = 90;
/** Audit entries are kept for one year (spec 1.3). */
const AUDIT_TTL_DAYS = 365;

/**
 * Telemetry tables and the predicate that makes a row expired. Table names are
 * constants (never user input), so sql.raw is safe here.
 */
const TABLES: { name: string; expired: (cutoff: Date) => SQL }[] = [
  { name: 'error_events', expired: (cutoff) => sql`timestamp < ${cutoff}` },
  { name: 'requests', expired: (cutoff) => sql`timestamp < ${cutoff}` },
  { name: 'metrics', expired: (cutoff) => sql`timestamp < ${cutoff}` },
  { name: 'log_events', expired: (cutoff) => sql`timestamp < ${cutoff}` },
  {
    name: 'sessions',
    expired: (cutoff) => sql`started_at < ${cutoff} and last_seen_at < ${cutoff}`,
  },
  // Issues whose last event is past retention have no events left to show.
  { name: 'issues', expired: (cutoff) => sql`last_seen < ${cutoff}` },
  {
    name: 'endpoint_templates',
    expired: (cutoff) => sql`day < ${cutoff.toISOString().slice(0, 10)}`,
  },
];

export interface PurgeOptions {
  now?: number;
  /** Count only; nothing is deleted. */
  dryRun?: boolean;
  batchSize?: number;
  /** Stop starting new batches after this many ms (function time limit). */
  budgetMs?: number;
}

export interface ProjectPurge {
  projectId: string;
  retentionDays: number;
  cutoff: string;
  rows: Record<string, number>;
}

export interface PurgeReport {
  dryRun: boolean;
  /** True when the time budget ran out; the next run continues. */
  incomplete: boolean;
  projects: ProjectPurge[];
  unverifiedUsers: number;
  usageCounters: number;
  stripeEvents: number;
  notificationDeliveries: number;
  auditEntries: number;
}

/**
 * Days of telemetry a project keeps: its own setting, capped by the plan, but
 * never below the grace retention while a downgrade grace period runs.
 */
function effectiveRetention(
  projectDays: number,
  planDays: number,
  grace: { days: number | null; until: Date | null },
  now: number,
): number {
  const retention = Math.min(projectDays, planDays);
  if (grace.days !== null && grace.until !== null && grace.until.getTime() > now) {
    return Math.max(retention, Math.min(projectDays, grace.days));
  }
  return retention;
}

/**
 * Daily retention job: deletes telemetry past each project's effective
 * retention, unverified sign-ups older than a week (public sign-up only) and
 * old usage counters. Deletes run in small batches to keep locks short.
 */
/** Days the alert notification delivery log is kept. */
export const NOTIFICATION_DELIVERY_TTL_DAYS = 30;

export async function purgeExpired(db: Database, options: PurgeOptions = {}): Promise<PurgeReport> {
  const now = options.now ?? Date.now();
  const dryRun = options.dryRun ?? true;
  const batchSize = options.batchSize ?? 5_000;
  const deadline = Date.now() + (options.budgetMs ?? 240_000);
  const report: PurgeReport = {
    dryRun,
    incomplete: false,
    projects: [],
    unverifiedUsers: 0,
    usageCounters: 0,
    stripeEvents: 0,
    notificationDeliveries: 0,
    auditEntries: 0,
  };

  const rows = await db
    .select({
      projectId: projects.id,
      projectDays: projects.retentionDays,
      organizationId: projects.organizationId,
      graceDays: organization.retentionGraceDays,
      graceUntil: organization.retentionGraceUntil,
    })
    .from(projects)
    .innerJoin(organization, eq(organization.id, projects.organizationId));

  const planDays = new Map<string, number>();
  for (const row of rows) {
    let days = planDays.get(row.organizationId);
    if (days === undefined) {
      days = (await getEntitlements(row.organizationId, db)).limits.retentionDays;
      planDays.set(row.organizationId, days);
    }
    const retentionDays = effectiveRetention(
      row.projectDays,
      days,
      { days: row.graceDays, until: row.graceUntil },
      now,
    );
    const cutoff = new Date(now - retentionDays * DAY_MS);
    const project: ProjectPurge = {
      projectId: row.projectId,
      retentionDays,
      cutoff: cutoff.toISOString(),
      rows: {},
    };
    for (const table of TABLES) {
      const where = sql`project_id = ${row.projectId} and ${table.expired(cutoff)}`;
      if (dryRun) {
        project.rows[table.name] = await countWhere(db, table.name, where);
        continue;
      }
      let deleted = 0;
      for (;;) {
        if (Date.now() > deadline) {
          report.incomplete = true;
          break;
        }
        const count = await deleteBatch(db, table.name, where, batchSize);
        deleted += count;
        if (count < batchSize) break;
      }
      project.rows[table.name] = deleted;
    }
    report.projects.push(project);
  }

  if (isPublicSignupEnabled()) {
    const stale = sql`email_verified = false
      and created_at < ${new Date(now - UNVERIFIED_USER_TTL_DAYS * DAY_MS)}
      and not exists (select 1 from member where member.user_id = "user".id)`;
    report.unverifiedUsers = dryRun
      ? await countWhere(db, '"user"', stale)
      : await deleteWhere(db, '"user"', stale);
  }

  const start = new Date(now);
  const oldestPeriod = new Date(
    Date.UTC(start.getUTCFullYear(), start.getUTCMonth() - USAGE_HISTORY_MONTHS, 1),
  )
    .toISOString()
    .slice(0, 10);
  const oldUsage = sql`period < ${oldestPeriod}`;
  report.usageCounters = dryRun
    ? await countWhere(db, 'usage_counters', oldUsage)
    : await deleteWhere(db, 'usage_counters', oldUsage);

  const oldStripeEvents = sql`processed_at < ${new Date(now - STRIPE_EVENT_TTL_DAYS * DAY_MS)}`;
  report.stripeEvents = dryRun
    ? await countWhere(db, 'stripe_events', oldStripeEvents)
    : await deleteWhere(db, 'stripe_events', oldStripeEvents);

  // The alert delivery log only explains recent results; 30 days is plenty.
  const oldDeliveries = sql`created_at < ${new Date(now - NOTIFICATION_DELIVERY_TTL_DAYS * DAY_MS)}`;
  report.notificationDeliveries = dryRun
    ? await countWhere(db, 'notification_deliveries', oldDeliveries)
    : await deleteWhere(db, 'notification_deliveries', oldDeliveries);

  // Audit entries are kept for one year (spec 1.3).
  const oldAudit = sql`created_at < ${new Date(now - AUDIT_TTL_DAYS * DAY_MS)}`;
  report.auditEntries = dryRun
    ? await countWhere(db, 'audit_log', oldAudit)
    : await deleteWhere(db, 'audit_log', oldAudit);

  return report;
}

async function countWhere(db: Database, table: string, where: SQL): Promise<number> {
  const result = await db.execute<{ count: string }>(
    sql`select count(*)::text as count from ${sql.raw(table)} where ${where}`,
  );
  return Number(result.rows[0]?.count ?? 0);
}

async function deleteWhere(db: Database, table: string, where: SQL): Promise<number> {
  const result = await db.execute(sql`delete from ${sql.raw(table)} where ${where}`);
  return result.rowCount ?? 0;
}

async function deleteBatch(
  db: Database,
  table: string,
  where: SQL,
  batchSize: number,
): Promise<number> {
  const name = sql.raw(table);
  const result = await db.execute(
    sql`delete from ${name} where ctid in (
      select ctid from ${name} where ${where} limit ${batchSize}
    )`,
  );
  return result.rowCount ?? 0;
}
