import 'server-only';

import { randomBytes } from 'node:crypto';
import { APIError } from 'better-auth/api';
import { eq, sql } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { user } from '@/db/schema';
import { isMailConfigured } from '@/lib/auth/mailer';
import { auth } from '@/lib/auth/server';
import type { PlanId } from '@/lib/billing/plans';
import { isPublicSignupEnabled } from '@/lib/flags';
import { withMinimumDuration } from '@/lib/min-duration';
import { consumeRateLimit } from '@/server/db/rate-limit';

/** Sign-up attempts allowed per IP address and hour (AC-16). */
export const SIGNUPS_PER_IP_PER_HOUR = 5;

/** Links sent to one address per hour (sign-up and password reset together). */
export const LINKS_PER_EMAIL_PER_HOUR = 3;

/** Every sign-up answer takes at least this long (no timing side channel). */
const MIN_RESPONSE_MS = 800;

/** Where a new account lands once its password is set. */
export const DASHBOARD_HOME = '/overview';

export type RegisterResult =
  | { ok: true }
  | { ok: false; status: 403 | 429 | 503 | 400; error: string };

/** Where the emailed link sends the account after it chose its password. */
export function setPasswordPath(next: string): string {
  return `/reset-password?${new URLSearchParams({ welcome: '1', next })}`;
}

/**
 * Public sign-up (email). The account is created with a random password that
 * nobody knows, and the only way in is the emailed link, where the owner of the
 * inbox chooses the password (which also verifies the address). So nobody can
 * pre-register someone else's address with a password they know
 * (pre-hijacking), and signing up again for an existing address only sends a
 * new link to that inbox. The answer never says whether the address exists.
 */
export async function registerAccount(input: {
  name: string;
  email: string;
  plan: PlanId | null;
  ip: string | null;
  /** Where the account goes after choosing its password. */
  next?: string;
}): Promise<RegisterResult> {
  if (!isPublicSignupEnabled()) {
    return { ok: false, status: 403, error: 'Accounts are created by invitation.' };
  }
  if (!isMailConfigured() && process.env.NODE_ENV === 'production') {
    console.error('[signup] public sign-up is on but RESEND_API_KEY / MAIL_FROM are missing');
    return { ok: false, status: 503, error: 'Sign-up is unavailable right now. Try again later.' };
  }
  const db = getDb();
  const allowed = await consumeRateLimit(
    db,
    `signup:${input.ip ?? 'unknown'}`,
    SIGNUPS_PER_IP_PER_HOUR,
    60 * 60,
  );
  if (!allowed) {
    return { ok: false, status: 429, error: 'Too many sign-up attempts. Try again in an hour.' };
  }

  const email = input.email.trim().toLowerCase();
  return withMinimumDuration(MIN_RESPONSE_MS, () => createAndSendLink(input, email));
}

/** Per-address limit on emailed links; true when another one may go out. */
export function consumeEmailLinkLimit(email: string): Promise<boolean> {
  return consumeRateLimit(
    getDb(),
    `email-link:${email.trim().toLowerCase()}`,
    LINKS_PER_EMAIL_PER_HOUR,
    60 * 60,
  );
}

async function createAndSendLink(
  input: { name: string; plan: PlanId | null; next?: string },
  email: string,
): Promise<RegisterResult> {
  const db = getDb();
  const [existing] = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(sql`lower(${user.email})`, email))
    .limit(1);
  if (!existing) {
    try {
      await auth.api.signUpEmail({
        body: { name: input.name, email, password: randomBytes(32).toString('base64url') },
      });
    } catch (error) {
      if (!(error instanceof APIError)) throw error;
      // A concurrent sign-up for the same address won the race: send the link.
      if (Number(error.statusCode) !== 422 && error.body?.code !== 'USER_ALREADY_EXISTS') {
        if (Number(error.statusCode) < 500 && error.message) {
          return { ok: false, status: 400, error: error.message };
        }
        throw error;
      }
    }
  }

  const next =
    input.next ??
    (input.plan && input.plan !== 'free'
      ? `/settings?upgrade=${input.plan}#billing`
      : DASHBOARD_HOME);
  // Over the per-address limit the answer is still "check your inbox".
  if (await consumeEmailLinkLimit(email)) {
    await auth.api.requestPasswordReset({ body: { email, redirectTo: setPasswordPath(next) } });
  }
  return { ok: true };
}
