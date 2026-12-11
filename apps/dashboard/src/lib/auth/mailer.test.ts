import { afterEach, describe, expect, it, vi } from 'vitest';
import { isMailConfigured, sendEmail } from './mailer';

const message = {
  to: 'ada@example.com',
  subject: 'Verify your email',
  text: 'Verify: https://example.com/verify?token=secret',
  html: '<p>Verify</p>',
};

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('mailer (T4)', () => {
  it('is configured only with both a Resend API key and a sender', () => {
    expect(isMailConfigured()).toBe(false);
    vi.stubEnv('RESEND_API_KEY', 're_test');
    expect(isMailConfigured()).toBe(false);
    vi.stubEnv('MAIL_FROM', 'Mobile Observability <noreply@example.com>');
    expect(isMailConfigured()).toBe(true);
  });

  it('sends through the Resend API when configured', async () => {
    vi.stubEnv('RESEND_API_KEY', 're_test');
    vi.stubEnv('MAIL_FROM', 'Mobile Observability <noreply@example.com>');
    const fetchMock = vi.fn(async () => Response.json({ id: 'email_1' }));
    vi.stubGlobal('fetch', fetchMock);

    await sendEmail(message);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.resend.com/emails');
    expect(new Headers(init.headers).get('authorization')).toBe('Bearer re_test');
    expect(JSON.parse(String(init.body))).toEqual({
      from: 'Mobile Observability <noreply@example.com>',
      to: ['ada@example.com'],
      subject: 'Verify your email',
      text: message.text,
      html: message.html,
    });
  });

  it('throws on a Resend error without leaking the message body', async () => {
    vi.stubEnv('RESEND_API_KEY', 're_test');
    vi.stubEnv('MAIL_FROM', 'noreply@example.com');
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Response.json({ message: 'domain not verified' }, { status: 403 })),
    );
    const error = await sendEmail(message).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(Error);
    expect(String(error)).toContain('403');
    expect(String(error)).not.toContain('token=secret');
  });

  it('logs only the redacted recipient in production without a provider', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const info = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    await sendEmail(message);
    const logged = info.mock.calls.flat().join(' ');
    expect(logged).toContain('a***@example.com');
    expect(logged).not.toContain('token=secret');
  });
});
