/**
 * Everything is read from the environment, with apps/dashboard/.env loaded
 * when it exists (variables already set in the shell win, e.g. a production
 * DATABASE_URL): FULL_ACCESS_EMAILS (the account; FULL_ACCESS_EMAIL picks one
 * when it lists several), FULL_ACCESS_PASSWORD, DATABASE_URL and
 * BETTER_AUTH_SECRET. Optional: FULL_ACCESS_NAME (default "Admin"). The
 * password is never printed, and only Better Auth's hash is stored. Safe to
 * re-run.
 */
import { randomUUID } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import { getDb } from '../src/db/client';
import { account, member, organization, user } from '../src/db/schema';
import { auth } from '../src/lib/auth/server';
import { fullAccessEmails } from '../src/lib/billing/entitlements';
import { slugify } from '../src/lib/slug';

const listed = fullAccessEmails();
const email =
  process.env.FULL_ACCESS_EMAIL?.trim().toLowerCase() ||
  (listed.length === 1 ? listed[0] : undefined);
const password = process.env.FULL_ACCESS_PASSWORD;
const name = process.env.FULL_ACCESS_NAME?.trim() || 'Admin';

/** Mirrors emailAndPassword.minPasswordLength in src/lib/auth/server.ts. */
const MIN_PASSWORD_LENGTH = 10;

async function main(): Promise<void> {
  if (!email || !password) {
    throw new Error(
      'Set FULL_ACCESS_EMAILS (or FULL_ACCESS_EMAIL) and FULL_ACCESS_PASSWORD, e.g. in .env.',
    );
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`FULL_ACCESS_PASSWORD must be at least ${MIN_PASSWORD_LENGTH} characters.`);
  }
  if (!listed.includes(email)) {
    console.warn(
      `${email} is not a full-access address (FULL_ACCESS_EMAILS): no plan is unlocked.`,
    );
  }

  const hash = await (await auth.$context).password.hash(password);
  const now = new Date();
  const summary = await getDb().transaction(async (tx) => {
    const [existing] = await tx
      .select({ id: user.id, name: user.name })
      .from(user)
      .where(eq(user.email, email));
    const userId = existing?.id ?? randomUUID();
    if (existing) {
      await tx.update(user).set({ emailVerified: true }).where(eq(user.id, userId));
    } else {
      await tx
        .insert(user)
        .values({ id: userId, name, email, emailVerified: true, createdAt: now, updatedAt: now });
    }

    const [credential] = await tx
      .select({ id: account.id })
      .from(account)
      .where(and(eq(account.userId, userId), eq(account.providerId, 'credential')));
    if (credential) {
      await tx
        .update(account)
        .set({ password: hash, updatedAt: now })
        .where(eq(account.id, credential.id));
    } else {
      await tx.insert(account).values({
        id: randomUUID(),
        accountId: userId,
        providerId: 'credential',
        userId,
        password: hash,
        createdAt: now,
        updatedAt: now,
      });
    }

    const [owned] = await tx
      .select({ name: organization.name })
      .from(member)
      .innerJoin(organization, eq(organization.id, member.organizationId))
      .where(and(eq(member.userId, userId), eq(member.role, 'owner')))
      .limit(1);
    let workspace = owned?.name;
    if (!workspace) {
      const firstName = (existing?.name ?? name).trim().split(/\s+/)[0] || 'My';
      workspace = `${firstName.slice(0, 40)}'s workspace`;
      const organizationId = randomUUID();
      await tx.insert(organization).values({
        id: organizationId,
        name: workspace,
        slug: `${slugify(workspace, 40)}-${organizationId.slice(0, 8)}`,
        // Full access applies only to workspaces the account created itself,
        // never to ones it was invited into as owner.
        createdBy: userId,
        createdAt: now,
      });
      await tx.insert(member).values({
        id: randomUUID(),
        organizationId,
        userId,
        role: 'owner',
        createdAt: now,
      });
    }
    return { created: !existing, workspace };
  });

  console.log(
    `${summary.created ? 'Created' : 'Updated'} ${email}: password set, address verified, owns "${summary.workspace}".`,
  );
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(() => getDb().$client.end());
