'use server';

import { APIError } from 'better-auth/api';
import { applySetCookies } from 'better-auth/cookies/utils';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { getDb } from '@/db/client';
import { consumeEmailLinkLimit, DASHBOARD_HOME, registerAccount } from '@/features/signup/service';
import { getInvitationForSignup } from '@/features/team/service';
import { isWorkspaceUnclaimed } from '@/lib/auth/access-policy';
import { auth, enabledSocialProviders, type SocialProviderId } from '@/lib/auth/server';
import { isPlanId } from '@/lib/billing/plans';
import { isPublicSignupEnabled } from '@/lib/flags';
import { withMinimumDuration } from '@/lib/min-duration';
import { safeNextPath } from '@/lib/safe-next';
import { slugify } from '@/lib/slug';
import { consumeRateLimit } from '@/server/db/rate-limit';

const credentialsSchema = z.object({
  email: z.email('Enter a valid email address.'),
  // Mirrors betterAuth.minPasswordLength; the server enforces the real rule.
  password: z.string().min(10, 'Password must be at least 10 characters.'),
});

const nameSchema = z.string().trim().min(2, 'Name must be at least 2 characters.').max(80);

const setupSchema = credentialsSchema.extend({
  name: nameSchema,
  organization: z.string().trim().min(2, 'Workspace name must be at least 2 characters.').max(80),
});

const invitationSchema = z.object({
  invitation: z.string().min(1).max(128),
  name: nameSchema,
  password: credentialsSchema.shape.password,
});

const signUpSchema = z.object({ name: nameSchema, email: credentialsSchema.shape.email });

const publicInvitationSchema = invitationSchema.pick({ invitation: true, name: true });

const resetSchema = z.object({
  token: z.string().min(1).max(256),
  password: credentialsSchema.shape.password,
});

export interface AuthFormState {
  error?: string;
  fieldErrors?: Partial<Record<'name' | 'email' | 'password' | 'organization', string>>;
  /** Public sign-up: a verification link was emailed to this address. */
  sent?: { email: string };
}

/**
 * Client IP for rate limits. Vercel sets x-real-ip (and overwrites
 * x-forwarded-for) itself, so clients cannot spoof it there; self-hosted
 * deployments must have their proxy set x-real-ip.
 */
async function clientIp(): Promise<string | null> {
  const requestHeaders = await headers();
  return (
    requestHeaders.get('x-real-ip')?.trim() ||
    requestHeaders.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    null
  );
}

function fieldErrors(error: z.ZodError): AuthFormState['fieldErrors'] {
  const flattened: AuthFormState['fieldErrors'] = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? '');
    if (key in { name: 1, email: 1, password: 1, organization: 1 }) {
      const slot = key as keyof NonNullable<AuthFormState['fieldErrors']>;
      flattened[slot] ??= issue.message;
    }
  }
  return flattened;
}

/**
 * Maps Better Auth errors to form messages. 4xx responses carry user-facing
 * messages (duplicate email, taken slug); anything else is generic so we do
 * not leak server internals to the browser.
 */
function formError(error: APIError): string {
  const statusCode = Number(error.statusCode ?? 500);
  if (statusCode < 500 && error.message) return error.message;
  return 'Something went wrong. Please try again.';
}

/**
 * Creates the account and returns request headers carrying its fresh session.
 * `asResponse` still runs the nextCookies hook (the session cookie lands in
 * this action's cookie store, signing the visitor in) while returning the
 * Set-Cookie headers needed to continue under the new session.
 */
async function createAccount(body: {
  name: string;
  email: string;
  password: string;
}): Promise<Headers | { error: string }> {
  const response = await auth.api.signUpEmail({ body, asResponse: true });
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { message?: string } | null;
    return { error: payload?.message ?? 'The account could not be created. Please try again.' };
  }
  const requestHeaders = new Headers(await headers());
  applySetCookies(requestHeaders, response.headers.getSetCookie());
  return requestHeaders;
}

