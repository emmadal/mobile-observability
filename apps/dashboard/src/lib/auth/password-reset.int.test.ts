import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { user } from '@/db/schema';
import { db, resetDatabase } from '../../../test/fixtures';

vi.stubEnv('PUBLIC_SIGNUP_ENABLED', 'true');
const { auth } = await import('./server');

const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);

function lastLink(): URL {
  const line = info.mock.calls
    .map((args) => String(args[0]))
    .reverse()
    .find((l) => l.includes('http'));
  const url = line?.match(/https?:\/\/\S+/)?.[0];
  if (!url) throw new Error('no email link logged');
  return new URL(url);
}

beforeEach(async () => {
  await resetDatabase();
  info.mockClear();
  await db.insert(user).values({
    id: 'ada',
    name: 'Ada',
    email: 'ada@example.com',
    emailVerified: true,
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  // A password account, as if created earlier.
  const context = await auth.$context;
  await context.internalAdapter.linkAccount({
    userId: 'ada',
    providerId: 'credential',
    accountId: 'ada',
    password: await context.password.hash('first password 123'),
  });
});

afterAll(() => {
  vi.unstubAllEnvs();
});

describe('password reset (T6)', () => {
  it('resets the password from the emailed link', async () => {
    await auth.api.requestPasswordReset({
      body: { email: 'ada@example.com', redirectTo: '/reset-password' },
    });
    const link = lastLink();
    expect(link.pathname).toMatch(/\/api\/auth\/reset-password\/.+/);
    const token = link.pathname.split('/').at(-1)!;

    await auth.api.resetPassword({ body: { token, newPassword: 'second password 456' } });

    await expect(
      auth.api.signInEmail({ body: { email: 'ada@example.com', password: 'first password 123' } }),
    ).rejects.toMatchObject({ statusCode: 401 });
    await expect(
      auth.api.signInEmail({ body: { email: 'ada@example.com', password: 'second password 456' } }),
    ).resolves.toMatchObject({ user: { email: 'ada@example.com' } });
  });

  it('marks an unverified address verified (the link proves it)', async () => {
    await db.update(user).set({ emailVerified: false }).where(eq(user.id, 'ada'));
    await auth.api.requestPasswordReset({
      body: { email: 'ada@example.com', redirectTo: '/reset-password' },
    });
    const token = lastLink().pathname.split('/').at(-1)!;
    await auth.api.resetPassword({ body: { token, newPassword: 'second password 456' } });
    const [row] = await db.select().from(user).where(eq(user.id, 'ada'));
    expect(row?.emailVerified).toBe(true);
  });

  it('answers the same for an unknown address and sends nothing', async () => {
    const result = await auth.api.requestPasswordReset({
      body: { email: 'nobody@example.com', redirectTo: '/reset-password' },
    });
    expect(result).toMatchObject({ status: true });
    expect(info).not.toHaveBeenCalled();
  });

  it('rejects an unknown token', async () => {
    await expect(
      auth.api.resetPassword({ body: { token: 'not-a-token', newPassword: 'whatever password' } }),
    ).rejects.toMatchObject({ statusCode: 400 });
  });
});
