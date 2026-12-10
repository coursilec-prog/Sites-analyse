import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { validateClientConfig, validateTemplate } from '@e3d/core';
import type { ClientConfig } from '@e3d/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { main } from '../src/cli';
import { EXIT } from '../src/context';
import { QUESTION_HELP } from '../src/questionnaire';
import { plainSpaces } from '@e3d/legal';
import { EXAMPLE_ID, journalText, printed, tempDir, testContext, writeQuestionnaire } from './helpers';

const work = tempDir('config');
const clients = join(work.dir, 'clients');
const answers = join(work.dir, 'reponses');

afterAll(() => work.remove());

async function config(edit: Parameters<typeof writeQuestionnaire>[1], name: string): Promise<{ code: number; text: string }> {
  const ctx = testContext(clients);
  const path = writeQuestionnaire(answers, edit, `${name}.json`);
  const code = await main(['config', '--client', EXAMPLE_ID, '--questionnaire', path], ctx);
  return { code, text: printed(ctx) };
}

describe('config from the questionnaire', () => {
  let generated: ClientConfig;

  beforeAll(async () => {
    const { code, text } = await config(() => undefined, 'exemple');
    expect(code, text).toBe(EXIT.ok);
    generated = JSON.parse(readFileSync(join(clients, EXAMPLE_ID, 'configs/clients', EXAMPLE_ID, 'config.json'), 'utf8')) as ClientConfig;
  });

  it('writes a configuration that validateClientConfig accepts', () => {
    const template = validateTemplate(JSON.parse(readFileSync(join(clients, EXAMPLE_ID, 'configs/templates/pergola.json'), 'utf8')));
    expect(template.ok).toBe(true);
    if (!template.ok) return;
    const checked = validateClientConfig(generated, { template: template.value, today: '2026-12-10' });
    expect(checked.ok, JSON.stringify(checked)).toBe(true);
  });

  it('takes the prices of the client with a source and a date, never calibrated, and leaves the others to the template', () => {
    expect(generated.grid['base.bioclimatique.confort']).toMatchObject({ value: 690, unit: '€/m²', calibrated: false, source: { date: '2026-12-01' } });
    expect(generated.grid['base.bioclimatique.confort']?.source.label).toContain('prix HT communiqué par l’entreprise');
    expect(generated.grid['option.capteurs-pluie-vent']).toMatchObject({ value: 0, calibrated: false });
    // Unanswered (null) or absent: not in the client grid, the template value applies.
    expect(generated.grid['base.alu-toit-fixe.confort']).toBeUndefined();
    expect(generated.grid['base.bois.premium']).toBeUndefined();
    const report = plainSpaces(readFileSync(join(clients, EXAMPLE_ID, 'rapports/config.md'), 'utf8'));
    expect(report).toMatch(/\| base\.alu-toit-fixe\.confort \| 345,45 €\/m² \| template \|/);
    expect(report).toContain('défaut du produit');
  });

  it('keeps the delivery settings the configuration has no field for, and the logo', () => {
    const settings = JSON.parse(readFileSync(join(clients, EXAMPLE_ID, 'livraison.json'), 'utf8')) as Record<string, unknown>;
    expect(settings).toMatchObject({ leadFrom: 'Atelier Fictif <estimation@atelier-fictif.example>', cms: 'wordpress', dnsProvider: 'OVH', fictitious: true });
    expect(existsSync(join(clients, EXAMPLE_ID, 'configs/clients', EXAMPLE_ID, 'public/logo.svg'))).toBe(true);
    expect(generated.brand.logo).toEqual({ src: '/logo.svg', alt: 'Atelier Fictif' });
    expect(generated.leads.confirmationToProspect).toBe(false);
  });

  it('logs the step without any address of the client', () => {
    const journal = journalText(clients);
    expect(journal).toContain('"step":"config"');
    expect(journal).not.toContain('demandes@atelier-fictif.example');
    expect(journal).not.toContain('01 99 00 12 34');
  });
});

