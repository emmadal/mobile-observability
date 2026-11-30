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
 * What an organization may use right now. Billing off: everything. Otherwise
 * a plan override wins, then an active Stripe subscription, then Free.
 */
export async function getEntitlements(
  organizationId: string,
  db: Database = getDb(),
): Promise<Entitlements> {
  if (!isBillingEnabled()) return SELF_HOSTED_ENTITLEMENTS;

  const [row] = await db
    .select({ planOverride: organization.planOverride })
    .from(organization)
    .where(eq(organization.id, organizationId))
    .limit(1);
  if (isPlanId(row?.planOverride)) return entitlementsForPlan(row.planOverride, 'override');

  return entitlementsForPlan('free', 'default');
}
