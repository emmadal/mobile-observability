import { EnvelopeIcon, LayersIcon, ShieldIcon, TeamIcon, WarningIcon } from '@/components/icons';
import { SubNav } from '@/components/sub-nav';
import { PageHeader } from '@/components/ui';

const SECTIONS = [
  { href: '/settings', label: 'Projects', icon: <LayersIcon />, matches: ['/settings/projects/'] },
  { href: '/settings/alerts', label: 'Alerts', icon: <WarningIcon /> },
  { href: '/settings/notifications', label: 'Notifications', icon: <EnvelopeIcon /> },
  { href: '/settings/people', label: 'People', icon: <TeamIcon /> },
  { href: '/settings/audit', label: 'Audit log', icon: <ShieldIcon /> },
];

/** Settings, one section per route, with tabs under the header. */
export default function SettingsLayout({ children }: LayoutProps<'/settings'>) {
  return (
    <>
      <PageHeader
        title="Settings"
        description="Projects and their keys, alerting, the people in this workspace and what they did."
      />
      <SubNav label="Settings sections" items={SECTIONS} />
      {children}
    </>
  );
}
