/**
 * Prospect demonstrations at build time: the manifest is checked strictly, the configuration takes
 * from it the company name and two colours and nothing else, and the files of the site keep the page
 * out of search results without blocking robots, with no third party allowed.
 */
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { loadClientBuild, toPublicClient } from '../build/client';
import { loadProspectDemoBuild, parseEditor, parseProspectDemo, prospectDemoClient, ProspectDemoError } from '../build/prospect-demo';
import { appRoot } from '../e2e/helpers';
import { fictitiousManifest, PROSPECT_COMPANY, PROSPECT_TOKEN } from '../e2e/prospect-fixture';

const repoRoot = join(appRoot, '../..');
const COMPANY = PROSPECT_COMPANY;
const TOKEN = PROSPECT_TOKEN;

const sandbox = mkdtempSync(join(tmpdir(), 'e3d-prospect-'));
afterAll(() => rmSync(sandbox, { recursive: true, force: true }));

function manifestFile(manifest: Record<string, unknown>): string {
  const file = join(sandbox, `${Math.random().toString(36).slice(2)}.json`);
  writeFileSync(file, JSON.stringify(manifest));
  return file;
}

/** Paths of the leaves that differ between two JSON values. */
function differences(a: unknown, b: unknown, path = ''): string[] {
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null || Array.isArray(a) !== Array.isArray(b)) {
    return JSON.stringify(a) === JSON.stringify(b) ? [] : [path];
  }
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].flatMap((key) => differences((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key], path ? `${path}.${key}` : key));
}

describe('manifest of a prospect demonstration', () => {
  it('gives the token, the address and the trade of a valid manifest', () => {
    const demo = parseProspectDemo(fictitiousManifest());
    expect(demo).toMatchObject({ token: TOKEN, basePath: `/d/${TOKEN}/`, host: 'demos.exemple.example', trade: 'pergola', companyName: COMPANY, robots: 'noindex, nofollow' });
  });

  it('refuses any field it does not know, so that no other data of the company gets in', () => {
    const cases: [string, Record<string, unknown>][] = [
      ['site', { website: 'https://www.ferronnerie-temoin.example' }],
      ['email', { company: { name: COMPANY, email: 'contact@ferronnerie-temoin.example' } }],
      ['phone', { company: { name: COMPANY, phone: '01 99 00 12 34' } }],
      ['logo', { logo: { src: '/logo.svg' } }],
      ['colors', { colors: { primary: '#2d6a4f', accent: '#e9c46a', bg: '#000000' } }],
    ];
    for (const [label, override] of cases) expect(() => parseProspectDemo(fictitiousManifest(override)), label).toThrow(ProspectDemoError);
  });

  it('refuses an address, a label, a banner or dates that would not do their job', () => {
    const cases: [string, Record<string, unknown>][] = [
      ['http', { url: `http://demos.exemple.example/d/${TOKEN}` }],
      ['short token', { url: 'https://demos.exemple.example/d/abc' }],
      ['token alphabet', { url: 'https://demos.exemple.example/d/abcdefghijklmnopqrstuvwx' }],
      ['query', { url: `https://demos.exemple.example/d/${TOKEN}?utm_source=x` }],
      ['other path', { url: `https://demos.exemple.example/demo/${TOKEN}` }],
      ['trade', { trade: 'inexistant' }],
      ['label', { prices: { label: 'prix' } }],
      ['banner without the company', { banner: 'Maquette non contractuelle. Les montants affichés sont des prix d’exemple.' }],
      ['banner without the label', { banner: `Maquette non contractuelle, préparée sans lien avec ${COMPANY}.` }],
      ['indexed', { robots: { meta: 'index, follow', header: 'index, follow' } }],
      ['header differs', { robots: { meta: 'noindex', header: 'noindex, nofollow\nSet-Cookie: a=b' } }],
      ['dates', { expiresAt: '2026-12-01T09:00:00.000Z' }],
      ['date format', { expiresAt: '24/01/2027' }],
      ['hidden characters', { company: { name: 'Ferronnerie‮Fictive' } }],
      ['color', { colors: { primary: 'vert', accent: '#e9c46a' } }],
    ];
    for (const [label, override] of cases) expect(() => parseProspectDemo(fictitiousManifest(override)), label).toThrow(ProspectDemoError);
    expect(() => parseProspectDemo(null)).toThrow(ProspectDemoError);
    expect(() => parseEditor('Nom\u0000')).toThrow(ProspectDemoError);
    expect(parseEditor('  ')).toBeNull();
  });
});

