/**
 * Climatisation et pompe à chaleur air/air (brief, métier 13).
 * Puissance par pièce : surface × 2,5 m × 45 W par m³ (repère Selectra), arrondie à la taille
 * d'unité supérieure ; ordre de grandeur que l'entreprise confirme.
 * Prix : monosplit pour une pièce, multisplit par unité extérieure de 4 unités intérieures au plus,
 * gainable selon la surface desservie ; cassette sans repère de prix (« sur devis »).
 * TVA (BOFiP BOI-TVA-LIQ-30-20-90-20, § 50 et 100) : la fourniture d'un système de climatisation
 * ou d'une pompe à chaleur air/air est exclue du taux de 10 % (20 %), la pose y reste. Le taux de
 * 5,5 % dépend du modèle (classe énergétique, pilotage, fluide) : jamais appliqué d'office, ses
 * conditions sont affichées. Aide : prime CEE BAR-TH-129 chiffrée seulement avec le barème de
 * l'entreprise ; pas de MaPrimeRénov'.
 */
import type { AidEstimate } from '../aids';
import { aidAmount, aidExpenseHT, findAidTable, tableState } from '../aids';
import type { ClimateResolution } from '../climate';
import { climateOf } from '../climate';
import type { EnergyDraft, EnergySizing } from '../energy';
import { energyFamily } from '../energy';
import type { DerivedQuantity, LeadTime, Notice } from '../estimate';
import { frEnergie } from '../i18n/fr-energie';
import { frClim } from '../i18n/fr-climatisation';
import type { Source } from '../schema';
import type { DraftLine, TradeComputation, TradeContext, TradeModule } from './types';

const t = { ...frEnergie, clim: frClim };

export const CLIM_NEEDS = ['reversible', 'rafraichir'] as const;
export const CLIM_HOUSING = ['maison', 'appartement'] as const;
export const CLIM_UNITS = ['mural', 'console', 'cassette', 'gainable'] as const;
export const CLIM_OUTDOOR = ['sol', 'mur', 'balcon', 'toit'] as const;
export const CLIM_FINISHES = ['goulotte', 'encastrees'] as const;
export const CLIM_RANGES = ['standard', 'silencieuse', 'design'] as const;

export type ClimUnit = (typeof CLIM_UNITS)[number];

/** Règles de TVA : matériel (gros équipement) et pose. */
export const CLIM_VAT = { equipment: 'clim-materiel', labor: 'clim-pose' } as const;

export const CLIM_GRID = {
  monoMuralMateriel: 'monosplit.mural.materiel',
  monoMuralPose: 'monosplit.mural.pose',
  monoConsoleMateriel: 'monosplit.console.materiel',
  monoConsolePose: 'monosplit.console.pose',
  multiMateriel: 'multisplit.materiel',
  multiPose2: 'multisplit.pose.bisplit',
  multiPose3: 'multisplit.pose.trisplit',
  multiPose4: 'multisplit.pose.quadrisplit',
  multiConsole: 'multisplit.supplement-console',
  miseEnServiceMono: 'mise-en-service.monosplit',
  miseEnServiceMulti: 'mise-en-service.multisplit',
  cassette: 'cassette',
  gainableMateriel: 'gainable.materiel',
  gainablePose: 'gainable.pose',
  gainableCoffrage: 'gainable.faux-plafond',
  liaisons: 'liaisons.supplement',
  encastrement: 'liaisons.encastrement',
  toiture: 'support.toiture',
} as const;

export const CLIM_AIDS = {
  /** Prime CEE BAR-TH-129 : barème de l'entreprise ou de son partenaire, clés `H1`, `H2`, `H3`. */
  cee: 'cee-bar-th-129',
} as const;

export const CLIM_LIMITS = {
  rooms: 8,
  minArea: 5,
  maxArea: 60,
  /** Unités intérieures par unité extérieure (quadrisplit). */
  perOutdoor: 4,
  /** (J) Liaisons comprises dans la pose, par unité : longueur courante des unités préchargées. */
  includedLines: 5,
  /** Puissance maximale de la prime CEE et du taux de 5,5 %, par unité extérieure. */
  reducedMaxKw: 12,
} as const;

export const CLIM_SIZING = {
  ceilingHeight: 2.5,
  wattsPerM3: 45,
  spread: 0.15,
  /** Tailles courantes d'unités intérieures (kW). */
  unitSizes: [2, 2.5, 3.5, 5, 7],
} as const;

