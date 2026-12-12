'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import {
  ArrowRightIcon,
  BookIcon,
  ChevronDownIcon,
  CloseIcon,
  CodeIcon,
  IssuesIcon,
  JourneyIcon,
  LayersIcon,
  MenuIcon,
  NetworkIcon,
  PerformanceIcon,
  SessionsIcon,
  SignalIcon,
  SparkIcon,
  TapIcon,
} from '@/components/icons';

/**
 * The public-site navigation, in the style of large product sites: a mega
 * menu on desktop (Product and Developers panels), a full-screen sheet on
 * small screens. Disclosure pattern (button + aria-expanded), not an ARIA
 * menu: the panels hold ordinary links. Only classes and attributes change
 * at runtime, never inline styles (nonce CSP).
 */

interface NavItem {
  href: string;
  title: string;
  body: string;
  icon: ReactNode;
  tone: string;
}

const PRODUCT: NavItem[] = [
  {
    href: '/features/crashes',
    title: 'Crashes & errors',
    body: 'Grouped issues with readable stack traces',
    icon: <IssuesIcon />,
    tone: 'bg-critical/12 text-critical',
  },
  {
    href: '/features/sessions',
    title: 'Sessions & users',
    body: 'Every session, step by step',
    icon: <SessionsIcon />,
    tone: 'bg-series/12 text-series',
  },
  {
    href: '/features/network',
    title: 'Network',
    body: 'Tell an API error from a network failure',
    icon: <NetworkIcon />,
    tone: 'bg-good/12 text-good',
  },
  {
    href: '/features/performance',
    title: 'Performance & releases',
    body: 'Launch times and release health',
    icon: <PerformanceIcon />,
    tone: 'bg-warning/12 text-warning',
  },
  {
    href: '/features/journeys',
    title: 'Journeys',
    body: 'Why users give up, step by step',
    icon: <JourneyIcon />,
    tone: 'bg-(--m-violet)/12 text-(--m-violet)',
  },
  {
    href: '/features/frustration',
    title: 'Rage taps & experience',
    body: 'Who suffered, and who to call back',
    icon: <TapIcon />,
    tone: 'bg-critical/12 text-critical',
  },
  {
    href: '/features/connectivity',
    title: 'Connectivity',
    body: 'Offline time and mobile data cost',
    icon: <SignalIcon />,
    tone: 'bg-series/12 text-series',
  },
  {
    href: '/platforms',
    title: 'Platforms',
    body: 'Expo, React Native and Flutter',
    icon: <CodeIcon />,
    tone: 'bg-good/12 text-good',
  },
];

const DEVELOPERS: NavItem[] = [
  {
    href: '/docs/quickstart',
    title: 'Quickstart',
    body: 'From install to the first session',
    icon: <BookIcon />,
    tone: 'bg-series/12 text-series',
  },
  {
    href: '/docs/quickstart#configure',
    title: 'Install the SDK',
    body: 'Expo, React Native and Flutter apps',
    icon: <CodeIcon />,
    tone: 'bg-(--m-violet)/12 text-(--m-violet)',
  },
  {
    href: '/docs/quickstart#source-maps',
    title: 'Source maps',
    body: 'Readable traces from every build',
    icon: <LayersIcon />,
    tone: 'bg-good/12 text-good',
  },
  {
    href: '/signup',
    title: 'Create a project',
    body: 'Free plan, no card needed',
    icon: <SparkIcon />,
    tone: 'bg-warning/12 text-warning',
  },
];

type PanelId = 'product' | 'developers';

const triggerClass =
  'inline-flex h-9 items-center gap-1 rounded-full px-3.5 text-sm font-medium transition-colors';

