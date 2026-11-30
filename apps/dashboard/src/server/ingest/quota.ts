import { and, eq, sql } from 'drizzle-orm';
import type { Database } from '@/db/client';
import { usageCounters } from '@/db/schema';

/** Response header set when an envelope is dropped for the monthly quota. */
export const QUOTA_HEADER = 'x-mobs-quota';

/** First day of the UTC month containing `now`, as an ISO date. */
export function periodOf(now: number): string {
  const date = new Date(now);
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1))
    .toISOString()
    .slice(0, 10);
}

/**
 * Atomically counts `count` items against the organization's monthly quota.
 * An envelope is admitted while the counter is still under the quota, so the
 * counter overshoots by at most one envelope, whatever the concurrency: the
 * row lock taken by ON CONFLICT DO UPDATE serializes concurrent envelopes.
 */
export async function admitItems(
  db: Database,
  organizationId: string,
  count: number,
  quota: number,
  now: number,
): Promise<boolean> {
  const rows = await db
    .insert(usageCounters)
    .values({ organizationId, period: periodOf(now), items: count })
    .onConflictDoUpdate({
      target: [usageCounters.organizationId, usageCounters.period],
      set: { items: sql`${usageCounters.items} + excluded.items` },
      ...(Number.isFinite(quota) ? { setWhere: sql`${usageCounters.items} < ${quota}` } : {}),
    })
    .returning({ items: usageCounters.items });
  return rows.length > 0;
}

/** Items counted this month. */
export async function usageThisPeriod(
  db: Database,
  organizationId: string,
  now: number,
): Promise<number> {
  const [row] = await db
    .select({ items: usageCounters.items })
    .from(usageCounters)
    .where(
      and(
        eq(usageCounters.organizationId, organizationId),
        eq(usageCounters.period, periodOf(now)),
      ),
    )
    .limit(1);
  return row?.items ?? 0;
}

export async function isOverQuota(
  db: Database,
  organizationId: string,
  quota: number,
  now: number,
): Promise<boolean> {
  if (!Number.isFinite(quota)) return false;
  return (await usageThisPeriod(db, organizationId, now)) >= quota;
}
