/**
 * Terrasse et aménagement extérieur (brief, métier 5).
 * Formule :
 * - terrasse = S × (préparation + structure[support][hauteur] + revêtement[matériau][gamme])
 *              + garde-corps × ml + marches + points d'éclairage + jardinière ;
 * - gazon = S × (préparation + gazon), plus l'arrosage automatique s'il est demandé ;
 * - allée = S × €/m², plus la pose au taux horaire quand le prix de la source est « hors pose ».
 * Les prix de revêtement de la source sont des prix posés : la pose n'y est pas ajoutée une seconde fois.
 */
import type { DerivedQuantity, Notice } from '../estimate';
import { fr } from '../i18n/fr';
import { frTerrasse } from '../i18n/fr-terrasse';
import { frUrbanism } from '../i18n/fr-urbanism';
import { roundCents } from '../money';
import { assessUrbanism, urbanismNotice } from '../urbanism';
import { CREW_HOURS_PER_DAY, GAMME_OFFERS, GAMME_TIERS, readZoneU, rectangleArea } from './shared';
import type { DraftLine, TradeComputation, TradeContext, TradeModule } from './types';

export const TERRASSE_PROJECTS = ['terrasse', 'gazon', 'allee', 'cloture'] as const;
export const TERRASSE_WORKS = ['creer', 'refaire'] as const;
export const TERRASSE_SHAPES = ['rectangle', 'en-l'] as const;
export const TERRASSE_MATERIALS = ['pin-traite', 'exotique', 'composite', 'gres-cerame', 'pierre', 'beton-desactive'] as const;
export const TERRASSE_SUPPORTS = ['terre', 'dalle-beton', 'ancienne-terrasse'] as const;
export const TERRASSE_HEIGHTS = ['plain-pied', 'surelevee'] as const;
export const LAWN_TYPES = ['seme', 'rouleau'] as const;
export const PATH_MATERIALS = ['gravier', 'paves', 'dalles', 'beton-desactive'] as const;

export type TerrasseMaterial = (typeof TERRASSE_MATERIALS)[number];

/** Revêtements en lames, posés sur lambourdes. */
export const DECKING_MATERIALS: readonly string[] = ['pin-traite', 'exotique', 'composite'];
/** Revêtements collés ou scellés : ils demandent une dalle sur terre. */
export const TILED_MATERIALS: readonly string[] = ['gres-cerame', 'pierre'];
/** Allées dont le prix de la source s'entend fourniture seule (« hors pose »). */
export const PATH_SUPPLY_ONLY: readonly string[] = ['gravier', 'paves', 'dalles'];

export const TERRASSE_VAT = {
  /** Terrasse et allée : taux réduit non tranché, 20 % par défaut (J), paramétrable par l'entreprise. */
  works: 'terrasse-allee',
  /** Gazon et arrosage : espaces verts, 20 %, exclus du taux réduit. */
  green: 'espaces-verts',
} as const;

export const TERRASSE_GRID = {
  covering: (material: string, gamme: string) => `revetement.${material}.${gamme}`,
  earthworks: 'preparation.terrassement',
  drainage: 'preparation.drainage',
  removal: 'depose.ancienne-terrasse',
  plots: 'structure.plots',
  slab: 'structure.dalle-beton',
  raised: 'structure.surelevee',
  railing: 'option.garde-corps',
  step: 'option.marche',
  light: 'option.point-eclairage',
  planter: 'option.jardiniere',
  lawn: (type: string) => `gazon.${type}`,
  lawnPreparation: 'gazon.preparation',
  irrigation: 'gazon.arrosage',
  path: (material: string) => `allee.${material}`,
  pathHourlyRate: 'allee.pose.taux-horaire',
  minimum: 'minimum-facturation',
} as const;

/** (J) Forme en L : rectangle longueur × largeur privé d'un angle de la moitié de chaque côté, soit 75 % de sa surface. */
export const L_SHAPE_RATIO = 0.75;
/** (J) Pose d'une allée : 10 m² par journée d'équipe, arrondie à la demi-journée supérieure. */
export const PATH_M2_PER_DAY = 10;

export function terraceArea(shape: string, length: number, width: number): number {
  const full = rectangleArea(length, width);
  return shape === 'en-l' ? roundCents(full * L_SHAPE_RATIO) : full;
}

export function pathInstallDays(area: number): number {
  return Math.max(0.5, Math.ceil((area / PATH_M2_PER_DAY) * 2 - 1e-9) / 2);
}

/**
 * Structure sous le revêtement, ou null si aucune n'est ajoutée.
 * (J) Une ancienne terrasse garde son ossature ou sa dalle, à vérifier à la visite ; une terrasse
 * surélevée reçoit une ossature, quel que soit le revêtement ; de plain-pied, les lames reposent
 * sur plots (sur terre comme sur dalle), le carrelage et la pierre sur une dalle à créer sur terre,
 * et le béton désactivé forme lui-même la dalle.
 */
