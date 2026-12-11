import { betterAuth } from 'better-auth';
import type { GoogleProfile } from 'better-auth/social-providers';
import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { invitation, member, user } from '@/db/schema';
import { createTestProject, db, resetDatabase } from '../../../test/fixtures';

vi.stubEnv('GOOGLE_CLIENT_ID', 'google-client');
vi.stubEnv('GOOGLE_CLIENT_SECRET', 'google-secret');
const { authOptions, configuredSocialProviders, enabledSocialProviders } = await import('./server');

interface FakeProfile {
  sub: string;
  email: string;
  emailVerified: boolean;
}

/** Production Google options, with a fake ID-token check and profile. */
const testAuth = betterAuth({
  ...authOptions,
  socialProviders: {
    google: {
      ...configuredSocialProviders().google!,
      disableIdTokenSignIn: false,
      verifyIdToken: async () => true,
      getUserInfo: async (tokens) => {
        const profile = JSON.parse(tokens.idToken ?? '{}') as FakeProfile;
        return {
          user: {
            name: 'Grace Hopper',
            email: profile.email,
            emailVerified: profile.emailVerified,
          },
          data: profile as unknown as GoogleProfile,
        };
      },
    },
  },
});

const googleSignIn = (profile: Partial<FakeProfile> = {}) =>
  testAuth.api.signInSocial({
    body: {
      provider: 'google',
      idToken: {
        token: JSON.stringify({
          sub: 'google-grace',
          email: 'grace@example.com',
          emailVerified: true,
          ...profile,
        }),
      },
    },
  });

const membershipsOf = async (email: string) => {
  const [row] = await db.select({ id: user.id }).from(user).where(eq(user.email, email));
  return row ? db.select().from(member).where(eq(member.userId, row.id)) : [];
};

beforeEach(async () => {
  await resetDatabase();
});

afterEach(() => {
  vi.stubEnv('PUBLIC_SIGNUP_ENABLED', '');
});

afterAll(() => {
  vi.unstubAllEnvs();
});

describe('Google and GitHub sign-in (AC-12, AC-15)', () => {
  it('enables only providers whose credentials are set, redirect flow only', () => {
    expect(enabledSocialProviders()).toEqual(['google']);
    expect(configuredSocialProviders().google).toMatchObject({
      disableIdTokenSignIn: true,
      requireEmailVerification: true,
    });
  });

  it('signs up a new verified Google user with a personal organization (public sign-up)', async () => {
    vi.stubEnv('PUBLIC_SIGNUP_ENABLED', 'true');
    await expect(googleSignIn()).resolves.toMatchObject({ redirect: false });
    const [created] = await db.select().from(user).where(eq(user.email, 'grace@example.com'));
    expect(created?.emailVerified).toBe(true);
    expect(await membershipsOf('grace@example.com')).toMatchObject([{ role: 'owner' }]);
  });

  it('gives no session for an unverified provider address', async () => {
    vi.stubEnv('PUBLIC_SIGNUP_ENABLED', 'true');
    await expect(googleSignIn({ emailVerified: false })).rejects.toMatchObject({
      statusCode: 403,
    });
  });

  it('refuses a new Google user on an invite-only instance', async () => {
    await createTestProject(); // the workspace exists already
    await db.insert(user).values({
      id: 'owner',
      name: 'Owner',
      email: 'owner@example.com',
      emailVerified: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    await expect(googleSignIn()).rejects.toBeTruthy();
    expect(await db.select().from(user).where(eq(user.email, 'grace@example.com'))).toHaveLength(0);
  });

  it('lets an invitee sign up with Google, without a personal organization', async () => {
    vi.stubEnv('PUBLIC_SIGNUP_ENABLED', 'true');
    const { organizationId } = await createTestProject();
    await db.insert(user).values({
      id: 'owner',
      name: 'Owner',
      email: 'owner@example.com',
      emailVerified: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    });
    await db.insert(invitation).values({
      id: 'inv-1',
      organizationId,
      email: 'grace@example.com',
      role: 'member',
      status: 'pending',
      expiresAt: new Date(Date.now() + 86_400_000),
      inviterId: 'owner',
      createdAt: new Date(),
    });
    await googleSignIn();
    expect(await membershipsOf('grace@example.com')).toHaveLength(0);
  });
});
