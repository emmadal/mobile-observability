import 'server-only';

import { and, desc, eq, inArray, isNull, like, or, sql } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { apiKeys, projects } from '@/db/schema';
import { assertCanAdd } from '@/lib/billing/limits';
import { slugify } from '@/lib/slug';
import { decodeCursor, encodeCursor, keysetCondition, nextCursor } from '@/server/db/keyset';
import { generateKey, type KeyFramework, type KeyKind } from '@/server/keys/keys';
import { clearKeyCache } from '@/server/keys/resolve';
import type { ProjectPlatform } from './platform';

export const PROJECTS_PAGE_SIZE = 20;

export interface IngestKeySummary {
  key: string;
  createdAt: Date;
}

export interface ProjectSummary {
  id: string;
  name: string;
  slug: string;
  platform: ProjectPlatform | null;
  createdAt: Date;
  sdkEnabled: boolean;
  /** One public ingest key per SDK framework; null when every key was revoked. */
  ingestKeys: {
    reactNative: IngestKeySummary | null;
    flutter: IngestKeySummary | null;
  };
  /** The upload token is a secret stored hashed: only its prefix can be shown again. */
  uploadToken: { prefix: string; createdAt: Date } | null;
}

export interface ProjectListPage {
  projects: ProjectSummary[];
  cursor: string | null;
  hasMore: boolean;
}

export interface CreatedProject {
  id: string;
  name: string;
  slug: string;
  platform: ProjectPlatform | null;
  ingestKeys: {
    reactNative: string;
    flutter: string;
  };
  uploadToken: string;
}

export class ProjectNotFoundError extends Error {
  constructor() {
    super('Project not found');
    this.name = 'ProjectNotFoundError';
  }
}

export class ProjectNameMismatchError extends Error {
  constructor() {
    super('The typed name does not match the project name');
    this.name = 'ProjectNameMismatchError';
  }
}

/** One page of projects, newest first, with their active keys. */
export async function listProjects(
  organizationId: string,
  rawCursor: string | null,
): Promise<ProjectListPage> {
  const db = getDb();
  const cursor = decodeCursor(rawCursor);
  const rows = await db
    .select({
      id: projects.id,
      name: projects.name,
      slug: projects.slug,
      platform: projects.platform,
      createdAt: projects.createdAt,
      sdkEnabled: projects.sdkEnabled,
      cursorSort: projects.createdAt,
      cursorId: projects.id,
    })
    .from(projects)
    .where(
      and(
        eq(projects.organizationId, organizationId),
        cursor
          ? keysetCondition(projects.createdAt, projects.id, cursor, 'timestamptz')
          : undefined,
      ),
    )
    .orderBy(desc(projects.createdAt), desc(projects.id))
    .limit(PROJECTS_PAGE_SIZE + 1);

  const page = rows.slice(0, PROJECTS_PAGE_SIZE);
  const { cursor: next, hasMore } = nextCursor(rows, PROJECTS_PAGE_SIZE);
  return {
    projects: await withKeys(page),
    cursor: next ? encodeCursor(next) : null,
    hasMore,
  };
}

/** One project of the organization with its active keys, or null. */
export async function getProjectSummary(
  organizationId: string,
  projectId: string,
): Promise<ProjectSummary | null> {
  const db = getDb();
  const rows = await db
    .select({
      id: projects.id,
      name: projects.name,
      slug: projects.slug,
      platform: projects.platform,
      createdAt: projects.createdAt,
      sdkEnabled: projects.sdkEnabled,
    })
    .from(projects)
    .where(and(eq(projects.id, projectId), eq(projects.organizationId, organizationId)))
    .limit(1);
  const [project] = await withKeys(rows);
  return project ?? null;
}

type ProjectRow = Pick<ProjectSummary, 'id' | 'name' | 'slug' | 'createdAt' | 'sdkEnabled'> & {
  platform: ProjectSummary['platform'] | null | undefined;
};

