import { passkey } from '@better-auth/passkey';
import { waitUntil } from '@vercel/functions';
import { type BetterAuthOptions, betterAuth } from 'better-auth';
import { drizzleAdapter } from 'better-auth/adapters/drizzle';
import { APIError } from 'better-auth/api';
import { nextCookies } from 'better-auth/next-js';
import { organization, twoFactor } from 'better-auth/plugins';
import { eq } from 'drizzle-orm';
import * as authSchema from '@/db/auth-schema';
import { getDb } from '@/db/client';
import { recordAuditForUser } from '@/features/audit/service';
import { getEntitlements } from '@/lib/billing/entitlements';
import { assertCanAdd, PlanLimitError } from '@/lib/billing/limits';
import { isPublicSignupEnabled } from '@/lib/flags';

import {
  canCreateAccount,
  canCreateOrganization,
  createPersonalOrganization,
  INVITE_ONLY_MESSAGE,
} from './access-policy';
import { resetPasswordEmail, setPasswordEmail, verificationEmail } from './emails';
import { isMailConfigured, sendEmail } from './mailer';

const secret = process.env.BETTER_AUTH_SECRET;
if (!secret || secret.length < 16) {
  throw new Error(
    'BETTER_AUTH_SECRET must be set to at least 16 characters (openssl rand -base64 32)',
  );
}

/** Sign-in providers whose credentials are configured. */
export type SocialProviderId = 'google' | 'github';

/**
 * Google and GitHub, each enabled when its client id and secret are set.
 * Redirect flow only (no client-sent ID tokens). Both report whether the
 * address is verified; an unverified one gets no session, and Better Auth
 * links a provider onto an existing account only when both sides are verified.
 */
export function configuredSocialProviders() {
  const providers: {
    google?: {
      clientId: string;
      clientSecret: string;
      prompt: 'select_account';
      disableIdTokenSignIn: true;
      requireEmailVerification: true;
    };
    github?: { clientId: string; clientSecret: string; requireEmailVerification: true };
  } = {};
  const env = process.env;
  if (env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET) {
    providers.google = {
      clientId: env.GOOGLE_CLIENT_ID,
      clientSecret: env.GOOGLE_CLIENT_SECRET,
      prompt: 'select_account',
      disableIdTokenSignIn: true,
      requireEmailVerification: true,
    };
  }
  if (env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET) {
    providers.github = {
      clientId: env.GITHUB_CLIENT_ID,
      clientSecret: env.GITHUB_CLIENT_SECRET,
      requireEmailVerification: true,
    };
  }
  return providers;
}

export function enabledSocialProviders(): SocialProviderId[] {
  return Object.keys(configuredSocialProviders()) as SocialProviderId[];
}

/**
 * Options shared by the app instance and integration tests (which add fake
 * social providers on top).
 */
const PRODUCT_NAME = 'Mobile Observability';

/** The dashboard's public origin: passkeys are bound to its host name. */
const DASHBOARD_ORIGIN = new URL(process.env.BETTER_AUTH_URL ?? 'http://localhost:3000');

