/**
 * Véranda (brief, métier 3).
 * Formule : S × €/m²[structure][gamme] × coef_toit × coef_vitrage + ouvrants + options + dalle (S × €/m²)
 *           + pose + dossier d'urbanisme (forfait). La taxe d'aménagement est estimée à part, hors total.
 * (J) Le champ `gamme` est ajouté aux entrées du brief : la formule en a besoin.
 */
import type { DerivedQuantity, Notice, SeparateItem } from '../estimate';
import { fr } from '../i18n/fr';
import { frVeranda } from '../i18n/fr-veranda';
import { frUrbanism } from '../i18n/fr-urbanism';
import { frTaxeAmenagement } from '../i18n/fr-taxe-amenagement';
import { isIleDeFrance } from '../regions';
import { TAXE_AMENAGEMENT_2026, computeTaxeAmenagement, taxeAmenagementItem } from '../taxe-amenagement';
import { assessUrbanism, urbanismNotice } from '../urbanism';
import { GAMME_OFFERS, GAMME_TIERS, laborLines, leadTime, readZoneU, rectangleArea } from './shared';
import type { DraftLine, TradeComputation, TradeContext, TradeModule } from './types';

export const VERANDA_PROJECTS = ['creation', 'remplacement', 'renovation-toit'] as const;
export const VERANDA_STRUCTURES = ['alu', 'pvc', 'bois', 'acier'] as const;
export const VERANDA_ROOFS = ['verre', 'polycarbonate', 'toit-plein-isole', 'mixte'] as const;
export const VERANDA_OPENINGS = ['coulissant', 'galandage', 'frappe'] as const;
export const VERANDA_GLAZINGS = ['standard', 'controle-solaire', 'renforce'] as const;
export const VERANDA_COMFORT = ['clim', 'poele', 'plancher-chauffant', 'stores', 'volets'] as const;

export const VERANDA_VAT = {
  /** 10 % : surface créée ≤ 9 m² et augmentation ≤ 10 %, logement de plus de 2 ans. */
  smallExtension: 'veranda-extension-limitee',
  /** 20 % : création de surface au-delà de ces seuils. */
  newSurface: 'veranda-creation-surface',
  /** 10 % : travaux sur une véranda existante (remplacement, toit), logement de plus de 2 ans. (J) */
  existing: 'veranda-existante',
  /** 20 % : constitution du dossier d'urbanisme (prestation intellectuelle). (J) */
  file: 'veranda-dossier-urbanisme',
} as const;

/** Seuils du taux réduit pour une création de surface. */
export const VERANDA_REDUCED_VAT_LIMITS = { maxCreatedSurface: 9, maxIncrease: 0.1 } as const;

export const VERANDA_GRID = {
  base: (structure: string, gamme: string) => `base.${structure}.${gamme}`,
  roofCoefficient: (id: string) => `coef.toit.${id}`,
  glazingCoefficient: (id: string) => `coef.vitrage.${id}`,
  opening: (id: string) => `ouvrant.${id}`,
  comfortFlat: (id: string) => `confort.${id}`,
  blind: 'confort.store',
  shutter: 'confort.volet',
  slab: 'sol.dalle',
  hourlyRate: 'pose.taux-horaire',
  fileDp: 'urbanisme.dossier-dp',
  filePc: 'urbanisme.dossier-pc',
  removal: 'depose.forfait',
  roofRenovation: (id: string) => `renovation-toit.${id}`,
  taxValueOutsideIdf: 'taxe-amenagement.valeur.hors-idf',
  taxValueIdf: 'taxe-amenagement.valeur.idf',
  taxCommunalRate: 'taxe-amenagement.taux-communal',
  taxDepartmentalRate: 'taxe-amenagement.taux-departemental',
  minimum: 'minimum-facturation',
} as const;

