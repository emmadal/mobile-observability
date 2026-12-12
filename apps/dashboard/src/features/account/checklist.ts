/**
 * What protects an account, as a short checklist for the Account overview.
 * Two-factor applies to password sign-ins only, so an account without a
 * password is not asked for it. Pure module.
 */

export interface ChecklistItem {
  id: 'two-factor' | 'passkey' | 'backup-method';
  title: string;
  body: string;
  done: boolean;
  href: string;
}

export function securityChecklist(state: {
  hasPassword: boolean;
  twoFactorEnabled: boolean;
  passkeys: number;
  connectedMethods: number;
}): ChecklistItem[] {
  const items: ChecklistItem[] = [];
  if (state.hasPassword) {
    items.push({
      id: 'two-factor',
      title: 'Two-factor authentication',
      body: 'A code from your authenticator app after the password.',
      done: state.twoFactorEnabled,
      href: '/account/security',
    });
  }
  items.push(
    {
      id: 'passkey',
      title: 'A passkey',
      body: 'Sign in with Face ID, Touch ID or a security key, no password to steal.',
      done: state.passkeys > 0,
      href: '/account/security',
    },
    {
      id: 'backup-method',
      title: 'A second way in',
      body: 'Connect Google or GitHub, or set a password, so one lost method does not lock you out.',
      done: state.connectedMethods > 1,
      href: '/account/connections',
    },
  );
  return items;
}
