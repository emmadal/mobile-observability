import { Suspense } from 'react';
import { Panel } from '@/components/ui';
import { SignInMethodsPanel } from '@/features/account/sign-in-methods-panel';
import { getAccountState } from '../data';

export const metadata = { title: 'Sign-in methods' };

/** Messages for the provider callback (?error=<code> after linking fails). */
const LINK_ERRORS: Record<string, string> = {
  account_not_linked:
    'The provider did not link: it must use the same verified address as this account. Verify your email there, or reset your password.',
  email_not_verified:
    'The provider did not confirm a verified email address, so nothing was linked.',
  oauth_cancelled: 'The provider sign-in was cancelled. Nothing was linked.',
};

export default function AccountConnectionsPage({
  searchParams,
}: PageProps<'/account/connections'>) {
  return (
    <Suspense
      fallback={
        <div aria-hidden="true" className="flex flex-col gap-4 px-5 py-6 sm:px-8">
          <div className="h-56 max-w-3xl motion-safe:animate-pulse rounded-2xl border border-line bg-panel" />
        </div>
      }
    >
      <Connections searchParams={searchParams} />
    </Suspense>
  );
}

async function Connections({
  searchParams,
}: Pick<PageProps<'/account/connections'>, 'searchParams'>) {
  const [{ methods }, params] = await Promise.all([getAccountState(), searchParams]);
  const linkError =
    typeof params.error === 'string'
      ? (LINK_ERRORS[params.error] ?? 'The provider sign-in failed.')
      : undefined;
  return (
    <div className="flex max-w-3xl flex-col gap-6 px-5 py-6 sm:px-8">
      {linkError && (
        <p
          role="alert"
          className="rounded-xl border border-critical/40 bg-critical/5 px-5 py-3 text-xs text-ink"
        >
          {linkError}
        </p>
      )}
      <Panel
        title="Sign-in methods"
        description="Ways to reach this account. Keep two, so losing one does not lock you out; removing the last one is refused."
      >
        <SignInMethodsPanel methods={methods} />
      </Panel>
    </div>
  );
}
