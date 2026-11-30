'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

interface NavLinkProps {
  href: string;
  label: string;
  icon: ReactNode;
  /** Called on click, before navigation (used to close the mobile menu). */
  onNavigate?: () => void;
}

export function NavLink({ href, label, icon, onNavigate }: NavLinkProps) {
  const pathname = usePathname();
  const current = href === '/' ? pathname === '/' : pathname.startsWith(href);

  const base = 'relative flex items-center gap-3 rounded-md px-2.5 py-2.5 text-[0.9375rem]';

  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={current ? 'page' : undefined}
      className={
        current
          ? `${base} bg-raised font-medium text-ink before:absolute before:inset-y-1.5 before:-left-3 before:w-0.5 before:rounded-full before:bg-ink`
          : `${base} font-medium text-ink-2 transition-colors hover:bg-raised/60 hover:text-ink`
      }
    >
      <span className={`transition-colors ${current ? 'text-ink' : 'text-ink-3'}`}>{icon}</span>
      <span className="flex-1 tracking-tight">{label}</span>
    </Link>
  );
}
