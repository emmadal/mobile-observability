import { describe, expect, it } from 'vitest';
import {
  formatLimit,
  isUpgrade,
  PLAN_IDS,
  PLANS,
  planForLookupKey,
  upgradePlansFor,
} from './plans';

describe('plans (spec §3, as revised 2026-11-30: Free drops to 5k items and loses the detailed pages)', () => {
  it('matches the agreed prices, trials and limits', () => {
    expect(PLANS.free).toMatchObject({
      priceUsd: 0,
      trialDays: 0,
      lookupKey: null,
      limits: { projects: 1, members: 1, monthlyItems: 5_000, retentionDays: 7, alertRules: 0 },
      features: {
        fullRequestDetails: false,
        releases: false,
        detailedPages: false,
        auditLog: false,
        journeys: false,
      },
    });
    expect(PLANS.starter).toMatchObject({
      priceUsd: 5,
      trialDays: 7,
      lookupKey: 'starter_monthly',
      limits: { projects: 3, members: 5, monthlyItems: 100_000, retentionDays: 30, alertRules: 3 },
      features: {
        fullRequestDetails: false,
        releases: true,
        detailedPages: true,
        auditLog: false,
        journeys: true,
      },
    });
    expect(PLANS.enterprise).toMatchObject({
      priceUsd: 20,
      trialDays: 7,
      lookupKey: 'enterprise_monthly',
      limits: {
        projects: Number.POSITIVE_INFINITY,
        members: Number.POSITIVE_INFINITY,
        monthlyItems: 1_000_000,
        retentionDays: 90,
        alertRules: Number.POSITIVE_INFINITY,
      },
      features: {
        fullRequestDetails: true,
        releases: true,
        detailedPages: true,
        auditLog: true,
        journeys: true,
      },
    });
  });

  it('orders plans from smallest to largest on every limit', () => {
    expect(PLAN_IDS).toEqual(['free', 'starter', 'enterprise']);
    const { free, starter, enterprise } = PLANS;
    for (const key of Object.keys(free.limits) as (keyof typeof free.limits)[]) {
      expect(free.limits[key]).toBeLessThanOrEqual(starter.limits[key]);
      expect(starter.limits[key]).toBeLessThanOrEqual(enterprise.limits[key]);
    }
  });

  it('maps Stripe lookup keys back to plans', () => {
    expect(planForLookupKey('starter_monthly')?.id).toBe('starter');
    expect(planForLookupKey('enterprise_monthly')?.id).toBe('enterprise');
    expect(planForLookupKey('unknown')).toBeNull();
  });

  it('formats limits for display', () => {
    expect(formatLimit(Number.POSITIVE_INFINITY)).toBe('Unlimited');
    expect(formatLimit(100_000)).toBe('100,000');
    expect(formatLimit(1_000_000, { compact: true })).toBe('1M');
  });

  it('offers every plan above the current one, cheapest first', () => {
    expect(upgradePlansFor('free').map((plan) => plan.id)).toEqual(['starter', 'enterprise']);
    expect(upgradePlansFor('starter').map((plan) => plan.id)).toEqual(['enterprise']);
    expect(upgradePlansFor('enterprise')).toEqual([]);
    expect(upgradePlansFor(null)).toEqual([]);
  });

  it('only treats higher tiers as upgrades', () => {
    expect(isUpgrade('free', 'starter')).toBe(true);
    expect(isUpgrade('free', 'enterprise')).toBe(true);
    expect(isUpgrade('starter', 'enterprise')).toBe(true);
    expect(isUpgrade('starter', 'starter')).toBe(false);
    expect(isUpgrade('enterprise', 'starter')).toBe(false);
    expect(isUpgrade(null, 'starter')).toBe(false);
  });
});