/** First-run setup: the first account creates the workspace and owns it. */
export async function setUpWorkspace(
  _state: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = setupSchema.safeParse({
    name: formData.get('name'),
    email: formData.get('email'),
    password: formData.get('password'),
    organization: formData.get('organization'),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  if (!(await isWorkspaceUnclaimed())) {
    return { error: 'This workspace is already set up. Sign in, or ask its owner for an invite.' };
  }

  const { name, email, password, organization } = parsed.data;
  try {
    const session = await createAccount({ name, email, password });
    if ('error' in session) return session;
    await auth.api.createOrganization({
      body: { name: organization, slug: slugify(organization) },
      headers: session,
    });
  } catch (error) {
    if (error instanceof APIError) return { error: formError(error) };
    throw error;
  }

  redirect(DASHBOARD_HOME);
}

/** Public sign-up: creates the account and emails its verification link. */
export async function signUp(_state: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = signUpSchema.safeParse({
    name: formData.get('name'),
    email: formData.get('email'),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const plan = formData.get('plan');
  const result = await registerAccount({
    ...parsed.data,
    plan: isPlanId(plan) ? plan : null,
    ip: await clientIp(),
  });
  if (!result.ok) return { error: result.error };
  return { sent: { email: parsed.data.email } };
}

/** Signed-in invitee (public sign-up): joins the organization of the link. */
export async function joinInvitation(formData: FormData): Promise<void> {
  const invitationId = String(formData.get('invitation') ?? '').slice(0, 128);
  await auth.api.acceptInvitation({ body: { invitationId }, headers: await headers() });
  redirect(DASHBOARD_HOME);
}

/** Invitation link: creates the invitee's account and joins the organization. */
export async function acceptInvitation(
  _state: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  // Public sign-up: the invitee proves the address by choosing a password
  // from the emailed link, then joins on /join/[id].
  if (isPublicSignupEnabled()) {
    const publicParsed = publicInvitationSchema.safeParse({
      invitation: formData.get('invitation'),
      name: formData.get('name'),
    });
    if (!publicParsed.success) return { fieldErrors: fieldErrors(publicParsed.error) };
    const pending = await getInvitationForSignup(publicParsed.data.invitation);
    if (!pending) {
      return { error: 'This invite link has expired or was revoked. Ask for a new one.' };
    }
    const result = await registerAccount({
      name: publicParsed.data.name,
      email: pending.email,
      plan: null,
      ip: await clientIp(),
      next: `/join/${pending.id}`,
    });
    if (!result.ok) return { error: result.error };
    return { sent: { email: pending.email } };
  }

  const parsed = invitationSchema.safeParse({
    invitation: formData.get('invitation'),
    name: formData.get('name'),
    password: formData.get('password'),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  const invitation = await getInvitationForSignup(parsed.data.invitation);
  if (!invitation) {
    return { error: 'This invite link has expired or was revoked. Ask for a new one.' };
  }

  try {
    const session = await createAccount({
      name: parsed.data.name,
      email: invitation.email,
      password: parsed.data.password,
    });
    if ('error' in session) return session;
    await auth.api.acceptInvitation({
      body: { invitationId: invitation.id },
      headers: session,
    });
  } catch (error) {
    if (error instanceof APIError) return { error: formError(error) };
    throw error;
  }

  redirect(DASHBOARD_HOME);
}

/** Sign-in attempts per address and per client IP, every 10 minutes. */
const SIGN_IN_LIMITS = { perEmail: 10, perIp: 30, windowSeconds: 600 } as const;
/** Second-step (2FA) attempts per client IP, every 10 minutes. */
const TWO_FACTOR_LIMIT_PER_IP = 20;
const TOO_MANY_ATTEMPTS = 'Too many attempts. Wait a few minutes and try again.';

export async function signIn(_state: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = credentialsSchema.safeParse({
    email: formData.get('email'),
    password: formData.get('password'),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  // auth.api calls skip Better Auth's HTTP rate limiter, so password guessing
  // is bounded here: per address (targeted) and per IP (spraying).
  const db = getDb();
  const ip = await clientIp();
  const email = parsed.data.email.toLowerCase();
  const allowed =
    (await consumeRateLimit(
      db,
      `sign-in:email:${email}`,
      SIGN_IN_LIMITS.perEmail,
      SIGN_IN_LIMITS.windowSeconds,
    )) &&
    (!ip ||
      (await consumeRateLimit(
        db,
        `sign-in:ip:${ip}`,
        SIGN_IN_LIMITS.perIp,
        SIGN_IN_LIMITS.windowSeconds,
      )));
  if (!allowed) return { error: TOO_MANY_ATTEMPTS };

  let twoFactorPending = false;
  try {
    // Request headers let the twoFactor plugin read a trusted-device cookie.
    const result = await auth.api.signInEmail({ body: parsed.data, headers: await headers() });
    twoFactorPending = 'twoFactorRedirect' in result && result.twoFactorRedirect === true;
  } catch (error) {
    if (error instanceof APIError) {
      if (Number(error.statusCode) === 403) {
        return {
          error: 'Verify your email first. We just sent you a new link.',
        };
      }
      return { error: formError(error) };
    }
    throw error;
  }

  const next = safeNextPath(formData.get('next'), DASHBOARD_HOME);
  // Password accepted, second factor pending: no session exists yet, only a
  // signed 10-minute challenge cookie.
  if (twoFactorPending) redirect(`/two-factor?${new URLSearchParams({ next })}`);
  redirect(next);
}

export interface TwoFactorFormState {
  error?: string;
}

const twoFactorSchema = z.object({
  method: z.enum(['totp', 'backup']),
  code: z
    .string()
    .trim()
    .transform((value) => value.replaceAll(/\s+/g, ''))
    .pipe(z.string().min(6).max(32)),
  trustDevice: z.literal('on').optional(),
});

/** Second sign-in step: an authenticator code or a single-use backup code. */
export async function verifyTwoFactorSignIn(
  _state: TwoFactorFormState,
  formData: FormData,
): Promise<TwoFactorFormState> {
  const parsed = twoFactorSchema.safeParse({
    method: formData.get('method'),
    code: formData.get('code') ?? '',
    trustDevice: formData.get('trustDevice') ?? undefined,
  });
  if (!parsed.success) return { error: 'Enter the code from your authenticator app.' };

  const ip = await clientIp();
  if (
    ip &&
    !(await consumeRateLimit(getDb(), `two-factor:ip:${ip}`, TWO_FACTOR_LIMIT_PER_IP, 600))
  ) {
    return { error: TOO_MANY_ATTEMPTS };
  }

  const body = { code: parsed.data.code, trustDevice: parsed.data.trustDevice === 'on' };
  try {
    const requestHeaders = await headers();
    if (parsed.data.method === 'totp') {
      await auth.api.verifyTOTP({ body, headers: requestHeaders });
    } else {
      await auth.api.verifyBackupCode({ body, headers: requestHeaders });
    }
  } catch (error) {
    if (error instanceof APIError) {
      const status = Number(error.statusCode);
      if (status === 401 && /two.?factor|cookie|session/i.test(error.message ?? '')) {
        return { error: 'This sign-in expired. Go back and sign in again.' };
      }
      if (status === 429 || /lock/i.test(error.message ?? '')) return { error: TOO_MANY_ATTEMPTS };
      return {
        error:
          parsed.data.method === 'totp'
            ? 'That code is not valid. Check the time on your phone and try again.'
            : 'That backup code is not valid or was already used.',
      };
    }
    throw error;
  }
  redirect(safeNextPath(formData.get('next'), DASHBOARD_HOME));
}

export async function signOut(): Promise<void> {
  await auth.api.signOut({ headers: await headers() });
  redirect('/login');
}

/** Emails a reset link; the answer never says whether the address exists. */
export async function requestPasswordReset(
  _state: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = credentialsSchema.shape.email.safeParse(formData.get('email'));
  if (!parsed.success) return { fieldErrors: { email: parsed.error.issues[0]?.message } };
  const allowed = await consumeRateLimit(
    getDb(),
    `reset:${(await clientIp()) ?? 'unknown'}`,
    5,
    3600,
  );
  if (!allowed) return { error: 'Too many requests. Try again in an hour.' };
  const email = parsed.data;
  // Same answer and timing whether or not the address has an account.
  await withMinimumDuration(800, async () => {
    if (await consumeEmailLinkLimit(email, await clientIp())) {
      await auth.api.requestPasswordReset({ body: { email, redirectTo: '/reset-password' } });
    }
  });
  return { sent: { email } };
}

export async function resetPassword(
  _state: AuthFormState,
  formData: FormData,
): Promise<AuthFormState> {
  const parsed = resetSchema.safeParse({
    token: formData.get('token'),
    password: formData.get('password'),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  try {
    await auth.api.resetPassword({
      body: { token: parsed.data.token, newPassword: parsed.data.password },
    });
  } catch (error) {
    if (error instanceof APIError && Number(error.statusCode) < 500) {
      return { error: 'This link has expired or was already used. Ask for a new one.' };
    }
    throw error;
  }
  // No automatic sign-in: a link someone else generated for their own account
  // must not sign this browser into it (login CSRF). Sign in, then continue.
  const next = safeNextPath(formData.get('next'), '');
  redirect(`/login?${new URLSearchParams({ reset: '1', ...(next ? { next } : {}) })}`);
}

/**
 * Google / GitHub: starts the provider redirect. New accounts land on `next`
 * (the dashboard, Billing for a picked plan, or the join page of an
 * invitation); errors come back to /login?error=<code>.
 */
export async function signInWithProvider(formData: FormData): Promise<void> {
  const provider = formData.get('provider');
  if (!enabledSocialProviders().includes(provider as SocialProviderId)) redirect('/login');
  const next = safeNextPath(formData.get('next'), DASHBOARD_HOME);
  const plan = formData.get('plan');
  const newUserNext =
    isPlanId(plan) && plan !== 'free' ? `/settings?upgrade=${plan}#billing` : next;
  const { url } = await auth.api.signInSocial({
    body: {
      provider: provider as SocialProviderId,
      callbackURL: next,
      newUserCallbackURL: newUserNext,
      errorCallbackURL: '/login',
    },
    headers: await headers(),
  });
  if (!url) redirect('/login?error=oauth_provider_not_found');
  redirect(url);
}
