import { formatLimit, PLANS, type Plan, type PlanId } from '@/lib/billing/plans';

export interface PlanCard {
  id: PlanId;
  name: string;
  priceUsd: number;
  tagline: string;
  /** Trial length, shown when the plan has one. */
  trialDays: number;
  /** The lines under the price, ready to render. */
  rows: string[];
  support: string;
}

/**
 * The pricing page's cards, derived line by line from the plan catalog so a
 * config change can never drift from the page (AC-6).
 */
export function planCards(): PlanCard[] {
  return (Object.values(PLANS) as Plan[]).map((plan) => ({
    id: plan.id,
    name: plan.name,
    priceUsd: plan.priceUsd,
    tagline: plan.tagline,
    trialDays: plan.trialDays,
    support: plan.support,
    rows: [
      `${formatLimit(plan.limits.projects)} project${plan.limits.projects === 1 ? '' : 's'}`,
      `${formatLimit(plan.limits.members)} member${plan.limits.members === 1 ? '' : 's'}`,
      `${formatLimit(plan.limits.monthlyItems, { compact: true })} telemetry items / month`,
      `${formatLimit(plan.limits.retentionDays)} days retention`,
      `${formatLimit(plan.limits.alertRules)} alert rule${plan.limits.alertRules === 1 ? '' : 's'}`,
      plan.features.releases ? 'Releases page' : 'Overview, issues, sessions, network and events',
      plan.features.fullRequestDetails
        ? 'Full request URLs and bodies'
        : 'Request status, method and path',
      `${plan.support}`,
    ],
  }));
}
