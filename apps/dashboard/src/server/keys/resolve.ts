import { and, eq, isNull } from 'drizzle-orm';
import type { Database } from '@/db/client';
import { apiKeys, projects } from '@/db/schema';
import { TtlCache } from './key-cache';
import { hashKey, type KeyFramework, type KeyKind, looksLikeKey } from './keys';

export interface ResolvedProject {
  projectId: string;
  organizationId: string;
  sdkEnabled: boolean;
  sampleRate: number;
  retentionDays: number;
  /** Framework this ingest key belongs to; null for upload tokens. */
  framework: KeyFramework | null;
}

/** Revoked keys stop working within this window (AC-30: <= 60 s). */
export const KEY_CACHE_TTL_MS = 30_000;
const NEGATIVE_TTL_MS = 10_000;

const cache = new TtlCache<string, ResolvedProject | null>();

function isFramework(value: string | null | undefined): value is KeyFramework {
  return value === 'react-native' || value === 'flutter';
}

/**
 * A key only works for the SDK framework it was issued to. Requests from SDKs
 * that predate the framework header are treated as React Native, and legacy
 * ingest keys (created before per-framework keys) are React Native keys.
 */
function frameworkAllows(
  project: ResolvedProject,
  rawFramework: string | null | undefined,
): boolean {
  if (project.framework === null) return true;
  if (rawFramework !== null && rawFramework !== undefined && rawFramework !== '') {
    return isFramework(rawFramework) && rawFramework === project.framework;
  }
  return project.framework === 'react-native';
}

/** Resolves an API key to its project, or null when unknown, revoked or used by the wrong SDK. */
export async function resolveKey(
  db: Database,
  rawKey: string | null | undefined,
  kind: KeyKind,
  rawFramework?: string | null,
): Promise<ResolvedProject | null> {
  if (!looksLikeKey(rawKey, kind)) return null;
  const hash = hashKey(rawKey);
  const cacheKey = `${kind}:${hash}`;
  let project = cache.get(cacheKey);
  if (project === undefined) {
    const [row] = await db
      .select({
        projectId: projects.id,
        organizationId: projects.organizationId,
        sdkEnabled: projects.sdkEnabled,
        sampleRate: projects.sampleRate,
        retentionDays: projects.retentionDays,
        framework: apiKeys.framework,
      })
      .from(apiKeys)
      .innerJoin(projects, eq(apiKeys.projectId, projects.id))
      .where(and(eq(apiKeys.keyHash, hash), eq(apiKeys.kind, kind), isNull(apiKeys.revokedAt)))
      .limit(1);

    project = row
      ? {
          ...row,
          // Rows created before framework scoping are React Native ingest keys.
          framework: row.framework ?? (kind === 'ingest' ? 'react-native' : null),
        }
      : null;
    cache.set(cacheKey, project, project ? KEY_CACHE_TTL_MS : NEGATIVE_TTL_MS);
  }
  if (!project) return null;
  if (kind === 'ingest' && !frameworkAllows(project, rawFramework)) return null;
  return project;
}

/** Drops cached lookups (after rotation in the same process, and in tests). */
export function clearKeyCache(): void {
  cache.clear();
}
