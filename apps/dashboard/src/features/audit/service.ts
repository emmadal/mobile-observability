import 'server-only';

import { and, desc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import { member } from '@/db/auth-schema';
import type { Database, Executor } from '@/db/client';
import { getDb } from '@/db/client';
import { auditLog } from '@/db/schema';
import { decodeCursor, encodeCursor, keysetCondition, nextCursor } from '@/server/db/keyset';
import { type AuditActionId, isAuditAction } from './audit-actions';

export { type AuditActionId, auditActionLabel, isAuditAction } from './audit-actions';

export interface AuditEntry {
  organizationId: string;
  /** Actor user id at the time; null for unknown addresses. */
  actorId: string | null;
  /** The actor's email at the time, denormalized so it survives account deletion. */
  actorEmail: string;
  action: AuditActionId;
  /** Free-form, secret-free description: a member email, project name, channel name. */
  target?: string | null;
  ip?: string | null;
}

/**
 * Appends one audit entry. Best-effort: a failed write is logged and never
 * fails the action it describes.
 */
export async function recordAudit(db: Executor, entry: AuditEntry): Promise<void> {
  try {
    await db.insert(auditLog).values({
      organizationId: entry.organizationId,
      actorId: entry.actorId,
      actorEmail: entry.actorEmail,
      action: entry.action,
      target: entry.target ?? null,
      ip: entry.ip ?? null,
    });
  } catch (error) {
    console.error('[audit] could not record', entry.action, error);
  }
}

/**
 * Account-level events (sign-in, 2FA, passkeys) are recorded into every
 * workspace the account belongs to, so each workspace's log shows the security
 * history of its members. Unknown addresses (failed sign-ins of accounts that
 * do not exist) are recorded nowhere: there is no workspace to attach them to.
 */
export async function recordAuditForUser(
  db: Executor,
  entry: Omit<AuditEntry, 'organizationId'>,
): Promise<void> {
  if (!entry.actorId) return;
  try {
    const orgs = await db
      .select({ organizationId: member.organizationId })
      .from(member)
      .where(eq(member.userId, entry.actorId));
    if (orgs.length === 0) return;
    await db.insert(auditLog).values(
      orgs.map((org) => ({
        organizationId: org.organizationId,
        actorId: entry.actorId,
        actorEmail: entry.actorEmail,
        action: entry.action,
        target: entry.target ?? null,
        ip: entry.ip ?? null,
      })),
    );
  } catch (error) {
    console.error('[audit] could not record', entry.action, error);
  }
}

export interface AuditRow {
  id: number;
  createdAt: Date;
  actorId: string | null;
  actorEmail: string;
  action: string;
  target: string | null;
  ip: string | null;
}

export interface AuditPage {
  entries: AuditRow[];
  cursor: string | null;
  hasMore: boolean;
}

export interface AuditFilter {
  /** Keyset cursor from the previous page. */
  cursor?: string | null;
  action?: string | null;
  actorId?: string | null;
}

const PAGE_SIZE = 50;

/** Newest first, filterable by action and by person, keyset paginated. */
export async function listAuditEvents(
  organizationId: string,
  filter: AuditFilter = {},
  db: Database = getDb(),
): Promise<AuditPage> {
  const cursor = decodeCursor(filter.cursor);
  const conditions = [eq(auditLog.organizationId, organizationId)];
  if (cursor) {
    conditions.push(keysetCondition(auditLog.createdAt, auditLog.id, cursor, 'timestamptz'));
  }
  if (filter.action && isAuditAction(filter.action)) {
    conditions.push(eq(auditLog.action, filter.action));
  }
  if (filter.actorId) {
    conditions.push(eq(auditLog.actorId, filter.actorId));
  }
  const rows = await db
    .select({
      id: auditLog.id,
      createdAt: auditLog.createdAt,
      actorId: auditLog.actorId,
      actorEmail: auditLog.actorEmail,
      action: auditLog.action,
      target: auditLog.target,
      ip: auditLog.ip,
      cursorSort: auditLog.createdAt,
      cursorId: auditLog.id,
    })
    .from(auditLog)
    .where(and(...conditions))
    .orderBy(desc(auditLog.createdAt), desc(auditLog.id))
    .limit(PAGE_SIZE + 1);
  const hasMore = rows.length > PAGE_SIZE;
  const page = hasMore ? rows.slice(0, PAGE_SIZE) : rows;
  const next = nextCursor(page, PAGE_SIZE);
  return {
    entries: page,
    cursor: next.cursor ? encodeCursor(next.cursor) : null,
    hasMore: next.hasMore,
  };
}

/** The people that appear in a workspace's log, for the person filter. */
export async function listAuditActors(
  organizationId: string,
  db: Database = getDb(),
): Promise<{ actorId: string | null; actorEmail: string }[]> {
  return db
    .selectDistinct({ actorId: auditLog.actorId, actorEmail: auditLog.actorEmail })
    .from(auditLog)
    .where(eq(auditLog.organizationId, organizationId))
    .orderBy(auditLog.actorEmail);
}

/** Settings filter params: `?logAction=…&logActor=…` (validated before use). */
export const auditFilterSchema = z.object({
  logAction: z.string().optional(),
  logActor: z.string().optional(),
});

/** How long audit entries are kept (spec 1.3): purged daily after one year. */
export const AUDIT_TTL_DAYS = 365;

/** Part of the daily retention purge; returns the number of rows deleted. */
export async function purgeAuditEntries(db: Database, cutoff: Date): Promise<number> {
  const result = await db.execute(
    sql`delete from audit_log where created_at < ${cutoff.toISOString()}`,
  );
  return result.rowCount ?? 0;
}
