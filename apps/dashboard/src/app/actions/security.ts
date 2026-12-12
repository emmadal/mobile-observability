'use server';

import { APIError } from 'better-auth/api';
import { eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { z } from 'zod';
import { passkey } from '@/db/auth-schema';
import { getDb } from '@/db/client';
import { recordAuditForUser } from '@/features/audit/service';
import { auth } from '@/lib/auth/server';
import { getCurrentUser } from '@/lib/auth/session';
import { qrPath } from '@/lib/qr';
import { clientIp } from '@/lib/request-origin';
import { consumeRateLimit } from '@/server/db/rate-limit';

export interface TwoFactorSetupState {
  error?: string;
  /** Step 2: scan and confirm. Codes are shown here, once. */
  setup?: { qr: { size: number; d: string }; secret: string; backupCodes: string[] };
  done?: boolean;
}

export interface PasswordActionState {
  error?: string;
  done?: boolean;
  backupCodes?: string[];
}

const passwordSchema = z.object({ password: z.string().min(1).max(256) });
const codeSchema = z.object({
  code: z
    .string()
    .transform((value) => value.replaceAll(/\s+/g, ''))
    .pipe(z.string().regex(/^\d{6,8}$/)),
});

/** Password-confirmed security changes: 10 tries per account every 10 minutes. */
async function allowPasswordAttempt(userId: string): Promise<boolean> {
  return consumeRateLimit(getDb(), `account-security:${userId}`, 10, 600);
}

function passwordError(error: unknown): string {
  if (error instanceof APIError) {
    const status = Number(error.statusCode);
    if (status === 400 || status === 401 || status === 403) return 'That password is not correct.';
  }
  throw error;
}

/** Step 1: check the password, create a TOTP secret and backup codes. */
export async function startTwoFactorSetup(
  _state: TwoFactorSetupState,
  formData: FormData,
): Promise<TwoFactorSetupState> {
  const user = await getCurrentUser();
  const parsed = passwordSchema.safeParse({ password: formData.get('password') });
  if (!parsed.success) return { error: 'Enter your password.' };
  if (!(await allowPasswordAttempt(user.id)))
    return { error: 'Too many attempts. Try again later.' };
  try {
    const result = await auth.api.enableTwoFactor({
      body: { password: parsed.data.password },
      headers: await headers(),
    });
    if (!('totpURI' in result)) return { error: 'Authenticator apps are not available.' };
    const secret = new URL(result.totpURI).searchParams.get('secret') ?? '';
    return { setup: { qr: qrPath(result.totpURI), secret, backupCodes: result.backupCodes } };
  } catch (error) {
    return { error: passwordError(error) };
  }
}

/** Step 2: the first valid code turns two-factor sign-in on. */
export async function confirmTwoFactorSetup(
  state: TwoFactorSetupState,
  formData: FormData,
): Promise<TwoFactorSetupState> {
  const parsed = codeSchema.safeParse({ code: formData.get('code') ?? '' });
  if (!parsed.success) return { ...state, error: 'Enter the 6-digit code from the app.' };
  const user = await getCurrentUser();
  try {
    await auth.api.verifyTOTP({ body: { code: parsed.data.code }, headers: await headers() });
  } catch (error) {
    if (error instanceof APIError) {
      return { ...state, error: 'That code is not valid. Check the time on your phone.' };
    }
    throw error;
  }
  await recordAuditForUser(getDb(), {
    actorId: user.id,
    actorEmail: user.email,
    action: 'user.two_factor_enabled',
    ip: await clientIp(),
  });
  revalidatePath('/account', 'layout');
  return { done: true };
}

export async function disableTwoFactorAction(
  _state: PasswordActionState,
  formData: FormData,
): Promise<PasswordActionState> {
  const user = await getCurrentUser();
  const parsed = passwordSchema.safeParse({ password: formData.get('password') });
  if (!parsed.success) return { error: 'Enter your password.' };
  if (!(await allowPasswordAttempt(user.id)))
    return { error: 'Too many attempts. Try again later.' };
  try {
    await auth.api.disableTwoFactor({
      body: { password: parsed.data.password },
      headers: await headers(),
    });
  } catch (error) {
    return { error: passwordError(error) };
  }
  await recordAuditForUser(getDb(), {
    actorId: user.id,
    actorEmail: user.email,
    action: 'user.two_factor_disabled',
    ip: await clientIp(),
  });
  revalidatePath('/account', 'layout');
  return { done: true };
}

/** New backup codes; every previous code stops working. */
export async function regenerateBackupCodesAction(
  _state: PasswordActionState,
  formData: FormData,
): Promise<PasswordActionState> {
  const user = await getCurrentUser();
  const parsed = passwordSchema.safeParse({ password: formData.get('password') });
  if (!parsed.success) return { error: 'Enter your password.' };
  if (!(await allowPasswordAttempt(user.id)))
    return { error: 'Too many attempts. Try again later.' };
  try {
    const result = await auth.api.generateBackupCodes({
      body: { password: parsed.data.password },
      headers: await headers(),
    });
    return { done: true, backupCodes: result.backupCodes };
  } catch (error) {
    return { error: passwordError(error) };
  }
}

/** Removes one of the signed-in user's passkeys (Better Auth checks ownership). */
export async function deletePasskeyAction(formData: FormData): Promise<void> {
  const id = z.string().min(1).max(200).safeParse(formData.get('passkeyId'));
  if (!id.success) return;
  const user = await getCurrentUser();
  const [removed] = await getDb()
    .select({ name: passkey.name })
    .from(passkey)
    .where(eq(passkey.id, id.data))
    .limit(1);
  try {
    await auth.api.deletePasskey({ body: { id: id.data }, headers: await headers() });
  } catch (error) {
    if (!(error instanceof APIError)) throw error;
    return;
  }
  await recordAuditForUser(getDb(), {
    actorId: user.id,
    actorEmail: user.email,
    action: 'user.passkey_removed',
    target: removed?.name ?? null,
    ip: await clientIp(),
  });
  revalidatePath('/account', 'layout');
}

/**
 * Called by the client after a WebAuthn passkey is registered (the registration
 * itself runs entirely in the browser through the Better Auth client).
 */
export async function recordPasskeyAddedAction(formData: FormData): Promise<void> {
  const user = await getCurrentUser();
  const name = z.string().trim().max(60).safeParse(formData.get('name'));
  await recordAuditForUser(getDb(), {
    actorId: user.id,
    actorEmail: user.email,
    action: 'user.passkey_added',
    target: name.success && name.data ? name.data : null,
    ip: await clientIp(),
  });
}
