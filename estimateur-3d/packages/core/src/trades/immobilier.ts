/**
 * Agence immobilière, estimation vendeur : valeur d'un bien à partir des ventes DVF agrégées de son
 * secteur (`client.market`, produit par tools/dvf) et des coefficients de la grille (en « % »).
 * Aucune ligne de travaux, aucune TVA : le module rend une `PropertyValuation` (voir `valuation.ts`).
 *
 * Grille : chaque coefficient est relatif au bien de référence du secteur (état correct, étiquette D,
 * 1er ou 2e étage, sans vue particulière). Une clé facultative `secteur.<secteur>.<type>` en €/m²
 * porte le prix de référence de l'agence pour un secteur : elle prime sur la médiane des ventes.
 */
import type { DerivedQuantity, Notice } from '../estimate';
import { fr } from '../i18n/fr';
import { frValuation } from '../i18n/fr-valuation';
import type { EstimatorInput, PropertyType } from '../schema';
import type { AgencyReference, GridAdjustment } from '../valuation';
import { findSector, valueProperty } from '../valuation';
import type { ScoreRule, TradeComputation, TradeContext, TradeModule } from './types';

export const PROPERTY_TYPES = ['appartement', 'maison'] as const satisfies readonly PropertyType[];
export const ETAT_OPTIONS = ['a-renover', 'correct', 'refait'] as const;
export const DPE_OPTIONS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'inconnu'] as const;
export const ATOUT_OPTIONS = ['balcon', 'terrasse', 'jardin', 'stationnement', 'vue', 'cave'] as const;
export const PROJET_OPTIONS = ['moins-3-mois', '3-6-mois', 'plus-6-mois', 'curiosite', 'succession-divorce'] as const;

/** Classes DPE chiffrées : D est la classe de référence des études notariales (effet nul). */
const DPE_PRICED = ['a', 'b', 'c', 'e', 'f', 'g'] as const;

export const FLOOR_KEYS = [
  'rdc',
  '3-4.avec-ascenseur',
  '3-4.sans-ascenseur',
  '5-plus.avec-ascenseur',
  '5-plus.sans-ascenseur',
] as const;

export const IMMOBILIER_GRID_KEYS = [
  'etat.a-renover',
  'etat.refait',
  ...DPE_PRICED.flatMap((energyClass) => [`dpe.maison.${energyClass}`, `dpe.appartement.${energyClass}`]),
  ...FLOOR_KEYS.map((key) => `etage.${key}`),
  'exterieur.appartement',
  'exterieur.maison-sans',
  'vue',
  'marche.remise-a-date',
] as const;

/** Clé de grille de l'étage : aucune au 1er et au 2e étage (référence). */
export function floorKey(floor: number, lift: boolean): (typeof FLOOR_KEYS)[number] | null {
  if (floor <= 0) return 'rdc';
  if (floor <= 2) return null;
  const band = floor <= 4 ? '3-4' : '5-plus';
  return `${band}.${lift ? 'avec' : 'sans'}-ascenseur`;
}

/** (J) Points du projet de vente : mêmes paliers que le délai générique (30, 18, 6). */
export const PROJET_POINTS: Record<(typeof PROJET_OPTIONS)[number], number> = {
  'moins-3-mois': 30,
  '3-6-mois': 18,
  'plus-6-mois': 6,
  curiosite: 0,
  'succession-divorce': 24,
};

function gridAdjustments(ctx: TradeContext, type: PropertyType, atouts: ReadonlySet<string>): GridAdjustment[] {
  const out: GridAdjustment[] = [];
  const add = (id: string, gridKey: string, label: string): void => {
    const entry = ctx.grid.entry(gridKey);
    out.push({ id, label, effect: ctx.grid.percent(gridKey), gridKey, source: entry.source, calibrated: entry.calibrated });
  };

  const etat = ctx.option('etat');
  if (etat !== 'correct') add('etat', `etat.${etat}`, frValuation.adjustments.etat(ctx.label('etat', etat)));

  const dpe = ctx.option('dpe');
  if (dpe !== 'd' && dpe !== 'inconnu') add('dpe', `dpe.${type}.${dpe}`, frValuation.adjustments.dpe(dpe.toUpperCase()));

  if (type === 'appartement') {
    const floor = ctx.numberOr('etage', 1);
    const lift = ctx.flag('ascenseur') === true;
    const key = floorKey(floor, lift);
    if (key) {
      add('etage', `etage.${key}`, key === 'rdc' ? frValuation.adjustments.floorGround : frValuation.adjustments.floor(floor, lift));
    }
  }

  const outdoor = atouts.has('balcon') || atouts.has('terrasse') || atouts.has('jardin');
  if (type === 'appartement' && outdoor) add('exterieur', 'exterieur.appartement', frValuation.adjustments.outdoorFlat);
  if (type === 'maison' && !outdoor) add('exterieur', 'exterieur.maison-sans', frValuation.adjustments.noOutdoorHouse);
  if (atouts.has('vue')) add('vue', 'vue', frValuation.adjustments.view);
  add('remise-a-date', 'marche.remise-a-date', frValuation.adjustments.marketUpdate);
  return out;
}

