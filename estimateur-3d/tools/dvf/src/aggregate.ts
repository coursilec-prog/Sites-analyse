/**
 * Agrégation : ventes nettoyées → statistiques compactes par secteur et par type de bien
 * (`MarketData` de `@e3d/core`), embarquées dans la config du client.
 *
 * - Secteur : un code postal, ou un regroupement de codes postaux défini par l'agence.
 * - Période : les `months` derniers mois de données, jusqu'à la dernière mutation publiée.
 * - Ventes atypiques : bornes de Tukey (k = 1,5) sur le logarithme du prix au m², calculées dans
 *   le secteur s'il compte au moins 20 ventes du type, sinon dans le département.
 * - Effets de la surface, d'une dépendance et du terrain : régression du logarithme du prix au m²
 *   à secteur égal, sur toutes les ventes retenues de la zone.
 * - Publication : un type de bien n'est publié dans un secteur qu'à partir de `minSales` ventes ;
 *   seuls sortent des quartiles, des médianes et des effectifs, jamais une vente isolée.
 */
import type { MarketData, MarketModel, MarketSector, MarketTypeStats, PriceQuartiles, PropertyType } from '@e3d/core';
import type { Sale } from './clean';
import { logTukeyFences, median, quantile, sortedCopy, withinGroupOls } from './stats';

/**
 * Attribution des agrégats (Licence Ouverte 2.0 : producteur, licence et date de mise à jour).
 * Jeu de données : https://www.data.gouv.fr/datasets/demandes-de-valeurs-foncieres-geolocalisees
 */
export const DVF_SOURCE = {
  label: 'Demandes de valeurs foncières (DGFiP), fichiers géolocalisés publiés par Etalab',
  license: 'Licence Ouverte 2.0',
} as const;

export const DEFAULT_MONTHS = 24;
/** Seuil de publication et d'affichage : aucun agrégat plus petit ne sort de l'outil. */
export const DEFAULT_MIN_SALES = 10;
export const MIN_PUBLISHED_SALES = 10;
/** En dessous, les bornes des ventes atypiques sont celles du département. */
export const LOCAL_FENCES_MIN_SALES = 20;
/** En dessous, les effets de surface, de dépendance et de terrain ne sont pas estimés (nuls). */
export const MODEL_MIN_SALES = 100;
/** Bornes de vraisemblance des effets estimés : au-delà, la valeur est ramenée à la borne. */
export const EFFECT_BOUNDS = {
  surface: [-0.5, 0.2],
  dependency: [-0.1, 0.3],
  land: [0, 0.3],
} as const satisfies Record<string, readonly [number, number]>;

export interface SectorGroup {
  id: string;
  label: string;
  postcodes: string[];
}

export interface AggregateOptions {
  /** Durée de la période, en mois, jusqu'à la dernière mutation publiée (défaut 24). */
  months?: number;
  /** Seuil de ventes par secteur et par type (défaut 10, minimum 10). */
  minSales?: number;
  /** Zone du client : codes postaux retenus (défaut : tous). */
  postcodes?: readonly string[];
  /** Regroupements de codes postaux en secteurs. */
  groups?: readonly SectorGroup[];
  /** Date de production, AAAA-MM-JJ. */
  generatedAt: string;
  /** Date de mise à jour des fichiers DVF utilisés, AAAA-MM-JJ. */
  sourceUpdatedAt: string;
}

export interface AggregateReport {
  period: { from: string; to: string };
  input: number;
  outOfWindow: number;
  outOfZone: number;
  outliers: number;
  retained: number;
  /** Couples (secteur, type) publiés et retenus faute de ventes. */
  published: number;
  withheld: number;
  withheldSales: number;
}

const TYPES: readonly PropertyType[] = ['appartement', 'maison'];

const round10 = (value: number): number => Math.round(value / 10) * 10;
const round3 = (value: number): number => Math.round(value * 1000) / 1000;
const clamp = (value: number, [min, max]: readonly [number, number]): number => Math.min(max, Math.max(min, value));

function daysInMonth(year: number, monthIndex: number): number {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

/** Premier jour de la période de `months` mois qui finit le jour `to` (inclus). */
export function windowStart(to: string, months: number): string {
  const [year, month, day] = to.split('-').map(Number) as [number, number, number];
  const target = new Date(Date.UTC(year, month - 1 - months, 1));
  const clampedDay = Math.min(day, daysInMonth(target.getUTCFullYear(), target.getUTCMonth()));
  const start = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), clampedDay + 1));
  return start.toISOString().slice(0, 10);
}

