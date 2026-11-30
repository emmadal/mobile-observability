import 'server-only';

import { APIError } from 'better-auth/api';
import { getDb } from '@/db/client';
import { isMailConfigured } from '@/lib/auth/mailer';
import { auth } from '@/lib/auth/server';
import type { PlanId } from '@/lib/billing/plans';
import { isPublicSignupEnabled } from '@/lib/flags';
import { consumeRateLimit } from '@/server/db/rate-limit';

/** Sign-up attempts allowed per IP address and hour (AC-16). */
export const SIGNUPS_PER_IP_PER_HOUR = 5;

/** Where a freshly verified account lands. */
export const DASHBOARD_HOME = '/overview';

export type RegisterResult =
  | { ok: true }
  | { ok: false; status: 403 | 429 | 503 | 400; error: string };

/**
 * Public sign-up (email + password). The account cannot sign in until it
 * follows the verification link, which signs it in and opens the dashboard
 * (or Billing, to start the plan picked on /pricing).
 *
 * The answer is the same whether or not the address already has an account,
 * so sign-up cannot be used to discover who is registered.
 */
export async function registerAccount(input: {
  name: string;
  email: string;
  password: string;
  plan: PlanId | null;
  ip: string | null;
  /** Where the verification link lands (default: the dashboard or Billing). */
  callbackURL?: string;
}): Promise<RegisterResult> {
  if (!isPublicSignupEnabled()) {
    return { ok: false, status: 403, error: 'Accounts are created by invitation.' };
  }
  if (!isMailConfigured() && process.env.NODE_ENV === 'production') {
    console.error('[signup] public sign-up is on but RESEND_API_KEY / MAIL_FROM are missing');
    return { ok: false, status: 503, error: 'Sign-up is unavailable right now. Try again later.' };
  }
  const allowed = await consumeRateLimit(
    getDb(),
    `signup:${input.ip ?? 'unknown'}`,
    SIGNUPS_PER_IP_PER_HOUR,
    60 * 60,
  );
  if (!allowed) {
    return { ok: false, status: 429, error: 'Too many sign-up attempts. Try again in an hour.' };
  }

  const callbackURL =
    input.callbackURL ??
    (input.plan && input.plan !== 'free'
      ? `/settings?upgrade=${input.plan}#billing`
      : DASHBOARD_HOME);
  try {
    await auth.api.signUpEmail({
      body: { name: input.name, email: input.email, password: input.password, callbackURL },
    });
  } catch (error) {
    if (!(error instanceof APIError)) throw error;
    const status = Number(error.statusCode ?? 500);
    // An existing address gets the same answer as a new one (no enumeration).
    if (status === 422 || error.body?.code === 'USER_ALREADY_EXISTS') return { ok: true };
    if (status < 500 && error.message) return { ok: false, status: 400, error: error.message };
    throw error;
  }
  return { ok: true };
}
