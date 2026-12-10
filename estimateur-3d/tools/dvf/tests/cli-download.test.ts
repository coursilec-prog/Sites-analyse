import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { assertMarket, parseGroup, run } from '../src/cli';
import type { Io } from '../src/cli';
import { departmentCode, download, fileUrl, localPath, readMeta } from '../src/index';

const FIXTURE = join(import.meta.dirname, '../fixtures/dvf-69-echantillon.csv');

function io(cwd: string, fetchImpl?: typeof fetch): Io & { lines: string[] } {
  const lines: string[] = [];
  return { lines, log: (line) => lines.push(line), cwd, today: () => '2026-12-10', ...(fetchImpl ? { fetchImpl } : {}) };
}

function stubFetch(body: Uint8Array, status = 200): { fetchImpl: typeof fetch; calls: string[] } {
  const calls: string[] = [];
  const fetchImpl = (async (url: string | URL | Request) => {
    calls.push(String(url));
    return new Response(status === 200 ? new Blob([new Uint8Array(body)]).stream() : null, {
      status,
      headers: { 'last-modified': 'Mon, 18 May 2026 13:14:14 GMT' },
    });
  }) as typeof fetch;
  return { fetchImpl, calls };
}

describe('téléchargement', () => {
  it('normalise les codes département et refuse ceux absents de DVF', () => {
    expect(departmentCode('1')).toBe('01');
    expect(departmentCode('2a')).toBe('2A');
    expect(departmentCode('974')).toBe('974');
    expect(() => departmentCode('57')).toThrow(/Moselle/);
    expect(() => departmentCode('67')).toThrow(/absent/);
    expect(() => departmentCode('976')).toThrow(/Mayotte/);
    expect(() => departmentCode('20')).toThrow(/invalide/);
    expect(() => departmentCode('96')).toThrow(/invalide/);
  });

  it("construit l'adresse du fichier publié", () => {
    expect(fileUrl(2025, '69')).toBe('https://files.data.gouv.fr/geo-dvf/latest/csv/2025/departements/69.csv.gz');
  });

  it('écrit le fichier et sa date de mise à jour, sans retélécharger ensuite', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dvf-'));
    const body = gzipSync(readFileSync(FIXTURE));
    const { fetchImpl, calls } = stubFetch(body);
    const first = await download({ years: [2025], departments: ['69'], dir, fetchImpl, now: () => new Date('2026-12-10T10:00:00Z') });
    expect(first[0]?.skipped).toBe(false);
    const file = localPath(dir, 2025, '69');
    expect(readFileSync(file)).toEqual(body);
    expect(await readMeta(file)).toEqual({
      url: fileUrl(2025, '69'),
      lastModified: '2026-05-18',
      bytes: body.length,
      downloadedAt: '2026-12-10T10:00:00.000Z',
    });
    const second = await download({ years: [2025], departments: ['69'], dir, fetchImpl });
    expect(second[0]?.skipped).toBe(true);
    await download({ years: [2025], departments: ['69'], dir, fetchImpl, force: true });
    expect(calls).toHaveLength(2);
  });

  it('signale un refus du serveur', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dvf-'));
    const { fetchImpl } = stubFetch(new Uint8Array(), 404);
    await expect(download({ years: [2025], departments: ['69'], dir, fetchImpl })).rejects.toThrow(/404/);
    expect(existsSync(localPath(dir, 2025, '69'))).toBe(false);
  });
});

