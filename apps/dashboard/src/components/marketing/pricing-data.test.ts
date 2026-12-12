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
      { text: '1 project', included: true },
      { text: '1 member', included: true },
      { text: '5K telemetry items / month', included: true },
      { text: '7 days retention', included: true },
      { text: '0 alert rules', included: true },
      { text: 'Releases page', included: false },
      { text: 'Sessions, network, connectivity and events pages', included: false },
      { text: 'Journeys with drop-off causes', included: false },
      { text: 'Full request URLs and bodies', included: false },
      { text: 'Audit log', included: false },
      { text: 'Documentation', included: true },
    ]);
  });

  it('shows unlimited as a word, never as a number', () => {
    const [, , enterprise] = planCards();
    expect(enterprise?.rows[0]?.text).toBe(`${formatLimit(Number.POSITIVE_INFINITY)} projects`);
    expect(enterprise?.rows.find((row) => row.text === 'Unlimited alert rules')?.included).toBe(
      true,
    );
  });
});