/** (J) Jours de pose selon la surface, dans la fourchette info.fr « 3 à 6 jours ». */
export function verandaInstallDays(surface: number): number {
  if (surface <= 10) return 3;
  if (surface <= 16) return 4;
  if (surface <= 25) return 5;
  return 6;
}

/** (J) « Store par ouverture » : une ouverture = une baie de deux vantaux. */
export function verandaOpeningCount(leaves: number): number {
  return Math.max(1, Math.ceil(leaves / 2));
}

function compute(ctx: TradeContext): TradeComputation {
  const { grid } = ctx;
  const project = ctx.option('projet');
  const roof = ctx.option('toit');
  const glazing = ctx.optionOr('vitrage', 'standard');
  const opening = ctx.optionOr('ouvertures', 'coulissant');
  const leaves = ctx.numberOr('vantaux', 2);
  const comfort = ctx.options('confort');
  const ground = ctx.optionOr('sol', 'dalle-existante');
  const surface = rectangleArea(ctx.number('largeur'), ctx.number('avancee'));
  const existingRaw = ctx.input['surfaceHabitableActuelle'];
  const existing = existingRaw === undefined ? null : ctx.number('surfaceHabitableActuelle');
  const creation = project === 'creation';
  const roofOnly = project === 'renovation-toit';

  // TVA : taux réduit seulement si la surface créée reste ≤ 9 m² ET augmente le bâtiment de 10 % au plus.
  const increase = existing !== null && existing > 0 ? surface / existing : null;
  const smallExtension =
    surface <= VERANDA_REDUCED_VAT_LIMITS.maxCreatedSurface &&
    increase !== null &&
    increase <= VERANDA_REDUCED_VAT_LIMITS.maxIncrease;
  const vatRuleId = creation ? (smallExtension ? VERANDA_VAT.smallExtension : VERANDA_VAT.newSurface) : VERANDA_VAT.existing;

  const lines: DraftLine[] = [];
  const notices: Notice[] = [];
  const separate: SeparateItem[] = [];
  const internalWarnings: string[] = [];
  const derived: DerivedQuantity[] = [{ id: 'surface', label: fr.derived.surface, value: surface, unit: fr.units.squareMeter }];

  if (roofOnly) {
    const key = VERANDA_GRID.roofRenovation(roof);
    lines.push({
      id: 'renovation-toit',
      label: frVeranda.roofRenovation(ctx.label('toit', roof)),
      category: 'supply',
      quantity: surface,
      unit: fr.units.squareMeter,
      unitPriceHT: grid.price(key),
      gridKeys: [key],
      vatRuleId,
      main: true,
    });
  } else {
    const structure = ctx.option('structure');
    const gamme = ctx.option('gamme');
    const baseKey = VERANDA_GRID.base(structure, gamme);
    const keys = [baseKey];
    const details: string[] = [];
    let unit = grid.price(baseKey);
    if (roof !== 'verre') {
      const key = VERANDA_GRID.roofCoefficient(roof);
      const pct = grid.percent(key);
      unit *= 1 + pct;
      keys.push(key);
      if (pct !== 0) details.push(frVeranda.roofCoefficient(ctx.label('toit', roof), pct));
    }
    if (glazing !== 'standard') {
      const key = VERANDA_GRID.glazingCoefficient(glazing);
      const pct = grid.percent(key);
      unit *= 1 + pct;
      keys.push(key);
      if (pct !== 0) details.push(frVeranda.glazingCoefficient(ctx.label('vitrage', glazing), pct));
    }
    lines.push({
      id: 'structure',
      label: frVeranda.structure(ctx.label('structure', structure), ctx.label('gamme', gamme)),
      category: 'supply',
      quantity: surface,
      unit: fr.units.squareMeter,
      unitPriceHT: unit,
      gridKeys: keys,
      vatRuleId,
      main: true,
      ...(details.length > 0 ? { detail: frVeranda.structureDetail(details) } : {}),
    });

    // (J) Le prix au m² comprend des ouvrants standard : la ligne n'apparaît que si la grille fixe un supplément.
    const openingKey = VERANDA_GRID.opening(opening);
    const openingPrice = grid.price(openingKey);
    if (openingPrice > 0) {
      lines.push({
        id: 'ouvrants',
        label: frVeranda.openings(leaves, ctx.label('ouvertures', opening)),
        category: 'supply',
        quantity: leaves,
        unit: fr.units.unit,
        unitPriceHT: openingPrice,
        gridKeys: [openingKey],
        vatRuleId,
      });
    }
  }

  for (const item of comfort) {
    if (item === 'stores' || item === 'volets') {
      const blinds = item === 'stores';
      const key = blinds ? VERANDA_GRID.blind : VERANDA_GRID.shutter;
      const quantity = blinds ? verandaOpeningCount(leaves) : leaves;
      lines.push({
        id: `confort-${item}`,
        label: blinds ? frVeranda.blinds(quantity) : frVeranda.shutters(quantity),
        category: 'option',
        quantity,
        unit: fr.units.unit,
        unitPriceHT: grid.price(key),
        gridKeys: [key],
        vatRuleId,
      });
    } else {
      const key = VERANDA_GRID.comfortFlat(item);
      lines.push({
        id: `confort-${item}`,
        label: fr.lines.option(ctx.label('confort', item)),
        category: 'option',
        quantity: 1,
        unit: fr.units.flatFee,
        unitPriceHT: grid.price(key),
        gridKeys: [key],
        vatRuleId,
      });
    }
  }

  if (!roofOnly) {
    if (ground === 'dalle-a-creer') {
      lines.push({
        id: 'sol',
        label: frVeranda.slab,
        category: 'civil',
        quantity: surface,
        unit: fr.units.squareMeter,
        unitPriceHT: grid.price(VERANDA_GRID.slab),
        gridKeys: [VERANDA_GRID.slab],
        vatRuleId,
      });
    }
    if (project === 'remplacement') {
      lines.push({
        id: 'depose',
        label: frVeranda.removal,
        category: 'civil',
        quantity: 1,
        unit: fr.units.flatFee,
        unitPriceHT: grid.price(VERANDA_GRID.removal),
        gridKeys: [VERANDA_GRID.removal],
        vatRuleId,
      });
    }
    const days = verandaInstallDays(surface);
    lines.push(...laborLines(ctx, { days, vatRuleId, hourlyKey: VERANDA_GRID.hourlyRate }));
    derived.push({ id: 'installDays', label: fr.derived.installDays, value: days, unit: '' });
  }

  if (creation) {
    const totalAfter = existing !== null ? existing + surface : null;
    const urbanism = assessUrbanism({
      footprint: surface,
      zoneU: readZoneU(ctx),
      attached: true,
      totalFloorAreaAfter: totalAfter,
    });
    notices.push(urbanismNotice(urbanism));
    if (urbanism.formality !== 'none') {
      const permit = urbanism.formality === 'pc';
      const key = permit ? VERANDA_GRID.filePc : VERANDA_GRID.fileDp;
      lines.push({
        id: 'dossier-urbanisme',
        label: permit ? fr.lines.urbanismFilePc : fr.lines.urbanismFileDp,
        category: 'admin',
        quantity: 1,
        unit: fr.units.flatFee,
        unitPriceHT: grid.price(key),
        gridKeys: [key],
        vatRuleId: VERANDA_VAT.file,
      });
    }

    if (increase !== null) {
      notices.push({
        kind: 'vat',
        code: smallExtension ? 'veranda-vat-small-extension' : 'veranda-vat-new-surface',
        severity: 'info',
        text: smallExtension ? frVeranda.vatSmallExtension(surface, increase) : frVeranda.vatLargeExtension(surface, increase),
      });
      derived.push({ id: 'floorAreaIncrease', label: fr.derived.floorAreaIncrease, value: Math.round(increase * 1000) / 10, unit: '%' });
    }
    if (totalAfter !== null) {
      derived.push({ id: 'totalFloorArea', label: fr.derived.totalFloorArea, value: totalAfter, unit: fr.units.squareMeter });
    }

    // Taxe d'aménagement : poste séparé, jamais additionné au total des travaux.
    // (J) Sans question sur la résidence principale, l'abattement de 50 % n'est pas appliqué (cas prudent).
    const rateKeys = [VERANDA_GRID.taxCommunalRate, VERANDA_GRID.taxDepartmentalRate];
    const tax = computeTaxeAmenagement({
      surface,
      kind: 'construction',
      ileDeFrance: isIleDeFrance(ctx.region.department),
      communalRate: grid.percent(VERANDA_GRID.taxCommunalRate),
      departmentalRate: grid.percent(VERANDA_GRID.taxDepartmentalRate),
      ratesAreDefaults: !grid.areCalibrated(rateKeys),
      primaryResidence: false,
      values: {
        outsideIdf: grid.price(VERANDA_GRID.taxValueOutsideIdf),
        idf: grid.price(VERANDA_GRID.taxValueIdf),
      },
    });
    separate.push(taxeAmenagementItem(tax));
    if (Number(ctx.today.slice(0, 4)) > TAXE_AMENAGEMENT_2026.year) {
      internalWarnings.push(frTaxeAmenagement.outdated(TAXE_AMENAGEMENT_2026.year));
    }
  } else {
    notices.push({ kind: 'urbanism', code: 'urbanism-existing-building', severity: 'info', text: frUrbanism.existingBuilding });
  }

  return {
    lines,
    derived,
    notices,
    separate,
    leadTime: roofOnly ? null : leadTime(null, [3, 6], frVeranda.leadTime),
    internalWarnings,
    minimumBilling: { gridKey: VERANDA_GRID.minimum, vatRuleId },
  };
}