/** (J) Position du matériel dans sa fourchette de prix selon la gamme. */
export const CLIM_RANGE_POSITION: Record<string, number> = { standard: 0.2, silencieuse: 0.5, design: 0.8 };

/** (J) Surfaces (m²) qui bornent la fourchette du gainable : environ 10 000 € pour 150 m² chez Selectra. */
export const GAINABLE_SURFACE = { min: 30, max: 200 } as const;

export const CLIM_SOURCES = {
  prix: {
    label: 'Selectra, prix d’une climatisation (page mise à jour le 23/07/2026, prix hors mise en service)',
    url: 'https://selectra.info/energie/renovation-energetique/pompe-a-chaleur/climatisation/prix',
    date: '2026-07-23',
  },
  dimensionnement: {
    label: 'Selectra, prix d’une climatisation : puissance = surface × hauteur sous plafond × 45 W',
    url: 'https://selectra.info/energie/renovation-energetique/pompe-a-chaleur/climatisation/prix',
    date: '2026-07-23',
  },
  cee: {
    label: 'Selectra, prix d’une climatisation : prime CEE BAR-TH-129 de 300 à 900 € environ (SCOP d’au moins 3,9, 12 kW au plus, pose RGE)',
    url: 'https://selectra.info/energie/renovation-energetique/pompe-a-chaleur/climatisation/prix',
    date: '2026-07-23',
  },
} as const satisfies Record<string, Source>;

