import { and, count, eq, gt, ne, sql } from 'drizzle-orm';
import type { Database } from '@/db/client';
import { alertRules, invitation, member, projects } from '@/db/schema';
import { getEntitlements } from './entitlements';
import { formatLimit } from './plans';

export type LimitedResource = 'projects' | 'members' | 'alertRules';

const NOUNS: Record<LimitedResource, [singular: string, plural: string]> = {
  projects: ['project', 'projects'],
  members: ['member', 'members'],
  alertRules: ['alert rule', 'alert rules'],
};

/** Thrown when an organization is at its plan's limit for a resource. */
export class PlanLimitError extends Error {
  constructor(
    readonly resource: LimitedResource,
    readonly limit: number,
  ) {
    const [singular, plural] = NOUNS[resource];
    super(
      limit === 0
        ? `Your plan does not include ${plural}. Upgrade in Settings → Billing.`
        : `Your plan includes ${formatLimit(limit)} ${limit === 1 ? singular : plural}. Upgrade in Settings → Billing to add more.`,
    );
    this.name = 'PlanLimitError';
  }
}

/** Database or transaction: limit checks run inside the caller's transaction. */
type Executor = Pick<Database, 'select' | 'execute'>;

async function usage(
  db: Executor,
  organizationId: string,
  resource: LimitedResource,
  options: { excludeInviteEmail?: string },
): Promise<number> {
  if (resource === 'projects') {
    const [row] = await db
      .select({ total: count() })
      .from(projects)
      .where(eq(projects.organizationId, organizationId));
    return row?.total ?? 0;
  }
  if (resource === 'alertRules') {
    const [row] = await db
      .select({ total: count() })
      .from(alertRules)
      .innerJoin(projects, eq(projects.id, alertRules.projectId))
      .where(eq(projects.organizationId, organizationId));
    return row?.total ?? 0;
  }
  const [members] = await db
    .select({ total: count() })
    .from(member)
    .where(eq(member.organizationId, organizationId));
  const pendingFilters = [
    eq(invitation.organizationId, organizationId),
    eq(invitation.status, 'pending'),
    gt(invitation.expiresAt, sql`now()`),
  ];
  if (options.excludeInviteEmail) {
    pendingFilters.push(
      ne(sql`lower(${invitation.email})`, options.excludeInviteEmail.toLowerCase()),
    );
  }
  const [pending] = await db
    .select({ total: count() })
    .from(invitation)
    .where(and(...pendingFilters));
  return (members?.total ?? 0) + (pending?.total ?? 0);
}

/**
 * Throws PlanLimitError when adding one more `resource` would exceed the
 * organization's plan. Inside a transaction, a per-organization advisory lock
 * serializes concurrent creations so two requests cannot both take the last
 * slot. `excludeInviteEmail` lets an invitation be renewed without a new seat.
 */
export async function assertCanAdd(
  db: Executor,
  organizationId: string,
  resource: LimitedResource,
  options: { excludeInviteEmail?: string; lock?: boolean } = {},
): Promise<void> {
  const { limits } = await getEntitlements(organizationId, db as Database);
  const limit = limits[resource];
  if (!Number.isFinite(limit)) return;
  if (options.lock) {
    await db.execute(
      sql`select pg_advisory_xact_lock(hashtext(${`plan-limit:${organizationId}:${resource}`}))`,
    );
  }
  if ((await usage(db, organizationId, resource, options)) >= limit) {
    throw new PlanLimitError(resource, limit);
  }
}
