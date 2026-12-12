import { Suspense } from 'react';
import { NotificationsPanel } from '@/features/notifications/notifications-panel';
import { listChannels, listWorkspaceMembers } from '@/features/notifications/service';
import { getOrgContext } from '@/features/projects/access';
import { getEntitlements } from '@/lib/billing/entitlements';
import { NoWorkspace, SectionSkeleton } from '../section';

export const metadata = { title: 'Notifications' };

export default function NotificationsSettingsPage() {
  return (
    <Suspense fallback={<SectionSkeleton />}>
      <NotificationsContent />
    </Suspense>
  );
}

async function NotificationsContent() {
  const context = await getOrgContext();
  if (!context) return <NoWorkspace />;
  const isOwner = context.role === 'owner';
  const [channels, members, entitlements] = await Promise.all([
    listChannels(context.organizationId),
    isOwner ? listWorkspaceMembers(context.organizationId) : Promise.resolve([]),
    getEntitlements(context.organizationId),
  ]);
  return (
    <div className="flex flex-col gap-4 px-5 py-6 sm:px-8">
      <NotificationsPanel
        channels={channels}
        members={members}
        canManage={isOwner}
        included={entitlements.limits.alertRules > 0}
      />
    </div>
  );
}
