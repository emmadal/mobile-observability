import Link from 'next/link';

/** The public-site nav: short, server-rendered, underlines on hover. */
const LINKS = [
  { href: '/features/crashes', label: 'Features' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/docs/quickstart', label: 'Docs' },
];

export function MarketingNav() {
  return (
    <>
      <nav aria-label="Site" className="hidden items-center gap-8 md:flex">
        {LINKS.map((link) => (
          <Link
            key={link.href}
            href={link.href}
            className="m-nav-link rounded text-sm font-medium text-ink-2 transition-colors hover:text-ink"
          >
            {link.label}
          </Link>
        ))}
      </nav>
      {/* Mobile: a CSS-only disclosure menu (no JavaScript, CSP-safe). */}
      <details className="group relative md:hidden">
        <summary className="flex h-9 items-center gap-2 rounded-full border border-line-strong px-4 text-sm font-medium text-ink marker:content-['']">
          Menu
          <span
            aria-hidden="true"
            className="inline-block transition-transform group-open:rotate-90"
          >
            ›
          </span>
        </summary>
        <nav
          aria-label="Site"
          className="absolute right-0 mt-2 flex w-52 flex-col gap-1 rounded-[10px] border border-line bg-panel p-2 shadow-xl shadow-black/10"
        >
          {LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="rounded-md px-3 py-2 text-sm font-medium text-ink-2 transition-colors hover:bg-raised hover:text-ink"
            >
              {link.label}
            </Link>
          ))}
        </nav>
      </details>
    </>
  );
}
