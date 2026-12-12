/**
 * Piscine et spa (brief, métier 6).
 * Formule d'une piscine neuve :
 *   base[type][forme] + S × €/m²[type] + revêtement (S) + terrassement (S, selon le terrain)
 *   + étude de sol + équipements de base + sécurité + confort + plage (m² × €/m²).
 * Rénovation : poste par poste (revêtement au m², sécurité, filtration, local technique, confort, plage).
 * Spa seul : prix selon le nombre de places (spa rigide) ou forfait (spa encastrable), plus la mise en place.
 * Hors total : taxe d'aménagement (S × valeur forfaitaire piscine × taux) ; coût annuel donné en information.
 * (J) La pose est comprise dans les repères de la source (« coque posée », « béton coulé ») : pas de ligne de pose à part.
 * (J) S = longueur × largeur (dimensions hors tout), quelle que soit la forme du bassin.
 */
import type { DerivedQuantity, Notice, SeparateItem } from '../estimate';
import { entryBounds } from '../grid';
import { formatEuro } from '../i18n/format';
import { fr } from '../i18n/fr';
import { frPiscine } from '../i18n/fr-piscine';
import { frUrbanism } from '../i18n/fr-urbanism';
import { frTaxeAmenagement } from '../i18n/fr-taxe-amenagement';
import { roundCents } from '../money';
import { isIleDeFrance } from '../regions';
import type { EstimatorInput, Source } from '../schema';
import { TAXE_AMENAGEMENT_2026, computeTaxeAmenagement, taxeAmenagementItem } from '../taxe-amenagement';
import { rectangleArea } from './shared';
import type { DraftLine, ScoreRule, TradeComputation, TradeContext, TradeModule } from './types';

export const PISCINE_PROJECTS = ['nouvelle', 'renovation', 'spa'] as const;
export const PISCINE_TYPES = ['coque', 'beton', 'blocs', 'mini'] as const;
export const PISCINE_SHAPES = ['rectangle', 'arrondie', 'roman', 'libre'] as const;
/** Formes de catalogue (coque, kit, mini-piscine) : la forme libre se réalise en béton seulement. */
export const PISCINE_STANDARD_SHAPES = ['rectangle', 'arrondie', 'roman'] as const;
export const PISCINE_FINISHES = ['liner-bleu', 'liner-sable', 'liner-gris', 'liner-noir', 'membrane', 'carrelage'] as const;
export const PISCINE_TERRAINS = ['plat', 'pente', 'roche'] as const;
export const PISCINE_SAFETY = ['alarme', 'barriere', 'volet', 'couverture', 'abri'] as const;
export const PISCINE_COMFORT = ['pac', 'electrolyseur', 'led', 'robot', 'escalier'] as const;
export const PISCINE_RENOVATION_WORKS = ['revetement', 'securite', 'filtration', 'local-technique'] as const;
export const PISCINE_DECKS = ['beton-desactive', 'composite', 'pierre'] as const;
export const SPA_TYPES = ['rigide', 'encastrable'] as const;
export const PISCINE_SCHEDULES = ['cet-ete', 'an-prochain'] as const;

/** Une seule règle : 20 % pour tous les postes (bassin, rénovation, équipements, spa). */
export const PISCINE_VAT = { all: 'piscine' } as const;

/** (J) Profondeur moyenne retenue : milieu de la fourchette 1,20–1,50 m, pour un fond plat comme pour un fond en pente. */
export const POOL_MEAN_DEPTH = 1.35;
/** Bassin de 10 m² au plus : ni formalité ni taxe d'aménagement. */
export const SMALL_POOL_MAX_SURFACE = 10;
/** Jusqu'à 100 m² (non couverte, ou abri de 1,80 m au plus) : déclaration préalable. Au-delà, seuil non confirmé. */
export const DP_POOL_MAX_SURFACE = 100;
/** Repères de coût annuel de la source : moins de 25 m², puis 25 à 50 m². */
export const ANNUAL_COST_THRESHOLD = 25;
export const ANNUAL_COST_SOURCE_MAX = 50;

export const PISCINE_SOURCES = {
  urbanism: {
    label: 'Service-public.fr, fiche F1722 (piscine : autorisations d\'urbanisme)',
    url: 'https://www.service-public.gouv.fr/particuliers/vosdroits/F1722',
    date: '2026-12-10',
  },
} as const satisfies Record<string, Source>;