function agencyReference(ctx: TradeContext, type: PropertyType, postcode: string | null): AgencyReference | null {
  const market = ctx.client.market;
  const sector = market && postcode ? findSector(market, postcode) : null;
  if (!sector) return null;
  const gridKey = `secteur.${sector.id}.${type}`;
  if (!ctx.grid.has(gridKey)) return null;
  const entry = ctx.grid.entry(gridKey);
  return { perSqm: ctx.grid.price(gridKey), gridKey, source: entry.source, calibrated: entry.calibrated };
}

function compute(ctx: TradeContext): TradeComputation {
  const type = ctx.option('type') as PropertyType;
  const surface = ctx.number('surface');
  const postcode = ctx.region.postcode;
  const atouts = new Set(ctx.options('atouts'));
  const adjustments = gridAdjustments(ctx, type, atouts);
  const valuation = valueProperty(ctx.client.market, {
    type,
    postcode,
    surface,
    land: type === 'maison' ? ctx.numberOr('terrain', 0) : 0,
    dependency: atouts.has('stationnement') || atouts.has('cave'),
    adjustments,
    agencyReference: agencyReference(ctx, type, postcode),
  });

  const notices: Notice[] = [];
  const internalWarnings: string[] = [];
  if (valuation.outcome === 'visit-needed' && valuation.reason) {
    const text =
      valuation.reason === 'few-sales'
        ? frValuation.visitNeeded['few-sales'](valuation.minSales)
        : frValuation.visitNeeded[valuation.reason];
    notices.push({ kind: 'info', code: 'visit-needed', severity: 'warning', text });
    internalWarnings.push(fr.internal.visitNeeded(valuation.reason));
  } else {
    // Caractéristique déclarée dont le coefficient vaut 0 faute de source : dite au visiteur, jamais devinée.
    const unpriced = adjustments.filter((adjustment) => adjustment.effect === 0 && adjustment.id !== 'remise-a-date');
    if (unpriced.length > 0) {
      notices.push({
        kind: 'info',
        code: 'unpriced-items',
        severity: 'info',
        text: frValuation.unpriced(unpriced.map((adjustment) => adjustment.label)),
      });
      for (const adjustment of unpriced) internalWarnings.push(fr.internal.unpricedLine(adjustment.label, [adjustment.gridKey]));
    }
  }

  const derived: DerivedQuantity[] = [{ id: 'surface', label: frValuation.derived.surface, value: surface, unit: 'm²' }];
  if (valuation.perSqm) {
    derived.push({ id: 'prix-m2', label: frValuation.derived.perSqm, value: valuation.perSqm.central, unit: '€/m²' });
  }
  return { lines: [], valuation, notices, derived, internalWarnings };
}

function score(input: EstimatorInput): ScoreRule[] {
  const projet = input['projet'];
  if (typeof projet !== 'string' || !(projet in PROJET_POINTS)) return [];
  const id = projet as (typeof PROJET_OPTIONS)[number];
  return [{ label: frValuation.projet[id], points: PROJET_POINTS[id] }];
}

export const immobilierModule: TradeModule = {
  id: 'immobilier',
  requiredGridKeys: IMMOBILIER_GRID_KEYS,
  optionalGridKeyPrefixes: ['secteur.'],
  requiredVatRules: [],
  requiredFields: {
    type: PROPERTY_TYPES,
    cp: null,
    surface: null,
    terrain: null,
    etage: null,
    ascenseur: null,
    etat: ETAT_OPTIONS,
    dpe: DPE_OPTIONS,
    atouts: ATOUT_OPTIONS,
    projet: PROJET_OPTIONS,
  },
  offers: null,
  compute,
  score,
};
