import { Suspense } from 'react';
import { PageHeader, Panel } from '@/components/ui';
import { ChangePasswordForm } from '@/features/account/change-password-form';
import { listSignInMethodRows } from '@/features/account/service';
import { SignInMethodsPanel } from '@/features/account/sign-in-methods-panel';
import { getOrgContext } from '@/features/projects/access';
import { getCurrentUser } from '@/lib/auth/session';

export const metadata = { title: 'Account' };

/** Messages for the provider callback (?error=<code> after linking fails). */
const LINK_ERRORS: Record<string, string> = {
  account_not_linked:
    'The provider did not link: it must use the same verified address as this account. Verify your email there, or reset your password.',
  email_not_verified:
    'The provider did not confirm a verified email address, so nothing was linked.',
  oauth_cancelled: 'The provider sign-in was cancelled. Nothing was linked.',
};

interface AccountPageProps {
  searchParams: Promise<{ error?: string | string[] }>;
}

export default function AccountPage({ searchParams }: AccountPageProps) {
  return (
    <>
      <PageHeader title="Account" description="Your sign-in details and password." />
      <div className="flex flex-col gap-4 px-5 py-6 sm:px-8">
        <Suspense
          fallback={
            <div
              aria-hidden="true"
              className="h-[30rem] max-w-3xl rounded-[10px] border border-line bg-panel motion-safe:animate-pulse"
            />
          }
        >
          <Profile searchParams={searchParams} />
        </Suspense>
      </div>
    </>
  );
}

async function Profile({ searchParams }: AccountPageProps) {
  const [user, context, error, methods] = await Promise.all([
    getCurrentUser(),
    getOrgContext(),
    searchParams,
    listSignInMethodRows(),
  ]);
  const linkError =
    typeof error.error === 'string'
      ? (LINK_ERRORS[error.error] ?? 'The provider sign-in failed.')
      : undefined;
  const rows = [
    { label: 'Name', value: user.name },
    { label: 'Email', value: user.email },
    { label: 'Workspace', value: context?.organizationName ?? 'None' },
    { label: 'Role', value: context?.role === 'owner' ? 'Owner' : 'Member' },
  ];
  return (
    <>
      {linkError && (
        <p
          role="alert"
          className="max-w-3xl rounded-[10px] border border-critical/40 bg-critical/5 px-5 py-3 text-xs text-ink"
        >
          {linkError}
        </p>
      )}
      <Panel title="Profile" className="max-w-3xl">
        <dl className="mt-4 border-t border-line">
          {rows.map((row) => (
            <div
              key={row.label}
              className="grid grid-cols-[8rem_minmax(0,1fr)] gap-4 border-b border-line px-5 py-3 last:border-b-0"
            >
              <dt className="text-xs text-ink-3">{row.label}</dt>
              <dd className="wrap-anywhere text-sm text-ink">{row.value}</dd>
            </div>
          ))}
        </dl>
      </Panel>
      <Panel
        title="Sign-in methods"
        description="Ways to reach this account. Removing the last one is refused."
        className="max-w-3xl"
      >
        <SignInMethodsPanel methods={methods} />
      </Panel>
      <Panel
        title="Password"
        description="Changing it signs you out everywhere except this browser."
        className="max-w-3xl"
      >
        <div className="mt-4 border-t border-line">
          <ChangePasswordForm email={user.email} />
        </div>
      </Panel>
    </>
  );
}
