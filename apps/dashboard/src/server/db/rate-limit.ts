import { sql } from 'drizzle-orm';
import type { Database } from '@/db/client';
import { rateLimits } from '@/db/schema';

/**
 * Fixed-window limiter in Postgres: at most `max` hits per `key` within
 * `windowSeconds`. One atomic upsert per hit, so it holds across instances.
 * Returns true when the hit is allowed.
 */
export async function consumeRateLimit(
  db: Database,
  key: string,
  max: number,
  windowSeconds: number,
  now: Date = new Date(),
): Promise<boolean> {
  const windowStart = new Date(now.getTime() - windowSeconds * 1000);
  const [row] = await db
    .insert(rateLimits)
    .values({ key, count: 1, windowStart: now })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        count: sql`case when ${rateLimits.windowStart} <= ${windowStart} then 1 else ${rateLimits.count} + 1 end`,
        windowStart: sql`case when ${rateLimits.windowStart} <= ${windowStart} then ${now} else ${rateLimits.windowStart} end`,
      },
    })
    .returning({ count: rateLimits.count });
  return (row?.count ?? 1) <= max;
}
