/**
 * Extension, surélévation, garage accolé, pièce vitrée et maison à ossature bois.
 * Formule : S × €/m²[technique][finition] × k_type × k_usage × k_toiture + baies + mur porteur
 *           + fondations spéciales + jonction de toiture (+ plomberie d'une pièce d'eau)
 *           + honoraires d'architecte (surface totale > 150 m² ou sur option) + étude thermique (S ≥ 50 m²).
 * La taxe d'aménagement est estimée à part, hors total. Le coefficient régional est appliqué par le moteur.
 *
 * Répartition : le prix au m² du clos-couvert donne la ligne « gros œuvre et clos-couvert » ; l'écart
 * entre le prix au m² de la finition choisie et celui du clos-couvert donne « second œuvre et finitions ».
 *
 * (J) Décisions où le cahier des charges ne tranche pas :
 * - « prêt à finir » n'a aucun repère de prix : son second œuvre reste à 0 (« sur devis ») ;
 * - les coefficients d'usage, de toiture et de pièce vitrée n'ont pas de source : neutres (0 %) ;
 * - les baies standard sont comprises dans le prix au m² : seule la grande largeur a une ligne ;
 * - la plomberie d'une pièce d'eau n'a pas de repère isolé : ligne à 0 (« sur devis ») ;
 * - un garage accolé ne crée pas de surface de plancher : TVA à 20 % (construction nouvelle), et il n'entre
 *   pas dans la surface totale qui déclenche l'architecte ;
 * - honoraires et études : TVA à 20 % (prestations intellectuelles) ;
 * - abattement de la taxe d'aménagement seulement si le visiteur déclare une résidence principale.
 */
import type { DerivedQuantity, Notice, SeparateItem } from '../estimate';
import { fr } from '../i18n/fr';
import { frExtension } from '../i18n/fr-extension';
import { frTaxeAmenagement } from '../i18n/fr-taxe-amenagement';
import { isIleDeFrance } from '../regions';
import { TAXE_AMENAGEMENT_2026, computeTaxeAmenagement, taxeAmenagementItem } from '../taxe-amenagement';
import type { UrbanismResult } from '../urbanism';
import { assessUrbanism, urbanismNotice } from '../urbanism';
import { leadTime, readZoneU } from './shared';
import type { DraftLine, TradeComputation, TradeContext, TradeModule } from './types';

const t = frExtension;

export const EXTENSION_TYPES = ['plain-pied', 'surelevation', 'garage', 'piece-vitree', 'maison-ossature-bois'] as const;
export const EXTENSION_USAGES = ['sejour', 'chambre', 'suite', 'cuisine', 'bureau'] as const;
export const EXTENSION_TECHNIQUES = ['ossature-bois', 'maconnerie', 'conseil'] as const;
export const EXTENSION_ROOFS = ['plate', 'monopente', 'deux-pans'] as const;
export const EXTENSION_FINISHES = ['clos-couvert', 'pret-a-finir', 'cle-en-main'] as const;
export const EXTENSION_TERRAINS = ['plat', 'pente', 'argileux', 'ne-sait-pas'] as const;
export const WOOD_HOUSE_FORMULAS = ['kit', 'hors-d-eau-hors-d-air', 'cle-en-main'] as const;
/** Pièces d'eau : elles ajoutent le forfait plomberie. */
export const WET_ROOMS: ReadonlySet<string> = new Set(['suite', 'cuisine']);

export const EXTENSION_VAT = {
  /** 20 % : surface de plancher augmentée de plus de 10 %, garage ou construction neuve. */
  newSurface: 'extension-creation-surface',
  /** 10 % : augmentation de 10 % au plus, logement achevé depuis plus de 2 ans (20 % sinon). */
  smallIncrease: 'extension-faible-augmentation',
  /** 20 % : honoraires et études. */
  studies: 'extension-etudes',
} as const;

/** Seuils réglementaires lus par le module (TVA, RE2020, étude thermique). */
export const EXTENSION_THRESHOLDS = {
  /** Augmentation de surface de plancher au-delà de laquelle la TVA passe à 20 % (BOFiP § 440). */
  maxReducedVatIncrease: 0.1,
  /** Surface créée à partir de laquelle l'étude thermique est comptée. */
  thermalStudyFrom: 50,
  /** Au-delà : RE2020 complète. */
  re2020FullAbove: 80,
} as const;