export const authOptions = {
  database: drizzleAdapter(getDb(), { provider: 'pg', schema: authSchema }),
  socialProviders: configuredSocialProviders(),
  account: {
    accountLinking: {
      enabled: true,
      // No provider is trusted blindly: linking needs a verified address on
      // both sides (Better Auth's requireLocalEmailVerified default).
      trustedProviders: [],
      allowDifferentEmails: false,
    },
  },
  disabledPaths: [
    // Listing invitations by email would let someone who registers an invitee's
    // (unverified) address discover and accept the invite. Accepting therefore
    // requires the secret invitation link, and the session email must match.
    '/organization/list-user-invitations',
    // Accounts and organizations are only created through the dashboard's
    // server actions (first-run setup, invitation links), which call auth.api
    // directly; these paths only close the public HTTP routes.
    '/sign-up/email',
    '/organization/create',
    // Mail-sending routes stay server-side only, behind the per-IP and
    // per-address limits of the server actions (no email bombing).
    '/request-password-reset',
    '/send-verification-email',
  ],
  advanced: {
    // Emails go out after the response, so its timing does not reveal
    // whether an address has an account.
    backgroundTasks: {
      handler: (promise: Promise<unknown>) =>
        waitUntil(
          promise.catch((error: unknown) => {
            console.error('[auth] background task failed', error);
          }),
        ),
    },
  },
  databaseHooks: {
    user: {
      create: {
        // Invite-only workspace: the first account, then invitees only.
        before: async (newUser) => {
          if (!(await canCreateAccount(newUser.email))) {
            throw new APIError('FORBIDDEN', { message: INVITE_ONLY_MESSAGE });
          }
          return { data: newUser };
        },
        after: async (createdUser) => {
          await createPersonalOrganization(createdUser);
        },
      },
    },
    session: {
      create: {
        // Self-healing: if the account's personal organization failed to be
        // created earlier (a transient database error after the user row was
        // committed), the next sign-in finishes the job. Idempotent.
        // The hook receives the session row (userId only), so the account is
        // read from the database.
        after: async (session) => {
          try {
            const [sessionUser] = await getDb()
              .select({
                id: authSchema.user.id,
                name: authSchema.user.name,
                email: authSchema.user.email,
              })
              .from(authSchema.user)
              .where(eq(authSchema.user.id, session.userId))
              .limit(1);
            if (sessionUser) await createPersonalOrganization(sessionUser);
          } catch (error) {
            console.error('[auth] could not back-fill the personal organization', error);
          }
        },
      },
    },
    account: {
      create: {
        // The provider's own callback creates the account row — the precise
        // moment Google/GitHub actually become a sign-in method (spec 1.3).
        // Intent alone would log connects that never completed.
        after: async (account) => {
          const row = account as { userId: string; providerId: string };
          if (!row.providerId.startsWith('google') && !row.providerId.startsWith('github')) return;
          try {
            const [user] = await getDb()
              .select({ email: authSchema.user.email })
              .from(authSchema.user)
              .where(eq(authSchema.user.id, row.userId))
              .limit(1);
            if (!user) return;
            await recordAuditForUser(getDb(), {
              actorId: row.userId,
              actorEmail: user.email,
              action: 'user.signin_method_connected',
              target: row.providerId,
            });
          } catch (error) {
            console.error('[audit] could not record method connect', error);
          }
        },
      },
    },
  },
  emailVerification: {
    // Public sign-up verifies through the set-password link instead
    // (src/features/signup/service.ts), so no link goes out at sign-up or
    // sign-in (requireEmailVerification would otherwise default them on).
    sendOnSignUp: false,
    sendOnSignIn: false,
    autoSignInAfterVerification: true,
    expiresIn: 24 * 60 * 60,
    sendVerificationEmail: async ({ user, url }) => {
      await sendEmail({ to: user.email, ...verificationEmail(url) });
    },
  },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 10,
    autoSignIn: true,
    // With public sign-up anyone can register any address, so a password
    // account only signs in once its email is proven (sign-up sets a random
    // password; the emailed link sets the real one). Better Auth also refuses
    // to link Google/GitHub onto an unverified local account (pre-hijack).
    requireEmailVerification: isPublicSignupEnabled(),
    // Also the sign-up link (choose your password), hence 24 hours.
    resetPasswordTokenExpiresIn: 24 * 60 * 60,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      const content = user.emailVerified ? resetPasswordEmail(url) : setPasswordEmail(url);
      await sendEmail({ to: user.email, ...content });
    },
    // Following the emailed reset link proves the address.
    onPasswordReset: async ({ user }) => {
      if (!user.emailVerified) {
        await getDb()
          .update(authSchema.user)
          .set({ emailVerified: true })
          .where(eq(authSchema.user.id, user.id));
      }
    },
  },
  session: { cookieCache: { enabled: true, maxAge: 60 } },
  plugins: [
    organization({
      // Only the workspace owner creates organizations; invitees join.
      allowUserToCreateOrganization: (user) => canCreateOrganization(user.id),
      // Invitations are shared as links from Settings; no email provider is required.
      sendInvitationEmail: async () => undefined,
      // With email configured, invitees must also prove email ownership.
      requireEmailVerificationOnInvitation: isMailConfigured(),
      invitationExpiresIn: 7 * 24 * 60 * 60,
      // Plan seats: members plus pending invitations (Better Auth caps both
      // at 100 by default, which would also cap "unlimited" plans).
      invitationLimit: 10_000,
      membershipLimit: async (_user, org) => {
        const { members } = (await getEntitlements(org.id)).limits;
        return Number.isFinite(members) ? members : 10_000;
      },
      organizationHooks: {
        beforeCreateInvitation: async ({ invitation }) => {
          try {
            await assertCanAdd(getDb(), invitation.organizationId, 'members', {
              excludeInviteEmail: invitation.email,
            });
          } catch (error) {
            if (error instanceof PlanLimitError) {
              throw new APIError('FORBIDDEN', { message: error.message });
            }
            throw error;
          }
        },
      },
    }),
    // TOTP with encrypted backup codes. Password sign-ins of accounts with
    // 2FA stop at /two-factor (a 10-minute signed cookie) until a code is
    // verified; wrong codes lock verification for a while (two_factor table).
    twoFactor({
      issuer: PRODUCT_NAME,
      backupCodeOptions: { amount: 10, length: 10, storeBackupCodes: 'encrypted' },
      twoFactorCookieMaxAge: 10 * 60,
      trustDeviceMaxAge: 30 * 24 * 60 * 60,
    }),
    // WebAuthn passkeys, bound to the dashboard's own host.
    passkey({
      rpID: DASHBOARD_ORIGIN.hostname,
      rpName: PRODUCT_NAME,
      origin: DASHBOARD_ORIGIN.origin,
    }),
    // Must stay last: it applies the cookies set by the plugins above.
    nextCookies(),
  ],
} satisfies BetterAuthOptions;

export const auth = betterAuth(authOptions);

export type AuthSession = typeof auth.$Infer.Session;
