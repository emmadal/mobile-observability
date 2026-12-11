import {
  ALERT_METRIC_LABELS,
  ALERT_WINDOW_LABELS,
  type AlertMetric,
  type AlertWindow,
} from '@/server/alerts/evaluate';

export type NotificationEvent = 'alert.fired' | 'alert.resolved' | 'test';

/** Everything a channel needs to describe one alert event. */
export interface AlertNotice {
  /** Unique per notice; webhook receivers can use it to drop duplicates. */
  id: string;
  event: NotificationEvent;
  at: Date;
  workspace: { id: string; name: string };
  project: { id: string; name: string } | null;
  rule: { id: string; metric: AlertMetric; window: AlertWindow; threshold: number } | null;
  /** The measured value; null when the window had no data. */
  value: number | null;
  /** Where the dashboard shows it. */
  url: string;
}

export function formatMetricValue(metric: AlertMetric, value: number): string {
  if (metric === 'startup_p75') {
    return value >= 1000 ? `${(value / 1000).toFixed(2)} s` : `${Math.round(value)} ms`;
  }
  return `${(value * 100).toFixed(2)}%`;
}

/** One line a person can read in a notification list. */
export function summarize(notice: AlertNotice): string {
  if (notice.event === 'test' || !notice.rule || !notice.project) {
    return `Test notification for the ${notice.workspace.name} workspace. This channel is set up correctly.`;
  }
  const { metric, window, threshold } = notice.rule;
  const label = ALERT_METRIC_LABELS[metric];
  const limit = formatMetricValue(metric, threshold);
  const span = ALERT_WINDOW_LABELS[window];
  if (notice.event === 'alert.fired') {
    const value = notice.value === null ? 'unknown' : formatMetricValue(metric, notice.value);
    const side = metric === 'crash_free_rate' ? 'below' : 'above';
    return `${notice.project.name}: ${label} is ${value} over the ${span}, ${side} the ${limit} threshold.`;
  }
  return notice.value === null
    ? `${notice.project.name}: ${label} alert resolved, no data over the ${span}.`
    : `${notice.project.name}: ${label} is back to ${formatMetricValue(metric, notice.value)} (threshold ${limit}).`;
}

export function subject(notice: AlertNotice): string {
  if (notice.event === 'test' || !notice.rule || !notice.project) {
    return 'Test notification from Mobile Observability';
  }
  const state = notice.event === 'alert.fired' ? 'Firing' : 'Resolved';
  return `[${state}] ${notice.project.name}: ${ALERT_METRIC_LABELS[notice.rule.metric]}`;
}

/** Slack mrkdwn treats &, < and > as markup (links, mentions); names are user input. */
export function escapeSlack(text: string): string {
  return text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

export function slackBody(notice: AlertNotice): string {
  const state =
    notice.event === 'alert.fired'
      ? 'Firing'
      : notice.event === 'alert.resolved'
        ? 'Resolved'
        : 'Test';
  const text = `${state}: ${summarize(notice)}`;
  return JSON.stringify({
    text: escapeSlack(text),
    blocks: [
      {
        type: 'section',
        text: { type: 'mrkdwn', text: `*${state}*\n${escapeSlack(summarize(notice))}` },
      },
      {
        type: 'context',
        elements: [
          {
            type: 'mrkdwn',
            text: `<${notice.url}|Open in Mobile Observability> | ${escapeSlack(notice.workspace.name)}`,
          },
        ],
      },
    ],
  });
}

/** The documented webhook payload (see the Settings help text). */
export function webhookBody(notice: AlertNotice): string {
  return JSON.stringify({
    id: notice.id,
    type: notice.event,
    createdAt: notice.at.toISOString(),
    workspace: notice.workspace,
    project: notice.project,
    rule: notice.rule,
    value: notice.value,
    summary: summarize(notice),
    url: notice.url,
  });
}

export const PAGERDUTY_EVENTS_URL = 'https://events.pagerduty.com/v2/enqueue';

/** PagerDuty Events API v2: one incident per rule (dedup_key), resolved on recovery. */
export function pagerDutyBody(
  notice: AlertNotice,
  routingKey: string,
  action: 'trigger' | 'resolve',
): string {
  const dedupKey = notice.rule ? `mobs-rule-${notice.rule.id}` : `mobs-test-${notice.id}`;
  if (action === 'resolve') {
    return JSON.stringify({
      routing_key: routingKey,
      event_action: 'resolve',
      dedup_key: dedupKey,
    });
  }
  return JSON.stringify({
    routing_key: routingKey,
    event_action: 'trigger',
    dedup_key: dedupKey,
    payload: {
      summary: summarize(notice).slice(0, 1024),
      source: notice.project?.name ?? notice.workspace.name,
      severity: notice.rule?.metric === 'crash_free_rate' ? 'critical' : 'error',
      timestamp: notice.at.toISOString(),
      component: notice.rule?.metric ?? 'test',
      group: notice.workspace.name,
      custom_details: {
        workspace: notice.workspace.name,
        project: notice.project?.name ?? null,
        metric: notice.rule ? ALERT_METRIC_LABELS[notice.rule.metric] : null,
        window: notice.rule ? ALERT_WINDOW_LABELS[notice.rule.window] : null,
        threshold: notice.rule
          ? formatMetricValue(notice.rule.metric, notice.rule.threshold)
          : null,
        value:
          notice.rule && notice.value !== null
            ? formatMetricValue(notice.rule.metric, notice.value)
            : null,
      },
    },
    links: [{ href: notice.url, text: 'Open in Mobile Observability' }],
  });
}
