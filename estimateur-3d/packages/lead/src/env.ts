/**
 * Environment of the Pages Function and its validated form.
 * Recipients and allowed origins come from here, never from the request.
 */
import type { CfSendEmailBinding } from './adapters/cf-email';

export type LeadChannel = 'brevo' | 'resend' | 'cf-email';

/** `ASSETS` binding of Pages Functions: the static files of the same deployment. */
export interface AssetsBinding {
  fetch(input: string): Promise<Response>;
}

/**
 * Variables and secrets of the Pages project (`wrangler pages secret put <NAME>`).
 * Everything is a string at runtime; `resolveConfig` validates the values.
 */
export interface Env {
  /** Secret. Turnstile secret key of the widget. */
  TURNSTILE_SECRET_KEY: string;
  /** Primary email channel. */
  LEAD_CHANNEL: LeadChannel;
  /** Secret. Required when `LEAD_CHANNEL` is `brevo`. */
  BREVO_API_KEY?: string;
  /** Secret. Required when `LEAD_CHANNEL` is `resend`. */
  RESEND_API_KEY?: string;
  /** `send_email` binding. Required when `LEAD_CHANNEL` is `cf-email`. */
  SEND_EMAIL?: CfSendEmailBinding;
  /** Addresses of the business that receive the leads, comma-separated. */
  LEAD_RECIPIENTS: string;
  /** Sender validated in the channel: `adresse@domaine` or `Nom <adresse@domaine>`. */
  LEAD_FROM: string;
  /** Trade name shown in emails. */
  COMPANY_NAME: string;
  /** Phone of the business, shown in the confirmation sent to the prospect. */
  COMPANY_PHONE?: string;
  /** Exact origins allowed to post, comma-separated (`https://estimation.client.fr`). */
  ALLOWED_ORIGINS: string;
  /** Secret. Salt of the visitor IP hash kept as consent evidence. */
  IP_SALT: string;
  /** Optional signed webhook (Zapier, Make, n8n, CRM). */
  WEBHOOK_URL?: string;
  /** Secret. HMAC SHA-256 key of the webhook signature. Required with `WEBHOOK_URL`. */
  WEBHOOK_SECRET?: string;
  /** Optional Apps Script web app URL (treat as a secret: whoever knows it can append rows). */
  SHEET_URL?: string;
  /** `true` to send a confirmation email to the prospect. */
  CONFIRMATION_TO_PROSPECT?: string;
  /** Provided by Pages: the Function reads the data the page was built with (`e3d-estimator.json`). */
  ASSETS?: AssetsBinding;
}

export interface MailAddress {
  email: string;
  name?: string;
}

export interface LeadConfig {
  turnstileSecret: string;
  /** One of the secret keys Cloudflare publishes for tests: siteverify then always reports `example.com`. */
  turnstileTestKey: boolean;
  channel: LeadChannel;
  /** API key of the channel; null for `cf-email`, which uses a binding. */
  channelKey: string | null;
  sendEmailBinding: CfSendEmailBinding | null;
  recipients: string[];
  from: MailAddress;
  companyName: string;
  companyPhone: string | null;
  allowedOrigins: string[];
  ipSalt: string | null;
  webhook: { url: string; secret: string } | null;
  sheetUrl: string | null;
  confirmationToProspect: boolean;
  /** Non-fatal configuration problems, reported in the email to the business (variable names only). */
  warnings: string[];
}

export type ConfigResult =
  | { ok: true; config: LeadConfig }
  /** `invalid` lists variable names only, never values. */
  | { ok: false; invalid: string[] };

const CHANNELS: readonly LeadChannel[] = ['brevo', 'resend', 'cf-email'];
const EMAIL = /^[^\s@<>()[\]\\,;:"]+@[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i;
const MAX_RECIPIENTS = 10;
/**
 * Secret keys Cloudflare publishes for tests (`1x…AA`, `2x…AA`, `3x…AA`): siteverify then answers
 * without checking anyone. Recognised by their shape, so that the keys themselves never sit in the
 * bundled Function (the delivery check refuses a deliverable that contains a test key).
 */
const TURNSTILE_TEST_SECRET = /^[123]x0{31}AA$/;

function read(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function splitList(value: string): string[] {
  return value
    .split(/[,;\s]+/)
    .map((item) => item.trim())
    .filter((item) => item !== '');
}

export function isEmailAddress(value: string): boolean {
  return value.length <= 254 && EMAIL.test(value);
}

/** `https://Estimation.Client.fr/` -> `https://estimation.client.fr`; null when it is not a bare http(s) origin. */
export function normalizeOrigin(value: string): string | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.pathname !== '/' || url.search !== '' || url.hash !== '' || url.username !== '') return null;
  return url.origin;
}

