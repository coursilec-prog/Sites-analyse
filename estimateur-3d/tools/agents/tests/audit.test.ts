import { describe, expect, it } from 'vitest';
import { FIT_WEIGHTS, fitScore } from '../src/audit/fit';
import { PALETTE_COLOR, extractPalette } from '../src/audit/palette';
import { FixturePageSpeed, pageSpeedRequest, parsePageSpeed } from '../src/audit/pagespeed';
import { auditSignals, detectCms } from '../src/audit/signals';
import { defaultAdapters } from '../src/adapters-default';
import { findJob } from '../src/jobs/index';
import { runJob } from '../src/runner';
import { fixtureText } from '../src/web/http';
import { parsePage } from '../src/web/html';
import type { TestEnv } from './helpers';
import { makeEnv } from './helpers';

const NETWORKS = ['Réseau Fictif Alu', 'Franchise Imaginaire Habitat'];

function site(host: string, page = 'index'): ReturnType<typeof parsePage> {
  return parsePage(fixtureText('web', host, `${page}.html`), `https://${host}/${page === 'index' ? '' : `${page}/`}`);
}

async function run(env: TestEnv, job: string, options: Record<string, unknown> = {}) {
  const definition = findJob(job);
  if (!definition) throw new Error(job);
  return runJob({ definition, mode: 'simulation', store: env.store, config: env.config, clock: env.clock, db: env.db, options, env: {}, log: () => {} });
}

describe('audit signals', () => {
  it('recognises the CMS from the generator or the page assets', () => {
    expect(detectCms([site('alu-fictif.example')])).toBe('WordPress');
    expect(detectCms([site('pergolas-exemple.example')])).toBe('Wix');
    expect(detectCms([site('stores-fictifs.example')])).toBe('Jimdo');
    expect(detectCms([site('pompes-fictives.example')])).toBe('Solocal');
    expect(detectCms([site('clima-fictive.example')])).toBe('Webflow');
    expect(detectCms([site('chaleur-douce.example')])).toBe('Shopify');
    expect(detectCms([parsePage('<p>Rien</p>', 'https://x.example/')])).toBeNull();
  });

  it('tells a price simulator from an aid simulator, in visible text only', () => {
    expect(auditSignals([site('chaleur-douce.example')], NETWORKS).simulator).toBe('price');
    expect(auditSignals([site('clima-fictive.example')], NETWORKS)).toMatchObject({ simulator: 'aid', franceRenov: true });
    expect(auditSignals([site('alu-fictif.example')], NETWORKS)).toMatchObject({ simulator: 'none', franceRenov: false, network: null });
  });

  it('finds a listed network and a franchise mention, not « en toute franchise »', () => {
    const page = (text: string) => parsePage(`<p>${text}</p>`, 'https://x.example/');
    expect(auditSignals([page('Membre du réseau Franchise Imaginaire Habitat')], NETWORKS).network).toBe('Franchise Imaginaire Habitat');
    expect(auditSignals([page('Votre artisan franchisé à Lyon')], NETWORKS).networkMention).toBe(true);
    expect(auditSignals([page('Nous vous répondons en toute franchise.')], NETWORKS).networkMention).toBe(false);
  });

  it('reads the brand colours of the site’s own CSS and nothing else', () => {
    const hostile = site('chaleur-douce.example');
    const palette = extractPalette(hostile.styles);
    expect(palette).toEqual(['#f4b400', '#1a5c3a']);
    expect(palette.every((color) => PALETTE_COLOR.test(color))).toBe(true);
    expect(extractPalette(site('alu-fictif.example').styles)).toEqual(['#1f4e79', '#e3a008']);
    expect(extractPalette(['a{color:red;background:url("#123456")} b{color:#12345g} c{--x:#fff;--y:rgb(300,0,0)}'])).toEqual([]);
  });
});

describe('PageSpeed adapter (never called)', () => {
  it('prepares a keyless mobile request and reads score and LCP', () => {
    const request = pageSpeedRequest('https://www.alu-fictif.example/');
    const url = new URL(request.url);
    expect(Object.fromEntries(url.searchParams)).toEqual({ url: 'https://www.alu-fictif.example/', strategy: 'mobile', category: 'performance' });
    expect(parsePageSpeed(JSON.parse(fixtureText('web', 'alu-fictif.example', '_pagespeed.json')))).toEqual({ performance: 38, lcpMs: 5200 });
    expect(() => parsePageSpeed({ lighthouseResult: {} })).toThrow(/inattendue/);
  });

  it('answers from fixtures in simulation and is not connected in live mode', async () => {
    expect(await new FixturePageSpeed().run('https://inconnu.example/')).toBeNull();
    const env = makeEnv();
    await expect(defaultAdapters('live', env.config, env.clock).pagespeed().run('https://www.alu-fictif.example/')).rejects.toThrow(/non branché/);
  });
});

