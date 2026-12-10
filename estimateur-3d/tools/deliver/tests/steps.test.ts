/**
 * Bench, log guards, inputs of the seven-day report and variants of the handover, on the
 * fictitious example and on a variant of it (webhook, Sheet, DNS at Cloudflare).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { AcceptanceFile } from '@e3d/core';
import { plainSpaces, typographyIssues } from '@e3d/legal';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { bench, currentAcceptance } from '../src/acceptance-step';
import { main } from '../src/cli';
import { loadClient } from '../src/client';
import { DeliverError, EXIT } from '../src/context';
import { appendJournal, assertNoSecretInArguments, readJournal } from '../src/journal';
import type { JournalEntry } from '../src/journal';
import { clientPaths, DELIVER_ROOT } from '../src/paths';
import { parsePerformance, parseStatistics } from '../src/report-step';
import { EXAMPLE_ID, NOW, printed, tempDir, testContext, writeQuestionnaire } from './helpers';

const work = tempDir('etapes');
const clients = join(work.dir, 'clients');
const paths = clientPaths(clients, EXAMPLE_ID);
const WAIVER = 'Devis de 2025, tarifs revus depuis : écart attendu';

beforeAll(async () => {
  const questionnaire = writeQuestionnaire(join(work.dir, 'reponses'));
  expect(await main(['config', '--client', EXAMPLE_ID, '--questionnaire', questionnaire], testContext(clients))).toBe(EXIT.ok);
});
afterAll(() => work.remove());

const quotes = (): AcceptanceFile => JSON.parse(readFileSync(paths.quotes, 'utf8')) as AcceptanceFile;
const client = () => loadClient(testContext(clients), EXAMPLE_ID);
const farFirst = (file: AcceptanceFile): AcceptanceFile => ({ ...file, quotes: file.quotes.map((quote, index) => (index === 0 ? { ...quote, totalTTC: quote.totalTTC * 1.5 } : quote)) });

describe('acceptance bench', () => {
  it('passes the example within ±15 %; made-up quotes count only for a fictitious client', () => {
    const result = bench(client(), quotes());
    expect(result.problems).toEqual([]);
    expect(result.maxDeviation).toBeLessThanOrEqual(0.15);
    expect(bench({ ...client(), fictitious: [] }, quotes()).problems).toEqual(['Devis fabriqués (synthetic: true) : ils ne valent pas calibrage pour un vrai client.']);
  });

  it('wants three quotes and refuses a deviation beyond the tolerance', () => {
    const file = quotes();
    expect(bench(client(), { ...file, quotes: file.quotes.slice(0, 2) }).problems).toEqual(['2 devis : 3 devis réels au moins sont attendus.']);
    const problems = bench(client(), farFirst(file)).problems.map(plainSpaces);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/^Devis « devis-1 » : écart de [−+]\d+,\d % \(calculé .* TTC, devis 19 560 € TTC\), au-delà de ±15 %\.$/);
  });

  it('stops the chain on a refusal, and lets it go on only with a recorded waiver', async () => {
    const file = quotes();
    writeFileSync(paths.quotes, JSON.stringify(farFirst(file), null, 2));
    const refused = testContext(clients);
    expect(await main(['acceptation', '--client', EXAMPLE_ID], refused)).toBe(EXIT.refused);
    expect(printed(refused)).toMatch(/une dérogation explicite est consignée : --derogation "<motif>" --par "<nom>"/);
    expect(readJournal(paths).at(-1)).toMatchObject({ step: 'acceptation', outcome: 'refus' });
    expect(currentAcceptance(client())).toBeNull();
    const build = testContext(clients);
    expect(await main(['build', '--client', EXAMPLE_ID], build)).toBe(EXIT.refused);
    expect(printed(build)).toMatch(/Pas de banc d'acceptation valable/);

    for (const waiver of [['--derogation', 'court', '--par', 'Responsable fictif'], ['--derogation', WAIVER]]) {
      expect(await main(['acceptation', '--client', EXAMPLE_ID, ...waiver], testContext(clients))).toBe(EXIT.input);
    }
    expect(await main(['acceptation', '--client', EXAMPLE_ID, '--derogation', WAIVER, '--par', 'Responsable fictif'], testContext(clients))).toBe(EXIT.ok);
    expect(readJournal(paths).at(-1)).toMatchObject({ outcome: 'derogation', derogation: { reason: WAIVER, by: 'Responsable fictif' } });
    expect(currentAcceptance(client())).toMatchObject({ outcome: 'derogation' });
    // Other quotes: the waiver no longer covers them.
    writeFileSync(paths.quotes, JSON.stringify(file, null, 2));
    expect(currentAcceptance(client())).toBeNull();
  });

  it('on real quotes, marks as calibrated the client prices they read, and those only', async () => {
    writeFileSync(paths.quotes, JSON.stringify({ ...quotes(), synthetic: false }, null, 2));
    expect(await main(['acceptation', '--client', EXAMPLE_ID], testContext(clients))).toBe(EXIT.ok);
    const entry = readJournal(paths).at(-1) as JournalEntry;
    const keys = entry.data?.calibratedKeys as string[];
    expect(keys).toEqual(expect.arrayContaining(['base.bioclimatique.confort', 'base.bioclimatique.premium', 'base.alu-toit-fixe.essentiel']));
    expect(keys).not.toContain('base.bioclimatique.essentiel');
    expect(keys).not.toContain('option.capteurs-pluie-vent');
    const grid = client().config.grid;
    expect(grid['base.bioclimatique.confort']?.calibrated).toBe(true);
    expect(grid['base.bioclimatique.confort']?.source.label).toMatch(/vérifié au banc d'acceptation du 10\/12\/2026 sur 3 devis réels$/);
    expect(grid['base.bioclimatique.essentiel']?.calibrated).toBe(false);
    expect(currentAcceptance(client())).toMatchObject({ outcome: 'ok' });
  });
});

describe('secrets never in the arguments nor in the log', () => {
  it('refuses options named like a secret and values that look like a key', () => {
    for (const argv of [['--token', 'x'], ['--api-key=x'], ['--cle', 'x'], ['--mot-de-passe', 'x'], ['--client', `xkeysib-${'0'.repeat(64)}`], ['--par', `Ab1${'xY9'.repeat(11)}`]]) {
      expect(() => assertNoSecretInArguments(argv), argv.join(' ')).toThrow(DeliverError);
    }
    expect(() => assertNoSecretInArguments(['--client', EXAMPLE_ID, '--date', '2026-12-14', '--par', 'Responsable fictif'])).not.toThrow();
  });

  it('refuses a log line that holds a key, keeps the hashes', () => {
    const other = clientPaths(clients, 'journal-seul');
    const entry: JournalEntry = { at: NOW.toISOString(), step: 'build', command: 'pnpm deliver build --client journal-seul', outcome: 'ok', summary: 'Livrable.', data: { livrableSha256: 'a'.repeat(64) } };
    appendJournal(other, entry);
    expect(() => appendJournal(other, { ...entry, summary: `Clé ${'Ab1'.repeat(12)}` })).toThrow(/ressemble à un secret/);
    expect(readJournal(other)).toHaveLength(1);
  });
});

describe('inputs of the seven-day report', () => {
  it('reads a CSV or a JSON export and adds nothing', () => {
    const csv = parseStatistics(readFileSync(join(DELIVER_ROOT, 'examples/statistiques.example.csv'), 'utf8'), 'statistiques.example.csv');
    expect(csv).toEqual({ source: 'statistiques.example.csv', from: '2026-12-15', to: '2026-12-21', visits: 248, pageViews: 564 });
    const json = parseStatistics(JSON.stringify({ source: 'Export fictif', days: [{ date: '2026-12-16', visits: 10 }, { date: '2026-12-15', visits: 5 }] }), 'stats.json');
    expect(json).toEqual({ source: 'Export fictif', from: '2026-12-15', to: '2026-12-16', visits: 15, pageViews: null });
    expect(() => parseStatistics('date;visites\n2026-12-15;douze\n', 'x.csv')).toThrow(/nombre entier positif/);
    expect(() => parseStatistics('date;sessions\n2026-12-15;12\n', 'x.csv')).toThrow(/aucune colonne/);
  });

  it('reads Lighthouse and PageSpeed Insights; INP only from the field data', () => {
    const lighthouse = {
      finalDisplayedUrl: 'https://www.atelier-fictif.example/',
      fetchTime: '2026-12-21T09:00:00.000Z',
      categories: { performance: { score: 0.87 } },
      audits: { 'largest-contentful-paint': { numericValue: 2310.5 }, 'cumulative-layout-shift': { numericValue: 0.02 }, 'total-blocking-time': { numericValue: 150 } },
    };
    expect(parsePerformance(lighthouse, 'lh.json')).toEqual({ source: 'Lighthouse', url: 'https://www.atelier-fictif.example/', measuredAt: '2026-12-21T09:00:00.000Z', score: 87, lcpMs: 2310.5, cls: 0.02, tbtMs: 150, inpMs: null });
    const psi = { id: 'https://www.atelier-fictif.example/', lighthouseResult: lighthouse, loadingExperience: { metrics: { INTERACTION_TO_NEXT_PAINT: { percentile: 180 } } } };
    expect(parsePerformance(psi, 'psi.json')).toMatchObject({ source: 'PageSpeed Insights', score: 87, inpMs: 180 });
    expect(() => parsePerformance({ score: 1 }, 'x.json')).toThrow(/ni rapport Lighthouse/);
  });

  it('without any input: empty cells, every missing input named, no rate computed', async () => {
    const ctx = testContext(clients);
    expect(await main(['bilan', '--client', EXAMPLE_ID, '--date', '2026-12-22'], ctx)).toBe(EXIT.ok);
    const out = printed(ctx);
    for (const row of ['Mise en ligne : —', 'Visites : —', 'Demandes reçues : —', 'Demandes par visite : —', 'LCP : —', 'INP (visiteurs réels) : —']) expect(out).toContain(row);
    expect(out.match(/^absent : /gm)).toHaveLength(4);
    expect(readJournal(paths).at(-1)).toMatchObject({ step: 'bilan', data: { visits: null, leads: null, missing: 4 } });
    const leadsOnly = testContext(clients);
    expect(await main(['bilan', '--client', EXAMPLE_ID, '--demandes', '3', '--date', '2026-12-22'], leadsOnly)).toBe(EXIT.ok);
    expect(printed(leadsOnly)).toContain('Demandes par visite : —');
    expect(await main(['bilan', '--client', EXAMPLE_ID, '--demandes', 'trois'], testContext(clients))).toBe(EXIT.input);
  });
});

describe('variant: webhook, Sheet, DNS at Cloudflare, confirmation to the visitor', () => {
  const variant = 'atelier-fictif-variante';

  beforeAll(async () => {
    const questionnaire = writeQuestionnaire(
      join(work.dir, 'variante'),
      (q) => {
        q.clientId = variant;
        q.estimator.dnsProvider = 'Cloudflare';
        q.leads.webhook = { url: 'https://crm.atelier-fictif.example/webhook/e3d', tool: 'CRM fictif' };
        q.leads.sheet = { url: 'https://script.google.example/macros/s/fictif/exec' };
        q.company.vatNumber = 'FR00 000000000 (fictif)';
        q.leads.confirmationToProspect = true;
      },
    );
    expect(await main(['config', '--client', variant, '--questionnaire', questionnaire], testContext(clients))).toBe(EXIT.ok);
  });

  it('guides the rate-limit rule, names the webhook tool, keeps the Sheet line, fills the known fields', async () => {
    const ctx = testContext(clients, { env: { E3D_EDITEUR_CONTACT: 'contact@editeur.example' } });
    expect(await main(['remise', '--client', variant, '--date', '2026-12-14', '--retrait-acces', '2026-12-21'], ctx)).toBe(EXIT.ok);
    const read = (name: string): string => readFileSync(join(clients, variant, 'remise', name), 'utf8');
    const sheet = read('fiche-de-remise.md');
    expect(sheet).toContain(' :');
    const plain = plainSpaces(sheet);
    expect(plain).toContain('Sécurité > WAF > Règles de limitation de débit > Créer une règle');
    expect(plain).toContain('« Chemin d’URI » égal à « /api/lead »');
    expect(plain).toContain('contact@editeur.example');
    const privacy = plainSpaces(read('politique-de-confidentialite.md'));
    expect(privacy).toContain('CRM fictif : outil qui reçoit une copie de chaque demande par webhook.');
    expect(privacy).not.toMatch(/\[À COMPLÉTER : (?:outil|feuille)/i);
    const notice = plainSpaces(read('mentions-legales.md'));
    expect(notice).toContain('FR00 000000000 (fictif)');
    const revocation = plainSpaces(read('revocation.md'));
    expect(revocation).toContain('À faire par le client le 21/12/2026 au plus tard');
    expect(revocation).toContain("Jeton d'API Cloudflare");
    const integration = plainSpaces(read('integration.md'));
    for (const cms of ['WordPress', 'Wix', 'Webflow', 'Shopify']) expect(integration).toContain(cms);
    expect(integration).toContain('https://estimation.atelier-fictif.example/embed.js');
    for (const name of ['fiche-de-remise.md', 'mentions-legales.md', 'politique-de-confidentialite.md', 'integration.md', 'revocation.md']) {
      expect(typographyIssues(read(name).replace(/```[\s\S]*?```/g, '')), name).toEqual([]);
    }
    // No address of the client in the log of the handover.
    const journal = readFileSync(join(clients, variant, 'journal.jsonl'), 'utf8');
    for (const value of ['crm.atelier-fictif.example', 'script.google.example', 'demandes@atelier-fictif.example']) expect(journal).not.toContain(value);
  });

  it('online acceptance run: refused before any request when the address or the options do not fit', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    try {
      const cases: [string, string[], RegExp][] = [
        [EXAMPLE_ID, [], /--local .* ou --url .* l’un des deux/],
        [EXAMPLE_ID, ['--local', '--url', 'https://estimation.atelier-fictif.example'], /l’un des deux/],
        [EXAMPLE_ID, ['--url', 'http://estimation.atelier-fictif.example'], /adresse https:\/\/ attendue/],
        [EXAMPLE_ID, ['--url', 'https://www.atelier-fictif.example'], /n'est ni l'hôte de l'estimateur/],
        [EXAMPLE_ID, ['--url', 'https://estimateur-atelier-fictif-pergolas.pages.dev', '--envoi-test'], /Envoi de test : seulement sur estimation\.atelier-fictif\.example/],
        [variant, ['--url', 'https://estimation.atelier-fictif.example', '--envoi-test'], /confirmation au visiteur est activée.*E3D_RECETTE_EMAIL/],
      ];
      for (const [id, options, message] of cases) {
        const ctx = testContext(clients);
        expect(await main(['recette', '--client', id, ...options], ctx), options.join(' ')).toBe(EXIT.input);
        expect(printed(ctx)).toMatch(message);
      }
      expect(fetchSpy).not.toHaveBeenCalled();
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('refuses a removal date before the handover and an invalid contact', async () => {
    expect(await main(['remise', '--client', variant, '--date', '2026-12-14', '--retrait-acces', '2026-12-13'], testContext(clients))).toBe(EXIT.input);
    expect(await main(['remise', '--client', variant, '--contact-editeur', 'pas-une-adresse'], testContext(clients))).toBe(EXIT.input);
  });
});