function parseFrom(value: string): MailAddress | null {
  const named = /^(.*)<([^<>]+)>$/.exec(value);
  if (named) {
    const email = (named[2] ?? '').trim();
    const name = (named[1] ?? '').trim().replace(/^"|"$/g, '').replace(/[<>"\r\n]/g, '').trim();
    if (!isEmailAddress(email)) return null;
    return name ? { email, name } : { email };
  }
  return isEmailAddress(value) ? { email: value } : null;
}

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === 'https:';
  } catch {
    return false;
  }
}

/** Validates the environment once per request. A fatal problem means no lead can be delivered. */
export function resolveConfig(env: Partial<Env>): ConfigResult {
  const invalid: string[] = [];
  const warnings: string[] = [];

  const turnstileSecret = read(env.TURNSTILE_SECRET_KEY);
  if (!turnstileSecret) invalid.push('TURNSTILE_SECRET_KEY');
  // A test key lets anyone through: leads still reach the business, but nothing is sent to a typed address.
  const turnstileTestKey = TURNSTILE_TEST_SECRET.test(turnstileSecret);
  if (turnstileTestKey) warnings.push('TURNSTILE_SECRET_KEY');

  const channelValue = read(env.LEAD_CHANNEL);
  const channel = CHANNELS.find((candidate) => candidate === channelValue);
  if (!channel) invalid.push('LEAD_CHANNEL');

  let channelKey: string | null = null;
  let sendEmailBinding: CfSendEmailBinding | null = null;
  if (channel === 'brevo') {
    channelKey = read(env.BREVO_API_KEY) || null;
    if (!channelKey) invalid.push('BREVO_API_KEY');
  } else if (channel === 'resend') {
    channelKey = read(env.RESEND_API_KEY) || null;
    if (!channelKey) invalid.push('RESEND_API_KEY');
  } else if (channel === 'cf-email') {
    const binding = env.SEND_EMAIL;
    if (binding && typeof binding.send === 'function') sendEmailBinding = binding;
    else invalid.push('SEND_EMAIL');
  }

  const recipients = splitList(read(env.LEAD_RECIPIENTS));
  if (recipients.length === 0 || recipients.length > MAX_RECIPIENTS || !recipients.every(isEmailAddress)) {
    invalid.push('LEAD_RECIPIENTS');
  }

  const from = parseFrom(read(env.LEAD_FROM));
  if (!from) invalid.push('LEAD_FROM');

  const companyName = read(env.COMPANY_NAME).replace(/[\r\n]+/g, ' ');
  if (!companyName) invalid.push('COMPANY_NAME');

  const origins = splitList(read(env.ALLOWED_ORIGINS)).map(normalizeOrigin);
  const allowedOrigins = origins.filter((origin): origin is string => origin !== null);
  if (allowedOrigins.length === 0 || allowedOrigins.length !== origins.length) invalid.push('ALLOWED_ORIGINS');

  const ipSalt = read(env.IP_SALT) || null;
  if (!ipSalt) warnings.push('IP_SALT');

  const webhookUrl = read(env.WEBHOOK_URL);
  const webhookSecret = read(env.WEBHOOK_SECRET);
  let webhook: LeadConfig['webhook'] = null;
  if (webhookUrl) {
    if (!isHttpsUrl(webhookUrl)) warnings.push('WEBHOOK_URL');
    else if (!webhookSecret) warnings.push('WEBHOOK_SECRET');
    else webhook = { url: webhookUrl, secret: webhookSecret };
  }

  const sheetValue = read(env.SHEET_URL);
  let sheetUrl: string | null = null;
  if (sheetValue) {
    if (isHttpsUrl(sheetValue)) sheetUrl = sheetValue;
    else warnings.push('SHEET_URL');
  }

  if (invalid.length > 0 || !channel || !from) return { ok: false, invalid };

  return {
    ok: true,
    config: {
      turnstileSecret,
      turnstileTestKey,
      channel,
      channelKey,
      sendEmailBinding,
      recipients,
      from: from.name ? from : { email: from.email, name: companyName },
      companyName,
      companyPhone: read(env.COMPANY_PHONE).replace(/[\r\n]+/g, ' ') || null,
      allowedOrigins,
      ipSalt,
      webhook,
      sheetUrl,
      confirmationToProspect: !turnstileTestKey && /^(1|true|yes|oui|on)$/i.test(read(env.CONFIRMATION_TO_PROSPECT)),
      warnings,
    },
  };
}
