import Link from 'next/link';

/** The public-site nav: short, all server-rendered, no dropdowns. */
const LINKS = [
  { href: '/features/crashes', label: 'Features' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/docs/quickstart', label: 'Docs' },
];

export function MarketingNav() {
  return (
    <nav aria-label="Site" className="hidden items-center gap-6 md:flex">
      {LINKS.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          className="rounded text-xs font-medium text-ink-2 transition-colors hover:text-ink"
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}
