/**
 * The dev server (`pnpm dev`, port 5331): the page renders, and `/api/lead` is simulated
 * locally with its three scenarios. Nothing is sent anywhere.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Browser } from 'playwright';
import { createServer } from 'vite';
import type { ViteDevServer } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PORT_OFFSET, appRoot, fillContact, launch, open, reachResult } from './helpers';

const DEV = `http://127.0.0.1:${5331 + PORT_OFFSET}`;
const example = readFileSync(join(appRoot, '../../packages/lead/examples/submission.example.json'), 'utf8');

let server: ViteDevServer;
let browser: Browser;

beforeAll(async () => {
  const previous = process.env.E3D_CLIENT;
  delete process.env.E3D_CLIENT;
  try {
    server = await createServer({ root: appRoot, configFile: join(appRoot, 'vite.config.ts'), logLevel: 'error' });
    await server.listen();
  } finally {
    if (previous !== undefined) process.env.E3D_CLIENT = previous;
  }
  browser = await launch();
});

afterAll(async () => {
  await browser?.close();
  await server?.close();
});

function post(body: string, page = '/'): Promise<Response> {
  return fetch(`${DEV}/api/lead`, { method: 'POST', headers: { 'Content-Type': 'application/json', Referer: `${DEV}${page}` }, body });
}

describe('dev server', () => {
  it('serves the default demonstration on the dev port', async () => {
    const html = await (await fetch(`${DEV}/`)).text();
    expect(html).toContain('<title>Pergola');
    expect(html).toContain('Entreprise Démo');
  });

  it('simulates /api/lead: success by default, 502 with ?lead=fail, delayed success with ?lead=slow', async () => {
    const ok = await post(example);
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ ok: true, reference: expect.stringMatching(/^EST-\d{6}-/) });

    const fail = await post(example, '/?lead=fail');
    expect(fail.status).toBe(502);
    expect(await fail.json()).toEqual({ ok: false, error: 'delivery-failed' });

    const started = Date.now();
    const slow = await post(example, '/?lead=slow');
    expect(slow.status).toBe(200);
    expect(Date.now() - started).toBeGreaterThanOrEqual(5000);

    expect((await post('{"pas": "une demande"}')).status).toBe(400);
    expect((await post('pas du json')).status).toBe(400);
    expect((await fetch(`${DEV}/api/lead`)).status).toBe(405);
  });

  it('runs the journey against the simulated endpoint, failure included', async () => {
    const failing = await open(browser, `${DEV}/?lead=fail`, { lead: undefined, passLead: true });
    try {
      await reachResult(failing.page);
      await fillContact(failing.page);
      await failing.page.click('[data-testid="lead-submit"]');
      await failing.page.waitForSelector('[data-testid="lead-failure"]', { timeout: 20_000 });
      expect(await failing.page.locator('[data-testid="lead-success"]').count()).toBe(0);
    } finally {
      await failing.context.close();
    }
    const passing = await open(browser, `${DEV}/`, { passLead: true });
    try {
      await reachResult(passing.page);
      await fillContact(passing.page);
      await passing.page.click('[data-testid="lead-submit"]');
      await passing.page.waitForSelector('[data-testid="lead-success"]', { timeout: 20_000 });
      expect(await passing.page.textContent('[data-testid="lead-reference"]')).toMatch(/^EST-\d{6}-[2-9A-HJKMNP-Z]{6}$/);
    } finally {
      await passing.context.close();
    }
  });
});
