'use server';

import { APIError } from 'better-auth/api';
import { applySetCookies } from 'better-auth/cookies/utils';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { getDb } from '@/db/client';
import { DASHBOARD_HOME, registerAccount } from '@/features/signup/service';
import { getInvitationForSignup } from '@/features/team/service';
import { isWorkspaceUnclaimed } from '@/lib/auth/access-policy';
import { auth } from '@/lib/auth/server';
import { isPlanId } from '@/lib/billing/plans';
import { isPublicSignupEnabled } from '@/lib/flags';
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

const signUpSchema = credentialsSchema.extend({ name: nameSchema });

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

/** Client IP as seen by the Vercel edge (first X-Forwarded-For hop). */
async function clientIp(): Promise<string | null> {
  const requestHeaders = await headers();
  const forwarded = requestHeaders.get('x-forwarded-for')?.split(',')[0]?.trim();
  return forwarded || requestHeaders.get('x-real-ip') || null;
}

/** Same-origin relative paths only; blocks protocol-relative //host and \ tricks. */
function safeNextPath(raw: FormDataEntryValue | null): string {
  if (typeof raw !== 'string') return '/';
  const path = raw.slice(0, 512);
  return path.startsWith('/') && !path.startsWith('//') && !path.includes('\\') ? path : '/';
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

  redirect('/');
}

/** Public sign-up: creates the account and emails its verification link. */
export async function signUp(_state: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = signUpSchema.safeParse({
    name: formData.get('name'),
    email: formData.get('email'),
    password: formData.get('password'),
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

  // Public sign-up: the address must be proven first; the verification link
  // signs the invitee in on the join page.
  if (isPublicSignupEnabled()) {
    const result = await registerAccount({
      name: parsed.data.name,
      email: invitation.email,
      password: parsed.data.password,
      plan: null,
      ip: await clientIp(),
      callbackURL: `/join/${invitation.id}`,
    });
    if (!result.ok) return { error: result.error };
    return { sent: { email: invitation.email } };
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

  redirect('/');
}

export async function signIn(_state: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = credentialsSchema.safeParse({
    email: formData.get('email'),
    password: formData.get('password'),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  try {
    await auth.api.signInEmail({ body: parsed.data });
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

  redirect(safeNextPath(formData.get('next')));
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
  await auth.api.requestPasswordReset({
    body: { email: parsed.data, redirectTo: '/reset-password' },
  });
  return { sent: { email: parsed.data } };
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
      return { error: 'This reset link has expired or was already used. Ask for a new one.' };
    }
    throw error;
  }
  redirect('/login?reset=1');
}