describe('configuration of a prospect demonstration', () => {
  const demos = readdirSync(join(repoRoot, 'configs/clients')).filter((id) => id.startsWith('demo-'));

  it('changes in the demonstration of the trade only the name, the colours and what would speak for the company', () => {
    expect(demos.length).toBeGreaterThan(0);
    for (const id of demos) {
      const trade = id.slice('demo-'.length);
      const manifest = fictitiousManifest({ trade });
      const prospect = loadProspectDemoBuild(manifestFile(manifest), repoRoot);
      const reference = toPublicClient(loadClientBuild(id, repoRoot).publicClient);
      const changed = differences(reference, prospect.build.publicClient).filter((path) => !path.startsWith('brand.colors.') || /primary|accent/.test(path));
      const allowed = /^(?:brand\.(?:name|legalName|poweredBy|logo|fonts|colors\.primary|colors\.accent)|contact\.(?:phone|address|whatsapp)|booking|domain\.(?:host|embedOrigins)|flags\.showPriceBeforeContact|analytics)/;
      for (const path of changed) expect(path, `${id}: ${path}`).toMatch(allowed);
      const client = prospect.build.publicClient;
      expect(client.brand).toMatchObject({ name: COMPANY, legalName: COMPANY });
      expect(client.brand.logo).toBeUndefined();
      expect(client.contact).toEqual({ email: reference.contact.email });
      expect(client.domain).toEqual({ host: 'demos.exemple.example', embedOrigins: [] });
      expect(client.flags.showPriceBeforeContact).toBe(true);
      // The company name is in the brand and nowhere else of the configuration.
      const json = JSON.stringify(client);
      expect(json.split(COMPANY).length - 1, id).toBe(2);
      expect(prospect.build.turnstileSiteKey).toBe('');
      expect(prospect.build.page.title).toContain(COMPANY);
      expect(prospect.build.page.description).not.toContain(COMPANY);
    }
  });

  it('writes site files that keep the page out of search results, allow no third party, and serve every demonstration', () => {
    for (const id of demos) {
      const prospect = loadProspectDemoBuild(manifestFile(fictitiousManifest({ trade: id.slice('demo-'.length) })), repoRoot);
      const { headers, robots, notFound } = prospect.site;
      expect(headers.startsWith('/*\n'), id).toBe(true);
      expect(headers).toContain('\n  X-Robots-Tag: noindex, nofollow\n');
      expect(headers).toContain("script-src 'self';");
      // No geocoding either, even for the property form: its address field stays a plain input.
      expect(headers).toContain("connect-src 'self';");
      expect(headers).toContain("frame-src 'none';");
      expect(headers).toContain("frame-ancestors 'self'");
      expect(headers).not.toMatch(/https?:\/\//);
      expect(headers).toContain('/d/:token/assets/*\n  Cache-Control: public, max-age=31536000, immutable');
      expect(headers).not.toContain('embed.js');
      // A blocked page could not tell robots not to index it.
      expect(robots).toBe('User-agent: *\nAllow: /\n');
      expect(notFound).toContain('<meta name="robots" content="noindex, nofollow" />');
      expect(notFound).not.toMatch(/<script|<link|<style|https?:/);
    }
  });

  it('refuses a manifest that does not validate, before anything is built', () => {
    expect(() => loadProspectDemoBuild(manifestFile(fictitiousManifest({ logo: { src: '/logo.svg' } })), repoRoot)).toThrow(/logo/);
    expect(() => loadProspectDemoBuild(join(sandbox, 'absent.json'), repoRoot)).toThrow(/illisible/);
    expect(readFileSync(manifestFile(fictitiousManifest()), 'utf8')).toContain(COMPANY);
  });

  it('keeps a configuration that cannot be read as such out of the build', () => {
    expect(() => prospectDemoClient({ brand: 'x' }, parseProspectDemo(fictitiousManifest()))).toThrow(ProspectDemoError);
  });
});
