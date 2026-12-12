/**
 * Clôture et portail (brief, métier 4).
 * Formule : portail[style][ouverture][matériau] × coef_largeur + motorisation + accessoires + piliers
 *           + longueur × €/ml[type][hauteur] + fondations (nb_poteaux = ceil(longueur / entraxe) + 1)
 *           + électricité (ml) + pose.
 * Les repères info.fr sont des prix posés : la pose est isolée par sa part du total (30 à 45 %),
 * ce qui donne la ventilation par poste sans compter la main-d'œuvre deux fois.
 */
import type { DerivedQuantity, Notice } from '../estimate';
import { fr } from '../i18n/fr';
import { frCloture } from '../i18n/fr-cloture';
import { GAMME_OFFERS, GAMME_TIERS } from './shared';
import type { DraftLine, TradeComputation, TradeContext, TradeModule } from './types';

export const CLOTURE_PROJECTS = ['portail', 'cloture', 'les-deux'] as const;
export const GATE_STYLES = ['plein', 'ajoure', 'semi-ajoure', 'contemporain'] as const;
export const GATE_OPENINGS = ['battant', 'coulissant', 'autoportant'] as const;
export const GATE_MATERIALS = ['alu', 'acier', 'pvc', 'bois'] as const;
export const GATE_ACCESSORIES = ['visiophone', 'digicode', 'feu-clignotant'] as const;
export const FENCE_TYPES = ['grillage-rigide', 'alu-lames', 'bois', 'composite', 'muret-grille'] as const;
export const FENCE_TERRAINS = ['plat', 'pente', 'muret-existant'] as const;
export const GATE_PILLARS = ['existants', 'a-creer'] as const;

export const CLOTURE_VAT = {
  /** 10 % pour la clôture et la pose de portail (logement de plus de 2 ans), 20 % sinon. */
  works: 'cloture-portail',
  /** (J) Motorisation posée avec le portail : 10 % par défaut, à valider. */
  motorisation: 'portail-motorisation',
} as const;

/** Largeur du portail de référence des prix info.fr, en mètres. */
export const GATE_REFERENCE_WIDTH = 3.5;
/** (J) Entraxe des poteaux de clôture, en mètres (panneau rigide courant). */
export const FENCE_POST_SPACING = 2.5;
/** Bornes du champ `hauteur` qui positionnent le prix dans la fourchette de la source. */
export const FENCE_HEIGHT_RANGE = [1, 2] as const;

export const CLOTURE_GRID = {
  gate: (gamme: string) => `portail.battant.${gamme}`,
  gateOpening: (id: string) => `portail.majoration.${id}`,
  gateStyle: (id: string) => `portail.majoration.style.${id}`,
  gateMaterial: (id: string) => `portail.majoration.materiau.${id}`,
  motorisation: (gamme: string) => `motorisation.${gamme}`,
  accessory: (id: string) => `accessoire.${id}`,
  wicket: 'portillon',
  pillars: 'piliers.creation',
  electricity: 'electricite.ml',
  fence: (type: string) => `cloture.${type}`,
  terrain: (id: string) => `cloture.majoration.terrain.${id}`,
  foundation: 'fondation.poteau',
  laborShare: 'pose.part',
  hourlyRate: 'pose.taux-horaire',
  minimum: 'minimum-facturation',
} as const;

/** Nombre de poteaux : ceil(longueur / entraxe) + 1. */
export function fencePostCount(length: number, spacing: number = FENCE_POST_SPACING): number {
  return Math.ceil(length / spacing - 1e-9) + 1;
}

/**
 * (J) Coefficient de largeur du portail : proportionnel à la largeur, 1 pour le portail de référence de 3,5 m.
 * Le brief nomme ce coefficient sans donner sa loi.
 */
export function gateWidthCoefficient(width: number): number {
  return width / GATE_REFERENCE_WIDTH;
}

/**
 * (J) Position de la hauteur dans la fourchette de prix au mètre de la source :
 * 1,0 m → bas de fourchette, 2,0 m → haut de fourchette.
 */
export function fenceHeightPosition(height: number): number {
  const [min, max] = FENCE_HEIGHT_RANGE;
  return Math.min(1, Math.max(0, (height - min) / (max - min)));
}

