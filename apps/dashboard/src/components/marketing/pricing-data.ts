import { formatLimit, PLANS, type Plan, type PlanId } from '@/lib/billing/plans';

export interface PlanCardRow {
  text: string;
  included: boolean;
}

export interface PlanCard {
  id: PlanId;
  name: string;
  priceUsd: number;
  tagline: string;
  /** Trial length, shown when the plan has one. */
  trialDays: number;
  /** The lines under the CTA, ready to render. */
  rows: PlanCardRow[];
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
      {
        text: `${formatLimit(plan.limits.projects)} project${plan.limits.projects === 1 ? '' : 's'}`,
        included: true,
      },
      {
        text: `${formatLimit(plan.limits.members)} member${plan.limits.members === 1 ? '' : 's'}`,
        included: true,
      },
      {
        text: `${formatLimit(plan.limits.monthlyItems, { compact: true })} telemetry items / month`,
        included: true,
      },
      { text: `${formatLimit(plan.limits.retentionDays)} days retention`, included: true },
      {
        text: `${formatLimit(plan.limits.alertRules)} alert rule${plan.limits.alertRules === 1 ? '' : 's'}`,
        included: true,
      },
      { text: 'Releases page', included: plan.features.releases },
      {
        text: 'Sessions, network, connectivity and events pages',
        included: plan.features.detailedPages,
      },
      { text: 'Journeys with drop-off causes', included: plan.features.journeys },
      {
        text: 'Full request URLs and bodies',
        included: plan.features.fullRequestDetails,
      },
      { text: 'Audit log', included: plan.features.auditLog },
      { text: plan.support, included: true },
    ],
  }));
}
