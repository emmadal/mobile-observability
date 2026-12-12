/** Is a project's app reporting? The pill on project cards and pages. */

export type ProjectStatusId = 'reporting' | 'silent' | 'waiting' | 'paused';

/** No data for this long and a reporting project turns silent. */
export const SILENT_AFTER_MS = 24 * 60 * 60 * 1000;

export function projectStatus(
  sdkEnabled: boolean,
  lastDataAt: Date | null,
  now: number,
): ProjectStatusId {
  if (!sdkEnabled) return 'paused';
  if (!lastDataAt) return 'waiting';
  return now - lastDataAt.getTime() > SILENT_AFTER_MS ? 'silent' : 'reporting';
}

const STATUS: Record<ProjectStatusId, { label: string; dot: string; text: string }> = {
  reporting: { label: 'Reporting', dot: 'bg-good', text: 'text-good' },
  silent: { label: 'No data in 24 h', dot: 'bg-warning', text: 'text-warning' },
  waiting: { label: 'Waiting for data', dot: 'bg-ink-3', text: 'text-ink-3' },
  paused: { label: 'SDK paused', dot: 'bg-critical', text: 'text-critical' },
};

export function ProjectStatus({ status }: { status: ProjectStatusId }) {
  const style = STATUS[status];
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-night/60 px-2.5 py-1 text-2xs font-medium ${style.text}`}
    >
      <span className="relative flex size-1.5">
        {status === 'reporting' && (
          <span
            className={`absolute inline-flex size-full rounded-full opacity-60 motion-safe:animate-ping ${style.dot}`}
          />
        )}
        <span className={`relative inline-flex size-1.5 rounded-full ${style.dot}`} />
      </span>
      {style.label}
    </span>
  );
}
