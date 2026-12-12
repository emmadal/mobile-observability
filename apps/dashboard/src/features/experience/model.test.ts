import { describe, expect, it } from 'vitest';
import { experienceScore, frustrationReasons, isFrustrated, scoreBand } from './model';

const calm = { crashed: false, hangs: 0, rageTaps: 0, failedRequests: 0 };

describe('experience model', () => {
  it('flags crashes, freezes, rage taps and repeated failed requests', () => {
    expect(isFrustrated(calm)).toBe(false);
    expect(isFrustrated({ ...calm, crashed: true })).toBe(true);
    expect(isFrustrated({ ...calm, hangs: 1 })).toBe(true);
    expect(isFrustrated({ ...calm, rageTaps: 1 })).toBe(true);
    expect(isFrustrated({ ...calm, failedRequests: 2 })).toBe(false);
    expect(isFrustrated({ ...calm, failedRequests: 3 })).toBe(true);
  });

  it('scores the share of calm sessions and bands it', () => {
    expect(experienceScore(0, 0)).toBeNull();
    expect(experienceScore(200, 9)).toBe(96);
    expect(experienceScore(10, 12)).toBe(0);
    expect(scoreBand(96)).toBe('good');
    expect(scoreBand(90)).toBe('good');
    expect(scoreBand(75)).toBe('fair');
    expect(scoreBand(40)).toBe('poor');
  });

  it('spells the reasons out', () => {
    expect(frustrationReasons({ crashed: true, hangs: 2, rageTaps: 1, failedRequests: 4 })).toEqual(
      ['Crashed', 'Froze 2×', '1 rage tap', '4 failed requests'],
    );
    expect(frustrationReasons(calm)).toEqual([]);
  });
});
