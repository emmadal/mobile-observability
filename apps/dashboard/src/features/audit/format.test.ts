import { describe, expect, it } from 'vitest';
import { auditActionGroup, auditTone, dayLabel, groupByDay, initials } from './format';

const now = Date.parse('2026-12-12T15:00:00Z');
const at = (iso: string) => new Date(iso);

describe('dayLabel', () => {
  it('says Today and Yesterday in UTC, then the date', () => {
    expect(dayLabel(at('2026-12-12T00:10:00Z'), now)).toBe('Today');
    expect(dayLabel(at('2026-12-11T23:59:00Z'), now)).toBe('Yesterday');
    expect(dayLabel(at('2026-12-08T09:00:00Z'), now)).toBe('Tuesday, December 8');
    expect(dayLabel(at('2025-12-08T09:00:00Z'), now)).toBe('Monday, December 8, 2025');
  });
});

describe('groupByDay', () => {
  it('keeps the order and cuts at each UTC day', () => {
    const entries = [
      { id: 1, createdAt: at('2026-12-12T10:00:00Z') },
      { id: 2, createdAt: at('2026-12-12T01:00:00Z') },
      { id: 3, createdAt: at('2026-12-11T22:00:00Z') },
      { id: 4, createdAt: at('2026-12-08T22:00:00Z') },
    ];
    const groups = groupByDay(entries, now);
    expect(groups.map((group) => group.label)).toEqual([
      'Today',
      'Yesterday',
      'Tuesday, December 8',
    ]);
    expect(groups.map((group) => group.entries.map((entry) => entry.id))).toEqual([
      [1, 2],
      [3],
      [4],
    ]);
    expect(groupByDay([], now)).toEqual([]);
  });
});

describe('initials', () => {
  it('takes up to two letters from the address', () => {
    expect(initials('ada.lovelace@example.com')).toBe('AL');
    expect(initials('grace@example.com')).toBe('G');
    expect(initials('j-doe_42@example.com')).toBe('JD');
    expect(initials('')).toBe('?');
  });
});

describe('audit groups', () => {
  it('maps an action to its group and a tone, unknown ones to Other', () => {
    expect(auditActionGroup('project.created')).toBe('Projects');
    expect(auditActionGroup('user.sign_in_failed')).toBe('Account');
    expect(auditActionGroup('something.new')).toBe('Other');
    expect(auditTone('user.sign_in_failed')).toBe('critical');
    expect(auditTone('project.deleted')).toBe('critical');
    expect(auditTone('project.created')).toBe('good');
    expect(auditTone('member.role_changed')).toBe('neutral');
  });
});
