import { describe, expect, it } from 'vitest';
import { type RageTap, RageTapDetector } from './rage-tap';

function detector(options: { minTaps?: number; windowMs?: number; radius?: number } = {}) {
  const reports: RageTap[] = [];
  const instance = new RageTapDetector({ ...options, onRageTap: (tap) => reports.push(tap) });
  return { instance, reports };
}

describe('RageTapDetector', () => {
  it('reports three quick taps on one spot once', () => {
    const { instance, reports } = detector();
    instance.tap(100, 200, 0);
    instance.tap(104, 198, 150);
    expect(reports).toEqual([]);
    instance.tap(101, 203, 300);
    expect(reports).toEqual([{ taps: 3, x: 100, y: 200, durationMs: 300 }]);
    // More taps of the same burst are absorbed.
    instance.tap(102, 201, 450);
    instance.tap(99, 199, 600);
    expect(reports).toHaveLength(1);
  });

  it('ignores ordinary double taps and slow taps', () => {
    const { instance, reports } = detector();
    instance.tap(10, 10, 0);
    instance.tap(10, 10, 120);
    instance.tap(10, 10, 2_000);
    instance.tap(10, 10, 3_500);
    expect(reports).toEqual([]);
  });

  it('does not count taps spread across the screen', () => {
    const { instance, reports } = detector();
    instance.tap(10, 10, 0);
    instance.tap(200, 10, 100);
    instance.tap(10, 400, 200);
    expect(reports).toEqual([]);
  });

  it('starts a new burst after a pause and reports it again', () => {
    const { instance, reports } = detector();
    for (const at of [0, 100, 200]) instance.tap(50, 50, at);
    for (const at of [2_000, 2_100, 2_200]) instance.tap(50, 50, at);
    expect(reports).toHaveLength(2);
  });

  it('uses a sliding window so a steady tapper triggers when taps bunch up', () => {
    const { instance, reports } = detector({ windowMs: 1_000 });
    instance.tap(0, 0, 0);
    instance.tap(0, 0, 900);
    // The first tap leaves the window; only two remain.
    instance.tap(0, 0, 1_500);
    expect(reports).toEqual([]);
    instance.tap(0, 0, 1_700);
    expect(reports).toEqual([{ taps: 3, x: 0, y: 0, durationMs: 800 }]);
  });

  it('honours a custom threshold and ignores invalid coordinates', () => {
    const { instance, reports } = detector({ minTaps: 5 });
    instance.tap(Number.NaN, 0, 0);
    for (const at of [0, 100, 200, 300]) instance.tap(5, 5, at);
    expect(reports).toEqual([]);
    instance.tap(5, 5, 400);
    expect(reports[0]?.taps).toBe(5);
  });
});
