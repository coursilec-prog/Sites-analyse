/**
 * Immobilier : valeur d'un bien à partir des ventes DVF agrégées de son secteur (`MarketData`).
 * Fonction pure : ni prix de travaux ni TVA, une fourchette de valeur ou une visite.
 *
 * 1. Secteur du code postal et ventes du type de bien ; sous `minSales` ventes, aucune valeur.
 * 2. Prix au m² de départ : médiane des ventes du secteur ramenées au bien de référence
 *    (surface médiane, terrain médian, sans dépendance), ou prix de référence saisi par l'agence.
 * 3. Effets mesurés sur les ventes de la zone (`MarketModel`) : surface, terrain, dépendance.
 * 4. Coefficients de la grille, sourcés ou hypothèses : état, DPE, étage et ascenseur, extérieur,
 *    vue, remise à date.
 * 5. Fourchette : premier et troisième quartiles des ventes ramenées, élargis chacun d'une erreur
 *    type d'estimation d'un quartile (≈ écart interquartile / √n) : plus large avec peu de ventes.
 * 6. Indice de confiance selon le nombre de ventes et leur dispersion (écart interquartile / médiane).
 */
import type { PropertyValuation, ValuationAdjustment, ValuationConfidence, ValuationVisitReason } from './estimate';
import { frValuation } from './i18n/fr-valuation';
import type { MarketData, MarketSector, MarketTypeStats, PropertyType, Source } from './schema';

/** (J) Réglages du modèle, hypothèses non calibrées : à revoir avec les premières estimations en visite. */
export const VALUATION_SETTINGS = {
  /** Jamais de fourchette plus étroite que ±5 % autour de la valeur centrale. */
  minHalfWidth: Math.log(1.05),
  /** Effet maximal d'un ajustement mesuré sur les ventes (surface, terrain), en logarithme : ±0,3. */
  maxDataEffect: 0.3,
  /** Arrondis : la valeur au millier d'euros, le prix au m² à la dizaine. */
  valueStep: 1000,
  perSqmStep: 10,
  /** Indice de confiance : nombre de ventes minimal et dispersion maximale (écart interquartile / médiane). */
  confidence: {
    elevee: { sales: 30, dispersion: 0.3 },
    moyenne: { sales: 15, dispersion: 0.45 },
  },
} as const;

/** Coefficient de grille retenu pour le bien. */
export interface GridAdjustment {
  id: string;
  label: string;
  /** Effet relatif : -0.1 = -10 %. */
  effect: number;
  gridKey: string;
  source: Source;
  calibrated: boolean;
}

/** Prix au m² de référence saisi par l'agence pour un secteur et un type de bien. */
export interface AgencyReference {
  perSqm: number;
  gridKey: string;
  source: Source;
  calibrated: boolean;
}

export interface ValuationRequest {
  type: PropertyType;
  /** Code postal à 5 chiffres, ou null s'il n'est pas connu. */
  postcode: string | null;
  /** Surface habitable, en m². */
  surface: number;
  /** Terrain, en m² (maisons). */
  land: number;
  /** Stationnement ou cave vendus avec le bien. */
  dependency: boolean;
  adjustments: readonly GridAdjustment[];
  agencyReference?: AgencyReference | null;
}

export function findSector(market: MarketData, postcode: string): MarketSector | null {
  return market.sectors.find((sector) => sector.postcodes.includes(postcode)) ?? null;
}

const clampLog = (value: number): number =>
  Math.max(-VALUATION_SETTINGS.maxDataEffect, Math.min(VALUATION_SETTINGS.maxDataEffect, value));
/** Arrondi au millième, symétrique : -1,75 % donne -1,8 % comme +1,75 % donne +1,8 %. */
const round3 = (value: number): number => (Math.sign(value) * Math.round(Math.abs(value) * 1000)) / 1000;
const roundTo = (value: number, step: number): number => Math.round(value / step) * step;

function trendOf(stats: MarketTypeStats): { fromYear: number; toYear: number; change: number } | null {
  const years = stats.years ?? [];
  const last = years[years.length - 1];
  const previous = years[years.length - 2];
  if (!last || !previous || last.year !== previous.year + 1 || previous.p50 <= 0) return null;
  return { fromYear: previous.year, toYear: last.year, change: round3(last.p50 / previous.p50 - 1) };
}

export function confidenceOf(sales: number, dispersion: number): ValuationConfidence {
  const { elevee, moyenne } = VALUATION_SETTINGS.confidence;
  if (sales >= elevee.sales && dispersion <= elevee.dispersion) return 'elevee';
  if (sales >= moyenne.sales && dispersion <= moyenne.dispersion) return 'moyenne';
  return 'faible';
}

