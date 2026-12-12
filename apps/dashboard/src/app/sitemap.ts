import type { MetadataRoute } from 'next';

/** The site's public origin (OG images, sitemap, robots). */
export function siteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL;
  if (configured) return configured.replace(/\/+$/, '');
  const vercel = process.env.VERCEL_URL;
  if (vercel) return `https://${vercel}`;
  return 'http://localhost:3000';
}

/**
 * The marketing pages only (AC-5): the dashboard routes need no indexing and
 * are disallowed in robots.ts.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  const paths = [
    { path: '/', priority: 1, changeFrequency: 'monthly' as const },
    { path: '/pricing', priority: 0.9, changeFrequency: 'monthly' as const },
    { path: '/features/crashes', priority: 0.8, changeFrequency: 'monthly' as const },
    { path: '/features/network', priority: 0.8, changeFrequency: 'monthly' as const },
    { path: '/features/sessions', priority: 0.8, changeFrequency: 'monthly' as const },
    { path: '/features/performance', priority: 0.8, changeFrequency: 'monthly' as const },
    { path: '/features/journeys', priority: 0.8, changeFrequency: 'monthly' as const },
    { path: '/features/frustration', priority: 0.8, changeFrequency: 'monthly' as const },
    { path: '/features/connectivity', priority: 0.8, changeFrequency: 'monthly' as const },
    { path: '/platforms', priority: 0.8, changeFrequency: 'monthly' as const },
    { path: '/platforms/expo', priority: 0.7, changeFrequency: 'monthly' as const },
    { path: '/platforms/react-native', priority: 0.7, changeFrequency: 'monthly' as const },
    { path: '/platforms/flutter', priority: 0.7, changeFrequency: 'monthly' as const },
    { path: '/docs/quickstart', priority: 0.8, changeFrequency: 'monthly' as const },
    { path: '/legal/terms', priority: 0.2, changeFrequency: 'yearly' as const },
    { path: '/legal/privacy', priority: 0.2, changeFrequency: 'yearly' as const },
  ];
  return paths.map((entry) => ({
    url: `${base}${entry.path}`,
    lastModified: new Date(),
    changeFrequency: entry.changeFrequency,
    priority: entry.priority,
  }));
}
