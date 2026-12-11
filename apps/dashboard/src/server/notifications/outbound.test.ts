import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { open, seal } from '../crypto/secret-box';
import { assertDeliverableUrl, DeliveryError, isBlockedAddress, postJson } from './outbound';

describe('isBlockedAddress', () => {
  it.each([
    '127.0.0.1',
    '10.1.2.3',
    '172.16.0.9',
    '192.168.1.1',
    '169.254.169.254',
    '100.64.0.1',
    '0.0.0.0',
    '::1',
    'fe80::1',
    'fd00::1',
    '::ffff:127.0.0.1',
    'not-an-ip',
  ])('blocks %s', (address) => {
    expect(isBlockedAddress(address)).toBe(true);
  });

  it.each(['93.184.216.34', '8.8.8.8', '2606:4700:4700::1111'])('allows %s', (address) => {
    expect(isBlockedAddress(address)).toBe(false);
  });
});

describe('assertDeliverableUrl', () => {
  it('accepts a public https URL', () => {
    expect(assertDeliverableUrl('https://hooks.example.com/alerts', false).hostname).toBe(
      'hooks.example.com',
    );
  });

  it.each([
    ['http://hooks.example.com/x', 'Only https:// URLs are allowed'],
    ['https://user:pass@hooks.example.com/x', 'Remove the credentials from the URL'],
    ['https://localhost/x', 'The URL points to a private network'],
    ['https://metadata.internal/x', 'The URL points to a private network'],
    ['https://127.0.0.1/x', 'The URL points to a private network'],
    ['https://169.254.169.254/latest/meta-data', 'The URL points to a private network'],
    ['https://[::1]/x', 'The URL points to a private network'],
    ['ftp://example.com', 'Only https:// URLs are allowed'],
    ['not a url', 'Enter a full URL, starting with https://'],
  ])('refuses %s', (url, reason) => {
    expect(() => assertDeliverableUrl(url, false)).toThrow(reason);
  });

  it('lets self-hosted installs reach private http targets when allowed', () => {
    expect(assertDeliverableUrl('http://10.0.0.5:8080/hook', true).port).toBe('8080');
  });
});

describe('postJson', () => {
  const previous = process.env.ALERT_WEBHOOK_ALLOW_PRIVATE;
  afterEach(() => {
    process.env.ALERT_WEBHOOK_ALLOW_PRIVATE = previous;
  });

  it('refuses a private target before connecting', async () => {
    process.env.ALERT_WEBHOOK_ALLOW_PRIVATE = 'false';
    await expect(postJson('https://127.0.0.1:9/x', '{}', {})).rejects.toBeInstanceOf(DeliveryError);
  });

  it('posts the body and headers and reports the status (private allowed)', async () => {
    process.env.ALERT_WEBHOOK_ALLOW_PRIVATE = 'true';
    let seen: { body: string; headers: IncomingMessage['headers'] } | null = null;
    const server = createServer((request, response) => {
      let body = '';
      request.on('data', (chunk) => {
        body += chunk;
      });
      request.on('end', () => {
        seen = { body, headers: request.headers };
        response.writeHead(202).end('ignored');
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as AddressInfo;
    try {
      const result = await postJson(`http://127.0.0.1:${port}/hook`, '{"a":1}', {
        'x-mobs-event': 'test',
      });
      expect(result.statusCode).toBe(202);
      expect(seen).toMatchObject({
        body: '{"a":1}',
        headers: { 'x-mobs-event': 'test', 'content-type': 'application/json' },
      });
    } finally {
      server.close();
    }
  });

  it('never puts the URL (it can carry a token) in the error', async () => {
    process.env.ALERT_WEBHOOK_ALLOW_PRIVATE = 'true';
    const error = await postJson('http://127.0.0.1:1/secret-token-abc', '{}', {}).catch(
      (failure: Error) => failure,
    );
    expect(error).toBeInstanceOf(DeliveryError);
    expect((error as Error).message).not.toContain('secret-token-abc');
  });
});

describe('secret box', () => {
  it('round-trips and uses a fresh IV each time', () => {
    const a = seal('https://hooks.slack.com/services/T/B/x');
    const b = seal('https://hooks.slack.com/services/T/B/x');
    expect(a).not.toBe(b);
    expect(a).not.toContain('hooks.slack.com');
    expect(open(a)).toBe('https://hooks.slack.com/services/T/B/x');
  });

  it('rejects a tampered value', () => {
    const sealed = seal('routing-key');
    const parts = sealed.split('.');
    const body = Buffer.from(parts[2] ?? '', 'base64url');
    body[0] = (body[0] ?? 0) ^ 1;
    parts[2] = body.toString('base64url');
    expect(() => open(parts.join('.'))).toThrow();
  });
});