export const PISCINE_GRID = {
  base: (type: string, shape: string) => `base.${type}.${shape}`,
  surface: (type: string) => `surface.${type}`,
  finish: (finish: string) => `revetement.${finishGroup(finish)}`,
  earthworks: (terrain: string) => `terrassement.${terrain}`,
  soilStudy: 'etude-sol',
  filtration: 'equipement.filtration',
  plantRoom: 'equipement.local-technique',
  safety: (id: string) => `securite.${id}`,
  comfort: (id: string) => `confort.${id}`,
  deck: (material: string) => `plage.${material}`,
  spa: (tier: string) => `spa.${tier}`,
  spaInstall: 'spa.mise-en-place',
  annualCost: (bracket: string) => `cout-annuel.${bracket}`,
  taxValuePool: 'taxe-amenagement.valeur.piscine',
  taxCommunalRate: 'taxe-amenagement.taux-communal',
  taxDepartmentalRate: 'taxe-amenagement.taux-departemental',
  minimum: 'minimum-facturation',
} as const;

export const SPA_TIERS = ['rigide-2-4', 'rigide-5-6', 'rigide-7-8', 'encastrable'] as const;
export const ANNUAL_COST_BRACKETS = ['moins-de-25', '25-a-50'] as const;

/** Les quatre liners partagent un prix : seule la teinte change. */
export function finishGroup(finish: string): string {
  return finish.startsWith('liner-') ? 'liner' : finish;
}

/** (J) Spa rigide : 2 à 4 places, 5 et 6 places, 7 places et plus (les tranches de la source se chevauchent à 4 et 6). */
export function spaTier(type: string, places: number): (typeof SPA_TIERS)[number] {
  if (type === 'encastrable') return 'encastrable';
  if (places <= 4) return 'rigide-2-4';
  if (places <= 6) return 'rigide-5-6';
  return 'rigide-7-8';
}

/** Surface carrelée : fond et parois du rectangle longueur × largeur, à la profondeur moyenne. */
export function tiledSurface(length: number, width: number): number {
  return roundCents(length * width + 2 * (length + width) * POOL_MEAN_DEPTH);
}

export function poolVolume(surface: number): number {
  return Math.round(surface * POOL_MEAN_DEPTH * 10) / 10;
}

/** Formalité d'urbanisme d'un bassin (fiche F1722), selon sa surface ; l'abri est supposé bas (1,80 m au plus). */
export function poolUrbanismNotice(surface: number, enclosure: boolean): Notice {
  if (surface <= SMALL_POOL_MAX_SURFACE) {
    return {
      kind: 'urbanism',
      code: 'urbanism-aucune-formalite',
      severity: 'info',
      badge: 'aucune-formalite',
      title: frUrbanism.title(frUrbanism.badges['aucune-formalite']),
      text: [frPiscine.urbanismSmall(surface), frPiscine.urbanismClosing].join(' '),
      source: PISCINE_SOURCES.urbanism,
    };
  }
  const parts = [frPiscine.urbanismDp(surface)];
  if (enclosure) parts.push(frPiscine.urbanismHighEnclosure);
  parts.push(frPiscine.urbanismClosing);
  return {
    kind: 'urbanism',
    code: 'urbanism-dp',
    severity: 'warning',
    badge: 'dp',
    title: frUrbanism.title(frUrbanism.badges.dp),
    text: parts.join(' '),
    source: PISCINE_SOURCES.urbanism,
  };
}

function annualCostNotice(ctx: TradeContext, surface: number): Notice {
  const bracket = surface < ANNUAL_COST_THRESHOLD ? ANNUAL_COST_BRACKETS[0] : ANNUAL_COST_BRACKETS[1];
  const entry = ctx.grid.entry(PISCINE_GRID.annualCost(bracket));
  const [low, high] = entryBounds(entry);
  const range = frPiscine.annualRange(formatEuro(low), formatEuro(high));
  const text =
    surface < ANNUAL_COST_THRESHOLD
      ? frPiscine.annualCostSmall(range)
      : surface <= ANNUAL_COST_SOURCE_MAX
        ? frPiscine.annualCostMedium(range)
        : frPiscine.annualCostLarge(range);
  return { kind: 'info', code: 'piscine-cout-annuel', severity: 'info', text, source: entry.source };
}

