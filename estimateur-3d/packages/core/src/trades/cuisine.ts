/**
 * Cuisine sur mesure (métier 10).
 *
 * Formule : caissons bas, hauts et colonnes × prix d'un meuble × (1 + plus-value de façade)
 * + plan de travail × ml[matériau] + crédence × ml + îlot + électroménager[gamme]
 * + pose (pourcentage des meubles, de la crédence et de l'îlot) + travaux annexes.
 * Le remplissage des murs en caissons de 30 à 120 cm est une fonction pure (`fillCabinets`),
 * partagée par le chiffrage et la scène 3D (`kitchenPlan`).
 *
 * (J) Décisions où le cahier des charges est muet :
 * - le prix d'un meuble (Habitatpresto, « 200 à 500 € pièce ») vaut pour un caisson bas, haut ou
 *   une colonne : la source ne les distingue pas ;
 * - plus-values de façade d'info.fr (laqué +30 %, bois massif ×1,8) ; le stratifié n'y figure plus :
 *   ligne à 0, « sur devis » ;
 * - l'îlot est un forfait (info.fr) qui comprend ses caissons et son plan ; l'option « avec évier
 *   ou plaque » est scindée en deux pour chiffrer le bon raccordement ;
 * - la pose ne s'applique ni au plan (prix posé) ni à l'électroménager ;
 * - meubles hauts « partiels » = la moitié de chaque mur ; colonnes au bout du dernier mur ;
 * - îlot : longueur tirée du mur principal (60 %, entre 1,2 et 2,4 m), profondeur 0,9 m.
 */
import type { DerivedQuantity, Notice } from '../estimate';
import { frInterieur } from '../i18n/fr-interieur';
import { roundCents } from '../money';
import type { EstimatorInput } from '../schema';
import { leadTime } from './shared';
import type { DraftLine, TradeComputation, TradeContext, TradeModule } from './types';

const t = frInterieur.cuisine;

export const KITCHEN_PROJECTS = ['renovation', 'neuf'] as const;
export const KITCHEN_LAYOUTS = ['i', 'l', 'u', 'parallele', 'ilot', 'peninsule'] as const;
export type KitchenLayout = (typeof KITCHEN_LAYOUTS)[number];
export const KITCHEN_WALL_UNITS = ['aucun', 'partiels', 'pleine-longueur'] as const;
export const KITCHEN_FRONTS = ['melamine', 'stratifie', 'laque', 'bois-massif'] as const;
export const KITCHEN_FRONT_COLORS = ['ral-9010', 'ral-7035', 'ral-7016', 'ral-6009', 'ral-5003', 'imitation-bois'] as const;
export const KITCHEN_WORKTOPS = ['stratifie', 'bois', 'quartz', 'granit', 'ceramique'] as const;
export const KITCHEN_ISLANDS = ['simple', 'evier', 'plaque'] as const;
export const KITCHEN_APPLIANCES = ['aucun', 'essentiel', 'confort', 'premium'] as const;
export const KITCHEN_EXTRAS = ['depose', 'plomberie', 'electricite', 'credence', 'sol'] as const;

/** Bornes des murs (m), profondeur des meubles bas et largeurs de caisson (cm). */
export const KITCHEN_BOUNDS = { wall: [1.8, 6], columns: [0, 4] } as const;
export const KITCHEN_DEPTH = 0.6;
export const COLUMN_WIDTH = 0.6;
/** Largeurs de caisson standard, en cm. */
export const CABINET_WIDTHS = [30, 40, 45, 50, 60, 80, 90, 100, 120] as const;
/** Circuits spécialisés d'une cuisine équipée : plaque, four, lave-vaisselle. */
export const KITCHEN_CIRCUITS = 3;

export const KITCHEN_VAT = {
  /** Meubles, plan, crédence, pose et travaux : 10 % en rénovation, 20 % en neuf. */
  works: 'cuisine-renovation',
  /** Électroménager, même encastré : 20 %. */
  appliances: 'cuisine-electromenager',
} as const;

