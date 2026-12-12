import { describe, expect, it, vi } from 'vitest';
import {
  BrevoAdapter,
  brevoAttachmentName,
  buildSheetRow,
  CfEmailAdapter,
  type DeliveredLead,
  type LeadPackage,
  neutralizeCell,
  ResendAdapter,
  SheetsAdapter,
  signWebhookBody,
  WebhookAdapter,
} from '../src/index';
import { createFetchMock, hang, json, makeLead, PERSON, SHEET_URL, WEBHOOK_URL } from './fixtures';

const lead: DeliveredLead = {
  ...makeLead(),
  receipt: { reference: 'EST-261210-K7QX4M', receivedAt: '2026-12-10T14:32:05.000Z', ipHash: 'a'.repeat(64), ipHashMethod: 'test', recomputed: true },
};
const pkg: LeadPackage = {
  reference: lead.receipt.reference,
  lead,
  email: {
    from: { email: 'estimation@artisan-fictif.example' },
    to: ['contact@artisan-fictif.example'],
    subject: 'Sujet',
    text: 'Texte',
    html: '<p>Texte</p>',
    attachments: [{ filename: 'lead.json', contentType: 'application/json', content: '{"é":1}' }],
  },
};

describe('email adapters', () => {
  it('renames for Brevo the attachments whose extension it refuses', () => {
    expect(brevoAttachmentName('lead.json')).toBe('lead.json.txt');
    expect(brevoAttachmentName('devis.pdf')).toBe('devis.pdf');
    expect(brevoAttachmentName('LEAD.CSV')).toBe('LEAD.CSV');
    expect(brevoAttachmentName('sans-extension')).toBe('sans-extension.txt');
  });

  it('report a failure, never a success, when the package carries no email', async () => {
    const net = createFetchMock();
    const bare = { reference: pkg.reference, lead };
    for (const adapter of [new BrevoAdapter('k', { fetch: net.fetch }), new ResendAdapter('k', { fetch: net.fetch })]) {
      expect(await adapter.deliver(bare)).toEqual({ ok: false, code: 'no-email', attempts: 0 });
    }
    expect(net.calls).toHaveLength(0);
  });

  it('treat only a 2xx as delivered', async () => {
    for (const status of [200, 201, 202]) {
      const net = createFetchMock({ brevo: () => json(status, {}) });
      expect(await new BrevoAdapter('k', { fetch: net.fetch }).deliver(pkg)).toEqual({ ok: true, code: 'ok', attempts: 1 });
    }
    for (const status of [301, 400, 401, 429, 500, 503]) {
      const net = createFetchMock({ resend: () => json(status, {}) });
      expect(await new ResendAdapter('k', { fetch: net.fetch }).deliver(pkg)).toEqual({
        ok: false,
        code: `http-${status}`,
        attempts: 1,
      });
    }
  });

  it('never swallow an error: every adapter turns a failed call into a typed failure', async () => {
    const broken = [
      () => Promise.reject(new TypeError('fetch failed')),
      () => {
        throw new Error('synchronous failure');
      },
      () => json(500, { ok: true }),
    ];
    for (const responder of broken) {
      const net = createFetchMock({ brevo: responder, resend: responder, webhook: responder, sheet: responder });
      const adapters = [
        new BrevoAdapter('k', { fetch: net.fetch }),
        new ResendAdapter('k', { fetch: net.fetch }),
        new WebhookAdapter(WEBHOOK_URL, 'whsec', { fetch: net.fetch, retryDelaysMs: [1, 1] }),
        new SheetsAdapter(SHEET_URL, { fetch: net.fetch }),
        new CfEmailAdapter({ send: () => Promise.reject(new Error('binding failure')) }),
      ];
      for (const adapter of adapters) {
        const result = await adapter.deliver(pkg);
        expect(result.ok, adapter.name).toBe(false);
        expect(result.code, adapter.name).not.toBe('ok');
        expect(result.attempts, adapter.name).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it('give up on a hanging call after the timeout', async () => {
    const net = createFetchMock({ brevo: hang });
    const started = Date.now();
    const result = await new BrevoAdapter('k', { fetch: net.fetch, timeoutMs: 30 }).deliver(pkg);
    expect(result).toEqual({ ok: false, code: 'timeout', attempts: 1 });
    expect(Date.now() - started).toBeLessThan(1000);
    expect(net.to('brevo')[0]?.init.signal?.aborted).toBe(true);
  });

  it('CfEmailAdapter times out, and keeps only the documented error code', async () => {
    const never = new CfEmailAdapter({ send: () => new Promise(() => undefined) }, { timeoutMs: 20 });
    expect(await never.deliver(pkg)).toEqual({ ok: false, code: 'timeout', attempts: 1 });

    const odd = new CfEmailAdapter({
      send: async () => {
        throw Object.assign(new Error('boom'), { code: `mail to ${PERSON.email} failed` });
      },
    });
    expect(await odd.deliver(pkg)).toEqual({ ok: false, code: 'exception', attempts: 1 });
  });
});

describe('WebhookAdapter', () => {
  const options = { retryDelaysMs: [1, 1], timeoutMs: 50 };

  it('signs the exact body with HMAC SHA-256', async () => {
    const net = createFetchMock();
    const result = await new WebhookAdapter(WEBHOOK_URL, 'whsec', { ...options, fetch: net.fetch }).deliver(pkg);

    expect(result).toEqual({ ok: true, code: 'ok', attempts: 1 });
    const call = net.to('webhook')[0];
    expect(call?.headers.get('X-E3D-Signature')).toBe(await signWebhookBody('whsec', call?.body ?? ''));
    expect(call?.headers.get('X-E3D-Signature')).toMatch(/^sha256=[0-9a-f]{64}$/);
    expect(call?.headers.get('X-E3D-Reference')).toBe('EST-261210-K7QX4M');
    expect(call?.init.redirect).toBe('manual');
    // Known vector (RFC 4231, test case 2).
    expect(await signWebhookBody('Jefe', 'what do ya want for nothing?')).toBe(
      'sha256=5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843',
    );
  });

  it('retries twice with a wait, then succeeds on the third attempt', async () => {
    let call = 0;
    const sleep = vi.fn(async () => undefined);
    const net = createFetchMock({ webhook: () => (++call < 3 ? json(503, {}) : json(200, {})) });
    const adapter = new WebhookAdapter(WEBHOOK_URL, 'whsec', { fetch: net.fetch, retryDelaysMs: [250, 750], sleep });

    expect(await adapter.deliver(pkg)).toEqual({ ok: true, code: 'ok', attempts: 3 });
    expect(sleep.mock.calls).toEqual([[250], [750]]);
  });

  it('does not retry a permanent refusal, and never follows a redirect', async () => {
    for (const status of [400, 401, 404, 302]) {
      const net = createFetchMock({ webhook: () => new Response(null, { status, headers: { location: 'https://ailleurs.example/' } }) });
      const result = await new WebhookAdapter(WEBHOOK_URL, 'whsec', { ...options, fetch: net.fetch }).deliver(pkg);
      expect(result).toEqual({ ok: false, code: `http-${status}`, attempts: 1 });
    }
    for (const status of [408, 429, 500]) {
      const net = createFetchMock({ webhook: () => json(status, {}) });
      const result = await new WebhookAdapter(WEBHOOK_URL, 'whsec', { ...options, fetch: net.fetch }).deliver(pkg);
      expect(result).toEqual({ ok: false, code: `http-${status}`, attempts: 3 });
    }
  });
});

describe('SheetsAdapter', () => {
  it('posts one flat row and requires an explicit { ok: true }', async () => {
    const net = createFetchMock();
    expect(await new SheetsAdapter(SHEET_URL, { fetch: net.fetch }).deliver(pkg)).toEqual({ ok: true, code: 'ok', attempts: 1 });
    const sent = JSON.parse(net.to('sheet')[0]?.body ?? '{}') as { reference: string; row: Record<string, unknown> };
    expect(sent.reference).toBe('EST-261210-K7QX4M');
    expect(Object.keys(sent.row).slice(0, 5)).toEqual(['reference', 'receivedAt', 'trade', 'priority', 'score']);
    expect(sent.row.firstName).toBe(PERSON.firstName);
    expect(sent.row.estimateLowTTC).toBe(12350);

    for (const sheet of [() => json(200, { ok: false }), () => json(200, []), () => new Response('ok'), () => json(500, { ok: true })]) {
      const failing = createFetchMock({ sheet });
      expect((await new SheetsAdapter(SHEET_URL, { fetch: failing.fetch }).deliver(pkg)).ok).toBe(false);
    }
  });

  it('neutralizes the cells that Google Sheets would read as formulas', () => {
    expect(neutralizeCell('=IMPORTXML("https://pirate.example")')).toBe('\'=IMPORTXML("https://pirate.example")');
    expect(neutralizeCell('+33639980123')).toBe("'+33639980123");
    expect(neutralizeCell('-1+1')).toBe("'-1+1");
    expect(neutralizeCell('@SUM(A1)')).toBe("'@SUM(A1)");
    expect(neutralizeCell('Camille')).toBe('Camille');
    expect(neutralizeCell(42)).toBe(42);

    const row = buildSheetRow({ ...lead, contact: { phone: '+33639980123', message: '=1+1' } });
    expect(row.phone).toBe("'+33639980123");
    expect(row.message).toBe("'=1+1");
  });

  it('keeps the column order of existing sheets and adds new columns at the end', () => {
    expect(Object.keys(buildSheetRow(lead))).toEqual([
      'reference', 'receivedAt', 'trade', 'priority', 'score', 'firstName', 'lastName', 'phone', 'email', 'postcode',
      'inServiceArea', 'estimateLowTTC', 'estimateHighTTC', 'summary', 'message', 'consentRecontactAt', 'consentPhone',
      'consentNewsletter', 'ipHash', 'recomputed',
    ]);
    expect(buildSheetRow(lead).recomputed).toBe(lead.receipt.recomputed);
    expect(buildSheetRow({ ...lead, receipt: { ...lead.receipt, recomputed: false } }).recomputed).toBe(false);
  });
});
