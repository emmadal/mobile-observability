import { beforeEach, describe, expect, it } from 'vitest';
import { rateLimits } from '@/db/schema';
import { db } from '../../../test/fixtures';
import { consumeRateLimit } from './rate-limit';

const HOUR = 60 * 60 * 1000;
const T0 = new Date(Date.UTC(2026, 10, 30, 12));

beforeEach(async () => {
  await db.delete(rateLimits);
});

describe('consumeRateLimit', () => {
  it('allows max hits per window, then refuses', async () => {
    const results: boolean[] = [];
    for (let index = 0; index < 6; index += 1) {
      results.push(await consumeRateLimit(db, 'signup:1.2.3.4', 5, 3600, T0));
    }
    expect(results).toEqual([true, true, true, true, true, false]);
  });

  it('keeps keys apart', async () => {
    for (let index = 0; index < 5; index += 1) await consumeRateLimit(db, 'signup:a', 5, 3600, T0);
    expect(await consumeRateLimit(db, 'signup:b', 5, 3600, T0)).toBe(true);
  });

  it('starts a new window once the old one is over', async () => {
    for (let index = 0; index < 6; index += 1) await consumeRateLimit(db, 'signup:a', 5, 3600, T0);
    expect(await consumeRateLimit(db, 'signup:a', 5, 3600, new Date(T0.getTime() + HOUR))).toBe(
      true,
    );
  });

  it('counts concurrent hits exactly', async () => {
    const results = await Promise.all(
      Array.from({ length: 20 }, () => consumeRateLimit(db, 'signup:burst', 5, 3600, T0)),
    );
    expect(results.filter(Boolean)).toHaveLength(5);
  });
});
