import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { errorEvents, issues, logEvents, metrics, requests, sessions } from '@/db/schema';
import {
  type OverviewFilters,
  parseOverviewFilters,
  resolveWindow,
} from '@/features/overview/filters';
import { createTestProject, db, resetDatabase, type TestProject } from '../../../test/fixtures';
import type { JourneyStep } from './model';
import {
  analyzeJourney,
  createJourney,
  deleteJourney,
  getJourney,
  JourneyProjectError,
  journeySuggestions,
  listJourneys,
} from './service';

const NOW = new Date();
const MINUTE = 60_000;
const ago = (minutes: number) => new Date(NOW.getTime() - minutes * MINUTE);

let shop: TestProject;
const filters: OverviewFilters = parseOverviewFilters({}, NOW);
const window = resolveWindow(filters.range, NOW);

const STEPS: JourneyStep[] = [
  { kind: 'screen', name: '/cart' },
  { kind: 'screen', name: '/payment' },
  { kind: 'event', name: 'payment.success' },
];

function base(sessionId: string, at: Date) {
  return {
    projectId: shop.projectId,
    eventId: randomUUID(),
    timestamp: at,
    installationId: `install-${sessionId}`,
    sessionId,
    platform: 'android' as const,
    appVersion: '2.0.0',
    appBuild: '20',
    environment: 'production',
  };
}

async function addSession(
  sessionId: string,
  options: { endedMinutesAgo?: number | null; lastSeenMinutesAgo?: number; userId?: string } = {},
) {
  const ended = options.endedMinutesAgo === undefined ? 5 : options.endedMinutesAgo;
  await db.insert(sessions).values({
    projectId: shop.projectId,
    sessionId,
    installationId: `install-${sessionId}`,
    userId: options.userId ?? null,
    userPhone: options.userId ? '+2250700000000' : null,
    userSegment: options.userId ? 'merchant' : null,
    status: 'ok',
    startedAt: ago(60),
    lastSeenAt: ago(options.lastSeenMinutesAgo ?? 5),
    endedAt: ended === null ? null : ago(ended),
    platform: 'android',
    appVersion: '2.0.0',
    appBuild: '20',
    environment: 'production',
  });
}

async function screen(sessionId: string, route: string, minutesAgo: number, valueMs = 300) {
  await db.insert(metrics).values({
    ...base(sessionId, ago(minutesAgo)),
    name: 'navigation.cold_ttr',
    valueMs,
    routeName: route,
  });
}

async function event(sessionId: string, name: string, minutesAgo: number, attributes = {}) {
  await db.insert(logEvents).values({
    ...base(sessionId, ago(minutesAgo)),
    name,
    severity: 'info',
    attributes,
  });
}

beforeEach(async () => {
  await resetDatabase();
  shop = await createTestProject('Shop');
});

describe('journeys CRUD', () => {
  it('creates, lists, reads and deletes a journey inside its workspace only', async () => {
    const other = await createTestProject('Other');
    const id = await createJourney({
      organizationId: shop.organizationId,
      projectId: shop.projectId,
      name: 'Checkout',
      steps: STEPS,
      createdBy: null,
    });
    expect((await listJourneys(shop.organizationId)).map((j) => j.name)).toEqual(['Checkout']);
    expect(await getJourney(other.organizationId, id)).toBeNull();
    expect((await getJourney(shop.organizationId, id))?.steps).toEqual(STEPS);
    await expect(
      createJourney({
        organizationId: other.organizationId,
        projectId: shop.projectId,
        name: 'Stolen',
        steps: STEPS,
        createdBy: null,
      }),
    ).rejects.toBeInstanceOf(JourneyProjectError);
    expect(await deleteJourney(other.organizationId, id)).toBe(false);
    expect(await deleteJourney(shop.organizationId, id)).toBe(true);
    expect(await listJourneys(shop.organizationId)).toEqual([]);
  });

  it('suggests screens and public events seen recently', async () => {
    await screen('s1', '/cart', 10);
    await event('s1', 'payment.success', 9);
    await event('s1', '$net.offline', 8);
    const suggestions = await journeySuggestions([shop.projectId]);
    expect(suggestions.screens).toEqual(['/cart']);
    expect(suggestions.events).toEqual(['payment.success']);
  });
});

