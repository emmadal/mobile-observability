/** Shared bits of the Settings sections. */

export function NoWorkspace() {
  return (
    <div className="px-5 py-8 sm:px-8">
      <p className="text-sm text-ink-2">This account is not part of a workspace yet.</p>
    </div>
  );
}

export function SectionSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-4 px-5 py-6 sm:px-8">
      <div className="h-72 motion-safe:animate-pulse rounded-[10px] border border-line bg-panel" />
    </div>
  );
}
