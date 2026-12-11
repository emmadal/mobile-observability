/**
 * Hosted-product switches. Both default off, which keeps a self-hosted
 * instance exactly as before: invite-only accounts, no plans, no limits.
 *
 * Read at call time (not cached) so tests can flip them with vi.stubEnv.
 */

/** The public marketing site at / (pricing, features, docs, legal). */
export function isPublicSiteEnabled(): boolean {
  return process.env.PUBLIC_SITE_ENABLED === 'true' || isPublicSignupEnabled();
}

/** Anyone can create an account (email, Google, GitHub) and gets a personal organization. */
export function isPublicSignupEnabled(): boolean {
  return process.env.PUBLIC_SIGNUP_ENABLED === 'true';
}

/** Plans, Stripe billing and plan limits are enforced. */
export function isBillingEnabled(): boolean {
  return process.env.BILLING_ENABLED === 'true';
}