function quartiles(sorted: readonly number[]): PriceQuartiles {
  return { p25: round10(quantile(sorted, 0.25)), p50: round10(quantile(sorted, 0.5)), p75: round10(quantile(sorted, 0.75)) };
}

function features(sale: Sale, withLand: boolean): number[] {
  const x = [Math.log(sale.surface), sale.dependency ? 1 : 0];
  if (withLand) x.push(Math.log1p(sale.land));
  return x;
}

/** Effets de la surface, d'une dépendance et (maisons) du terrain, à secteur égal. */
export function fitModel(type: PropertyType, sales: readonly { sector: string; sale: Sale }[]): MarketModel {
  const withLand = type === 'maison';
  const none: MarketModel = { surface: 0, dependency: 0, ...(withLand ? { land: 0 } : {}), sales: 0 };
  if (sales.length < MODEL_MIN_SALES) return none;
  const observations = sales.map(({ sector, sale }) => ({
    group: sector,
    y: Math.log(sale.pricePerSqm),
    x: features(sale, withLand),
  }));
  const beta = withinGroupOls(observations);
  if (beta) {
    return {
      surface: round3(clamp(beta[0] as number, EFFECT_BOUNDS.surface)),
      dependency: round3(clamp(beta[1] as number, EFFECT_BOUNDS.dependency)),
      ...(withLand ? { land: round3(clamp(beta[2] as number, EFFECT_BOUNDS.land)) } : {}),
      sales: sales.length,
    };
  }
  // Variable sans variation à secteur égal (aucune dépendance, par exemple) : surface seule.
  const surfaceOnly = withinGroupOls(observations.map((obs) => ({ ...obs, x: [obs.x[0] as number] })));
  if (!surfaceOnly) return none;
  return { ...none, surface: round3(clamp(surfaceOnly[0] as number, EFFECT_BOUNDS.surface)), sales: sales.length };
}

/** Facteur qui ramène le prix au m² d'une vente à celui du bien de référence du secteur. */
export function referenceFactor(sale: Sale, model: MarketModel, reference: { surface: number; land?: number }): number {
  const log =
    model.surface * (Math.log(sale.surface) - Math.log(reference.surface)) +
    model.dependency * (sale.dependency ? 1 : 0) +
    (model.land ?? 0) * (Math.log1p(sale.land) - Math.log1p(reference.land ?? 0));
  return Math.exp(-log);
}

function typeStats(type: PropertyType, sales: readonly Sale[], model: MarketModel, minSales: number): MarketTypeStats {
  const reference =
    type === 'maison'
      ? { surface: Math.round(median(sales.map((sale) => sale.surface))), land: round10(median(sales.map((sale) => sale.land))) }
      : { surface: Math.round(median(sales.map((sale) => sale.surface))) };
  const adjusted = sales.map((sale) => sale.pricePerSqm * referenceFactor(sale, model, reference));
  const byYear = new Map<number, number[]>();
  for (const sale of sales) {
    const year = Number(sale.date.slice(0, 4));
    const list = byYear.get(year) ?? [];
    list.push(sale.pricePerSqm);
    byYear.set(year, list);
  }
  const years = [...byYear.entries()]
    .filter(([, prices]) => prices.length >= minSales)
    .sort(([a], [b]) => a - b)
    .map(([year, prices]) => ({ year, sales: prices.length, p50: round10(median(prices)) }));
  return {
    sales: sales.length,
    perSqm: quartiles(sortedCopy(sales.map((sale) => sale.pricePerSqm))),
    adjustedPerSqm: quartiles(sortedCopy(adjusted)),
    reference,
    ...(years.length > 0 ? { years } : {}),
  };
}

function sectorLabel(postcode: string, sales: readonly Sale[]): string {
  const counts = new Map<string, number>();
  for (const sale of sales) counts.set(sale.communeName, (counts.get(sale.communeName) ?? 0) + 1);
  const names = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'fr')).map(([name]) => name);
  const shown = names.slice(0, 3).join(', ');
  return `${shown}${names.length > 3 ? ' et alentours' : ''} (${postcode})`;
}

