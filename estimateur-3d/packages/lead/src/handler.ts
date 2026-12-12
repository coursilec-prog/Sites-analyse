/**
 * `POST /api/lead`: checks, validation, delivery, answer.
 * Absolute rule: `{ ok: true }` is returned only after the primary email channel accepted the lead.
 * Nothing personal is ever logged: reference, result code and duration only.
 */
import type { LeadResponse } from '@e3d/core';
import { BrevoAdapter } from './adapters/brevo';
import { CfEmailAdapter } from './adapters/cf-email';
import { ResendAdapter } from './adapters/resend';
import { SheetsAdapter } from './adapters/sheets';
import type {
  DeliveredLead,
  DeliveryResult,
  EmailAdapter,
  EmailAttachment,
  FetchLike,
  LeadAdapter,
  LeadPackage,
  OutgoingEmail,
} from './adapters/types';
import { WebhookAdapter } from './adapters/webhook';
import { hashIp, IP_HASH_METHOD } from './crypto';
import { type Env, type LeadConfig, resolveConfig } from './env';
import { NBSP } from './format';
import { isJsonContentType, jsonResponse, preflightResponse, readBodyLimited } from './http';
import { checkLead, loadEstimatorData, type ProspectContent } from './recompute';
import { createReference } from './reference';
import {
  buildLeadJson,
  LEAD_ATTACHMENT_NAME,
  type RenderedEmail,
  renderBusinessEmail,
  renderProspectEmail,
  type SecondaryReport,
} from './templates';
import { verifyTurnstile } from './turnstile';
import { TURNSTILE_TOKEN_MAX, validateSubmission } from './validate';

/** A form filled in less than 3 s is a script, not a visitor. */
export const MIN_ELAPSED_MS = 3000;

export interface LeadTimeouts {
  turnstileMs?: number;
  /** Reading `e3d-estimator.json` through the `ASSETS` binding. */
  estimatorDataMs?: number;
  emailMs?: number;
  webhookMs?: number;
  sheetMs?: number;
}

/** Third argument of `handleLead`: the Pages `waitUntil`, plus seams used by the tests. */
export interface LeadContext {
  waitUntil?: (promise: Promise<unknown>) => void;
  /** Defaults to the global `fetch`. */
  fetch?: FetchLike;
  /** Clock in epoch milliseconds. Defaults to `Date.now`. */
  now?: () => number;
  timeouts?: LeadTimeouts;
  webhookRetryDelaysMs?: readonly number[];
}

type ErrorCode = Extract<LeadResponse, { ok: false }>['error'];
type LogDetails = Record<string, string | number | boolean | string[] | undefined>;

/** A channel refusing the request itself (not an outage): worth one more try without the attachment. */
const REQUEST_REFUSED = new Set(['http-400', 'http-413', 'http-415', 'http-422', 'E_VALIDATION_ERROR', 'E_CONTENT_TOO_LARGE']);

const CONFIG_NOTES: Record<string, string> = {
  TURNSTILE_SECRET_KEY: `TURNSTILE_SECRET_KEY est une clé de test publique${NBSP}: la vérification anti-robot laisse passer n’importe qui et aucune confirmation n’est envoyée au prospect.`,
  IP_SALT: `IP_SALT n’est pas défini${NBSP}: l’empreinte de l’adresse IP n’a pas pu être jointe à la preuve de consentement.`,
  WEBHOOK_URL: `WEBHOOK_URL n’est pas une URL https valide${NBSP}: le webhook est désactivé.`,
  WEBHOOK_SECRET: `WEBHOOK_SECRET n’est pas défini${NBSP}: le webhook est désactivé, car sa signature est obligatoire.`,
  SHEET_URL: `SHEET_URL n’est pas une URL https valide${NBSP}: l’envoi vers Google Sheet est désactivé.`,
};

/** The only place that writes to the console. `details` holds codes and variable names, never values. */
function log(
  level: 'log' | 'warn' | 'error',
  code: string,
  status: number,
  startedAt: number,
  now: () => number,
  reference: string | null,
  details: LogDetails = {},
): void {
  console[level](JSON.stringify({ evt: 'lead', ref: reference, code, status, ms: now() - startedAt, ...details }));
}