function ItemLink({ item, onNavigate }: { item: NavItem; onNavigate?: () => void }) {
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      className="group/item flex items-start gap-3 rounded-xl p-3 transition-colors hover:bg-raised focus-visible:bg-raised"
    >
      <span className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${item.tone}`}>
        {item.icon}
      </span>
      <span className="min-w-0">
        <span className="flex items-center gap-1.5 text-sm font-semibold text-ink">
          {item.title}
          <ArrowRightIcon className="size-3.5 -translate-x-1 text-ink-3 opacity-0 transition-[opacity,transform] duration-200 group-hover/item:translate-x-0 group-hover/item:opacity-100 group-focus-visible/item:translate-x-0 group-focus-visible/item:opacity-100" />
        </span>
        <span className="mt-0.5 block text-xs leading-relaxed text-ink-3">{item.body}</span>
      </span>
    </Link>
  );
}

function Trigger({
  id,
  label,
  active,
  expanded,
  onToggle,
  onHover,
  onArrowDown,
}: {
  id: PanelId;
  label: string;
  active: boolean;
  expanded: boolean;
  onToggle: (id: PanelId) => void;
  onHover: (id: PanelId) => void;
  onArrowDown: (id: PanelId) => void;
}) {
  return (
    <button
      type="button"
      data-trigger={id}
      aria-expanded={expanded}
      aria-controls={`mega-${id}`}
      onClick={() => onToggle(id)}
      onPointerEnter={() => onHover(id)}
      onKeyDown={(event) => {
        if (event.key === 'ArrowDown') {
          event.preventDefault();
          onArrowDown(id);
        }
      }}
      className={`${triggerClass} ${
        expanded ? 'bg-raised text-ink' : active ? 'text-ink' : 'text-ink-2 hover:text-ink'
      }`}
    >
      {label}
      <ChevronDownIcon
        className={`size-3.5 transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}
      />
    </button>
  );
}

function Panel({ id, visible, children }: { id: PanelId; visible: boolean; children: ReactNode }) {
  return (
    <div
      id={`mega-${id}`}
      className={`absolute top-full left-0 z-40 pt-3 transition-[opacity,transform,visibility] duration-200 ease-out ${
        visible
          ? 'visible translate-y-0 opacity-100'
          : 'pointer-events-none invisible -translate-y-1.5 opacity-0'
      }`}
    >
      <div className="overflow-hidden rounded-2xl border border-line bg-panel shadow-2xl shadow-black/30">
        {children}
      </div>
    </div>
  );
}

