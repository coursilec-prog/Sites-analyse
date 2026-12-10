import type { LeadResponse } from '@e3d/core';
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';
import { handleLead, hmacSha256Hex, REFERENCE_PATTERN, sha256Hex, WEBHOOK_SIGNATURE_HEADER } from '../src/index';
import {
  attachedLead,
  brevoBody,
  createFetchMock,
  decodeBase64,
  hang,
  json,
  makeContext,
  makeEnv,
  makeLead,
  makeRequest,
  makeSubmission,
  ORIGIN,
  PERSON,
  SHEET_URL,
  WEBHOOK_URL,
} from './fixtures';
import { assetsServing, estimatorFile, loadDemo, pageLead, withConfirmation } from './estimator';

/** Option on, data of a page that announces the confirmation, answers of that page: the confirmation can go. */
const announcing = withConfirmation(loadDemo());
const confirmationEnv = () => ({ CONFIRMATION_TO_PROSPECT: 'true', ASSETS: assetsServing(estimatorFile(announcing)) });
const pageSubmission = (lead = pageLead(announcing)) => makeSubmission({ lead });

const CONSOLE_METHODS = ['log', 'info', 'warn', 'error', 'debug', 'trace'] as const;

let consoleSpies: MockInstance<(...args: unknown[]) => void>[] = [];

/** Everything written to the console during the test, as one string. */
function consoleOutput(): string {
  return consoleSpies
    .flatMap((spy) => spy.mock.calls)
    .map((args) => args.map((arg) => (typeof arg === 'string' ? arg : JSON.stringify(arg))).join(' '))
    .join('\n');
}

beforeEach(() => {
  consoleSpies = CONSOLE_METHODS.map(
    (method) =>
      vi.spyOn(console, method).mockImplementation(() => undefined) as unknown as MockInstance<
        (...args: unknown[]) => void
      >,
  );
});

afterEach(() => {
  vi.restoreAllMocks();
});

async function post(
  body: unknown,
  options: {
    env?: Parameters<typeof makeEnv>[0];
    net?: Parameters<typeof createFetchMock>[0];
    request?: Parameters<typeof makeRequest>[1];
    context?: Parameters<typeof makeContext>[1];
  } = {},
) {
  const net = createFetchMock(options.net);
  const response = await handleLead(
    makeRequest(body, options.request),
    makeEnv(options.env),
    makeContext(net.fetch, options.context),
  );
  const payload = (await response.json()) as LeadResponse;
  return { response, payload, net };
}

