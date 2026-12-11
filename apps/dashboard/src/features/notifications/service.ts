import 'server-only';

import { and, asc, eq, sql } from 'drizzle-orm';
import type { Database } from '@/db/client';
import { getDb } from '@/db/client';
import { member, notificationChannels, user } from '@/db/schema';
import {
  type ChannelKind,
  type PreparedChannel,
  prepareChannel,
} from '@/server/notifications/channels';

/** Channels per workspace: bounds the fan-out of one alert. */
export const MAX_CHANNELS = 20;

/** A channel as Settings shows it: no secret, only the masked hint. */
export interface ChannelView {
  id: string;
  kind: ChannelKind;
  name: string;
  targetHint: string | null;
  recipients: string[];
  createdAt: Date;
  lastDeliveryAt: Date | null;
  lastDeliveryOk: boolean | null;
  lastDeliveryError: string | null;
}

export interface WorkspaceMember {
  userId: string;
  name: string;
  email: string;
}

export async function listWorkspaceMembers(
  organizationId: string,
  db: Database = getDb(),
): Promise<WorkspaceMember[]> {
  return db
    .select({ userId: user.id, name: user.name, email: user.email })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .where(eq(member.organizationId, organizationId))
    .orderBy(asc(user.name));
}

export async function listChannels(
  organizationId: string,
  db: Database = getDb(),
): Promise<ChannelView[]> {
  const [rows, members] = await Promise.all([
    db
      .select({
        id: notificationChannels.id,
        kind: notificationChannels.kind,
        name: notificationChannels.name,
        targetHint: notificationChannels.targetHint,
        recipientUserIds: notificationChannels.recipientUserIds,
        createdAt: notificationChannels.createdAt,
        lastDeliveryAt: notificationChannels.lastDeliveryAt,
        lastDeliveryOk: notificationChannels.lastDeliveryOk,
        lastDeliveryError: notificationChannels.lastDeliveryError,
      })
      .from(notificationChannels)
      .where(eq(notificationChannels.organizationId, organizationId))
      .orderBy(asc(notificationChannels.createdAt)),
    listWorkspaceMembers(organizationId, db),
  ]);
  const names = new Map(members.map((entry) => [entry.userId, entry.name || entry.email]));
  return rows.map(({ recipientUserIds, ...row }) => ({
    ...row,
    kind: row.kind as ChannelKind,
    recipients: recipientUserIds.flatMap((id) => names.get(id) ?? []),
  }));
}

export class ChannelLimitError extends Error {}

/**
 * Validates, seals and stores a channel for the workspace. Returns the
 * webhook signing secret in clear (once) when there is one.
 */
export async function createChannel(
  organizationId: string,
  createdBy: string,
  input: { kind: ChannelKind; name: string; target?: string; recipientUserIds?: string[] },
  db: Database = getDb(),
): Promise<{ id: string; revealOnce: string | null }> {
  const members = await listWorkspaceMembers(organizationId, db);
  const prepared: PreparedChannel = prepareChannel(
    input,
    new Set(members.map((entry) => entry.userId)),
  );
  return db.transaction(async (tx) => {
    // Serialise creations per workspace so the count check holds.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`channels:${organizationId}`}))`);
    const [{ count } = { count: 0 }] = await tx
      .select({ count: sql<number>`count(*)::int` })
      .from(notificationChannels)
      .where(eq(notificationChannels.organizationId, organizationId));
    if (count >= MAX_CHANNELS) throw new ChannelLimitError();
    const [row] = await tx
      .insert(notificationChannels)
      .values({
        organizationId,
        kind: prepared.kind,
        name: prepared.name,
        recipientUserIds: prepared.recipientUserIds,
        sealedTarget: prepared.sealedTarget,
        sealedSigningSecret: prepared.sealedSigningSecret,
        targetHint: prepared.targetHint,
        createdBy,
      })
      .returning({ id: notificationChannels.id });
    if (!row) throw new Error('channel not created');
    return { id: row.id, revealOnce: prepared.revealOnce };
  });
}

/** Removes a channel of the workspace; false when it is not the workspace's. */
export async function deleteChannel(
  organizationId: string,
  channelId: string,
  db: Database = getDb(),
): Promise<{ name: string } | null> {
  const [row] = await db
    .delete(notificationChannels)
    .where(
      and(
        eq(notificationChannels.id, channelId),
        eq(notificationChannels.organizationId, organizationId),
      ),
    )
    .returning({ name: notificationChannels.name });
  return row ?? null;
}