/** Ventes nettoyées → `MarketData` publiable, avec le décompte de chaque étape. */
export function aggregate(sales: readonly Sale[], opts: AggregateOptions): { market: MarketData; report: AggregateReport } {
  const months = opts.months ?? DEFAULT_MONTHS;
  const minSales = opts.minSales ?? DEFAULT_MIN_SALES;
  if (!Number.isInteger(months) || months < 1 || months > 60) throw new Error('Période attendue : de 1 à 60 mois.');
  if (!Number.isInteger(minSales) || minSales < MIN_PUBLISHED_SALES) {
    throw new Error(`Seuil de ventes attendu : un entier d'au moins ${MIN_PUBLISHED_SALES}.`);
  }
  if (sales.length === 0) throw new Error('Aucune vente exploitable dans les fichiers lus.');

  const to = sales.reduce((max, sale) => (sale.date > max ? sale.date : max), '');
  const from = windowStart(to, months);
  const inWindow = sales.filter((sale) => sale.date >= from);
  const zone = opts.postcodes ? new Set(opts.postcodes) : null;
  const inZone = zone ? inWindow.filter((sale) => zone.has(sale.postcode)) : inWindow;

  const groupOf = new Map<string, SectorGroup>();
  for (const group of opts.groups ?? []) {
    for (const postcode of group.postcodes) {
      if (groupOf.has(postcode)) throw new Error(`Code postal ${postcode} présent dans deux secteurs.`);
      groupOf.set(postcode, group);
    }
  }
  const sectorOf = (sale: Sale): string => groupOf.get(sale.postcode)?.id ?? sale.postcode;

  // Ventes atypiques.
  const departmentPrices = new Map<string, number[]>();
  const buckets = new Map<string, Sale[]>();
  for (const sale of inZone) {
    const departmentKey = `${sale.department}|${sale.type}`;
    const prices = departmentPrices.get(departmentKey) ?? [];
    prices.push(sale.pricePerSqm);
    departmentPrices.set(departmentKey, prices);
    const key = `${sectorOf(sale)}|${sale.type}`;
    const bucket = buckets.get(key) ?? [];
    bucket.push(sale);
    buckets.set(key, bucket);
  }
  const departmentFences = new Map([...departmentPrices].map(([key, prices]) => [key, logTukeyFences(prices)]));
  const retained = new Map<string, Sale[]>();
  let outliers = 0;
  for (const [key, bucket] of buckets) {
    const local = bucket.length >= LOCAL_FENCES_MIN_SALES ? logTukeyFences(bucket.map((sale) => sale.pricePerSqm)) : null;
    const kept = bucket.filter((sale) => {
      const [low, high] = local ?? (departmentFences.get(`${sale.department}|${sale.type}`) as [number, number]);
      return sale.pricePerSqm >= low && sale.pricePerSqm <= high;
    });
    outliers += bucket.length - kept.length;
    retained.set(key, kept);
  }

  // Effets estimés sur toute la zone.
  const models: MarketData['models'] = {};
  for (const type of TYPES) {
    const observations = [...retained.entries()]
      .filter(([key]) => key.endsWith(`|${type}`))
      .flatMap(([key, list]) => list.map((sale) => ({ sector: key, sale })));
    if (observations.length > 0) models[type] = fitModel(type, observations);
  }

  // Publication par secteur.
  const sectors = new Map<string, MarketSector>();
  let published = 0;
  let withheld = 0;
  let withheldSales = 0;
  for (const [key, list] of [...retained.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const [sectorId, type] = key.split('|') as [string, PropertyType];
    const model = models[type];
    if (!model || list.length < minSales) {
      if (list.length > 0) {
        withheld++;
        withheldSales += list.length;
      }
      continue;
    }
    const group = groupOf.get(list[0]?.postcode ?? '');
    const sector = sectors.get(sectorId) ?? {
      id: sectorId,
      label: group ? group.label : sectorLabel(sectorId, list),
      postcodes: group ? [...group.postcodes].sort() : [sectorId],
    };
    sector[type] = typeStats(type, list, model, minSales);
    sectors.set(sectorId, sector);
    published++;
  }

  const retainedCount = [...retained.values()].reduce((sum, list) => sum + list.length, 0);
  return {
    market: {
      source: { ...DVF_SOURCE, updatedAt: opts.sourceUpdatedAt },
      period: { from, to },
      generatedAt: opts.generatedAt,
      minSales,
      models,
      sectors: [...sectors.values()].sort((a, b) => a.id.localeCompare(b.id)),
    },
    report: {
      period: { from, to },
      input: sales.length,
      outOfWindow: sales.length - inWindow.length,
      outOfZone: inWindow.length - inZone.length,
      outliers,
      retained: retainedCount,
      published,
      withheld,
      withheldSales,
    },
  };
}
