import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { generatedConfigs } from '../scripts/templates/index';
import {
  ACCEPTANCE_MIN_QUOTES,
  clientConfigJsonSchema,
  computeEstimate,
  getDefaults,
  getTradeModule,
  listTradeModules,
  runAcceptance,
  validateClientConfig,
  validateTemplate,
  TRADE_IDS,
} from '../src/index';
import type { AcceptanceFile, AidTable, ClientConfig, TradeId, TradeTemplate } from '../src/index';
import { CONFIGS_DIR, TODAY, listClientSlugs, listTemplateIds, loadClient, loadTemplate, readJson } from './helpers';

const today = { today: TODAY };
/**
 * Un métier du schéma encore sans module de prix ; une fois les quinze livrés, un identifiant hors
 * schéma, que la validation refuse aussi en le nommant.
 */
const unregistered = TRADE_IDS.find((id) => getTradeModule(id) === undefined) ?? ('metier-absent' as TradeId);
const errorsOf = (result: ReturnType<typeof validateTemplate> | ReturnType<typeof validateClientConfig>): string[] =>
  result.ok ? [] : result.issues.filter((issue) => issue.severity === 'error').map((issue) => `${issue.path} | ${issue.message}`);

describe('toutes les configs du dépôt', () => {
  it('contient les quatre métiers de la famille Extérieur', () => {
    expect(listTemplateIds()).toEqual(expect.arrayContaining(['carport', 'cloture', 'pergola', 'veranda']));
    expect(listClientSlugs()).toEqual(expect.arrayContaining(['demo-carport', 'demo-cloture', 'demo-pergola', 'demo-veranda']));
    expect(listTradeModules().map((module) => module.id)).toEqual(expect.arrayContaining(['pergola', 'carport', 'veranda', 'cloture']));
  });

  it('ne laisse passer aucune note de travail dans les textes (sources affichées aux visiteurs)', () => {
    // Marqueur « (J) » des décisions de développement, renvoi au cahier des charges : réservés au code.
    const leaks: string[] = [];
    const walk = (value: unknown, path: string): void => {
      if (typeof value === 'string') {
        if (/\(J\)|\bbrief\b/i.test(value)) leaks.push(`${path} : ${value}`);
      } else if (Array.isArray(value)) {
        value.forEach((item, index) => walk(item, `${path}[${index}]`));
      } else if (value !== null && typeof value === 'object') {
        for (const [key, item] of Object.entries(value)) walk(item, `${path}.${key}`);
      }
    };
    for (const id of listTemplateIds()) walk(loadTemplate(id), `templates/${id}`);
    for (const slug of listClientSlugs()) walk(loadClient(slug), `clients/${slug}`);
    expect(leaks).toEqual([]);
  });

  it.each(listTemplateIds())('template %s valide au schéma et aux contrôles croisés', (id) => {
    const result = validateTemplate(loadTemplate(id), today);
    expect(errorsOf(result)).toEqual([]);
    expect(result.ok).toBe(true);
    const template = loadTemplate(id);
    expect(template.legalFlags).toContain('estimation-indicative');
    expect(template.steps.some((step) => step.cta.replace(/ /g, ' ') === 'Voir mon prix')).toBe(true);
    expect(template.steps.every((step) => !/^suivant$/i.test(step.cta))).toBe(true);
    for (const [key, entry] of Object.entries(template.defaultGrid)) {
      expect(entry.source.label.length, key).toBeGreaterThan(0);
      expect(entry.source.date, key).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(entry.calibrated, key).toBe(false);
    }
  });

  it.each(listClientSlugs())('config cliente %s valide, avec son template', (slug) => {
    const config = loadClient(slug);
    const template = loadTemplate(config.trade);
    const result = validateClientConfig(config, { ...today, template });
    expect(errorsOf(result)).toEqual([]);
    expect(result.ok && result.warnings).toEqual([]);
    expect(config.clientId).toBe(slug);
    // Le parcours par défaut se chiffre sans erreur. Une estimation immobilière n'a ni lignes ni total :
    // on lit la fourchette, pour le premier code postal couvert par les ventes de la config.
    const sample = config.market?.sectors[0]?.postcodes[0];
    const input = sample ? { ...getDefaults(template, config), cp: sample } : getDefaults(template, config);
    expect(computeEstimate(template, config, input, today).range.centralTTC).toBeGreaterThan(0);
  });

  it.each(listClientSlugs().filter((slug) => slug.startsWith('demo-')))('démo %s : entreprise fictive, sans secret', (slug) => {
    const config = loadClient(slug);
    expect(config.brand.name.replace(/ /g, ' ')).toBe('Entreprise Démo');
    expect(config.brand.logo).toBeUndefined();
    expect(config.brand.poweredBy).toBe(true);
    expect(config.legal.siret).toBe('000 000 000 00000');
    expect(config.flags.credit.mode).toBe('none');
    const raw = readFileSync(resolve(CONFIGS_DIR, 'clients', slug, 'config.json'), 'utf8');
    for (const url of raw.match(/https?:\/\/[^"\s]+/g) ?? []) expect(new URL(url).hostname.endsWith('.example')).toBe(true);
    for (const email of raw.match(/[\w.-]+@[\w.-]+/g) ?? []) expect(email.endsWith('.example')).toBe(true);
    expect(raw).not.toMatch(/api[_-]?key|secret|token|password/i);
    // Clé de site Turnstile de test : publique, documentée par Cloudflare, jamais une vraie clé dans une démo.
    expect(config.turnstile?.siteKey).toBe('1x00000000000000000000AA');
  });

  it('les fichiers générés sont à jour (pnpm configs:generate, pnpm schema:export)', () => {
    for (const [relativePath, content] of Object.entries(generatedConfigs())) {
      expect(readFileSync(resolve(CONFIGS_DIR, relativePath), 'utf8'), relativePath).toBe(content);
    }
    const schema = readJson<Record<string, unknown>>(resolve(CONFIGS_DIR, 'schema', 'client-config.schema.json'));
    expect(schema).toEqual(JSON.parse(JSON.stringify(clientConfigJsonSchema())));
    expect(schema).toMatchObject({ title: 'ClientConfig', type: 'object', additionalProperties: false });
    expect(schema['required']).toEqual(expect.arrayContaining(['schemaVersion', 'clientId', 'trade', 'grid', 'regions', 'range', 'leads']));
  });
});

describe('contrôles de validation', () => {
  const template = (): TradeTemplate => structuredClone(loadTemplate('pergola'));
  const config = (): ClientConfig => structuredClone(loadClient('demo-pergola'));
  const aid = (validUntil: string): AidTable => ({
    id: 'aide-test',
    label: 'Aide de test',
    authority: 'Organisme de test',
    amounts: { modeste: 1000 },
    conditions: [],
    validFrom: '2026-01-01',
    validUntil,
    source: { label: 'Barème de test', date: '2026-01-01' },
  });

  it("une table d'aides expirée fait échouer la validation", () => {
    const expiredTemplate = { ...template(), defaultAids: [aid('2026-12-09')] };
    expect(errorsOf(validateTemplate(expiredTemplate, today)).join('\n')).toMatch(/aide-test.*expiré/);
    expect(validateTemplate({ ...template(), defaultAids: [aid('2026-12-10')] }, today).ok).toBe(true);
    // Le même barème expire quand la date avance : bascule au 01/01/2027.
    expect(validateTemplate({ ...template(), defaultAids: [aid('2026-12-31')] }, { today: '2026-12-31' }).ok).toBe(true);
    expect(validateTemplate({ ...template(), defaultAids: [aid('2026-12-31')] }, { today: '2027-01-01' }).ok).toBe(false);
    const expiredClient = { ...config(), aids: [aid('2026-06-30')] };
    expect(errorsOf(validateClientConfig(expiredClient, today)).join('\n')).toMatch(/expiré/);
    expect(errorsOf(validateClientConfig({ ...config(), aids: [{ ...aid('2027-06-30'), validFrom: '2028-01-01' }] }, today)).join('\n')).toMatch(/incohérentes/);
  });

  it('accepte une clé de site Turnstile bien formée et refuse le reste', () => {
    const withKey = (siteKey: unknown): unknown => ({ ...config(), turnstile: { siteKey } });
    expect(validateClientConfig(withKey('0x4AAAAAAAxxxxxxxxxxxxxx'), today).ok).toBe(true);
    const { turnstile: _turnstile, ...withoutTurnstile } = config();
    expect(validateClientConfig(withoutTurnstile, today).ok).toBe(true);
    expect(errorsOf(validateClientConfig(withKey(''), today)).join('\n')).toMatch(/turnstile\.siteKey/);
    expect(errorsOf(validateClientConfig(withKey('clé avec espace'), today)).join('\n')).toMatch(/turnstile\.siteKey/);
    expect(errorsOf(validateClientConfig(withKey('"><script>alert(1)</script>'), today)).join('\n')).toMatch(/turnstile\.siteKey/);
    // Objet strict : une clé secrète glissée par erreur dans la config est refusée.
    const withSecret = { ...config(), turnstile: { siteKey: '0x4AAAAAAAxxxxxxxxxxxxxx', secretKey: 'x' } };
    expect(validateClientConfig(withSecret, today).ok).toBe(false);
  });

  it('refuse un template incohérent', () => {
    const cases: [string, (t: TradeTemplate) => void, RegExp][] = [
      ['étape vers un champ absent', (t) => t.steps[0]!.fields.push('fantome'), /fantome/],
      ['visibleIf vers un champ absent', (t) => (t.fields['fermeture']!.visibleIf = { field: 'fantome', op: 'eq', value: 1 }), /visibleIf.*fantome/],
      ['condition de TVA vers un champ absent', (t) => (t.vatRules[0]!.when = { all: [{ field: 'fantome', op: 'eq', value: true }] }), /fantome/],
      ['clé de grille requise absente', (t) => delete t.defaultGrid['base.bois.premium'], /base\.bois\.premium/],
      ['règle de TVA requise absente', (t) => t.vatRules.pop(), /pergola-espace-clos/],
      ['champ requis par le module absent', (t) => { delete t.fields['gamme']; t.steps[2]!.fields = ['ral']; }, /gamme/],
      ['option inconnue du module', (t) => t.fields['type']!.options!.push({ id: 'yourte', label: 'Yourte' }), /yourte/],
      ['bouton générique', (t) => (t.steps[0]!.cta = 'Suivant'), /Suivant/],
      ['champ hors étape', (t) => (t.steps[4]!.fields = ['cp', 'logementPlus2Ans', 'delai']), /zoneUrbaine/],
      ['champ dans deux étapes', (t) => t.steps[0]!.fields.push('largeur'), /largeur/],
      ['id de champ différent de sa clé', (t) => (t.fields['sol']!.id = 'ground'), /ground/],
      ['options en double', (t) => t.fields['sol']!.options!.push({ id: 'dalle', label: 'Dalle bis' }), /dalle/],
      ['champ à options sans options', (t) => (t.fields['delai']!.options = []), /delai/],
      ['bornes absentes', (t) => delete t.fields['hauteur']!.max, /hauteur/],
      ['bornes inversées', (t) => (t.fields['largeur']!.min = 9), /largeur/],
      ['défaut invalide', (t) => (t.fields['largeur']!.default = 40), /largeur/],
      ['date de source impossible', (t) => (t.defaultGrid['sol.dalle']!.source.date = '2026-02-30'), /sol\.dalle/],
      ['fourchette inversée', (t) => (t.defaultGrid['sol.plots-beton']!.value = [30, 10]), /sol\.plots-beton/],
      ['prix négatif', (t) => (t.defaultGrid['option.led']!.value = -5), /option\.led/],
      ['drapeau estimation-indicative absent', (t) => (t.legalFlags = ['urbanisme']), /estimation-indicative/],
      ['aucun bloc de résultat', (t) => (t.outputs = []), /outputs/],
      ['étapes en double', (t) => t.steps.push({ ...t.steps[0]!, fields: ['contact'] }), /modele/],
      ['module de prix non enregistré', (t) => (t.pricingModule = unregistered), new RegExp(unregistered)],
    ];
    for (const [name, mutate, pattern] of cases) {
      const broken = template();
      mutate(broken);
      const result = validateTemplate(broken, today);
      expect(result.ok, name).toBe(false);
      expect(errorsOf(result).join('\n'), name).toMatch(pattern);
    }
    // Erreurs de schéma : clé inconnue, source sans date, unité inconnue, taux de TVA hors liste.
    const schemaCases: ((t: Record<string, any>) => void)[] = [
      (t) => (t['inconnu'] = true),
      (t) => delete t['defaultGrid']['sol.dalle'].source.date,
      (t) => (t['defaultGrid']['sol.dalle'].source.label = ''),
      (t) => (t['defaultGrid']['sol.dalle'].unit = '€/kg'),
      (t) => (t['vatRules'][0].rate = 0.07),
      (t) => (t['fields']['type'].options[0].id = 'Bioclimatique Alu'),
    ];
    for (const mutate of schemaCases) {
      const broken = template() as unknown as Record<string, any>;
      mutate(broken);
      expect(validateTemplate(broken, today).ok).toBe(false);
    }
    expect(validateTemplate(null, today).ok).toBe(false);
    expect(getTradeModule(unregistered)).toBeUndefined();
  });

  it('refuse une config cliente incohérente', () => {
    const pergola = loadTemplate('pergola');
    const cases: [string, (c: ClientConfig) => void, RegExp][] = [
      ['métier différent du template', (c) => (c.trade = 'carport'), /carport/],
      ['règle de TVA inconnue', (c) => (c.vatOverrides = [{ ruleId: 'fantome', rate: 0.2, note: 'x' }]), /fantome/],
      ['option inconnue', (c) => (c.options = [{ id: 'spa', enabled: false }]), /spa/],
      ['département inconnu (coefficients)', (c) => (c.regions.coefficients = { '99': 1.1 }), /99/],
      ['coefficient nul', (c) => (c.regions.coefficients = { '75': 0 }), /75/],
      ['département inconnu (zone)', (c) => (c.regions.serviceArea = ['69', 'ZZ']), /ZZ/],
      ['prix sans date valide', (c) => (c.grid['sol.dalle'] = { value: 90, unit: '€/m²', source: { label: 'Devis', date: '2026-13-01' }, calibrated: true }), /sol\.dalle/],
      ['crédit incomplet', (c) => (c.flags.credit = { mode: 'partner', taeg: 4.9, months: [12] }), /credit/],
      ['date impossible', (c) => (c.dates.reviewedAt = '2026-02-31'), /reviewedAt/],
      ['RGE à date impossible', (c) => (c.legal.rge = { domains: ['PAC'], validUntil: '2026-02-31' }), /rge/],
    ];
    for (const [name, mutate, pattern] of cases) {
      const broken = config();
      mutate(broken);
      const result = validateClientConfig(broken, { ...today, template: pergola });
      expect(result.ok, name).toBe(false);
      expect(errorsOf(result).join('\n'), name).toMatch(pattern);
    }
    const schemaCases: ((c: Record<string, any>) => void)[] = [
      (c) => (c['brand'].colors.primary = 'bleu'),
      (c) => (c['brand'].colors.accent = '#12345'),
      (c) => (c['schemaVersion'] = 1),
      (c) => (c['legal'].siret = '123'),
      (c) => (c['leads'].recipients = []),
      (c) => (c['range'] = { low: 0.1, high: 0.15 }),
      (c) => (c['grid']['sol.dalle'] = { value: 90, unit: '€/m²', calibrated: true }),
      (c) => (c['secretKey'] = 'x'),
      (c) => (c['legal'].legalNoticeUrl = 'http://sans-tls.example/mentions'),
    ];
    for (const mutate of schemaCases) {
      const broken = config() as unknown as Record<string, any>;
      mutate(broken);
      expect(validateClientConfig(broken, today).ok).toBe(false);
    }
  });

  it('force France Rénov\' pour la famille énergie et signale ce qui mérite un coup d\'œil', () => {
    const energy = { ...config(), trade: 'pac' as const };
    expect(errorsOf(validateClientConfig(energy, today)).join('\n')).toMatch(/franceRenov/);
    expect(validateClientConfig({ ...energy, flags: { ...energy.flags, franceRenov: true } }, today).ok).toBe(true);
    for (const trade of ['climatisation', 'photovoltaique'] as const) {
      expect(validateClientConfig({ ...config(), trade }, today).ok).toBe(false);
    }
    const pergola = loadTemplate('pergola');
    const drifting = config();
    drifting.templateVersion = '1.9.0';
    drifting.grid['cle.inconnue'] = { value: 1, unit: '€', source: { label: 'Devis', date: TODAY }, calibrated: true };
    drifting.flags.credit = { mode: 'illustrative', taeg: 4.9, months: [12, 24] };
    const result = validateClientConfig(drifting, { ...today, template: pergola });
    expect(result.ok).toBe(true);
    expect(result.ok && result.warnings.map((issue) => issue.path).sort()).toEqual(['grid.cle.inconnue', 'templateVersion']);
    // Clé facultative prévue par le module du carport : pas d'avertissement.
    const carport = structuredClone(loadClient('demo-carport'));
    carport.grid['majoration.neige-vent.dept.73'] = { value: 20, unit: '%', source: { label: 'Devis', date: TODAY }, calibrated: true };
    const carportResult = validateClientConfig(carport, { ...today, template: loadTemplate('carport') });
    expect(carportResult.ok && carportResult.warnings).toEqual([]);
  });
});

describe("banc d'acceptation client", () => {
  const slugs = listClientSlugs().filter((slug) => existsSync(resolve(CONFIGS_DIR, 'clients', slug, 'acceptance', 'quotes.json')));

  it('au moins un client fournit un jeu de devis', () => {
    expect(slugs).toContain('demo-pergola');
  });

  it.each(slugs)('%s : le prix central tombe à ±15 %% de chaque devis', (slug) => {
    const file = readJson<AcceptanceFile>(resolve(CONFIGS_DIR, 'clients', slug, 'acceptance', 'quotes.json'));
    const client = loadClient(slug);
    expect(file.quotes.length).toBeGreaterThanOrEqual(ACCEPTANCE_MIN_QUOTES);
    // Seules les démos peuvent s'appuyer sur un jeu fabriqué.
    if (!slug.startsWith('demo-')) expect(file.synthetic ?? false).toBe(false);
    const report = runAcceptance(loadTemplate(client.trade), client, file, today);
    const failures = report.results.filter((result) => !result.pass).map((result) => `${result.id} : ${(result.deviation * 100).toFixed(1)} %`);
    expect(failures).toEqual([]);
    expect(report.pass).toBe(true);
  });

  it('un seul devis hors tolérance fait échouer le banc', () => {
    const client = loadClient('demo-pergola');
    const template = loadTemplate('pergola');
    const file = readJson<AcceptanceFile>(resolve(CONFIGS_DIR, 'clients', 'demo-pergola', 'acceptance', 'quotes.json'));
    expect(file.synthetic).toBe(true);
    const first = file.quotes[0]!;
    // 11 900 € calculés pour 14 100 € facturés : −15,6 %.
    const broken = { ...file, quotes: [...file.quotes.slice(1), { ...first, id: 'ecart', totalTTC: 14100 }] };
    const report = runAcceptance(template, client, broken, today);
    expect(report.pass).toBe(false);
    expect(report.results.filter((result) => !result.pass).map((result) => result.id)).toEqual(['ecart']);
    // À la limite : 11 900 € pour 14 000 € = −15 % exactement, accepté.
    expect(runAcceptance(template, client, { quotes: [{ ...first, totalTTC: 14000 }] }, today).pass).toBe(true);
    expect(runAcceptance(template, client, { quotes: [{ ...first, totalTTC: 10300 }] }, today).pass).toBe(false);
    expect(runAcceptance(template, client, { quotes: [] }, today).pass).toBe(false);
    expect(runAcceptance(template, client, { quotes: [{ ...first, totalTTC: 0 }] }, today).pass).toBe(false);
    expect(runAcceptance(template, client, { quotes: [{ ...first, totalTTC: 14500 }] }, { ...today, tolerance: 0.2 }).pass).toBe(true);
  });
});

describe('performance', () => {
  it.each(['pergola', 'carport', 'veranda', 'cloture'])('computeEstimate (%s) reste sous 5 ms en moyenne', (trade) => {
    const template = loadTemplate(trade);
    const client = loadClient(`demo-${trade}`);
    const input = { ...getDefaults(template, client), cp: '69003', logementPlus2Ans: true };
    for (let warmup = 0; warmup < 50; warmup += 1) computeEstimate(template, client, input, today);
    const runs = 500;
    const start = performance.now();
    for (let run = 0; run < runs; run += 1) computeEstimate(template, client, input, today);
    const average = (performance.now() - start) / runs;
    expect(average).toBeLessThan(5);
  });
});
