import { describe, expect, it } from 'vitest';
import { projectStatus, SILENT_AFTER_MS } from './project-status';

const now = Date.parse('2026-12-12T12:00:00Z');

describe('projectStatus', () => {
  it('is paused when the SDK kill switch is off, whatever the data', () => {
    expect(projectStatus(false, new Date(now - 1000), now)).toBe('paused');
  });

  it('waits for the first event before any data', () => {
    expect(projectStatus(true, null, now)).toBe('waiting');
  });

  it('reports while data arrived within the last 24 hours', () => {
    expect(projectStatus(true, new Date(now - 5 * 60_000), now)).toBe('reporting');
    expect(projectStatus(true, new Date(now - SILENT_AFTER_MS + 1), now)).toBe('reporting');
  });

  it('turns silent after 24 hours without data', () => {
    expect(projectStatus(true, new Date(now - SILENT_AFTER_MS - 1), now)).toBe('silent');
  });
});