/** Adds each project's newest active keys (rotation revokes the previous one). */
async function withKeys(rows: ProjectRow[]): Promise<ProjectSummary[]> {
  if (rows.length === 0) return [];
  const keys = await getDb()
    .select({
      projectId: apiKeys.projectId,
      kind: apiKeys.kind,
      framework: apiKeys.framework,
      publicKey: apiKeys.publicKey,
      prefix: apiKeys.keyPrefix,
      createdAt: apiKeys.createdAt,
    })
    .from(apiKeys)
    .where(
      and(
        inArray(
          apiKeys.projectId,
          rows.map((project) => project.id),
        ),
        isNull(apiKeys.revokedAt),
      ),
    )
    .orderBy(desc(apiKeys.createdAt));

  const reactNativeKeys = new Map<string, IngestKeySummary>();
  const flutterKeys = new Map<string, IngestKeySummary>();
  const uploadTokens = new Map<string, { prefix: string; createdAt: Date }>();
  for (const key of keys) {
    if (key.kind === 'ingest' && key.publicKey) {
      const map = key.framework === 'flutter' ? flutterKeys : reactNativeKeys;
      if (!map.has(key.projectId)) {
        map.set(key.projectId, { key: key.publicKey, createdAt: key.createdAt });
      }
    } else if (key.kind === 'upload' && !uploadTokens.has(key.projectId)) {
      uploadTokens.set(key.projectId, { prefix: key.prefix, createdAt: key.createdAt });
    }
  }

  return rows.map((project) => ({
    id: project.id,
    name: project.name,
    slug: project.slug,
    platform: project.platform ?? null,
    createdAt: project.createdAt,
    sdkEnabled: project.sdkEnabled,
    ingestKeys: {
      reactNative: reactNativeKeys.get(project.id) ?? null,
      flutter: flutterKeys.get(project.id) ?? null,
    },
    uploadToken: uploadTokens.get(project.id) ?? null,
  }));
}

export interface ProjectActivity {
  /** Sessions started in the last 24 hours. */
  sessions24h: number;
  openIssues: number;
  /** When the newest session last reported, or null before the first event. */
  lastDataAt: Date | null;
}

/** What the projects list shows under each card: is the app reporting? */
export async function projectActivity(projectIds: string[]): Promise<Map<string, ProjectActivity>> {
  const result = new Map<string, ProjectActivity>();
  if (projectIds.length === 0) return result;
  for (const id of projectIds) result.set(id, { sessions24h: 0, openIssues: 0, lastDataAt: null });
  const db = getDb();
  const ids = sql.join(
    projectIds.map((id) => sql`${id}::uuid`),
    sql`, `,
  );
  const [sessionRows, issueRows] = await Promise.all([
    db.execute<{ project_id: string; sessions_24h: number; last_seen: string | Date | null }>(sql`
      select project_id,
        count(*) filter (where started_at >= now() - interval '24 hours')::int as sessions_24h,
        max(last_seen_at) as last_seen
      from sessions
      where project_id in (${ids})
      group by project_id`),
    db.execute<{ project_id: string; open_issues: number }>(sql`
      select project_id, count(*)::int as open_issues
      from issues
      where project_id in (${ids}) and status = 'open'
      group by project_id`),
  ]);
  for (const row of sessionRows.rows) {
    const entry = result.get(row.project_id);
    if (!entry) continue;
    entry.sessions24h = Number(row.sessions_24h);
    entry.lastDataAt = row.last_seen ? new Date(row.last_seen) : null;
  }
  for (const row of issueRows.rows) {
    const entry = result.get(row.project_id);
    if (entry) entry.openIssues = Number(row.open_issues);
  }
  return result;
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === '23505'
  );
}

/**
 * Creates a project with both keys. The slug is made unique inside the
 * organization; a concurrent insert with the same slug is retried.
 */
