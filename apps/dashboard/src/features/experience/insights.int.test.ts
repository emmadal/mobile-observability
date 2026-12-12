import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { errorEvents, issues, logEvents, requests, sessions } from '@/db/schema';
import { getConnectivity } from '@/features/connectivity/service';
import {
  type OverviewFilters,
  parseOverviewFilters,
  resolveWindow,
} from '@/features/overview/filters';
import { getFilterOptions } from '@/features/overview/service';
import { createTestProject, db, resetDatabase, type TestProject } from '../../../test/fixtures';
import { getExperience, getSessionFrustration } from './service';

const NOW = new Date();
const MINUTE = 60_000;
const ago = (minutes: number) => new Date(NOW.getTime() - minutes * MINUTE);

let shop: TestProject;
const filters: OverviewFilters = parseOverviewFilters({}, NOW);
const window = resolveWindow(filters.range, NOW);

function base(sessionId: string, at: Date, extra: { country?: string } = {}) {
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
    clientCountry: extra.country ?? 'CI',
  };
}

async function addSession(
  sessionId: string,
  options: {
    userId?: string;
    segment?: string;
    status?: 'ok' | 'crashed';
    country?: string;
    startedMinutesAgo?: number;
    endedMinutesAgo?: number;
  } = {},
) {
  await db.insert(sessions).values({
    projectId: shop.projectId,
    sessionId,
    installationId: `install-${sessionId}`,
    userId: options.userId ?? null,
    userPhone: options.userId ? `+225070000${sessionId.length}` : null,
    userSegment: options.segment ?? null,
    status: options.status ?? 'ok',
    startedAt: ago(options.startedMinutesAgo ?? 60),
    lastSeenAt: ago(options.endedMinutesAgo ?? 10),
    endedAt: ago(options.endedMinutesAgo ?? 10),
    platform: 'android',
    appVersion: '2.0.0',
    appBuild: '20',
    environment: 'production',
    clientCountry: options.country ?? 'CI',
  });
}

async function request(
  sessionId: string,
  minutesAgo: number,
  options: {
    status?: number;
    error?: string;
    networkType?: string;
    bytes?: number;
    path?: string;
    country?: string;
    durationMs?: number;
  } = {},
) {
  await db.insert(requests).values({
    ...base(sessionId, ago(minutesAgo), { country: options.country }),
    method: 'GET',
    host: 'api.example.com',
    path: options.path ?? '/feed',
    statusCode: options.status ?? 200,
    durationMs: options.durationMs ?? 200,
    bytesReceived: options.bytes ?? 1_000,
    bytesSent: 0,
    error: options.error ?? null,
    networkType: options.networkType ?? 'wifi',
  });
}

async function event(sessionId: string, name: string, minutesAgo: number) {
  await db
    .insert(logEvents)
    .values({ ...base(sessionId, ago(minutesAgo)), name, severity: 'debug' });
}

beforeEach(async () => {
  await resetDatabase();
  shop = await createTestProject('Shop');
});

