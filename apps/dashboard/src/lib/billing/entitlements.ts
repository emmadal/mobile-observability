import { and, eq, exists, inArray, sql } from 'drizzle-orm';
import { type Database, getDb } from '@/db/client';
import { member, organization, user } from '@/db/schema';
import { isBillingEnabled } from '@/lib/flags';
import {
  isPlanId,
  PLANS,
  type PlanFeatures,
  type PlanId,
  type PlanLimits,
  SELF_HOSTED_FEATURES,
  SELF_HOSTED_LIMITS,
} from './plans';

/** Where the organization's plan comes from, strongest first. */
export type PlanSource = 'self-hosted' | 'full-access' | 'override' | 'subscription' | 'default';

export interface Entitlements {
  /** null on a self-hosted instance (billing off). */
  planId: PlanId | null;
  source: PlanSource;
  limits: PlanLimits;
  features: PlanFeatures;
}

export function entitlementsForPlan(planId: PlanId, source: PlanSource): Entitlements {
  const plan = PLANS[planId];
  return { planId, source, limits: plan.limits, features: plan.features };
}

export const SELF_HOSTED_ENTITLEMENTS: Entitlements = {
  planId: null,
  source: 'self-hosted',
  limits: SELF_HOSTED_LIMITS,
  features: SELF_HOSTED_FEATURES,
};

/**
 * Accounts whose workspaces get every feature with no limit, whatever their
 * subscription (the product owner's account): FULL_ACCESS_EMAILS, a
 * comma-separated list read from the environment (.env locally, the
 * deployment's settings in production). Unset or empty grants nobody. Only
 * workspaces the account created count — being invited as owner into someone
 * else's workspace grants nothing there. The accounts' passwords never live
 * in the code: scripts/full-access-account.ts sets one from the environment.
 */
export function fullAccessEmails(): string[] {
  return (process.env.FULL_ACCESS_EMAILS ?? '')
    .split(',')
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

/** The Enterprise plan with nothing limited (as on a self-hosted instance). */
export const FULL_ACCESS_ENTITLEMENTS: Entitlements = {
  planId: 'enterprise',
  source: 'full-access',
  limits: SELF_HOSTED_LIMITS,
  features: SELF_HOSTED_FEATURES,
};

/**
 * Subscription states that keep the paid plan. `past_due` stays paid while
 * Stripe retries the card, but only for a workspace that has paid before:
 * a trial ending on a card that declines would otherwise keep the plan for
 * the whole retry window without a single payment. `canceled` keeps the plan
 * until the period ends because Stripe sends that status only when the
 * subscription really ends.
 */
const PAID_SUBSCRIPTION_STATUSES = new Set(['active', 'trialing', 'past_due']);

export function subscriptionKeepsPlan(status: string | null, hasPaid = true): boolean {
  if (status === null || !PAID_SUBSCRIPTION_STATUSES.has(status)) return false;
  return status !== 'past_due' || hasPaid;
}

/**
 * What an organization may use right now. Billing off: everything. Otherwise
 * a workspace created by a full-access account (verified address, so nobody
 * can claim it by registering that address) gets everything, then a plan
 * override wins, then an active Stripe subscription, then Free. Creation, not
 * ownership: an account invited as owner into someone else's workspace — even
 * by mistake — must not unlock that workspace.
 */
export async function getEntitlements(
  organizationId: string,
  db: Database = getDb(),
): Promise<Entitlements> {
  if (!isBillingEnabled()) return SELF_HOSTED_ENTITLEMENTS;

  const emails = fullAccessEmails();
  const createdByFullAccessAccount = db
    .select({ one: sql`1` })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .where(
      and(
        eq(member.organizationId, organization.id),
        eq(organization.createdBy, user.id),
        eq(member.role, 'owner'),
        eq(user.emailVerified, true),
        inArray(sql`lower(${user.email})`, emails),
      ),
    );
  const [row] = await db
    .select({
      fullAccess: (emails.length > 0 ? exists(createdByFullAccessAccount) : sql`false`).mapWith(
        Boolean,
      ),
      planOverride: organization.planOverride,
      subscriptionPlan: organization.subscriptionPlan,
      subscriptionStatus: organization.subscriptionStatus,
      firstPaidAt: organization.firstPaidAt,
    })
    .from(organization)
    .where(eq(organization.id, organizationId))
    .limit(1);
  if (row?.fullAccess) return FULL_ACCESS_ENTITLEMENTS;
  if (isPlanId(row?.planOverride)) return entitlementsForPlan(row.planOverride, 'override');
  if (
    isPlanId(row?.subscriptionPlan) &&
    subscriptionKeepsPlan(row?.subscriptionStatus ?? null, row?.firstPaidAt != null)
  ) {
    return entitlementsForPlan(row.subscriptionPlan, 'subscription');
  }

  return entitlementsForPlan('free', 'default');
}

const CACHE_TTL_MS = 60_000;
const cache = new Map<string, { value: Entitlements; expiresAt: number }>();

/**
 * getEntitlements behind a 60 s per-instance cache, for the ingest hot path.
 * A plan change reaches ingest within a minute; pages read uncached.
 */
export async function getCachedEntitlements(
  organizationId: string,
  db: Database = getDb(),
  now: number = Date.now(),
): Promise<Entitlements> {
  if (!isBillingEnabled()) return SELF_HOSTED_ENTITLEMENTS;
  const hit = cache.get(organizationId);
  if (hit && hit.expiresAt > now) return hit.value;
  const value = await getEntitlements(organizationId, db);
  cache.set(organizationId, { value, expiresAt: now + CACHE_TTL_MS });
  return value;
}

export function clearEntitlementsCache(): void {
  cache.clear();
}