export const KITCHEN_GRID = {
  cabinet: 'meuble',
  front: (type: string) => `facade.${type}`,
  worktop: (material: string) => `plan.${material}`,
  splashback: 'credence',
  island: 'ilot',
  appliances: 'electromenager',
  install: 'pose',
  removal: 'annexe.depose',
  plumbing: 'annexe.plomberie',
  sinkMove: 'annexe.deplacement-evier',
  circuit: 'annexe.circuit-electrique',
  floor: 'annexe.sol',
} as const;

const APPLIANCE_POSITION: Record<string, number> = { essentiel: 0, confort: 0.5, premium: 1 };

/**
 * Répartit une longueur (m) en caissons de largeurs standard : le plus possible de 60 cm, puis
 * un caisson d'ajustement ; le reste (< 30 cm) devient une joue de finition. Rend les largeurs en cm.
 */
export function fillCabinets(length: number): number[] {
  const total = Math.floor(Math.round(length * 1000) / 10 + 1e-6);
  if (total < 30) return [];
  const count60 = Math.floor(total / 60);
  const rest = total - count60 * 60;
  const widths = Array.from({ length: count60 }, () => 60);
  const largestUpTo = (max: number): number | undefined => [...CABINET_WIDTHS].reverse().find((width) => width <= max);
  if (rest >= 30) {
    widths.push(largestUpTo(rest) as number);
  } else if (rest > 0 && count60 > 0) {
    // Un 60 cm devient un caisson plus large (80 ou 90 cm) quand le reste le permet.
    const wider = largestUpTo(60 + rest);
    if (wider !== undefined && wider > 60) widths[widths.length - 1] = wider;
  }
  return widths;
}

export interface KitchenRun {
  /** Mur porteur (`A`, `B`, `C`), ou `ilot` / `peninsule` pour un meuble isolé. */
  wall: 'A' | 'B' | 'C' | 'ilot' | 'peninsule';
  /** Longueur de meubles bas le long du mur (m), angles déduits. */
  length: number;
  /** Caissons bas (cm). */
  cabinets: number[];
  /** Longueur de meubles hauts (m) et leurs caissons. */
  wallLength: number;
  wallCabinets: number[];
  /** Colonnes au bout de ce mur. */
  columns: number;
}

export interface KitchenPlan {
  layout: KitchenLayout;
  walls: { A: number; B: number; C: number };
  runs: KitchenRun[];
  /** Îlot (longueur × profondeur, m), ou null. */
  island: { length: number; depth: number } | null;
  columns: number;
  /** Colonnes demandées qui ne tiennent pas. */
  columnsDropped: number;
  baseLength: number;
  wallUnitLength: number;
  worktopLength: number;
  /** Linéaire de crédence : le long des murs. */
  splashbackLength: number;
  cabinetCount: number;
}

