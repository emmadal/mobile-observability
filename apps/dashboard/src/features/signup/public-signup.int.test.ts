import { eq } from 'drizzle-orm';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { invitation, member, organization, user } from '@/db/schema';
import { createTestProject, db, resetDatabase } from '../../../test/fixtures';

// Public sign-up mode: auth options read the flag when their module loads.
vi.stubEnv('PUBLIC_SIGNUP_ENABLED', 'true');
const { registerAccount, SIGNUPS_PER_IP_PER_HOUR, LINKS_PER_EMAIL_PER_HOUR } = await import(
  './service'
);
const { auth } = await import('@/lib/auth/server');

const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);

const register = (email: string, extra: { ip?: string; plan?: 'starter' | null } = {}) =>
  registerAccount({
    name: 'Ada Lovelace',
    email,
    plan: extra.plan ?? null,
    ip: extra.ip ?? `10.0.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`,
  });

/** Mail lines logged by the dev mailer for this address. */
const mailsTo = (email: string) =>
  info.mock.calls
    .map((args) => String(args[0]))
    .filter((line) => line.includes(`to=${email.slice(0, 1)}***@${email.split('@')[1]}`));

function lastLink(email: string): URL {
  const url = mailsTo(email)
    .at(-1)
    ?.match(/https?:\/\/\S+/)?.[0];
  if (!url) throw new Error(`no email link for ${email}`);
  return new URL(url);
}

/** Follows the emailed link like a browser: returns the page it lands on. */
async function follow(link: URL): Promise<URL> {
  const response = await auth.handler(new Request(link));
  expect(response.status).toBe(302);
  return new URL(response.headers.get('location')!, 'http://localhost:3000');
}

/** Chooses a password from an emailed link (what /reset-password does). */
async function choosePassword(email: string, password: string) {
  const landing = await follow(lastLink(email));
  await auth.api.resetPassword({
    body: { token: landing.searchParams.get('token')!, newPassword: password },
  });
  return landing;
}

const signIn = (email: string, password: string) =>
  auth.api.signInEmail({ body: { email, password } });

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

describe('public sign-up (AC-11, AC-16)', () => {
  it('creates an unverified account with its own organization', async () => {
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

  it('emails a link where the inbox owner chooses the password, which verifies the address', async () => {
    await register('ada@example.com', { plan: 'starter' });
    expect(mailsTo('ada@example.com')[0]).toContain('Finish creating your');

    const landing = await choosePassword('ada@example.com', 'my own password 1');
    expect(landing.pathname).toBe('/reset-password');
    expect(landing.searchParams.get('welcome')).toBe('1');
    expect(landing.searchParams.get('next')).toBe('/settings?upgrade=starter#billing');

    const [verified] = await db.select().from(user).where(eq(user.email, 'ada@example.com'));
    expect(verified?.emailVerified).toBe(true);
    await expect(signIn('ada@example.com', 'my own password 1')).resolves.toMatchObject({
      user: { email: 'ada@example.com' },
    });
  });

  it('back-fills a missing personal organization at the next sign-in', async () => {
    const failures = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      await register('ada@example.com');
      await choosePassword('ada@example.com', 'my own password 1');
      const [ada] = await db.select().from(user).where(eq(user.email, 'ada@example.com'));
      if (!ada) throw new Error('account was not created');
      // A transient failure after the user row was committed left no organization.
      await db.delete(member).where(eq(member.userId, ada.id));

      await signIn('ada@example.com', 'my own password 1');

      const memberships = await db
        .select({ role: member.role, name: organization.name })
        .from(member)
        .innerJoin(organization, eq(organization.id, member.organizationId))
        .where(eq(member.userId, ada.id));
      expect(memberships).toEqual([{ role: 'owner', name: "Ada's workspace" }]);
      expect(failures).not.toHaveBeenCalled();
    } finally {
      failures.mockRestore();
    }
  });

  it('gives a pre-registered address no usable credential to whoever registered it', async () => {
    // Mallory registers the victim's address; she never sees its inbox.
    await register('victim@example.com');
    // The victim signs up later and receives a fresh link.
    await register('victim@example.com');
    await choosePassword('victim@example.com', 'victim password 42');

    expect(await db.select().from(user)).toHaveLength(1);
    await expect(signIn('victim@example.com', 'victim password 42')).resolves.toBeTruthy();
  });

  it('answers the same for an address that already has an account, sending a reset link', async () => {
    await register('ada@example.com');
    await choosePassword('ada@example.com', 'my own password 1');
    info.mockClear();
    expect(await register('ada@example.com')).toEqual({ ok: true });
    expect(mailsTo('ada@example.com')[0]).toContain('Reset your');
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

  it('sends at most a few links per address and IP, with the same answer', async () => {
    for (let index = 0; index <= LINKS_PER_EMAIL_PER_HOUR; index += 1) {
      expect(await register('ada@example.com', { ip: '198.51.100.1' })).toEqual({ ok: true });
    }
    expect(mailsTo('ada@example.com')).toHaveLength(LINKS_PER_EMAIL_PER_HOUR);
  });

  it('still sends the owner a link when someone else used up their own quota', async () => {
    for (let index = 0; index <= LINKS_PER_EMAIL_PER_HOUR; index += 1) {
      await register('ada@example.com', { ip: '198.51.100.66' });
    }
    info.mockClear();
    await register('ada@example.com', { ip: '192.0.2.10' });
    expect(mailsTo('ada@example.com')).toHaveLength(1);
  });

  it('gives an invitee no personal organization', async () => {
    const { organizationId } = await createTestProject();
    await db.insert(user).values({
      id: 'inviter',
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
      inviterId: 'inviter',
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

  it('keeps the mail-sending auth routes off the public API', async () => {
    const response = await auth.handler(
      new Request('http://localhost:3000/api/auth/request-password-reset', {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: 'http://localhost:3000' },
        body: JSON.stringify({ email: 'ada@example.com' }),
      }),
    );
    expect(response.status).toBe(404);
  });
});
