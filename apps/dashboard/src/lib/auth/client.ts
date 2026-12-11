import { passkeyClient } from '@better-auth/passkey/client';
import { createAuthClient } from 'better-auth/react';

/**
 * Browser-side Better Auth client, used only where the browser itself must
 * take part: WebAuthn ceremonies (registering a passkey, signing in with
 * one). Everything else goes through server actions.
 */
export const authClient = createAuthClient({ plugins: [passkeyClient()] });
