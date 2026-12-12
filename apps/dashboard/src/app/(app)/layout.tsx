import Link from 'next/link';
import { Suspense } from 'react';
import {
  AccountIcon,
  BillingIcon,
  EventsIcon,
  IssuesIcon,
  JourneyIcon,
  MarkIcon,
  NetworkIcon,
  OverviewIcon,
  PerformanceIcon,
  ReleasesIcon,
  SessionsIcon,
  SettingsIcon,
  SignalIcon,
  UsersIcon,
} from '@/components/icons';
import { isBillingEnabled } from '@/lib/flags';
import { MobileMenu } from './mobile-menu';
import { NavLink } from './nav-link';
import { UserMenu, WorkspaceName } from './user-menu';

const monitor = [
  { href: '/overview', label: 'Overview', icon: <OverviewIcon /> },
  { href: '/issues', label: 'Issues', icon: <IssuesIcon /> },
  { href: '/sessions', label: 'Sessions', icon: <SessionsIcon /> },
  { href: '/journeys', label: 'Journeys', icon: <JourneyIcon /> },
  { href: '/network', label: 'Network', icon: <NetworkIcon /> },
  { href: '/connectivity', label: 'Connectivity', icon: <SignalIcon /> },
  { href: '/events', label: 'Events', icon: <EventsIcon /> },
  { href: '/performance', label: 'Performance', icon: <PerformanceIcon /> },
  { href: '/releases', label: 'Releases', icon: <ReleasesIcon /> },
  { href: '/users', label: 'Users', icon: <UsersIcon /> },
];

const manage = [
  { href: '/settings', label: 'Settings', icon: <SettingsIcon /> },
  ...(isBillingEnabled() ? [{ href: '/billing', label: 'Billing', icon: <BillingIcon /> }] : []),
  { href: '/account', label: 'Account', icon: <AccountIcon /> },
];

function Brand() {
  return (
    <Link href="/overview" className="flex items-center gap-2.5 rounded-md">
      <MarkIcon className="shrink-0 text-ink" />
      <span className="min-w-0">
        <span className="font-wide block text-sm font-semibold leading-tight tracking-tight">
          Mobile Observability
        </span>
        <Suspense fallback={<span className="block h-4" />}>
          <WorkspaceName />
        </Suspense>
      </span>
    </Link>
  );
}

function NavGroup({
  label,
  items,
}: {
  label: string;
  items: { href: string; label: string; icon: React.ReactNode }[];
}) {
  // The sidebar is the one nav that morphs its current-page pill.
  return (
    <div className="flex flex-col gap-0.5">
      <p className="px-2.5 pt-2 pb-2 text-2xs font-semibold tracking-widest text-ink-3 uppercase">
        {label}
      </p>
      {items.map((item) => (
        <NavLink key={item.href} {...item} morph />
      ))}
    </div>
  );
}

export default function AppLayout({ children }: LayoutProps<'/'>) {
  return (
    <div className="flex min-h-svh flex-1">
      <aside className="sticky top-0 hidden h-svh w-64 shrink-0 flex-col border-r border-line bg-panel lg:flex">
        <div className="px-5 pt-5 pb-6">
          <Brand />
        </div>
        <nav aria-label="Main" className="flex flex-1 flex-col px-3">
          <NavGroup label="Monitor" items={monitor} />
          <hr className="mx-1 my-3 border-line" />
          <NavGroup label="Manage" items={manage} />
        </nav>
        <div className="border-t border-line px-4 py-4">
          <Suspense fallback={<div className="h-8" />}>
            <UserMenu />
          </Suspense>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between gap-4 border-b border-line bg-panel px-4 py-3 lg:hidden">
          <Brand />
          <MobileMenu
            groups={[
              { label: 'Monitor', items: monitor },
              { label: 'Manage', items: manage },
            ]}
            footer={
              <Suspense fallback={<div className="h-8" />}>
                <UserMenu />
              </Suspense>
            }
          />
        </header>
        <main className="flex min-w-0 flex-1 flex-col">{children}</main>
      </div>
    </div>
  );
}
