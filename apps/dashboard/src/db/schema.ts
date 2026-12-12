import type { Breadcrumb, Frame } from '@mobile-observability/protocol';
import { sql } from 'drizzle-orm';
import {
  bigint,
  bigserial,
  boolean,
  check,
  customType,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  real,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { organization, user } from './auth-schema';

export * from './auth-schema';

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType: () => 'bytea',
});

const createdAt = () => timestamp({ withTimezone: true }).defaultNow().notNull();
const occurredAt = () => timestamp({ withTimezone: true }).notNull();

export const apiKeyKind = pgEnum('api_key_kind', ['ingest', 'upload']);
export const apiKeyFramework = pgEnum('api_key_framework', ['react-native', 'flutter']);
export const issueStatus = pgEnum('issue_status', ['open', 'resolved', 'ignored']);
export const errorOrigin = pgEnum('error_origin', ['js', 'native']);
export const sessionStatus = pgEnum('session_status', ['ok', 'errored', 'crashed', 'abnormal']);
export const platform = pgEnum('platform', ['ios', 'android']);
export const alertMetric = pgEnum('alert_metric', [
  'crash_free_rate',
  'api_error_rate',
  'startup_p75',
]);
export const alertWindow = pgEnum('alert_window', ['1h', '6h', '24h']);

export const projects = pgTable(
  'projects',
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    slug: text().notNull(),
    /**
     * What the app is built with (expo, react-native, flutter), picked at
     * creation: decides which key and setup the dashboard shows first. Null
     * for projects created before the choice existed.
     */
    platform: text().$type<'expo' | 'react-native' | 'flutter'>(),
    /** Kill switch served by /api/v1/config. */
    sdkEnabled: boolean().default(true).notNull(),
    sampleRate: real().default(1).notNull(),
    retentionDays: integer().default(30).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex('projects_org_slug_idx').on(table.organizationId, table.slug),
    // Settings list: newest first with the keyset tiebreaker.
    index('projects_org_created_idx').on(table.organizationId, table.createdAt, table.id),
  ],
);