describe('valid lead', () => {
  it('answers 200 with a reference after exactly one call to the channel', async () => {
    const { response, payload, net } = await post(makeSubmission());

    expect(response.status).toBe(200);
    expect(payload.ok).toBe(true);
    const reference = payload.ok ? payload.reference : '';
    expect(reference).toMatch(REFERENCE_PATTERN);
    expect(reference.startsWith('EST-261210-')).toBe(true);

    expect(net.to('brevo')).toHaveLength(1);
    const call = net.to('brevo')[0];
    expect(call?.url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(call?.init.method).toBe('POST');
    expect(call?.headers.get('api-key')).toBe('brevo-key-for-tests');
    expect(call?.headers.get('content-type')).toBe('application/json');

    const body = brevoBody(call);
    expect(body.sender).toEqual({ email: 'estimation@artisan-fictif.example', name: 'Pergolas Fictives & Fils' });
    expect(body.to).toEqual([{ email: 'contact@artisan-fictif.example' }, { email: 'devis@artisan-fictif.example' }]);
    expect(body.replyTo).toEqual({ email: PERSON.email });
    expect(body.subject).toBe(`Nouvelle demande · pergola · priorité haute · ${reference}`);
    expect(body.textContent).toContain(`Prénom\u00a0: ${PERSON.firstName}`);
    expect(body.textContent).toContain(`Téléphone\u00a0: ${PERSON.phone}`);
    expect(body.textContent).toContain(`Référence\u00a0: ${reference}`);
    expect(body.htmlContent).toContain(`href="tel:${PERSON.phoneE164}"`);
    // Brevo refuses the `.json` extension: same content under a name it accepts.
    expect(body.attachment?.map((item) => item.name)).toEqual(['lead.json.txt']);

    const lead = attachedLead(call);
    expect(lead.receipt.reference).toBe(reference);
    expect(lead.receipt.receivedAt).toBe('2026-12-10T14:32:05.000Z');
    expect(lead.contact.email).toBe(PERSON.email);
    expect(lead.consents.recontact.granted).toBe(true);
  });

  it('checks the Turnstile token server-side with the visitor IP before delivering', async () => {
    const { net } = await post(makeSubmission());

    expect(net.calls.map((call) => call.route)).toEqual(['turnstile', 'brevo']);
    const verify = net.to('turnstile')[0];
    expect(verify?.url).toBe('https://challenges.cloudflare.com/turnstile/v0/siteverify');
    const form = new URLSearchParams(verify?.body);
    expect(form.get('secret')).toBe('turnstile-secret-for-tests');
    expect(form.get('response')).toBe('XXXX.DUMMY.TOKEN.XXXX');
    expect(form.get('remoteip')).toBe(PERSON.ip);
  });

  it('sets no-store, nosniff and CORS for the allowed origin only', async () => {
    const { response } = await post(makeSubmission());

    expect(response.headers.get('Cache-Control')).toBe('no-store');
    expect(response.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
    expect(response.headers.get('Vary')).toBe('Origin');
    expect(response.headers.get('Content-Type')).toBe('application/json; charset=utf-8');
  });

  it('keeps the salted IP hash as consent evidence and never the clear IP', async () => {
    const { net } = await post(makeSubmission(), { env: { WEBHOOK_URL, WEBHOOK_SECRET: 'whsec-for-tests', SHEET_URL } });

    const lead = attachedLead(net.to('brevo')[0]);
    expect(lead.receipt.ipHash).toBe(await sha256Hex(`ip-salt-for-tests:${PERSON.ip}`));
    expect(lead.receipt.ipHash).toMatch(/^[0-9a-f]{64}$/);
    expect(brevoBody(net.to('brevo')[0]).textContent).toContain(lead.receipt.ipHash);

    // The clear IP only ever goes to Cloudflare (siteverify), which already knows it.
    const delivered = net.calls.filter((call) => call.route !== 'turnstile');
    expect(delivered.map((call) => call.route).sort()).toEqual(['brevo', 'sheet', 'webhook']);
    for (const call of delivered) expect(call.body).not.toContain(PERSON.ip);
    expect(JSON.stringify(lead)).not.toContain(PERSON.ip);
    expect(brevoBody(net.to('brevo')[0]).htmlContent).not.toContain(PERSON.ip);
  });

  it('delivers without an IP hash, and says so, when IP_SALT is missing', async () => {
    const { response, net } = await post(makeSubmission(), { env: { IP_SALT: '' } });

    expect(response.status).toBe(200);
    expect(attachedLead(net.to('brevo')[0]).receipt.ipHash).toBeNull();
    expect(brevoBody(net.to('brevo')[0]).textContent).toContain('IP_SALT n’est pas défini');
  });
});

describe('request checks, in order', () => {
  it('refuses an origin that is not in the environment: 403', async () => {
    const { response, payload, net } = await post(makeSubmission(), {
      request: { origin: 'https://site-pirate.example' },
    });

    expect(response.status).toBe(403);
    expect(payload).toEqual({ ok: false, error: 'forbidden' });
    expect(response.headers.get('Access-Control-Allow-Origin')).toBeNull();
    expect(net.calls).toHaveLength(0);
  });

  it('refuses a request without Origin: 403', async () => {
    const { response, net } = await post(makeSubmission(), { request: { origin: null } });

    expect(response.status).toBe(403);
    expect(net.calls).toHaveLength(0);
  });

  it('never takes recipients or origins from the request', async () => {
    const forged = { ...makeSubmission(), recipients: ['pirate@site-pirate.example'], to: 'pirate@site-pirate.example' };
    const refused = await post(forged);
    expect(refused.response.status).toBe(400);
    expect(refused.net.to('brevo')).toHaveLength(0);

    const { net } = await post(makeSubmission(), {
      request: { headers: { 'X-Lead-Recipients': 'pirate@site-pirate.example' } },
    });
    expect(net.to('brevo')[0]?.body).not.toContain('site-pirate.example');
  });

  it('refuses a body that is not JSON: 415', async () => {
    const { response, payload, net } = await post(makeSubmission(), {
      request: { contentType: 'application/x-www-form-urlencoded' },
    });

    expect(response.status).toBe(415);
    expect(payload).toEqual({ ok: false, error: 'invalid' });
    expect(net.calls).toHaveLength(0);
  });

  it('refuses a body over 32 Ko measured on the bytes read, whatever Content-Length says: 413', async () => {
    const big = makeSubmission({ lead: makeLead({ warnings: ['x'.repeat(33 * 1024)] }) });

    const undeclared = await post(big);
    expect(undeclared.response.status).toBe(413);
    expect(undeclared.net.calls).toHaveLength(0);

    const lying = await post(big, { request: { headers: { 'Content-Length': '120' } } });
    expect(lying.response.status).toBe(413);
    expect(lying.net.calls).toHaveLength(0);

    const declared = await post(makeSubmission(), { request: { headers: { 'Content-Length': '40000' } } });
    expect(declared.response.status).toBe(413);
  });

  it('accepts a body just under the limit', async () => {
    const lead = makeLead();
    lead.project.inputs = { filler: 'x'.repeat(15_000) };
    const { response } = await post(makeSubmission({ lead }));
    expect(response.status).toBe(200);
  });

  it('refuses malformed JSON: 400', async () => {
    const { response, payload, net } = await post('{"lead": ');

    expect(response.status).toBe(400);
    expect(payload).toEqual({ ok: false, error: 'invalid' });
    expect(net.calls).toHaveLength(0);
  });

  it('rejects a filled honeypot, without a fake success', async () => {
    const { response, payload, net } = await post(makeSubmission({ hp: 'https://spam.example' }));

    expect(response.status).toBe(400);
    expect(payload).toEqual({ ok: false, error: 'spam' });
    expect(net.calls).toHaveLength(0);
  });

  it('rejects a form filled in less than 3 s', async () => {
    const { response, payload, net } = await post(makeSubmission({ elapsedMs: 2999 }));

    expect(response.status).toBe(400);
    expect(payload).toEqual({ ok: false, error: 'spam' });
    expect(net.calls).toHaveLength(0);

    const justEnough = await post(makeSubmission({ elapsedMs: 3000 }));
    expect(justEnough.response.status).toBe(200);
  });

  it('answers the preflight for an allowed origin and refuses the others', async () => {
    const allowed = await handleLead(makeRequest(undefined, { method: 'OPTIONS' }), makeEnv(), makeContext(createFetchMock().fetch));
    expect(allowed.status).toBe(204);
    expect(allowed.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
    expect(allowed.headers.get('Access-Control-Allow-Methods')).toBe('POST, OPTIONS');
    expect(allowed.headers.get('Access-Control-Allow-Headers')).toBe('Content-Type');
    expect(allowed.headers.get('Cache-Control')).toBe('no-store');

    const refused = await handleLead(
      makeRequest(undefined, { method: 'OPTIONS', origin: 'https://site-pirate.example' }),
      makeEnv(),
      makeContext(createFetchMock().fetch),
    );
    expect(refused.status).toBe(403);
    expect(refused.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });

  it('answers 405 to the other methods', async () => {
    for (const method of ['GET', 'PUT', 'DELETE']) {
      const net = createFetchMock();
      const response = await handleLead(makeRequest(undefined, { method }), makeEnv(), makeContext(net.fetch));
      expect(response.status).toBe(405);
      expect(response.headers.get('Allow')).toBe('POST, OPTIONS');
      expect(response.headers.get('Cache-Control')).toBe('no-store');
      expect(net.calls).toHaveLength(0);
    }
  });
});

describe('Turnstile', () => {
  it('answers 403 without calling anything when the token is absent', async () => {
    for (const turnstileToken of ['', '   ', undefined, 42]) {
      const { response, payload, net } = await post({ ...makeSubmission(), turnstileToken });
      expect(response.status).toBe(403);
      expect(payload).toEqual({ ok: false, error: 'forbidden' });
      expect(net.calls).toHaveLength(0);
    }
  });

  it('answers 403 and never calls the channel when Cloudflare refuses the token', async () => {
    const { response, payload, net } = await post(makeSubmission(), {
      env: { WEBHOOK_URL, WEBHOOK_SECRET: 'whsec-for-tests', SHEET_URL },
      net: { turnstile: () => json(200, { success: false, 'error-codes': ['invalid-input-response'] }) },
    });

    expect(response.status).toBe(403);
    expect(payload).toEqual({ ok: false, error: 'forbidden' });
    expect(net.calls.map((call) => call.route)).toEqual(['turnstile']);
  });

  it('never delivers when siteverify is down or hangs: 503', async () => {
    for (const turnstile of [() => json(500, {}), hang, () => Promise.reject(new TypeError('fetch failed'))]) {
      const { response, payload, net } = await post(makeSubmission(), {
        net: { turnstile },
        context: { timeouts: { turnstileMs: 20 } },
      });
      expect(response.status).toBe(503);
      expect(payload).toEqual({ ok: false, error: 'server' });
      expect(net.to('brevo')).toHaveLength(0);
    }
  });
});

describe('payload validation', () => {
  const invalidLeads: [string, () => unknown][] = [
    ['no email and no phone', () => makeLead({ contact: { message: 'Bonjour' } })],
    ['blank email and phone', () => makeLead({ contact: { email: '  ', phone: '' } })],
    ['consent absent', () => ({ ...makeLead(), consents: {} })],
    [
      'consent not granted',
      () => {
        const lead = makeLead();
        lead.consents.recontact.granted = false;
        return lead;
      },
    ],
    ['first name too long', () => makeLead({ identity: { firstName: 'A'.repeat(81) } })],
    ['message too long', () => makeLead({ contact: { email: PERSON.email, message: 'm'.repeat(2001) } })],
    ['wrong type for the first name', () => ({ ...makeLead(), identity: { firstName: 42 } })],
    ['wrong type for the summary', () => ({ ...makeLead(), project: { ...makeLead().project, summary: 'texte' } })],
    ['wrong type for the score', () => ({ ...makeLead(), score: { value: '82', priority: 'prioritaire', reasons: [] } })],
    ['unknown trade', () => ({ ...makeLead(), trade: 'plomberie' })],
    ['malformed email', () => makeLead({ contact: { email: 'camille@@prospect' } })],
    ['line break in the email (header injection)', () => makeLead({ contact: { email: 'a@prospect.example\nBcc: x@y.example' } })],
    ['unknown first-level field in the lead', () => ({ ...makeLead(), recipients: ['pirate@site-pirate.example'] })],
    ['wrong schema version', () => ({ ...makeLead(), schemaVersion: 1 })],
  ];

  it.each(invalidLeads)('answers 400 and never calls the channel: %s', async (_name, build) => {
    const { response, payload, net } = await post({ ...makeSubmission(), lead: build() });

    expect(response.status).toBe(400);
    expect(payload).toEqual({ ok: false, error: 'invalid' });
    expect(net.to('brevo')).toHaveLength(0);
  });

  it('rejects an unknown first-level field of the submission', async () => {
    const { response, net } = await post({ ...makeSubmission(), debug: true });

    expect(response.status).toBe(400);
    expect(net.to('brevo')).toHaveLength(0);
  });

  it('accepts a lead with a phone only, and one with an email only', async () => {
    const phoneOnly = await post(makeSubmission({ lead: makeLead({ contact: { phone: PERSON.phone } }) }));
    expect(phoneOnly.response.status).toBe(200);
    expect(brevoBody(phoneOnly.net.to('brevo')[0]).replyTo).toBeUndefined();

    const emailOnly = await post(makeSubmission({ lead: makeLead({ contact: { email: PERSON.email } }) }));
    expect(emailOnly.response.status).toBe(200);
  });
});

describe('primary channel down', () => {
  const failures: [string, Parameters<typeof createFetchMock>[0]][] = [
    ['HTTP 500', { brevo: () => json(500, { message: 'Internal error' }) }],
    ['HTTP 401', { brevo: () => json(401, { message: 'Key not found' }) }],
    ['HTTP 302 (anything but a 2xx)', { brevo: () => new Response(null, { status: 302, headers: { location: 'https://ailleurs.example/' } }) }],
    ['HTTP 200 never reached: the adapter throws', { brevo: () => { throw new Error('bug'); } }],
    ['timeout', { brevo: hang }],
    ['network exception', { brevo: () => Promise.reject(new TypeError('fetch failed')) }],
  ];

  it.each(failures)('answers 502 and never ok: true (%s)', async (_name, net) => {
    const result = await post(makeSubmission(), { net, context: { timeouts: { emailMs: 20 } } });

    expect(result.response.status).toBe(502);
    expect(result.payload).toEqual({ ok: false, error: 'delivery-failed' });
    expect(JSON.stringify(result.payload)).not.toContain('reference');
    expect(result.net.to('brevo')).toHaveLength(1);
  });

  it('answers 502 even when the webhook and the Sheet succeeded', async () => {
    const { response, payload, net } = await post(makeSubmission(), {
      env: { WEBHOOK_URL, WEBHOOK_SECRET: 'whsec-for-tests', SHEET_URL },
      net: { brevo: () => json(503, {}) },
    });

    expect(net.to('webhook')).toHaveLength(1);
    expect(net.to('sheet')).toHaveLength(1);
    expect(response.status).toBe(502);
    expect(payload).toEqual({ ok: false, error: 'delivery-failed' });
  });

  it('sends no confirmation to the prospect when the delivery failed', async () => {
    const { response, net } = await post(pageSubmission(), {
      env: confirmationEnv(),
      net: { brevo: () => json(500, {}) },
    });

    expect(response.status).toBe(502);
    expect(net.to('brevo')).toHaveLength(1);
    expect(brevoBody(net.to('brevo')[0]).to[0]?.email).toBe('contact@artisan-fictif.example');
  });

  it('retries once without the attachment when the channel refuses the request itself', async () => {
    let call = 0;
    const { response, payload, net } = await post(makeSubmission(), {
      net: { brevo: () => (++call === 1 ? json(400, { code: 'invalid_parameter' }) : json(201, {})) },
    });

    expect(response.status).toBe(200);
    expect(payload.ok).toBe(true);
    expect(net.to('brevo')).toHaveLength(2);
    expect(brevoBody(net.to('brevo')[0]).attachment).toHaveLength(1);
    const second = brevoBody(net.to('brevo')[1]);
    expect(second.attachment).toBeUndefined();
    expect(second.textContent).toContain('a refusé la pièce jointe lead.json');
    expect(second.textContent).toContain(PERSON.phone);
  });

  it('answers 500 server when the environment is incomplete', async () => {
    const { response, payload, net } = await post(makeSubmission(), { env: { BREVO_API_KEY: '', LEAD_RECIPIENTS: '' } });

    expect(response.status).toBe(500);
    expect(payload).toEqual({ ok: false, error: 'server' });
    expect(net.calls).toHaveLength(0);
  });
});

describe('optional channels', () => {
  it('still answers 200 when the webhook is down, after 3 signed attempts', async () => {
    const secret = 'whsec-for-tests';
    const { response, payload, net } = await post(makeSubmission(), {
      env: { WEBHOOK_URL, WEBHOOK_SECRET: secret },
      net: { webhook: () => json(500, {}) },
    });

    expect(response.status).toBe(200);
    expect(payload.ok).toBe(true);

    const attempts = net.to('webhook');
    expect(attempts).toHaveLength(3);
    expect(attempts.map((call) => call.headers.get('X-E3D-Attempt'))).toEqual(['1', '2', '3']);
    expect(new Set(attempts.map((call) => call.body)).size).toBe(1);

    // The receiver can verify the signature with the shared secret and the raw body.
    const expected = `sha256=${await hmacSha256Hex(secret, attempts[0]?.body ?? '')}`;
    for (const call of attempts) {
      expect(call.url).toBe(WEBHOOK_URL);
      expect(call.headers.get(WEBHOOK_SIGNATURE_HEADER)).toBe(expected);
    }
    expect(expected).not.toBe(`sha256=${await hmacSha256Hex('another-secret', attempts[0]?.body ?? '')}`);

    const sent = JSON.parse(attempts[0]?.body ?? '{}') as Record<string, any>;
    expect(sent.event).toBe('lead.created');
    expect(sent.reference).toBe(payload.ok ? payload.reference : '');
    expect(sent.lead.contact.email).toBe(PERSON.email);

    // The failure is reported to the business in the email itself.
    expect(net.to('brevo')).toHaveLength(1);
    const email = brevoBody(net.to('brevo')[0]);
    expect(email.textContent).toContain('Webhook\u00a0: ÉCHEC après 3\u00a0tentatives (code http-500)');
    expect(email.htmlContent).toContain('ÉCHEC après 3');
  });

  it('still answers 200 when the webhook hangs or the network fails', async () => {
    for (const webhook of [hang, () => Promise.reject(new TypeError('fetch failed'))]) {
      const { response, net } = await post(makeSubmission(), {
        env: { WEBHOOK_URL, WEBHOOK_SECRET: 'whsec-for-tests' },
        net: { webhook },
        context: { timeouts: { webhookMs: 15 } },
      });
      expect(response.status).toBe(200);
      expect(net.to('webhook')).toHaveLength(3);
    }
  });

  it('reports a successful webhook and Sheet in the email', async () => {
    const { response, net } = await post(makeSubmission(), {
      env: { WEBHOOK_URL, WEBHOOK_SECRET: 'whsec-for-tests', SHEET_URL },
    });

    expect(response.status).toBe(200);
    expect(net.to('webhook')).toHaveLength(1);
    expect(net.to('sheet')).toHaveLength(1);
    const text = brevoBody(net.to('brevo')[0]).textContent;
    expect(text).toContain('Webhook\u00a0: transmis (1\u00a0tentative)');
    expect(text).toContain('Google Sheet\u00a0: transmis (1\u00a0tentative)');
  });

  it('counts the Sheet as failed when Apps Script answers 200 with a login page', async () => {
    const { response, net } = await post(makeSubmission(), {
      env: { SHEET_URL },
      net: { sheet: () => new Response('<html>Sign in</html>', { status: 200, headers: { 'content-type': 'text/html' } }) },
    });

    expect(response.status).toBe(200);
    expect(brevoBody(net.to('brevo')[0]).textContent).toContain('Google Sheet\u00a0: ÉCHEC après 1\u00a0tentative (code bad-response)');
  });

  it('disables an unsigned webhook and says so, instead of sending it unsigned', async () => {
    const { response, net } = await post(makeSubmission(), { env: { WEBHOOK_URL } });

    expect(response.status).toBe(200);
    expect(net.to('webhook')).toHaveLength(0);
    expect(brevoBody(net.to('brevo')[0]).textContent).toContain('WEBHOOK_SECRET n’est pas défini');
  });

  it('sends the confirmation to the prospect only after the delivery, when the option is on', async () => {
    const off = await post(pageSubmission(), { env: { ASSETS: assetsServing(estimatorFile(announcing)) } });
    expect(off.net.to('brevo')).toHaveLength(1);

    const { response, net } = await post(pageSubmission(), { env: confirmationEnv() });
    expect(response.status).toBe(200);
    expect(net.to('brevo')).toHaveLength(2);
    const business = brevoBody(net.to('brevo')[0]);
    const confirmation = brevoBody(net.to('brevo')[1]);
    expect(business.to[0]?.email).toBe('contact@artisan-fictif.example');
    expect(confirmation.to).toEqual([{ email: PERSON.email }]);
    expect(confirmation.attachment).toBeUndefined();
    expect(confirmation.subject).toBe('Votre demande d’estimation · Pergolas Fictives & Fils');
    expect(confirmation.textContent).toContain('indicative et non contractuelle');
    expect(confirmation.textContent).not.toContain(PERSON.message);
    expect(confirmation.textContent).not.toContain(PERSON.firstName);
    expect(confirmation.textContent).not.toContain('Score');
    expect(confirmation.htmlContent).toContain(`href="${ORIGIN}/#e=`);
  });

  it('keeps the 200 when the confirmation fails, and hands it to waitUntil when available', async () => {
    let call = 0;
    const pending: Promise<unknown>[] = [];
    const { response, net } = await post(pageSubmission(), {
      env: confirmationEnv(),
      net: { brevo: () => (++call === 1 ? json(201, {}) : json(500, {})) },
      context: { waitUntil: (promise) => void pending.push(promise) },
    });

    expect(response.status).toBe(200);
    expect(pending).toHaveLength(1);
    await Promise.all(pending);
    expect(net.to('brevo')).toHaveLength(2);
  });

  it('sends no confirmation when the prospect left no email', async () => {
    const { net } = await post(pageSubmission({ ...pageLead(announcing), contact: { phone: PERSON.phone } }), {
      env: confirmationEnv(),
    });
    expect(net.to('brevo')).toHaveLength(1);
  });
});

describe('other channels', () => {
  it('delivers through Resend', async () => {
    const { response, net } = await post(makeSubmission(), {
      env: { LEAD_CHANNEL: 'resend', RESEND_API_KEY: 'resend-key-for-tests', LEAD_FROM: 'Estimateur <estimation@artisan-fictif.example>' },
    });

    expect(response.status).toBe(200);
    expect(net.to('brevo')).toHaveLength(0);
    expect(net.to('resend')).toHaveLength(1);
    const call = net.to('resend')[0];
    expect(call?.url).toBe('https://api.resend.com/emails');
    expect(call?.headers.get('authorization')).toBe('Bearer resend-key-for-tests');
    const body = JSON.parse(call?.body ?? '{}') as Record<string, any>;
    expect(body.from).toBe('"Estimateur" <estimation@artisan-fictif.example>');
    expect(body.to).toEqual(['contact@artisan-fictif.example', 'devis@artisan-fictif.example']);
    expect(body.reply_to).toBe(PERSON.email);
    expect(body.attachments[0].filename).toBe('lead.json');
    expect(JSON.parse(decodeBase64(body.attachments[0].content)).identity.firstName).toBe(PERSON.firstName);
  });

  it('answers 502 when Resend is down', async () => {
    const { response, payload } = await post(makeSubmission(), {
      env: { LEAD_CHANNEL: 'resend', RESEND_API_KEY: 'resend-key-for-tests' },
      net: { resend: () => json(500, {}) },
    });
    expect(response.status).toBe(502);
    expect(payload).toEqual({ ok: false, error: 'delivery-failed' });
  });

  it('delivers through the Cloudflare send_email binding, and answers 502 when it throws', async () => {
    const send = vi.fn(async (_message: unknown) => ({ messageId: 'fake' }));
    const ok = await post(makeSubmission(), { env: { LEAD_CHANNEL: 'cf-email', SEND_EMAIL: { send } } });
    expect(ok.response.status).toBe(200);
    expect(send).toHaveBeenCalledTimes(1);
    const message = send.mock.calls[0]?.[0] as Record<string, any>;
    expect(message.to).toEqual(['contact@artisan-fictif.example', 'devis@artisan-fictif.example']);
    expect(message.from).toEqual({ email: 'estimation@artisan-fictif.example', name: 'Pergolas Fictives & Fils' });
    expect(message.attachments[0]).toMatchObject({ filename: 'lead.json', type: 'application/json', disposition: 'attachment' });

    const failing = vi.fn(async () => {
      throw Object.assign(new Error(`recipient ${PERSON.email} not allowed`), { code: 'E_RECIPIENT_NOT_ALLOWED' });
    });
    const ko = await post(makeSubmission(), { env: { LEAD_CHANNEL: 'cf-email', SEND_EMAIL: { send: failing } } });
    expect(ko.response.status).toBe(502);
    expect(ko.payload).toEqual({ ok: false, error: 'delivery-failed' });
    expect(consoleOutput()).toContain('E_RECIPIENT_NOT_ALLOWED');
    expect(consoleOutput()).not.toContain(PERSON.email);
  });
});

describe('HTML injection', () => {
  it('escapes everything typed by the visitor in the HTML email', async () => {
    const lead = makeLead({
      identity: { firstName: '<script>alert("prenom")</script>', lastName: '<b>Nom</b>' },
      contact: {
        email: PERSON.email,
        phone: PERSON.phone,
        message: 'Bonjour <img src=x onerror="alert(1)"> & au revoir </td></tr><a href="https://phishing.example">clic</a>',
      },
    });
    lead.project.summary = [
      { label: 'Couleur <i>RAL</i>', value: '"><script>alert("recap")</script>' },
      { label: 'Option', value: "' onmouseover='alert(2)" },
    ];
    lead.estimate?.lines.push({ label: '<svg onload=alert(3)>', totalTTC: 10, vatRate: 0.2 });
    lead.score.reasons = ['<iframe src="https://phishing.example"></iframe>'];
    lead.warnings = ['<style>body{display:none}</style>'];
    lead.source.referrer = 'javascript:alert(4)//"><script>alert(5)</script>';
    lead.consents.recontact.text = 'J’accepte <u>tout</u>';
    lead.consents.recontact.version = 'v1<em>x</em>';
    lead.formVersion = 'pergola@<del>1</del>';
    lead.source.page = 'https://site-pirate.example/"><form action="https://phishing.example">';
    lead.source.utm = { utm_source: '<object data="x">', utm_campaign: '"><input autofocus onfocus=alert(6)>' };
    lead.estimate?.notices.push('<marquee>mention</marquee>');

    const { response, net } = await post(makeSubmission({ lead }), { env: { CONFIRMATION_TO_PROSPECT: 'true' } });
    expect(response.status).toBe(200);

    for (const call of net.to('brevo')) {
      const html = brevoBody(call).htmlContent;
      for (const tag of [
        '<script', '<img', '<svg', '<iframe', '<style>body', '<b>Nom', '<i>RAL', '<u>tout', '</td></tr><a',
        '<em>', '<del>', '<form', '<object', '<input', '<marquee',
      ]) {
        expect(html).not.toContain(tag);
      }
      // Structural check: only the tags of the template survive, with no event handler and no foreign link.
      const tags = html.match(/<[^>]*>/g) ?? [];
      for (const tag of tags) {
        expect(tag).toMatch(/^<\/?(?:!doctype|html|head|meta|title|body|div|p|span|h1|h2|table|tr|th|td|ul|li|a|br)\b/);
        expect(tag).not.toMatch(/\son[a-z]+\s*=/i);
      }
      const links = [...html.matchAll(/href="([^"]*)"/g)].map((match) => match[1] ?? '');
      for (const href of links) {
        expect(href).toMatch(/^(?:tel:\+33639980123|https:\/\/wa\.me\/33639980123\?text=|mailto:camille\.personnefictive@prospect\.example|https:\/\/estimation\.artisan-fictif\.example\/)/);
      }
    }

    const html = brevoBody(net.to('brevo')[0]).htmlContent;
    expect(html).toContain('href="tel:+33639980123"');
    // Nothing recomputed (no data of the estimator): no confirmation goes to the typed address.
    expect(net.to('brevo')).toHaveLength(1);
    expect(html).toContain('&lt;script&gt;alert(&quot;prenom&quot;)&lt;/script&gt;');
    expect(html).toContain('&lt;img src=x onerror=&quot;alert(1)&quot;&gt; &amp; au revoir');
    expect(html).toContain('&quot;&gt;&lt;script&gt;alert(&quot;recap&quot;)&lt;/script&gt;');
    expect(html).toContain('&#39; onmouseover=&#39;alert(2)');
    expect(html).toContain('&lt;svg onload=alert(3)&gt;');
    expect(html).toContain('&lt;b&gt;Nom&lt;/b&gt;');
    expect(html).toContain('Couleur &lt;i&gt;RAL&lt;/i&gt;');
    expect(html).toContain('&lt;iframe src=&quot;https://phishing.example&quot;&gt;&lt;/iframe&gt;');
    expect(html).toContain('&lt;style&gt;body{display:none}&lt;/style&gt;');
    expect(html).toContain('J’accepte &lt;u&gt;tout&lt;/u&gt;');
    expect(html).toContain('v1&lt;em&gt;x&lt;/em&gt;');
    expect(html).toContain('pergola@&lt;del&gt;1&lt;/del&gt;');
    expect(html).toContain('&quot;&gt;&lt;form action=&quot;https://phishing.example&quot;&gt;');
    expect(html).toContain('utm_source=&lt;object data=&quot;x&quot;&gt;');
    expect(html).toContain('&lt;marquee&gt;mention&lt;/marquee&gt;');
    expect(html).toContain('javascript:alert(4)//&quot;&gt;&lt;script&gt;alert(5)&lt;/script&gt;');
    expect(html).toContain('Pergolas Fictives &amp; Fils');
    // The plain-text part keeps the raw text: nothing interprets it.
    expect(brevoBody(net.to('brevo')[0]).textContent).toContain('<script>alert("prenom")</script>');
  });
});

describe('logs', () => {
  it('never writes personal data to the console, whatever the outcome', async () => {
    const env = { WEBHOOK_URL, WEBHOOK_SECRET: 'whsec-for-tests', SHEET_URL, ...confirmationEnv() };
    const scenarios: Promise<unknown>[] = [
      post(pageSubmission(), { env }),
      post(makeSubmission(), { env }),
      post(makeSubmission(), { env, net: { brevo: () => json(500, { message: `bad recipient ${PERSON.email}` }) } }),
      post(makeSubmission(), { env, net: { brevo: () => Promise.reject(new Error(`cannot reach ${PERSON.email}`)) } }),
      post(makeSubmission(), { env, net: { webhook: () => json(500, {}), sheet: () => json(500, {}) } }),
      post(makeSubmission(), { net: { turnstile: () => json(200, { success: false, 'error-codes': ['invalid-input-response'] }) } }),
      post(makeSubmission({ hp: PERSON.email })),
      post(makeSubmission({ elapsedMs: 10 })),
      post(makeSubmission({ lead: makeLead({ identity: { firstName: `${PERSON.firstName} ${'x'.repeat(100)}` } }) })),
      post(makeSubmission({ lead: makeLead({ contact: { email: `${PERSON.email} invalide`, phone: PERSON.phone } }) })),
      post(`{"lead": "${PERSON.email}`),
      post(makeSubmission(), { request: { origin: 'https://site-pirate.example' } }),
      post(makeSubmission(), { env: { LEAD_RECIPIENTS: 'not-an-address' } }),
    ];
    await Promise.all(scenarios);

    const output = consoleOutput();
    expect(output).not.toBe('');
    const forbidden = [
      PERSON.email,
      'personnefictive',
      PERSON.firstName,
      PERSON.lastName,
      PERSON.phone,
      PERSON.phone.replace(/\s/g, ''),
      PERSON.phoneE164,
      PERSON.phoneE164.slice(1),
      PERSON.message,
      'rappel souhaité',
      PERSON.ip,
      'contact@artisan-fictif.example',
      'brevo-key-for-tests',
      'whsec-for-tests',
      'ip-salt-for-tests',
    ];
    for (const value of forbidden) expect(output.toLowerCase()).not.toContain(value.toLowerCase());
  });

  it('logs the reference, a result code and the duration', async () => {
    const { payload } = await post(makeSubmission());
    const reference = payload.ok ? payload.reference : '';

    const lines = consoleOutput().split('\n').map((line) => JSON.parse(line) as Record<string, unknown>);
    expect(lines).toEqual([
      { evt: 'lead', ref: reference, code: 'ok', status: 200, ms: 0, channel: 'brevo', attachment: true, recomputed: false },
    ]);
    // With the data of the page, the line says the lead was recomputed: the check to make on a deployed project.
    consoleSpies.forEach((spy) => spy.mockClear());
    await post(pageSubmission(), { env: { ASSETS: assetsServing(estimatorFile(announcing)) } });
    expect(JSON.parse(consoleOutput())).toMatchObject({ code: 'ok', recomputed: true });
  });

  it('logs the failing field of an invalid payload, not its value', async () => {
    await post(makeSubmission({ lead: makeLead({ identity: { firstName: 'A'.repeat(81) } }) }));

    expect(JSON.parse(consoleOutput())).toEqual({
      evt: 'lead',
      ref: null,
      code: 'invalid-payload',
      status: 400,
      ms: 0,
      field: 'lead.identity.firstName',
      rule: 'too-long',
    });
  });
});
