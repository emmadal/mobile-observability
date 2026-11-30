export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

function redact(email: string): string {
  const [local = '', domain = ''] = email.split('@');
  return `${local.slice(0, 1)}***@${domain}`;
}

/**
 * Email is sent through Resend (provisioned from the Vercel Marketplace) when
 * both RESEND_API_KEY and MAIL_FROM (a sender on a verified domain) are set.
 */
export function isMailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.MAIL_FROM);
}

async function sendWithResend(message: EmailMessage): Promise<void> {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      from: process.env.MAIL_FROM,
      to: [message.to],
      subject: message.subject,
      text: message.text,
      ...(message.html ? { html: message.html } : {}),
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    // The body can carry sign-in tokens: never include it in the error.
    throw new Error(`Resend rejected the email to ${redact(message.to)} (HTTP ${response.status})`);
  }
}

/**
 * Outgoing mail. Without a provider (self-hosted default), message bodies can
 * contain sign-in tokens, so they are only printed in development (or with
 * MAIL_LOG_LINKS=true for a deliberate manual relay).
 */
export async function sendEmail(message: EmailMessage): Promise<void> {
  if (isMailConfigured()) {
    await sendWithResend(message);
    return;
  }
  const logBody = process.env.NODE_ENV !== 'production' || process.env.MAIL_LOG_LINKS === 'true';
  console.info(
    `[mail] to=${redact(message.to)} subject="${message.subject}"${logBody ? `\n${message.text}` : ''}`,
  );
}
