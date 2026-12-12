import type { MetadataRoute } from 'next';
import { siteUrl } from './sitemap';

/** The app routes are nobody's search result (AC-5). */
const APP_PATHS = [
  '/overview',
  '/issues',
  '/sessions',
  '/journeys',
  '/network',
  '/connectivity',
  '/events',
  '/performance',
  '/releases',
  '/users',
  '/settings',
  '/account',
  '/login',
  '/signup',
  '/join',
  '/forgot-password',
  '/reset-password',
  '/api/',
];

export default function robots(): MetadataRoute.Robots {
  const base = siteUrl();
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/pricing', '/features/', '/platforms', '/docs/quickstart', '/legal/'],
        disallow: APP_PATHS,
      },
    ],
    sitemap: `${base}/sitemap.xml`,
  };
}
