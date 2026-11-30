import 'server-only';

import { enabledSocialProviders, type SocialProviderId } from '@/lib/auth/server';

export type SignInMethodId = 'credential' | SocialProviderId;

export interface SignInMethod {
  id: SignInMethodId;
  label: string;
  connected: boolean;
  /** False when it is the account's only way in (Better Auth refuses too). */
  canDisconnect: boolean;
}

const LABELS: Record<SignInMethodId, string> = {
  credential: 'Email and password',
  google: 'Google',
  github: 'GitHub',
};

/**
 * The account's sign-in methods for Settings → Account: the password plus each
 * configured provider, connected or not. Providers linked earlier but no
 * longer configured still show, so they can be disconnected.
 */
export function signInMethods(linkedProviderIds: string[]): SignInMethod[] {
  const linked = new Set(linkedProviderIds);
  const ids = new Set<SignInMethodId>(['credential', ...enabledSocialProviders()]);
  for (const id of linked) if (id === 'google' || id === 'github') ids.add(id);
  const onlyOne = linked.size <= 1;
  return [...ids].map((id) => ({
    id,
    label: LABELS[id],
    connected: linked.has(id),
    canDisconnect: linked.has(id) && !onlyOne,
  }));
}