function createEmailAdapter(config: LeadConfig, ctx: LeadContext): EmailAdapter | null {
  const options = { fetch: ctx.fetch, timeoutMs: ctx.timeouts?.emailMs };
  if (config.channel === 'brevo' && config.channelKey) return new BrevoAdapter(config.channelKey, options);
  if (config.channel === 'resend' && config.channelKey) return new ResendAdapter(config.channelKey, options);
  if (config.channel === 'cf-email' && config.sendEmailBinding) {
    return new CfEmailAdapter(config.sendEmailBinding, { timeoutMs: ctx.timeouts?.emailMs });
  }
  return null;
}

/** An adapter must report, not throw; this keeps the guarantee even if one has a bug. */
async function safely(run: () => Promise<DeliveryResult>): Promise<DeliveryResult> {
  try {
    return await run();
  } catch {
    return { ok: false, code: 'exception', attempts: 1 };
  }
}

function toOutgoing(
  config: LeadConfig,
  rendered: RenderedEmail,
  to: string[],
  replyTo: string | undefined,
  attachments: EmailAttachment[],
): OutgoingEmail {
  const email: OutgoingEmail = {
    from: config.from,
    to,
    subject: rendered.subject,
    text: rendered.text,
    html: rendered.html,
  };
  if (replyTo) email.replyTo = replyTo;
  if (attachments.length > 0) email.attachments = attachments;
  return email;
}

/**
 * Handles every method on `/api/lead`. Never throws: an unexpected error becomes a 500 `server`.
 *
 * Order of the checks: Origin, Content-Type, size, honeypot, typing delay, Turnstile, payload,
 * recomputation with the data of the page, optional channels (webhook, Sheet), primary email channel, answer.
 */
export async function handleLead(request: Request, env: Env, ctx: LeadContext = {}): Promise<Response> {
  const now = ctx.now ?? Date.now;
  const startedAt = now();
  try {
    return await processLead(request, env, ctx, now, startedAt);
  } catch (error) {
    // The error message may quote a value: only its class name is logged.
    log('error', 'exception', 500, startedAt, now, null, { error: error instanceof Error ? error.name : 'unknown' });
    return jsonResponse(500, { ok: false, error: 'server' }, null);
  }
}

/** Host names of the allowed origins (`https://estimation.client.fr` -> `estimation.client.fr`). */
function allowedHostnames(origins: string[]): string[] {
  return origins.map((origin) => new URL(origin).hostname);
}

