import 'server-only';

import { createHmac, randomUUID } from 'node:crypto';
import { and, eq, inArray } from 'drizzle-orm';
import type { Database } from '@/db/client';
import {
  alertRules,
  member,
  notificationChannels,
  notificationDeliveries,
  organization,
  projects,
  user,
} from '@/db/schema';
import { alertEmail } from '@/lib/auth/emails';
import { sendEmail } from '@/lib/auth/mailer';
import type { AlertTransition } from '@/server/alerts/evaluate';
import { open } from '@/server/crypto/secret-box';
import {
  type AlertNotice,
  PAGERDUTY_EVENTS_URL,
  pagerDutyBody,
  slackBody,
  subject,
  summarize,
  webhookBody,
} from './messages';
import { DeliveryError, postJson, type Transport } from './outbound';

type ChannelRow = typeof notificationChannels.$inferSelect;

/** A rule that keeps flipping notifies "fired" at most once per cooldown. */
export const FIRED_COOLDOWN_MS = 15 * 60_000;

export interface DeliveryResult {
  ok: boolean;
  statusCode?: number;
  error?: string;
}

export interface DeliveryOptions {
  transport?: Transport;
  /** Email sender; tests substitute a recorder. */
  mail?: typeof sendEmail;
  now?: Date;
}

/** Opens a sealed secret; an unreadable one (rotated auth secret) is a channel problem. */
function unseal(value: string): string {
  try {
    return open(value);
  } catch {
    throw new DeliveryError('The stored secret can no longer be read; add the channel again');
  }
}

function dashboardUrl(path: string): string {
  const origin = (process.env.BETTER_AUTH_URL ?? 'http://localhost:3000').replace(/\/+$/, '');
  return `${origin}${path}`;
}

async function expectAccepted(promise: Promise<{ statusCode: number }>): Promise<DeliveryResult> {
  const { statusCode } = await promise;
  if (statusCode >= 200 && statusCode < 300) return { ok: true, statusCode };
  throw new DeliveryError(`The endpoint answered HTTP ${statusCode}`, statusCode);
}

/** Sends one notice through one channel. Never throws: failures come back as results. */
async function deliver(
  db: Database,
  channel: ChannelRow,
  notice: AlertNotice,
  options: DeliveryOptions,
): Promise<DeliveryResult> {
  const transport = options.transport ?? postJson;
  try {
    switch (channel.kind) {
      case 'email': {
        const recipients = await db
          .select({ email: user.email })
          .from(member)
          .innerJoin(user, eq(user.id, member.userId))
          .where(
            and(
              eq(member.organizationId, channel.organizationId),
              inArray(
                member.userId,
                channel.recipientUserIds.length ? channel.recipientUserIds : [''],
              ),
            ),
          );
        if (recipients.length === 0) {
          throw new DeliveryError('None of the recipients is still a member of the workspace');
        }
        const content = alertEmail(subject(notice), summarize(notice), notice.url);
        const send = options.mail ?? sendEmail;
        try {
          for (const recipient of recipients) await send({ to: recipient.email, ...content });
        } catch {
          throw new DeliveryError('The email could not be sent');
        }
        return { ok: true };
      }
      case 'slack': {
        if (!channel.sealedTarget) throw new DeliveryError('The channel has no Slack URL');
        return await expectAccepted(transport(unseal(channel.sealedTarget), slackBody(notice), {}));
      }
      case 'webhook': {
        if (!channel.sealedTarget || !channel.sealedSigningSecret) {
          throw new DeliveryError('The channel has no URL or signing secret');
        }
        const body = webhookBody(notice);
        const timestamp = Math.floor((options.now ?? new Date()).getTime() / 1000);
        const signature = createHmac('sha256', unseal(channel.sealedSigningSecret))
          .update(`${timestamp}.${body}`)
          .digest('hex');
        return await expectAccepted(
          transport(unseal(channel.sealedTarget), body, {
            'x-mobs-event': notice.event,
            'x-mobs-delivery': notice.id,
            'x-mobs-signature': `t=${timestamp},v1=${signature}`,
          }),
        );
      }
      case 'pagerduty': {
        if (!channel.sealedTarget) throw new DeliveryError('The channel has no routing key');
        const key = unseal(channel.sealedTarget);
        const action = notice.event === 'alert.resolved' ? 'resolve' : 'trigger';
        const result = await expectAccepted(
          transport(PAGERDUTY_EVENTS_URL, pagerDutyBody(notice, key, action), {}),
        );
        // A test opens an incident only to close it straight away.
        if (notice.event === 'test') {
          await expectAccepted(
            transport(PAGERDUTY_EVENTS_URL, pagerDutyBody(notice, key, 'resolve'), {}),
          );
        }
        return result;
      }
    }
  } catch (error) {
    const message = error instanceof DeliveryError ? error.message : 'Delivery failed';
    if (!(error instanceof DeliveryError)) {
      console.error(`[notifications] ${channel.kind} delivery failed`, (error as Error)?.name);
    }
    return {
      ok: false,
      error: message,
      ...(error instanceof DeliveryError && error.statusCode
        ? { statusCode: error.statusCode }
        : {}),
    };
  }
}

