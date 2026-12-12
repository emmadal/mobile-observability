/**
 * The plan catalog: the single place to change what each plan includes.
 *
 * Limits and features here are enforced server-side (actions, ingest,
 * retention) and rendered on /pricing and /billing. Prices are
 * charged by Stripe: `lookupKey` names the Stripe Price, so a price change is
 * made in Stripe (new Price, same lookup key) without a deploy. Keep
 * `priceUsd` in sync for display.
 */

export const PLAN_IDS = ['free', 'starter', 'enterprise'] as const;
export type PlanId = (typeof PLAN_IDS)[number];

const UNLIMITED = Number.POSITIVE_INFINITY;

export interface PlanLimits {
  /** Projects per organization. */
  projects: number;
  /** Members per organization, pending invitations included. */
  members: number;
  /** Telemetry items (errors, sessions, metrics, requests) per UTC month. */
  monthlyItems: number;
  /** Days of telemetry kept; caps each project's own retention. */
  retentionDays: number;
  /** Alert rules per organization. */
  alertRules: number;
}

export interface PlanFeatures {
  /** Full request URLs (query strings) and response bodies on the Network page. */
  fullRequestDetails: boolean;
  /** Releases page (crash-free rate and adoption per version). */
  releases: boolean;
  /** The detailed views: Sessions, Network, Connectivity and Events. */
  detailedPages: boolean;
  /** The Settings audit log (who did what and when). */
  auditLog: boolean;
  /** Journeys: critical flows with the technical cause of every drop-off. */
  journeys: boolean;
}

export interface Plan {
  id: PlanId;
  name: string;
  tagline: string;
  priceUsd: number;
  /** Stripe Price lookup key; null for the free plan. */
  lookupKey: string | null;
  /** Free trial when subscribing (Checkout collects the card up front). */
  trialDays: number;
  limits: PlanLimits;
  features: PlanFeatures;
  support: string;
}

export const PLANS: Record<PlanId, Plan> = {
  free: {
    id: 'free',
    name: 'Free',
    tagline: 'For side projects and trying things out.',
    priceUsd: 0,
    lookupKey: null,
    trialDays: 0,
    limits: { projects: 1, members: 1, monthlyItems: 5_000, retentionDays: 7, alertRules: 0 },
    features: {
      fullRequestDetails: false,
      releases: false,
      detailedPages: false,
      auditLog: false,
      journeys: false,
    },
    support: 'Documentation',
  },
  starter: {
    id: 'starter',
    name: 'Starter',
    tagline: 'For small teams shipping one or two apps.',
    priceUsd: 5,
    lookupKey: 'starter_monthly',
    trialDays: 7,
    limits: { projects: 3, members: 5, monthlyItems: 100_000, retentionDays: 30, alertRules: 3 },
    features: {
      fullRequestDetails: false,
      releases: true,
      detailedPages: true,
      auditLog: false,
      journeys: true,
    },
    support: 'Email support',
  },
  enterprise: {
    id: 'enterprise',
    name: 'Enterprise',
    tagline: 'For teams that run their business on mobile.',
    priceUsd: 20,
    lookupKey: 'enterprise_monthly',
    trialDays: 7,
    limits: {
      projects: UNLIMITED,
      members: UNLIMITED,
      monthlyItems: 1_000_000,
      retentionDays: 90,
      alertRules: UNLIMITED,
    },
    features: {
      fullRequestDetails: true,
      releases: true,
      detailedPages: true,
      auditLog: true,
      journeys: true,
    },
    support: 'Priority email support',
  },
};

/**
 * Self-hosted instances (billing off): nothing is limited and each project's
 * own retention setting applies.
 */
export const SELF_HOSTED_LIMITS: PlanLimits = {
  projects: UNLIMITED,
  members: UNLIMITED,
  monthlyItems: UNLIMITED,
  retentionDays: UNLIMITED,
  alertRules: UNLIMITED,
};

export const SELF_HOSTED_FEATURES: PlanFeatures = {
  fullRequestDetails: true,
  releases: true,
  detailedPages: true,
  auditLog: true,
  journeys: true,
};

export function isPlanId(value: unknown): value is PlanId {
  return typeof value === 'string' && (PLAN_IDS as readonly string[]).includes(value);
}

/** Cheapest first. Used to order plans and to find what is above a plan. */
const PLAN_RANK: Record<PlanId, number> = { free: 0, starter: 1, enterprise: 2 };

/**
 * The plans a workspace on `current` can move up to, cheapest first. Free
 * sees both paid plans; Starter sees Enterprise; Enterprise sees none.
 * `null` means billing is off (self-hosted), so there is nothing to sell.
 */
export function upgradePlansFor(current: PlanId | null): Plan[] {
  if (current === null) return [];
  const rank = PLAN_RANK[current];
  return PLAN_IDS.filter((id) => PLAN_RANK[id] > rank).map((id) => PLANS[id]);
}

/** True when `candidate` is a higher tier than `current`. */
export function isUpgrade(current: PlanId | null, candidate: PlanId): boolean {
  return current !== null && PLAN_RANK[candidate] > PLAN_RANK[current];
}

export function planForLookupKey(lookupKey: string): Plan | null {
  return PLAN_IDS.map((id) => PLANS[id]).find((plan) => plan.lookupKey === lookupKey) ?? null;
}

export function formatLimit(value: number, options: { compact?: boolean } = {}): string {
  if (!Number.isFinite(value)) return 'Unlimited';
  return new Intl.NumberFormat('en-US', options.compact ? { notation: 'compact' } : {}).format(
    value,
  );
}
