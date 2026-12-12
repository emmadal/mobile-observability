import { Suspense } from 'react';
import { Panel } from '@/components/ui';
import { AuditLogPanel } from '@/features/audit/audit-log-panel';
import { listAuditActors, listAuditEvents } from '@/features/audit/service';
import { getOrgContext } from '@/features/projects/access';
import { getEntitlements } from '@/lib/billing/entitlements';
import { NoWorkspace, SectionSkeleton } from '../section';

export const metadata = { title: 'Audit log' };

export default function AuditSettingsPage({ searchParams }: PageProps<'/settings/audit'>) {
  return (
    <Suspense fallback={<SectionSkeleton />}>
      <AuditContent searchParams={searchParams} />
    </Suspense>
  );
}

const single = (value: string | string[] | undefined) => (typeof value === 'string' ? value : null);

async function AuditContent({ searchParams }: Pick<PageProps<'/settings/audit'>, 'searchParams'>) {
  const [params, context] = await Promise.all([searchParams, getOrgContext()]);
  if (!context) return <NoWorkspace />;
  // Only owners see the audit log (spec 1.3); the queries run for them alone.
  if (context.role !== 'owner') {
    return (
      <div className="px-5 py-6 sm:px-8">
        <Panel title="Audit log" className="max-w-2xl">
          <p className="px-5 pt-2 pb-5 text-sm text-ink-2">
            Only the workspace owner can read the audit log.
          </p>
        </Panel>
      </div>
    );
  }
  const action = single(params.logAction);
  const actor = single(params.logActor);
  const [page, actors, entitlements] = await Promise.all([
    listAuditEvents(context.organizationId, {
      cursor: single(params.logCursor),
      action,
      actorId: actor,
    }),
    listAuditActors(context.organizationId),
    getEntitlements(context.organizationId),
  ]);
  return (
    <div className="flex flex-col gap-4 px-5 py-6 sm:px-8">
      <AuditLogPanel
        entries={page.entries}
        cursor={page.cursor}
        hasMore={page.hasMore}
        actors={actors}
        selectedAction={action}
        selectedActor={actor}
        currentPlanId={entitlements.planId}
        canManage
        included={entitlements.features.auditLog}
      />
    </div>
  );
}
