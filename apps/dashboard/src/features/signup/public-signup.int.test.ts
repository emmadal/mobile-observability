import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { invitation, member, organization, user } from '@/db/schema';
import { createTestProject, db, resetDatabase } from '../../../test/fixtures';

// Public sign-up mode: auth options read the flag when their module loads.
vi.stubEnv('PUBLIC_SIGNUP_ENABLED', 'true');
const { registerAccount, SIGNUPS_PER_IP_PER_HOUR } = await import('./service');
const { auth } = await import('@/lib/auth/server');

const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);

const register = (email: string, extra: { ip?: string; plan?: 'starter' | null } = {}) =>
  registerAccount({
    name: 'Ada Lovelace',
    email,
    password: 'correct horse battery',
    plan: extra.plan ?? null,
    ip: extra.ip ?? `10.0.0.${Math.floor(Math.random() * 250)}`,
  });

/** The verification link logged by the dev mailer for this address. */
function lastVerificationLink(email: string): string {
  const call = info.mock.calls
    .map((args) => String(args[0]))
    .reverse()
    .find((line) => line.includes(`to=${email.slice(0, 1)}***@`));
  const url = call?.match(/https?:\/\/\S+/)?.[0];
  if (!url) throw new Error(`no verification email for ${email}`);
  return url;
}

beforeEach(async () => {
  await resetDatabase();
  info.mockClear();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.stubEnv('PUBLIC_SIGNUP_ENABLED', 'true');
});

afterAll(() => {
  vi.unstubAllEnvs();
});

describe('public email sign-up (AC-11, AC-16)', () => {
  it('creates the account with its own organization, owned by it', async () => {
    expect(await register('ada@example.com')).toEqual({ ok: true });
    const [created] = await db.select().from(user).where(eq(user.email, 'ada@example.com'));
    expect(created?.emailVerified).toBe(false);
    const memberships = await db
      .select({ role: member.role, name: organization.name })
      .from(member)
      .innerJoin(organization, eq(organization.id, member.organizationId))
      .where(eq(member.userId, created!.id));
    expect(memberships).toEqual([{ role: 'owner', name: "Ada's workspace" }]);
  });

  it('lets anyone sign up (no invitation needed)', async () => {
    await register('ada@example.com');
    expect(await register('grace@example.com')).toEqual({ ok: true });
    expect(await db.select().from(user)).toHaveLength(2);
  });

  it('emails a verification link that signs in and opens the dashboard', async () => {
    await register('ada@example.com', { plan: 'starter' });
    const link = new URL(lastVerificationLink('ada@example.com'));
    expect(link.searchParams.get('callbackURL')).toBe('/settings?upgrade=starter#billing');

    const response = await auth.handler(new Request(link));
    expect(response.status).toBe(302);
    expect(response.headers.getSetCookie().join(';')).toContain('session_token');
    const [verified] = await db.select().from(user).where(eq(user.email, 'ada@example.com'));
    expect(verified?.emailVerified).toBe(true);
  });

  it('refuses password sign-in until the email is verified, and resends the link', async () => {
    await register('ada@example.com');
    info.mockClear();
    await expect(
      auth.api.signInEmail({
        body: { email: 'ada@example.com', password: 'correct horse battery' },
      }),
    ).rejects.toMatchObject({ statusCode: 403 });
    expect(lastVerificationLink('ada@example.com')).toContain('verify-email');
  });

  it('answers the same for an address that already has an account', async () => {
    await register('ada@example.com');
    expect(await register('ada@example.com')).toEqual({ ok: true });
    expect(await db.select().from(user)).toHaveLength(1);
  });

  it('limits sign-up attempts per IP address', async () => {
    const results = [];
    for (let index = 0; index <= SIGNUPS_PER_IP_PER_HOUR; index += 1) {
      results.push(await register(`user${index}@example.com`, { ip: '203.0.113.7' }));
    }
    expect(results.at(-1)).toMatchObject({ ok: false, status: 429 });
    expect(await db.select().from(user)).toHaveLength(SIGNUPS_PER_IP_PER_HOUR);
  });

  it('gives an invitee no personal organization', async () => {
    const { organizationId } = await createTestProject();
    const [inviter] = await db
      .insert(user)
      .values({
        id: 'inviter',
        name: 'Owner',
        email: 'owner@example.com',
        emailVerified: true,
        createdAt: new Date(),
        updatedAt: new Date(),
      })
      .returning();
    await db.insert(invitation).values({
      id: 'inv-1',
      organizationId,
      email: 'grace@example.com',
      role: 'member',
      status: 'pending',
      expiresAt: new Date(Date.now() + 86_400_000),
      inviterId: inviter!.id,
      createdAt: new Date(),
    });
    await register('grace@example.com');
    const [grace] = await db.select().from(user).where(eq(user.email, 'grace@example.com'));
    expect(await db.select().from(member).where(eq(member.userId, grace!.id))).toHaveLength(0);
  });

  it('is closed when public sign-up is off', async () => {
    vi.stubEnv('PUBLIC_SIGNUP_ENABLED', '');
    expect(await register('ada@example.com')).toMatchObject({ ok: false, status: 403 });
  });
});
