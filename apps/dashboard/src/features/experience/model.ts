/**
 * Experience score: pure rules, shared by the service and the pages.
 *
 * A session is frustrated when it crashed, froze (hang or ANR), had a rage
 * tap, or had at least `FAILED_REQUESTS_THRESHOLD` failed requests (no
 * response, or HTTP >= 500). The score is the share of sessions that were
 * not frustrated, 0 to 100.
 */

export const FAILED_REQUESTS_THRESHOLD = 3;

export type ScoreBand = 'good' | 'fair' | 'poor';

export const SCORE_BANDS: Record<ScoreBand, { min: number; label: string }> = {
  good: { min: 90, label: 'Good' },
  fair: { min: 70, label: 'Fair' },
  poor: { min: 0, label: 'Poor' },
};

export interface SessionSignals {
  crashed: boolean;
  hangs: number;
  rageTaps: number;
  failedRequests: number;
}

export function isFrustrated(signals: SessionSignals): boolean {
  return (
    signals.crashed ||
    signals.hangs > 0 ||
    signals.rageTaps > 0 ||
    signals.failedRequests >= FAILED_REQUESTS_THRESHOLD
  );
}

/** 0..100, rounded; null without sessions. */
export function experienceScore(sessions: number, frustrated: number): number | null {
  if (sessions <= 0) return null;
  const clamped = Math.min(Math.max(frustrated, 0), sessions);
  return Math.round(((sessions - clamped) / sessions) * 100);
}

export function scoreBand(score: number): ScoreBand {
  if (score >= SCORE_BANDS.good.min) return 'good';
  if (score >= SCORE_BANDS.fair.min) return 'fair';
  return 'poor';
}

/** Reasons a session was frustrated, in the order the UI lists them. */
export function frustrationReasons(signals: SessionSignals): string[] {
  const reasons: string[] = [];
  if (signals.crashed) reasons.push('Crashed');
  if (signals.hangs > 0)
    reasons.push(signals.hangs === 1 ? 'Froze once' : `Froze ${signals.hangs}×`);
  if (signals.rageTaps > 0) {
    reasons.push(signals.rageTaps === 1 ? '1 rage tap' : `${signals.rageTaps} rage taps`);
  }
  if (signals.failedRequests >= FAILED_REQUESTS_THRESHOLD) {
    reasons.push(`${signals.failedRequests} failed requests`);
  }
  return reasons;
}
