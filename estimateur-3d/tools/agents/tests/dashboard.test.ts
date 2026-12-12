import { request } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium } from 'playwright';
import type { Dashboard } from '../src/dashboard/server';
import { DASHBOARD_TEST_PORT, startDashboard } from '../src/dashboard/server';
import type { TestEnv } from './helpers';
import { makeEnv, readyForCopy, runIn } from './helpers';

const PORT = DASHBOARD_TEST_PORT + Number(process.env.E3D_PORT_OFFSET ?? '0');
const XSS_NAME = '<img src=x onerror="window.__xss=1">ALU FICTIF';
const XSS_REPLY = '<script>window.__xss=2</script>Bonjour, une question.';

function raw(path: string, init: { method?: string; headers?: Record<string, string> } = {}): Promise<number> {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port: PORT, path, method: init.method ?? 'GET', headers: init.headers }, (res) => {
      res.resume();
      resolve(res.statusCode ?? 0);
    });
    req.on('error', reject);
    req.end(init.method === 'POST' ? '{}' : undefined);
  });
}

describe('local dashboard', () => {
  let env: TestEnv;
  let dashboard: Dashboard;

  beforeAll(async () => {
    env = makeEnv();
    await readyForCopy(env);
    await runIn(env, 'copy');
    env.db.run(`UPDATE companies SET name = ? WHERE name = 'ALU FICTIF LYONNAIS'`, [XSS_NAME]);
    const company = env.db.get<{ id: number }>('SELECT id FROM companies WHERE name = ?', [XSS_NAME])?.id;
    env.db.run(
      `INSERT INTO replies (external_id, company_id, received_at, class, classified_by, excerpt, draft, status)
       VALUES ('evt-test', ?, '2026-12-10T10:00:00Z', 'question', 'llm', ?, ?, 'pending-approval')`,
      [company, XSS_REPLY, 'Bonjour,\n\nMerci pour votre message, je vous réponds très vite.'],
    );
    dashboard = await startDashboard({ port: PORT, mode: 'simulation', store: env.store, config: env.config, clock: env.clock });
  });

  afterAll(async () => {
    await dashboard?.close();
  });

  it('listens on 127.0.0.1 only and refuses another host name', async () => {
    expect(dashboard.url).toBe(`http://127.0.0.1:${PORT}/`);
    expect(await raw('/api/overview')).toBe(200);
    expect(await raw('/api/overview', { headers: { host: `attaquant.example:${PORT}` } })).toBe(403);
    expect(await raw('/', { headers: { host: `attaquant.example:${PORT}` } })).toBe(403);
  });

  it('refuses a change without the page token, from another origin, or without JSON', async () => {
    const path = '/api/batches/2026-12-10-pac-site/approve';
    expect(await raw(path, { method: 'POST', headers: { 'content-type': 'application/json' } })).toBe(403);
    expect(await raw(path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-e3d-token': dashboard.token, origin: 'http://attaquant.example' } })).toBe(403);
    expect(await raw(path, { method: 'POST', headers: { 'content-type': 'text/plain', 'x-e3d-token': dashboard.token } })).toBe(415);
    expect(env.db.get<{ status: string }>(`SELECT status FROM campaigns WHERE id = '2026-12-10-pac-site'`)?.status).toBe('draft');
  });

  it('never serves the data folder', async () => {
    expect(await raw(`/@fs${env.store.databaseFile}`)).not.toBe(200);
    expect(await raw('/../../data/simulation/e3d.sqlite')).not.toBe(200);
  });

  it('shows data as text and approves a batch from the page', async () => {
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage();
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      await page.goto(dashboard.url);
      await page.waitForSelector('body[data-ready="true"]');
      expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
      expect(await page.locator('img').count()).toBe(0);
      expect(await page.locator('script:not([src])').count()).toBe(0);
      expect(await page.getByText(XSS_NAME, { exact: false }).count()).toBeGreaterThan(0);
      expect(await page.getByText(XSS_REPLY).count()).toBe(1);
      await page.locator('article[data-batch="2026-12-10-pergola-site"] button', { hasText: 'Approuver le lot' }).click();
      await page.waitForSelector('article[data-batch="2026-12-10-pergola-site"]', { state: 'detached' });
      expect(env.db.get<{ status: string }>(`SELECT status FROM campaigns WHERE id = '2026-12-10-pergola-site'`)?.status).toBe('approved');
      await page.locator('article[data-reply] button', { hasText: 'Approuver le brouillon' }).click();
      await page.waitForSelector('article[data-reply]', { state: 'detached' });
      expect(env.db.get<{ status: string }>(`SELECT status FROM replies WHERE external_id = 'evt-test'`)?.status).toBe('approved');
      expect(errors).toEqual([]);
    } finally {
      await browser.close();
    }
  });
});