export function terraceStructureKey(material: string, support: string, raised: boolean): string | null {
  if (support === 'ancienne-terrasse') return null;
  if (raised) return TERRASSE_GRID.raised;
  if (DECKING_MATERIALS.includes(material)) return TERRASSE_GRID.plots;
  if (TILED_MATERIALS.includes(material) && support === 'terre') return TERRASSE_GRID.slab;
  return null;
}

function compute(ctx: TradeContext): TradeComputation {
  const { grid } = ctx;
  const projects = new Set(ctx.options('projet'));
  const works = TERRASSE_VAT.works;
  const lines: DraftLine[] = [];
  const derived: DerivedQuantity[] = [];
  const notices: Notice[] = [];

  const perSquareMeter = (id: string, label: string, category: DraftLine['category'], key: string, area: number, vatRuleId: string = works): DraftLine => ({
    id,
    label,
    category,
    quantity: area,
    unit: fr.units.squareMeter,
    unitPriceHT: grid.price(key),
    gridKeys: [key],
    vatRuleId,
  });
  const counted = (id: string, label: string, key: string, quantity: number, unit: string): DraftLine => ({
    id,
    label,
    category: 'option',
    quantity,
    unit,
    unitPriceHT: grid.price(key),
    gridKeys: [key],
    vatRuleId: works,
  });

  if (projects.has('terrasse')) {
    const shape = ctx.option('forme');
    const length = ctx.number('longueur');
    const width = ctx.number('largeur');
    const material = ctx.option('revetement');
    const gamme = ctx.option('gamme');
    const support = ctx.option('support');
    const raised = ctx.option('hauteur') === 'surelevee';
    const surface = terraceArea(shape, length, width);
    const coveringKey = TERRASSE_GRID.covering(material, gamme);

    lines.push({
      ...perSquareMeter('revetement', frTerrasse.covering(ctx.label('revetement', material), ctx.label('gamme', gamme)), 'supply', coveringKey, surface),
      main: true,
      ...(shape === 'en-l' ? { detail: frTerrasse.lShapeDetail(length, width, surface) } : {}),
    });
    if (ctx.option('terrasse') === 'refaire') {
      lines.push(perSquareMeter('depose', frTerrasse.removal, 'civil', TERRASSE_GRID.removal, surface));
    }
    if (support === 'terre') {
      lines.push(perSquareMeter('terrassement', frTerrasse.earthworks, 'civil', TERRASSE_GRID.earthworks, surface));
      // (J) Drainage sous les revêtements étanches posés de plain-pied sur terre.
      if (!raised && !DECKING_MATERIALS.includes(material)) {
        lines.push(perSquareMeter('drainage', frTerrasse.drainage, 'civil', TERRASSE_GRID.drainage, surface));
      }
    }
    const structureKey = terraceStructureKey(material, support, raised);
    if (structureKey) {
      const label =
        structureKey === TERRASSE_GRID.raised
          ? frTerrasse.structureRaised
          : structureKey === TERRASSE_GRID.slab
            ? frTerrasse.structureSlab
            : frTerrasse.structurePlots;
      lines.push(perSquareMeter('structure', label, 'civil', structureKey, surface));
    }

    const railing = ctx.numberOr('gardeCorps', 0);
    if (railing > 0) lines.push(counted('garde-corps', frTerrasse.railing, TERRASSE_GRID.railing, railing, fr.units.linearMeter));
    const steps = ctx.numberOr('marches', 0);
    if (steps > 0) lines.push(counted('marches', frTerrasse.steps, TERRASSE_GRID.step, steps, fr.units.unit));
    const lights = ctx.numberOr('eclairage', 0);
    if (lights > 0) lines.push(counted('eclairage', frTerrasse.lights, TERRASSE_GRID.light, lights, fr.units.unit));
    if (ctx.flag('jardiniere') === true) lines.push(counted('jardiniere', frTerrasse.planter, TERRASSE_GRID.planter, 1, fr.units.unit));

    derived.push({ id: 'surface', label: frTerrasse.derived.surface, value: surface, unit: fr.units.squareMeter });
    notices.push(
      raised
        ? // (J) Une terrasse surélevée est traitée comme accolée à la maison : seule une extension profite du seuil de 40 m² en zone U.
          urbanismNotice(assessUrbanism({ footprint: surface, zoneU: readZoneU(ctx), attached: true }))
        : {
            kind: 'urbanism',
            code: 'urbanism-aucune-formalite',
            severity: 'info',
            badge: 'aucune-formalite',
            title: frUrbanism.title(frUrbanism.badges['aucune-formalite']),
            text: frTerrasse.urbanismGroundLevel,
          },
    );
    notices.push({ kind: 'info', code: `entretien-${material}`, severity: 'info', text: frTerrasse.maintenance(material) });
  }

  if (projects.has('gazon')) {
    const area = ctx.numberOr('gazonSurface', 0);
    if (area > 0) {
      const type = ctx.option('gazonType');
      const green = TERRASSE_VAT.green;
      lines.push(perSquareMeter('gazon', frTerrasse.lawn(ctx.label('gazonType', type)), 'supply', TERRASSE_GRID.lawn(type), area, green));
      if (ctx.flag('gazonPreparation') === true) {
        lines.push(perSquareMeter('gazon-preparation', frTerrasse.lawnPreparation, 'civil', TERRASSE_GRID.lawnPreparation, area, green));
      }
      if (ctx.flag('arrosage') === true) {
        lines.push(perSquareMeter('arrosage', frTerrasse.irrigation, 'option', TERRASSE_GRID.irrigation, area, green));
      }
      derived.push({ id: 'lawnSurface', label: frTerrasse.derived.lawn, value: area, unit: fr.units.squareMeter });
    }
  }

  if (projects.has('allee')) {
    const area = rectangleArea(ctx.number('alleeLongueur'), ctx.number('alleeLargeur'));
    const material = ctx.option('alleeMateriau');
    const key = TERRASSE_GRID.path(material);
    const supplyOnly = PATH_SUPPLY_ONLY.includes(material);
    const label = ctx.label('alleeMateriau', material);
    lines.push(perSquareMeter('allee', supplyOnly ? frTerrasse.pathSupply(label) : frTerrasse.pathInstalled(label), 'supply', key, area));
    // La pose n'est chiffrée qu'avec un prix de fourniture : sans lui, l'allée entière reste à préciser.
    if (supplyOnly && grid.price(key) > 0) {
      const days = pathInstallDays(area);
      const hours = days * CREW_HOURS_PER_DAY;
      lines.push({
        id: 'allee-pose',
        label: frTerrasse.pathLabor,
        category: 'labor',
        quantity: hours,
        unit: fr.units.hour,
        unitPriceHT: ctx.hourlyRate(TERRASSE_GRID.pathHourlyRate),
        gridKeys: [TERRASSE_GRID.pathHourlyRate],
        vatRuleId: works,
        detail: fr.lines.laborDetail(days, hours),
      });
    }
    derived.push({ id: 'pathSurface', label: frTerrasse.derived.path, value: area, unit: fr.units.squareMeter });
  }

  if (projects.has('cloture')) {
    notices.push({ kind: 'info', code: 'terrasse-cloture', severity: 'info', text: frTerrasse.fenceElsewhere });
  }

  // Rien de chiffrable (allée en gravier seule, par exemple) : l'estimation passe « sur devis » plutôt que d'afficher 0 €.
  if (lines.length > 0 && lines.every((line) => line.unitPriceHT === 0)) {
    for (const line of lines) line.main = true;
  }
  // Rien à chiffrer (clôture seule, gazon de 0 m²) : le projet est à préciser avec l'entreprise.
  if (lines.length === 0) {
    lines.push({
      id: 'a-preciser',
      label: frTerrasse.toDefine,
      category: 'supply',
      quantity: 1,
      unit: fr.units.flatFee,
      unitPriceHT: 0,
      gridKeys: [],
      vatRuleId: works,
      main: true,
    });
  }

  // Le brief ne donne aucun repère de délai pour ce métier : pas de délai indicatif par défaut.
  return { lines, derived, notices, leadTime: null, minimumBilling: { gridKey: TERRASSE_GRID.minimum, vatRuleId: works } };
}

