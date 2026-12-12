import { expect, test } from '@playwright/test';
import { collectPageErrors } from './helpers';

let errors: string[] = [];
test.beforeEach(({ page }) => {
  errors = collectPageErrors(page);
});
test.afterEach(() => {
  // The sheet renders client-side only: no CSP violation or hydration error.
  expect(errors).toEqual([]);
});

test('a project is created from the guided sheet and shows the keys of its platform', async ({
  page,
}) => {
  await page.goto('/settings');
  await page.getByRole('button', { name: 'New project' }).click();

  const sheet = page.getByRole('dialog');
  await expect(sheet.getByRole('heading', { name: 'Create a project' })).toBeVisible();
  await sheet.getByRole('button', { name: 'Get started' }).click();

  await expect(sheet.getByText('What is the app built with?')).toBeVisible();
  const next = sheet.getByRole('button', { name: 'Continue' });
  await expect(next).toBeDisabled();
  await sheet.getByRole('radio', { name: /Flutter/ }).check({ force: true });
  await next.click();

  await sheet.getByLabel('Project name').fill('E2E Wallet');
  await sheet.getByRole('button', { name: 'Create project' }).click();
  await expect(sheet.getByRole('status')).toBeVisible();

  await expect(sheet.getByText('E2E Wallet is ready')).toBeVisible();
  await expect(sheet.getByText('--dart-define flags')).toBeVisible();
  await expect(sheet.locator('pre').filter({ hasText: 'MOBS_KEY=mobs_pk_fl_' })).toBeVisible();
  await sheet.getByRole('button', { name: 'Done' }).click();
  await expect(sheet).toBeHidden();

  await expect(page.getByRole('heading', { name: 'E2E Wallet' })).toBeVisible();

  // The card opens the project: keys and setup for its platform, and a danger zone.
  await page.getByRole('link', { name: /E2E Wallet/ }).click();
  await expect(page).toHaveURL(/\/settings\/projects\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { name: 'E2E Wallet' })).toBeVisible();
  await expect(page.getByText('Waiting for data')).toBeVisible();
  await expect(page.getByText('--dart-define flags')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Rotate the Flutter key' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Delete project' })).toBeVisible();
});

test('settings sections each have their own page', async ({ page }) => {
  for (const [tab, heading] of [
    ['Alerts', /alert/i],
    ['Notifications', /notification/i],
    ['People', 'People'],
    ['Audit log', 'Audit log'],
  ] as const) {
    await page.goto('/settings');
    await page
      .getByRole('navigation', { name: 'Settings sections' })
      .getByRole('link', { name: tab })
      .click();
    await expect(
      page.getByRole('navigation', { name: 'Settings sections' }).getByRole('link', { name: tab }),
    ).toHaveAttribute('aria-current', 'page');
    await expect(page.getByRole('heading', { name: heading }).first()).toBeVisible();
  }
});

test('the audit log groups entries by day', async ({ page }) => {
  await page.goto('/settings/audit');
  await expect(page.getByRole('heading', { name: 'Audit log' })).toBeVisible();
  const today = page.getByRole('region', { name: 'Today' });
  await expect(today.getByText('Signed in').first()).toBeVisible();
  await page.getByRole('combobox', { name: 'Filter by action' }).click();
  await page.getByRole('option', { name: 'Signed in' }).click();
  await expect(page).toHaveURL(/logAction=user\.sign_in/);
  await expect(
    page.getByRole('region', { name: 'Today' }).getByText('Signed in').first(),
  ).toBeVisible();
});
