'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { getDb } from '@/db/client';
import { recordAudit } from '@/features/audit/service';
import { MAX_JOURNEY_NAME_LENGTH, parseJourneySteps } from '@/features/journeys/model';
import {
  createJourney,
  deleteJourney,
  getJourney,
  JourneyProjectError,
} from '@/features/journeys/service';
import { getOrgContext } from '@/features/projects/access';
import { getCurrentUser } from '@/lib/auth/session';
import { getEntitlements } from '@/lib/billing/entitlements';
import { clientIp } from '@/lib/request-origin';

export interface CreateJourneyState {
  error?: string;
  fieldErrors?: { name?: string; steps?: string };
}

const createSchema = z.object({
  projectId: z.uuid(),
  name: z
    .string()
    .trim()
    .min(2, 'Name the journey (at least 2 characters).')
    .max(MAX_JOURNEY_NAME_LENGTH, `At most ${MAX_JOURNEY_NAME_LENGTH} characters.`),
});

/** Any member of a workspace whose plan includes journeys can add one. */
export async function createJourneyAction(
  _previous: CreateJourneyState,
  formData: FormData,
): Promise<CreateJourneyState> {
  const context = await getOrgContext();
  if (!context) return { error: 'This account is not part of a workspace.' };
  const entitlements = await getEntitlements(context.organizationId);
  if (!entitlements.features.journeys) {
    return { error: 'Journeys are part of the Starter and Enterprise plans.' };
  }

  const parsed = createSchema.safeParse({
    projectId: formData.get('projectId'),
    name: formData.get('name'),
  });
  if (!parsed.success) {
    const name = parsed.error.issues.find((issue) => issue.path[0] === 'name')?.message;
    return name ? { fieldErrors: { name } } : { error: 'Choose a project.' };
  }
  const steps = parseJourneySteps(formData.getAll('stepKind'), formData.getAll('stepName'));
  if (steps.error) return { fieldErrors: { steps: steps.error } };

  let id: string;
  try {
    id = await createJourney({
      organizationId: context.organizationId,
      projectId: parsed.data.projectId,
      name: parsed.data.name,
      steps: steps.steps,
      createdBy: context.userId,
    });
  } catch (error) {
    if (error instanceof JourneyProjectError) return { error: 'Choose a project.' };
    throw error;
  }
  const actor = await getCurrentUser();
  await recordAudit(getDb(), {
    organizationId: context.organizationId,
    actorId: actor.id,
    actorEmail: actor.email,
    action: 'journey.created',
    target: parsed.data.name,
    ip: await clientIp(),
  });
  revalidatePath('/journeys');
  redirect(`/journeys/${id}`);
}

/** Removes a journey of the workspace; telemetry is untouched. */
export async function deleteJourneyAction(formData: FormData): Promise<void> {
  const id = z.uuid().safeParse(formData.get('journeyId'));
  if (!id.success) return;
  const context = await getOrgContext();
  if (!context) return;
  const journey = await getJourney(context.organizationId, id.data);
  if (!journey) return;
  if (!(await deleteJourney(context.organizationId, id.data))) return;
  const actor = await getCurrentUser();
  await recordAudit(getDb(), {
    organizationId: context.organizationId,
    actorId: actor.id,
    actorEmail: actor.email,
    action: 'journey.deleted',
    target: journey.name,
    ip: await clientIp(),
  });
  revalidatePath('/journeys');
  redirect('/journeys');
}
