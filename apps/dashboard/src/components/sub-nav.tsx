'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

export interface SubNavItem {
  href: string;
  label: string;
  icon?: ReactNode;
  /** Also current on these path prefixes (a list page's detail pages). */
  matches?: string[];
}

/**
 * Section tabs under a page header (Settings, Account): one route per tab,
 * the current one underlined. Plain links, so each section is a real URL.
 */
export function SubNav({ label, items }: { label: string; items: SubNavItem[] }) {
  const pathname = usePathname();
  return (
    <nav
      aria-label={label}
      className="sticky top-0 z-20 -mt-px overflow-x-auto border-b border-line bg-night/90 px-5 backdrop-blur sm:px-8"
    >
      <ul className="flex min-w-max items-center gap-1">
        {items.map((item) => {
          const current =
            pathname === item.href ||
            (item.matches ?? []).some((prefix) => pathname.startsWith(prefix));
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={current ? 'page' : undefined}
                className={`relative flex h-11 items-center gap-2 rounded-t px-3 text-[0.8125rem] font-medium transition-colors [&>svg]:size-4 ${
                  current ? 'text-ink' : 'text-ink-3 hover:text-ink'
                }`}
              >
                {item.icon}
                {item.label}
                <span
                  aria-hidden="true"
                  className={`absolute inset-x-2 -bottom-px h-0.5 rounded-full ${current ? 'bg-series' : 'bg-transparent'}`}
                />
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