/** Desktop navigation (lg and up). */
export function MarketingNav() {
  const pathname = usePathname();
  const [open, setOpen] = useState<PanelId | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const openTimer = useRef(0);
  const closeTimer = useRef(0);
  const hoverOpenedAt = useRef(0);

  // A navigation closes whatever is open.
  // biome-ignore lint/correctness/useExhaustiveDependencies: closing is the point of a pathname change.
  useEffect(() => {
    setOpen(null);
  }, [pathname]);

  // Escape returns focus to the trigger; a click anywhere else closes.
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setOpen(null);
      rootRef.current?.querySelector<HTMLButtonElement>(`[data-trigger="${open}"]`)?.focus();
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(null);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [open]);

  // The page dims behind an open panel (CSS on [data-mega-open]).
  useEffect(() => {
    document.documentElement.toggleAttribute('data-mega-open', open !== null);
    return () => document.documentElement.removeAttribute('data-mega-open');
  }, [open]);

  useEffect(
    () => () => {
      window.clearTimeout(openTimer.current);
      window.clearTimeout(closeTimer.current);
    },
    [],
  );

  const canHover = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches;

  const hoverOpen = (id: PanelId) => {
    if (!canHover()) return;
    window.clearTimeout(closeTimer.current);
    window.clearTimeout(openTimer.current);
    // Moving between triggers swaps panels at once; the first open waits a beat.
    openTimer.current = window.setTimeout(
      () => {
        hoverOpenedAt.current = Date.now();
        setOpen(id);
      },
      open ? 0 : 90,
    );
  };

  const hoverClose = () => {
    if (!canHover()) return;
    window.clearTimeout(openTimer.current);
    closeTimer.current = window.setTimeout(() => setOpen(null), 180);
  };

  const toggle = (id: PanelId) => {
    // A click right after a hover-open keeps the panel open instead of closing it.
    if (open === id && Date.now() - hoverOpenedAt.current > 400) setOpen(null);
    else setOpen(id);
  };

  const openAndFocus = (id: PanelId) => {
    setOpen(id);
    requestAnimationFrame(() =>
      document.getElementById(`mega-${id}`)?.querySelector<HTMLAnchorElement>('a')?.focus(),
    );
  };

  const isSection = (prefix: string) => pathname.startsWith(prefix);

  // Following a link closes the panel at once; the pathname effect alone
  // would wait for the page transition to finish first.
  const close = () => setOpen(null);

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: hover-intent wrapper only; the triggers inside are real buttons with keyboard support.
    <div
      ref={rootRef}
      className="relative hidden lg:block"
      onPointerEnter={() => window.clearTimeout(closeTimer.current)}
      onPointerLeave={hoverClose}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(null);
      }}
    >
      <nav aria-label="Site">
        <ul className="flex items-center gap-0.5">
          <li>
            <Trigger
              id="product"
              label="Product"
              active={isSection('/features/')}
              expanded={open === 'product'}
              onToggle={toggle}
              onHover={hoverOpen}
              onArrowDown={openAndFocus}
            />
          </li>
          <li>
            <Trigger
              id="developers"
              label="Developers"
              active={isSection('/docs/')}
              expanded={open === 'developers'}
              onToggle={toggle}
              onHover={hoverOpen}
              onArrowDown={openAndFocus}
            />
          </li>
          <li>
            <Link
              href="/platforms"
              aria-current={isSection('/platforms') ? 'page' : undefined}
              onPointerEnter={hoverClose}
              className={`${triggerClass} text-ink-2 hover:text-ink aria-[current=page]:text-ink`}
            >
              Platforms
            </Link>
          </li>
          <li>
            <Link
              href="/pricing"
              aria-current={pathname === '/pricing' ? 'page' : undefined}
              onPointerEnter={hoverClose}
              className={`${triggerClass} text-ink-2 hover:text-ink aria-[current=page]:text-ink`}
            >
              Pricing
            </Link>
          </li>
          <li>
            <Link
              href="/docs/quickstart"
              onPointerEnter={hoverClose}
              className={`${triggerClass} text-ink-2 hover:text-ink`}
            >
              Docs
            </Link>
          </li>
        </ul>
      </nav>

      <Panel id="product" visible={open === 'product'}>
        <div className="grid w-[46rem] grid-cols-[minmax(0,1fr)_15rem]">
          <div className="p-3">
            <p className="px-3 pt-2 pb-1 text-2xs font-semibold tracking-widest text-ink-3 uppercase">
              Platform
            </p>
            <div className="grid grid-cols-2 gap-0.5">
              {PRODUCT.map((item) => (
                <ItemLink key={item.href} item={item} onNavigate={close} />
              ))}
            </div>
            <div className="mt-2 flex items-center gap-5 border-t border-line px-3 pt-3 pb-1 text-xs font-medium">
              <Link
                href="/#features"
                onClick={close}
                className="m-cta inline-flex items-center gap-1 text-series"
              >
                Explore the platform
                <ArrowRightIcon className="size-3.5" />
              </Link>
              <Link href="/pricing" onClick={close} className="text-ink-2 hover:text-ink">
                See pricing
              </Link>
            </div>
          </div>
          <Link
            href="/#features"
            onClick={close}
            className="m-cta-panel group flex flex-col justify-between gap-4 border-l border-line p-5"
          >
            <svg viewBox="0 0 200 64" aria-hidden="true" className="w-full">
              <path
                d="M0 46 C30 44 40 30 70 32 S110 20 130 22 L142 52 L150 18 C170 14 185 20 200 16"
                fill="none"
                className="stroke-series"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <circle cx="142" cy="52" r="4" className="fill-critical" />
            </svg>
            <span>
              <span className="block text-sm font-semibold text-ink">
                From a crash to its cause
              </span>
              <span className="mt-1 block text-xs leading-relaxed text-ink-3">
                See how issues, sessions, requests and releases answer each other.
              </span>
              <span className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-series">
                Take the tour
                <ArrowRightIcon className="size-3.5 transition-transform group-hover:translate-x-0.5" />
              </span>
            </span>
          </Link>
        </div>
      </Panel>

      <Panel id="developers" visible={open === 'developers'}>
        <div className="w-[36rem] p-3">
          <p className="px-3 pt-2 pb-1 text-2xs font-semibold tracking-widest text-ink-3 uppercase">
            Get started
          </p>
          <div className="grid grid-cols-2 gap-0.5">
            {DEVELOPERS.map((item) => (
              <ItemLink key={item.href} item={item} onNavigate={close} />
            ))}
          </div>
          <div className="mt-2 flex items-center justify-between gap-3 rounded-xl border border-line bg-night/60 px-4 py-3">
            <div className="min-w-0 font-mono text-xs text-ink-2">
              <code className="block truncate">
                npx expo install @mobile-observability/react-native
              </code>
              <code className="block truncate">flutter pub add mobile_observability</code>
            </div>
            <Link
              href="/docs/quickstart"
              onClick={close}
              className="m-cta inline-flex shrink-0 items-center gap-1 text-xs font-medium text-series"
            >
              Read the guide
              <ArrowRightIcon className="size-3.5" />
            </Link>
          </div>
        </div>
      </Panel>
    </div>
  );
}