export const verandaModule: TradeModule = {
  id: 'veranda',
  requiredGridKeys: [
    ...VERANDA_STRUCTURES.flatMap((structure) => GAMME_TIERS.map((gamme) => VERANDA_GRID.base(structure, gamme))),
    ...VERANDA_ROOFS.filter((roof) => roof !== 'verre').map(VERANDA_GRID.roofCoefficient),
    ...VERANDA_GLAZINGS.filter((glazing) => glazing !== 'standard').map(VERANDA_GRID.glazingCoefficient),
    ...VERANDA_OPENINGS.map(VERANDA_GRID.opening),
    VERANDA_GRID.comfortFlat('clim'),
    VERANDA_GRID.comfortFlat('poele'),
    VERANDA_GRID.comfortFlat('plancher-chauffant'),
    VERANDA_GRID.blind,
    VERANDA_GRID.shutter,
    VERANDA_GRID.slab,
    VERANDA_GRID.hourlyRate,
    VERANDA_GRID.fileDp,
    VERANDA_GRID.filePc,
    VERANDA_GRID.removal,
    ...VERANDA_ROOFS.map(VERANDA_GRID.roofRenovation),
    VERANDA_GRID.taxValueOutsideIdf,
    VERANDA_GRID.taxValueIdf,
    VERANDA_GRID.taxCommunalRate,
    VERANDA_GRID.taxDepartmentalRate,
    VERANDA_GRID.minimum,
  ],
  requiredVatRules: Object.values(VERANDA_VAT),
  requiredFields: {
    projet: VERANDA_PROJECTS,
    structure: VERANDA_STRUCTURES,
    gamme: GAMME_TIERS,
    toit: VERANDA_ROOFS,
    vitrage: VERANDA_GLAZINGS,
    ouvertures: VERANDA_OPENINGS,
    vantaux: null,
    confort: VERANDA_COMFORT,
    sol: ['dalle-a-creer', 'dalle-existante'],
    largeur: null,
    avancee: null,
    surfaceHabitableActuelle: null,
  },
  offers: GAMME_OFFERS,
  compute,
};
