import { HealthBadge, Panel } from '@/components/ui';
import { formatDateTime } from '@/features/telemetry/format';
import { CHANNEL_LABELS } from '@/server/notifications/channels';
import { AddChannelForm, ChannelActions } from './channel-forms';
import type { ChannelView, WorkspaceMember } from './service';

/**
 * Where firing and resolved alerts are delivered. Owners add, test and
 * remove channels; everyone else sees the list. Secrets never reach the
 * page: only masked hints.
 */
export function NotificationsPanel({
  channels,
  members,
  canManage,
  included,
}: {
  channels: ChannelView[];
  members: WorkspaceMember[];
  canManage: boolean;
  /** False when the plan has no alerts. */
  included: boolean;
}) {
  return (
    <Panel
      id="notifications"
      title="Alert notifications"
      description="Every channel receives each alert of the workspace when it fires and when it resolves."
    >
      {channels.length === 0 ? (
        <p className="px-5 pt-3 pb-4 text-sm text-ink-2">
          No channels yet. Alerts only show on the Overview until you add one.
        </p>
      ) : (
        <ul className="mt-3 border-t border-line">
          {channels.map((channel) => (
            <li
              key={channel.id}
              className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-3 last:border-b-0"
            >
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-medium text-ink">{channel.name}</span>
                  <span className="rounded-full border border-line px-2 py-0.5 text-2xs text-ink-3">
                    {CHANNEL_LABELS[channel.kind]}
                  </span>
                </p>
                <p className="mt-0.5 text-xs text-ink-3 wrap-anywhere">
                  {channel.kind === 'email'
                    ? channel.recipients.join(', ') || 'No recipients left in the workspace'
                    : channel.targetHint}
                </p>
                <p className="mt-1.5">
                  {channel.lastDeliveryAt === null ? (
                    <span className="text-2xs text-ink-3">Nothing sent yet</span>
                  ) : channel.lastDeliveryOk ? (
                    <HealthBadge
                      health="good"
                      label={`Delivered ${formatDateTime(channel.lastDeliveryAt)} UTC`}
                    />
                  ) : (
                    <HealthBadge
                      health="critical"
                      label={`Failed: ${channel.lastDeliveryError ?? 'delivery error'}`}
                    />
                  )}
                </p>
              </div>
              {canManage && included && (
                <ChannelActions channelId={channel.id} name={channel.name} />
              )}
            </li>
          ))}
        </ul>
      )}

      {canManage && !included && (
        <p className="border-t border-line px-5 py-4 text-xs text-ink-2">
          Alert notifications come with the Starter and Enterprise plans.{' '}
          <a href="/billing" className="font-medium text-ink underline underline-offset-4">
            Upgrade
          </a>{' '}
          to send alerts to email, Slack, a webhook or PagerDuty.
        </p>
      )}
      {canManage && included && <AddChannelForm members={members} />}
    </Panel>
  );
}
