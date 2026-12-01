import { createHmac, randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  alertRules,
  member,
  notificationChannels,
  notificationDeliveries,
  projects,
  user,
} from '@/db/schema';
import { ChannelLimitError, createChannel, MAX_CHANNELS } from '@/features/notifications/service';
import type { EmailMessage } from '@/lib/auth/mailer';
import type { AlertTransition } from '@/server/alerts/evaluate';
import { createTestProject, db, resetDatabase, type TestProject } from '../../../test/fixtures';
import { ChannelInputError } from './channels';
import { FIRED_COOLDOWN_MS, notifyAlertTransitions, sendTestNotification } from './deliver';
import type { Transport } from './outbound';

let shop: TestProject;
let ownerId: string;
const NOW = new Date('2026-12-01T10:00:00Z');
const SLACK = 'https://hooks.slack.com/services/T000/B000/abcdefSECRET';
const PD_KEY = `${'a'.repeat(31)}Z`;

interface Sent {
  url: string;
  body: string;
  headers: Record<string, string>;
}

function recorder(statusCode = 202): { transport: Transport; sent: Sent[] } {
  const sent: Sent[] = [];
  return {
    sent,
    transport: async (url, body, headers) => {
      sent.push({ url, body, headers });
      return { statusCode };
    },
  };
}

async function addMember(organizationId: string, email: string): Promise<string> {
  const id = randomUUID();
  await db
    .insert(user)
    .values({ id, name: email.split('@')[0] ?? email, email, emailVerified: true });
  await db.insert(member).values({
    id: randomUUID(),
    organizationId,
    userId: id,
    role: 'member',
    createdAt: new Date(),
  });
  return id;
}

async function addRule(): Promise<string> {
  const [rule] = await db
    .insert(alertRules)
    .values({ projectId: shop.projectId, metric: 'crash_free_rate', window: '1h', threshold: 0.99 })
    .returning({ id: alertRules.id });
  return rule?.id ?? '';
}

function fired(ruleId: string, lastNotifiedAt: Date | null = null): AlertTransition {
  return {
    event: 'alert.fired',
    ruleId,
    metric: 'crash_free_rate',
    window: '1h',
    threshold: 0.99,
    value: 0.972,
    lastNotifiedAt,
  };
}

beforeEach(async () => {
  await resetDatabase();
  shop = await createTestProject('Shop');
  ownerId = await addMember(shop.organizationId, 'owner@shop.test');
});

describe('creating channels', () => {
  it('seals secrets and keeps only a masked hint', async () => {
    await createChannel(shop.organizationId, ownerId, {
      kind: 'slack',
      name: 'Ops',
      target: SLACK,
    });
    const [row] = await db.select().from(notificationChannels);
    expect(row?.sealedTarget).toBeTruthy();
    expect(row?.sealedTarget).not.toContain('SECRET');
    expect(row?.targetHint).toBe('hooks.slack.com/...CRET');
  });

  it('reveals the webhook signing secret once and stores it sealed', async () => {
    const { revealOnce } = await createChannel(shop.organizationId, ownerId, {
      kind: 'webhook',
      name: 'Hook',
      target: 'https://hooks.example.com/alerts',
    });
    expect(revealOnce).toMatch(/^whsec_/);
    const [row] = await db.select().from(notificationChannels);
    expect(row?.sealedSigningSecret).not.toContain(revealOnce ?? '-');
    expect(row?.targetHint).toBe('https://hooks.example.com/...');
  });

  it.each([
    [
      { kind: 'slack' as const, target: 'https://evil.example.com/services/x' },
      'Slack incoming webhook',
    ],
    [{ kind: 'webhook' as const, target: 'https://169.254.169.254/latest' }, 'private network'],
    [{ kind: 'webhook' as const, target: 'http://hooks.example.com/x' }, 'https://'],
    [{ kind: 'pagerduty' as const, target: 'short' }, '32-character'],
  ])('refuses invalid targets (%o)', async (input, message) => {
    await expect(
      createChannel(shop.organizationId, ownerId, { ...input, name: 'Bad' }),
    ).rejects.toThrow(message);
  });

  it('keeps email recipients to members of the workspace', async () => {
    const other = await createTestProject('Other');
    const outsider = await addMember(other.organizationId, 'outsider@other.test');
    await expect(
      createChannel(shop.organizationId, ownerId, {
        kind: 'email',
        name: 'Mail',
        recipientUserIds: [outsider],
      }),
    ).rejects.toBeInstanceOf(ChannelInputError);
    await createChannel(shop.organizationId, ownerId, {
      kind: 'email',
      name: 'Mail',
      recipientUserIds: [outsider, ownerId],
    });
    const [row] = await db.select().from(notificationChannels);
    expect(row?.recipientUserIds).toEqual([ownerId]);
  });

  it(`stops at ${MAX_CHANNELS} channels per workspace`, async () => {
    for (let index = 0; index < MAX_CHANNELS; index++) {
      await createChannel(shop.organizationId, ownerId, {
        kind: 'slack',
        name: `S${index}`,
        target: SLACK,
      });
    }
    await expect(
      createChannel(shop.organizationId, ownerId, {
        kind: 'slack',
        name: 'One more',
        target: SLACK,
      }),
    ).rejects.toBeInstanceOf(ChannelLimitError);
  });
});