describe('ligne de commande', () => {
  function rawDir(withMeta: boolean): string {
    const dir = mkdtempSync(join(tmpdir(), 'dvf-'));
    mkdirSync(join(dir, '2025'));
    const file = localPath(dir, 2025, '69');
    writeFileSync(file, gzipSync(readFileSync(FIXTURE)));
    if (withMeta) {
      writeFileSync(`${file}.meta.json`, JSON.stringify({ url: fileUrl(2025, '69'), lastModified: '2026-05-18', bytes: 1, downloadedAt: 'x' }));
    }
    return dir;
  }

  it('agrège vers un fichier, date des fichiers comprise', async () => {
    const dir = rawDir(true);
    const out = io(dir);
    const code = await run(['agreger', '--departements', '69', '--annees', '2025', '--dossier', '.', '--sortie', 'marche.json'], out);
    expect(code).toBe(0);
    const market = assertMarket(JSON.parse(readFileSync(join(dir, 'marche.json'), 'utf8')));
    expect(market.source.updatedAt).toBe('2026-05-18');
    expect(market.generatedAt).toBe('2026-12-10');
    expect(market.sectors.map((sector) => sector.id)).toEqual(['69001', '69130']);
    expect(out.lines.join('\n')).toMatch(/49 mutations, 35 ventes retenues/);
    expect(out.lines.join('\n')).toMatch(/1 atypiques écartées/);
  });

  it("écrit le marché dans la config d'un client", async () => {
    const dir = rawDir(false);
    writeFileSync(join(dir, 'config.json'), JSON.stringify({ clientId: 'agence-test', grid: {} }));
    const out = io(dir);
    const args = ['agreger', '--departements', '69', '--annees', '2025', '--dossier', '.', '--client', 'config.json'];
    expect(await run(args, out)).toBe(1);
    expect(out.lines.at(-1)).toMatch(/--maj/);
    expect(await run([...args, '--maj', '2026-05-18', '--codes-postaux', '69001,69130'], out)).toBe(0);
    const config = JSON.parse(readFileSync(join(dir, 'config.json'), 'utf8'));
    expect(config.clientId).toBe('agence-test');
    expect(config.market.sectors).toHaveLength(2);
  });

  it('télécharge par la commande', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'dvf-'));
    const { fetchImpl, calls } = stubFetch(gzipSync(readFileSync(FIXTURE)));
    const out = io(dir, fetchImpl);
    expect(await run(['telecharger', '--departements', '69', '--annees', '2024,2025', '--dossier', 'brut'], out)).toBe(0);
    expect(calls).toEqual([fileUrl(2024, '69'), fileUrl(2025, '69')]);
    expect(existsSync(localPath(join(dir, 'brut'), 2024, '69'))).toBe(true);
  });

  it('explique les erreurs de saisie', async () => {
    const out = io(tmpdir());
    expect(await run([], out)).toBe(0);
    expect(await run(['inconnue'], out)).toBe(2);
    expect(await run(['agreger', '--departements', '69', '--annees', '2025'], out)).toBe(1);
    expect(out.lines.at(-1)).toMatch(/--sortie ou --client/);
    expect(await run(['telecharger', '--departements', '57', '--annees', '2025'], out)).toBe(1);
    expect(await run(['telecharger', '--departements', '69', '--annees', 'demain'], out)).toBe(1);
    expect(await run(['agreger', '--option-inconnue'], out)).toBe(1);
    expect(parseGroup('rive-gauche|Rive gauche|69003, 69007')).toEqual({
      id: 'rive-gauche',
      label: 'Rive gauche',
      postcodes: ['69003', '69007'],
    });
    expect(() => parseGroup('Rive Gauche|x|69003')).toThrow(/kebab-case/);
    expect(() => parseGroup('rg|Rive gauche|6900')).toThrow(/5 chiffres/);
  });

  it('refuse un agrégat qui contiendrait un secteur sous le seuil', () => {
    const market = {
      source: { label: 'DVF', url: 'https://example.test', license: 'Licence Ouverte 2.0', updatedAt: '2026-05-18' },
      period: { from: '2024-01-01', to: '2025-12-31' },
      generatedAt: '2026-12-10',
      minSales: 10,
      models: {},
      sectors: [
        {
          id: '69001',
          label: 'Lyon 1er',
          postcodes: ['69001'],
          appartement: {
            sales: 3,
            perSqm: { p25: 1, p50: 2, p75: 3 },
            adjustedPerSqm: { p25: 1, p50: 2, p75: 3 },
            reference: { surface: 50 },
          },
        },
      ],
    };
    expect(() => assertMarket(market)).toThrow(/sous le seuil/);
    expect(() => assertMarket({ ...market, minSales: 5 })).toThrow(/Agrégat invalide/);
  });
});
