import { betterAuth } from 'better-auth';
import type { GoogleProfile } from 'better-auth/social-providers';
import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { account, user } from '@/db/schema';
import { db, resetDatabase } from '../../../test/fixtures';

/**
 * Account linking under a fake Google provider: the ID token is a JSON
 * profile, accepted without a signature. Only the provider is faked; every
 * linking rule comes from the production options.
 */
interface FakeProfile {
  sub: string;
  email: string;
  emailVerified: boolean;
}

// Public sign-up mode: the options read the flag when the module loads.
vi.stubEnv('PUBLIC_SIGNUP_ENABLED', 'true');
const { authOptions } = await import('./server');

const testAuth = betterAuth({
  ...authOptions,
  socialProviders: {
    google: {
      clientId: 'test-client',
      clientSecret: 'test-secret',
      verifyIdToken: async () => true,
      getUserInfo: async (tokens) => {
        const profile = JSON.parse(tokens.idToken ?? '{}') as FakeProfile;
        return {
          user: {
            name: 'Ada (Google)',
            email: profile.email,
            emailVerified: profile.emailVerified,
          },
          // The account id is read from `sub`; the rest of the profile is unused.
          data: profile as unknown as GoogleProfile,
        };
      },
    },
  },
});

const email = 'ada@example.com';
const password = 'attacker chosen password';

const googleSignIn = (profile: Partial<FakeProfile> = {}) =>
  testAuth.api.signInSocial({
    body: {
      provider: 'google',
      idToken: {
        token: JSON.stringify({ sub: 'google-ada', email, emailVerified: true, ...profile }),
      },
    },
  });

async function accountsOf(email: string) {
  const [row] = await db.select({ id: user.id }).from(user).where(eq(user.email, email));
  if (!row) return [];
  return db
    .select({ providerId: account.providerId })
    .from(account)
    .where(eq(account.userId, row.id));
}

beforeEach(async () => {
  await resetDatabase();
});

afterAll(() => {
  vi.unstubAllEnvs();
});

describe('account linking (AC-13, AC-14)', () => {
  it('refuses to link Google onto an unverified password account (pre-hijack)', async () => {
    // Someone registers the victim's address with their own password.
    await testAuth.api.signUpEmail({ body: { name: 'Mallory', email, password } });

    // The owner of the address signs in with Google: no implicit link.
    await expect(googleSignIn()).rejects.toMatchObject({ statusCode: 401 });
    expect((await accountsOf(email)).map((a) => a.providerId)).toEqual(['credential']);
    const [row] = await db
      .select({ verified: user.emailVerified })
      .from(user)
      .where(eq(user.email, email));
    expect(row?.verified).toBe(false);
  });

  it('never lets an unverified password account sign in', async () => {
    await testAuth.api.signUpEmail({ body: { name: 'Mallory', email, password } });
    await expect(testAuth.api.signInEmail({ body: { email, password } })).rejects.toMatchObject({
      statusCode: 403,
    });
  });

  it('links Google onto a verified password account (one user, two sign-in methods)', async () => {
    await testAuth.api.signUpEmail({ body: { name: 'Ada', email, password } });
    await db.update(user).set({ emailVerified: true }).where(eq(user.email, email));

    const result = await googleSignIn();
    expect(result).toMatchObject({ redirect: false });
    const providers = (await accountsOf(email)).map((a) => a.providerId).sort();
    expect(providers).toEqual(['credential', 'google']);
    expect(await db.select({ id: user.id }).from(user)).toHaveLength(1);
  });

  it('does not link when Google reports the address as unverified', async () => {
    await testAuth.api.signUpEmail({ body: { name: 'Ada', email, password } });
    await db.update(user).set({ emailVerified: true }).where(eq(user.email, email));

    await expect(googleSignIn({ emailVerified: false })).rejects.toMatchObject({
      statusCode: 401,
    });
    expect((await accountsOf(email)).map((a) => a.providerId)).toEqual(['credential']);
  });
});
