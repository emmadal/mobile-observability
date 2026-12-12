import { describe, expect, it } from 'vitest';
import { formatBytes, formatOfflineTime } from './format';

describe('connectivity format', () => {
  it('counts bytes the way data plans do', () => {
    expect(formatBytes(null)).toBe('–');
    expect(formatBytes(96)).toBe('96 B');
    expect(formatBytes(820_400)).toBe('820 KB');
    expect(formatBytes(1_400_000)).toBe('1.4 MB');
    expect(formatBytes(2_300_000_000)).toBe('2.3 GB');
  });

  it('reads offline time in minutes and hours', () => {
    expect(formatOfflineTime(null)).toBe('–');
    expect(formatOfflineTime(38_200)).toBe('38 s');
    expect(formatOfflineTime(252_000)).toBe('4 min 12 s');
    expect(formatOfflineTime(3_900_000)).toBe('1 h 05 min');
  });
});