export const EXTENSION_GRID = {
  price: (technique: string, finish: string) => `prix.${technique}.${finish}`,
  garage: 'prix.garage',
  house: (formula: string) => `maison.${formula}`,
  typeCoefficient: (type: string) => `coef.type.${type}`,
  usageCoefficient: (usage: string) => `coef.usage.${usage}`,
  roofCoefficient: (roof: string) => `coef.toiture.${roof}`,
  wideBay: 'baie.grande-largeur',
  standardBay: 'baie.standard',
  loadBearingWall: 'mur-porteur',
  foundations: 'fondations-speciales.extension',
  houseFoundations: 'fondations-speciales.maison',
  roofJunction: 'jonction-toiture',
  plumbing: 'plomberie.piece-d-eau',
  connections: 'raccordements.maison',
  soilStudy: 'etude-sol.g2',
  thermalStudy: 'etude-thermique',
  architect: 'honoraires.architecte',
  insurance: 'dommages-ouvrage',
  taxValueOutsideIdf: 'taxe-amenagement.valeur.hors-idf',
  taxValueIdf: 'taxe-amenagement.valeur.idf',
  taxCommunalRate: 'taxe-amenagement.taux-communal',
  taxDepartmentalRate: 'taxe-amenagement.taux-departemental',
  minimum: 'minimum-facturation',
} as const;

/** Types d'extension qui se raccordent à la toiture et au mur de la maison existante. */
const ATTACHED_AT_GROUND = new Set(['plain-pied', 'garage', 'piece-vitree']);
/** Types qui portent la question d'usage et de finition. */
const LIVING_TYPES = new Set(['plain-pied', 'surelevation', 'piece-vitree']);
/** Types qui ont un coefficient de prix propre. */
const TYPE_COEFFICIENTS = ['surelevation', 'piece-vitree'] as const;

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function sumHT(lines: readonly DraftLine[]): number {
  return lines.reduce((sum, line) => sum + line.quantity * line.unitPriceHT, 0);
}

interface Coefficients {
  factor: number;
  keys: string[];
  details: string[];
}

/** Coefficients du prix au m² ; une ligne de détail seulement pour un coefficient non nul. */
function coefficients(ctx: TradeContext, type: string, usage: string | null, roof: string): Coefficients {
  const out: Coefficients = { factor: 1, keys: [], details: [] };
  const apply = (key: string, label: string): void => {
    const pct = ctx.grid.percent(key);
    out.factor *= 1 + pct;
    out.keys.push(key);
    if (pct !== 0) out.details.push(t.coefficient(label, pct));
  };
  if ((TYPE_COEFFICIENTS as readonly string[]).includes(type)) apply(EXTENSION_GRID.typeCoefficient(type), t.typeCoefficient(ctx.label('type', type)));
  if (usage !== null) apply(EXTENSION_GRID.usageCoefficient(usage), t.usageCoefficient(ctx.label('usage', usage)));
  apply(EXTENSION_GRID.roofCoefficient(roof), t.roofCoefficient(ctx.label('toiture', roof)));
  return out;
}

function fixedLine(ctx: TradeContext, id: string, label: string, key: string, vatRuleId: string, category: DraftLine['category']): DraftLine {
  return { id, label, category, quantity: 1, unit: fr.units.flatFee, unitPriceHT: ctx.grid.price(key), gridKeys: [key], vatRuleId };
}

/** Honoraires d'architecte : pourcentage du montant HT des travaux déjà chiffrés. */
function architectLine(ctx: TradeContext, works: readonly DraftLine[]): DraftLine {
  const pct = ctx.grid.percent(EXTENSION_GRID.architect);
  const base = sumHT(works);
  return {
    id: 'architecte',
    label: t.architect,
    category: 'admin',
    quantity: 1,
    unit: fr.units.flatFee,
    unitPriceHT: pct * base,
    gridKeys: [EXTENSION_GRID.architect],
    vatRuleId: EXTENSION_VAT.studies,
    // Le détail montre la base après coefficient régional, comme les lignes de travaux affichées.
    detail: t.architectDetail(pct, Math.round(base * ctx.region.coefficient)),
  };
}

