import 'server-only';

import { lookup as dnsLookup, type LookupAddress } from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import { BlockList, isIP, type LookupFunction } from 'node:net';

/**
 * Outgoing POSTs to customer-provided URLs (alert webhooks, Slack, PagerDuty)
 * without turning the server into an SSRF proxy:
 *
 * - https only, no credentials in the URL, no redirects followed;
 * - every address the host resolves to is checked when the socket connects
 *   (a custom `lookup`), so a DNS answer that changes between validation and
 *   delivery (rebinding) still cannot reach a private network;
 * - private, loopback, link-local, carrier-grade NAT, documentation,
 *   multicast and IPv4-mapped ranges are refused;
 * - a hard 5 s deadline, and only the status code is read back.
 *
 * Self-hosted installs that post to internal services set
 * ALERT_WEBHOOK_ALLOW_PRIVATE=true, which lifts the address checks and also
 * allows plain http:// URLs. Error messages never include the URL: it can be
 * a secret (Slack and webhook URLs carry tokens).
 */

const blocked = new BlockList();
for (const [network, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
] as const) {
  blocked.addSubnet(network, prefix, 'ipv4');
}
for (const [network, prefix] of [
  ['::', 128],
  ['::1', 128],
  // IPv4-mapped addresses (::ffff:a.b.c.d) are checked against the IPv4 rules by BlockList.
  ['64:ff9b::', 96],
  ['100::', 64],
  ['2001::', 32],
  ['2001:db8::', 32],
  ['2002::', 16],
  ['fc00::', 7],
  ['fe80::', 10],
  ['ff00::', 8],
] as const) {
  blocked.addSubnet(network, prefix, 'ipv6');
}

const BLOCKED_HOST_SUFFIXES = ['localhost', '.localhost', '.local', '.internal', '.home.arpa'];

export const DELIVERY_TIMEOUT_MS = 5_000;

/** A delivery failure whose message is safe to store and show (no URL, no secret). */
export class DeliveryError extends Error {
  constructor(
    message: string,
    readonly statusCode?: number,
  ) {
    super(message);
    this.name = 'DeliveryError';
  }
}

export function privateTargetsAllowed(): boolean {
  return process.env.ALERT_WEBHOOK_ALLOW_PRIVATE === 'true';
}

export function isBlockedAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 0) return true;
  return blocked.check(address, family === 4 ? 'ipv4' : 'ipv6');
}

/** Parses and checks a delivery URL; throws DeliveryError with a user-facing reason. */
export function assertDeliverableUrl(raw: string, allowPrivate = privateTargetsAllowed()): URL {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new DeliveryError('Enter a full URL, starting with https://');
  }
  if (url.protocol !== 'https:' && !(allowPrivate && url.protocol === 'http:')) {
    throw new DeliveryError('Only https:// URLs are allowed');
  }
  if (url.username || url.password) throw new DeliveryError('Remove the credentials from the URL');
  if (!allowPrivate) {
    const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (BLOCKED_HOST_SUFFIXES.some((suffix) => host === suffix || host.endsWith(suffix))) {
      throw new DeliveryError('The URL points to a private network');
    }
    if (isIP(host) && isBlockedAddress(host)) {
      throw new DeliveryError('The URL points to a private network');
    }
  }
  return url;
}

/** dns.lookup that refuses private answers; used by the socket, so it covers rebinding. */
const guardedLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) {
      callback(error, []);
      return;
    }
    const list = addresses as LookupAddress[];
    if (list.length === 0 || list.some((entry) => isBlockedAddress(entry.address))) {
      callback(
        Object.assign(new DeliveryError('The URL resolves to a private network'), {
          code: 'EPRIVATE',
        }),
        [],
      );
      return;
    }
    const first = list[0] as LookupAddress;
    if (options.all) callback(null, list);
    else callback(null, first.address, first.family);
  });
};

function reasonFor(error: unknown): string {
  if (error instanceof DeliveryError) return error.message;
  const code = (error as NodeJS.ErrnoException | undefined)?.code;
  switch (code) {
    case 'ENOTFOUND':
    case 'EAI_AGAIN':
      return 'The host name could not be resolved';
    case 'ECONNREFUSED':
      return 'The server refused the connection';
    case 'ECONNRESET':
      return 'The connection was reset';
    case 'CERT_HAS_EXPIRED':
    case 'DEPTH_ZERO_SELF_SIGNED_CERT':
    case 'UNABLE_TO_VERIFY_LEAF_SIGNATURE':
    case 'ERR_TLS_CERT_ALTNAME_INVALID':
      return 'The server certificate is not valid';
    default:
      return code ? `Could not deliver (${code})` : 'Could not deliver';
  }
}

export interface PostResult {
  statusCode: number;
}

/** What delivery code calls to send; tests substitute a recorder. */
export type Transport = (
  url: string,
  body: string,
  headers: Record<string, string>,
) => Promise<PostResult>;

/** POSTs a JSON body and resolves with the status code; rejects with a DeliveryError. */
export const postJson: Transport = (raw, body, headers) => {
  const allowPrivate = privateTargetsAllowed();
  let url: URL;
  try {
    url = assertDeliverableUrl(raw, allowPrivate);
  } catch (error) {
    return Promise.reject(error);
  }
  const client = url.protocol === 'http:' ? http : https;
  return new Promise<PostResult>((resolve, reject) => {
    let settled = false;
    let deadline: NodeJS.Timeout | undefined;
    const finish = (error: unknown, result?: PostResult) => {
      if (settled) return;
      settled = true;
      if (deadline) clearTimeout(deadline);
      if (result) resolve(result);
      else reject(new DeliveryError(reasonFor(error)));
    };
    const request = client.request(
      url,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'content-length': String(Buffer.byteLength(body)),
          'user-agent': 'MobileObservability-Alerts/1.0',
          ...headers,
        },
        ...(allowPrivate ? {} : { lookup: guardedLookup }),
      },
      (response) => {
        // Only the status matters; never read (or store) what the target sends back.
        finish(null, { statusCode: response.statusCode ?? 0 });
        response.destroy();
      },
    );
    deadline = setTimeout(() => {
      request.destroy(new DeliveryError('No answer within 5 seconds'));
    }, DELIVERY_TIMEOUT_MS);
    request.on('error', (error) => finish(error));
    request.end(body);
  });
};
