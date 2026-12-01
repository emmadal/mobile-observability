import { timingSafeEqual } from 'node:crypto';
import type { Database } from '@/db/client';
import { purgeExpired } from './purge';

function bearerMatches(header: string | null, secret: string): boolean {
  const expected = Buffer.from(`Bearer ${secret}`);
  const received = Buffer.from(header ?? '');
  return received.length === expected.length && timingSafeEqual(received, expected);
}

/**
 * GET /api/cron/retention, called daily by a Vercel schedule with
 * `Authorization: Bearer $CRON_SECRET`. Dry run (counts only) until
 * RETENTION_DELETE=true.
 */
export async function handleRetention(request: Request, db: Database): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  if (
    !secret ||
    secret.length < 16 ||
    !bearerMatches(request.headers.get('authorization'), secret)
  ) {
    return Response.json({ error: 'unauthorized' }, { status: 401 });
  }
  const report = await purgeExpired(db, { dryRun: process.env.RETENTION_DELETE !== 'true' });
  const total = report.projects.reduce(
    (sum, project) => sum + Object.values(project.rows).reduce((a, b) => a + b, 0),
    0,
  );
  console.info(
    `[retention] dryRun=${report.dryRun} incomplete=${report.incomplete} projects=${report.projects.length} telemetryRows=${total} unverifiedUsers=${report.unverifiedUsers} usageCounters=${report.usageCounters} auditEntries=${report.auditEntries}`,
  );
  return Response.json(report, { headers: { 'cache-control': 'no-store' } });
}
