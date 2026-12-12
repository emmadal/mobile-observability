import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { getConnectivity } from '@/features/connectivity/service';
import { journeySuggestions } from '@/features/journeys/service';
import { parseOverviewFilters, resolveWindow } from '@/features/overview/filters';
import { getFilterOptions } from '@/features/overview/service';
import { handleEnvelope } from '@/server/ingest/handle-envelope';
import { RateLimiter } from '@/server/ingest/rate-limit';
import {
  createTestProject,
  db,
  envelope,
  ingestRequest,
  resetDatabase,
  type TestProject,
} from '../../../test/fixtures';
import { getExperience } from './service';

/**
 * The differentiating pages read what the Flutter SDK sends, not only what
 * the React Native SDK sends: one envelope shaped like the Flutter client's
 * (its key, its framework header, its item fields) goes through ingest, then
 * Connectivity, the experience score and journey suggestions see it.
 */

let shop: TestProject;

beforeEach(async () => {
  await resetDatabase();
  shop = await createTestProject();
});

describe('a Flutter app on the dashboard', () => {
  it('feeds connectivity, the experience score and journeys', async () => {
    const now = Date.now();
    const sessionId = randomUUID();
    const at = (secondsAgo: number) => now - secondsAgo * 1000;
    const body = envelope(
      [
        {
          type: 'session',
          sessionId,
          startedAt: at(600),
          status: 'ok',
          errorCount: 0,
          init: true,
        },
        {
          type: 'metric',
          eventId: randomUUID(),
          timestamp: at(590),
          sessionId,
          name: 'navigation.cold_ttr',
          valueMs: 420,
          routeName: '/checkout',
        },
        {
          type: 'request',
          eventId: randomUUID(),
          timestamp: at(580),
          sessionId,
          method: 'GET',
          host: 'api.example.com',
          path: '/feed',
          statusCode: 200,
          durationMs: 300,
          bytesReceived: 250_000,
          routeName: '/checkout',
          networkType: 'cellular',
        },
        {
          type: 'event',
          eventId: randomUUID(),
          timestamp: at(570),
          sessionId,
          name: '$ui.rage_tap',
          severity: 'warn',
          attributes: { taps: 4, x: 150, y: 320, routeName: '/checkout' },
        },
        {
          type: 'event',
          eventId: randomUUID(),
          timestamp: at(560),
          sessionId,
          name: '$net.offline',
          severity: 'debug',
        },
        {
          type: 'event',
          eventId: randomUUID(),
          timestamp: at(500),
          sessionId,
          name: '$net.online',
          severity: 'debug',
        },
      ],
      {
        sdk: { name: 'mobile_observability_flutter', version: '0.4.0' },
        device: { platform: 'android', osVersion: '15', model: 'Pixel 9' },
        user: { id: 'u-flutter', segment: 'merchant' },
      },
    );

    const response = await handleEnvelope(
      ingestRequest(shop.flutterIngestKey, body, {}, 'flutter'),
      db,
      { limiter: new RateLimiter(1_000, 1_000) },
    );
    expect(response.status).toBe(202);
    expect(await response.json()).toMatchObject({ accepted: 6, dropped: 0 });

    const nowDate = new Date(now + 1000);
    const filters = parseOverviewFilters({}, nowDate);
    const window = resolveWindow(filters.range, nowDate);
    const options = await getFilterOptions(shop.organizationId);

    const connectivity = await getConnectivity(options, filters, window);
    expect(connectivity.connectionTypes).toEqual([
      expect.objectContaining({ type: 'cellular', requests: 1, networkFailures: 0 }),
    ]);
    expect(connectivity.data.cellularShare).toBe(1);
    expect(connectivity.offline.offlineSessions).toBe(1);

    const experience = await getExperience(options, filters, window);
    expect(experience.sessions).toBe(1);
    expect(experience.reasons.rageTap).toBe(1);
    expect(experience.callBack).toEqual([
      expect.objectContaining({ userId: 'u-flutter', segment: 'merchant', rageTaps: 1 }),
    ]);

    const suggestions = await journeySuggestions([shop.projectId]);
    expect(suggestions.screens).toContain('/checkout');
  });
});