function re2020Notice(surface: number): Notice {
  const text =
    surface < EXTENSION_THRESHOLDS.thermalStudyFrom
      ? t.notices.re2020Means(surface)
      : surface <= EXTENSION_THRESHOLDS.re2020FullAbove
        ? t.notices.re2020Light(surface)
        : t.notices.re2020Full(surface);
  return { kind: 'info', code: 'extension-re2020', severity: 'info', text };
}

function taxItem(ctx: TradeContext, surface: number, existingSurface: number, warnings: string[]): SeparateItem {
  const { grid } = ctx;
  const rateKeys = [EXTENSION_GRID.taxCommunalRate, EXTENSION_GRID.taxDepartmentalRate];
  const tax = computeTaxeAmenagement({
    surface,
    kind: 'construction',
    ileDeFrance: isIleDeFrance(ctx.region.department),
    communalRate: grid.percent(EXTENSION_GRID.taxCommunalRate),
    departmentalRate: grid.percent(EXTENSION_GRID.taxDepartmentalRate),
    ratesAreDefaults: !grid.areCalibrated(rateKeys),
    primaryResidence: ctx.flag('residencePrincipale') === true,
    existingSurface,
    values: { outsideIdf: grid.price(EXTENSION_GRID.taxValueOutsideIdf), idf: grid.price(EXTENSION_GRID.taxValueIdf) },
  });
  if (Number(ctx.today.slice(0, 4)) > TAXE_AMENAGEMENT_2026.year) warnings.push(frTaxeAmenagement.outdated(TAXE_AMENAGEMENT_2026.year));
  return taxeAmenagementItem(tax);
}

function leadTimeText(urbanism: UrbanismResult, technique: string | null): string {
  const instruction = urbanism.formality === 'dp' ? t.leadTime.dp : urbanism.formality === 'pc' ? t.leadTime.pc : t.leadTime.none;
  if (technique === null) return `${instruction} ${t.leadTime.house}`;
  const site = technique === 'ossature-bois' ? t.leadTime.wood : technique === 'maconnerie' ? t.leadTime.masonry : t.leadTime.unknown;
  return `${instruction} ${site}`;
}

const VISIT_NOTICE: Notice = { kind: 'info', code: 'extension-visite', severity: 'info', text: t.notices.visit };

