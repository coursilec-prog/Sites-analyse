import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeEstimate } from '../src/index';
import type { ClientConfig, Estimate, EstimatorInput, PriceEntry, TradeId, TradeTemplate } from '../src/index';

export const CONFIGS_DIR = resolve(dirname(fileURLToPath(import.meta.url)), '../../../configs');
/** Date de référence des tests : celle du brief. */
export const TODAY = '2026-12-10';

export function readJson<T>(path: string): T {
  return JSON.parse(readFileSync(path, 'utf8')) as T;
}

export function loadTemplate(trade: string): TradeTemplate {
  return readJson<TradeTemplate>(resolve(CONFIGS_DIR, 'templates', `${trade}.json`));
}

export function loadClient(slug: string): ClientConfig {
  return readJson<ClientConfig>(resolve(CONFIGS_DIR, 'clients', slug, 'config.json'));
}

export function listTemplateIds(): string[] {
  return readdirSync(resolve(CONFIGS_DIR, 'templates'))
    .filter((file) => file.endsWith('.json'))
    .map((file) => file.replace(/\.json$/, ''))
    .sort();
}

export function listClientSlugs(): string[] {
  const dir = resolve(CONFIGS_DIR, 'clients');
  return readdirSync(dir)
    .filter((slug) => existsSync(resolve(dir, slug, 'config.json')))
    .sort();
}

/** Entrée de grille calibrée, pour surcharger un prix dans un test. */
export function calibrated(value: number | [number, number], unit: PriceEntry['unit'] = '€'): PriceEntry {
  return { value, unit, source: { label: 'Devis de test', date: TODAY }, calibrated: true };
}

export interface TradeFixture {
  template: TradeTemplate;
  client: ClientConfig;
  /** Calcule une estimation à la date de référence, avec une config cliente éventuellement modifiée. */
  estimate(input?: EstimatorInput, patch?: (client: ClientConfig) => ClientConfig): Estimate;
}

export function fixture(trade: TradeId): TradeFixture {
  const template = loadTemplate(trade);
  const client = loadClient(`demo-${trade}`);
  return {
    template,
    client,
    estimate(input = {}, patch) {
      return computeEstimate(template, patch ? patch(structuredClone(client)) : client, input, { today: TODAY });
    },
  };
}

/** Remplace les espaces insécables par des espaces ordinaires, pour comparer des textes. */
export function plain(text: string): string {
  return text.replace(/[  ]/g, ' ');
}

export function lineOf(estimate: Estimate, id: string) {
  const line = estimate.lines.find((candidate) => candidate.id === id);
  if (!line) throw new Error(`ligne absente : ${id} (présentes : ${estimate.lines.map((l) => l.id).join(', ')})`);
  return line;
}

export function noticeOf(estimate: Estimate, code: string) {
  return estimate.notices.find((notice) => notice.code === code);
}

export function badgeOf(estimate: Estimate): string | undefined {
  return estimate.notices.find((notice) => notice.kind === 'urbanism')?.badge;
}

/** Vérifie les invariants comptables communs à toute estimation. */
export function assertConsistent(estimate: Estimate): void {
  const cents = (value: number): number => Math.round(value * 100);
  let ht = 0;
  let vat = 0;
  for (const line of estimate.lines) {
    if (cents(line.totalHT) !== cents(line.unitPriceHT * line.quantity)) throw new Error(`total HT incohérent : ${line.id}`);
    if (cents(line.totalVAT) !== cents(line.totalHT * line.vatRate)) throw new Error(`TVA incohérente : ${line.id}`);
    if (cents(line.totalTTC) !== cents(line.totalHT) + cents(line.totalVAT)) throw new Error(`TTC incohérent : ${line.id}`);
    if (line.totalHT < 0) throw new Error(`montant négatif : ${line.id}`);
    ht += cents(line.totalHT);
    vat += cents(line.totalVAT);
  }
  if (cents(estimate.totals.ht) !== ht) throw new Error('total HT ≠ somme des lignes');
  if (cents(estimate.totals.vat) !== vat) throw new Error('total TVA ≠ somme des lignes');
  if (cents(estimate.totals.ttc) !== ht + vat) throw new Error('total TTC ≠ HT + TVA');
  const byCategory = Object.values(estimate.totals.byCategory).reduce((sum, amounts) => sum + cents(amounts.ttc), 0);
  if (byCategory !== ht + vat) throw new Error('ventilation par catégorie ≠ total');
  const byRate = estimate.totals.byVatRate.reduce((sum, entry) => sum + cents(entry.ttc), 0);
  if (byRate !== ht + vat) throw new Error('ventilation par taux ≠ total');
  for (const value of [estimate.range.lowTTC, estimate.range.centralTTC, estimate.range.highTTC]) {
    if (value % 100 !== 0) throw new Error('fourchette non arrondie à la centaine');
  }
  if (!(estimate.range.lowTTC <= estimate.range.centralTTC && estimate.range.centralTTC <= estimate.range.highTTC)) {
    throw new Error('fourchette désordonnée');
  }
  // Sérialisable : un aller-retour JSON ne perd rien.
  if (JSON.stringify(JSON.parse(JSON.stringify(estimate))) !== JSON.stringify(estimate)) throw new Error('non sérialisable');
}