describe('delivering alert transitions', () => {
  it('signs webhook bodies, records the delivery and starts the cooldown', async () => {
    const ruleId = await addRule();
    const { revealOnce } = await createChannel(shop.organizationId, ownerId, {
      kind: 'webhook',
      name: 'Hook',
      target: 'https://hooks.example.com/alerts',
    });
    const { transport, sent } = recorder();

    await notifyAlertTransitions(db, shop.projectId, [fired(ruleId)], { transport, now: NOW });

    expect(sent).toHaveLength(1);
    const [delivery] = sent;
    const body = JSON.parse(delivery?.body ?? '{}');
    expect(body).toMatchObject({
      type: 'alert.fired',
      project: { id: shop.projectId, name: 'Shop' },
      rule: { id: ruleId, metric: 'crash_free_rate', threshold: 0.99 },
      value: 0.972,
    });
    expect(body.summary).toBe(
      'Shop: Crash-free sessions is 97.20% over the last hour, below the 99.00% threshold.',
    );
    const match = /^t=(\d+),v1=([0-9a-f]{64})$/.exec(delivery?.headers['x-mobs-signature'] ?? '');
    expect(match).not.toBeNull();
    const expected = createHmac('sha256', revealOnce ?? '')
      .update(`${match?.[1]}.${delivery?.body}`)
      .digest('hex');
    expect(match?.[2]).toBe(expected);

    const [log] = await db.select().from(notificationDeliveries);
    expect(log).toMatchObject({ event: 'alert.fired', ruleId, ok: true, statusCode: 202 });
    const [rule] = await db.select().from(alertRules).where(eq(alertRules.id, ruleId));
    expect(rule?.lastNotifiedAt?.toISOString()).toBe(NOW.toISOString());
  });

  it('skips a repeat "fired" inside the cooldown but always sends "resolved"', async () => {
    const ruleId = await addRule();
    await createChannel(shop.organizationId, ownerId, {
      kind: 'slack',
      name: 'Ops',
      target: SLACK,
    });
    const { transport, sent } = recorder(200);
    const recently = new Date(NOW.getTime() - FIRED_COOLDOWN_MS / 2);

    await notifyAlertTransitions(db, shop.projectId, [fired(ruleId, recently)], {
      transport,
      now: NOW,
    });
    expect(sent).toHaveLength(0);

    await notifyAlertTransitions(
      db,
      shop.projectId,
      [{ ...fired(ruleId, recently), event: 'alert.resolved', value: 0.995 }],
      { transport, now: NOW },
    );
    expect(sent).toHaveLength(1);
    expect(sent[0]?.url).toBe(SLACK);
    expect(JSON.parse(sent[0]?.body ?? '{}').text).toContain('back to 99.50%');
  });

  it('escapes Slack markup in names coming from users', async () => {
    const ruleId = await addRule();
    await db
      .update(projects)
      .set({ name: '<!channel> & co' })
      .where(eq(projects.id, shop.projectId));
    await createChannel(shop.organizationId, ownerId, {
      kind: 'slack',
      name: 'Ops',
      target: SLACK,
    });
    const { transport, sent } = recorder(200);
    await notifyAlertTransitions(db, shop.projectId, [fired(ruleId)], { transport, now: NOW });
    const text = JSON.parse(sent[0]?.body ?? '{}').text as string;
    expect(text).toContain('&lt;!channel&gt; &amp; co');
    expect(text).not.toContain('<!channel>');
  });

  it('opens and resolves one PagerDuty incident per rule', async () => {
    const ruleId = await addRule();
    await createChannel(shop.organizationId, ownerId, {
      kind: 'pagerduty',
      name: 'PD',
      target: PD_KEY,
    });
    const { transport, sent } = recorder();

    await notifyAlertTransitions(db, shop.projectId, [fired(ruleId)], { transport, now: NOW });
    await notifyAlertTransitions(
      db,
      shop.projectId,
      [{ ...fired(ruleId), event: 'alert.resolved', value: 0.995 }],
      { transport, now: NOW },
    );

    const [trigger, resolve] = sent.map((entry) => JSON.parse(entry.body));
    expect(sent.every((entry) => entry.url === 'https://events.pagerduty.com/v2/enqueue')).toBe(
      true,
    );
    expect(trigger).toMatchObject({
      routing_key: PD_KEY,
      event_action: 'trigger',
      dedup_key: `mobs-rule-${ruleId}`,
      payload: { severity: 'critical', source: 'Shop' },
    });
    expect(resolve).toEqual({
      routing_key: PD_KEY,
      event_action: 'resolve',
      dedup_key: `mobs-rule-${ruleId}`,
    });
  });

  it('records a failed delivery without throwing', async () => {
    const ruleId = await addRule();
    await createChannel(shop.organizationId, ownerId, {
      kind: 'slack',
      name: 'Ops',
      target: SLACK,
    });
    const { transport } = recorder(500);
    await notifyAlertTransitions(db, shop.projectId, [fired(ruleId)], { transport, now: NOW });

    const [channel] = await db.select().from(notificationChannels);
    expect(channel).toMatchObject({
      lastDeliveryOk: false,
      lastDeliveryError: 'The endpoint answered HTTP 500',
    });
    const [log] = await db.select().from(notificationDeliveries);
    expect(log).toMatchObject({ ok: false, statusCode: 500 });
  });

  it('emails only recipients who are still members', async () => {
    const ruleId = await addRule();
    const leaver = await addMember(shop.organizationId, 'leaver@shop.test');
    await createChannel(shop.organizationId, ownerId, {
      kind: 'email',
      name: 'Mail',
      recipientUserIds: [ownerId, leaver],
    });
    await db.delete(member).where(eq(member.userId, leaver));
    const mails: EmailMessage[] = [];
    await notifyAlertTransitions(db, shop.projectId, [fired(ruleId)], {
      mail: async (message) => {
        mails.push(message);
      },
      now: NOW,
    });
    expect(mails.map((mail) => mail.to)).toEqual(['owner@shop.test']);
    expect(mails[0]?.subject).toBe('[Firing] Shop: Crash-free sessions');
  });
});

describe('test notifications', () => {
  it('sends a test through a channel of the workspace only', async () => {
    const other = await createTestProject('Other');
    const { id } = await createChannel(shop.organizationId, ownerId, {
      kind: 'slack',
      name: 'Ops',
      target: SLACK,
    });
    const { transport, sent } = recorder(200);

    expect(await sendTestNotification(db, other.organizationId, id, { transport })).toBeNull();
    expect(sent).toHaveLength(0);

    const result = await sendTestNotification(db, shop.organizationId, id, { transport });
    expect(result).toMatchObject({ ok: true, statusCode: 200 });
    expect(JSON.parse(sent[0]?.body ?? '{}').text).toContain('Test');
  });
});