function computeExtension(ctx: TradeContext, type: string): TradeComputation {
  const { grid } = ctx;
  const surface = ctx.number('surfaceCreee');
  const existing = ctx.number('surfaceHabitableActuelle');
  const roof = ctx.option('toiture');
  const technique = ctx.optionOr('technique', 'conseil');
  const garage = type === 'garage';
  const raising = type === 'surelevation';
  const living = LIVING_TYPES.has(type);
  const usage = living ? ctx.optionOr('usage', 'sejour') : null;
  const finish = living ? ctx.optionOr('finition', 'cle-en-main') : 'cle-en-main';
  const terrain = raising ? null : ctx.optionOr('terrain', 'ne-sait-pas');
  const bays = ctx.numberOr('baies', 0);
  const wideBays = bays > 0 && ctx.flag('baieGrandeLargeur') === true;

  // TVA : une augmentation de plus de 10 % de la surface de plancher relève du taux normal.
  const increase = surface / existing;
  const smallIncrease = !garage && increase <= EXTENSION_THRESHOLDS.maxReducedVatIncrease;
  const vatRuleId = smallIncrease ? EXTENSION_VAT.smallIncrease : EXTENSION_VAT.newSurface;
  const totalAfter = garage ? existing : existing + surface;

  const lines: DraftLine[] = [];
  const notices: Notice[] = [];
  const internalWarnings: string[] = [];
  const coefs = coefficients(ctx, type, usage, roof);
  const detail = coefs.details.length > 0 ? { detail: t.coefficientsDetail(coefs.details) } : {};
  const techniqueLabel = technique === 'conseil' ? t.undecidedTechnique : ctx.label('technique', technique);

  if (garage) {
    lines.push({
      id: 'garage',
      label: t.garage(techniqueLabel),
      category: 'supply',
      quantity: surface,
      unit: fr.units.squareMeter,
      unitPriceHT: grid.price(EXTENSION_GRID.garage) * coefs.factor,
      gridKeys: [EXTENSION_GRID.garage, ...coefs.keys],
      vatRuleId,
      main: true,
      ...detail,
    });
  } else {
    const shellKey = EXTENSION_GRID.price(technique, 'clos-couvert');
    const shellPrice = grid.price(shellKey);
    lines.push({
      id: 'gros-oeuvre',
      label: t.shell(type, techniqueLabel),
      category: 'supply',
      quantity: surface,
      unit: fr.units.squareMeter,
      unitPriceHT: shellPrice * coefs.factor,
      gridKeys: [shellKey, ...coefs.keys],
      vatRuleId,
      main: true,
      ...detail,
    });
    if (finish !== 'clos-couvert') {
      const finishKey = EXTENSION_GRID.price(technique, finish);
      const finishPrice = grid.price(finishKey);
      if (finishPrice > 0 && finishPrice <= shellPrice) internalWarnings.push(`Grille : ${finishKey} ne dépasse pas ${shellKey}.`);
      lines.push({
        id: 'second-oeuvre',
        label: t.finishing(ctx.label('finition', finish)),
        category: 'supply',
        quantity: surface,
        unit: fr.units.squareMeter,
        unitPriceHT: finishPrice > shellPrice ? (finishPrice - shellPrice) * coefs.factor : 0,
        gridKeys: [finishKey, shellKey, ...coefs.keys],
        vatRuleId,
      });
      if (finish === 'pret-a-finir') notices.push({ kind: 'info', code: 'extension-pret-a-finir', severity: 'info', text: t.notices.finishing });
    }
  }

  if (usage !== null && WET_ROOMS.has(usage)) {
    lines.push({ ...fixedLine(ctx, 'plomberie', t.plumbing(ctx.label('usage', usage)), EXTENSION_GRID.plumbing, vatRuleId, 'supply') });
  }

  if (bays > 0) {
    // Les baies standard sont comprises dans le prix au m² : une ligne seulement si la grille fixe un prix.
    const key = wideBays ? EXTENSION_GRID.wideBay : EXTENSION_GRID.standardBay;
    const price = grid.price(key);
    if (price > 0) {
      lines.push({
        id: 'baies',
        label: wideBays ? t.wideBays : t.bays,
        category: 'supply',
        quantity: bays,
        unit: fr.units.unit,
        unitPriceHT: price,
        gridKeys: [key],
        vatRuleId,
      });
    }
  }

  if (!raising && ctx.flag('murPorteur') === true) {
    lines.push(fixedLine(ctx, 'mur-porteur', t.loadBearingWall, EXTENSION_GRID.loadBearingWall, vatRuleId, 'civil'));
  }
  if (terrain === 'pente' || terrain === 'argileux') {
    lines.push(fixedLine(ctx, 'fondations', t.specialFoundations, EXTENSION_GRID.foundations, vatRuleId, 'civil'));
  }
  if (ATTACHED_AT_GROUND.has(type)) {
    lines.push(fixedLine(ctx, 'jonction-toiture', t.roofJunction, EXTENSION_GRID.roofJunction, vatRuleId, 'civil'));
  }

  // Urbanisme : extension accolée, seuil de 40 m² en zone U, architecte au-delà de 150 m² au total.
  const urbanism = assessUrbanism({ footprint: surface, zoneU: readZoneU(ctx), attached: true, totalFloorAreaAfter: totalAfter });
  notices.push(urbanismNotice(urbanism));

  const works = [...lines];
  const wantsArchitect = ctx.flag('architecte') === true;
  if (urbanism.architectRequired || wantsArchitect) {
    lines.push(architectLine(ctx, works));
    if (!urbanism.architectRequired) notices.push({ kind: 'info', code: 'extension-architecte-option', severity: 'info', text: t.notices.architectOptional });
  }
  if (!garage && surface >= EXTENSION_THRESHOLDS.thermalStudyFrom) {
    lines.push(fixedLine(ctx, 'etude-thermique', t.thermalStudy, EXTENSION_GRID.thermalStudy, EXTENSION_VAT.studies, 'admin'));
  }

  notices.push({
    kind: 'vat',
    code: garage ? 'extension-vat-garage' : smallIncrease ? 'extension-vat-small-increase' : 'extension-vat-increase',
    severity: 'info',
    text: garage ? t.notices.vatGarage : smallIncrease ? t.notices.vatSmall(surface, increase) : t.notices.vatIncrease(surface, increase),
  });
  notices.push(garage ? { kind: 'info', code: 'extension-re2020', severity: 'info', text: t.notices.re2020Garage } : re2020Notice(surface));
  if (raising) notices.push({ kind: 'info', code: 'extension-surelevation', severity: 'warning', text: t.notices.raising });
  if (terrain === 'ne-sait-pas') notices.push({ kind: 'info', code: 'extension-sol', severity: 'info', text: t.notices.soilUnknown });
  if (technique === 'conseil') notices.push({ kind: 'info', code: 'extension-technique', severity: 'info', text: t.notices.technique });
  notices.push(VISIT_NOTICE);

  const derived: DerivedQuantity[] = [
    { id: 'surface', label: t.derived.createdSurface, value: surface, unit: fr.units.squareMeter },
    { id: 'totalFloorArea', label: fr.derived.totalFloorArea, value: totalAfter, unit: fr.units.squareMeter },
  ];
  if (!garage) derived.push({ id: 'floorAreaIncrease', label: fr.derived.floorAreaIncrease, value: round1(increase * 100), unit: '%' });

  return {
    lines,
    derived,
    notices,
    separate: [taxItem(ctx, surface, existing, internalWarnings)],
    leadTime: leadTime(null, null, leadTimeText(urbanism, technique)),
    internalWarnings,
    minimumBilling: { gridKey: EXTENSION_GRID.minimum, vatRuleId },
  };
}

