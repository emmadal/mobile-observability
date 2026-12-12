import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { ArrowLeftIcon, KeyIcon, WarningIcon } from '@/components/icons';
import { Panel } from '@/components/ui';
import { getOrgContext } from '@/features/projects/access';
import { CopyField } from '@/features/projects/copy-field';
import { DeleteProjectForm } from '@/features/projects/delete-project-form';
import { appEnv, flutterDefines, MOBS_ENV } from '@/features/projects/env-snippet';
import { PLATFORM_INFO, type ProjectPlatform, platformLabel } from '@/features/projects/platform';
import { PlatformMark } from '@/features/projects/platform-mark';
import { ProjectStatus, projectStatus } from '@/features/projects/project-status';
import { RotateKeyForm } from '@/features/projects/rotate-key-form';
import {
  getProjectSummary,
  type ProjectSummary,
  projectActivity,
} from '@/features/projects/service';
import { formatCount, formatDateTime, timeAgo } from '@/features/telemetry/format';
import { getRequestOrigin } from '@/lib/request-origin';

export const metadata = { title: 'Project' };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'medium' });

export default function ProjectPage(props: PageProps<'/settings/projects/[id]'>) {
  return (
    <Suspense
      fallback={
        <div aria-hidden="true" className="flex flex-col gap-4 px-5 py-6 sm:px-8">
          <div className="h-40 motion-safe:animate-pulse rounded-2xl border border-line bg-panel" />
          <div className="h-72 motion-safe:animate-pulse rounded-2xl border border-line bg-panel" />
        </div>
      }
    >
      <ProjectContent {...props} />
    </Suspense>
  );
}