async function processLead(
  request: Request,
  env: Env,
  ctx: LeadContext,
  now: () => number,
  startedAt: number,
): Promise<Response> {
  let corsOrigin: string | null = null;
  const reject = (status: number, error: ErrorCode, code: string, details?: LogDetails): Response => {
    log(status >= 500 ? 'error' : 'warn', code, status, startedAt, now, null, details);
    return jsonResponse(status, { ok: false, error }, corsOrigin);
  };

  const resolved = resolveConfig(env);
  if (!resolved.ok) return reject(500, 'server', 'config-invalid', { vars: resolved.invalid });
  const config = resolved.config;

  const method = request.method.toUpperCase();
  if (method !== 'POST' && method !== 'OPTIONS') {
    const response = reject(405, 'invalid', 'method-not-allowed');
    response.headers.set('Allow', 'POST, OPTIONS');
    return response;
  }

  // 1. Origin: exact match against the environment, never against anything sent by the client.
  const origin = request.headers.get('origin');
  if (origin === null || !config.allowedOrigins.includes(origin)) {
    return reject(403, 'forbidden', 'origin-forbidden');
  }
  corsOrigin = origin;
  if (method === 'OPTIONS') return preflightResponse(origin);

  // 2. Content-Type, 3. size on the bytes actually read.
  if (!isJsonContentType(request)) return reject(415, 'invalid', 'unsupported-media-type');
  const body = await readBodyLimited(request);
  if (!body.ok) {
    return body.reason === 'too-large'
      ? reject(413, 'invalid', 'payload-too-large')
      : reject(400, 'invalid', 'unreadable-body');
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(body.text);
  } catch {
    return reject(400, 'invalid', 'invalid-json');
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return reject(400, 'invalid', 'invalid-payload', { field: 'body', rule: 'object' });
  }
  const submission = parsed as Record<string, unknown>;

  // 4. Honeypot, 5. typing delay. A rejection, never a fake success.
  if (typeof submission.hp !== 'string') {
    return reject(400, 'invalid', 'invalid-payload', { field: 'hp', rule: 'string' });
  }
  if (submission.hp !== '') return reject(400, 'spam', 'honeypot');
  if (typeof submission.elapsedMs !== 'number' || !Number.isFinite(submission.elapsedMs)) {
    return reject(400, 'invalid', 'invalid-payload', { field: 'elapsedMs', rule: 'number' });
  }
  if (submission.elapsedMs < MIN_ELAPSED_MS) return reject(400, 'spam', 'too-fast');

  // 6. Turnstile, checked server-side with the visitor IP.
  const token = typeof submission.turnstileToken === 'string' ? submission.turnstileToken.trim() : '';
  if (token === '' || token.length > TURNSTILE_TOKEN_MAX) return reject(403, 'forbidden', 'turnstile-missing');
  const ip = request.headers.get('cf-connecting-ip')?.trim() || null;
  const turnstile = await verifyTurnstile({
    secret: config.turnstileSecret,
    token,
    ip,
    fetch: ctx.fetch,
    timeoutMs: ctx.timeouts?.turnstileMs,
  });
  if (!turnstile.ok) {
    return turnstile.reason === 'rejected'
      ? reject(403, 'forbidden', 'turnstile-rejected', { turnstile: turnstile.codes })
      : reject(503, 'server', 'turnstile-unavailable', { turnstile: turnstile.codes });
  }
  // The challenge must have been solved on the estimator itself: ALLOWED_ORIGINS, built from `domain.host`.
  // Test keys always report `example.com`, so there is nothing to compare with them.
  if (!config.turnstileTestKey && !allowedHostnames(config.allowedOrigins).includes(turnstile.hostname ?? '')) {
    return reject(403, 'forbidden', 'turnstile-rejected', { turnstile: ['hostname-mismatch'] });
  }

  // 7. Payload.
  const validated = validateSubmission(submission);
  if (!validated.ok) {
    return reject(400, 'invalid', 'invalid-payload', { field: validated.path, rule: validated.rule });
  }

  // 8. Delivery.
  const primary = createEmailAdapter(config, ctx);
  if (!primary) return reject(500, 'server', 'config-invalid', { vars: ['LEAD_CHANNEL'] });

  const receivedAt = now();
  const reference = createReference(receivedAt);
  // Estimate, score, summary and warnings are recomputed from the answers, with the data the page was built with.
  const data = await loadEstimatorData(env.ASSETS, request.url, ctx.timeouts?.estimatorDataMs);
  const checked = checkLead(validated.value.lead, data, new Date(receivedAt));
  const lead: DeliveredLead = {
    ...checked.lead,
    receipt: {
      reference,
      receivedAt: new Date(receivedAt).toISOString(),
      ipHash: ip && config.ipSalt ? await hashIp(ip, config.ipSalt) : null,
      ipHashMethod: IP_HASH_METHOD,
      recomputed: checked.recomputed,
    },
  };
  const serverNotes = config.warnings.map((name) => CONFIG_NOTES[name] ?? `${name}${NBSP}: valeur invalide.`);
  if (config.ipSalt && !ip) {
    serverNotes.push(`Adresse IP du visiteur indisponible${NBSP}: empreinte non calculée.`);
  }
  serverNotes.push(...checked.notes);

  // Confirmation to the prospect: only with what the Function recomputed, and only if the page announced it.
  let prospect: ProspectContent | null = null;
  if (config.confirmationToProspect && lead.contact.email) {
    if (!checked.prospect) {
      const reason = checked.recomputed ? 'contenu impossible à établir' : 'estimation non recalculée par le serveur';
      serverNotes.push(`Confirmation au prospect non envoyée${NBSP}: ${reason}.`);
    } else if (data?.client.leads?.confirmationToProspect !== true) {
      serverNotes.push(
        `Confirmation au prospect non envoyée${NBSP}: CONFIRMATION_TO_PROSPECT est activé, mais la page publiée ne l’annonce pas (leads.confirmationToProspect).`,
      );
    } else {
      prospect = checked.prospect;
    }
  }

  // Optional channels first, so that a failure can be written in the email to the business.
  const optional: { label: string; adapter: LeadAdapter }[] = [];
  if (config.webhook) {
    optional.push({
      label: 'Webhook',
      adapter: new WebhookAdapter(config.webhook.url, config.webhook.secret, {
        fetch: ctx.fetch,
        timeoutMs: ctx.timeouts?.webhookMs,
        retryDelaysMs: ctx.webhookRetryDelaysMs,
      }),
    });
  }
  if (config.sheetUrl) {
    optional.push({
      label: 'Google Sheet',
      adapter: new SheetsAdapter(config.sheetUrl, { fetch: ctx.fetch, timeoutMs: ctx.timeouts?.sheetMs }),
    });
  }
  const basePackage: LeadPackage = { reference, lead };
  const secondary: SecondaryReport[] = await Promise.all(
    optional.map(async ({ label, adapter }) => ({
      label,
      result: await safely(() => adapter.deliver(basePackage)),
    })),
  );
  const secondaryCodes: LogDetails = {};
  for (const report of secondary) {
    secondaryCodes[report.label === 'Webhook' ? 'webhook' : 'sheet'] = report.result.code;
  }

  // Primary channel: the only one that decides between 200 and 502.
  const company = { name: config.companyName, phone: config.companyPhone };
  const attachment: EmailAttachment = {
    filename: LEAD_ATTACHMENT_NAME,
    contentType: 'application/json',
    content: buildLeadJson(lead),
  };
  const businessEmail = (attachmentIncluded: boolean, notes: string[]): OutgoingEmail =>
    toOutgoing(
      config,
      renderBusinessEmail({ lead, company, secondary, serverNotes: notes, attachmentIncluded }),
      config.recipients,
      lead.contact.email,
      attachmentIncluded ? [attachment] : [],
    );

  let attachmentSent = true;
  let delivery = await safely(() => primary.deliver({ ...basePackage, email: businessEmail(true, serverNotes) }));
  if (!delivery.ok && REQUEST_REFUSED.has(delivery.code)) {
    // The lead matters more than its attachment: everything is also in the body of the email.
    const note = `Le canal d’envoi a refusé la pièce jointe ${LEAD_ATTACHMENT_NAME}${NBSP}: cette demande est envoyée sans elle.`;
    const retry = await safely(() =>
      primary.deliver({ ...basePackage, email: businessEmail(false, [...serverNotes, note]) }),
    );
    delivery = { ...retry, attempts: delivery.attempts + retry.attempts };
    attachmentSent = false;
  }

  if (!delivery.ok) {
    log('error', 'delivery-failed', 502, startedAt, now, reference, {
      channel: primary.name,
      primary: delivery.code,
      recomputed: checked.recomputed,
      ...secondaryCodes,
    });
    return jsonResponse(502, { ok: false, error: 'delivery-failed' }, corsOrigin);
  }

  // Confirmation to the prospect: only after a real delivery, and never able to change the answer.
  if (prospect && lead.contact.email) {
    const confirmation = toOutgoing(
      config,
      renderProspectEmail({ reference, trade: lead.trade, company, content: prospect }),
      [lead.contact.email],
      undefined,
      [],
    );
    const task = safely(() => primary.send(confirmation)).then((result) => {
      console[result.ok ? 'log' : 'warn'](
        JSON.stringify({ evt: 'lead-confirmation', ref: reference, code: result.code }),
      );
    });
    if (ctx.waitUntil) ctx.waitUntil(task);
    else await task;
  }

  log('log', 'ok', 200, startedAt, now, reference, {
    channel: primary.name,
    attachment: attachmentSent,
    recomputed: checked.recomputed,
    ...secondaryCodes,
  });
  return jsonResponse(200, { ok: true, reference }, corsOrigin);
}

/** Subset of the Pages Functions `EventContext` used here (no dependency on Cloudflare typings). */
export interface PagesFunctionContext<E = Env> {
  request: Request;
  env: E;
  waitUntil(promise: Promise<unknown>): void;
}

export type PagesHandler<E = Env> = (context: PagesFunctionContext<E>) => Promise<Response>;

export interface PagesHandlers {
  /** Fallback for every other method: 405. */
  onRequest: PagesHandler;
  onRequestPost: PagesHandler;
  onRequestOptions: PagesHandler;
}

/** Handlers to export from `functions/api/lead.ts`. */
export function createPagesHandlers(overrides: Omit<LeadContext, 'waitUntil'> = {}): PagesHandlers {
  const handler: PagesHandler = (context) =>
    handleLead(context.request, context.env, {
      ...overrides,
      waitUntil: (promise) => context.waitUntil(promise),
    });
  return { onRequest: handler, onRequestPost: handler, onRequestOptions: handler };
}
