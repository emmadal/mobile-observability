'use server';

import { and, eq } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { getDb } from '@/db/client';
import { projects } from '@/db/schema';
import { recordAudit } from '@/features/audit/service';
import { getOrgContext } from '@/features/projects/access';
import { type ProjectPlatform, parseNewProject } from '@/features/projects/platform';
import {
  createProject,
  deleteProject,
  ProjectNameMismatchError,
  ProjectNotFoundError,
  rotateKey,
} from '@/features/projects/service';
import { getCurrentUser } from '@/lib/auth/session';
import { PlanLimitError } from '@/lib/billing/limits';
import { clientIp } from '@/lib/request-origin';
import type { KeyFramework, KeyKind } from '@/server/keys/keys';

const deleteSchema = z.object({
  projectId: z.uuid(),
  confirmName: z.string().max(200),
});

const rotateSchema = z.object({
  projectId: z.uuid(),
  kind: z.enum(['ingest', 'upload']),
  framework: z.enum(['react-native', 'flutter']).optional(),
});

export interface CreateProjectState {
  error?: string;
  fieldErrors?: { name?: string; platform?: string };
  /** Keys are returned once; the upload token is never stored in clear. */
  created?: {
    id: string;
    name: string;
    platform: ProjectPlatform;
    reactNativeIngestKey: string;
    flutterIngestKey: string;
    uploadToken: string;
  };
}

export interface DeleteProjectState {
  error?: string;
}

export interface RotateKeyState {
  error?: string;
  projectId?: string;
  kind?: KeyKind;
  framework?: KeyFramework;
  /** The new key, shown once. */
  key?: string;
}

export async function createProjectAction(
  _state: CreateProjectState,
  formData: FormData,
): Promise<CreateProjectState> {
  const context = await getOrgContext();
  if (!context) return { error: 'No organization found for this account.' };
  if (context.role !== 'owner') return { error: 'Only the workspace owner can create projects.' };

  const parsed = parseNewProject({
    name: formData.get('name'),
    platform: formData.get('platform'),
  });
  if (!parsed.ok) return { fieldErrors: parsed.fieldErrors };

  let project: Awaited<ReturnType<typeof createProject>>;
  try {
    project = await createProject({
      organizationId: context.organizationId,
      userId: context.userId,
      name: parsed.data.name,
      platform: parsed.data.platform,
    });
  } catch (error) {
    if (error instanceof PlanLimitError) return { error: error.message };
    throw error;
  }
  const actor = await getCurrentUser();
  await recordAudit(getDb(), {
    organizationId: context.organizationId,
    actorId: actor.id,
    actorEmail: actor.email,
    action: 'project.created',
    target: project.name,
    ip: await clientIp(),
  });
  revalidatePath('/settings', 'layout');
  return {
    created: {
      id: project.id,
      name: project.name,
      platform: parsed.data.platform,
      reactNativeIngestKey: project.ingestKeys.reactNative,
      flutterIngestKey: project.ingestKeys.flutter,
      uploadToken: project.uploadToken,
    },
  };
}

export async function rotateKeyAction(
  _state: RotateKeyState,
  formData: FormData,
): Promise<RotateKeyState> {
  const context = await getOrgContext();
  if (!context) return { error: 'No organization found for this account.' };
  if (context.role !== 'owner') return { error: 'Only owners can rotate keys.' };

  const parsed = rotateSchema.safeParse({
    projectId: formData.get('projectId'),
    kind: formData.get('kind'),
    framework: formData.get('framework') ?? undefined,
  });
  if (!parsed.success) return { error: 'Invalid request.' };
  const framework = parsed.data.kind === 'ingest' ? parsed.data.framework : undefined;
  if (parsed.data.kind === 'ingest' && !framework) return { error: 'Invalid request.' };

  // The audit entry names the project, so resolve it before the rotation.
  const db = getDb();
  const [project] = await db
    .select({ name: projects.name })
    .from(projects)
    .where(
      and(
        eq(projects.id, parsed.data.projectId),
        eq(projects.organizationId, context.organizationId),
      ),
    )
    .limit(1);
  if (!project) return { error: 'Project not found.' };

  try {
    const key = await rotateKey({
      organizationId: context.organizationId,
      projectId: parsed.data.projectId,
      kind: parsed.data.kind,
      framework,
      userId: context.userId,
    });
    const actor = await getCurrentUser();
    await recordAudit(db, {
      organizationId: context.organizationId,
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'project.key_rotated',
      target: framework
        ? `${project.name} (${parsed.data.kind}, ${framework})`
        : `${project.name} (${parsed.data.kind})`,
      ip: await clientIp(),
    });
    revalidatePath('/settings', 'layout');
    return { projectId: parsed.data.projectId, kind: parsed.data.kind, framework, key };
  } catch (error) {
    if (error instanceof ProjectNotFoundError) return { error: 'Project not found.' };
    throw error;
  }
}

/**
 * Owner-only. Deletes the project and, through ON DELETE CASCADE, every row
 * of its data, then returns to Settings with a confirmation notice.
 */
export async function deleteProjectAction(
  _state: DeleteProjectState,
  formData: FormData,
): Promise<DeleteProjectState> {
  const context = await getOrgContext();
  if (!context) return { error: 'No organization found for this account.' };
  if (context.role !== 'owner') return { error: 'Only the workspace owner can delete projects.' };

  const parsed = deleteSchema.safeParse({
    projectId: formData.get('projectId'),
    confirmName: formData.get('confirmName'),
  });
  if (!parsed.success) return { error: 'Invalid request.' };

  let name: string;
  try {
    ({ name } = await deleteProject({
      organizationId: context.organizationId,
      projectId: parsed.data.projectId,
      confirmName: parsed.data.confirmName,
    }));
  } catch (error) {
    if (error instanceof ProjectNotFoundError) return { error: 'Project not found.' };
    if (error instanceof ProjectNameMismatchError) {
      return { error: 'Type the project name exactly as shown to confirm.' };
    }
    throw error;
  }
  const actor = await getCurrentUser();
  await recordAudit(getDb(), {
    organizationId: context.organizationId,
    actorId: actor.id,
    actorEmail: actor.email,
    action: 'project.deleted',
    target: name,
    ip: await clientIp(),
  });

  // Every page lists or filters by project.
  revalidatePath('/', 'layout');
  redirect(`/settings?deleted=${encodeURIComponent(name)}`);
}