export interface ClimRoom {
  name: string;
  area: number;
  /** Puissance calculée (kW, non arrondie). */
  exactKw: number;
  /** Taille d'unité intérieure retenue (kW). */
  unitKw: number;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

const half = (value: number, mode: 'floor' | 'ceil' | 'round'): number => Math[mode](value * 2) / 2;
const round2 = (value: number): number => Math.round(value * 100) / 100;

/** Puissance d'une pièce en kW : surface × 2,5 m × 45 W par m³. */
export function climRoomPowerKw(area: number): number {
  return (area * CLIM_SIZING.ceilingHeight * CLIM_SIZING.wattsPerM3) / 1000;
}

/** Taille d'unité du commerce immédiatement supérieure (la plus grande au-delà). */
export function climUnitSize(kw: number): number {
  const sizes = CLIM_SIZING.unitSizes;
  return sizes.find((size) => size >= kw - 1e-9) ?? 7;
}

/**
 * Répartit les unités intérieures entre unités extérieures de 4 postes au plus, au plus juste :
 * 5 pièces font un trisplit et un bisplit, 8 pièces deux quadrisplits. Partagé avec la scène 3D.
 */
export function climOutdoorGroups(count: number): number[] {
  if (count <= 0) return [];
  const groups = Math.ceil(count / CLIM_LIMITS.perOutdoor);
  const base = Math.floor(count / groups);
  const extra = count % groups;
  return Array.from({ length: groups }, (_, index) => base + (index < extra ? 1 : 0));
}

/** Pièces saisies, nettoyées : surface bornée à 5–60 m², nom par défaut « Pièce n ». */
export function climRooms(value: unknown): ClimRoom[] {
  if (!Array.isArray(value)) return [];
  const rooms: ClimRoom[] = [];
  value.forEach((row: unknown, index) => {
    if (typeof row !== 'object' || row === null) return;
    const record = row as Record<string, unknown>;
    const raw = typeof record.area === 'number' && Number.isFinite(record.area) ? record.area : CLIM_LIMITS.minArea;
    const area = Math.min(CLIM_LIMITS.maxArea, Math.max(CLIM_LIMITS.minArea, raw));
    const name = typeof record.name === 'string' ? record.name.replace(/\s+/g, ' ').trim().slice(0, 40) : '';
    const exactKw = climRoomPowerKw(area);
    rooms.push({ name: name || t.clim.roomFallback(index + 1), area, exactKw, unitKw: climUnitSize(exactKw) });
  });
  return rooms;
}

interface Layout {
  rooms: ClimRoom[];
  /** Pièces par unité extérieure (gainable : un seul groupe). */
  groups: ClimRoom[][];
  /** Puissance calculée la plus forte d'une unité extérieure (kW). */
  maxGroupKw: number;
}

function layoutOf(rooms: ClimRoom[], ducted: boolean): Layout {
  const groups: ClimRoom[][] = [];
  if (ducted) {
    if (rooms.length > 0) groups.push(rooms);
  } else {
    let cursor = 0;
    for (const size of climOutdoorGroups(rooms.length)) {
      groups.push(rooms.slice(cursor, cursor + size));
      cursor += size;
    }
  }
  const maxGroupKw = Math.max(0, ...groups.map((group) => group.reduce((sum, room) => sum + room.exactKw, 0)));
  return { rooms, groups, maxGroupKw };
}

interface Situation {
  need: string;
  olderThan2: boolean | undefined;
  climate: ClimateResolution;
  maxGroupKw: number;
  today: string;
  /** null : équipement principal non chiffré (voir `aidExpenseHT`). */
  expenseHT: number | null;
}

/** Prime CEE « pompe à chaleur air/air » : chiffrée seulement avec le barème fourni par l'entreprise. */
function ceeAid(ctx: TradeContext, s: Situation): AidEstimate {
  const table = findAidTable(ctx.template, ctx.client, CLIM_AIDS.cee);
  const shell = {
    id: table?.id ?? CLIM_AIDS.cee,
    label: t.clim.aids.ceeLabel,
    authority: t.clim.aids.ceeAuthority,
    conditions: t.clim.aids.ceeConditions,
    scheduleDate: null,
    validUntil: table?.validUntil ?? null,
    source: table?.source ?? CLIM_SOURCES.cee,
    excludes: table?.excludes ?? [],
  };
  const notComputed = (text: string): AidEstimate => ({ ...shell, status: 'not-computed', amount: null, text });
  if (s.need === 'rafraichir') return { ...shell, status: 'not-eligible', amount: null, text: t.clim.aids.ceeCoolingOnly };
  if (s.olderThan2 === false) return { ...shell, status: 'not-eligible', amount: null, text: t.clim.aids.ceeTooRecent };
  if (s.climate.kind === 'outre-mer') return notComputed(t.clim.aids.ceeOverseas);
  if (s.maxGroupKw > CLIM_LIMITS.reducedMaxKw) return notComputed(t.clim.aids.ceeHighPower);
  if (!table || tableState(table, s.today) !== 'valid' || s.climate.kind !== 'metropole') return notComputed(t.clim.aids.ceeNotSet);
  if (s.expenseHT === null) return notComputed(t.aids.noExpense);
  const result = aidAmount({ table, key: s.climate.zone, today: s.today, expense: s.expenseHT });
  if (result.kind !== 'amount') return notComputed(t.clim.aids.ceeNotSet);
  return { ...shell, status: 'estimated', amount: result.amount, text: t.clim.aids.ceeAmount(s.climate.zone), scheduleDate: table.source.date };
}

function sizingOf(layout: Layout, ducted: boolean): EnergySizing {
  const total = layout.rooms.reduce((sum, room) => sum + room.exactKw, 0);
  const area = layout.rooms.reduce((sum, room) => sum + room.area, 0);
  const rows = ducted
    ? [t.clim.sizingDucted(area, layout.rooms.length, half(total, 'round'))]
    : layout.rooms.map((room) => t.clim.sizingRoom(room.name, room.area, room.exactKw, room.unitKw));
  return {
    label: t.clim.sizingLabel,
    unit: t.units.kw,
    value: half(total, 'round'),
    low: Math.max(1, half(total * (1 - CLIM_SIZING.spread), 'floor')),
    high: half(total * (1 + CLIM_SIZING.spread), 'ceil'),
    assumptions: [...rows, t.clim.sizingMethod, t.clim.sizingToConfirm],
    sources: [CLIM_SOURCES.dimensionnement],
  };
}

/** Délai d'intervention : pic de demande de mai à juillet. */
function seasonalLeadTime(today: string): LeadTime {
  const month = Number(today.slice(5, 7));
  return { productionWeeks: null, installDays: null, text: month >= 5 && month <= 7 ? t.clim.leadTimePeak : t.clim.leadTimeOffPeak };
}

function computeClim(ctx: TradeContext): TradeComputation {
  const { grid } = ctx;
  const need = ctx.optionOr('besoin', 'reversible');
  const housing = ctx.optionOr('logement', 'maison');
  const kind = ctx.optionOr('typeUnite', 'mural') as ClimUnit;
  const outdoor = ctx.optionOr('emplacementExterieur', 'sol');
  const finish = ctx.optionOr('finition', 'goulotte');
  const range = ctx.optionOr('gamme', 'standard');
  const distance = ctx.numberOr('distanceLiaisons', CLIM_LIMITS.includedLines);
  const ducted = kind === 'gainable';
  const climate = climateOf(ctx.region.department);
  const overseas = climate.kind === 'outre-mer';
  const rooms = climRooms(ctx.input.pieces);
  const tooMany = rooms.length > CLIM_LIMITS.rooms;
  const layout = layoutOf(rooms, ducted);
  // Sans pièce, au-delà de 8 pièces ou en outre-mer : prix « sur devis » (ligne principale à 0).
  const priced = rooms.length > 0 && !tooMany && !overseas;
  const g = CLIM_RANGE_POSITION[range] ?? 0.2;
  const needLabel = t.clim.needLabels[need] ?? '';
  const rangeLabel = t.clim.rangeLabels[range] ?? range;
  const equipment = CLIM_VAT.equipment;
  const labor = CLIM_VAT.labor;
  const lines: DraftLine[] = [];
  const at = (key: string, position: number): number => (priced ? round2(grid.priceAt(key, clamp01(position))) : 0);
  const powerPosition = (kw: number): number => clamp01((kw - 2) / 5);

  if (kind === 'cassette' || !priced) {
    // Cassette : aucun repère de prix ; ailleurs, prix à établir par l'entreprise.
    const count = Math.max(1, rooms.length);
    const label = kind === 'cassette' ? t.clim.cassette(count) : t.clim.unsized(t.clim.kindLabels[kind] ?? kind, count);
    const key =
      kind === 'cassette'
        ? CLIM_GRID.cassette
        : ducted
          ? CLIM_GRID.gainableMateriel
          : count > 1
            ? CLIM_GRID.multiMateriel
            : kind === 'console'
              ? CLIM_GRID.monoConsoleMateriel
              : CLIM_GRID.monoMuralMateriel;
    lines.push({
      id: 'installation',
      label,
      category: 'supply',
      quantity: 1,
      unit: t.units.flatFee,
      unitPriceHT: kind === 'cassette' ? grid.price(CLIM_GRID.cassette) : 0,
      gridKeys: [key],
      vatRuleId: equipment,
      main: true,
    });
  } else if (ducted) {
    const area = rooms.reduce((sum, room) => sum + room.area, 0);
    const total = rooms.reduce((sum, room) => sum + room.exactKw, 0);
    const position = clamp01((area - GAINABLE_SURFACE.min) / (GAINABLE_SURFACE.max - GAINABLE_SURFACE.min));
    lines.push(
      {
        id: 'gainable',
        label: t.clim.ducted(half(total, 'round'), rooms.length),
        category: 'supply',
        quantity: 1,
        unit: t.units.unit,
        unitPriceHT: at(CLIM_GRID.gainableMateriel, position),
        gridKeys: [CLIM_GRID.gainableMateriel],
        vatRuleId: equipment,
        main: true,
      },
      {
        id: 'pose',
        label: t.clim.poseDucted,
        category: 'labor',
        quantity: 1,
        unit: t.units.flatFee,
        unitPriceHT: at(CLIM_GRID.gainablePose, position),
        gridKeys: [CLIM_GRID.gainablePose],
        vatRuleId: labor,
      },
      {
        // (J) Mise en service d'un gainable au tarif d'un multisplit : un réseau de gaines à équilibrer.
        id: 'mise-en-service',
        label: t.clim.commissioning,
        category: 'labor',
        quantity: 1,
        unit: t.units.flatFee,
        unitPriceHT: at(CLIM_GRID.miseEnServiceMulti, position),
        gridKeys: [CLIM_GRID.miseEnServiceMulti],
        vatRuleId: labor,
      },
    );
    if (ctx.flag('comblesAccessibles') === false) {
      lines.push({
        id: 'faux-plafond',
        label: t.clim.ductedCasing,
        category: 'civil',
        quantity: 1,
        unit: t.units.flatFee,
        unitPriceHT: grid.price(CLIM_GRID.gainableCoffrage),
        gridKeys: [CLIM_GRID.gainableCoffrage],
        vatRuleId: labor,
      });
    }
  } else if (rooms.length === 1 && rooms[0]) {
    const room = rooms[0];
    const console = kind === 'console';
    const materiel = console ? CLIM_GRID.monoConsoleMateriel : CLIM_GRID.monoMuralMateriel;
    const pose = console ? CLIM_GRID.monoConsolePose : CLIM_GRID.monoMuralPose;
    const power = powerPosition(room.unitKw);
    lines.push(
      {
        id: 'monosplit',
        label: t.clim.mono(t.clim.kindMono[kind] ?? kind, needLabel, room.unitKw, rangeLabel),
        category: 'supply',
        quantity: 1,
        unit: t.units.unit,
        unitPriceHT: at(materiel, 0.5 * power + 0.5 * g),
        gridKeys: [materiel],
        vatRuleId: equipment,
        main: true,
      },
      {
        id: 'pose',
        label: t.clim.poseMono,
        category: 'labor',
        quantity: 1,
        unit: t.units.flatFee,
        unitPriceHT: at(pose, power),
        gridKeys: [pose],
        vatRuleId: labor,
      },
      {
        id: 'mise-en-service',
        label: t.clim.commissioning,
        category: 'labor',
        quantity: 1,
        unit: t.units.flatFee,
        unitPriceHT: at(CLIM_GRID.miseEnServiceMono, power),
        gridKeys: [CLIM_GRID.miseEnServiceMono],
        vatRuleId: labor,
      },
    );
  } else {
    const poseKeys: Record<number, string> = { 2: CLIM_GRID.multiPose2, 3: CLIM_GRID.multiPose3, 4: CLIM_GRID.multiPose4 };
    layout.groups.forEach((group, index) => {
      const count = group.length;
      const share = clamp01((count - 2) / 2);
      const meanPower = group.reduce((sum, room) => sum + powerPosition(room.unitKw), 0) / count;
      const suffix = layout.groups.length > 1 ? `-${index + 1}` : '';
      const poseKey = poseKeys[count] ?? CLIM_GRID.multiPose4;
      lines.push(
        {
          id: `multisplit${suffix}`,
          label: t.clim.multi(count, t.clim.kindPlural[kind] ?? kind, needLabel, t.clim.unitsList(group.map((room) => room.unitKw)), rangeLabel),
          category: 'supply',
          quantity: 1,
          unit: t.units.unit,
          unitPriceHT: at(CLIM_GRID.multiMateriel, 0.5 * share + 0.5 * g),
          gridKeys: [CLIM_GRID.multiMateriel],
          vatRuleId: equipment,
          main: index === 0,
        },
        {
          id: `pose${suffix}`,
          label: t.clim.poseMulti(count),
          category: 'labor',
          quantity: 1,
          unit: t.units.flatFee,
          unitPriceHT: at(poseKey, meanPower),
          gridKeys: [poseKey],
          vatRuleId: labor,
        },
        {
          id: `mise-en-service${suffix}`,
          label: t.clim.commissioning,
          category: 'labor',
          quantity: 1,
          unit: t.units.flatFee,
          unitPriceHT: at(CLIM_GRID.miseEnServiceMulti, share),
          gridKeys: [CLIM_GRID.miseEnServiceMulti],
          vatRuleId: labor,
        },
      );
    });
    if (kind === 'console') {
      lines.push({
        id: 'supplement-console',
        label: t.clim.consoleSupplement,
        category: 'supply',
        quantity: rooms.length,
        unit: t.units.unit,
        unitPriceHT: grid.price(CLIM_GRID.multiConsole),
        gridKeys: [CLIM_GRID.multiConsole],
        vatRuleId: equipment,
      });
    }
  }

  /* Postes chiffrés par l'entreprise. */
  const units = ducted ? 1 : rooms.length;
  if (rooms.length > 0 && distance > CLIM_LIMITS.includedLines) {
    const extra = Math.round((distance - CLIM_LIMITS.includedLines) * 10) / 10;
    lines.push({
      id: 'liaisons',
      label: t.clim.lines(extra, units),
      category: 'supply',
      quantity: Math.round(extra * units * 10) / 10,
      unit: 'ml',
      unitPriceHT: grid.price(CLIM_GRID.liaisons),
      gridKeys: [CLIM_GRID.liaisons],
      vatRuleId: labor,
    });
  }
  if (rooms.length > 0 && finish === 'encastrees') {
    lines.push({
      id: 'encastrement',
      label: t.clim.concealed,
      category: 'civil',
      quantity: 1,
      unit: t.units.flatFee,
      unitPriceHT: grid.price(CLIM_GRID.encastrement),
      gridKeys: [CLIM_GRID.encastrement],
      vatRuleId: labor,
    });
  }
  if (rooms.length > 0 && outdoor === 'toit') {
    lines.push({
      id: 'toiture',
      label: t.clim.roof,
      category: 'civil',
      quantity: Math.max(1, layout.groups.length),
      unit: t.units.unit,
      unitPriceHT: grid.price(CLIM_GRID.toiture),
      gridKeys: [CLIM_GRID.toiture],
      vatRuleId: labor,
    });
  }

  /* Avis. */
  const notices: Notice[] = [];
  const notice = (code: string, severity: 'info' | 'warning', text: string): void => {
    notices.push({ kind: 'info', code, severity, text });
  };
  if (rooms.length === 0) notice('clim-sans-piece', 'warning', t.clim.notices.noRoom);
  if (tooMany) notice('clim-pieces', 'warning', t.clim.notices.tooMany);
  if (overseas) notice('clim-outre-mer', 'warning', t.clim.notices.overseas);
  notice('clim-dimensionnement', 'info', t.clim.notices.sizing);
  if (overseas) notice('clim-tva', 'info', t.overseasVat);
  else if (need === 'rafraichir') notice('clim-tva', 'info', t.clim.notices.vatCoolingOnly);
  else {
    const high = layout.maxGroupKw > CLIM_LIMITS.reducedMaxKw ? ` ${t.clim.notices.vatHighPower}` : '';
    notice('clim-tva', 'info', `${t.clim.notices.vatReversible}${high}`);
  }
  if (kind === 'cassette') notice('clim-cassette', 'warning', t.clim.notices.cassette);
  if (ducted) notice('clim-gainable', 'info', t.clim.notices.ducted);
  if (ducted && ctx.flag('comblesAccessibles') === false) notice('clim-faux-plafond', 'info', t.clim.notices.ductedNoAttic);
  if (housing === 'appartement') notice('clim-copropriete', 'info', t.clim.notices.apartment);
  if (outdoor !== 'toit') notice('clim-urbanisme', 'info', t.clim.notices.urbanism);
  notice('clim-fluides', 'info', t.clim.notices.refrigerant);
  notice('clim-bruit', 'info', t.clim.notices.noise);
  notice('clim-options', 'info', t.clim.notices.extras);
  notice('clim-entretien', 'info', t.clim.notices.maintenance);

  /* Puissance et aides. */
  let sizing: EnergySizing | null = null;
  let sizingNote: string | null = null;
  if (rooms.length === 0) sizingNote = t.clim.sizingNoRoom;
  else if (tooMany) sizingNote = t.clim.sizingTooMany;
  else if (overseas) sizingNote = t.clim.sizingOverseas;
  else sizing = sizingOf(layout, ducted);

  const situation: Situation = {
    need,
    olderThan2: ctx.flag('logementPlus2Ans'),
    climate,
    maxGroupKw: layout.maxGroupKw,
    today: ctx.today,
    expenseHT: aidExpenseHT(lines),
  };
  const energy: EnergyDraft = {
    sizing,
    sizingNote,
    sizingTitle: t.clim.sizingLabel,
    aids: [ceeAid(ctx, situation)],
    aidNotes: [t.clim.aids.noMpr],
    savings: null,
    savingsNote: null,
  };

  const derived: DerivedQuantity[] = [];
  if (rooms.length > 0 && !tooMany) {
    // Les trois premières grandeurs s'affichent sur la vue 3D.
    if (sizing) derived.push({ id: 'puissance', label: t.clim.derivedPower, value: sizing.value, unit: t.units.kw });
    derived.push({ id: 'unites-interieures', label: t.clim.derivedIndoor, value: ducted ? 1 : rooms.length, unit: '' });
    if (ducted) derived.push({ id: 'bouches', label: t.clim.derivedOutlets, value: rooms.length, unit: '' });
    derived.push({ id: 'unites-exterieures', label: t.clim.derivedOutdoor, value: layout.groups.length, unit: '' });
    derived.push({ id: 'surface', label: t.clim.derivedSurface, value: rooms.reduce((sum, room) => sum + room.area, 0), unit: 'm²' });
  }

  return { lines, notices, derived, energy, leadTime: seasonalLeadTime(ctx.today) };
}

export const climatisationModule: TradeModule = {
  id: 'climatisation',
  requiredGridKeys: Object.values(CLIM_GRID),
  requiredVatRules: [CLIM_VAT.equipment, CLIM_VAT.labor],
  requiredFields: {
    besoin: CLIM_NEEDS,
    logement: CLIM_HOUSING,
    logementPlus2Ans: null,
    pieces: null,
    typeUnite: CLIM_UNITS,
    comblesAccessibles: null,
    distanceLiaisons: null,
    emplacementExterieur: CLIM_OUTDOOR,
    finition: CLIM_FINISHES,
    gamme: CLIM_RANGES,
    cp: null,
  },
  offers: null,
  energy: energyFamily,
  compute: computeClim,
  score: () => [],
};
