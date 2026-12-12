import { HEADERS } from '@mobile-observability/protocol';
import type { Database } from '@/db/client';
import { getCachedEntitlements } from '@/lib/billing/entitlements';
import { resolveKey } from '../keys/resolve';
import { isOverQuota } from './quota';

/**
 * GET /api/v1/config: remote kill switch and sampling, cached by the SDK for
 * 1 h. Over the plan's monthly quota the SDK is told to stop sending until the
 * next UTC month (ingest drops anything it still sends).
 */
export async function handleConfig(
  request: Request,
  db: Database,
  options: { now?: () => number } = {},
): Promise<Response> {
  const now = options.now ?? Date.now;
  const project = await resolveKey(
    db,
    request.headers.get(HEADERS.apiKey),
    'ingest',
    request.headers.get(HEADERS.framework),
  );
  if (!project) return Response.json({ error: 'invalid_api_key' }, { status: 401 });
  const entitlements = await getCachedEntitlements(project.organizationId, db);
  const overQuota =
    entitlements.planId !== null &&
    (await isOverQuota(db, project.organizationId, entitlements.limits.monthlyItems, now()));
  return Response.json(
    { enabled: project.sdkEnabled && !overQuota, sampleRate: project.sampleRate },
    { headers: { 'cache-control': 'private, max-age=300' } },
  );
}
