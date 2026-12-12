import type { ReactNode } from 'react';
import {
  AccountIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  BillingIcon,
  LayersIcon,
  ShieldIcon,
  TeamIcon,
  WarningIcon,
} from '@/components/icons';
import { UpgradePanel } from '@/features/billing/upgrade-panel';
import { formatDateTime } from '@/features/telemetry/format';
import type { PlanId } from '@/lib/billing/plans';
import { auditActionLabel } from './audit-actions';
import { AuditFilters } from './audit-filters';
import { type AuditGroup, auditActionGroup, auditTone, groupByDay, initials } from './format';
import type { AuditRow } from './service';

const GROUP_ICONS: Record<AuditGroup, ReactNode> = {
  Account: <AccountIcon />,
  People: <TeamIcon />,
  Projects: <LayersIcon />,
  Alerts: <WarningIcon />,
  Billing: <BillingIcon />,
  Other: <ShieldIcon />,
};

const TONES = {
  critical: 'text-critical',
  good: 'text-good',
  neutral: 'text-ink',
} as const;

const AVATAR_TINTS = [
  'bg-series/15 text-series',
  'bg-good/15 text-good',
  'bg-warning/15 text-warning',
  'bg-critical/15 text-critical',
  'bg-raised text-ink-2',
];

function avatarTint(email: string): string {
  let hash = 0;
  for (const char of email) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return AVATAR_TINTS[hash % AVATAR_TINTS.length] ?? 'bg-raised text-ink-2';
}

const timeFormat = new Intl.DateTimeFormat('en', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZone: 'UTC',
});

/**
 * The workspace's audit log (spec 1.3): who did what and when, newest first,
 * grouped by day. Owners on the Enterprise plan (and self-hosted instances)
 * see the log; every other plan sees an upgrade notice — entries are still
 * written, so the history exists the moment the workspace upgrades.
 */
export function AuditLogPanel({
  entries,
  cursor,
  hasMore,
  actors,
  selectedAction,
  selectedActor,
  currentPlanId,
  canManage,
  included,
}: {
  entries: AuditRow[];
  cursor: string | null;
  hasMore: boolean;
  actors: { actorId: string | null; actorEmail: string }[];
  selectedAction: string | null;
  selectedActor: string | null;
  currentPlanId: PlanId | null;
  canManage: boolean;
  included: boolean;
}) {
  if (!included) {
    return (
      <UpgradePanel
        feature="The audit log"
        description="See who did what and when across the workspace: sign-ins, member changes, key rotations and more. Entries are recorded from today, so the history exists the moment you upgrade."
        currentPlanId={currentPlanId}
        canManage={canManage}
      />
    );
  }

  const now = Date.now();
  const groups = groupByDay(entries, now);
  const filtered = Boolean(selectedAction || selectedActor);

  return (
    <section className="overflow-hidden rounded-2xl border border-line bg-panel">
      <div className="flex flex-wrap items-start justify-between gap-4 px-5 pt-5">
        <div>
          <h2 className="font-wide text-lg font-semibold tracking-tight text-ink">Audit log</h2>
          <p className="mt-1 max-w-xl text-sm text-ink-3">
            Every sign-in, member change, key rotation and configuration change in this workspace,
            newest first. Times in UTC.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-line bg-night/60 px-2.5 py-1 text-2xs font-medium text-ink-2">
          <ShieldIcon className="size-3.5 text-series" />
          Kept for one year
        </span>
      </div>
      <div className="mt-4 border-y border-line bg-night/30 px-5 py-3">
        <AuditFilters
          actors={actors}
          selectedAction={selectedAction}
          selectedActor={selectedActor}
        />
      </div>

      {groups.length === 0 ? (
        <div className="flex flex-col items-center gap-3 px-5 py-14 text-center">
          <span className="flex size-11 items-center justify-center rounded-full border border-line bg-night text-ink-3">
            <ShieldIcon className="size-5" />
          </span>
          <p className="text-sm font-medium text-ink">
            {filtered ? 'No entries match these filters' : 'Nothing recorded yet'}
          </p>
          <p className="max-w-sm text-xs text-ink-3">
            {filtered
              ? 'Clear the filters or pick another action or person.'
              : 'Actions are recorded as they happen: sign-ins, invitations, key rotations and more.'}
          </p>
        </div>
      ) : (
        <div>
          {groups.map((group) => (
            <section key={group.key} aria-label={group.label}>
              <h3 className="sticky top-11 z-10 flex items-center justify-between border-b border-line bg-panel/95 px-5 py-2 text-2xs font-semibold tracking-wider text-ink-3 uppercase backdrop-blur">
                {group.label}
                <span className="font-normal tracking-normal normal-case">
                  {group.entries.length} {group.entries.length === 1 ? 'event' : 'events'}
                </span>
              </h3>
              <ol>
                {group.entries.map((entry) => (
                  <AuditEntry key={entry.id} entry={entry} />
                ))}
              </ol>
            </section>
          ))}
        </div>
      )}

      {(cursor || hasMore) && (
        <nav
          aria-label="Audit log pages"
          className="flex items-center justify-between gap-3 border-t border-line px-5 py-3"
        >
          {cursor ? (
            <PaginationLink
              label="Newest"
              icon="left"
              selectedAction={selectedAction}
              selectedActor={selectedActor}
              cursor={null}
            />
          ) : (
            <span />
          )}
          {hasMore && (
            <PaginationLink
              label="Older entries"
              icon="right"
              selectedAction={selectedAction}
              selectedActor={selectedActor}
              cursor={cursor}
            />
          )}
        </nav>
      )}
    </section>
  );
}

