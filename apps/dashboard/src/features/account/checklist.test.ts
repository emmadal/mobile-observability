import { describe, expect, it } from 'vitest';
import { securityChecklist } from './checklist';

describe('securityChecklist', () => {
  it('lists what protects the account, in order, with what is done', () => {
    const items = securityChecklist({
      hasPassword: true,
      twoFactorEnabled: false,
      passkeys: 0,
      connectedMethods: 1,
    });
    expect(items.map((item) => [item.id, item.done])).toEqual([
      ['two-factor', false],
      ['passkey', false],
      ['backup-method', false],
    ]);
    expect(items.every((item) => item.href.startsWith('/account/'))).toBe(true);
  });

  it('is complete with two-factor, a passkey and a second way in', () => {
    const items = securityChecklist({
      hasPassword: true,
      twoFactorEnabled: true,
      passkeys: 2,
      connectedMethods: 2,
    });
    expect(items.every((item) => item.done)).toBe(true);
  });

  it('does not ask for two-factor on an account without a password', () => {
    const items = securityChecklist({
      hasPassword: false,
      twoFactorEnabled: false,
      passkeys: 1,
      connectedMethods: 1,
    });
    expect(items.map((item) => item.id)).toEqual(['passkey', 'backup-method']);
  });
});
