import { HEADERS, LIMITS } from '@mobile-observability/protocol';
import { parseEnvelope } from '@mobile-observability/protocol/schema';
import { after } from 'next/server';
import type { Database } from '@/db/client';
import { getCachedEntitlements } from '@/lib/billing/entitlements';
import { evaluateAlerts } from '../alerts/evaluate';
import { isForeignKeyViolation } from '../db/pg-errors';
import { resolveKey } from '../keys/resolve';
import { notifyAlertTransitions } from '../notifications/deliver';
import { BodyDecodeError, BodyTooLargeError, decodeBody, readLimitedBody } from './body';
import { clientContextOf } from './client-context';
import { processEnvelope } from './process-envelope';
import { admitItems, QUOTA_HEADER } from './quota';
import { RateLimiter } from './rate-limit';

const limiter = new RateLimiter();

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store', ...headers } });

/**
 * POST /api/v1/envelope (AC-13): 202 accepted, 401 bad key, 400 schema error
 * with field paths, 413 too large, 429 rate limited with Retry-After.
 */
export async function handleEnvelope(
  request: Request,
  db: Database,
  options: {
    limiter?: RateLimiter;
    now?: () => number;
    /** Runs work after the response is sent (Next's `after`); tests pass their own. */
    schedule?: (task: () => Promise<void>) => void;
  } = {},
): Promise<Response> {
  const now = options.now ?? Date.now;
  const key = request.headers.get(HEADERS.apiKey);
  const project = await resolveKey(db, key, 'ingest', request.headers.get(HEADERS.framework));
  if (!project || !key) return json(401, { error: 'invalid_api_key' });

  const waitMs = (options.limiter ?? limiter).take(project.projectId);
  if (waitMs > 0) {
    return json(
      429,
      { error: 'rate_limited' },
      { 'retry-after': String(Math.ceil(waitMs / 1000)) },
    );
  }
  if (!project.sdkEnabled) return json(202, { accepted: 0, dropped: 0, disabled: true });

  let text: string;
  try {
    const body = await readLimitedBody(request, LIMITS.maxEnvelopeBytes);
    text = decodeBody(body, request.headers.get('content-encoding'), LIMITS.maxEnvelopeBytes);
  } catch (error) {
    if (error instanceof BodyTooLargeError) return json(413, { error: 'payload_too_large' });
    if (error instanceof BodyDecodeError) return json(400, { error: 'invalid_encoding' });
    throw error;
  }

  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch {
    return json(400, { error: 'invalid_json' });
  }
  const parsed = parseEnvelope(payload);
  if (!parsed.ok)
    return json(400, { error: 'invalid_envelope', issues: parsed.issues.slice(0, 20) });

  const entitlements = await getCachedEntitlements(project.organizationId, db);
  const { features, limits } = entitlements;
  // Plans count items per UTC month; self-hosted instances (planId null) do not.
  if (entitlements.planId !== null) {
    const count = parsed.envelope.items.length;
    if (!(await admitItems(db, project.organizationId, count, limits.monthlyItems, now()))) {
      return json(
        202,
        { accepted: 0, dropped: count + parsed.droppedItems, quotaExceeded: true },
        { [QUOTA_HEADER]: 'exceeded' },
      );
    }
  }

  let result: Awaited<ReturnType<typeof processEnvelope>>;
  try {
    result = await processEnvelope(db, project, parsed.envelope, now(), clientContextOf(request), {
      fullRequestDetails: features.fullRequestDetails,
      retentionDays: limits.retentionDays,
    });
  } catch (error) {
    // The project was deleted while this instance still cached its key.
    if (isForeignKeyViolation(error)) return json(401, { error: 'invalid_api_key' });
    throw error;
  }
  // Threshold alerts re-evaluate at most once a minute per project. State
  // changes are delivered to the workspace's channels after the response, so
  // a slow Slack or webhook never delays (or fails) the SDK.
  const transitions = await evaluateAlerts(db, project.projectId, new Date(now()));
  if (transitions.length > 0) {
    (options.schedule ?? after)(() =>
      notifyAlertTransitions(db, project.projectId, transitions, { now: new Date(now()) }),
    );
  }
  return json(202, { accepted: result.accepted, dropped: result.dropped + parsed.droppedItems });
}