function wallValue(input: EstimatorInput, id: string, fallback: number): number {
  const value = input[id];
  const [min, max] = KITCHEN_BOUNDS.wall;
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

const round2 = roundCents;

/**
 * Plan de la cuisine à partir des réponses : longueurs par mur (angles déduits), caissons,
 * colonnes, îlot. Fonction pure partagée par le chiffrage et l'adaptateur de la scène 3D.
 */
export function kitchenPlan(input: EstimatorInput): KitchenPlan {
  const layout = (KITCHEN_LAYOUTS as readonly string[]).includes(input['implantation'] as string) ? (input['implantation'] as KitchenLayout) : 'i';
  const walls = { A: wallValue(input, 'murA', 3.6), B: wallValue(input, 'murB', 2.4), C: wallValue(input, 'murC', 2.4) };
  const upper = typeof input['meublesHauts'] === 'string' ? (input['meublesHauts'] as string) : 'partiels';
  const requested = Math.round(Math.min(4, Math.max(0, typeof input['colonnes'] === 'number' ? (input['colonnes'] as number) : 0)));
  const d = KITCHEN_DEPTH;
  const raw: Array<{ wall: KitchenRun['wall']; length: number; hasWall: boolean }> = [{ wall: 'A', length: walls.A, hasWall: true }];
  if (layout === 'l') raw.push({ wall: 'B', length: walls.B - d, hasWall: true });
  if (layout === 'u') raw.push({ wall: 'B', length: walls.B - d, hasWall: true }, { wall: 'C', length: walls.C - d, hasWall: true });
  if (layout === 'parallele') raw.push({ wall: 'B', length: walls.B, hasWall: true });
  if (layout === 'peninsule') raw.push({ wall: 'peninsule', length: walls.B - d, hasWall: false });
  // Colonnes au bout du dernier mur porteur, sans descendre sous 60 cm de meubles bas.
  const columnRun = [...raw].reverse().find((run) => run.hasWall) as (typeof raw)[number];
  const fit = Math.max(0, Math.floor((columnRun.length - 0.6 + 1e-6) / COLUMN_WIDTH));
  const columns = Math.min(requested, fit);
  const runs: KitchenRun[] = raw.map((run) => {
    const own = run === columnRun ? columns : 0;
    const length = round2(Math.max(0, run.length - own * COLUMN_WIDTH));
    const wallLength = !run.hasWall || upper === 'aucun' ? 0 : round2(upper === 'partiels' ? length / 2 : length);
    return { wall: run.wall, length, cabinets: fillCabinets(length), wallLength, wallCabinets: fillCabinets(wallLength), columns: own };
  });
  const island = layout === 'ilot' ? { length: round2(Math.min(2.4, Math.max(1.2, Math.round(walls.A * 0.6 * 10) / 10))), depth: 0.9 } : null;
  const baseLength = round2(runs.reduce((sum, run) => sum + run.length, 0));
  const wallUnitLength = round2(runs.reduce((sum, run) => sum + run.wallLength, 0));
  const splashbackLength = round2(runs.filter((run) => run.wall !== 'peninsule').reduce((sum, run) => sum + run.length, 0));
  const cabinetCount = runs.reduce((sum, run) => sum + run.cabinets.length + run.wallCabinets.length, 0) + columns;
  return {
    layout,
    walls,
    runs,
    island,
    columns,
    columnsDropped: requested - columns,
    baseLength,
    wallUnitLength,
    worktopLength: baseLength,
    splashbackLength,
    cabinetCount,
  };
}

function computeCuisine(ctx: TradeContext): TradeComputation {
  const { grid } = ctx;
  const plan = kitchenPlan(ctx.input);
  const fronts = ctx.option('facades');
  const worktop = ctx.option('plan');
  const appliances = ctx.option('electromenager');
  const extras = ctx.options('annexes');
  const works = KITCHEN_VAT.works;
  const cabinetPrice = grid.price(KITCHEN_GRID.cabinet);
  const lines: DraftLine[] = [];

  const baseCabinets = plan.runs.flatMap((run) => run.cabinets);
  const wallCabinets = plan.runs.flatMap((run) => run.wallCabinets);
  lines.push({
    id: 'meubles-bas',
    label: t.base(baseCabinets.length, plan.baseLength),
    category: 'supply',
    quantity: baseCabinets.length,
    unit: frInterieur.units.unit,
    unitPriceHT: cabinetPrice,
    gridKeys: [KITCHEN_GRID.cabinet],
    vatRuleId: works,
    detail: t.cabinetDetail(baseCabinets),
    main: true,
  });
  if (wallCabinets.length > 0) {
    lines.push({
      id: 'meubles-hauts',
      label: t.wall(wallCabinets.length, plan.wallUnitLength),
      category: 'supply',
      quantity: wallCabinets.length,
      unit: frInterieur.units.unit,
      unitPriceHT: cabinetPrice,
      gridKeys: [KITCHEN_GRID.cabinet],
      vatRuleId: works,
      detail: t.cabinetDetail(wallCabinets),
    });
  }
  if (plan.columns > 0) {
    lines.push({
      id: 'colonnes',
      label: t.columns(plan.columns),
      category: 'supply',
      quantity: plan.columns,
      unit: frInterieur.units.unit,
      unitPriceHT: cabinetPrice,
      gridKeys: [KITCHEN_GRID.cabinet],
      vatRuleId: works,
    });
  }
  const cabinetsHT = (baseCabinets.length + wallCabinets.length + plan.columns) * cabinetPrice;
  let frontsHT = 0;
  if (fronts !== 'melamine') {
    const pct = grid.percent(KITCHEN_GRID.front(fronts));
    frontsHT = round2(cabinetsHT * pct);
    lines.push({
      id: 'facades',
      label: t.fronts(ctx.label('facades', fronts)),
      category: 'supply',
      quantity: 1,
      unit: frInterieur.units.flatFee,
      unitPriceHT: frontsHT,
      gridKeys: [KITCHEN_GRID.front(fronts), KITCHEN_GRID.cabinet],
      vatRuleId: works,
      ...(pct > 0 ? { detail: t.frontsDetail(pct) } : {}),
    });
  }
  lines.push({
    id: 'plan-de-travail',
    label: t.worktop(ctx.label('plan', worktop), plan.worktopLength),
    category: 'supply',
    quantity: plan.worktopLength,
    unit: frInterieur.units.linearMeter,
    unitPriceHT: grid.price(KITCHEN_GRID.worktop(worktop)),
    gridKeys: [KITCHEN_GRID.worktop(worktop)],
    vatRuleId: works,
  });
  let splashbackHT = 0;
  if (extras.includes('credence') && plan.splashbackLength > 0) {
    const price = grid.price(KITCHEN_GRID.splashback);
    splashbackHT = round2(price * plan.splashbackLength);
    lines.push({
      id: 'credence',
      label: t.splashback(plan.splashbackLength),
      category: 'supply',
      quantity: plan.splashbackLength,
      unit: frInterieur.units.linearMeter,
      unitPriceHT: price,
      gridKeys: [KITCHEN_GRID.splashback],
      vatRuleId: works,
    });
  }
  let islandHT = 0;
  if (plan.island) {
    islandHT = grid.price(KITCHEN_GRID.island);
    lines.push({
      id: 'ilot',
      label: t.island,
      category: 'supply',
      quantity: 1,
      unit: frInterieur.units.flatFee,
      unitPriceHT: islandHT,
      gridKeys: [KITCHEN_GRID.island],
      vatRuleId: works,
    });
    const islandKind = ctx.optionOr('ilot', 'simple');
    if (islandKind === 'evier') {
      lines.push({
        id: 'ilot-evier',
        label: t.islandSink,
        category: 'civil',
        quantity: 1,
        unit: frInterieur.units.flatFee,
        unitPriceHT: grid.price(KITCHEN_GRID.sinkMove),
        gridKeys: [KITCHEN_GRID.sinkMove],
        vatRuleId: works,
      });
    } else if (islandKind === 'plaque') {
      lines.push({
        id: 'ilot-plaque',
        label: t.islandHob,
        category: 'civil',
        quantity: 1,
        unit: frInterieur.units.flatFee,
        unitPriceHT: grid.price(KITCHEN_GRID.circuit),
        gridKeys: [KITCHEN_GRID.circuit],
        vatRuleId: works,
      });
    }
  }
  if (appliances !== 'aucun') {
    lines.push({
      id: 'electromenager',
      label: t.appliances(ctx.label('electromenager', appliances)),
      category: 'supply',
      quantity: 1,
      unit: frInterieur.units.flatFee,
      unitPriceHT: round2(grid.priceAt(KITCHEN_GRID.appliances, APPLIANCE_POSITION[appliances] ?? 0.5)),
      gridKeys: [KITCHEN_GRID.appliances],
      vatRuleId: KITCHEN_VAT.appliances,
    });
  }
  const installPct = grid.percent(KITCHEN_GRID.install);
  lines.push({
    id: 'pose',
    label: t.install,
    category: 'labor',
    quantity: 1,
    unit: frInterieur.units.flatFee,
    unitPriceHT: round2((cabinetsHT + frontsHT + splashbackHT + islandHT) * installPct),
    gridKeys: [KITCHEN_GRID.install],
    vatRuleId: works,
    detail: t.installDetail(installPct),
  });

  /* Travaux annexes. */
  const flat = (id: string, label: string, key: string, quantity = 1): DraftLine => ({
    id,
    label,
    category: 'civil',
    quantity,
    unit: quantity > 1 ? frInterieur.units.circuit : frInterieur.units.flatFee,
    unitPriceHT: grid.price(key),
    gridKeys: [key],
    vatRuleId: works,
  });
  if (extras.includes('depose')) lines.push(flat('depose', t.removal, KITCHEN_GRID.removal));
  if (extras.includes('plomberie')) lines.push(flat('plomberie', t.plumbing, KITCHEN_GRID.plumbing));
  if (extras.includes('electricite')) lines.push(flat('electricite', t.electricity(KITCHEN_CIRCUITS), KITCHEN_GRID.circuit, KITCHEN_CIRCUITS));
  if (extras.includes('sol')) lines.push(flat('sol', t.floor, KITCHEN_GRID.floor));

  const notices: Notice[] = [{ kind: 'info', code: 'cuisine-caissons', severity: 'info', text: t.notices.layout }];
  if (ctx.option('projet') === 'renovation') notices.push({ kind: 'vat', code: 'cuisine-tva-pose', severity: 'info', text: t.notices.selfInstall });
  if (plan.columnsDropped > 0) notices.push({ kind: 'info', code: 'cuisine-colonnes', severity: 'warning', text: t.notices.columnsCapped(plan.columns) });

  const derived: DerivedQuantity[] = [
    { id: 'ml-bas', label: t.derivedBase, value: plan.baseLength, unit: 'ml' },
    { id: 'ml-hauts', label: t.derivedWall, value: plan.wallUnitLength, unit: 'ml' },
    { id: 'ml-plan', label: t.derivedWorktop, value: plan.worktopLength, unit: 'ml' },
    { id: 'caissons', label: t.derivedCabinets, value: plan.cabinetCount, unit: '' },
  ];
  return { lines, notices, derived, leadTime: leadTime(null, [2, 7], t.leadTime), internalWarnings: [] };
}

export const cuisineModule: TradeModule = {
  id: 'cuisine',
  requiredGridKeys: [
    KITCHEN_GRID.cabinet,
    ...KITCHEN_FRONTS.filter((front) => front !== 'melamine').map((front) => KITCHEN_GRID.front(front)),
    ...KITCHEN_WORKTOPS.map((material) => KITCHEN_GRID.worktop(material)),
    KITCHEN_GRID.splashback,
    KITCHEN_GRID.island,
    KITCHEN_GRID.appliances,
    KITCHEN_GRID.install,
    KITCHEN_GRID.removal,
    KITCHEN_GRID.plumbing,
    KITCHEN_GRID.sinkMove,
    KITCHEN_GRID.circuit,
    KITCHEN_GRID.floor,
  ],
  requiredVatRules: [KITCHEN_VAT.works, KITCHEN_VAT.appliances],
  requiredFields: {
    projet: KITCHEN_PROJECTS,
    implantation: KITCHEN_LAYOUTS,
    murA: null,
    murB: null,
    murC: null,
    meublesHauts: KITCHEN_WALL_UNITS,
    colonnes: null,
    facades: KITCHEN_FRONTS,
    couleurFacades: KITCHEN_FRONT_COLORS,
    plan: KITCHEN_WORKTOPS,
    ilot: KITCHEN_ISLANDS,
    electromenager: KITCHEN_APPLIANCES,
    annexes: KITCHEN_EXTRAS,
    cp: null,
  },
  offers: null,
  compute: computeCuisine,
};