/** Assurance dommages-ouvrage d'une maison neuve : poste hors total, calculé sur les travaux chiffrés. */
function insuranceItem(ctx: TradeContext, works: readonly DraftLine[]): SeparateItem {
  const entry = ctx.grid.entry(EXTENSION_GRID.insurance);
  const pct = ctx.grid.percent(EXTENSION_GRID.insurance);
  const [low, high] = Array.isArray(entry.value) ? [entry.value[0] / 100, entry.value[1] / 100] : [pct, pct];
  const costTTC = sumHT(works) * ctx.region.coefficient * 1.2;
  return {
    id: 'dommages-ouvrage',
    kind: 'other',
    label: t.insurance.label,
    amount: pct > 0 && costTTC > 0 ? Math.round(costTTC * pct) : null,
    assumptions: [t.insurance.rate(low, high), t.insurance.base(Math.round(costTTC)), t.insurance.mandatory, t.insurance.notInTotal],
    source: entry.source,
  };
}

function computeHouse(ctx: TradeContext): TradeComputation {
  const { grid } = ctx;
  const surface = ctx.number('surfaceMaison');
  const formula = ctx.option('formule');
  const roof = ctx.option('toiture');
  const terrain = ctx.optionOr('terrain', 'ne-sait-pas');
  const vatRuleId = EXTENSION_VAT.newSurface;
  const coefs = coefficients(ctx, 'maison-ossature-bois', null, roof);
  const houseKey = EXTENSION_GRID.house(formula);
  const internalWarnings: string[] = [];

  const lines: DraftLine[] = [
    {
      id: 'maison',
      label: t.house(ctx.label('formule', formula)),
      category: 'supply',
      quantity: surface,
      unit: fr.units.squareMeter,
      unitPriceHT: grid.price(houseKey) * coefs.factor,
      gridKeys: [houseKey, ...coefs.keys],
      vatRuleId,
      main: true,
      ...(coefs.details.length > 0 ? { detail: t.coefficientsDetail(coefs.details) } : {}),
    },
  ];
  if (terrain === 'pente' || terrain === 'argileux') {
    lines.push(fixedLine(ctx, 'fondations', t.specialFoundations, EXTENSION_GRID.houseFoundations, vatRuleId, 'civil'));
  }
  lines.push(fixedLine(ctx, 'raccordements', t.connections, EXTENSION_GRID.connections, vatRuleId, 'civil'));
  const works = [...lines];
  lines.push(fixedLine(ctx, 'etude-sol', t.soilStudy, EXTENSION_GRID.soilStudy, EXTENSION_VAT.studies, 'admin'));

  // Maison neuve : non accolée, la surface de la maison est toute la surface de plancher.
  const urbanism = assessUrbanism({ footprint: surface, zoneU: null, attached: false, totalFloorAreaAfter: surface });
  if (urbanism.architectRequired || ctx.flag('architecte') === true) lines.push(architectLine(ctx, works));
  lines.push(fixedLine(ctx, 'etude-thermique', t.thermalStudy, EXTENSION_GRID.thermalStudy, EXTENSION_VAT.studies, 'admin'));

  const notices: Notice[] = [
    urbanismNotice(urbanism),
    { kind: 'vat', code: 'extension-vat-house', severity: 'info', text: t.notices.vatHouse },
    { kind: 'info', code: 'extension-re2020', severity: 'info', text: t.notices.re2020House },
  ];
  if (formula === 'kit') notices.push({ kind: 'info', code: 'extension-kit', severity: 'warning', text: t.notices.kit });
  if (terrain === 'ne-sait-pas') notices.push({ kind: 'info', code: 'extension-sol', severity: 'info', text: t.notices.soilStudyIncluded });
  notices.push(VISIT_NOTICE);

  return {
    lines,
    derived: [{ id: 'surface', label: t.derived.houseSurface, value: surface, unit: fr.units.squareMeter }],
    notices,
    separate: [taxItem(ctx, surface, 0, internalWarnings), insuranceItem(ctx, works)],
    leadTime: leadTime(null, null, leadTimeText(urbanism, null)),
    internalWarnings,
    minimumBilling: { gridKey: EXTENSION_GRID.minimum, vatRuleId },
  };
}

