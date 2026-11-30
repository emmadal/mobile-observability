import { describe, expect, it } from 'vitest';
import { formatLimit, PLANS } from '@/lib/billing/plans';
import { planCards } from './pricing-data';

/** AC-6: the pricing page renders exactly what the plan catalog says. */
describe('planCards', () => {
  it('has one card per plan, in catalog order, with matching identity', () => {
    const cards = planCards();
    expect(cards.map((card) => card.id)).toEqual(['free', 'starter', 'enterprise']);
    for (const card of cards) {
      const plan = PLANS[card.id];
      expect(card.name).toBe(plan.name);
      expect(card.priceUsd).toBe(plan.priceUsd);
      expect(card.tagline).toBe(plan.tagline);
      expect(card.trialDays).toBe(plan.trialDays);
      expect(card.support).toBe(plan.support);
    }
  });

  it('spells the limits out the way the catalog states them', () => {
    const [free] = planCards();
    expect(free?.rows).toEqual([
      '1 project',
      '1 member',
      '10K telemetry items / month',
      '7 days retention',
      '0 alert rules',
      'Overview, issues, sessions, network and events',
      'Request status, method and path',
      'Documentation',
    ]);
  });

  it('shows unlimited as a word, never as a number', () => {
    const [, , enterprise] = planCards();
    expect(enterprise?.rows[0]).toBe(`${formatLimit(Number.POSITIVE_INFINITY)} projects`);
    expect(enterprise?.rows).toContain('Unlimited alert rules');
  });
});
