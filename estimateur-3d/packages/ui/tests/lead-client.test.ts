import type { LeadSubmission } from '@e3d/core';
import { describe, expect, it } from 'vitest';
import { submitLead } from '../src/lead-client';

const submission = { lead: {}, turnstileToken: 'XXXX.DUMMY.TOKEN.XXXX', hp: '', elapsedMs: 4000 } as unknown as LeadSubmission;

function reply(status: number, body: string, contentType = 'application/json'): typeof fetch {
  return (async () => new Response(body, { status, headers: { 'Content-Type': contentType } })) as unknown as typeof fetch;
}

describe('submitLead', () => {
  it('posts the submission as JSON to /api/lead, without credentials', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const fake = (async (url: string, init: RequestInit) => {
      calls.push({ url, init });
      return new Response(JSON.stringify({ ok: true, reference: 'EST-261210-ABCDEF' }), { status: 200 });
    }) as unknown as typeof fetch;
    const outcome = await submitLead(submission, { fetch: fake });
    expect(outcome).toEqual({ ok: true, reference: 'EST-261210-ABCDEF' });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe('/api/lead');
    expect(calls[0]?.init.method).toBe('POST');
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual(submission);
    expect(new Headers(calls[0]?.init.headers).get('Content-Type')).toContain('application/json');
  });

  it('is a success only for a 2xx answer that says ok: true', async () => {
    expect(await submitLead(submission, { fetch: reply(200, '{"ok":true,"reference":"EST-261210-ABCDEF"}') })).toMatchObject({ ok: true });
    expect(await submitLead(submission, { fetch: reply(200, '{"ok":false,"error":"delivery-failed"}') })).toMatchObject({ ok: false });
    expect(await submitLead(submission, { fetch: reply(200, '{"ok":"true"}') })).toMatchObject({ ok: false, reason: 'bad-response' });
    expect(await submitLead(submission, { fetch: reply(200, '{}') })).toMatchObject({ ok: false, reason: 'bad-response' });
    expect(await submitLead(submission, { fetch: reply(200, '<html>ok</html>', 'text/html') })).toMatchObject({ ok: false, reason: 'bad-response' });
    expect(await submitLead(submission, { fetch: reply(200, '') })).toMatchObject({ ok: false, reason: 'bad-response' });
    expect(await submitLead(submission, { fetch: reply(204, '') }).catch(() => ({ ok: false }))).toMatchObject({ ok: false });
  });

  it('never trusts ok: true carried by an error status', async () => {
    for (const status of [400, 403, 404, 500, 502, 503]) {
      const outcome = await submitLead(submission, { fetch: reply(status, '{"ok":true,"reference":"EST-261210-ABCDEF"}') });
      expect(outcome.ok, String(status)).toBe(false);
    }
  });

  it('names the reason of a refusal', async () => {
    expect(await submitLead(submission, { fetch: reply(502, '{"ok":false,"error":"delivery-failed"}') })).toEqual({ ok: false, reason: 'delivery-failed', status: 502 });
    expect(await submitLead(submission, { fetch: reply(400, '{"ok":false,"error":"spam"}') })).toEqual({ ok: false, reason: 'spam', status: 400 });
    expect(await submitLead(submission, { fetch: reply(403, '{"ok":false,"error":"forbidden"}') })).toEqual({ ok: false, reason: 'forbidden', status: 403 });
    expect(await submitLead(submission, { fetch: reply(400, '{"ok":false,"error":"invalid"}') })).toEqual({ ok: false, reason: 'invalid', status: 400 });
    expect(await submitLead(submission, { fetch: reply(500, 'Internal error', 'text/plain') })).toEqual({ ok: false, reason: 'server', status: 500 });
    expect(await submitLead(submission, { fetch: reply(502, '{"ok":false,"error":"<script>"}') })).toEqual({ ok: false, reason: 'server', status: 502 });
  });

  it('keeps only a well-formed reference', async () => {
    const odd = await submitLead(submission, { fetch: reply(200, '{"ok":true,"reference":"<img src=x onerror=alert(1)>"}') });
    expect(odd).toEqual({ ok: true, reference: null });
    const missing = await submitLead(submission, { fetch: reply(200, '{"ok":true}') });
    expect(missing).toEqual({ ok: true, reference: null });
  });

  it('reports a network failure', async () => {
    const down = (async () => {
      throw new TypeError('Failed to fetch');
    }) as unknown as typeof fetch;
    expect(await submitLead(submission, { fetch: down })).toEqual({ ok: false, reason: 'network', status: null });
  });

  it('gives up after the timeout and aborts the request', async () => {
    let aborted = false;
    const hanging = ((_url: string, init: RequestInit) =>
      new Promise((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => {
          aborted = true;
          reject(new DOMException('aborted', 'AbortError'));
        });
      })) as unknown as typeof fetch;
    const outcome = await submitLead(submission, { fetch: hanging, timeoutMs: 40 });
    expect(outcome).toEqual({ ok: false, reason: 'timeout', status: null });
    expect(aborted).toBe(true);
  });
});