export const terrasseModule: TradeModule = {
  id: 'terrasse',
  requiredGridKeys: [
    ...TERRASSE_MATERIALS.flatMap((material) => GAMME_TIERS.map((gamme) => TERRASSE_GRID.covering(material, gamme))),
    TERRASSE_GRID.earthworks,
    TERRASSE_GRID.drainage,
    TERRASSE_GRID.removal,
    TERRASSE_GRID.plots,
    TERRASSE_GRID.slab,
    TERRASSE_GRID.raised,
    TERRASSE_GRID.railing,
    TERRASSE_GRID.step,
    TERRASSE_GRID.light,
    TERRASSE_GRID.planter,
    ...LAWN_TYPES.map(TERRASSE_GRID.lawn),
    TERRASSE_GRID.lawnPreparation,
    TERRASSE_GRID.irrigation,
    ...PATH_MATERIALS.map(TERRASSE_GRID.path),
    TERRASSE_GRID.pathHourlyRate,
    TERRASSE_GRID.minimum,
  ],
  requiredVatRules: Object.values(TERRASSE_VAT),
  requiredFields: {
    projet: TERRASSE_PROJECTS,
    terrasse: TERRASSE_WORKS,
    forme: TERRASSE_SHAPES,
    longueur: null,
    largeur: null,
    revetement: TERRASSE_MATERIALS,
    gamme: GAMME_TIERS,
    support: TERRASSE_SUPPORTS,
    hauteur: TERRASSE_HEIGHTS,
    gardeCorps: null,
    marches: null,
    eclairage: null,
    jardiniere: null,
    gazonSurface: null,
    gazonType: LAWN_TYPES,
    gazonPreparation: null,
    arrosage: null,
    alleeLongueur: null,
    alleeLargeur: null,
    alleeMateriau: PATH_MATERIALS,
  },
  offers: GAMME_OFFERS,
  compute,
};
