/** Formatting for the Connectivity page (pure, client-safe). */

/** "1.4 MB", "820 KB", "96 B": binary-free, the way phone data plans count. */
export function formatBytes(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return '–';
  if (value >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)} GB`;
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)} MB`;
  if (value >= 1_000) return `${Math.round(value / 1_000)} KB`;
  return `${Math.round(value)} B`;
}

/** "4 min 12 s", "38 s", "1 h 05 min". */
export function formatOfflineTime(ms: number | null): string {
  if (ms === null || !Number.isFinite(ms)) return '–';
  const seconds = Math.round(ms / 1000);
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min ${String(seconds % 60).padStart(2, '0')} s`;
  return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min`;
}
