'use server';

import { APIError } from 'better-auth/api';
import { and, eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { account } from '@/db/auth-schema';
import { getDb } from '@/db/client';
import { recordAuditForUser } from '@/features/audit/service';
import { auth, enabledSocialProviders, type SocialProviderId } from '@/lib/auth/server';
import { getCurrentUser } from '@/lib/auth/session';
import { clientIp } from '@/lib/request-origin';

export interface ChangePasswordState {
  error?: string;
  fieldErrors?: Partial<Record<'currentPassword' | 'newPassword' | 'confirmPassword', string>>;
  changed?: boolean;
}

const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password.'),
    // Mirrors betterAuth.minPasswordLength; Better Auth enforces the real rule.
    newPassword: z
      .string()
      .min(10, 'Use at least 10 characters.')
      .max(128, 'Use at most 128 characters.'),
    confirmPassword: z.string(),
  })
  .refine((value) => value.newPassword === value.confirmPassword, {
    path: ['confirmPassword'],
    message: 'The two new passwords do not match.',
  })
  .refine((value) => value.newPassword !== value.currentPassword, {
    path: ['newPassword'],
    message: 'Choose a password different from the current one.',
  });

/**
 * Changes the signed-in user's password and signs out every other device.
 * Better Auth verifies the current password and issues a fresh session
 * cookie for this browser (nextCookies plugin).
 */
export async function changePasswordAction(
  _state: ChangePasswordState,
  formData: FormData,
): Promise<ChangePasswordState> {
  const session = await getCurrentUser();

  const parsed = changePasswordSchema.safeParse({
    currentPassword: formData.get('currentPassword'),
    newPassword: formData.get('newPassword'),
    confirmPassword: formData.get('confirmPassword'),
  });
  if (!parsed.success) {
    const fieldErrors: ChangePasswordState['fieldErrors'] = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path[0] as keyof NonNullable<ChangePasswordState['fieldErrors']>;
      fieldErrors[key] ??= issue.message;
    }
    return { fieldErrors };
  }

  try {
    await auth.api.changePassword({
      body: {
        currentPassword: parsed.data.currentPassword,
        newPassword: parsed.data.newPassword,
        revokeOtherSessions: true,
      },
      headers: await headers(),
    });
  } catch (error) {
    if (error instanceof APIError) {
      const status = Number(error.statusCode ?? 500);
      if (status === 400 || status === 401) {
        return { fieldErrors: { currentPassword: 'The current password is incorrect.' } };
      }
      return { error: 'The password could not be changed. Please try again.' };
    }
    throw error;
  }
  await recordAuditForUser(getDb(), {
    actorId: session.id,
    actorEmail: session.email,
    action: 'user.password_changed',
    ip: await clientIp(),
  });
  return { changed: true };
}

const accountIdSchema = z.string().min(1).max(128);

function unlinkError(error: APIError): string {
  const status = Number(error.statusCode ?? 500);
  const code = (error.body as { code?: string } | undefined)?.code;
  if (code === 'SESSION_NOT_FRESH' || status === 403) {
    return 'For your security this needs a fresh sign-in. Sign in again, then try once more.';
  }
  if (status === 400) {
    return 'This is your only way in, so it cannot be removed. Connect another method first.';
  }
  return 'The sign-in method could not be removed. Please try again.';
}

export interface UnlinkMethodState {
  error?: string;
  removed?: boolean;
}

/**
 * Removes one sign-in method by its Better Auth account row id. The endpoint
 * only ever looks among the signed-in user's own accounts, so the row id
 * cannot name somebody else's; the panel hides the button when only one
 * method is left, and Better Auth refuses that case anyway.
 */
export async function unlinkSignInMethod(
  _state: UnlinkMethodState,
  formData: FormData,
): Promise<UnlinkMethodState> {
  const session = await getCurrentUser();
  const parsed = accountIdSchema.safeParse(formData.get('accountId'));
  if (!parsed.success)
    return { error: 'This sign-in method is no longer listed. Refresh the page.' };

  // The panel names the button by provider, so the audit entry needs the
  // provider too: read it from the user's own account row before unlinking.
  const db = getDb();
  const [row] = await db
    .select({ provider: account.providerId })
    .from(account)
    .where(and(eq(account.id, parsed.data), eq(account.userId, session.id)))
    .limit(1);
  if (!row) return { error: 'This sign-in method is no longer listed. Refresh the page.' };

  try {
    const status = await auth.api.unlinkAccount({
      body: { accountId: parsed.data },
      headers: await headers(),
    });
    if (!status) return { error: 'The sign-in method could not be removed. Please try again.' };
  } catch (error) {
    if (error instanceof APIError) return { error: unlinkError(error) };
    throw error;
  }
  revalidatePath('/account', 'layout');
  await recordAuditForUser(getDb(), {
    actorId: session.id,
    actorEmail: session.email,
    action: 'user.signin_method_removed',
    target: row.provider,
    ip: await clientIp(),
  });
  return { removed: true };
}

/**
 * Starts linking Google or GitHub to the signed-in account through the
 * provider's own redirect (no client-supplied tokens). The provider comes
 * back to /account/connections; linking only succeeds when both sides carry the same
 * verified address (see src/lib/auth/server.ts).
 */
export async function connectSignInMethod(formData: FormData): Promise<void> {
  await getCurrentUser();
  const provider = formData.get('provider');
  // Only a provider whose client id and secret are set may start a link.
  if (!enabledSocialProviders().includes(provider as SocialProviderId))
    redirect('/account/connections');
  // The connect itself is recorded in the auth databaseHooks (account.create)
  // when the provider's callback completes — intent alone would log connects
  // that never happened.
  const { url } = await auth.api.linkSocialAccount({
    body: {
      provider: provider as SocialProviderId,
      callbackURL: '/account/connections',
      errorCallbackURL: '/account/connections?error=link',
    },
    headers: await headers(),
  });
  // A configured provider always returns a URL; anything else is a bug.
  if (!url) redirect('/account/connections?error=link');
  redirect(url);
}
