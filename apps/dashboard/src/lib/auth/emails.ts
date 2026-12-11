/** Transactional email bodies (plain text plus a minimal, inline-styled HTML). */

const PRODUCT = 'Mobile Observability';

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function layout(
  title: string,
  body: string,
  action: { label: string; url: string },
  footer = 'If you did not ask for this email, you can ignore it.',
): string {
  const url = escapeHtml(action.url);
  return `<!doctype html><html><body style="margin:0;background:#0b0d10;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#e8eaed">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:40px 16px">
<table role="presentation" width="100%" style="max-width:480px;background:#14171c;border:1px solid #262a31;border-radius:12px"><tr><td style="padding:32px">
<p style="margin:0 0 24px;font-size:13px;color:#9aa0a6">${PRODUCT}</p>
<h1 style="margin:0 0 12px;font-size:20px;color:#ffffff">${escapeHtml(title)}</h1>
<p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#c4c7cc">${escapeHtml(body)}</p>
<a href="${url}" style="display:inline-block;background:#ffffff;color:#0b0d10;text-decoration:none;font-weight:600;font-size:14px;padding:10px 18px;border-radius:8px">${escapeHtml(action.label)}</a>
<p style="margin:24px 0 0;font-size:12px;line-height:1.6;color:#80868b">Or paste this link into your browser:<br><span style="word-break:break-all">${url}</span></p>
</td></tr></table>
<p style="margin:16px 0 0;font-size:12px;color:#80868b">${escapeHtml(footer)}</p>
</td></tr></table></body></html>`;
}

export interface EmailContent {
  subject: string;
  text: string;
  html: string;
}

export function verificationEmail(url: string): EmailContent {
  const body =
    'Confirm your email address to finish creating your account. The link is valid for 24 hours.';
  return {
    subject: `Verify your email for ${PRODUCT}`,
    text: `${body}\n\n${url}\n\nIf you did not create an account, ignore this email.`,
    html: layout('Verify your email', body, { label: 'Verify email', url }),
  };
}

/** Sign-up: the inbox owner chooses the password, which verifies the address. */
export function setPasswordEmail(url: string): EmailContent {
  const body =
    'Choose your password to finish creating your account. The link is valid for 24 hours.';
  return {
    subject: `Finish creating your ${PRODUCT} account`,
    text: `${body}\n\n${url}\n\nIf you did not create an account, ignore this email.`,
    html: layout('Choose your password', body, { label: 'Choose a password', url }),
  };
}

export function resetPasswordEmail(url: string): EmailContent {
  const body =
    'Someone asked to reset the password of your account, or to create an account with this address. The link is valid for 24 hours.';
  return {
    subject: `Reset your ${PRODUCT} password`,
    text: `${body}\n\n${url}\n\nIf it was not you, ignore this email: your password stays the same.`,
    html: layout('Reset your password', body, { label: 'Choose a new password', url }),
  };
}

/** An alert notification (fired, resolved or test) for an email channel. */
export function alertEmail(subject: string, summary: string, url: string): EmailContent {
  const footer =
    'You receive this because a workspace owner added you to an alert notification channel.';
  return {
    subject,
    text: `${summary}\n\nOpen the dashboard: ${url}\n\n${footer}`,
    html: layout(subject, summary, { label: 'Open the dashboard', url }, footer),
  };
}
