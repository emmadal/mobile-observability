import { Panel } from '@/components/ui';
import { UpgradePanel } from '@/features/billing/upgrade-panel';
import { formatDateTime } from '@/features/telemetry/format';
import type { PlanId } from '@/lib/billing/plans';
import { AuditFilters } from './audit-filters';
import { type AuditRow, auditActionLabel } from './service';

/**
 * The workspace's audit log (spec 1.3): who did what and when, newest first.
 * Owners on the Enterprise plan (and self-hosted instances) see the log;
 * every other plan sees an upgrade notice — entries are still written, so
 * the history exists the moment the workspace upgrades.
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
      <div id="audit" className="scroll-mt-6">
        <UpgradePanel
          feature="The audit log"
          description="See who did what and when across the workspace: sign-ins, member changes, key rotations and more. Entries are recorded from today, so the history exists the moment you upgrade."
          currentPlanId={currentPlanId}
          canManage={canManage}
        />
      </div>
    );
  }

  return (
    <Panel
      id="audit"
      title="Audit log"
      description="Who did what and when, newest first. Entries are kept for one year."
    >
      <div className="px-5 pt-4">
        <AuditFilters
          actors={actors}
          selectedAction={selectedAction}
          selectedActor={selectedActor}
        />
      </div>
      {entries.length === 0 ? (
        <p className="px-5 pt-4 pb-5 text-sm text-ink-2">
          {selectedAction || selectedActor
            ? 'No entries match the current filters.'
            : 'No entries yet. Actions are recorded as they happen.'}
        </p>
      ) : (
        <ul className="mt-3 border-t border-line">
          {entries.map((entry) => (
            <li
              key={entry.id}
              className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-3 last:border-b-0"
            >
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-medium text-ink">{entry.actorEmail}</span>
                  <span className="text-ink-2">{auditActionLabel(entry.action)}</span>
                  {entry.target && (
                    <span className="rounded-full border border-line px-2 py-0.5 text-2xs text-ink-3 wrap-anywhere">
                      {entry.target}
                    </span>
                  )}
                </p>
                <p className="mt-0.5 text-xs text-ink-3">
                  {formatDateTime(entry.createdAt)} UTC
                  {entry.ip && <span className="text-ink-3"> · {entry.ip}</span>}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}
      {(cursor || hasMore) && (
        <nav
          aria-label="Audit log pages"
          className="flex items-center justify-between border-t border-line px-5 py-3 text-xs"
        >
          {cursor ? (
            <PaginationLink
              label="Newer entries"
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
              selectedAction={selectedAction}
              selectedActor={selectedActor}
              cursor={cursor}
            />
          )}
        </nav>
      )}
    </Panel>
  );
}

function PaginationLink({
  label,
  selectedAction,
  selectedActor,
  cursor,
}: {
  label: string;
  selectedAction: string | null;
  selectedActor: string | null;
  cursor: string | null;
}) {
  const params = new URLSearchParams();
  if (selectedAction) params.set('logAction', selectedAction);
  if (selectedActor) params.set('logActor', selectedActor);
  if (cursor) params.set('logCursor', cursor);
  return (
    <a
      href={`/settings?${params.toString()}#audit`}
      className="rounded font-medium text-ink-2 hover:text-ink"
    >
      {label}
    </a>
  );
}
