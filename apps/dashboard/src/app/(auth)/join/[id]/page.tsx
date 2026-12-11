import Link from 'next/link';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { joinInvitation } from '@/app/actions/auth';
import { primaryButtonClass } from '@/components/ui';
import { getInvitationForSignup } from '@/features/team/service';
import { getSessionUser } from '@/lib/auth/session';

export const metadata = { title: 'Join workspace' };

/**
 * Where a verified invitee lands (public sign-up): one click joins the
 * organization of the invitation, when it was sent to this account's email.
 */
export default function JoinPage({ params }: PageProps<'/join/[id]'>) {
  return (
    <Suspense fallback={<div className="h-56" />}>
      <JoinContent params={params} />
    </Suspense>
  );
}

async function JoinContent({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const [{ id }, user] = await Promise.all([params, getSessionUser()]);
  if (!user) redirect(`/login?next=${encodeURIComponent(`/join/${id}`)}`);
  const invitation = await getInvitationForSignup(id.slice(0, 128));

  if (!invitation || invitation.email.toLowerCase() !== user.email.toLowerCase()) {
    return (
      <>
        <h1 className="font-wide text-xl font-semibold tracking-tight text-ink">
          This invite link no longer works
        </h1>
        <p className="mt-1.5 mb-8 text-sm text-ink-2">
          It expired, was revoked, or was sent to another email address. Ask the workspace owner for
          a new link.
        </p>
        <Link
          href="/overview"
          className="text-sm font-medium text-ink underline underline-offset-4"
        >
          Go to your dashboard
        </Link>
      </>
    );
  }

  return (
    <>
      <h1 className="font-wide text-xl font-semibold tracking-tight text-ink">
        Join {invitation.organizationName}
      </h1>
      <p className="mt-1.5 mb-8 text-sm text-ink-2">
        You were invited as {invitation.email}. Join to see its projects.
      </p>
      <form action={joinInvitation}>
        <input type="hidden" name="invitation" value={invitation.id} />
        <button type="submit" className={`${primaryButtonClass} h-10 w-full`}>
          Join {invitation.organizationName}
        </button>
      </form>
    </>
  );
}