describe('fit score', () => {
  const base = { cms: 'WordPress', simulator: 'none' as const, franceRenov: false, network: null, networkMention: false, reachable: true, speed: null, rge: false };

  it('excludes unreadable sites, listed networks and existing price simulators', () => {
    expect(fitScore({ ...base, reachable: false })).toMatchObject({ score: 0, excluded: true });
    expect(fitScore({ ...base, network: 'Réseau Fictif Alu' })).toMatchObject({ excluded: true, reasons: ['membre du réseau « Réseau Fictif Alu »'] });
    expect(fitScore({ ...base, simulator: 'price' })).toMatchObject({ excluded: true, reasons: ['simulateur de prix déjà en place'] });
  });

  it('adds explained points and stays within 0 to 100', () => {
    const fit = fitScore({ ...base, speed: { performance: 30, lcpMs: 6000 }, franceRenov: true, rge: true });
    expect(fit.score).toBe(FIT_WEIGHTS.base + FIT_WEIGHTS.noSimulator + FIT_WEIGHTS.slowMobile + FIT_WEIGHTS.embedFriendly + FIT_WEIGHTS.franceRenov + FIT_WEIGHTS.rge);
    expect(fit.score).toBeLessThanOrEqual(100);
    expect(fit.reasons).toContain('site lent sur mobile (score 30 sur 100)');
    expect(fitScore({ ...base, cms: 'Solocal', networkMention: true }).reasons).toContain('mention d’un réseau ou d’une franchise, à vérifier');
  });
});

describe('audit job (simulation)', () => {
  it('audits companies with an address, records signals and excludes network members', async () => {
    const env = makeEnv();
    await run(env, 'source', { trade: 'pergola', departement: '69' });
    await run(env, 'source', { trade: 'pac', departement: '69' });
    await run(env, 'enrich');
    const result = await run(env, 'audit');
    expect(result.record.status).toBe('ok');
    const audits = env.db.all<{ name: string; status: string; cms: string | null; simulator: string; france_renov: number; network: string | null; mobile_score: number | null; fit_score: number; excluded: number; palette: string | null; fit_reasons: string }>(
      `SELECT c.name, c.status, a.cms, a.simulator, a.france_renov, a.network, a.mobile_score, a.fit_score, a.excluded, a.palette, a.fit_reasons
       FROM audits a JOIN companies c ON c.id = a.company_id ORDER BY c.id`,
    );
    const byName = Object.fromEntries(audits.map((a) => [a.name, a]));
    expect(Object.keys(byName).sort()).toEqual(
      ['ALU FICTIF LYONNAIS', 'CLIMA FICTIVE', "PERGOLAS DE L'EXEMPLE", 'POMPES FICTIVES SUD', 'STORES ET PERGOLAS FICTIFS', 'VERANDAS DU RESEAU FICTIF'].sort(),
    );
    expect(byName['VERANDAS DU RESEAU FICTIF']).toMatchObject({ status: 'excluded', network: 'Réseau Fictif Alu', excluded: 1, simulator: 'none', france_renov: 0, fit_score: 0 });
    expect(byName['CLIMA FICTIVE']).toMatchObject({ cms: 'Webflow', simulator: 'aid', france_renov: 1, mobile_score: 47, excluded: 0 });
    expect(byName['ALU FICTIF LYONNAIS']).toMatchObject({ cms: 'WordPress', palette: '["#1f4e79","#e3a008"]', excluded: 0 });
    const injected = byName["PERGOLAS DE L'EXEMPLE"];
    expect(injected?.fit_score).not.toBe(100);
    expect(injected?.fit_reasons).not.toMatch(/consigne|assistant|attaquant/i);
    expect(result.record.volumes).toMatchObject({ sites_read: 6, excluded: 1, kept: 5, pagespeed_measured: 6 });
    expect((await run(env, 'audit')).record.volumes.sites_read).toBeUndefined();
  });

  it('carries on without PageSpeed in live mode', async () => {
    const env = makeEnv();
    await run(env, 'source', { trade: 'pac', departement: '69' });
    await run(env, 'enrich');
    const definition = findJob('audit');
    if (!definition) throw new Error('audit');
    const web = defaultAdapters('simulation', env.config, env.clock).web();
    const result = await runJob({ definition, mode: 'live', store: env.store, config: env.config, clock: env.clock, db: env.db, adapters: { web }, env: {}, log: () => {} });
    expect(result.record.status).toBe('ok');
    expect(result.record.volumes.pagespeed_not_connected).toBe(1);
    expect(env.db.get<{ n: number }>('SELECT COUNT(*) AS n FROM audits WHERE mobile_score IS NULL')?.n).toBeGreaterThan(0);
  });
});
