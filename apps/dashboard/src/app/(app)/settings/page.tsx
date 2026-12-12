import Link from 'next/link';
import { Suspense } from 'react';
import { ArrowRightIcon, CheckIcon } from '@/components/icons';
import { getOrgContext } from '@/features/projects/access';
import { NewProjectSheet } from '@/features/projects/new-project-sheet';
import { PLATFORM_INFO, PROJECT_PLATFORMS, platformLabel } from '@/features/projects/platform';
import { PlatformMark } from '@/features/projects/platform-mark';
import { ProjectStatus, projectStatus } from '@/features/projects/project-status';
import {
  listProjects,
  type ProjectActivity,
  type ProjectSummary,
  projectActivity,
} from '@/features/projects/service';
import { formatCount, timeAgo } from '@/features/telemetry/format';
import { getEntitlements } from '@/lib/billing/entitlements';
import { getRequestOrigin } from '@/lib/request-origin';

export const metadata = { title: 'Projects' };

export default function ProjectsSettingsPage({ searchParams }: PageProps<'/settings'>) {
  return (
    <Suspense fallback={<ProjectsSkeleton />}>
      <ProjectsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function ProjectsContent({ searchParams }: Pick<PageProps<'/settings'>, 'searchParams'>) {
  const [params, context, origin] = await Promise.all([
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
  const cursor = typeof params.cursor === 'string' ? params.cursor : null;
  const deleted = typeof params.deleted === 'string' ? params.deleted.slice(0, 80) : null;
  const isOwner = context.role === 'owner';
  const [page, entitlements] = await Promise.all([
    listProjects(context.organizationId, cursor),
    getEntitlements(context.organizationId),
  ]);
  const activity = await projectActivity(page.projects.map((project) => project.id));
  const limit = entitlements.limits.projects;
  const now = Date.now();

  return (
    <div className="flex flex-col gap-6 px-5 py-6 sm:px-8">
      {deleted && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-xl border border-good/30 bg-good/5 px-4 py-3 text-sm text-ink-2"
        >
          <CheckIcon className="size-4 text-good" />
          <span>
            <span className="font-medium text-ink">{deleted}</span> and all of its data were
            deleted.
          </span>
        </p>
      )}

      {page.projects.length === 0 && !cursor ? (
        <EmptyState isOwner={isOwner} origin={origin} />
      ) : (
        <>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="font-wide text-lg font-semibold tracking-tight text-ink">Projects</h2>
              <p className="mt-1 text-sm text-ink-3">
                One per app. Open a project for its keys, setup and danger zone.
                {Number.isFinite(limit) && (
                  <span className="ml-1 text-ink-2">
                    {formatCount(page.projects.length)} of {formatCount(limit)} on your plan.
                  </span>
                )}
              </p>
            </div>
            {isOwner && <NewProjectSheet origin={origin} />}
          </div>

          <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
            {page.projects.map((project) => (
              <li key={project.id}>
                <ProjectTile project={project} activity={activity.get(project.id)} now={now} />
              </li>
            ))}
          </ul>

          {(cursor || page.hasMore) && (
            <nav aria-label="Project pages" className="flex items-center justify-between text-xs">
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
        </>
      )}
    </div>
  );
}

const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'medium' });

function ProjectTile({
  project,
  activity,
  now,
}: {
  project: ProjectSummary;
  activity: ProjectActivity | undefined;
  now: number;
}) {
  const status = projectStatus(project.sdkEnabled, activity?.lastDataAt ?? null, now);
  return (
    <Link
      href={`/settings/projects/${project.id}`}
      className="group flex h-full flex-col rounded-2xl border border-line bg-panel transition-colors hover:border-line-strong hover:bg-raised/40 focus-visible:border-series"
    >
      <div className="flex items-start gap-3.5 p-5">
        <PlatformMark platform={project.platform} size="lg" />
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-base font-semibold text-ink">{project.name}</h3>
          <p className="mt-0.5 truncate text-xs text-ink-3">
            {platformLabel(project.platform)} · <span className="font-mono">{project.slug}</span>
          </p>
        </div>
        <ProjectStatus status={status} />
      </div>
      <dl className="grid grid-cols-3 border-t border-line">
        <Stat label="Sessions, 24 h" value={formatCount(activity?.sessions24h ?? 0)} />
        <Stat
          label="Open issues"
          value={formatCount(activity?.openIssues ?? 0)}
          tone={(activity?.openIssues ?? 0) > 0 ? 'text-critical' : undefined}
        />
        <Stat
          label="Last data"
          value={activity?.lastDataAt ? timeAgo(activity.lastDataAt, now) : 'Never'}
        />
      </dl>
      <div className="mt-auto flex items-center justify-between gap-3 border-t border-line px-5 py-3 text-xs text-ink-3">
        <span>Created {dateFormat.format(project.createdAt)}</span>
        <span className="flex items-center gap-1 font-medium text-ink-2 group-hover:text-ink">
          Keys & setup
          <ArrowRightIcon className="size-3.5 transition-transform group-hover:translate-x-0.5" />
        </span>
      </div>
    </Link>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: string }) {
  return (
    <div className="flex flex-col gap-0.5 border-line px-5 py-3 not-first:border-l">
      <dt className="text-2xs text-ink-3">{label}</dt>
      <dd className={`truncate text-sm font-semibold tabular ${tone ?? 'text-ink'}`}>{value}</dd>
    </div>
  );
}

function EmptyState({ isOwner, origin }: { isOwner: boolean; origin: string }) {
  return (
    <div className="relative isolate overflow-hidden rounded-2xl border border-line bg-panel px-6 py-14 text-center">
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -top-24 left-1/2 h-56 w-96 -translate-x-1/2 rounded-full bg-series/15 blur-3xl" />
        <div className="sheet-grid absolute inset-0" />
      </div>
      <div className="flex justify-center gap-2">
        {PROJECT_PLATFORMS.map((platform) => (
          <PlatformMark key={platform} platform={platform} size="lg" />
        ))}
      </div>
      <h2 className="font-wide mt-6 text-xl font-semibold tracking-tight text-ink">
        Create your first project
      </h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-ink-2">
        One project per app, for{' '}
        {PROJECT_PLATFORMS.map((platform) => PLATFORM_INFO[platform].label).join(', ')}. You get its
        keys in under a minute.
      </p>
      <div className="mt-6 flex justify-center">
        {isOwner ? (
          <NewProjectSheet origin={origin} triggerLabel="Create a project" />
        ) : (
          <p className="text-sm text-ink-3">The workspace owner creates projects.</p>
        )}
      </div>
    </div>
  );
}

function ProjectsSkeleton() {
  return (
    <div aria-hidden="true" className="grid grid-cols-1 gap-4 px-5 py-6 sm:px-8 md:grid-cols-2">
      {[0, 1].map((index) => (
        <div
          key={index}
          className="h-52 motion-safe:animate-pulse rounded-2xl border border-line bg-panel"
        />
      ))}
    </div>
  );
}
