'use client';

import { type ReactNode, useEffect, useRef, useState } from 'react';
import { CloseIcon, MenuIcon } from '@/components/icons';
import { NavLink } from './nav-link';

export interface MobileNavItem {
  href: string;
  label: string;
  icon: ReactNode;
}

export interface MobileNavGroup {
  label: string;
  items: MobileNavItem[];
}

/**
 * Small-screen navigation. The menu is a native modal <dialog>, so focus is
 * trapped and Escape closes it without custom key handling. It closes on a
 * link click and locks background scrolling while open.
 */
export function MobileMenu({ groups, footer }: { groups: MobileNavGroup[]; footer: ReactNode }) {
  const [open, setOpen] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);

  // The modal makes the page inert; also stop the page behind it scrolling.
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          dialogRef.current?.showModal();
          setOpen(true);
        }}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls="dashboard-menu"
        className="inline-flex size-10 items-center justify-center rounded-md border border-line-strong text-ink-2 transition-colors hover:border-ink-3 hover:text-ink"
      >
        <MenuIcon className="size-5" />
        <span className="sr-only">Open menu</span>
      </button>

      <dialog
        id="dashboard-menu"
        ref={dialogRef}
        aria-label="Dashboard menu"
        onClose={() => setOpen(false)}
        className="m-0 h-svh max-h-none w-full max-w-none border-0 bg-panel p-0 text-ink backdrop:bg-night/70 open:flex open:flex-col"
      >
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <p className="font-wide text-sm font-semibold tracking-tight">Menu</p>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            className="inline-flex size-10 items-center justify-center rounded-md text-ink-2 transition-colors hover:bg-raised hover:text-ink"
          >
            <CloseIcon className="size-5" />
            <span className="sr-only">Close menu</span>
          </button>
        </div>

        <nav aria-label="Main" className="flex flex-1 flex-col gap-2 overflow-y-auto px-3 py-4">
          {groups.map((group) => (
            <div key={group.label} className="flex flex-col gap-0.5">
              <p className="px-2.5 pt-2 pb-2 text-2xs font-semibold tracking-widest text-ink-3 uppercase">
                {group.label}
              </p>
              {group.items.map((item) => (
                <NavLink
                  key={item.href}
                  {...item}
                  // Navigation is under way; hide the panel before the swap.
                  onNavigate={() => dialogRef.current?.close()}
                />
              ))}
            </div>
          ))}
        </nav>

        <div className="border-t border-line px-4 py-4">{footer}</div>
      </dialog>
    </>
  );
}