function compute(ctx: TradeContext): TradeComputation {
  const { grid } = ctx;
  const project = ctx.option('projet');
  const hasGate = project !== 'cloture';
  const hasFence = project !== 'portail';
  const vatRuleId = CLOTURE_VAT.works;
  const laborShare = grid.percent(CLOTURE_GRID.laborShare);
  const laborFactor = ctx.laborFactor(CLOTURE_GRID.hourlyRate);
  const lines: DraftLine[] = [];
  const derived: DerivedQuantity[] = [];

  /** Scinde un prix posé en fourniture et pose ; un prix à 0 reste une seule ligne « non chiffrée ». */
  const pushInstalled = (
    supply: Omit<DraftLine, 'category' | 'unitPriceHT' | 'vatRuleId'>,
    labor: { id: string; label: string },
    installedUnitPrice: number,
  ): void => {
    lines.push({
      ...supply,
      category: 'supply',
      unitPriceHT: installedUnitPrice * (1 - laborShare),
      gridKeys: [...supply.gridKeys, CLOTURE_GRID.laborShare],
      vatRuleId,
      main: true,
    });
    if (installedUnitPrice > 0 && laborShare > 0) {
      lines.push({
        id: labor.id,
        label: labor.label,
        category: 'labor',
        quantity: supply.quantity,
        unit: supply.unit,
        unitPriceHT: installedUnitPrice * laborShare * laborFactor,
        gridKeys: [...supply.gridKeys, CLOTURE_GRID.laborShare, CLOTURE_GRID.hourlyRate],
        vatRuleId,
      });
    }
  };

  const pushFlat = (id: string, label: string, category: DraftLine['category'], key: string, quantity = 1, unit: string = fr.units.unit, rule: string = vatRuleId): void => {
    lines.push({ id, label, category, quantity, unit, unitPriceHT: grid.price(key), gridKeys: [key], vatRuleId: rule });
  };

  if (hasGate) {
    const gamme = ctx.option('gamme');
    const style = ctx.option('stylePortail');
    const opening = ctx.option('ouverture');
    const material = ctx.option('materiau');
    const width = ctx.number('largeurPortail');
    const baseKey = CLOTURE_GRID.gate(gamme);
    const keys = [baseKey];
    let price = grid.price(baseKey);
    const applyPercent = (key: string): void => {
      price *= 1 + grid.percent(key);
      keys.push(key);
    };
    if (opening !== 'battant') applyPercent(CLOTURE_GRID.gateOpening(opening));
    applyPercent(CLOTURE_GRID.gateStyle(style));
    if (material !== 'alu') applyPercent(CLOTURE_GRID.gateMaterial(material));
    price *= gateWidthCoefficient(width);

    pushInstalled(
      {
        id: 'portail',
        label: frCloture.gateSupply(
          ctx.label('stylePortail', style),
          ctx.label('ouverture', opening),
          ctx.label('materiau', material),
          ctx.label('gamme', gamme),
        ),
        quantity: 1,
        unit: fr.units.unit,
        gridKeys: keys,
        detail: frCloture.gateDetail(width),
      },
      { id: 'portail-pose', label: frCloture.gateLabor },
      price,
    );
    derived.push({ id: 'gateWidth', label: fr.derived.gateWidth, value: width, unit: 'm' });

    if (ctx.flag('motorisation') === true) {
      pushFlat('motorisation', frCloture.motorisation, 'option', CLOTURE_GRID.motorisation(gamme), 1, fr.units.unit, CLOTURE_VAT.motorisation);
      const distance = ctx.numberOr('distanceElec', 0);
      if (distance > 0) pushFlat('electricite', frCloture.electricity, 'civil', CLOTURE_GRID.electricity, distance, fr.units.linearMeter);
    }
    for (const accessory of ctx.options('accessoires')) {
      pushFlat(`accessoire-${accessory}`, frCloture.accessory(ctx.label('accessoires', accessory)), 'option', CLOTURE_GRID.accessory(accessory));
    }
    if (ctx.optionOr('piliers', 'existants') === 'a-creer') {
      pushFlat('piliers', frCloture.pillars, 'civil', CLOTURE_GRID.pillars, 2);
    }
  }

  if (ctx.flag('portillon') === true) pushFlat('portillon', frCloture.wicket, 'option', CLOTURE_GRID.wicket);

  if (hasFence) {
    const type = ctx.option('typeCloture');
    const height = ctx.number('hauteur');
    const length = ctx.number('longueur');
    const terrain = ctx.optionOr('terrain', 'plat');
    const fenceKey = CLOTURE_GRID.fence(type);
    const keys = [fenceKey];
    let perMeter = grid.priceAt(fenceKey, fenceHeightPosition(height));
    if (terrain !== 'plat') {
      const key = CLOTURE_GRID.terrain(terrain);
      perMeter *= 1 + grid.percent(key);
      keys.push(key);
    }
    pushInstalled(
      {
        id: 'cloture',
        label: frCloture.fenceSupply(ctx.label('typeCloture', type)),
        quantity: length,
        unit: fr.units.linearMeter,
        gridKeys: keys,
        detail: frCloture.fenceDetail(height),
      },
      { id: 'cloture-pose', label: frCloture.fenceLabor },
      perMeter,
    );

    // Les prix au mètre « posé » comprennent les fondations : la ligne n'apparaît que si la grille fixe un prix au poteau.
    const posts = fencePostCount(length);
    if (grid.price(CLOTURE_GRID.foundation) > 0) {
      pushFlat('fondations', frCloture.foundations, 'civil', CLOTURE_GRID.foundation, posts);
    }
    derived.push(
      { id: 'fenceLength', label: fr.derived.fenceLength, value: length, unit: 'm' },
      { id: 'fencePosts', label: fr.derived.fencePosts, value: posts, unit: '' },
    );
  }

  const notices: Notice[] = [
    { kind: 'urbanism', code: 'cloture-dp-possible', severity: 'warning', title: frCloture.urbanismTitle, text: frCloture.urbanismAlert },
  ];

  // Le brief ne donne aucun repère de délai pour ce métier : pas de délai indicatif par défaut.
  return { lines, derived, notices, leadTime: null, minimumBilling: { gridKey: CLOTURE_GRID.minimum, vatRuleId } };
}