export async function createProject(input: {
  organizationId: string;
  userId: string;
  name: string;
  platform?: ProjectPlatform;
}): Promise<CreatedProject> {
  const db = getDb();
  const reactNative = generateKey('ingest', 'react-native');
  const flutter = generateKey('ingest', 'flutter');
  const upload = generateKey('upload');

  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      return await db.transaction(async (tx) => {
        await assertCanAdd(tx, input.organizationId, 'projects', { lock: true });
        const base = slugify(input.name, 44);
        const taken = await tx
          .select({ slug: projects.slug })
          .from(projects)
          .where(
            and(
              eq(projects.organizationId, input.organizationId),
              or(eq(projects.slug, base), like(projects.slug, `${base}-%`)),
            ),
          );
        const used = new Set(taken.map((row) => row.slug));
        let slug = base;
        for (let suffix = 2; used.has(slug) && suffix < 1_000; suffix += 1) {
          slug = `${base}-${suffix}`;
        }

        const [project] = await tx
          .insert(projects)
          // Explicit millisecond precision keeps the keyset cursor exact:
          // defaultNow() stores microseconds, which a JS Date cannot encode.
          .values({
            organizationId: input.organizationId,
            name: input.name,
            slug,
            platform: input.platform ?? null,
            createdAt: new Date(),
          })
          .returning({
            id: projects.id,
            name: projects.name,
            slug: projects.slug,
            platform: projects.platform,
          });
        if (!project) throw new Error('Project insert returned no row');

        await tx.insert(apiKeys).values([
          {
            projectId: project.id,
            kind: 'ingest',
            framework: 'react-native',
            keyHash: reactNative.hash,
            keyPrefix: reactNative.prefix,
            publicKey: reactNative.key,
            createdBy: input.userId,
          },
          {
            projectId: project.id,
            kind: 'ingest',
            framework: 'flutter',
            keyHash: flutter.hash,
            keyPrefix: flutter.prefix,
            publicKey: flutter.key,
            createdBy: input.userId,
          },
          {
            projectId: project.id,
            kind: 'upload',
            keyHash: upload.hash,
            keyPrefix: upload.prefix,
            createdBy: input.userId,
          },
        ]);

        return {
          ...project,
          platform: project.platform ?? null,
          ingestKeys: { reactNative: reactNative.key, flutter: flutter.key },
          uploadToken: upload.key,
        };
      });
    } catch (error) {
      if (!isUniqueViolation(error) || attempt === 2) throw error;
    }
  }
  throw new Error('Could not create the project');
}

/**
 * Revokes the active key of `kind` (and, for ingest, of `framework`) and
 * issues a new one. The key cache is cleared so the old key is rejected
 * immediately in this process; other instances stop accepting it within the
 * 30 s cache TTL (AC-30: <= 60 s).
 */
export async function rotateKey(input: {
  organizationId: string;
  projectId: string;
  kind: KeyKind;
  framework?: KeyFramework;
  userId: string;
}): Promise<string> {
  const framework = input.kind === 'ingest' ? (input.framework ?? 'react-native') : undefined;
  const generated = generateKey(input.kind, framework ?? 'react-native');
  await getDb().transaction(async (tx) => {
    const [project] = await tx
      .select({ id: projects.id })
      .from(projects)
      .where(
        and(eq(projects.id, input.projectId), eq(projects.organizationId, input.organizationId)),
      )
      .limit(1);
    if (!project) throw new ProjectNotFoundError();

    await tx
      .update(apiKeys)
      .set({ revokedAt: new Date() })
      .where(
        and(
          eq(apiKeys.projectId, project.id),
          eq(apiKeys.kind, input.kind),
          framework ? eq(apiKeys.framework, framework) : undefined,
          isNull(apiKeys.revokedAt),
        ),
      );

    await tx.insert(apiKeys).values({
      projectId: project.id,
      kind: input.kind,
      framework: framework ?? null,
      keyHash: generated.hash,
      keyPrefix: generated.prefix,
      publicKey: input.kind === 'ingest' ? generated.key : null,
      createdBy: input.userId,
    });
  });

  clearKeyCache();
  return generated.key;
}

/**
 * Permanently deletes a project and all of its data. Every table holding
 * project data (keys, sessions, errors, issues, events, requests, metrics,
 * endpoint templates, source maps, alert rules) references projects with
 * ON DELETE CASCADE, so this one delete removes everything atomically.
 * The caller must type the project's exact name.
 */
export async function deleteProject(input: {
  organizationId: string;
  projectId: string;
  confirmName: string;
}): Promise<{ name: string }> {
  const deleted = await getDb().transaction(async (tx) => {
    const [project] = await tx
      .select({ id: projects.id, name: projects.name })
      .from(projects)
      .where(
        and(eq(projects.id, input.projectId), eq(projects.organizationId, input.organizationId)),
      )
      .for('update')
      .limit(1);
    if (!project) throw new ProjectNotFoundError();
    if (input.confirmName.trim() !== project.name) throw new ProjectNameMismatchError();

    await tx.delete(projects).where(eq(projects.id, project.id));
    return project;
  });

  // Its keys stop working in this process now; other instances get a 401 on
  // their next write (the foreign key fails) and drop the key within the TTL.
  clearKeyCache();
  return { name: deleted.name };
}
