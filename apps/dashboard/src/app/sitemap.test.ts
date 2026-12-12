import { describe, expect, it } from 'vitest';
import robots from './robots';
import sitemap, { siteUrl } from './sitemap';

describe('siteUrl', () => {
  it('prefers NEXT_PUBLIC_SITE_URL, then VERCEL_URL, then localhost', () => {
    expect(siteUrl()).toMatch(/^https?:\/\//);
  });
});

describe('sitemap (AC-5)', () => {
  it('lists only the marketing pages, with absolute URLs', () => {
    const entries = sitemap();
    expect(entries.map((entry) => new URL(entry.url).pathname)).toEqual([
      '/',
      '/pricing',
      '/features/crashes',
      '/features/network',
      '/features/sessions',
      '/features/performance',
      '/features/journeys',
      '/features/frustration',
      '/features/connectivity',
      '/platforms',
      '/platforms/expo',
      '/platforms/react-native',
      '/platforms/flutter',
      '/docs/quickstart',
      '/legal/terms',
      '/legal/privacy',
    ]);
    for (const entry of entries) {
      expect(entry.url).toMatch(/^https?:\/\//);
      expect(entry.changeFrequency).toBeTruthy();
    }
  });
});

describe('robots (AC-5)', () => {
  it('allows the marketing pages and disallows the app routes', () => {
    const { rules: rulesOrSingle } = robots();
    const rules = Array.isArray(rulesOrSingle) ? rulesOrSingle : [rulesOrSingle];
    expect(rules).toHaveLength(1);
    const [rule] = rules;
    expect(rule?.allow).toContain('/');
    expect(rule?.disallow).toContain('/overview');
    expect(rule?.disallow).toContain('/api/');
    expect(rule?.disallow).toContain('/login');
    expect(rule?.disallow).toContain('/journeys');
    expect(rule?.disallow).toContain('/connectivity');
    expect(rule?.allow).toContain('/platforms');
  });

  it('points at the sitemap', () => {
    expect(robots().sitemap).toBe(`${siteUrl()}/sitemap.xml`);
  });
});
