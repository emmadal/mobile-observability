'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { type ReactNode, ViewTransition } from 'react';

interface NavLinkProps {
  href: string;
  label: string;
  icon: ReactNode;
  /** Called on click, before navigation (used to close the mobile menu). */
  onNavigate?: () => void;
  /**
   * Morph the current-page pill from the previous link to this one on
   * navigation (shared-element view transition). Only one nav on screen may
   * set it: view-transition names must be unique.
   */
  morph?: boolean;
}

/** The highlight behind the current link: a raised pill with a bar on its left. */
function Indicator() {
  return (
    <span
      aria-hidden="true"
      className="absolute inset-0 -z-10 rounded-md bg-raised before:absolute before:inset-y-1.5 before:-left-3 before:w-0.5 before:rounded-full before:bg-ink"
    />
  );
}

export function NavLink({ href, label, icon, onNavigate, morph = false }: NavLinkProps) {
  const pathname = usePathname();
  const current = href === '/' ? pathname === '/' : pathname.startsWith(href);

  const base =
    'relative isolate flex items-center gap-3 rounded-md px-2.5 py-2.5 text-[0.9375rem] font-medium';

  return (
    <Link
      href={href}
      onClick={onNavigate}
      aria-current={current ? 'page' : undefined}
      className={
        current
          ? `${base} text-ink`
          : `${base} text-ink-2 transition-colors hover:bg-raised/60 hover:text-ink`
      }
    >
      {current &&
        (morph ? (
          <ViewTransition name="nav-indicator" share="nav-morph" default="none">
            <Indicator />
          </ViewTransition>
        ) : (
          <Indicator />
        ))}
      <span className={`transition-colors ${current ? 'text-ink' : 'text-ink-3'}`}>{icon}</span>
      <span className="flex-1 tracking-tight">{label}</span>
    </Link>
  );
}
