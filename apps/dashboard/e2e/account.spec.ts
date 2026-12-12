import { expect, test } from '@playwright/test';
import { collectPageErrors } from './helpers';

let errors: string[] = [];
test.beforeEach(({ page }) => {
  errors = collectPageErrors(page);
});
test.afterEach(() => {
  expect(errors).toEqual([]);
});

test('the account is split into an overview, security and sign-in methods', async ({ page }) => {
  await page.goto('/account');
  const tabs = page.getByRole('navigation', { name: 'Account sections' });
  await expect(tabs.getByRole('link', { name: 'Overview' })).toHaveAttribute(
    'aria-current',
    'page',
  );
  await expect(page.getByRole('heading', { name: 'Protect your account' })).toBeVisible();
  await expect(page.getByRole('link', { name: /Two-factor authentication/ })).toBeVisible();

  await tabs.getByRole('link', { name: 'Password & security' }).click();
  await expect(page).toHaveURL(/\/account\/security$/);
  await expect(page.getByRole('heading', { name: 'Two-factor authentication' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Passkeys' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Password', exact: true })).toBeVisible();

  await tabs.getByRole('link', { name: 'Sign-in methods' }).click();
  await expect(page).toHaveURL(/\/account\/connections$/);
  await expect(page.getByRole('heading', { name: 'Sign-in methods' })).toBeVisible();
  await expect(page.getByText('Email and password')).toBeVisible();
});