/**
 * Small screens (below lg): a full-screen sheet in a native popover (top
 * layer, Escape and light dismiss built in; the button toggles it without
 * JavaScript). The script only closes it after a client-side navigation.
 */
export function MarketingMobileMenu({ signedIn }: { signedIn: boolean }) {
  const pathname = usePathname();
  const menuRef = useRef<HTMLDivElement>(null);

  // biome-ignore lint/correctness/useExhaustiveDependencies: closing is the point of a pathname change.
  useEffect(() => {
    const menu = menuRef.current;
    if (menu?.matches(':popover-open')) menu.hidePopover();
  }, [pathname]);

  const close = () => {
    const menu = menuRef.current;
    if (menu?.matches(':popover-open')) menu.hidePopover();
  };

  const plainLink =
    'flex items-center justify-between rounded-xl px-3 py-3.5 text-base font-semibold text-ink transition-colors hover:bg-raised';

  return (
    <div className="lg:hidden">
      <button
        type="button"
        popoverTarget="site-menu"
        className="inline-flex size-9 items-center justify-center rounded-full border border-line-strong text-ink transition-colors hover:border-ink-3"
      >
        <MenuIcon className="size-4.5" />
        <span className="sr-only">Open menu</span>
      </button>
      <div ref={menuRef} id="site-menu" popover="auto" className="m-menu">
        <div className="flex items-center justify-between border-b border-line px-5 py-3">
          <p className="text-2xs font-semibold tracking-widest text-ink-3 uppercase">Menu</p>
          <button
            type="button"
            popoverTarget="site-menu"
            popoverTargetAction="hide"
            className="inline-flex size-9 items-center justify-center rounded-full text-ink-2 transition-colors hover:bg-raised hover:text-ink"
          >
            <CloseIcon className="size-4.5" />
            <span className="sr-only">Close menu</span>
          </button>
        </div>
        <nav aria-label="Site (mobile)" className="flex flex-1 flex-col gap-1 overflow-y-auto p-3">
          {[
            { label: 'Product', items: PRODUCT },
            { label: 'Developers', items: DEVELOPERS },
          ].map((group) => (
            <details key={group.label} className="m-faq group rounded-xl">
              <summary className={`${plainLink} cursor-pointer marker:content-['']`}>
                {group.label}
                <ChevronDownIcon className="size-4 text-ink-3 transition-transform duration-200 group-open:rotate-180" />
              </summary>
              <div className="flex flex-col gap-0.5 pb-2">
                {group.items.map((item) => (
                  <ItemLink key={item.href} item={item} onNavigate={close} />
                ))}
              </div>
            </details>
          ))}
          <Link href="/platforms" onClick={close} className={plainLink}>
            Platforms
            <ArrowRightIcon className="size-4 text-ink-3" />
          </Link>
          <Link href="/pricing" onClick={close} className={plainLink}>
            Pricing
            <ArrowRightIcon className="size-4 text-ink-3" />
          </Link>
          <Link href="/docs/quickstart" onClick={close} className={plainLink}>
            Docs
            <ArrowRightIcon className="size-4 text-ink-3" />
          </Link>
        </nav>
        <div className="flex flex-col gap-2 border-t border-line p-4">
          {signedIn ? (
            <Link
              href="/overview"
              className="flex h-12 items-center justify-center rounded-full bg-ink text-base font-semibold text-night"
            >
              Open dashboard
            </Link>
          ) : (
            <>
              <Link
                href="/signup"
                className="flex h-12 items-center justify-center rounded-full bg-ink text-base font-semibold text-night"
              >
                Start free
              </Link>
              <Link
                href="/login"
                className="flex h-12 items-center justify-center rounded-full border border-line-strong text-base font-medium text-ink-2"
              >
                Sign in
              </Link>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
