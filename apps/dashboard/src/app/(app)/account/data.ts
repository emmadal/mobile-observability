import 'server-only';

import { getSecurityState } from '@/features/account/security';
import { listSignInMethodRows } from '@/features/account/service';
import { getCurrentUser } from '@/lib/auth/session';

/** What the Account sections read about the signed-in user, in one round trip. */
export async function getAccountState() {
  const user = await getCurrentUser();
  const [methods, security] = await Promise.all([
    listSignInMethodRows(),
    getSecurityState(user.id),
  ]);
  const hasPassword = methods.some((method) => method.id === 'credential' && method.connected);
  return { user, methods, security, hasPassword };
}