function compute(ctx: TradeContext): TradeComputation {
  return ctx.option('projet') === 'spa' ? computeSpa(ctx) : computePool(ctx, ctx.option('projet') === 'renovation');
}

function computePool(ctx: TradeContext, renovation: boolean): TradeComputation {
  const { grid } = ctx;
  const vatRuleId = PISCINE_VAT.all;
  const length = ctx.number('longueur');
  const width = ctx.number('largeur');
  const surface = rectangleArea(length, width);
  const lines: DraftLine[] = [];
  const notices: Notice[] = [];
  const separate: SeparateItem[] = [];
  const internalWarnings: string[] = [];

  const flat = (id: string, label: string, category: DraftLine['category'], key: string): DraftLine => ({
    id,
    label,
    category,
    quantity: 1,
    unit: fr.units.flatFee,
    unitPriceHT: grid.price(key),
    gridKeys: [key],
    vatRuleId,
  });
  const perSquareMeter = (id: string, label: string, category: DraftLine['category'], key: string, area: number): DraftLine => ({
    id,
    label,
    category,
    quantity: area,
    unit: fr.units.squareMeter,
    unitPriceHT: grid.price(key),
    gridKeys: [key],
    vatRuleId,
  });
  const finishLine = (): DraftLine => {
    const finish = ctx.option('revetement');
    const key = PISCINE_GRID.finish(finish);
    const label = frPiscine.finish(ctx.label('revetement', finish));
    if (finish === 'carrelage') {
      const area = tiledSurface(length, width);
      return { ...perSquareMeter('revetement', label, 'supply', key, area), detail: frPiscine.tiledDetail(area) };
    }
    return perSquareMeter('revetement', label, 'supply', key, surface);
  };
  const safetyLine = (): DraftLine => {
    const safety = ctx.option('securite');
    return flat('securite', frPiscine.safety(ctx.label('securite', safety)), 'supply', PISCINE_GRID.safety(safety));
  };

  let enclosure = false;
  if (!renovation) {
    const type = ctx.option('type');
    const shapeField = type === 'beton' ? 'forme' : 'formeStandard';
    const shape = ctx.option(shapeField);
    const baseKey = PISCINE_GRID.base(type, shape);
    const surfaceKey = PISCINE_GRID.surface(type);
    lines.push({
      id: 'bassin',
      label: frPiscine.basin(type, ctx.label(shapeField, shape)),
      category: 'supply',
      quantity: 1,
      unit: fr.units.flatFee,
      unitPriceHT: roundCents(grid.price(baseKey) + surface * grid.price(surfaceKey)),
      gridKeys: [baseKey, surfaceKey],
      vatRuleId,
      detail: frPiscine.basinDetail(length, width, surface),
      main: true,
    });
    if (type === 'mini' && surface > SMALL_POOL_MAX_SURFACE) {
      notices.push({ kind: 'info', code: 'piscine-mini-trop-grande', severity: 'warning', text: frPiscine.miniTooLarge(surface) });
    }
    // Une coque et une mini-piscine sont livrées avec leur finition : pas de revêtement à ajouter.
    if (type === 'beton' || type === 'blocs') lines.push(finishLine());

    const terrain = ctx.option('terrain');
    lines.push({
      ...perSquareMeter('terrassement', frPiscine.earthworks(ctx.label('terrain', terrain)), 'civil', PISCINE_GRID.earthworks(terrain), surface),
      detail: frPiscine.earthworksDetail(poolVolume(surface)),
    });
    // (J) Étude de sol G1 retenue pour un terrain en pente ou rocheux.
    if (terrain !== 'plat') lines.push(flat('etude-sol', frPiscine.soilStudy, 'civil', PISCINE_GRID.soilStudy));
    // (J) Filtration et local technique : équipements de base de toute piscine neuve.
    lines.push(flat('filtration', frPiscine.filtration, 'supply', PISCINE_GRID.filtration));
    lines.push(flat('local-technique', frPiscine.plantRoom, 'supply', PISCINE_GRID.plantRoom));
    lines.push(safetyLine());
    enclosure = ctx.option('securite') === 'abri';
  } else {
    const works = new Set(ctx.options('travaux'));
    if (works.has('revetement')) lines.push(finishLine());
    if (works.has('securite')) lines.push(safetyLine());
    if (works.has('filtration')) lines.push(flat('filtration', frPiscine.filtration, 'supply', PISCINE_GRID.filtration));
    if (works.has('local-technique')) lines.push(flat('local-technique', frPiscine.plantRoom, 'supply', PISCINE_GRID.plantRoom));
  }

  for (const id of ctx.options('confort')) {
    lines.push(flat(`confort-${id}`, ctx.label('confort', id), 'option', PISCINE_GRID.comfort(id)));
  }
  const deck = ctx.numberOr('plageSurface', 0);
  if (deck > 0) {
    const material = ctx.option('plageMateriau');
    lines.push(perSquareMeter('plage', frPiscine.deck(ctx.label('plageMateriau', material)), 'civil', PISCINE_GRID.deck(material), deck));
  }

  // Rénovation dont aucun poste n'est chiffré : l'estimation passe « sur devis » plutôt que d'afficher 0 €.
  if (lines.length > 0 && lines.every((line) => line.unitPriceHT === 0)) {
    for (const line of lines) line.main = true;
  }
  if (lines.length === 0) {
    lines.push({
      id: 'a-preciser',
      label: frPiscine.toDefine,
      category: 'supply',
      quantity: 1,
      unit: fr.units.flatFee,
      unitPriceHT: 0,
      gridKeys: [],
      vatRuleId,
      main: true,
    });
  }

  const derived: DerivedQuantity[] = [
    { id: 'surface', label: frPiscine.derived.surface, value: surface, unit: fr.units.squareMeter },
    { id: 'volume', label: frPiscine.derived.volume, value: poolVolume(surface), unit: frPiscine.cubicMeter },
  ];
  if (deck > 0) derived.push({ id: 'deckSurface', label: frPiscine.derived.deck, value: deck, unit: fr.units.squareMeter });

  if (renovation) {
    notices.push({ kind: 'urbanism', code: 'urbanism-piscine-existante', severity: 'info', text: frPiscine.urbanismRenovation, source: PISCINE_SOURCES.urbanism });
  } else {
    notices.push(poolUrbanismNotice(surface, enclosure));
    notices.push({ kind: 'info', code: 'piscine-calendrier', severity: 'info', text: frPiscine.schedule(surface > SMALL_POOL_MAX_SURFACE) });
  }
  notices.push({ kind: 'legal', code: 'piscine-securite', severity: 'warning', text: frPiscine.safetyReminder });
  notices.push(annualCostNotice(ctx, surface));

  // Taxe d'aménagement d'un bassin neuf de plus de 10 m² : poste séparé, jamais additionné au total des travaux.
  if (!renovation && surface > SMALL_POOL_MAX_SURFACE) {
    const rateKeys = [PISCINE_GRID.taxCommunalRate, PISCINE_GRID.taxDepartmentalRate];
    const tax = computeTaxeAmenagement({
      surface,
      kind: 'piscine',
      ileDeFrance: isIleDeFrance(ctx.region.department),
      communalRate: grid.percent(PISCINE_GRID.taxCommunalRate),
      departmentalRate: grid.percent(PISCINE_GRID.taxDepartmentalRate),
      ratesAreDefaults: !grid.areCalibrated(rateKeys),
      values: { pool: grid.price(PISCINE_GRID.taxValuePool) },
    });
    separate.push(taxeAmenagementItem(tax));
    if (Number(ctx.today.slice(0, 4)) > TAXE_AMENAGEMENT_2026.year) {
      internalWarnings.push(frTaxeAmenagement.outdated(TAXE_AMENAGEMENT_2026.year));
    }
  }

  // Le brief ne donne aucun repère de durée de chantier : pas de délai indicatif chiffré.
  return { lines, derived, notices, separate, leadTime: null, internalWarnings, minimumBilling: { gridKey: PISCINE_GRID.minimum, vatRuleId } };
}

