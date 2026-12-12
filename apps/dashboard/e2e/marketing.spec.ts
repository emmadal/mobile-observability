import { expect, test } from '@playwright/test';
import { collectPageErrors } from './helpers';

/** The public site with the hosted flags on; runs against the marketing server. */

const PAGES = [
  '/',
  '/pricing',
  '/docs/quickstart',
  '/platforms',
  '/platforms/expo',
  '/platforms/react-native',
  '/platforms/flutter',
  '/legal/terms',
  '/legal/privacy',
];
const FEATURES = [
  'crashes',
  'network',
  'sessions',
  'performance',
  'journeys',
  'frustration',
  'connectivity',
];

// AC-1: anonymous GET returns 200 for every public path, with no console
// errors (a CSP violation — an inline style, a script without a nonce —
// shows up here), AC-5: unique titles and meta descriptions.
for (const path of [...PAGES, ...FEATURES.map((slug) => `/features/${slug}`)]) {
  test(`GET ${path} renders 200 with zero page errors`, async ({ page }) => {
    const errors = collectPageErrors(page);
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    expect(errors).toEqual([]);
  });
}

test('every page has a unique title and a description', async ({ page }) => {
  const titles = new Set<string>();
  for (const path of [...PAGES, ...FEATURES.map((slug) => `/features/${slug}`)]) {
    await page.goto(path);
    const title = await page.title();
    expect(title, `${path} title`).not.toBe('');
    expect(titles.has(title), `duplicate title: ${title}`).toBe(false);
    titles.add(title);
    const description = await page.locator('meta[name="description"]').getAttribute('content');
    expect(description, `${path} description`).toBeTruthy();
  }
});

// AC-4: with reduced motion, no element of the public site moves.
test('reduced motion leaves no animation or transition running', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  for (const path of ['/', '/pricing']) {
    await page.goto(path);
    const moving = await page.evaluate(() => {
      const movingElements: string[] = [];
      for (const element of document.querySelectorAll('.marketing, .marketing *')) {
        const style = getComputedStyle(element);
        if (style.animationDuration !== '0s' || style.transitionDuration !== '0s') {
          movingElements.push(
            `${element.tagName.toLowerCase()}.${element.className} ${style.animationDuration} ${style.transitionDuration}`,
          );
        }
      }
      return movingElements;
    });
    expect(moving, path).toEqual([]);
  }
  await context.close();
});

test('the home page links every feature, the platforms, pricing, docs and sign-up', async ({
  page,
}) => {
  await page.goto('/');
  for (const slug of FEATURES) {
    await expect(page.locator(`a[href="/features/${slug}"]`).first()).toBeAttached();
  }
  for (const slug of ['expo', 'react-native', 'flutter']) {
    await expect(page.locator(`a[href="/platforms/${slug}"]`).first()).toBeAttached();
  }
  await expect(page.getByRole('link', { name: /sign up/i }).first()).toBeAttached();
  await expect(page.getByRole('link', { name: /quickstart/i }).first()).toBeAttached();
  await page.goto('/pricing');
  await expect(page.getByRole('heading', { name: 'Starter' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Enterprise' })).toBeVisible();
});

// AC-2: a signed-in visitor on / sees the landing page, with a dashboard link
// instead of the sign-up buttons (cookies ignore ports, so the dashboard
// project's stored owner session works on this server too).
test.describe('a signed-in visitor on /', () => {
  test.use({ storageState: 'e2e/.cache/owner.json' });
  test('sees the landing page with an open-dashboard link', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByRole('link', { name: /open dashboard/i })).toBeVisible();
    await expect(page.getByRole('link', { name: /sign up/i })).toHaveCount(0);
  });
});