async function ProjectContent({ params }: PageProps<'/settings/projects/[id]'>) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const [context, origin] = await Promise.all([getOrgContext(), getRequestOrigin()]);
  if (!context) notFound();
  const project = await getProjectSummary(context.organizationId, id);
  if (!project) notFound();
  const activity = (await projectActivity([project.id])).get(project.id);
  const isOwner = context.role === 'owner';
  const now = Date.now();
  const status = projectStatus(project.sdkEnabled, activity?.lastDataAt ?? null, now);

  return (
    <div className="flex flex-col gap-6 px-5 py-6 sm:px-8">
      <div>
        <Link
          href="/settings"
          className="inline-flex items-center gap-1.5 text-xs text-ink-3 hover:text-ink"
        >
          <ArrowLeftIcon className="size-3.5" />
          All projects
        </Link>
        <div className="mt-4 flex flex-wrap items-start gap-4 rounded-2xl border border-line bg-panel p-5">
          <PlatformMark platform={project.platform} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="font-wide truncate text-xl font-semibold tracking-tight text-ink">
                {project.name}
              </h2>
              <ProjectStatus status={status} />
            </div>
            <p className="mt-1 text-xs text-ink-3">
              {platformLabel(project.platform)} · <span className="font-mono">{project.slug}</span>{' '}
              · created {dateFormat.format(project.createdAt)}
            </p>
          </div>
          <dl className="grid w-full grid-cols-3 gap-px overflow-hidden rounded-xl border border-line bg-line sm:w-auto">
            {[
              { label: 'Sessions, 24 h', value: formatCount(activity?.sessions24h ?? 0) },
              { label: 'Open issues', value: formatCount(activity?.openIssues ?? 0) },
              {
                label: 'Last data',
                value: activity?.lastDataAt ? timeAgo(activity.lastDataAt, now) : 'Never',
                title: activity?.lastDataAt
                  ? `${formatDateTime(activity.lastDataAt)} UTC`
                  : undefined,
              },
            ].map((stat) => (
              <div key={stat.label} className="bg-night/60 px-4 py-2.5">
                <dt className="text-2xs text-ink-3">{stat.label}</dt>
                <dd className="text-sm font-semibold text-ink tabular" title={stat.title}>
                  {stat.value}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
        <Connect project={project} origin={origin} />
        <Keys project={project} isOwner={isOwner} />
      </div>

      {isOwner && (
        <section className="rounded-2xl border border-critical/30 bg-critical/5">
          <div className="flex flex-wrap items-center justify-between gap-4 px-5 py-4">
            <div className="flex items-start gap-3">
              <WarningIcon className="mt-0.5 size-4 text-critical" />
              <div>
                <h3 className="text-sm font-semibold text-ink">Danger zone</h3>
                <p className="mt-0.5 max-w-xl text-xs text-ink-2">
                  Deleting the project removes its keys and every session, error, request, metric,
                  source map and alert. Apps still sending to it are rejected.
                </p>
              </div>
            </div>
            <DeleteProjectForm projectId={project.id} projectName={project.name} />
          </div>
        </section>
      )}
    </div>
  );
}

function Connect({ project, origin }: { project: ProjectSummary; origin: string }) {
  const shown: ProjectPlatform[] = project.platform ? [project.platform] : ['expo', 'flutter'];
  return (
    <Panel
      title="Connect your app"
      description="Install the SDK, then give it this dashboard's address and the project key. Both values are safe to ship inside the app."
    >
      <div className="mt-4 flex flex-col gap-6 border-t border-line px-5 py-5">
        {shown.map((platform) => {
          const info = PLATFORM_INFO[platform];
          const rnKey = project.ingestKeys.reactNative?.key;
          const flutterKey = project.ingestKeys.flutter?.key;
          return (
            <div key={platform} className="flex flex-col gap-3">
              <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <PlatformMark platform={platform} size="sm" />
                  {project.platform
                    ? info.label
                    : platform === 'flutter'
                      ? 'Flutter'
                      : 'Expo / React Native'}
                </span>
                <Link
                  href={info.guide}
                  target="_blank"
                  className="text-xs font-medium text-series hover:underline"
                >
                  Setup guide
                </Link>
              </div>
              <CopyField label="Install" value={info.install} />
              {platform === 'flutter' ? (
                flutterKey ? (
                  <CopyField
                    label="--dart-define flags"
                    value={flutterDefines(origin, flutterKey)}
                    multiline
                    note="Use the same flags for flutter run, flutter build and CI."
                  />
                ) : (
                  <p className="text-xs text-ink-3">No active Flutter key: rotate to issue one.</p>
                )
              ) : rnKey ? (
                platform === 'react-native' ? (
                  <CopyField
                    label="Endpoint and key for Observe.configure"
                    value={`endpoint: '${origin.replace(/\/+$/, '')}',\napiKey: '${rnKey}',`}
                    multiline
                    note="Pass both to Observe.configure from your own config."
                  />
                ) : (
                  <CopyField
                    label="App .env"
                    value={appEnv(origin, rnKey)}
                    multiline
                    note={`Expo inlines EXPO_PUBLIC_ values; the mobs CLI reads ${MOBS_ENV.endpoint} too.`}
                  />
                )
              ) : (
                <p className="text-xs text-ink-3">
                  No active React Native key: rotate to issue one.
                </p>
              )}
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

function Keys({ project, isOwner }: { project: ProjectSummary; isOwner: boolean }) {
  const rows = [
    {
      id: 'react-native',
      label: 'React Native / Expo key',
      value: project.ingestKeys.reactNative?.key ?? null,
      createdAt: project.ingestKeys.reactNative?.createdAt ?? null,
      visibility: 'Public',
      form: { kind: 'ingest' as const, framework: 'react-native' as const },
    },
    {
      id: 'flutter',
      label: 'Flutter key',
      value: project.ingestKeys.flutter?.key ?? null,
      createdAt: project.ingestKeys.flutter?.createdAt ?? null,
      visibility: 'Public',
      form: { kind: 'ingest' as const, framework: 'flutter' as const },
    },
    {
      id: 'upload',
      label: 'Upload token',
      value: project.uploadToken ? `${project.uploadToken.prefix}…` : null,
      createdAt: project.uploadToken?.createdAt ?? null,
      visibility: 'Secret',
      form: { kind: 'upload' as const, framework: undefined },
    },
  ];
  return (
    <Panel
      title="Keys"
      description="A key only works from its own SDK. The upload token is stored hashed: only its prefix shows again."
    >
      <ul className="mt-4 border-t border-line">
        {rows.map((row) => (
          <li
            key={row.id}
            className="flex flex-col gap-2.5 border-b border-line px-5 py-4 last:border-b-0"
          >
            <div className="flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-sm font-medium text-ink">
                <KeyIcon className="size-3.5 text-ink-3" />
                {row.label}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-2xs font-medium ring-1 ring-inset ${
                  row.visibility === 'Secret'
                    ? 'bg-warning/10 text-warning ring-warning/30'
                    : 'bg-raised text-ink-2 ring-line'
                }`}
              >
                {row.visibility}
              </span>
            </div>
            {row.value ? (
              row.visibility === 'Public' ? (
                <CopyField label="Current key" value={row.value} />
              ) : (
                <code className="truncate rounded-md border border-line bg-night px-3 py-2 font-mono text-2xs text-ink-2">
                  {row.value}
                </code>
              )
            ) : (
              <p className="text-xs text-ink-3">None active.</p>
            )}
            {isOwner ? (
              <RotateKeyForm
                projectId={project.id}
                kind={row.form.kind}
                framework={row.form.framework}
                label={row.label}
                description={
                  row.createdAt ? `Created ${dateFormat.format(row.createdAt)}` : 'Never issued'
                }
                buttonOnly
              />
            ) : (
              <span className="text-2xs text-ink-3">
                {row.createdAt ? `Created ${dateFormat.format(row.createdAt)}` : 'Never issued'}
              </span>
            )}
          </li>
        ))}
      </ul>
      {!isOwner && (
        <p className="border-t border-line px-5 py-3 text-2xs text-ink-3">
          Only the workspace owner can rotate keys.
        </p>
      )}
    </Panel>
  );
}
