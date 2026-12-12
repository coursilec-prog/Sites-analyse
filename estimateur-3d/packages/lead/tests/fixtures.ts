/**
 * Test data. Every person, company, address and number here is fictitious:
 * `.example` domains, phone numbers from the ranges ARCEP reserves for fiction,
 * IP from the documentation range TEST-NET-3.
 */
import type { Lead, LeadSubmission } from '@e3d/core';
import type { Env, FetchLike, LeadContext } from '../src/index';

export const PERSON = {
  firstName: 'Camille',
  lastName: 'Personnefictive',
  email: 'camille.personnefictive@prospect.example',
  phone: '06 39 98 01 23',
  phoneE164: '+33639980123',
  message: 'Message de démonstration : rappel souhaité en fin de journée.',
  ip: '203.0.113.42',
};

export const ORIGIN = 'https://estimation.artisan-fictif.example';
export const WEBHOOK_URL = 'https://hooks.crm-fictif.example/leads';
export const SHEET_URL = 'https://script.google.com/macros/s/FAKE_DEPLOYMENT_ID/exec';
export const FIXED_NOW = Date.UTC(2026, 11, 10, 14, 32, 5);

export function makeEnv(overrides: Partial<Env> = {}): Env {
  return {
    TURNSTILE_SECRET_KEY: 'turnstile-secret-for-tests',
    LEAD_CHANNEL: 'brevo',
    BREVO_API_KEY: 'brevo-key-for-tests',
    LEAD_RECIPIENTS: 'contact@artisan-fictif.example, devis@artisan-fictif.example',
    LEAD_FROM: 'estimation@artisan-fictif.example',
    COMPANY_NAME: 'Pergolas Fictives & Fils',
    COMPANY_PHONE: '01 99 00 12 34',
    ALLOWED_ORIGINS: ORIGIN,
    IP_SALT: 'ip-salt-for-tests',
    ...overrides,
  };
}

export function makeLead(overrides: Partial<Lead> = {}): Lead {
  return {
    schemaVersion: 2,
    formVersion: 'pergola@1.2.0',
    clientId: 'artisan-fictif',
    trade: 'pergola',
    createdAt: '2026-12-10T14:31:40.000Z',
    identity: { firstName: PERSON.firstName, lastName: PERSON.lastName },
    contact: { email: PERSON.email, phone: PERSON.phone, message: PERSON.message },
    project: {
      postcode: '69003',
      department: '69',
      inServiceArea: true,
      inputs: { type: 'bioclimatique', width: 4, depth: 3.5 },
      summary: [
        { label: 'Type de pergola', value: 'Bioclimatique à lames orientables' },
        { label: 'Dimensions', value: '4 m × 3,5 m' },
      ],
    },
    estimate: {
      currency: 'EUR',
      lowTTC: 12350,
      centralTTC: 13000,
      highTTC: 14950,
      lines: [
        { label: 'Structure aluminium', totalTTC: 9800, vatRate: 0.2 },
        { label: 'Pose', totalTTC: 3200, vatRate: 0.1 },
      ],
      notices: ['Une déclaration préalable de travaux peut être nécessaire.'],
    },
    consents: {
      recontact: {
        granted: true,
        text: 'J’accepte d’être recontacté au sujet de ma demande.',
        version: 'pergola@1.2.0',
        at: '2026-12-10T14:31:38.000Z',
      },
      phone: {
        granted: true,
        text: 'J’accepte d’être appelé par téléphone.',
        version: 'pergola@1.2.0',
        at: '2026-12-10T14:31:39.000Z',
      },
    },
    source: {
      utm: { utm_source: 'google', utm_campaign: 'pergola-lyon' },
      referrer: 'https://www.artisan-fictif.example/',
      page: `${ORIGIN}/#s=abc123`,
      embed: false,
    },
    score: { value: 82, priority: 'prioritaire', reasons: ['Projet dans la zone desservie', 'Téléphone renseigné'] },
    warnings: ['Grille de prix non calibrée sur vos devis.'],
    ...overrides,
  };
}

export function makeSubmission(overrides: Partial<LeadSubmission> = {}): LeadSubmission {
  return { lead: makeLead(), turnstileToken: 'XXXX.DUMMY.TOKEN.XXXX', hp: '', elapsedMs: 42_000, ...overrides };
}

