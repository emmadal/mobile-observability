import { Suspense } from 'react';
import { Panel } from '@/components/ui';
import { ChangePasswordForm } from '@/features/account/change-password-form';
import { PasskeysSection, TwoFactorSection } from '@/features/account/security-panel';
import { getAccountState } from '../data';

export const metadata = { title: 'Password & security' };

export default function AccountSecurityPage() {
  return (
    <Suspense
      fallback={
        <div aria-hidden="true" className="flex flex-col gap-4 px-5 py-6 sm:px-8">
          <div className="h-72 max-w-3xl motion-safe:animate-pulse rounded-2xl border border-line bg-panel" />
        </div>
      }
    >
      <Security />
    </Suspense>
  );
}

async function Security() {
  const { user, security, hasPassword } = await getAccountState();
  return (
    <div className="flex max-w-3xl flex-col gap-6 px-5 py-6 sm:px-8">
      <Panel
        title="Two-factor authentication"
        description="After your password, a six-digit code from an authenticator app. Backup codes cover a lost phone."
      >
        <div className="mt-4 border-t border-line">
          <TwoFactorSection enabled={security.twoFactorEnabled} hasPassword={hasPassword} />
        </div>
      </Panel>
      <Panel
        title="Passkeys"
        description="Sign in with Face ID, Touch ID, Windows Hello or a security key. Nothing to type, nothing to phish."
      >
        <div className="mt-4 border-t border-line">
          <PasskeysSection passkeys={security.passkeys} />
        </div>
      </Panel>
      {hasPassword && (
        <Panel
          title="Password"
          description="Changing it signs you out everywhere except this browser."
        >
          <div className="mt-4 border-t border-line">
            <ChangePasswordForm email={user.email} />
          </div>
        </Panel>
      )}
    </div>
  );
}
