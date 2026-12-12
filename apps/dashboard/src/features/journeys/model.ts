/**
 * Journeys: pure definitions shared by the service, the actions and the
 * pages (no database access here, so it is unit-testable and client-safe).
 */
import type { JourneyStep } from '@/db/schema';

export type { JourneyStep };

export const MIN_JOURNEY_STEPS = 2;
export const MAX_JOURNEY_STEPS = 8;
export const MAX_JOURNEY_NAME_LENGTH = 80;
export const MAX_STEP_NAME_LENGTH = 256;

/** A session with no end, seen this recently, may still finish: never a drop-off. */
export const IN_PROGRESS_MS = 30 * 60_000;
/** A screen whose first render took longer than this counts as slow. */
export const SLOW_SCREEN_MS = 2_000;

/**
 * The technical signals that can explain a drop-off, most severe first. A
 * session can show several; each is counted once per session.
 */
export const DROP_OFF_CAUSES = [
  'crash',
  'freeze',
  'network_failure',
  'api_error',
  'rage_tap',
  'offline',
  'slow_screen',
  'error',
] as const;
export type DropOffCause = (typeof DROP_OFF_CAUSES)[number];

export const CAUSE_LABELS: Record<DropOffCause, string> = {
  crash: 'Crash',
  freeze: 'App froze',
  network_failure: 'Network failure',
  api_error: 'API error',
  rage_tap: 'Rage tap',
  offline: 'Went offline',
  slow_screen: 'Slow screen',
  error: 'Handled error',
};

export const CAUSE_HINTS: Record<DropOffCause, string> = {
  crash: 'The app crashed after this step.',
  freeze: 'The UI thread was blocked (hang or ANR).',
  network_failure: 'A request got no answer: offline, DNS, TLS or timeout.',
  api_error: 'The API answered with an HTTP error (4xx or 5xx).',
  rage_tap: 'The user tapped the same spot three or more times in a second.',
  offline: 'The device lost its connection.',
  slow_screen: `A screen took more than ${SLOW_SCREEN_MS / 1000} s to render.`,
  error: 'An error was caught and reported by the app.',
};

export function isDropOffCause(value: unknown): value is DropOffCause {
  return typeof value === 'string' && (DROP_OFF_CAUSES as readonly string[]).includes(value);
}

/** How a step reads in the UI: "Screen /checkout" or "Event payment.success". */
export function stepLabel(step: JourneyStep): string {
  return step.name;
}

export interface ParsedSteps {
  steps: JourneyStep[];
  error?: string;
}

/**
 * Validates the steps a form sent: 2 to 8, each a screen or an event with a
 * non-empty name. Consecutive duplicates are rejected (they can never be
 * told apart in a session).
 */
export function parseJourneySteps(
  kinds: readonly unknown[],
  names: readonly unknown[],
): ParsedSteps {
  const steps: JourneyStep[] = [];
  const count = Math.max(kinds.length, names.length);
  for (let index = 0; index < count; index += 1) {
    const kind = kinds[index];
    const name = typeof names[index] === 'string' ? (names[index] as string).trim() : '';
    if (!name) continue;
    if (kind !== 'screen' && kind !== 'event') return { steps: [], error: 'Unknown step kind.' };
    if (name.length > MAX_STEP_NAME_LENGTH) {
      return { steps: [], error: `Step names are at most ${MAX_STEP_NAME_LENGTH} characters.` };
    }
    const previous = steps[steps.length - 1];
    if (previous && previous.kind === kind && previous.name === name) {
      return { steps: [], error: `"${name}" is repeated twice in a row.` };
    }
    steps.push({ kind, name });
  }
  if (steps.length < MIN_JOURNEY_STEPS) {
    return { steps: [], error: `A journey needs at least ${MIN_JOURNEY_STEPS} steps.` };
  }
  if (steps.length > MAX_JOURNEY_STEPS) {
    return { steps: [], error: `A journey has at most ${MAX_JOURNEY_STEPS} steps.` };
  }
  return { steps };
}

/** Share of `part` in `whole`, 0..1, or null when there is nothing to divide. */
export function ratio(part: number, whole: number): number | null {
  return whole > 0 ? part / whole : null;
}