function visit(
  request: ValuationRequest,
  reason: ValuationVisitReason,
  minSales: number,
  sector: MarketSector | null,
): PropertyValuation {
  return {
    outcome: 'visit-needed',
    reason,
    propertyType: request.type,
    surface: request.surface,
    sector: sector ? { id: sector.id, label: sector.label } : null,
    market: null,
    adjustments: [],
    perSqm: null,
    value: null,
    confidence: null,
    minSales,
  };
}

export function valueProperty(market: MarketData | undefined, request: ValuationRequest): PropertyValuation {
  if (!market) return visit(request, 'no-market', 10, null);
  const sector = request.postcode ? findSector(market, request.postcode) : null;
  if (!sector) return visit(request, 'no-sector', market.minSales, null);
  const stats = sector[request.type];
  if (!stats || stats.sales < market.minSales) return visit(request, 'few-sales', market.minSales, sector);

  const model = market.models[request.type];
  const dvfSource: Source = {
    label: frValuation.dvfSource(market.source.updatedAt),
    date: market.source.updatedAt,
  };
  const adjustments: ValuationAdjustment[] = [];
  let logPrice = Math.log(stats.adjustedPerSqm.p50);

  if (request.agencyReference && request.agencyReference.perSqm > 0) {
    const ref = request.agencyReference;
    adjustments.push({
      id: 'reference-agence',
      label: frValuation.adjustments.agencyReference,
      effect: round3(ref.perSqm / stats.adjustedPerSqm.p50 - 1),
      origin: 'grid',
      gridKey: ref.gridKey,
      source: ref.source,
      calibrated: ref.calibrated,
    });
    logPrice = Math.log(ref.perSqm);
  }

  // Effets mesurés sur les ventes : le bien de référence n'a pas de dépendance.
  if (model && model.sales > 0) {
    const dataEffects: [string, string, number][] = [
      [
        'surface',
        frValuation.adjustments.surface(request.surface, stats.reference.surface),
        clampLog(model.surface * Math.log(request.surface / stats.reference.surface)),
      ],
    ];
    if (request.type === 'maison' && model.land !== undefined && stats.reference.land !== undefined) {
      dataEffects.push([
        'terrain',
        frValuation.adjustments.land(request.land, stats.reference.land),
        clampLog(model.land * (Math.log1p(request.land) - Math.log1p(stats.reference.land))),
      ]);
    }
    if (request.dependency) dataEffects.push(['dependance', frValuation.adjustments.dependency, clampLog(model.dependency)]);
    for (const [id, label, log] of dataEffects) {
      logPrice += log;
      adjustments.push({ id, label, effect: round3(Math.exp(log) - 1), origin: 'dvf', source: dvfSource, calibrated: false });
    }
  }

  for (const adjustment of request.adjustments) {
    if (!(adjustment.effect > -1)) continue;
    logPrice += Math.log1p(adjustment.effect);
    adjustments.push({ ...adjustment, effect: round3(adjustment.effect), origin: 'grid' });
  }

  // Fourchette : quartiles des ventes ramenées, élargis d'une erreur type d'estimation d'un quartile.
  const { p25, p50, p75 } = stats.adjustedPerSqm;
  const below = Math.log(p50 / p25);
  const above = Math.log(p75 / p50);
  const standardError = (below + above) / Math.sqrt(stats.sales);
  const lowLog = logPrice - Math.max(VALUATION_SETTINGS.minHalfWidth, below + standardError);
  const highLog = logPrice + Math.max(VALUATION_SETTINGS.minHalfWidth, above + standardError);

  // Bornes arrondies vers l'extérieur ; la tolérance évite qu'un résidu flottant (315 000,000 000 3) n'ajoute un pas.
  const step = VALUATION_SETTINGS.valueStep;
  const tolerance = 1e-9;
  const central = Math.max(step, roundTo(Math.exp(logPrice) * request.surface, step));
  const low = Math.min(central, Math.floor((Math.exp(lowLog) * request.surface) / step + tolerance) * step);
  const high = Math.max(central, Math.ceil((Math.exp(highLog) * request.surface) / step - tolerance) * step);

  return {
    outcome: 'value',
    reason: null,
    propertyType: request.type,
    surface: request.surface,
    sector: { id: sector.id, label: sector.label },
    market: {
      sales: stats.sales,
      period: market.period,
      perSqm: stats.perSqm,
      reference: stats.reference,
      basePerSqm: stats.adjustedPerSqm.p50,
      trend: trendOf(stats),
      source: market.source,
    },
    adjustments: adjustments.filter((adjustment) => adjustment.effect !== 0),
    perSqm: {
      low: roundTo(Math.exp(lowLog), VALUATION_SETTINGS.perSqmStep),
      central: roundTo(Math.exp(logPrice), VALUATION_SETTINGS.perSqmStep),
      high: roundTo(Math.exp(highLog), VALUATION_SETTINGS.perSqmStep),
    },
    value: { low, central, high },
    confidence: confidenceOf(stats.sales, (p75 - p25) / p50),
    minSales: market.minSales,
  };
}
