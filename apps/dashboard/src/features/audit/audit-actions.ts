/**
 * The audit actions (spec 1.3) with their labels. The ids are stored in the
 * database, so renaming a label is safe; adding an action only extends the
 * filter dropdown. `group` drives the filter dropdown's sections.
 *
 * This file is importable from client components (no server-only code).
 */
export const AUDIT_ACTIONS = [
  { id: 'user.sign_in', label: 'Signed in', group: 'Account' },
  { id: 'user.sign_out', label: 'Signed out', group: 'Account' },
  { id: 'user.sign_in_failed', label: 'Failed sign-in', group: 'Account' },
  { id: 'user.password_changed', label: 'Password changed', group: 'Account' },
  { id: 'user.two_factor_enabled', label: 'Two-factor turned on', group: 'Account' },
  { id: 'user.two_factor_disabled', label: 'Two-factor turned off', group: 'Account' },
  { id: 'user.passkey_added', label: 'Passkey added', group: 'Account' },
  { id: 'user.passkey_removed', label: 'Passkey removed', group: 'Account' },
  { id: 'user.signin_method_connected', label: 'Sign-in method connected', group: 'Account' },
  { id: 'user.signin_method_removed', label: 'Sign-in method removed', group: 'Account' },
  { id: 'member.invited', label: 'Member invited', group: 'People' },
  { id: 'member.joined', label: 'Member joined', group: 'People' },
  { id: 'member.removed', label: 'Member removed', group: 'People' },
  { id: 'member.role_changed', label: 'Role changed', group: 'People' },
  { id: 'project.created', label: 'Project created', group: 'Projects' },
  { id: 'project.deleted', label: 'Project deleted', group: 'Projects' },
  { id: 'project.key_rotated', label: 'SDK key rotated', group: 'Projects' },
  { id: 'alert_rule.created', label: 'Alert rule created', group: 'Alerts' },
  { id: 'alert_rule.deleted', label: 'Alert rule deleted', group: 'Alerts' },
  { id: 'channel.created', label: 'Channel created', group: 'Alerts' },
  { id: 'channel.tested', label: 'Channel tested', group: 'Alerts' },
  { id: 'channel.deleted', label: 'Channel deleted', group: 'Alerts' },
  { id: 'journey.created', label: 'Journey created', group: 'Projects' },
  { id: 'journey.deleted', label: 'Journey deleted', group: 'Projects' },
  { id: 'billing.plan_changed', label: 'Plan changed', group: 'Billing' },
] as const;

export type AuditActionId = (typeof AUDIT_ACTIONS)[number]['id'];

export function isAuditAction(value: string): value is AuditActionId {
  return AUDIT_ACTIONS.some((action) => action.id === value);
}

export function auditActionLabel(action: string): string {
  return AUDIT_ACTIONS.find((candidate) => candidate.id === action)?.label ?? action;
}
