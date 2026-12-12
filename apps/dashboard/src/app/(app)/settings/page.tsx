import Link from 'next/link';
import { Suspense } from 'react';
import { PageHeader, Panel } from '@/components/ui';
import { AlertsPanel } from '@/features/alerts/alerts-panel';
import { listAlertRules } from '@/features/alerts/service';
import { AuditLogPanel } from '@/features/audit/audit-log-panel';
import { listAuditActors, listAuditEvents } from '@/features/audit/service';
import { NotificationsPanel } from '@/features/notifications/notifications-panel';
import { listChannels, listWorkspaceMembers } from '@/features/notifications/service';
import { getOrgContext } from '@/features/projects/access';
import { NewProjectSheet } from '@/features/projects/new-project-sheet';
import { ProjectCard } from '@/features/projects/project-card';
import { listProjects } from '@/features/projects/service';
import { TeamPanel } from '@/features/team/team-panel';
import { getEntitlements } from '@/lib/billing/entitlements';
import { getRequestOrigin } from '@/lib/request-origin';

export const metadata = { title: 'Settings' };

interface SettingsPageProps {
  searchParams: Promise<{
    cursor?: string | string[];
    deleted?: string | string[];
    logAction?: string | string[];
    logActor?: string | string[];
    logCursor?: string | string[];
  }>;
}

export default function SettingsPage({ searchParams }: SettingsPageProps) {
  return (
    <>
      <PageHeader
        title="Settings"
        description="Projects, SDK keys and the people who can see this workspace."
        aside={
          <nav aria-label="Settings sections" className="flex gap-4 text-xs">
            <a href="#projects" className="rounded text-ink-2 hover:text-ink">
              Projects
            </a>
            <a href="#notifications" className="rounded text-ink-2 hover:text-ink">
              Notifications
            </a>
            <a href="#team" className="rounded text-ink-2 hover:text-ink">
              People
            </a>
            <a href="#audit" className="rounded text-ink-2 hover:text-ink">
              Audit log
            </a>
          </nav>
        }
      />
      <Suspense
        fallback={
          <div aria-hidden="true" className="flex flex-col gap-4 px-5 py-6 sm:px-8">
            <div className="h-72 motion-safe:animate-pulse rounded-[10px] border border-line bg-panel" />
            <div className="h-56 motion-safe:animate-pulse rounded-[10px] border border-line bg-panel" />
          </div>
        }
      >
        <SettingsContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function SettingsContent({ searchParams }: SettingsPageProps) {
  const [{ cursor, deleted, logAction, logActor, logCursor }, context, origin] = await Promise.all([
    searchParams,
    getOrgContext(),
    getRequestOrigin(),
  ]);
  if (!context) {
    return (
      <div className="px-5 py-8 sm:px-8">
        <p className="text-sm text-ink-2">This account is not part of a workspace yet.</p>
      </div>
    );
  }

  const page = await listProjects(
    context.organizationId,
    typeof cursor === 'string' ? cursor : null,
  );
  const isOwner = context.role === 'owner';
  const entitlements = await getEntitlements(context.organizationId);
  // Only owners see the audit log (spec 1.3); the queries run for them alone.
  const auditPage = isOwner
    ? await listAuditEvents(context.organizationId, {
        cursor: typeof logCursor === 'string' ? logCursor : null,
        action: typeof logAction === 'string' ? logAction : null,
        actorId: typeof logActor === 'string' ? logActor : null,
      })
    : null;
  const auditActors = isOwner ? await listAuditActors(context.organizationId) : [];

  return (
    <div className="flex flex-col gap-4 px-5 py-6 sm:px-8">
      <Panel
        id="projects"
        title="Projects"
        description="Each app has its own project, keys, issues and metrics."
        className="scroll-mt-6"
      >
        <div className="mt-4 border-t border-line">
          {typeof deleted === 'string' && deleted && (
            <p
              role="status"
              className="border-b border-line bg-good/5 px-5 py-3 text-xs text-ink-2"
            >
              <span className="font-medium text-ink">{deleted.slice(0, 80)}</span> and all of its
              data were deleted.
            </p>
          )}
          {isOwner && (
            <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
              <p className="text-xs text-ink-3">
                A guided setup: platform, name, then the keys for that platform.
              </p>
              <NewProjectSheet origin={origin} />
            </div>
          )}

          {page.projects.length === 0 ? (
            <p className="px-5 py-5 text-sm text-ink-2">
              {isOwner
                ? 'No projects yet. Create your first one to get its keys.'
                : 'No projects yet. The workspace owner creates them.'}
            </p>
          ) : (
            page.projects.map((project) => (
              <ProjectCard key={project.id} project={project} canRotate={isOwner} origin={origin} />
            ))
          )}

          {(cursor || page.hasMore) && (
            <nav
              aria-label="Project pages"
              className="flex items-center justify-between border-t border-line px-5 py-3 text-xs"
            >
              {cursor ? (
                <Link href="/settings" className="rounded font-medium text-ink-2 hover:text-ink">
                  Newer projects
                </Link>
              ) : (
                <span />
              )}
              {page.hasMore && page.cursor ? (
                <Link
                  href={`/settings?cursor=${encodeURIComponent(page.cursor)}`}
                  className="rounded font-medium text-ink-2 hover:text-ink"
                >
                  Older projects
                </Link>
              ) : null}
            </nav>
          )}
        </div>
      </Panel>

      <AlertsPanel
        rules={await listAlertRules(context.organizationId)}
        projects={page.projects.map((project) => ({ id: project.id, name: project.name }))}
        canManage={isOwner}
        limit={entitlements.limits.alertRules}
      />

      <NotificationsPanel
        channels={await listChannels(context.organizationId)}
        members={isOwner ? await listWorkspaceMembers(context.organizationId) : []}
        canManage={isOwner}
        included={entitlements.limits.alertRules > 0}
      />

      <TeamPanel context={context} origin={origin} />

      {isOwner && auditPage && (
        <AuditLogPanel
          entries={auditPage.entries}
          cursor={auditPage.cursor}
          hasMore={auditPage.hasMore}
          actors={auditActors}
          selectedAction={typeof logAction === 'string' ? logAction : null}
          selectedActor={typeof logActor === 'string' ? logActor : null}
          currentPlanId={entitlements.planId}
          canManage={isOwner}
          included={entitlements.features.auditLog}
        />
      )}
    </div>
  );
}