function computeSpa(ctx: TradeContext): TradeComputation {
  const { grid } = ctx;
  const vatRuleId = PISCINE_VAT.all;
  const places = ctx.number('spaPlaces');
  const type = ctx.option('spaType');
  const key = PISCINE_GRID.spa(spaTier(type, places));
  const lines: DraftLine[] = [
    {
      id: 'spa',
      label: frPiscine.spa(type, places),
      category: 'supply',
      quantity: 1,
      unit: fr.units.flatFee,
      unitPriceHT: grid.price(key),
      gridKeys: [key],
      vatRuleId,
      main: true,
    },
  ];
  // (J) La mise en place s'ajoute au spa rigide ; le prix du spa encastrable comprend son intégration.
  if (type === 'rigide' && ctx.flag('spaMiseEnPlace') === true) {
    lines.push({
      id: 'spa-mise-en-place',
      label: frPiscine.spaInstall,
      category: 'labor',
      quantity: 1,
      unit: fr.units.flatFee,
      unitPriceHT: grid.price(PISCINE_GRID.spaInstall),
      gridKeys: [PISCINE_GRID.spaInstall],
      vatRuleId,
    });
  }
  const notices: Notice[] = [
    {
      kind: 'urbanism',
      code: 'urbanism-aucune-formalite',
      severity: 'info',
      badge: 'aucune-formalite',
      title: frUrbanism.title(frUrbanism.badges['aucune-formalite']),
      text: frPiscine.urbanismSpa,
      source: PISCINE_SOURCES.urbanism,
    },
  ];
  return { lines, derived: [], notices, separate: [], leadTime: null, minimumBilling: { gridKey: PISCINE_GRID.minimum, vatRuleId } };
}