describe('getExperience', () => {
  it('scores sessions, groups segments and lists users to call back', async () => {
    // Calm sessions.
    await addSession('calm-1', { userId: 'u-calm', segment: 'kyc' });
    await addSession('calm-2', { userId: 'u-calm', segment: 'kyc' });
    // Crashed.
    await addSession('crash', { userId: 'u-merchant', segment: 'merchant', status: 'crashed' });
    // Rage tap.
    await addSession('rage', { userId: 'u-merchant', segment: 'merchant' });
    await event('rage', '$ui.rage_tap', 30);
    // Three failed requests (two network failures, one 503); a 404 does not count.
    await addSession('net', { userId: 'u-net', segment: 'merchant' });
    await request('net', 40, { status: 0, error: 'timeout' });
    await request('net', 39, { status: 0, error: 'network' });
    await request('net', 38, { status: 503 });
    await request('net', 37, { status: 404 });
    // Two failed requests only: still calm.
    await addSession('almost', { userId: 'u-almost', segment: 'kyc' });
    await request('almost', 40, { status: 500 });
    await request('almost', 39, { status: 502 });
    // A hang.
    await addSession('hang');
    const [issue] = await db
      .insert(issues)
      .values({
        projectId: shop.projectId,
        fingerprint: 'hang',
        origin: 'js',
        kind: 'hang',
        type: 'AppHang',
        message: 'JS thread blocked',
        firstSeen: ago(30),
        lastSeen: ago(30),
      })
      .returning({ id: issues.id });
    await db.insert(errorEvents).values({
      ...base('hang', ago(30)),
      issueId: issue?.id as string,
      origin: 'js',
      kind: 'hang',
      fatal: false,
      handled: true,
      type: 'AppHang',
      message: 'JS thread blocked',
      frames: [],
      breadcrumbs: [],
    });

    const options = await getFilterOptions(shop.organizationId);
    const experience = await getExperience(options, filters, window);
    expect(experience.sessions).toBe(7);
    expect(experience.frustrated).toBe(4);
    expect(experience.score).toBe(43);
    expect(experience.reasons).toEqual({ crashed: 1, froze: 1, rageTap: 1, failingNetwork: 1 });

    expect(experience.segments).toEqual([
      { segment: 'merchant', sessions: 3, frustrated: 3, score: 0 },
      { segment: 'kyc', sessions: 3, frustrated: 0, score: 100 },
    ]);

    expect(experience.callBack.map((user) => [user.userId, user.frustrated])).toEqual([
      ['u-merchant', 2],
      ['u-net', 1],
    ]);
    expect(experience.callBack[0]).toMatchObject({
      segment: 'merchant',
      sessions: 2,
      crashed: 1,
      rageTaps: 1,
    });
    expect(experience.callBack[1]).toMatchObject({ failedRequests: 3 });

    const merchants = await getExperience(options, filters, window, { segment: 'merchant' });
    expect(merchants.sessions).toBe(3);
    expect(merchants.score).toBe(0);
  });

  it('measures offline time and signals of one session', async () => {
    await addSession('trip', { startedMinutesAgo: 60, endedMinutesAgo: 10 });
    await event('trip', '$net.offline', 50);
    await event('trip', '$net.online', 45);
    await event('trip', '$net.offline', 20);
    await event('trip', '$ui.rage_tap', 15);
    await request('trip', 30, { status: 0, error: 'offline' });
    const signals = await getSessionFrustration(shop.projectId, 'trip', {
      crashed: false,
      startedAt: ago(60),
      endedAt: ago(10),
      lastSeenAt: ago(10),
    });
    // 5 minutes, then the open window runs to the end of the session (10 minutes).
    expect(signals.offlineMs).toBe(15 * MINUTE);
    expect(signals).toMatchObject({ offlinePeriods: 2, rageTaps: 1, failedRequests: 1, hangs: 0 });
  });
});

describe('getConnectivity', () => {
  it('reports offline time, data per session, connection types, countries and heavy endpoints', async () => {
    await addSession('a', { country: 'CI' });
    await event('a', '$net.offline', 50);
    await event('a', '$net.online', 48);
    await request('a', 40, { networkType: 'cellular', bytes: 400_000, path: '/feed' });
    await request('a', 39, { networkType: 'cellular', bytes: 100_000, path: '/avatar' });
    await request('a', 38, { networkType: 'cellular', status: 0, error: 'timeout', bytes: 0 });

    await addSession('b', { country: 'SN' });
    await request('b', 40, { networkType: 'wifi', bytes: 500_000, country: 'SN', durationMs: 900 });
    await request('b', 39, { networkType: 'wifi', status: 500, bytes: 1_000, country: 'SN' });

    await addSession('c', { country: 'CI' });

    const options = await getFilterOptions(shop.organizationId);
    const connectivity = await getConnectivity(options, filters, window);

    expect(connectivity.offline).toEqual({
      sessions: 3,
      offlineSessions: 1,
      medianOfflineMs: 2 * MINUTE,
      p90OfflineMs: 2 * MINUTE,
    });
    expect(connectivity.data.sessions).toBe(2);
    expect(connectivity.data.medianBytes).toBe(500_500);
    expect(connectivity.data.cellularShare).toBeCloseTo(500_000 / 1_001_000, 5);
    expect(connectivity.data.medianCellularBytes).toBe(500_000);

    const cellular = connectivity.connectionTypes.find((row) => row.type === 'cellular');
    expect(cellular).toMatchObject({ requests: 3, networkFailures: 1, apiErrors: 0 });
    const wifi = connectivity.connectionTypes.find((row) => row.type === 'wifi');
    expect(wifi).toMatchObject({ requests: 2, networkFailures: 0, apiErrors: 1 });

    const ci = connectivity.countries.find((row) => row.country === 'CI');
    expect(ci).toMatchObject({
      sessions: 2,
      offlineSessions: 1,
      requests: 3,
      networkFailures: 1,
      cellularBytesPerSession: 500_000,
    });
    const sn = connectivity.countries.find((row) => row.country === 'SN');
    expect(sn).toMatchObject({ sessions: 1, requests: 2, cellularBytesPerSession: null });

    expect(connectivity.heavyEndpoints.map((row) => [row.path, row.totalBytes])).toEqual([
      ['/feed', 400_000],
      ['/avatar', 100_000],
    ]);
  });

  it('returns zeros without traffic', async () => {
    const options = await getFilterOptions(shop.organizationId);
    const connectivity = await getConnectivity(options, filters, window);
    expect(connectivity.offline.sessions).toBe(0);
    expect(connectivity.data.medianBytes).toBeNull();
    expect(connectivity.connectionTypes).toEqual([]);
  });
});
