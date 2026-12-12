import { Suspense } from 'react';
import { getOrgContext } from '@/features/projects/access';
import { TeamPanel } from '@/features/team/team-panel';
import { getRequestOrigin } from '@/lib/request-origin';
import { NoWorkspace, SectionSkeleton } from '../section';

export const metadata = { title: 'People' };

export default function PeopleSettingsPage() {
  return (
    <Suspense fallback={<SectionSkeleton />}>
      <PeopleContent />
    </Suspense>
  );
}

async function PeopleContent() {
  const [context, origin] = await Promise.all([getOrgContext(), getRequestOrigin()]);
  if (!context) return <NoWorkspace />;
  return (
    <div className="flex flex-col gap-4 px-5 py-6 sm:px-8">
      <TeamPanel context={context} origin={origin} />
    </div>
  );
}