/** (J) Même barème que les deux premiers paliers du champ « délai » des autres métiers. */
const SCHEDULE_POINTS: Record<string, number> = { 'cet-ete': 30, 'an-prochain': 18 };

function score(input: EstimatorInput): ScoreRule[] {
  const schedule = input['calendrier'];
  if (typeof schedule !== 'string' || !(schedule in SCHEDULE_POINTS)) return [];
  return [{ label: frPiscine.scoreSchedule(schedule), points: SCHEDULE_POINTS[schedule] ?? 0 }];
}

export const piscineModule: TradeModule = {
  id: 'piscine',
  requiredGridKeys: [
    ...PISCINE_STANDARD_SHAPES.flatMap((shape) => ['coque', 'blocs', 'mini'].map((type) => PISCINE_GRID.base(type, shape))),
    ...PISCINE_SHAPES.map((shape) => PISCINE_GRID.base('beton', shape)),
    ...PISCINE_TYPES.map(PISCINE_GRID.surface),
    ...[...new Set(PISCINE_FINISHES.map(PISCINE_GRID.finish))],
    ...PISCINE_TERRAINS.map(PISCINE_GRID.earthworks),
    PISCINE_GRID.soilStudy,
    PISCINE_GRID.filtration,
    PISCINE_GRID.plantRoom,
    ...PISCINE_SAFETY.map(PISCINE_GRID.safety),
    ...PISCINE_COMFORT.map(PISCINE_GRID.comfort),
    ...PISCINE_DECKS.map(PISCINE_GRID.deck),
    ...SPA_TIERS.map(PISCINE_GRID.spa),
    PISCINE_GRID.spaInstall,
    ...ANNUAL_COST_BRACKETS.map(PISCINE_GRID.annualCost),
    PISCINE_GRID.taxValuePool,
    PISCINE_GRID.taxCommunalRate,
    PISCINE_GRID.taxDepartmentalRate,
    PISCINE_GRID.minimum,
  ],
  requiredVatRules: Object.values(PISCINE_VAT),
  requiredFields: {
    projet: PISCINE_PROJECTS,
    type: PISCINE_TYPES,
    travaux: PISCINE_RENOVATION_WORKS,
    forme: PISCINE_SHAPES,
    formeStandard: PISCINE_STANDARD_SHAPES,
    longueur: null,
    largeur: null,
    revetement: PISCINE_FINISHES,
    terrain: PISCINE_TERRAINS,
    securite: PISCINE_SAFETY,
    confort: PISCINE_COMFORT,
    plageSurface: null,
    plageMateriau: PISCINE_DECKS,
    spaPlaces: null,
    spaType: SPA_TYPES,
    spaMiseEnPlace: null,
    calendrier: PISCINE_SCHEDULES,
  },
  offers: null,
  compute,
  score,
};