export const clotureModule: TradeModule = {
  id: 'cloture',
  requiredGridKeys: [
    ...GAMME_TIERS.map(CLOTURE_GRID.gate),
    CLOTURE_GRID.gateOpening('coulissant'),
    CLOTURE_GRID.gateOpening('autoportant'),
    ...GATE_STYLES.map(CLOTURE_GRID.gateStyle),
    ...GATE_MATERIALS.filter((material) => material !== 'alu').map(CLOTURE_GRID.gateMaterial),
    ...GAMME_TIERS.map(CLOTURE_GRID.motorisation),
    ...GATE_ACCESSORIES.map(CLOTURE_GRID.accessory),
    CLOTURE_GRID.wicket,
    CLOTURE_GRID.pillars,
    CLOTURE_GRID.electricity,
    ...FENCE_TYPES.map(CLOTURE_GRID.fence),
    CLOTURE_GRID.terrain('pente'),
    CLOTURE_GRID.terrain('muret-existant'),
    CLOTURE_GRID.foundation,
    CLOTURE_GRID.laborShare,
    CLOTURE_GRID.hourlyRate,
    CLOTURE_GRID.minimum,
  ],
  requiredVatRules: Object.values(CLOTURE_VAT),
  requiredFields: {
    projet: CLOTURE_PROJECTS,
    stylePortail: GATE_STYLES,
    ouverture: GATE_OPENINGS,
    largeurPortail: null,
    materiau: GATE_MATERIALS,
    gamme: GAMME_TIERS,
    motorisation: null,
    accessoires: GATE_ACCESSORIES,
    portillon: null,
    typeCloture: FENCE_TYPES,
    hauteur: null,
    longueur: null,
    terrain: FENCE_TERRAINS,
    piliers: GATE_PILLARS,
    distanceElec: null,
  },
  offers: GAMME_OFFERS,
  compute,
};
