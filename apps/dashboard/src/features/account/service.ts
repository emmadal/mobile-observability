import 'server-only';

import { headers } from 'next/headers';
import { auth, enabledSocialProviders, type SocialProviderId } from '@/lib/auth/server';
import { type SignInMethod, signInMethods } from './sign-in-methods';

export interface SignInMethodRow extends SignInMethod {
  /**
   * Better Auth account row id, needed to unlink. Present only when the
   * method is connected; empty for a provider the account used before the
   * dashboard knew it (defensive; the panel renders those as connected too).
   */
  accountId?: string;
}

/**
 * The signed-in user's sign-in methods for Settings → Account: the password
 * plus every social provider that is configured now or linked before, each
 * with its unlink row id when connected. Reads the session's own accounts
 * only; nothing here accepts a user id.
 */
export async function listSignInMethodRows(): Promise<SignInMethodRow[]> {
  const accounts = await auth.api.listUserAccounts({ headers: await headers() });
  const providerIds = accounts.map((account) => account.providerId);
  const rowIdByProvider = new Map(
    accounts.map((account) => [account.providerId, account.id] as const),
  );
  return signInMethods(providerIds).map((method) => ({
    ...method,
    ...(method.connected && rowIdByProvider.has(method.id)
      ? { accountId: rowIdByProvider.get(method.id) }
      : {}),
  }));
}

/** Providers that can be connected right now (their client id and secret are set). */
export function connectableProviders(): SocialProviderId[] {
  return enabledSocialProviders();
}