async function deliverAndRecord(
  db: Database,
  channel: ChannelRow,
  notice: AlertNotice,
  options: DeliveryOptions,
): Promise<DeliveryResult> {
  const result = await deliver(db, channel, notice, options);
  const at = options.now ?? new Date();
  await db.insert(notificationDeliveries).values({
    channelId: channel.id,
    event: notice.event,
    ruleId: notice.rule?.id ?? null,
    ok: result.ok,
    statusCode: result.statusCode ?? null,
    error: result.error ?? null,
    createdAt: at,
  });
  await db
    .update(notificationChannels)
    .set({
      lastDeliveryAt: at,
      lastDeliveryOk: result.ok,
      lastDeliveryError: result.ok ? null : (result.error ?? null),
    })
    .where(eq(notificationChannels.id, channel.id));
  return result;
}

/**
 * Sends the alert transitions of one project to every channel of its
 * workspace. Called after the ingest response, so it must never throw.
 */
export async function notifyAlertTransitions(
  db: Database,
  projectId: string,
  transitions: AlertTransition[],
  options: DeliveryOptions = {},
): Promise<void> {
  if (transitions.length === 0) return;
  try {
    const now = options.now ?? new Date();
    const [scope] = await db
      .select({
        projectName: projects.name,
        organizationId: projects.organizationId,
        workspaceName: organization.name,
      })
      .from(projects)
      .innerJoin(organization, eq(organization.id, projects.organizationId))
      .where(eq(projects.id, projectId))
      .limit(1);
    if (!scope) return;
    const channels = await db
      .select()
      .from(notificationChannels)
      .where(eq(notificationChannels.organizationId, scope.organizationId));
    if (channels.length === 0) return;

    for (const transition of transitions) {
      if (
        transition.event === 'alert.fired' &&
        transition.lastNotifiedAt &&
        now.getTime() - transition.lastNotifiedAt.getTime() < FIRED_COOLDOWN_MS
      ) {
        continue;
      }
      const notice: AlertNotice = {
        id: randomUUID(),
        event: transition.event,
        at: now,
        workspace: { id: scope.organizationId, name: scope.workspaceName },
        project: { id: projectId, name: scope.projectName },
        rule: {
          id: transition.ruleId,
          metric: transition.metric,
          window: transition.window,
          threshold: transition.threshold,
        },
        value: transition.value,
        url: dashboardUrl('/overview'),
      };
      await Promise.all(
        channels.map((channel) => deliverAndRecord(db, channel, notice, { ...options, now })),
      );
      if (transition.event === 'alert.fired') {
        await db
          .update(alertRules)
          .set({ lastNotifiedAt: now })
          .where(eq(alertRules.id, transition.ruleId));
      }
    }
  } catch (error) {
    console.error('[notifications] alert delivery aborted', (error as Error)?.name);
  }
}

/** "Send test" from Settings: one test notice through one channel of the workspace. */
export async function sendTestNotification(
  db: Database,
  organizationId: string,
  channelId: string,
  options: DeliveryOptions = {},
): Promise<DeliveryResult | null> {
  const [row] = await db
    .select({ channel: notificationChannels, workspaceName: organization.name })
    .from(notificationChannels)
    .innerJoin(organization, eq(organization.id, notificationChannels.organizationId))
    .where(
      and(
        eq(notificationChannels.id, channelId),
        eq(notificationChannels.organizationId, organizationId),
      ),
    )
    .limit(1);
  if (!row) return null;
  const notice: AlertNotice = {
    id: randomUUID(),
    event: 'test',
    at: options.now ?? new Date(),
    workspace: { id: organizationId, name: row.workspaceName },
    project: null,
    rule: null,
    value: null,
    url: dashboardUrl('/settings/notifications'),
  };
  return deliverAndRecord(db, row.channel, notice, options);
}
