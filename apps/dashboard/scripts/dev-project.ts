/**
 * Local development bootstrap: creates (once) a demo owner, organization and
 * project, and prints a fresh ingest key and upload token.
 *
 *   pnpm --filter @mobile-observability/dashboard dev:project
 *
 * Never run against production: the demo password is public.
 */
import { and, eq } from 'drizzle-orm';
import { getDb } from '../src/db/client';
import { apiKeys, member, organization, projects, user } from '../src/db/schema';
import { isWorkspaceUnclaimed } from '../src/lib/auth/access-policy';
import { auth } from '../src/lib/auth/server';
import { generateKey } from '../src/server/keys/keys';

const EMAIL = process.env.DEMO_EMAIL ?? 'demo@mobile-observability.dev';
const PASSWORD = process.env.DEMO_PASSWORD ?? 'observability-demo';

async function main() {
  if (process.env.NODE_ENV === 'production')
    throw new Error('dev-project must not run in production');
  const db = getDb();

  let [owner] = await db.select().from(user).where(eq(user.email, EMAIL));
  if (!owner) {
    // The workspace is invite-only: the demo owner can only be the first account.
    if (!(await isWorkspaceUnclaimed())) {
      throw new Error(
        `This database already has accounts. Invite ${EMAIL} from Settings, or run dev:project on an empty database.`,
      );
    }
    await auth.api.signUpEmail({ body: { email: EMAIL, password: PASSWORD, name: 'Demo Owner' } });
    [owner] = await db.select().from(user).where(eq(user.email, EMAIL));
  }
  if (!owner) throw new Error('could not create demo user');

  // The demo owner is a local bootstrap account: make sure its address is
  // verified, so it can sign in even with public sign-up on (which then
  // requires verification before every password sign-in).
  if (!owner.emailVerified) {
    await db.update(user).set({ emailVerified: true }).where(eq(user.id, owner.id));
    owner = { ...owner, emailVerified: true };
  }

  let [membership] = await db.select().from(member).where(eq(member.userId, owner.id));
  if (!membership) {
    const orgId = crypto.randomUUID();
    await db.insert(organization).values({
      id: orgId,
      name: 'Demo',
      slug: 'demo',
      createdBy: owner.id,
      createdAt: new Date(),
    });
    await db.insert(member).values({
      id: crypto.randomUUID(),
      organizationId: orgId,
      userId: owner.id,
      role: 'owner',
      createdAt: new Date(),
    });
    [membership] = await db.select().from(member).where(eq(member.userId, owner.id));
  }
  if (!membership) throw new Error('could not create demo organization');

  let [project] = await db
    .select()
    .from(projects)
    .where(
      and(eq(projects.organizationId, membership.organizationId), eq(projects.slug, 'example')),
    );
  if (!project) {
    [project] = await db
      .insert(projects)
      .values({ organizationId: membership.organizationId, name: 'Example app', slug: 'example' })
      .returning();
  }
  if (!project) throw new Error('could not create demo project');

  const reactNative = generateKey('ingest', 'react-native');
  const flutter = generateKey('ingest', 'flutter');
  const upload = generateKey('upload');
  await db.insert(apiKeys).values([
    {
      projectId: project.id,
      kind: 'ingest',
      framework: 'react-native',
      keyHash: reactNative.hash,
      keyPrefix: reactNative.prefix,
      publicKey: reactNative.key,
      createdBy: owner.id,
    },
    {
      projectId: project.id,
      kind: 'ingest',
      framework: 'flutter',
      keyHash: flutter.hash,
      keyPrefix: flutter.prefix,
      publicKey: flutter.key,
      createdBy: owner.id,
    },
    {
      projectId: project.id,
      kind: 'upload',
      keyHash: upload.hash,
      keyPrefix: upload.prefix,
      createdBy: owner.id,
    },
  ]);

  console.log(
    JSON.stringify(
      {
        email: EMAIL,
        password: PASSWORD,
        projectId: project.id,
        ingestKey: reactNative.key,
        flutterIngestKey: flutter.key,
        uploadToken: upload.key,
      },
      null,
      2,
    ),
  );
  await db.$client.end();
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
