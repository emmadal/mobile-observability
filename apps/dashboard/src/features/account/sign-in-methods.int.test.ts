import { betterAuth } from 'better-auth';
import type { GoogleProfile } from 'better-auth/social-providers';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { resetDatabase } from '../../../test/fixtures';

vi.stubEnv('GOOGLE_CLIENT_ID', 'google-client');
vi.stubEnv('GOOGLE_CLIENT_SECRET', 'google-secret');
const { authOptions, configuredSocialProviders } = await import('@/lib/auth/server');
const { signInMethods } = await import('./sign-in-methods');

const testAuth = betterAuth({
  ...authOptions,
  socialProviders: {
    google: {
      ...configuredSocialProviders().google!,
      disableIdTokenSignIn: false,
      verifyIdToken: async () => true,
      getUserInfo: async () => ({
        user: { name: 'Ada', email: 'ada@example.com', emailVerified: true },
        data: { sub: 'google-ada' } as unknown as GoogleProfile,
      }),
    },
  },
});

async function signedInAda(): Promise<Headers> {
  // First account of an invite-only instance (allowed to sign up).
  const response = (await testAuth.api.signUpEmail({
    body: { name: 'Ada', email: 'ada@example.com', password: 'correct horse battery' },
    asResponse: true,
  })) as unknown as Response;
  return new Headers({
    cookie: response.headers
      .getSetCookie()
      .map((value) => value.split(';')[0])
      .join('; '),
  });
}

const providersOf = async (headers: Headers) =>
  (await testAuth.api.listUserAccounts({ headers })).map((account) => account.providerId);

/** Unlink by row id, as the panel does (the API takes accountId, not providerId). */
const unlinkByProvider = async (headers: Headers, providerId: string) => {
  const accounts = await testAuth.api.listUserAccounts({ headers });
  const account = accounts.find((candidate) => candidate.providerId === providerId);
  return testAuth.api.unlinkAccount({ body: { accountId: account!.id }, headers });
};

beforeEach(async () => {
  await resetDatabase();
});

afterAll(() => {
  vi.unstubAllEnvs();
});

describe('sign-in methods (AC-13)', () => {
  it('lists the password and each configured provider', () => {
    expect(signInMethods(['credential'])).toEqual([
      { id: 'credential', label: 'Email and password', connected: true, canDisconnect: false },
      { id: 'google', label: 'Google', connected: false, canDisconnect: false },
    ]);
  });

  it('connects Google explicitly, then refuses to remove the last method', async () => {
    const headers = await signedInAda();
    await testAuth.api.linkSocialAccount({
      body: { provider: 'google', idToken: { token: 'fake' } },
      headers,
    });
    expect((await providersOf(headers)).sort()).toEqual(['credential', 'google']);
    expect(signInMethods(await providersOf(headers)).every((m) => m.canDisconnect)).toBe(true);

    await unlinkByProvider(headers, 'credential');
    expect(await providersOf(headers)).toEqual(['google']);
    expect(signInMethods(['google']).find((m) => m.id === 'google')?.canDisconnect).toBe(false);
    await expect(unlinkByProvider(headers, 'google')).rejects.toMatchObject({
      statusCode: 400,
    });
  });
});
