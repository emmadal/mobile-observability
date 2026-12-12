/**
 * Presentation helpers of the audit log: day groups, avatars and the tone of
 * an action. Pure module, importable from client and server components.
 */
import { AUDIT_ACTIONS } from './audit-actions';

const DAY_MS = 24 * 60 * 60 * 1000;

const dayKey = (date: Date) => date.toISOString().slice(0, 10);

const weekday = new Intl.DateTimeFormat('en', {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
  timeZone: 'UTC',
});
const withYear = new Intl.DateTimeFormat('en', {
  weekday: 'long',
  month: 'long',
  day: 'numeric',
  year: 'numeric',
  timeZone: 'UTC',
});

/** "Today", "Yesterday", then the weekday and date; the year only when it differs. UTC. */
export function dayLabel(date: Date, now: number): string {
  const key = dayKey(date);
  if (key === dayKey(new Date(now))) return 'Today';
  if (key === dayKey(new Date(now - DAY_MS))) return 'Yesterday';
  return date.getUTCFullYear() === new Date(now).getUTCFullYear()
    ? weekday.format(date)
    : withYear.format(date);
}

export interface DayGroup<T> {
  key: string;
  label: string;
  entries: T[];
}

/** Consecutive entries of the same UTC day, in the order given (newest first). */
export function groupByDay<T extends { createdAt: Date }>(
  entries: T[],
  now: number,
): DayGroup<T>[] {
  const groups: DayGroup<T>[] = [];
  for (const entry of entries) {
    const key = dayKey(entry.createdAt);
    const last = groups.at(-1);
    if (last?.key === key) last.entries.push(entry);
    else groups.push({ key, label: dayLabel(entry.createdAt, now), entries: [entry] });
  }
  return groups;
}

/** Up to two letters from the local part of an address: "ada.lovelace@" is "AL". */
export function initials(email: string): string {
  const local = email.split('@')[0] ?? '';
  const parts = local.split(/[^a-zA-Z]+/).filter(Boolean);
  const letters = parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
  return letters || '?';
}

export type AuditGroup = (typeof AUDIT_ACTIONS)[number]['group'] | 'Other';

export function auditActionGroup(action: string): AuditGroup {
  return AUDIT_ACTIONS.find((candidate) => candidate.id === action)?.group ?? 'Other';
}

export type AuditTone = 'critical' | 'good' | 'neutral';

const CRITICAL = /(_failed|\.deleted|\.removed|_removed|two_factor_disabled)$/;
const GOOD = /(\.created|\.joined|_added|_enabled|_connected|\.invited)$/;

/** Red for failures and removals, green for additions, neutral otherwise. */
export function auditTone(action: string): AuditTone {
  if (CRITICAL.test(action)) return 'critical';
  if (GOOD.test(action)) return 'good';
  return 'neutral';
}
