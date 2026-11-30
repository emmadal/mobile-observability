import { describe, expect, it } from 'vitest';
import { safeNextPath } from './safe-next';

describe('safeNextPath', () => {
  it('keeps same-origin paths with their query and hash', () => {
    expect(safeNextPath('/settings?upgrade=starter#billing')).toBe(
      '/settings?upgrade=starter#billing',
    );
    expect(safeNextPath('/join/abc')).toBe('/join/abc');
  });

  it.each([
    '//evil.com',
    '/\t/evil.com',
    '/\n/evil.com',
    '/\\evil.com',
    '\\\\evil.com',
    'https://evil.com',
    'javascript:alert(1)',
    ' /settings',
    '/%2F%2Fevil.com/x',
    '/.//evil.com',
    '/..//evil.com',
    '/a/../..//evil.com',
    '/./\u002f/evil.com',
    '',
  ])('rejects %j', (raw) => {
    const result = safeNextPath(raw);
    expect(result.startsWith('/')).toBe(true);
    expect(result.startsWith('//')).toBe(false);
    expect(new URL(result, 'https://app.example').host).toBe('app.example');
  });

  it('falls back for non-strings and very long values', () => {
    expect(safeNextPath(null, '/overview')).toBe('/overview');
    expect(safeNextPath(`/${'a'.repeat(600)}`, '/overview')).toBe('/overview');
  });
});