describe('answers the product cannot honour', () => {
  const cases: [string, Parameters<typeof writeQuestionnaire>[1], RegExp][] = [
    ['missing sender', (q) => delete q.leads.sender, /réponse manquante : questionnaire\.leads\.sender/],
    ['unknown key', (q) => (q.company.siren = '000000000'), /clé inconnue/],
    ['unknown price key', (q) => (q.prices.items['poste.inconnu'] = { valueHT: 1 }), /poste inconnu du template/],
    ['wrong unit', (q) => (q.prices.items['option.led'].unit = '€/m²'), /compte ce poste en « € »/],
    ['personal data in a quote', (q) => (q.quotes.items[0].label = 'Chez M. Exemple, 01 99 00 56 78'), /anonymisés/],
    ['VAT exemption', (q) => (q.vat.regime = 'franchise'), /franchise en base/],
    ['apex domain', (q) => (q.estimator.host = 'atelier-fictif.example'), /domaine apex/],
    ['estimator on the website host', (q) => (q.estimator.host = 'www.atelier-fictif.example'), /adresse du site de l'entreprise/],
    ['Turnstile test key', (q) => (q.turnstileSiteKey = '1x00000000000000000000AA'), /clé de test/],
    ['local embed origin', (q) => (q.estimator.embedOrigins = ['http://localhost:5360']), /origine https:\/\/ attendue/],
    ['cf-email without Cloudflare DNS', (q) => (q.leads.channel = 'cf-email'), /DNS du domaine soit chez Cloudflare/],
    ['Resend without a verified domain', (q) => Object.assign(q.leads, { channel: 'resend', senderDomainAuthenticated: false, resendAccountEmail: 'compte@atelier-fictif.example' }), /Resend sans domaine vérifié/],
    ['every option of a required field removed', (q) => Object.assign(q.options, { 'gamme.essentiel': { offered: false }, 'gamme.confort': { offered: false }, 'gamme.premium': { offered: false } }), /toutes ses options seraient retirées/],
  ];
  for (const [name, edit, message] of cases) {
    it(`stops on ${name}, with the reason`, async () => {
      const { code, text } = await config(edit, name.replace(/\W+/g, '-'));
      expect(code).toBe(EXIT.input);
      expect(text).toMatch(message);
    });
  }

  it('warns, without stopping, when Brevo will rewrite the sender and when the confirmation is on', async () => {
    const { code, text } = await config((q) => Object.assign(q.leads, { senderDomainAuthenticated: false, confirmationToProspect: true }), 'avertissements');
    expect(code).toBe(EXIT.ok);
    expect(text).toMatch(/Brevo réécrit l'adresse d'expéditeur/);
    expect(text).toMatch(/Confirmation au visiteur activée/);
  });
});

describe('blank questionnaire', () => {
  it('lists every price of the template, asks the confirmation explicitly (no by default) and explains it', async () => {
    const ctx = testContext(clients);
    expect(await main(['questionnaire', '--client', 'atelier-vierge', '--metier', 'pergola'], ctx)).toBe(EXIT.ok);
    const blank = JSON.parse(readFileSync(join(clients, 'atelier-vierge/questionnaire.json'), 'utf8')) as Record<string, any>;
    expect(Object.keys(blank.prices.items)).toContain('base.bioclimatique.confort');
    expect(blank.leads.confirmationToProspect).toBe(false);
    expect(blank.aide['leads.confirmationToProspect']).toBe(QUESTION_HELP['leads.confirmationToProspect']);
    expect(blank.aide['leads.confirmationToProspect']).toMatch(/Non par défaut.*référence.*fourchette/s);
    expect(blank.aide['estimator.host']).toMatch(/Nom d'hôte exact/);
    // A second call does not overwrite the answers.
    expect(await main(['questionnaire', '--client', 'atelier-vierge', '--metier', 'pergola'], testContext(clients))).toBe(EXIT.input);
  });

  it('stops on an unknown trade or a missing option', async () => {
    const ctx = testContext(clients);
    expect(await main(['questionnaire', '--client', 'atelier-vierge', '--metier', 'plomberie', '--force'], ctx)).toBe(EXIT.input);
    expect(printed(ctx)).toMatch(/Métier « plomberie » inconnu/);
    expect(await main(['questionnaire', '--client', 'atelier-vierge'], ctx)).toBe(EXIT.input);
    expect(printed(ctx)).toMatch(/Option manquante : --metier/);
  });
});

describe('folder of the clients inside a git repository', () => {
  it('refuses to write anything there unless git ignores it', async () => {
    const repo = tempDir('git');
    try {
      execFileSync('git', ['init', '-q', repo.dir]);
      const inside = join(repo.dir, 'livraisons');
      const ctx = testContext(inside);
      expect(await main(['questionnaire', '--client', 'atelier-garde', '--metier', 'pergola'], ctx)).toBe(EXIT.input);
      expect(printed(ctx)).toMatch(/sans y être ignoré/);
      expect(existsSync(inside)).toBe(false);
      writeFileSync(join(repo.dir, '.gitignore'), '/livraisons/\n');
      expect(await main(['questionnaire', '--client', 'atelier-garde', '--metier', 'pergola'], testContext(inside))).toBe(EXIT.ok);
    } finally {
      repo.remove();
    }
  });
});
