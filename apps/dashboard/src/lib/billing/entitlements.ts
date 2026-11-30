import { eq } from 'drizzle-orm';
import { type Database, getDb } from '@/db/client';
import { organization } from '@/db/schema';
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
export type PlanSource = 'self-hosted' | 'override' | 'subscription' | 'default';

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
 * Subscription states that keep the paid plan. `past_due` stays paid while
 * Stripe retries the card; `canceled` keeps the plan until the period ends
 * because Stripe sends that status only when the subscription really ends.
 */
const PAID_SUBSCRIPTION_STATUSES = new Set(['active', 'trialing', 'past_due']);

export function subscriptionKeepsPlan(status: string | null): boolean {
  return status !== null && PAID_SUBSCRIPTION_STATUSES.has(status);
}

/**
 * What an organization may use right now. Billing off: everything. Otherwise
 * a plan override wins, then an active Stripe subscription, then Free.
 */
export async function getEntitlements(
  organizationId: string,
  db: Database = getDb(),
): Promise<Entitlements> {
  if (!isBillingEnabled()) return SELF_HOSTED_ENTITLEMENTS;

  const [row] = await db
    .select({
      planOverride: organization.planOverride,
      subscriptionPlan: organization.subscriptionPlan,
      subscriptionStatus: organization.subscriptionStatus,
    })
    .from(organization)
    .where(eq(organization.id, organizationId))
    .limit(1);
  if (isPlanId(row?.planOverride)) return entitlementsForPlan(row.planOverride, 'override');
  if (isPlanId(row?.subscriptionPlan) && subscriptionKeepsPlan(row?.subscriptionStatus ?? null)) {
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
