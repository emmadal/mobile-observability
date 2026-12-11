import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests against a production build (`next build && next start`),
 * so the nonce CSP and Server Actions behave as on Vercel. e2e/prepare.ts
 * recreates a throwaway database first; the setup project signs in and sends
 * SDK-shaped envelopes through the real ingest endpoint.
 *
 * Two servers, one build, one database:
 * - dashboard (port 3200) with the hosted flags OFF — the self-hosted default
 *   the existing specs assert;
 * - marketing (port 3210) with PUBLIC_SIGNUP_ENABLED on — the public site.
 *
 *   docker compose up -d db && pnpm --filter @mobile-observability/dashboard test:e2e
 */
const PORT = 3200;
const MARKETING_PORT = 3210;
const baseURL = `http://localhost:${PORT}`;
const marketingBaseURL = `http://localhost:${MARKETING_PORT}`;
const DATABASE_URL = process.env.E2E_DATABASE_URL ?? 'postgres://mobs:mobs@localhost:5433/mobs_e2e';

export default defineConfig({
  testDir: './e2e',
  // One database shared by every spec: run them in order.
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['list']] : 'list',
  use: { baseURL, trace: 'retain-on-failure' },
  projects: [
    { name: 'setup', testMatch: /global\.setup\.ts/ },
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'], storageState: 'e2e/.cache/owner.json' },
      testIgnore: /marketing\.spec\.ts/,
      dependencies: ['setup'],
    },
    {
      // Anonymous visits of the public site, flags on, fresh browser.
      name: 'marketing',
      testMatch: /marketing\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], baseURL: marketingBaseURL },
    },
  ],
  webServer: [
    {
      command: `tsx e2e/prepare.ts && next build && next start -p ${PORT}`,
      url: `${baseURL}/login`,
      timeout: 300_000,
      reuseExistingServer: false,
      stdout: 'ignore',
      stderr: 'pipe',
      env: {
        DATABASE_URL,
        BETTER_AUTH_URL: baseURL,
        BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET ?? 'e2e-only-secret-e2e-only-secret',
        // Pin the hosted flags off for this project: it asserts the
        // self-hosted default, whatever the developer's local .env says.
        PUBLIC_SITE_ENABLED: 'false',
        PUBLIC_SIGNUP_ENABLED: 'false',
        BILLING_ENABLED: 'false',
        NEXT_TELEMETRY_DISABLED: '1',
      },
    },
    {
      // Same build, same database; the flag only opens the public site.
      command: `next start -p ${MARKETING_PORT}`,
      url: `${marketingBaseURL}/login`,
      timeout: 60_000,
      reuseExistingServer: false,
      stdout: 'ignore',
      stderr: 'pipe',
      env: {
        DATABASE_URL,
        BETTER_AUTH_URL: marketingBaseURL,
        BETTER_AUTH_SECRET: process.env.BETTER_AUTH_SECRET ?? 'e2e-only-secret-e2e-only-secret',
        PUBLIC_SITE_ENABLED: 'true',
        PUBLIC_SIGNUP_ENABLED: 'true',
        BILLING_ENABLED: 'false',
        NEXT_TELEMETRY_DISABLED: '1',
      },
    },
  ],
});
