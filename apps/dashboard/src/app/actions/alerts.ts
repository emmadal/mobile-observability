'use server';

import { and, eq, inArray } from 'drizzle-orm';
import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { getDb } from '@/db/client';
import { alertRules, projects } from '@/db/schema';
import { createAlertRule } from '@/features/alerts/service';
import { recordAudit } from '@/features/audit/service';
import { getOrgContext } from '@/features/projects/access';
import { getCurrentUser } from '@/lib/auth/session';
import { PlanLimitError } from '@/lib/billing/limits';
import { clientIp } from '@/lib/request-origin';

const createSchema = z.object({
  projectId: z.uuid(),
  metric: z.enum(['crash_free_rate', 'api_error_rate', 'startup_p75']),
  window: z.enum(['1h', '6h', '24h']),
  threshold: z.coerce.number(),
});

/** crash_free_rate fires below (0..1); the others fire above (rate 0..1, ms). */
const THRESHOLD_BOUNDS: Record<string, { min: number; max: number }> = {
  crash_free_rate: { min: 0, max: 1 },
  api_error_rate: { min: 0, max: 1 },
  startup_p75: { min: 100, max: 60_000 },
};

/** Adds a threshold alert to a project the visitor's workspace owns. */
export async function createAlertRuleAction(formData: FormData): Promise<void> {
  const parsed = createSchema.safeParse({
    projectId: formData.get('projectId'),
    metric: formData.get('metric'),
    window: formData.get('window'),
    threshold: formData.get('threshold'),
  });
  if (!parsed.success) return;
  const { metric, threshold } = parsed.data;
  const bounds = THRESHOLD_BOUNDS[metric];
  if (!bounds || threshold < bounds.min || threshold > bounds.max) return;

  const context = await getOrgContext();
  if (context?.role !== 'owner') return;
  try {
    await createAlertRule({
      organizationId: context.organizationId,
      projectId: parsed.data.projectId,
      metric,
      window: parsed.data.window,
      threshold,
    });
  } catch (error) {
    // The form has no error slot: the panel shows the plan limit up front.
    if (error instanceof PlanLimitError) return;
    throw error;
  }
  const actor = await getCurrentUser();
  await recordAudit(getDb(), {
    organizationId: context.organizationId,
    actorId: actor.id,
    actorEmail: actor.email,
    action: 'alert_rule.created',
    target: `${metric} (${parsed.data.window})`,
    ip: await clientIp(),
  });
  revalidatePath('/settings', 'layout');
  revalidatePath('/');
}

/** Removes one of the workspace's alert rules. */
export async function deleteAlertRuleAction(formData: FormData): Promise<void> {
  const ruleId = z.uuid().safeParse(formData.get('ruleId'));
  if (!ruleId.success) return;
  const context = await getOrgContext();
  if (context?.role !== 'owner') return;

  const deleted = await getDb()
    .delete(alertRules)
    .where(
      inArray(
        alertRules.id,
        getDb()
          .select({ id: alertRules.id })
          .from(alertRules)
          .innerJoin(projects, eq(projects.id, alertRules.projectId))
          .where(
            and(
              eq(alertRules.id, ruleId.data),
              eq(projects.organizationId, context.organizationId),
            ),
          ),
      ),
    )
    .returning({ id: alertRules.id });
  if (deleted.length > 0) {
    const actor = await getCurrentUser();
    await recordAudit(getDb(), {
      organizationId: context.organizationId,
      actorId: actor.id,
      actorEmail: actor.email,
      action: 'alert_rule.deleted',
      target: ruleId.data,
      ip: await clientIp(),
    });
  }
  revalidatePath('/settings', 'layout');
  revalidatePath('/');
}
