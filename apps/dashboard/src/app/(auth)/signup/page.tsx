import Link from 'next/link';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { DASHBOARD_HOME } from '@/features/signup/service';
import { getInvitationForSignup } from '@/features/team/service';
import { isWorkspaceUnclaimed } from '@/lib/auth/access-policy';
import { getSessionUser } from '@/lib/auth/session';
import { isPlanId, PLANS } from '@/lib/billing/plans';
import { isPublicSignupEnabled } from '@/lib/flags';
import { InvitationForm, SetupForm, SignUpForm } from '../auth-form';
import { SocialButtons } from '../social-buttons';

export const metadata = { title: 'Join workspace' };

/**
 * Invite-only sign-up. With an invitation link the invitee creates their
 * account; on a fresh instance (no account yet) the first visitor sets the
 * workspace up and owns it; otherwise there is nothing to sign up for.
 */
export default function SignupPage({ searchParams }: PageProps<'/signup'>) {
  return (
    <Suspense fallback={<div className="h-80" />}>
      <SignupContent searchParams={searchParams} />
    </Suspense>
  );
}

function Heading({ title, description }: { title: string; description: string }) {
  return (
    <>
      <h1 className="font-wide text-xl font-semibold tracking-tight text-ink">{title}</h1>
      <p className="mt-1.5 mb-8 text-sm text-ink-2">{description}</p>
    </>
  );
}

const signInLink = (
  <Link href="/login" className="rounded font-medium text-ink underline underline-offset-4">
    Sign in
  </Link>
);

async function SignupContent({
  searchParams,
}: {
  searchParams: Promise<{ invitation?: string | string[]; plan?: string | string[] }>;
}) {
  // Request-time render before any database read (the pool reads the clock).
  await connection();
  // The proxy already redirects authenticated users away; this is the
  // server-verified backstop for direct visits and stale cookies.
  const [user, params] = await Promise.all([getSessionUser(), searchParams]);
  if (user) redirect(DASHBOARD_HOME);

  const invitationId =
    typeof params.invitation === 'string' ? params.invitation.slice(0, 128) : null;

  if (invitationId) {
    const invitation = await getInvitationForSignup(invitationId);
    if (!invitation) {
      return (
        <>
          <Heading
            title="This invite link no longer works"
            description="It expired, was revoked, or was already used. Ask the workspace owner for a new link."
          />
          <p className="text-xs text-ink-3">Already have an account? {signInLink}</p>
        </>
      );
    }
    return (
      <>
        <Heading
          title={`Join ${invitation.organizationName}`}
          description="Choose your name and a password to finish creating your account."
        />
        <SocialButtons next={`/join/${invitation.id}`} />
        <InvitationForm
          invitationId={invitation.id}
          email={invitation.email}
          withPassword={!isPublicSignupEnabled()}
        />
        <p className="mt-8 border-t border-line pt-5 text-xs text-ink-3">
          Already have an account? {signInLink}
        </p>
      </>
    );
  }

  if (isPublicSignupEnabled()) {
    const plan = isPlanId(params.plan) ? params.plan : undefined;
    const paid = plan && plan !== 'free' ? PLANS[plan] : null;
    return (
      <>
        <Heading
          title="Create your account"
          description={
            paid
              ? `Start your ${paid.trialDays}-day ${paid.name} trial. You add a card after verifying your email; nothing is charged before the trial ends.`
              : 'Free forever for one app. No card needed.'
          }
        />
        <SocialButtons plan={plan} />
        <SignUpForm plan={plan} />
        <p className="mt-8 border-t border-line pt-5 text-xs text-ink-3">
          Already have an account? {signInLink}
        </p>
      </>
    );
  }

  if (await isWorkspaceUnclaimed()) {
    return (
      <>
        <Heading
          title="Set up this workspace"
          description="This instance has no account yet. The first account owns the workspace and invites everyone else."
        />
        <SetupForm />
      </>
    );
  }

  return (
    <>
      <Heading
        title="Accounts are created by invitation"
        description="Ask the workspace owner to send you an invite link, then open it to create your account."
      />
      <p className="text-xs text-ink-3">Already have an account? {signInLink}</p>
    </>
  );
}
