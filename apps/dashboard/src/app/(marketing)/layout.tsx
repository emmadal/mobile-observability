import { SiteFooter } from '@/components/marketing/site-footer';
import { SiteHeader } from '@/components/marketing/site-header';
import './marketing.css';

export default function MarketingLayout({ children }: LayoutProps<'/'>) {
  return (
    <div className="marketing flex min-h-svh flex-1 flex-col">
      <SiteHeader />
      <main id="main" className="flex flex-1 flex-col">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
