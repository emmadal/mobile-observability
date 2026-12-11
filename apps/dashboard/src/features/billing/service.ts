import 'server-only';

import { and, count, eq, gt, sql } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { alertRules, invitation, member, organization, projects } from '@/db/schema';
import { type Entitlements, getEntitlements } from '@/lib/billing/entitlements';
import { isPlanId, PLANS, type Plan, type PlanId } from '@/lib/billing/plans';
import { periodOf, usageThisPeriod } from '@/server/ingest/quota';

export interface BillingUsage {
  /** Telemetry items counted against the monthly quota. */
  items: number;
  projects: number;
  members: number;
  alertRules: number;
}

export interface BillingSubscription {
  status: string | null;
  planId: PlanId | null;
  trialEndsAt: Date | null;
  currentPeriodEnd: Date | null;
  cancelAtPeriodEnd: boolean;
  /** Stripe customer id; null until the first Checkout creates one. */
  customerId: string | null;
  /** A new subscription still gets the free trial (none was ever started). */
  trialAvailable: boolean;
}

export interface BillingOverview {
  entitlements: Entitlements;
  plan: Plan | null;
  usage: BillingUsage;
  subscription: BillingSubscription;
  /** First day of the current UTC month, as an ISO date. */
  period: string;
}

/**
 * Everything the billing page shows: the resolved plan and the counters that
 * the plan limits apply to. Reads are request-time and scoped to one
 * organization; the plan resolver is the same one ingest and actions use.
 */
export async function getBillingOverview(
  organizationId: string,
  now: Date = new Date(),
): Promise<BillingOverview> {
  const db = getDb();
  const [entitlements, subscriptionRows, items, projectRows, memberRows, pendingRows, alertRows] =
    await Promise.all([
      getEntitlements(organizationId),
      db
        .select({
          status: organization.subscriptionStatus,
          planId: organization.subscriptionPlan,
          trialEndsAt: organization.trialEndsAt,
          currentPeriodEnd: organization.currentPeriodEnd,
          cancelAtPeriodEnd: organization.cancelAtPeriodEnd,
          customerId: organization.stripeCustomerId,
          trialUsedAt: organization.trialUsedAt,
        })
        .from(organization)
        .where(eq(organization.id, organizationId))
        .limit(1),
      usageThisPeriod(db, organizationId, now.getTime()),
      db
        .select({ total: count() })
        .from(projects)
        .where(eq(projects.organizationId, organizationId)),
      db.select({ total: count() }).from(member).where(eq(member.organizationId, organizationId)),
      db
        .select({ total: count() })
        .from(invitation)
        .where(
          and(
            eq(invitation.organizationId, organizationId),
            eq(invitation.status, 'pending'),
            gt(invitation.expiresAt, sql`now()`),
          ),
        ),
      db
        .select({ total: count() })
        .from(alertRules)
        .innerJoin(projects, eq(projects.id, alertRules.projectId))
        .where(eq(projects.organizationId, organizationId)),
    ]);

  const planId: PlanId | null = entitlements.planId;
  const subscription = subscriptionRows[0];
  return {
    entitlements,
    plan: planId ? PLANS[planId] : null,
    usage: {
      items,
      projects: projectRows[0]?.total ?? 0,
      // Pending invitations reserve a seat, exactly like the limit check.
      members: (memberRows[0]?.total ?? 0) + (pendingRows[0]?.total ?? 0),
      alertRules: alertRows[0]?.total ?? 0,
    },
    subscription: {
      status: subscription?.status ?? null,
      planId: isPlanId(subscription?.planId) ? subscription.planId : null,
      trialEndsAt: subscription?.trialEndsAt ?? null,
      currentPeriodEnd: subscription?.currentPeriodEnd ?? null,
      cancelAtPeriodEnd: subscription?.cancelAtPeriodEnd ?? false,
      customerId: subscription?.customerId ?? null,
      trialAvailable: !subscription?.trialUsedAt,
    },
    period: periodOf(now.getTime()),
  };
}
