import 'server-only';

import { and, asc, eq } from 'drizzle-orm';
import { getDb } from '@/db/client';
import { alertRules, projects } from '@/db/schema';
import { assertCanAdd } from '@/lib/billing/limits';
import type { AlertMetric, AlertWindow } from '@/server/alerts/evaluate';

export interface AlertRuleRow {
  id: string;
  projectId: string;
  projectName: string;
  metric: AlertMetric;
  window: AlertWindow;
  threshold: number;
  lastStatus: 'firing' | 'ok' | null;
  lastFiredAt: Date | null;
}

/** Every rule of the workspace, for the Settings management panel. */
export async function listAlertRules(organizationId: string): Promise<AlertRuleRow[]> {
  const rows = await getDb()
    .select({
      id: alertRules.id,
      projectId: alertRules.projectId,
      projectName: projects.name,
      metric: alertRules.metric,
      window: alertRules.window,
      threshold: alertRules.threshold,
      lastStatus: alertRules.lastStatus,
      lastFiredAt: alertRules.lastFiredAt,
    })
    .from(alertRules)
    .innerJoin(projects, eq(projects.id, alertRules.projectId))
    .where(eq(projects.organizationId, organizationId))
    .orderBy(asc(projects.name), asc(alertRules.createdAt));
  return rows.map((row) => ({
    ...row,
    metric: row.metric as AlertMetric,
    window: row.window as AlertWindow,
    lastStatus: (row.lastStatus as 'firing' | 'ok' | null) ?? null,
    lastFiredAt: row.lastFiredAt ? new Date(row.lastFiredAt) : null,
  }));
}

export interface NewAlertRule {
  organizationId: string;
  projectId: string;
  metric: AlertMetric;
  window: AlertWindow;
  threshold: number;
}

/**
 * Adds a rule to a project of the organization, within the plan's alert-rule
 * limit (PlanLimitError otherwise). Returns false when the project is not the
 * organization's.
 */
export async function createAlertRule(rule: NewAlertRule): Promise<boolean> {
  return getDb().transaction(async (tx) => {
    const [project] = await tx
      .select({ id: projects.id })
      .from(projects)
      .where(and(eq(projects.id, rule.projectId), eq(projects.organizationId, rule.organizationId)))
      .limit(1);
    if (!project) return false;
    await assertCanAdd(tx, rule.organizationId, 'alertRules', { lock: true });
    await tx.insert(alertRules).values({
      projectId: rule.projectId,
      metric: rule.metric,
      window: rule.window,
      threshold: rule.threshold,
    });
    return true;
  });
}
