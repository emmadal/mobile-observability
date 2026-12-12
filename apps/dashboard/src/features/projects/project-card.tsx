import { HealthBadge } from '@/components/ui';
import { CopyField } from './copy-field';
import { DeleteProjectForm } from './delete-project-form';
import { appEnv, flutterDefines, MOBS_ENV } from './env-snippet';
import { RotateKeyForm } from './rotate-key-form';
import type { ProjectSummary } from './service';

interface ProjectCardProps {
  project: ProjectSummary;
  canRotate: boolean;
  /** This dashboard's URL, which the SDK and the CLI send to. */
  origin: string;
}

const dateFormat = new Intl.DateTimeFormat('en', { dateStyle: 'medium' });

/** One project row of the Settings list: identity, keys, owner actions. */
export function ProjectCard({ project, canRotate, origin }: ProjectCardProps) {
  return (
    <article
      id={`project-${project.id}`}
      className="grid gap-5 border-b border-line px-5 py-5 last:border-b-0 lg:grid-cols-[14rem_minmax(0,1fr)]"
    >
      <div className="flex flex-col gap-1.5">
        <h3 className="font-wide text-sm font-semibold text-ink">{project.name}</h3>
        <p className="text-2xs text-ink-3">
          <span className="font-mono">{project.slug}</span>, created{' '}
          {dateFormat.format(project.createdAt)}
        </p>
        <div>
          {project.sdkEnabled ? (
            <HealthBadge health="good" label="SDK enabled" />
          ) : (
            <HealthBadge health="warning" label="SDK paused" />
          )}
        </div>
        {canRotate && (
          <div className="mt-2">
            <DeleteProjectForm projectId={project.id} projectName={project.name} />
          </div>
        )}
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <dl className="grid gap-x-4 gap-y-2 text-2xs sm:grid-cols-[8rem_minmax(0,1fr)_auto]">
          <dt className="font-medium text-ink-3">React Native key</dt>
          <dd
            className="min-w-0 truncate font-mono text-ink"
            title={project.ingestKeys.reactNative?.key ?? undefined}
          >
            {project.ingestKeys.reactNative?.key ?? 'None active'}
          </dd>
          <dd className="text-ink-3">
            {project.ingestKeys.reactNative
              ? `public, created ${dateFormat.format(project.ingestKeys.reactNative.createdAt)}`
              : 'n/a'}
          </dd>
          <dt className="font-medium text-ink-3">Flutter key</dt>
          <dd
            className="min-w-0 truncate font-mono text-ink"
            title={project.ingestKeys.flutter?.key ?? undefined}
          >
            {project.ingestKeys.flutter?.key ?? 'None active'}
          </dd>
          <dd className="text-ink-3">
            {project.ingestKeys.flutter
              ? `public, created ${dateFormat.format(project.ingestKeys.flutter.createdAt)}`
              : 'n/a'}
          </dd>
          <dt className="font-medium text-ink-3">Upload token</dt>
          <dd className="min-w-0 truncate font-mono text-ink">
            {project.uploadToken ? `${project.uploadToken.prefix}…` : 'None active'}
          </dd>
          <dd className="text-ink-3">
            {project.uploadToken
              ? `secret, created ${dateFormat.format(project.uploadToken.createdAt)}`
              : 'n/a'}
          </dd>
        </dl>

        <p className="text-2xs text-ink-3">
          Each project has one public key per SDK. A key only works from its own framework: the
          Flutter key is rejected by React Native/Expo and the React Native key by Flutter.
        </p>

        {project.ingestKeys.reactNative ? (
          <CopyField
            label="React Native / Expo: app .env"
            value={appEnv(origin, project.ingestKeys.reactNative.key)}
            multiline
            note={`Pass both to Observe.configure. Safe to ship inside the app: the key can only send telemetry from React Native/Expo, and the CLI reads ${MOBS_ENV.endpoint} too.`}
          />
        ) : (
          <p className="text-xs text-ink-3">
            No active React Native key. Rotate to issue a new one.
          </p>
        )}
        {project.ingestKeys.flutter ? (
          <CopyField
            label="Flutter: --dart-define flags"
            value={flutterDefines(origin, project.ingestKeys.flutter.key)}
            multiline
            note="Pass the same flags to flutter run or flutter build, including CI. Safe to ship: the key can only send telemetry from Flutter."
          />
        ) : (
          <p className="text-xs text-ink-3">No active Flutter key. Rotate to issue a new one.</p>
        )}

        <div className="flex flex-col gap-4 rounded-md border border-line bg-night/40 p-4">
          <p className="text-2xs text-ink-3">
            The secret upload token is stored hashed and only shown when it is created. Put it in{' '}
            <code className="font-mono text-ink-2">{MOBS_ENV.uploadToken}</code> (a CI secret or a
            git-ignored <code className="font-mono text-ink-2">.env.local</code>) for{' '}
            <code className="font-mono text-ink-2">mobs sourcemaps upload</code>; never prefix it
            with <code className="font-mono text-ink-2">EXPO_PUBLIC_</code>, and never pass it as a{' '}
            <code className="font-mono text-ink-2">--dart-define</code>.
          </p>
          {canRotate ? (
            <>
              <RotateKeyForm
                projectId={project.id}
                kind="ingest"
                framework="react-native"
                label="React Native / Expo key"
                description="Rotate if the public key is being abused or leaked."
              />
              <hr className="border-line" />
              <RotateKeyForm
                projectId={project.id}
                kind="ingest"
                framework="flutter"
                label="Flutter key"
                description="Rotate if the public key is being abused or leaked."
              />
              <hr className="border-line" />
              <RotateKeyForm
                projectId={project.id}
                kind="upload"
                label="Upload token"
                description="For source map uploads from CI. React Native only."
              />
            </>
          ) : (
            <p className="text-2xs text-ink-3">Only the workspace owner can rotate keys.</p>
          )}
        </div>
      </div>
    </article>
  );
}
