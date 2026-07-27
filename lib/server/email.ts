import { createLogger } from '@/lib/logger';

const log = createLogger('Email');

const TWILIO_EMAIL_URL = 'https://comms.twilio.com/v1/Emails';

export type EmailAddress = {
  address: string;
  name?: string;
};

export type SendEmailInput = {
  to: EmailAddress | EmailAddress[];
  subject: string;
  html: string;
  text?: string;
  from?: EmailAddress;
  replyTo?: EmailAddress[];
};

export type SendEmailResult = {
  operationId: string;
  operationLocation?: string;
};

function requireTwilioAuth(): { user: string; pass: string } {
  // Prefer API Key SID (SK…) + Secret when present; fall back to Account SID + Auth Token.
  const apiKeySid = process.env.TWILIO_API_KEY_SID?.trim();
  const apiKeySecret = process.env.TWILIO_API_KEY_SECRET?.trim();
  if (apiKeySid && apiKeySecret) {
    return { user: apiKeySid, pass: apiKeySecret };
  }

  const accountSid = process.env.TWILIO_ACCOUNT_SID?.trim();
  const authToken = process.env.TWILIO_AUTH_TOKEN?.trim();
  if (accountSid && authToken) {
    return { user: accountSid, pass: authToken };
  }

  throw Object.assign(new Error('Twilio email is not configured'), {
    name: 'EmailNotConfiguredError',
  });
}

function defaultFromAddress(): EmailAddress {
  const address =
    process.env.EMAIL_FROM_ADDRESS?.trim() ||
    process.env.TWILIO_EMAIL_FROM?.trim() ||
    'noreply@augexp.com';
  const name = process.env.EMAIL_FROM_NAME?.trim() || 'Ariadna';
  return { address, name };
}

export function isEmailConfigured(): boolean {
  const hasApiKey =
    Boolean(process.env.TWILIO_API_KEY_SID?.trim()) &&
    Boolean(process.env.TWILIO_API_KEY_SECRET?.trim());
  const hasAccount =
    Boolean(process.env.TWILIO_ACCOUNT_SID?.trim()) &&
    Boolean(process.env.TWILIO_AUTH_TOKEN?.trim());
  return hasApiKey || hasAccount;
}

/**
 * Send transactional email via the Twilio Email API
 * (POST https://comms.twilio.com/v1/Emails).
 *
 * The `from` domain must be authenticated in Twilio Console. Default sender
 * uses `@augexp.com`.
 */
export async function sendEmail(input: SendEmailInput): Promise<SendEmailResult> {
  const { user, pass } = requireTwilioAuth();
  const from = input.from ?? defaultFromAddress();
  const to = Array.isArray(input.to) ? input.to : [input.to];

  const body = {
    from,
    to,
    ...(input.replyTo?.length ? { replyTo: input.replyTo } : {}),
    content: {
      subject: input.subject,
      html: input.html,
      ...(input.text ? { text: input.text } : {}),
    },
  };

  const auth = Buffer.from(`${user}:${pass}`).toString('base64');
  const res = await fetch(TWILIO_EMAIL_URL, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  const raw = await res.text();
  let parsed: { operationId?: string; operationLocation?: string; message?: string } = {};
  try {
    parsed = raw ? (JSON.parse(raw) as typeof parsed) : {};
  } catch {
    /* non-JSON error body */
  }

  if (!res.ok) {
    log.error('Twilio email send failed', { status: res.status, body: raw.slice(0, 500) });
    throw Object.assign(
      new Error(parsed.message || `Twilio email failed (${res.status})`),
      { name: 'EmailSendError', status: res.status },
    );
  }

  if (!parsed.operationId) {
    throw Object.assign(new Error('Twilio email response missing operationId'), {
      name: 'EmailSendError',
    });
  }

  log.info('Email accepted', { operationId: parsed.operationId, to: to.map((t) => t.address) });
  return {
    operationId: parsed.operationId,
    operationLocation: parsed.operationLocation,
  };
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Canonical public site URL for links in transactional email. */
export function resolveAppUrl(explicit?: string | null): string {
  const candidates = [
    explicit,
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.APP_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : null,
  ];
  for (const raw of candidates) {
    const value = raw?.trim().replace(/\/$/, '');
    if (!value) continue;
    if (value.startsWith('http://') || value.startsWith('https://')) return value;
    return `https://${value}`;
  }
  return 'https://ariadna-lake.vercel.app';
}

/** Welcome / credentials email when an admin creates a user. Best-effort. */
export async function sendUserWelcomeEmail(input: {
  email: string;
  displayName?: string | null;
  password: string;
  role: string;
  appUrl?: string;
}): Promise<SendEmailResult | null> {
  if (!isEmailConfigured()) {
    log.warn('Skipping welcome email — Twilio credentials not configured');
    return null;
  }

  const appUrl = resolveAppUrl(input.appUrl);
  const loginUrl = `${appUrl}/login`;
  const name = input.displayName?.trim() || input.email.split('@')[0];

  const text = [
    `Hola ${name},`,
    '',
    'Se creó tu cuenta en Ariadna.',
    `Rol: ${input.role}`,
    `Correo: ${input.email}`,
    `Contraseña temporal: ${input.password}`,
    '',
    `Inicia sesión en: ${loginUrl}`,
    '',
    'Te recomendamos cambiar la contraseña después del primer acceso.',
  ].join('\n');

  const html = `
    <p>Hola <strong>${escapeHtml(name)}</strong>,</p>
    <p>Se creó tu cuenta en <strong>Ariadna</strong>.</p>
    <ul>
      <li>Rol: ${escapeHtml(input.role)}</li>
      <li>Correo: ${escapeHtml(input.email)}</li>
      <li>Contraseña temporal: <code>${escapeHtml(input.password)}</code></li>
    </ul>
    <p><a href="${escapeHtml(loginUrl)}">Iniciar sesión</a></p>
    <p style="color:#666;font-size:13px">Te recomendamos cambiar la contraseña después del primer acceso.</p>
  `;

  return sendEmail({
    to: { address: input.email, name },
    subject: 'Tu acceso a Ariadna',
    html,
    text,
  });
}

