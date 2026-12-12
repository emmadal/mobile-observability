import Link from 'next/link';
import { Suspense } from 'react';
import { ArrowRightIcon, CheckIcon } from '@/components/icons';
import { securityChecklist } from '@/features/account/checklist';
import { initials } from '@/features/audit/format';
import { getOrgContext } from '@/features/projects/access';
import { getAccountState } from './data';

export const metadata = { title: 'Account' };

export default function AccountOverviewPage() {
  return (
    <Suspense
      fallback={
        <div aria-hidden="true" className="flex flex-col gap-4 px-5 py-6 sm:px-8">
          <div className="h-40 max-w-5xl motion-safe:animate-pulse rounded-2xl border border-line bg-panel" />
          <div className="h-64 max-w-5xl motion-safe:animate-pulse rounded-2xl border border-line bg-panel" />
        </div>
      }
    >
      <Overview />
    </Suspense>
  );
}

async function Overview() {
  const [{ user, methods, security, hasPassword }, context] = await Promise.all([
    getAccountState(),
    getOrgContext(),
  ]);
  const connected = methods.filter((method) => method.connected);
  const checklist = securityChecklist({
    hasPassword,
    twoFactorEnabled: security.twoFactorEnabled,
    passkeys: security.passkeys.length,
    connectedMethods: connected.length,
  });
  const done = checklist.filter((item) => item.done).length;
  const isOwner = context?.role === 'owner';

  return (
    <div className="flex max-w-5xl flex-col gap-6 px-5 py-6 sm:px-8">
      <section className="relative isolate overflow-hidden rounded-2xl border border-line bg-panel">
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 -z-10">
          <div className="absolute -top-28 -left-10 h-60 w-96 rounded-full bg-series/15 blur-3xl" />
          <div className="sheet-grid absolute inset-0" />
        </div>
        <div className="flex flex-wrap items-center gap-5 p-6">
          <span className="font-wide flex size-16 items-center justify-center rounded-2xl border border-line-strong bg-night text-xl font-semibold text-ink shadow-lg shadow-series/10">
            {initials(user.email)}
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="font-wide truncate text-xl font-semibold tracking-tight text-ink">
              {user.name}
            </h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-2 text-sm text-ink-2">
              <span className="wrap-anywhere">{user.email}</span>
              {user.emailVerified && (
                <span className="inline-flex items-center gap-1 rounded-full bg-good/10 px-2 py-0.5 text-2xs font-medium text-good ring-1 ring-good/30 ring-inset">
                  <CheckIcon className="size-3" />
                  Verified
                </span>
              )}
            </p>
          </div>
          {context && (
            <div className="rounded-xl border border-line bg-night/60 px-4 py-3 text-xs">
              <p className="text-ink-3">Workspace</p>
              <p className="mt-0.5 font-semibold text-ink">{context.organizationName}</p>
              <p className="mt-0.5 text-ink-3">{isOwner ? 'Owner' : 'Member'}</p>
            </div>
          )}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,0.7fr)]">
        <section className="rounded-2xl border border-line bg-panel">
          <div className="flex flex-wrap items-end justify-between gap-3 px-5 pt-5">
            <div>
              <h3 className="text-base font-semibold text-ink">Protect your account</h3>
              <p className="mt-1 text-sm text-ink-3">
                {done === checklist.length
                  ? 'Everything is in place.'
                  : `${done} of ${checklist.length} done.`}
              </p>
            </div>
            <progress
              aria-label="Security checklist progress"
              className="usage-bar w-32"
              data-tone={done === checklist.length ? undefined : 'warning'}
              max={checklist.length}
              value={done}
            />
          </div>
          <ul className="mt-4 border-t border-line">
            {checklist.map((item) => (
              <li key={item.id} className="border-b border-line last:border-b-0">
                <Link
                  href={item.href}
                  className="group flex items-center gap-4 px-5 py-4 transition-colors hover:bg-night/30"
                >
                  <span
                    className={`flex size-8 shrink-0 items-center justify-center rounded-full border ${
                      item.done
                        ? 'border-good/40 bg-good/10 text-good'
                        : 'border-dashed border-line-strong text-ink-3'
                    }`}
                  >
                    {item.done ? (
                      <CheckIcon className="size-4" />
                    ) : (
                      <span className="size-1.5 rounded-full bg-ink-3" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-medium text-ink">{item.title}</span>
                    <span className="mt-0.5 block text-xs text-ink-3">{item.body}</span>
                  </span>
                  <span className="flex items-center gap-1 text-xs font-medium text-ink-2 group-hover:text-ink">
                    {item.done ? 'Manage' : 'Set up'}
                    <ArrowRightIcon className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="flex flex-col rounded-2xl border border-line bg-panel">
          <h3 className="px-5 pt-5 text-base font-semibold text-ink">Signs in with</h3>
          <ul className="mt-3 flex flex-col gap-2 px-5">
            {connected.map((method) => (
              <li
                key={method.id}
                className="flex items-center justify-between rounded-lg border border-line bg-night/40 px-3 py-2 text-sm text-ink"
              >
                {method.label}
                <CheckIcon className="size-4 text-good" />
              </li>
            ))}
            {security.passkeys.length > 0 && (
              <li className="flex items-center justify-between rounded-lg border border-line bg-night/40 px-3 py-2 text-sm text-ink">
                {security.passkeys.length === 1
                  ? '1 passkey'
                  : `${security.passkeys.length} passkeys`}
                <CheckIcon className="size-4 text-good" />
              </li>
            )}
          </ul>
          <div className="mt-auto flex flex-col gap-1 border-t border-line px-5 py-4 pt-4 text-sm">
            <Link href="/account/connections" className="text-series hover:underline">
              Manage sign-in methods
            </Link>
            {isOwner && (
              <Link href="/settings/people" className="text-ink-2 hover:text-ink">
                People in this workspace
              </Link>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