export interface RequestOptions {
  method?: string;
  origin?: string | null;
  contentType?: string | null;
  ip?: string | null;
  headers?: Record<string, string>;
}

export function makeRequest(body: unknown, options: RequestOptions = {}): Request {
  const headers = new Headers(options.headers);
  const origin = options.origin === undefined ? ORIGIN : options.origin;
  if (origin !== null) headers.set('Origin', origin);
  const contentType = options.contentType === undefined ? 'application/json' : options.contentType;
  if (contentType !== null) headers.set('Content-Type', contentType);
  const ip = options.ip === undefined ? PERSON.ip : options.ip;
  if (ip !== null) headers.set('CF-Connecting-IP', ip);
  const method = options.method ?? 'POST';
  const init: RequestInit = { method, headers };
  if (method !== 'GET' && method !== 'HEAD' && body !== undefined) {
    init.body = typeof body === 'string' ? body : JSON.stringify(body);
  }
  return new Request(`${ORIGIN}/api/lead`, init);
}

export type Route = 'turnstile' | 'brevo' | 'resend' | 'webhook' | 'sheet' | 'other';
export type Responder = (url: string, init: RequestInit) => Response | Promise<Response>;

export interface RecordedCall {
  route: Route;
  url: string;
  body: string;
  headers: Headers;
  init: RequestInit;
}

function routeOf(url: string): Route {
  if (url.startsWith('https://challenges.cloudflare.com/')) return 'turnstile';
  if (url.startsWith('https://api.brevo.com/')) return 'brevo';
  if (url.startsWith('https://api.resend.com/')) return 'resend';
  if (url.startsWith('https://hooks.crm-fictif.example/')) return 'webhook';
  if (url.startsWith('https://script.google.com/')) return 'sheet';
  return 'other';
}

export const json = (status: number, body: unknown): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/** A call that never answers and ignores the abort signal: the worst kind of hang. */
export const hang: Responder = () => new Promise<Response>(() => undefined);

const DEFAULTS: Record<Route, Responder> = {
  turnstile: () => json(200, { success: true, hostname: new URL(ORIGIN).hostname }),
  brevo: () => json(201, { messageId: '<fake@relay.example>' }),
  resend: () => json(200, { id: 'fake-id' }),
  webhook: () => json(200, { received: true }),
  sheet: () => json(200, { ok: true }),
  other: () => json(404, {}),
};

/** Simulated network: no real call to Brevo, Resend, Turnstile or anything else ever leaves the tests. */
export function createFetchMock(overrides: Partial<Record<Route, Responder>> = {}) {
  const calls: RecordedCall[] = [];
  const fetchMock: FetchLike = async (url, init = {}) => {
    const route = routeOf(url);
    calls.push({
      route,
      url,
      body: typeof init.body === 'string' ? init.body : '',
      headers: new Headers(init.headers),
      init,
    });
    return (overrides[route] ?? DEFAULTS[route])(url, init);
  };
  return {
    fetch: fetchMock,
    calls,
    to: (route: Route): RecordedCall[] => calls.filter((call) => call.route === route),
  };
}

export function makeContext(fetchMock: FetchLike, overrides: Partial<LeadContext> = {}): LeadContext {
  return {
    fetch: fetchMock,
    now: () => FIXED_NOW,
    timeouts: { turnstileMs: 200, emailMs: 200, webhookMs: 200, sheetMs: 200 },
    webhookRetryDelaysMs: [1, 1],
    ...overrides,
  };
}

export function decodeBase64(value: string): string {
  return new TextDecoder().decode(Uint8Array.from(atob(value), (char) => char.charCodeAt(0)));
}

interface BrevoBody {
  sender: { email: string; name?: string };
  to: { email: string }[];
  replyTo?: { email: string };
  subject: string;
  htmlContent: string;
  textContent: string;
  attachment?: { name: string; content: string }[];
}

export function brevoBody(call: RecordedCall | undefined): BrevoBody {
  if (!call) throw new Error('expected a call to Brevo');
  return JSON.parse(call.body) as BrevoBody;
}

/** The delivered lead, read back from the attachment of the email to the business. */
export function attachedLead(call: RecordedCall | undefined): Record<string, any> {
  const attachment = brevoBody(call).attachment?.[0];
  if (!attachment) throw new Error('expected an attachment');
  return JSON.parse(decodeBase64(attachment.content)) as Record<string, any>;
}
