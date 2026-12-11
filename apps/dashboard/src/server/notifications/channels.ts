import 'server-only';

import { randomBytes } from 'node:crypto';
import { seal } from '@/server/crypto/secret-box';
import { assertDeliverableUrl, DeliveryError } from './outbound';

export type ChannelKind = 'email' | 'slack' | 'webhook' | 'pagerduty';

export const CHANNEL_KINDS: ChannelKind[] = ['email', 'slack', 'webhook', 'pagerduty'];

export const CHANNEL_LABELS: Record<ChannelKind, string> = {
  email: 'Email',
  slack: 'Slack',
  webhook: 'Webhook',
  pagerduty: 'PagerDuty',
};

/** Validation failure with a message for the form. */
export class ChannelInputError extends Error {}

/** What is stored for a new channel, secrets already sealed. */
export interface PreparedChannel {
  kind: ChannelKind;
  name: string;
  recipientUserIds: string[];
  sealedTarget: string | null;
  sealedSigningSecret: string | null;
  targetHint: string | null;
  /** Webhook signing secret in clear, shown to the owner exactly once. */
  revealOnce: string | null;
}

const SLACK_HOST = 'hooks.slack.com';
const SLACK_PATHS = ['/services/', '/workflows/', '/triggers/'];
/** PagerDuty Events API v2 integration ("routing") keys are 32 characters. */
const PAGERDUTY_KEY = /^[A-Za-z0-9]{32}$/;

function cleanName(raw: string): string {
  const name = raw.trim().replace(/\s+/g, ' ');
  if (name.length < 1 || name.length > 60) {
    throw new ChannelInputError('Give the channel a name of 1 to 60 characters.');
  }
  return name;
}

function lastFour(value: string): string {
  return value.slice(-4);
}

export function newSigningSecret(): string {
  return `whsec_${randomBytes(24).toString('base64url')}`;
}

/**
 * Checks and seals a channel's settings. `memberIds` are the user ids of the
 * workspace: email recipients must be among them, so the service can never
 * be pointed at arbitrary addresses.
 */
export function prepareChannel(
  input: { kind: ChannelKind; name: string; target?: string; recipientUserIds?: string[] },
  memberIds: ReadonlySet<string>,
): PreparedChannel {
  const name = cleanName(input.name);
  const target = (input.target ?? '').trim();
  const base = {
    kind: input.kind,
    name,
    recipientUserIds: [] as string[],
    sealedSigningSecret: null as string | null,
    revealOnce: null as string | null,
  };

  switch (input.kind) {
    case 'email': {
      const recipients = [...new Set(input.recipientUserIds ?? [])].filter((id) =>
        memberIds.has(id),
      );
      if (recipients.length === 0) {
        throw new ChannelInputError('Choose at least one member of this workspace.');
      }
      return { ...base, recipientUserIds: recipients, sealedTarget: null, targetHint: null };
    }
    case 'slack': {
      let url: URL;
      try {
        url = assertDeliverableUrl(target, false);
      } catch (error) {
        throw new ChannelInputError(
          error instanceof DeliveryError ? error.message : 'Enter a Slack webhook URL.',
        );
      }
      if (
        url.hostname !== SLACK_HOST ||
        !SLACK_PATHS.some((path) => url.pathname.startsWith(path))
      ) {
        throw new ChannelInputError(
          'Paste a Slack incoming webhook URL (https://hooks.slack.com/...).',
        );
      }
      return {
        ...base,
        sealedTarget: seal(url.toString()),
        targetHint: `hooks.slack.com/...${lastFour(url.pathname)}`,
      };
    }
    case 'webhook': {
      let url: URL;
      try {
        url = assertDeliverableUrl(target);
      } catch (error) {
        throw new ChannelInputError(
          error instanceof DeliveryError ? error.message : 'Enter a webhook URL.',
        );
      }
      const secret = newSigningSecret();
      return {
        ...base,
        sealedTarget: seal(url.toString()),
        sealedSigningSecret: seal(secret),
        targetHint: `${url.protocol}//${url.host}/...`,
        revealOnce: secret,
      };
    }
    case 'pagerduty': {
      if (!PAGERDUTY_KEY.test(target)) {
        throw new ChannelInputError(
          'Paste the 32-character integration key of a PagerDuty Events API v2 integration.',
        );
      }
      return { ...base, sealedTarget: seal(target), targetHint: `key ending ${lastFour(target)}` };
    }
  }
}