describe('analyzeJourney', () => {
  it('counts steps in order and explains every drop-off', async () => {
    // Completed: cart, payment, success.
    await addSession('done', { userId: 'u-done' });
    await screen('done', '/cart', 50);
    await screen('done', '/payment', 49);
    await event('done', 'payment.success', 48);

    // Dropped at payment after a network failure on the payment API.
    await addSession('netfail', { userId: 'u-net' });
    await screen('netfail', '/cart', 40);
    await screen('netfail', '/payment', 39);
    await db.insert(requests).values({
      ...base('netfail', ago(38)),
      method: 'POST',
      host: 'api.example.com',
      path: '/payments',
      statusCode: 0,
      durationMs: 30_000,
      error: 'timeout',
    });
    await event('netfail', '$ui.rage_tap', 38, { taps: 4, routeName: '/payment' });

    // Dropped at cart after a crash.
    await addSession('crashed');
    await screen('crashed', '/cart', 30);
    const [issue] = await db
      .insert(issues)
      .values({
        projectId: shop.projectId,
        fingerprint: 'fp-1',
        origin: 'js',
        kind: 'exception',
        type: 'TypeError',
        message: 'total is undefined',
        firstSeen: ago(29),
        lastSeen: ago(29),
      })
      .returning({ id: issues.id });
    await db.insert(errorEvents).values({
      ...base('crashed', ago(29)),
      issueId: issue?.id as string,
      origin: 'js',
      kind: 'exception',
      fatal: true,
      handled: false,
      type: 'TypeError',
      message: 'total is undefined',
      frames: [],
      breadcrumbs: [],
    });

    // Dropped at cart with no technical signal (a product problem).
    await addSession('quiet');
    await screen('quiet', '/cart', 20);

    // Out of order: payment before cart never counts as step 2.
    await addSession('backwards');
    await screen('backwards', '/payment', 25);
    await screen('backwards', '/cart', 24);

    // Still going: reached the cart a minute ago, no end yet.
    await addSession('live', { endedMinutesAgo: null, lastSeenMinutesAgo: 1 });
    await screen('live', '/cart', 1);

    const analysis = await analyzeJourney(
      { projectId: shop.projectId, steps: STEPS },
      filters,
      window,
    );

    expect(analysis.started).toBe(6);
    expect(analysis.reached).toEqual([6, 2, 1]);
    expect(analysis.completed).toBe(1);
    expect(analysis.inProgress).toBe(1);
    expect(analysis.medianCompletionMs).toBeCloseTo(2 * MINUTE, -2);

    const atCart = analysis.dropOffs.find((drop) => drop.step === 1);
    expect(atCart).toMatchObject({ sessions: 3, noSignal: 2 });
    expect(atCart?.causes).toEqual([
      {
        cause: 'crash',
        sessions: 1,
        culprit: { kind: 'issue', issueId: issue?.id, label: 'TypeError: total is undefined' },
      },
    ]);

    const atPayment = analysis.dropOffs.find((drop) => drop.step === 2);
    expect(atPayment).toMatchObject({ sessions: 1, noSignal: 0 });
    expect(atPayment?.causes.map((cause) => cause.cause)).toEqual(['network_failure', 'rage_tap']);
    expect(atPayment?.causes[0]?.culprit).toEqual({
      kind: 'endpoint',
      label: 'POST api.example.com/payments',
    });
    expect(atPayment?.causes[1]?.culprit).toEqual({ kind: 'screen', label: '/payment' });

    // Sessions with a problem: netfail and crashed (0 of 2 done); without: done, quiet, backwards.
    expect(analysis.impact).toEqual({
      withProblem: { sessions: 2, completed: 0 },
      withoutProblem: { sessions: 3, completed: 1 },
    });

    expect(analysis.recent.map((row) => row.sessionId)).toEqual([
      'quiet',
      'backwards',
      'crashed',
      'netfail',
    ]);
    const netfail = analysis.recent.find((row) => row.sessionId === 'netfail');
    expect(netfail).toMatchObject({
      step: 2,
      causes: ['network_failure', 'rage_tap'],
      userId: 'u-net',
      phone: '+2250700000000',
      segment: 'merchant',
    });
    expect(netfail?.sessionRowId).toEqual(expect.any(Number));
  });

  it('applies the platform filter and returns zeros without data', async () => {
    await addSession('done');
    await screen('done', '/cart', 50);
    const ios = await analyzeJourney(
      { projectId: shop.projectId, steps: STEPS },
      { ...filters, platform: 'ios' },
      window,
    );
    expect(ios.started).toBe(0);
    expect(ios.reached).toEqual([0, 0, 0]);
    expect(ios.dropOffs).toEqual([]);
    expect(ios.medianCompletionMs).toBeNull();
  });
});