export const apiKeys = pgTable(
  'api_keys',
  {
    id: uuid().defaultRandom().primaryKey(),
    projectId: uuid()
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    kind: apiKeyKind().notNull(),
    /** SDK framework allowed to use this ingest key; null for upload tokens. */
    framework: apiKeyFramework(),
    /** SHA-256 of the key; the only form used for lookups. */
    keyHash: text().notNull(),
    /** First characters, for display. */
    keyPrefix: text().notNull(),
    /** Ingest keys are public (shipped in apps) so they can be shown again; upload tokens are not stored. */
    publicKey: text(),
    createdBy: text().references(() => user.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    revokedAt: timestamp({ withTimezone: true }),
  },
  (table) => [
    uniqueIndex('api_keys_hash_idx').on(table.keyHash),
    index('api_keys_project_idx').on(table.projectId),
  ],
);

export const issues = pgTable(
  'issues',
  {
    id: uuid().defaultRandom().primaryKey(),
    projectId: uuid()
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    fingerprint: text().notNull(),
    origin: errorOrigin().notNull(),
    kind: text().notNull(),
    type: text().notNull(),
    message: text().notNull(),
    /** Top in-app frame as `file:line`, or the top frame's function. */
    culprit: text(),
    status: issueStatus().default('open').notNull(),
    regressed: boolean().default(false).notNull(),
    fatal: boolean().default(false).notNull(),
    eventCount: integer().default(0).notNull(),
    firstSeen: occurredAt(),
    lastSeen: occurredAt(),
    resolvedAt: timestamp({ withTimezone: true }),
  },
  (table) => [
    uniqueIndex('issues_project_fingerprint_idx').on(table.projectId, table.fingerprint),
    // List ordering: status filter + descending last_seen with the id tiebreaker
    // that keyset pagination seeks into.
    index('issues_project_status_last_seen_idx').on(
      table.projectId,
      table.status,
      table.lastSeen,
      table.id,
    ),
  ],
);

/** Columns shared by every telemetry table, copied from the envelope. */
const telemetryContext = () => ({
  projectId: uuid()
    .notNull()
    .references(() => projects.id, { onDelete: 'cascade' }),
  eventId: text().notNull(),
  timestamp: occurredAt(),
  receivedAt: createdAt(),
  sessionId: text(),
  installationId: text().notNull(),
  userId: text(),
  platform: platform().notNull(),
  osVersion: text(),
  deviceBrand: text(),
  deviceModel: text(),
  deviceLocale: text(),
  isEmulator: boolean(),
  appVersion: text().notNull(),
  appBuild: text().notNull(),
  updateId: text(),
  runtimeVersion: text(),
  channel: text(),
  environment: text().notNull(),
  /** Client network context captured at the edge (ingest request headers). */
  clientIp: text(),
  clientCountry: text(),
  clientCity: text(),
});

export const errorEvents = pgTable(
  'error_events',
  {
    id: bigserial({ mode: 'number' }).primaryKey(),
    ...telemetryContext(),
    issueId: uuid()
      .notNull()
      .references(() => issues.id, { onDelete: 'cascade' }),
    origin: errorOrigin().notNull(),
    kind: text().notNull(),
    fatal: boolean().notNull(),
    handled: boolean().notNull(),
    type: text().notNull(),
    message: text().notNull(),
    frames: jsonb().$type<Frame[]>().notNull(),
    /** Frames mapped through source maps, when a map was available. */
    symbolicatedFrames: jsonb().$type<Frame[]>(),
    rawStack: text(),
    breadcrumbs: jsonb().$type<Breadcrumb[]>().notNull(),
    routeName: text(),
    tags: jsonb().$type<Record<string, string>>(),
  },
  (table) => [
    uniqueIndex('error_events_project_event_idx').on(table.projectId, table.eventId),
    // Issue detail timeline: descending timestamp with the id tiebreaker.
    index('error_events_issue_ts_idx').on(table.issueId, table.timestamp, table.id),
    index('error_events_project_ts_idx').on(table.projectId, table.timestamp),
    index('error_events_session_idx').on(table.projectId, table.sessionId),
  ],
);

export const sessions = pgTable(
  'sessions',
  {
    id: bigserial({ mode: 'number' }).primaryKey(),
    projectId: uuid()
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    sessionId: text().notNull(),
    installationId: text().notNull(),
    userId: text(),
    /** Phone number (MSISDN) the app attached to the user, if any. */
    userPhone: text(),
    /** App-defined user group ("kyc", "merchant"...), or the `prefix:` of the user id. */
    userSegment: text(),
    status: sessionStatus().default('ok').notNull(),
    errorCount: integer().default(0).notNull(),
    startedAt: occurredAt(),
    endedAt: timestamp({ withTimezone: true }),
    lastSeenAt: occurredAt(),
    platform: platform().notNull(),
    osVersion: text(),
    deviceBrand: text(),
    deviceModel: text(),
    deviceLocale: text(),
    isEmulator: boolean(),
    appVersion: text().notNull(),
    appBuild: text().notNull(),
    updateId: text(),
    runtimeVersion: text(),
    environment: text().notNull(),
    /** Client network context captured at the edge (ingest request headers). */
    clientIp: text(),
    clientCountry: text(),
    clientCity: text(),
  },
  (table) => [
    uniqueIndex('sessions_project_session_idx').on(table.projectId, table.sessionId),
    // Session list ordering with the keyset tiebreaker.
    index('sessions_project_started_idx').on(table.projectId, table.startedAt, table.id),
    index('sessions_open_idx').on(table.lastSeenAt).where(sql`${table.endedAt} is null`),
  ],
);

export const metrics = pgTable(
  'metrics',
  {
    id: bigserial({ mode: 'number' }).primaryKey(),
    ...telemetryContext(),
    name: text().notNull(),
    valueMs: doublePrecision().notNull(),
    routeName: text(),
    params: jsonb().$type<Record<string, unknown>>(),
  },
  (table) => [
    uniqueIndex('metrics_project_event_idx').on(table.projectId, table.eventId),
    index('metrics_project_name_ts_idx').on(table.projectId, table.name, table.timestamp),
    index('metrics_project_route_idx').on(
      table.projectId,
      table.routeName,
      table.name,
      table.timestamp,
    ),
  ],
);

export const requests = pgTable(
  'requests',
  {
    id: bigserial({ mode: 'number' }).primaryKey(),
    ...telemetryContext(),
    method: text().notNull(),
    host: text().notNull(),
    path: text().notNull(),
    statusCode: smallint().notNull(),
    durationMs: doublePrecision().notNull(),
    bytesReceived: integer(),
    bytesSent: integer(),
    timeToFirstByteMs: doublePrecision(),
    /** Transport failure kind when no response arrived: network error, timeout, aborted. */
    error: text(),
    /** The platform's failure message, e.g. "The request timed out." */
    errorMessage: text(),
    /** Full URL as called: real path and query, credential values redacted (SDK opt-in). */
    url: text(),
    /** `Content-Type` of the response. */
    contentType: text(),
    /** Redacted start of the response body (SDK opt-in: errors only, or every response). */
    responseBody: text(),
    routeName: text(),
    /** Connection type reported by the SDK's native layer: wifi, cellular... */
    networkType: text(),
    /** W3C trace id propagated by the SDK's `traceparent` header. */
    traceId: text(),
  },
  (table) => [
    uniqueIndex('requests_project_event_idx').on(table.projectId, table.eventId),
    index('requests_project_ts_idx').on(table.projectId, table.timestamp),
    index('requests_project_endpoint_idx').on(
      table.projectId,
      table.method,
      table.host,
      table.path,
    ),
  ],
);

export const logEvents = pgTable(
  'log_events',
  {
    id: bigserial({ mode: 'number' }).primaryKey(),
    ...telemetryContext(),
    name: text().notNull(),
    severity: text().notNull(),
    body: text(),
    displayName: text(),
    attributes: jsonb().$type<Record<string, unknown>>(),
  },
  (table) => [
    uniqueIndex('log_events_project_event_idx').on(table.projectId, table.eventId),
    index('log_events_project_name_ts_idx').on(table.projectId, table.name, table.timestamp),
    index('log_events_session_idx').on(table.projectId, table.sessionId),
  ],
);

/** Daily distinct endpoint templates, enforcing the cardinality cap. */
export const endpointTemplates = pgTable(
  'endpoint_templates',
  {
    projectId: uuid()
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    day: text().notNull(),
    endpoint: text().notNull(),
  },
  (table) => [uniqueIndex('endpoint_templates_idx').on(table.projectId, table.day, table.endpoint)],
);

export const sourceMaps = pgTable(
  'source_maps',
  {
    id: uuid().defaultRandom().primaryKey(),
    projectId: uuid()
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    platform: platform().notNull(),
    /** `update:<updateId>` or `build:<appVersion>+<build>`. */
    bundleKey: text().notNull(),
    fileName: text().notNull(),
    content: bytea().notNull(),
    sizeBytes: integer().notNull(),
    uploadedAt: createdAt(),
  },
  (table) => [
    uniqueIndex('source_maps_bundle_idx').on(table.projectId, table.platform, table.bundleKey),
  ],
);

/**
 * First-run claim: a single row, written atomically by whichever account
 * creates the workspace first, so two concurrent setups cannot both win.
 */
export const workspaceClaim = pgTable(
  'workspace_claim',
  {
    id: smallint().primaryKey().default(1),
    email: text().notNull(),
    claimedAt: createdAt(),
  },
  (table) => [check('workspace_claim_singleton', sql`${table.id} = 1`)],
);

/**
 * Telemetry items accepted per organization and UTC month, for the plan
 * quota (src/server/ingest/quota.ts) and the Billing page.
 */
export const usageCounters = pgTable(
  'usage_counters',
  {
    organizationId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    /** First day of the UTC month. */
    period: date({ mode: 'string' }).notNull(),
    items: bigint({ mode: 'number' }).default(0).notNull(),
  },
  (table) => [primaryKey({ columns: [table.organizationId, table.period] })],
);

/**
 * Stripe webhook ids already applied. The primary key makes delivery
 * idempotent: a replay inserts nothing and the handler returns early. Rows are
 * pruned with the other usage data by the retention job.
 */
export const stripeEvents = pgTable('stripe_events', {
  id: text().primaryKey(),
  type: text().notNull(),
  processedAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
});

/**
 * Cards (Stripe fingerprints, the same for one card number across customers)
 * that already started a free trial, so new accounts or workspaces cannot
 * farm trials with one card. The row outlives its workspace on purpose.
 */
export const trialCards = pgTable('trial_cards', {
  fingerprint: text().primaryKey(),
  organizationId: text().references(() => organization.id, { onDelete: 'set null' }),
  createdAt: timestamp({ withTimezone: true }).defaultNow().notNull(),
});

/**
 * Fixed-window counters for abuse limits that must hold across serverless
 * instances (sign-up attempts per IP). See src/server/db/rate-limit.ts.
 */
export const rateLimits = pgTable('rate_limits', {
  key: text().primaryKey(),
  count: integer().notNull(),
  windowStart: timestamp({ withTimezone: true }).notNull(),
});

/** Threshold alerts per project, evaluated at ingest with a 60 s throttle. */
export const alertRules = pgTable(
  'alert_rules',
  {
    id: uuid().defaultRandom().primaryKey(),
    projectId: uuid()
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    metric: alertMetric().notNull(),
    window: alertWindow().notNull(),
    /** crash_free_rate fires below, api_error_rate and startup_p75 above. */
    threshold: doublePrecision().notNull(),
    createdAt: createdAt(),
    /** null until first evaluation, then 'firing' or 'ok'. */
    lastStatus: text(),
    lastFiredAt: timestamp({ withTimezone: true }),
    lastCheckedAt: timestamp({ withTimezone: true }),
    /** Last 'fired' notification sent for this rule: a flapping metric waits out a cooldown. */
    lastNotifiedAt: timestamp({ withTimezone: true }),
  },
  (table) => [index('alert_rules_project_idx').on(table.projectId)],
);

/** One step of a journey: a screen (route name) or an event (logEvent name). */
export interface JourneyStep {
  kind: 'screen' | 'event';
  name: string;
}

/**
 * A critical flow the team watches (signup, KYC, checkout): ordered screens
 * and events. The Journeys page computes, per step, how many sessions got
 * there and why the others left (src/features/journeys).
 */
export const journeys = pgTable(
  'journeys',
  {
    id: uuid().defaultRandom().primaryKey(),
    projectId: uuid()
      .notNull()
      .references(() => projects.id, { onDelete: 'cascade' }),
    name: text().notNull(),
    steps: jsonb().$type<JourneyStep[]>().notNull(),
    createdBy: text().references(() => user.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (table) => [index('journeys_project_idx').on(table.projectId, table.createdAt)],
);

export const notificationChannelKind = pgEnum('notification_channel_kind', [
  'email',
  'slack',
  'webhook',
  'pagerduty',
]);

/**
 * Where a workspace's alerts are delivered (owner-managed). Secrets (Slack and
 * webhook URLs, PagerDuty routing keys, webhook signing secrets) are sealed
 * with AES-256-GCM (src/server/crypto/secret-box.ts) and never leave the
 * server; `targetHint` is the masked form shown in Settings.
 */
export const notificationChannels = pgTable(
  'notification_channels',
  {
    id: uuid().defaultRandom().primaryKey(),
    organizationId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    kind: notificationChannelKind().notNull(),
    name: text().notNull(),
    /** Email channels: the workspace members (user ids) who receive alerts. */
    recipientUserIds: text().array().notNull().default(sql`'{}'::text[]`),
    /** Sealed Slack URL, webhook URL or PagerDuty routing key. */
    sealedTarget: text(),
    /** Sealed HMAC secret that signs webhook bodies. */
    sealedSigningSecret: text(),
    targetHint: text(),
    createdBy: text().references(() => user.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    lastDeliveryAt: timestamp({ withTimezone: true }),
    lastDeliveryOk: boolean(),
    /** Short, secret-free reason of the last failure. */
    lastDeliveryError: text(),
  },
  (table) => [index('notification_channels_org_idx').on(table.organizationId)],
);

/** One row per delivery attempt, kept 30 days by the retention purge. */
export const notificationDeliveries = pgTable(
  'notification_deliveries',
  {
    id: bigserial({ mode: 'number' }).primaryKey(),
    channelId: uuid()
      .notNull()
      .references(() => notificationChannels.id, { onDelete: 'cascade' }),
    /** 'alert.fired', 'alert.resolved' or 'test'. */
    event: text().notNull(),
    ruleId: uuid().references(() => alertRules.id, { onDelete: 'set null' }),
    ok: boolean().notNull(),
    statusCode: integer(),
    error: text(),
    createdAt: createdAt(),
  },
  (table) => [
    index('notification_deliveries_channel_idx').on(table.channelId, table.createdAt),
    index('notification_deliveries_created_idx').on(table.createdAt),
  ],
);

/**
 * Append-only audit log of security and configuration actions (spec 1.3).
 * `actorId` and `actorEmail` are denormalized on purpose: entries survive
 * account deletion and show the email that was in use at the time. No secrets,
 * tokens or telemetry data are recorded.
 */
export const auditLog = pgTable(
  'audit_log',
  {
    id: bigserial({ mode: 'number' }).primaryKey(),
    organizationId: text()
      .notNull()
      .references(() => organization.id, { onDelete: 'cascade' }),
    /** Actor user id at the time; null for sign-in attempts of unknown addresses. */
    actorId: text(),
    actorEmail: text().notNull(),
    action: text().notNull(),
    /** What the action was about: a member email, project name, channel name. */
    target: text(),
    ip: text(),
    createdAt: createdAt(),
  },
  (table) => [
    // Newest first; (createdAt, id) is the keyset cursor.
    index('audit_log_org_created_idx').on(table.organizationId, table.createdAt, table.id),
    // Filter by person.
    index('audit_log_org_actor_idx').on(
      table.organizationId,
      table.actorId,
      table.createdAt,
      table.id,
    ),
    // Filter by action.
    index('audit_log_org_action_idx').on(
      table.organizationId,
      table.action,
      table.createdAt,
      table.id,
    ),
  ],
);
