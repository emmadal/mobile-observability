'use client';

import { type InputHTMLAttributes, useActionState } from 'react';
import {
  type AuthFormState,
  acceptInvitation,
  requestPasswordReset,
  resetPassword,
  setUpWorkspace,
  signIn,
  signUp,
} from '@/app/actions/auth';
import { FieldError, FormError, labelClass } from '@/components/ui';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

const initialState: AuthFormState = {};

type FieldName = 'name' | 'email' | 'password' | 'organization';

function Field({
  name,
  label,
  state,
  ...input
}: {
  name: FieldName;
  label: string;
  state: AuthFormState;
} & InputHTMLAttributes<HTMLInputElement>) {
  const error = state.fieldErrors?.[name];
  return (
    <label className={labelClass} htmlFor={name}>
      {label}
      <Input
        id={name}
        name={name}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${name}-error` : undefined}
        className="mt-1.5"
        {...input}
      />
      <FieldError id={`${name}-error`} message={error} />
    </label>
  );
}

/**
 * Client forms only render fields and error strings. Passwords travel through
 * the Server Action POST — never stored in client state, and no auth internals
 * are bundled here.
 */
export function SignInForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState(signIn, initialState);
  return (
    <form action={action} className="flex flex-col gap-5">
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <Field name="email" label="Email" type="email" autoComplete="email" required state={state} />
      <Field
        name="password"
        label="Password"
        type="password"
        autoComplete="current-password"
        required
        state={state}
      />
      <FormError message={state.error} />
      <Button
        type="submit"
        disabled={pending}
        className="h-10 w-full px-4 text-[0.9375rem] font-semibold"
      >
        {pending ? 'Signing in…' : 'Sign in'}
      </Button>
    </form>
  );
}

export function SetupForm() {
  const [state, action, pending] = useActionState(setUpWorkspace, initialState);
  return (
    <form action={action} className="flex flex-col gap-5">
      <Field name="name" label="Your name" autoComplete="name" required state={state} />
      <Field
        name="organization"
        label="Workspace name"
        autoComplete="organization"
        placeholder="Acme mobile"
        required
        state={state}
      />
      <Field name="email" label="Email" type="email" autoComplete="email" required state={state} />
      <Field
        name="password"
        label="Password"
        type="password"
        autoComplete="new-password"
        minLength={10}
        required
        state={state}
      />
      <FormError message={state.error} />
      <Button
        type="submit"
        disabled={pending}
        className="h-10 w-full px-4 text-[0.9375rem] font-semibold"
      >
        {pending ? 'Setting up…' : 'Create workspace'}
      </Button>
    </form>
  );
}

/** Shown after public sign-up: the account waits for its email link. */
function CheckInbox({ email }: { email: string }) {
  return (
    <div role="status" className="rounded-lg border border-line bg-panel px-5 py-6">
      <p className="font-medium text-ink">Check your inbox</p>
      <p className="mt-2 text-sm text-ink-2">
        We sent a link to <span className="font-medium text-ink">{email}</span>. Open it within 24
        hours to choose your password and finish creating your account. No email? Check your spam
        folder, or sign up again to get a new link.
      </p>
    </div>
  );
}

export function SignUpForm({ plan }: { plan?: string }) {
  const [state, action, pending] = useActionState(signUp, initialState);
  if (state.sent) return <CheckInbox email={state.sent.email} />;
  return (
    <form action={action} className="flex flex-col gap-5">
      {plan ? <input type="hidden" name="plan" value={plan} /> : null}
      <Field name="name" label="Your name" autoComplete="name" required state={state} />
      <Field
        name="email"
        label="Work email"
        type="email"
        autoComplete="email"
        required
        state={state}
      />
      <FormError message={state.error} />
      <Button
        type="submit"
        disabled={pending}
        className="h-10 w-full px-4 text-[0.9375rem] font-semibold"
      >
        {pending ? 'Creating your account…' : 'Create account'}
      </Button>
    </form>
  );
}

export function InvitationForm({
  invitationId,
  email,
  withPassword = true,
}: {
  invitationId: string;
  email: string;
  /** Public sign-up: the password is chosen from the emailed link instead. */
  withPassword?: boolean;
}) {
  const [state, action, pending] = useActionState(acceptInvitation, initialState);
  if (state.sent) return <CheckInbox email={state.sent.email} />;
  return (
    <form action={action} className="flex flex-col gap-5">
      <input type="hidden" name="invitation" value={invitationId} />
      <label className={labelClass} htmlFor="invitation-email">
        Email
        <Input id="invitation-email" value={email} readOnly disabled className="mt-1.5" />
      </label>
      <Field name="name" label="Your name" autoComplete="name" required state={state} />
      {withPassword ? (
        <Field
          name="password"
          label="Choose a password"
          type="password"
          autoComplete="new-password"
          minLength={10}
          required
          state={state}
        />
      ) : null}
      <FormError message={state.error} />
      <Button
        type="submit"
        disabled={pending}
        className="h-10 w-full px-4 text-[0.9375rem] font-semibold"
      >
        {pending ? 'Joining…' : 'Join workspace'}
      </Button>
    </form>
  );
}

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, initialState);
  if (state.sent) {
    return (
      <div role="status" className="rounded-lg border border-line bg-panel px-5 py-6">
        <p className="font-medium text-ink">Check your inbox</p>
        <p className="mt-2 text-sm text-ink-2">
          If an account exists for <span className="font-medium text-ink">{state.sent.email}</span>,
          a reset link is on its way. It is valid for 24 hours.
        </p>
      </div>
    );
  }
  return (
    <form action={action} className="flex flex-col gap-5">
      <Field name="email" label="Email" type="email" autoComplete="email" required state={state} />
      <FormError message={state.error} />
      <Button
        type="submit"
        disabled={pending}
        className="h-10 w-full px-4 text-[0.9375rem] font-semibold"
      >
        {pending ? 'Sending…' : 'Send reset link'}
      </Button>
    </form>
  );
}

export function ResetPasswordForm({ token, next }: { token: string; next?: string }) {
  const [state, action, pending] = useActionState(resetPassword, initialState);
  return (
    <form action={action} className="flex flex-col gap-5">
      <input type="hidden" name="token" value={token} />
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <Field
        name="password"
        label="New password"
        type="password"
        autoComplete="new-password"
        minLength={10}
        required
        state={state}
      />
      <FormError message={state.error} />
      <Button
        type="submit"
        disabled={pending}
        className="h-10 w-full px-4 text-[0.9375rem] font-semibold"
      >
        {pending ? 'Saving…' : 'Set new password'}
      </Button>
    </form>
  );
}
