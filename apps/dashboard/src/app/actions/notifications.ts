'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { getDb } from '@/db/client';
import { recordAudit } from '@/features/audit/service';
import {
  ChannelLimitError,
  createChannel,
  deleteChannel,
  MAX_CHANNELS,
} from '@/features/notifications/service';
import { getOrgContext } from '@/features/projects/access';
import { getCurrentUser } from '@/lib/auth/session';
import { getEntitlements } from '@/lib/billing/entitlements';
import { clientIp } from '@/lib/request-origin';
import { consumeRateLimit } from '@/server/db/rate-limit';
import { CHANNEL_KINDS, ChannelInputError } from '@/server/notifications/channels';
import { sendTestNotification } from '@/server/notifications/deliver';

export interface ChannelFormState {
  error?: string;
  /** Set after a successful creation; the signing secret is shown once. */
  created?: { name: string; signingSecret: string | null };
}

export interface ChannelTestState {
  ok?: boolean;
  message?: string;
}

const createSchema = z.object({
  kind: z.enum(CHANNEL_KINDS as [string, ...string[]]),
  name: z.string().max(200),
  target: z.string().max(2048).optional(),
  recipientUserIds: z.array(z.string().max(100)).max(100),
});

/** Owner of a workspace whose plan includes alerts (self-hosted always does). */
async function ownerWithAlerts() {
  const context = await getOrgContext();
  if (context?.role !== 'owner')
    return { context: null, reason: 'Only owners can manage alert notifications.' };
  const { limits } = await getEntitlements(context.organizationId);
  if (limits.alertRules === 0) {
    return {
      context: null,
      reason: 'Alert notifications come with the Starter and Enterprise plans.',
    };
  }
  return { context, reason: null };
}

export async function createChannelAction(
  _state: ChannelFormState,
  formData: FormData,
): Promise<ChannelFormState> {
  const { context, reason } = await ownerWithAlerts();
  if (!context) return { error: reason ?? 'Not allowed.' };

  const parsed = createSchema.safeParse({
    kind: formData.get('kind'),
    name: formData.get('name') ?? '',
    target: formData.get('target') ?? undefined,
    recipientUserIds: formData.getAll('recipientUserIds').map(String),
  });
  if (!parsed.success) return { error: 'Check the channel details and try again.' };

  try {
    const { revealOnce } = await createChannel(context.organizationId, context.userId, {
      kind: parsed.data.kind as (typeof CHANNEL_KINDS)[number],
      name: parsed.data.name,
      target: parsed.data.target,
      recipientUserIds: parsed.data.recipientUserIds,
    });
    const actor = await getCurrentUser();
    await recordAudit(getDb(), {
      organizationId: context.organizationId,
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'channel.created',
      target: parsed.data.name.trim(),
      ip: await clientIp(),
    });
    revalidatePath('/settings', 'layout');
    return { created: { name: parsed.data.name.trim(), signingSecret: revealOnce } };
  } catch (error) {
    if (error instanceof ChannelInputError) return { error: error.message };
    if (error instanceof ChannelLimitError) {
      return { error: `A workspace can have up to ${MAX_CHANNELS} notification channels.` };
    }
    throw error;
  }
}

export async function deleteChannelAction(formData: FormData): Promise<void> {
  const channelId = z.uuid().safeParse(formData.get('channelId'));
  if (!channelId.success) return;
  const context = await getOrgContext();
  if (context?.role !== 'owner') return;
  const deleted = await deleteChannel(context.organizationId, channelId.data);
  if (deleted) {
    const actor = await getCurrentUser();
    await recordAudit(getDb(), {
      organizationId: context.organizationId,
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'channel.deleted',
      target: deleted.name,
      ip: await clientIp(),
    });
  }
  revalidatePath('/settings', 'layout');
}

/** Sends a test notice; at most 10 tests per workspace every 10 minutes. */
export async function testChannelAction(
  _state: ChannelTestState,
  formData: FormData,
): Promise<ChannelTestState> {
  const channelId = z.uuid().safeParse(formData.get('channelId'));
  if (!channelId.success) return { ok: false, message: 'Unknown channel.' };
  const { context, reason } = await ownerWithAlerts();
  if (!context) return { ok: false, message: reason ?? 'Not allowed.' };

  const db = getDb();
  const allowed = await consumeRateLimit(db, `notify-test:${context.organizationId}`, 10, 600);
  if (!allowed) return { ok: false, message: 'Too many tests. Try again in a few minutes.' };

  const result = await sendTestNotification(db, context.organizationId, channelId.data);
  if (result) {
    const actor = await getCurrentUser();
    await recordAudit(db, {
      organizationId: context.organizationId,
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'channel.tested',
      ip: await clientIp(),
    });
  }
  revalidatePath('/settings', 'layout');
  if (!result) return { ok: false, message: 'Unknown channel.' };
  return result.ok
    ? { ok: true, message: 'Test sent. Check the channel.' }
    : { ok: false, message: result.error ?? 'Delivery failed.' };
}
