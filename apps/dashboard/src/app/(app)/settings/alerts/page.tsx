import { Suspense } from 'react';
import { AlertsPanel } from '@/features/alerts/alerts-panel';
import { listAlertRules } from '@/features/alerts/service';
import { getFilterOptions } from '@/features/overview/service';
import { getOrgContext } from '@/features/projects/access';
import { getEntitlements } from '@/lib/billing/entitlements';
import { NoWorkspace, SectionSkeleton } from '../section';

export const metadata = { title: 'Alerts' };

export default function AlertsSettingsPage() {
  return (
    <Suspense fallback={<SectionSkeleton />}>
      <AlertsContent />
    </Suspense>
  );
}

async function AlertsContent() {
  const context = await getOrgContext();
  if (!context) return <NoWorkspace />;
  const [rules, options, entitlements] = await Promise.all([
    listAlertRules(context.organizationId),
    getFilterOptions(context.organizationId),
    getEntitlements(context.organizationId),
  ]);
  return (
    <div className="flex flex-col gap-4 px-5 py-6 sm:px-8">
      <AlertsPanel
        rules={rules}
        projects={options.projects.map((project) => ({ id: project.id, name: project.name }))}
        canManage={context.role === 'owner'}
        limit={entitlements.limits.alertRules}
      />
    </div>
  );
}
