import { AccountIcon, KeyIcon, ShieldIcon } from '@/components/icons';
import { SubNav } from '@/components/sub-nav';
import { PageHeader } from '@/components/ui';

const SECTIONS = [
  { href: '/account', label: 'Overview', icon: <AccountIcon /> },
  { href: '/account/security', label: 'Password & security', icon: <ShieldIcon /> },
  { href: '/account/connections', label: 'Sign-in methods', icon: <KeyIcon /> },
];

/** Your own account, one section per route. */
export default function AccountLayout({ children }: LayoutProps<'/account'>) {
  return (
    <>
      <PageHeader
        title="Account"
        description="Your profile, how you sign in and what protects it."
      />
      <SubNav label="Account sections" items={SECTIONS} />
      {children}
    </>
  );
}