function compute(ctx: TradeContext): TradeComputation {
  const type = ctx.option('type');
  return type === 'maison-ossature-bois' ? computeHouse(ctx) : computeExtension(ctx, type);
}

export const extensionModule: TradeModule = {
  id: 'extension',
  requiredGridKeys: [
    ...EXTENSION_TECHNIQUES.flatMap((technique) => EXTENSION_FINISHES.map((finish) => EXTENSION_GRID.price(technique, finish))),
    EXTENSION_GRID.garage,
    ...WOOD_HOUSE_FORMULAS.map(EXTENSION_GRID.house),
    ...TYPE_COEFFICIENTS.map(EXTENSION_GRID.typeCoefficient),
    ...EXTENSION_USAGES.map(EXTENSION_GRID.usageCoefficient),
    ...EXTENSION_ROOFS.map(EXTENSION_GRID.roofCoefficient),
    EXTENSION_GRID.wideBay,
    EXTENSION_GRID.standardBay,
    EXTENSION_GRID.loadBearingWall,
    EXTENSION_GRID.foundations,
    EXTENSION_GRID.houseFoundations,
    EXTENSION_GRID.roofJunction,
    EXTENSION_GRID.plumbing,
    EXTENSION_GRID.connections,
    EXTENSION_GRID.soilStudy,
    EXTENSION_GRID.thermalStudy,
    EXTENSION_GRID.architect,
    EXTENSION_GRID.insurance,
    EXTENSION_GRID.taxValueOutsideIdf,
    EXTENSION_GRID.taxValueIdf,
    EXTENSION_GRID.taxCommunalRate,
    EXTENSION_GRID.taxDepartmentalRate,
    EXTENSION_GRID.minimum,
  ],
  requiredVatRules: Object.values(EXTENSION_VAT),
  requiredFields: {
    type: EXTENSION_TYPES,
    usage: EXTENSION_USAGES,
    surfaceCreee: null,
    surfaceHabitableActuelle: null,
    technique: EXTENSION_TECHNIQUES,
    toiture: EXTENSION_ROOFS,
    finition: EXTENSION_FINISHES,
    baies: null,
    baieGrandeLargeur: null,
    murPorteur: null,
    terrain: EXTENSION_TERRAINS,
    architecte: null,
    surfaceMaison: null,
    formule: WOOD_HOUSE_FORMULAS,
    residencePrincipale: null,
  },
  offers: null,
  compute,
};