function AuditEntry({ entry }: { entry: AuditRow }) {
  const group = auditActionGroup(entry.action);
  return (
    <li className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-3.5 border-b border-line px-5 py-3.5 last:border-b-0 hover:bg-night/30">
      <span
        aria-hidden="true"
        className={`flex size-8 items-center justify-center rounded-full text-2xs font-semibold ${avatarTint(entry.actorEmail)}`}
      >
        {initials(entry.actorEmail)}
      </span>
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
          <span className="font-medium wrap-anywhere text-ink">{entry.actorEmail}</span>
          <span className={TONES[auditTone(entry.action)]}>{auditActionLabel(entry.action)}</span>
          {entry.target && (
            <span className="rounded-md border border-line bg-night px-1.5 py-0.5 font-mono text-2xs wrap-anywhere text-ink-2">
              {entry.target}
            </span>
          )}
        </p>
        <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-2xs text-ink-3">
          <span className="inline-flex items-center gap-1 [&>svg]:size-3">
            {GROUP_ICONS[group]}
            {group}
          </span>
          {entry.ip && <span className="font-mono">{entry.ip}</span>}
        </p>
      </div>
      <time
        dateTime={entry.createdAt.toISOString()}
        title={`${formatDateTime(entry.createdAt)} UTC`}
        className="pt-0.5 font-mono text-xs text-ink-3 tabular"
      >
        {timeFormat.format(entry.createdAt)}
      </time>
    </li>
  );
}

function PaginationLink({
  label,
  icon,
  selectedAction,
  selectedActor,
  cursor,
}: {
  label: string;
  icon: 'left' | 'right';
  selectedAction: string | null;
  selectedActor: string | null;
  cursor: string | null;
}) {
  const params = new URLSearchParams();
  if (selectedAction) params.set('logAction', selectedAction);
  if (selectedActor) params.set('logActor', selectedActor);
  if (cursor) params.set('logCursor', cursor);
  const query = params.toString();
  return (
    <a
      href={`/settings/audit${query ? `?${query}` : ''}`}
      className="inline-flex h-8 items-center gap-1.5 rounded-full border border-line-strong px-3.5 text-xs font-medium text-ink-2 transition-colors hover:border-ink-3 hover:text-ink"
    >
      {icon === 'left' && <ArrowLeftIcon className="size-3.5" />}
      {label}
      {icon === 'right' && <ArrowRightIcon className="size-3.5" />}
    </a>
  );
}
