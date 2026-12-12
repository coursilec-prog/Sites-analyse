/**
 * Pompe à chaleur air/eau (brief, métier 12).
 * Puissance : P = G × S × 2,5 m × (20 °C − température de base), G selon l'isolation, température
 * de base selon la zone climatique et l'altitude (ordre de grandeur, à confirmer par une étude).
 * Prix : matériel[type] à la position de la puissance dans la fourchette + ECS intégrée + pose
 * + désembouage + déposes (non chiffrées faute de repère), TVA 5,5 % sur un logement de plus de 2 ans.
 * Aides : MaPrimeRénov' par geste (barème daté du template), Coup de pouce si l'entreprise en
 * fournit le barème, offre intégrée signalée sans montant ; cumul et reste à charge par le moteur.
 */
import type { AidEstimate, IncomeCategory } from '../aids';
import { aidAmount, aidExpenseHT, bracketCategory, CATEGORY_LABELS, findAidTable, tableState } from '../aids';
import type { ClimateResolution } from '../climate';
import { baseTemperature, BASE_TEMPERATURE_SOURCE, CLIMATE_ZONE_SOURCE, climateOf } from '../climate';
import type { AltitudeClass } from '../climate';
import type { EnergyDraft, EnergySavings, EnergySizing } from '../energy';
import { energyFamily } from '../energy';
import type { DerivedQuantity, Notice } from '../estimate';
import { frEnergie } from '../i18n/fr-energie';
import { frPac } from '../i18n/fr-pac';
import { isIleDeFrance } from '../regions';
import type { AidTable, EstimatorInput, Source } from '../schema';
import type { DraftLine, ScoreRule, TradeComputation, TradeContext, TradeModule } from './types';

const t = { ...frEnergie, pac: frPac };

export const PAC_HEATING = ['fioul', 'gaz', 'electrique', 'bois', 'charbon'] as const;
export const PAC_HOUSING = ['maison', 'appartement'] as const;
export const PAC_EMITTERS = ['radiateurs-fonte-acier', 'radiateurs-alu', 'plancher-chauffant'] as const;
export const PAC_INSULATION = ['bonne', 'moyenne', 'faible'] as const;
export const PAC_TYPES = ['a-definir', 'monobloc', 'bi-bloc'] as const;
export const PAC_ALTITUDES = ['moins-400', '400-800', 'plus-800'] as const;

/** Tranches de revenu fiscal de référence [min, max[ (max null : sans limite). */
export const RFR_BRACKETS: Record<string, { min: number; max: number | null }> = {
  'rfr-moins-15000': { min: 0, max: 15000 },
  'rfr-15000-20000': { min: 15000, max: 20000 },
  'rfr-20000-25000': { min: 20000, max: 25000 },
  'rfr-25000-30000': { min: 25000, max: 30000 },
  'rfr-30000-40000': { min: 30000, max: 40000 },
  'rfr-40000-50000': { min: 40000, max: 50000 },
  'rfr-50000-65000': { min: 50000, max: 65000 },
  'rfr-65000-85000': { min: 65000, max: 85000 },
  'rfr-plus-85000': { min: 85000, max: null },
};
export const RFR_UNKNOWN = 'non-communique';

export const PAC_VAT = 'pac-renovation-energetique';

export const PAC_GRID = {
  monobloc: 'materiel.monobloc',
  biBloc: 'materiel.bi-bloc',
  ecs: 'ecs.integree',
  pose: 'pose',
  desembouage: 'desembouage',
  deposeChaudiere: 'depose.chaudiere',
  deposeCuve: 'depose.cuve-fioul',
  reseau: 'reseau.creation',
} as const;

export const PAC_AIDS = {
  /** Plafonds de ressources de l'Anah (clés `idf|hors-idf.bleu|jaune|violet.1…5|supp`). */
  ceilings: 'anah-plafonds-ressources-2026',
  /** MaPrimeRénov' par geste, PAC air/eau : montants par catégorie, plafond `depense`. */
  mpr: 'mpr-pac-air-eau-2026',
  /** Coup de pouce « Chauffage » : barème de l'entreprise, clés `<zone>.<tranche de surface>`. */
  coupDePouce: 'coup-de-pouce-pac-air-eau',
  /** Offre intégrée : signalée seulement, sans barème. */
  offreIntegree: 'offre-integree-pac',
} as const;

/** Coefficient G (W/m³·°C) selon l'isolation : niveaux RT 2005, années 1990–2000 et 1974–1982 (Selectra). */
export const PAC_G: Record<(typeof PAC_INSULATION)[number], number> = { bonne: 0.75, moyenne: 0.95, faible: 1.4 };
export const PAC_SIZING = {
  ceilingHeight: 2.5,
  indoor: 20,
  /** Fourchette affichée autour du calcul. */
  spread: 0.15,
  /** Puissances de bas et de haut de fourchette des prix de matériel. */
  minKw: 4,
  maxKw: 16,
} as const;

export const G_SOURCE: Source = {
  label: 'Selectra, dimensionnement d’une pompe à chaleur air/eau (P = G × V × ΔT, coefficients G par époque d’isolation)',
  url: 'https://selectra.info/energie/renovation-energetique/pompe-a-chaleur/air-eau-dimensionnement',
  date: '2026-06-11',
};

/** Hypothèses d'économies : énergies dont le prix est sourcé et daté. */
export const PAC_SAVINGS = {
  scop: 2.9,
  electricityPrice: 0.2001,
  gasPrice: 0.169,
  gasBoilerEfficiency: 0.92,
  margin: 0.15,
} as const;

export const SAVINGS_SOURCES: Source[] = [
  {
    label: 'Selectra, prix d’une pompe à chaleur : hypothèse de SCOP de 2,9 et rendement de chaudière gaz de 92 % (ADEME)',
    url: 'https://selectra.info/energie/renovation-energetique/pompe-a-chaleur/prix',
    date: '2026-12-09',
  },
  {
    label: 'Selectra, tarif réglementé (Tarif Bleu) option Base 6 kVA au 1er août 2026, délibération de la CRE du 15/07/2026 : 0,2001 € le kWh',
    url: 'https://selectra.info/energie/actualites/marche/nouveaux-prix-electricite-tarif-bleu-1er-aout-2026',
    date: '2026-07-17',
  },
  {
    label: 'Selectra, prix repère de vente du gaz de la CRE pour décembre 2026 (chauffage) : 0,169 € le kWh',
    url: 'https://selectra.info/energie/guides/tarifs/gaz/evolution',
    date: '2026-11-19',
  },
];

const OFFRE_INTEGREE_SOURCE: Source = {
  label: 'JeChange, offre intégrée pour les pompes à chaleur (arrêté du 06/11/2026, travaux démarrés depuis le 17/11/2026)',
  url: 'https://www.jechange.fr/energie/electricite/news/pompe-a-chaleur-maprimerenov-perd-aide-9800-euros-offre-integree-17-novembre',
  date: '2026-11-17',
};

const FOSSIL = new Set(['fioul', 'gaz', 'charbon']);
const BOILERS = new Set(['fioul', 'gaz', 'bois', 'charbon']);

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

const half = (value: number, mode: 'floor' | 'ceil' | 'round'): number => Math[mode](value * 2) / 2;

/** Puissance de chauffage en kW (non arrondie). */
export function heatingPowerKw(surface: number, g: number, base: number): number {
  return (g * surface * PAC_SIZING.ceilingHeight * (PAC_SIZING.indoor - base)) / 1000;
}

export interface PacPower {
  /** Puissance calculée, non arrondie (kW). */
  exact: number;
  /** Arrondie au demi-kW : la valeur affichée et celle de la scène 3D. */
  kw: number;
  g: number;
  base: number;
  climate: Extract<ClimateResolution, { kind: 'metropole' }>;
}

/**
 * Puissance de chauffage d'un logement, ou null hors métropole et pour un département inconnu
 * (la méthode et ses températures de base ne valent que pour la métropole). Partagée par le
 * chiffrage et la scène 3D, pour que l'unité extérieure dessinée suive la puissance affichée.
 */
export function pacHeatingPower(input: { surface: number; insulation: string; department: string | null; altitude: string }): PacPower | null {
  const climate = climateOf(input.department);
  if (climate.kind !== 'metropole') return null;
  const altitude = (PAC_ALTITUDES as readonly string[]).includes(input.altitude) ? (input.altitude as AltitudeClass) : 'moins-400';
  const g = PAC_G[input.insulation as (typeof PAC_INSULATION)[number]] ?? PAC_G.moyenne;
  const base = baseTemperature(climate.zone, altitude);
  const exact = heatingPowerKw(input.surface, g, base);
  return { exact, kw: half(exact, 'round'), g, base, climate };
}

export function surfaceBand(surface: number): 'moins-70' | '70-90' | 'plus-90' {
  if (surface < 70) return 'moins-70';
  if (surface < 90) return '70-90';
  return 'plus-90';
}

interface Situation {
  heating: string;
  housing: string;
  mainHome: boolean | undefined;
  olderThan2: boolean | undefined;
  surface: number;
  persons: number;
  bracket: string | null;
  climate: ClimateResolution;
  idf: boolean;
  today: string;
  /** null : équipement principal non chiffré (voir `aidExpenseHT`). */
  expenseHT: number | null;
}

function baseAid(table: Pick<AidTable, 'id' | 'label' | 'authority'> | null, fallback: { id: string; label: string; authority: string }) {
  return { id: table?.id ?? fallback.id, label: fallback.label, authority: fallback.authority };
}

/** MaPrimeRénov' par geste pour une PAC air/eau. */
function mprAid(ctx: TradeContext, s: Situation, warnings: string[]): AidEstimate | null {
  const table = findAidTable(ctx.template, ctx.client, PAC_AIDS.mpr);
  const ceilings = findAidTable(ctx.template, ctx.client, PAC_AIDS.ceilings);
  const head = baseAid(table, { id: PAC_AIDS.mpr, label: t.aids.mprLabel, authority: t.aids.mprAuthority });
  const shell = {
    ...head,
    conditions: table ? t.aids.mprConditions(table.validUntil) : [],
    scheduleDate: null,
    validUntil: table?.validUntil ?? null,
    source: table?.source ?? null,
    excludes: table?.excludes ?? [],
  };
  if (!table) return null;
  const state = tableState(table, s.today);
  if (state === 'expired') {
    // Barème expiré : le bloc disparaît pour le visiteur, l'entreprise est prévenue dans le lead.
    warnings.push(t.aids.expiredWarning(table.id, table.validUntil));
    return null;
  }
  if (state === 'not-yet-valid') return { ...shell, status: 'not-computed', amount: null, text: t.aids.mprNoSchedule };
  if (s.mainHome === false) return { ...shell, status: 'not-eligible', amount: null, text: t.aids.mprNotMainHome };
  if (s.olderThan2 === false) return { ...shell, status: 'not-eligible', amount: null, text: t.aids.mprTooRecent };
  const bracket = s.bracket ? RFR_BRACKETS[s.bracket] : undefined;
  if (!bracket) return { ...shell, status: 'not-computed', amount: null, text: t.aids.mprNeedsIncome };
  if (!ceilings || tableState(ceilings, s.today) !== 'valid') {
    if (ceilings && tableState(ceilings, s.today) === 'expired') warnings.push(t.aids.expiredWarning(ceilings.id, ceilings.validUntil));
    return { ...shell, status: 'not-computed', amount: null, text: t.aids.mprNoSchedule };
  }
  const area = s.idf ? 'idf' : 'hors-idf';
  const category = bracketCategory(ceilings, area, s.persons, bracket);
  if (!category) return { ...shell, status: 'not-computed', amount: null, text: t.aids.mprNoSchedule };
  const categoryText = t.aids.category(CATEGORY_LABELS[category.retained], s.persons, s.idf);
  const straddle = category.best !== category.retained ? ` ${t.aids.categoryStraddle(CATEGORY_LABELS[category.best])}` : '';
  if (category.retained === 'rose') {
    return { ...shell, status: 'not-eligible', amount: null, text: `${t.aids.mprRose}${straddle}` };
  }
  if (s.expenseHT === null) return { ...shell, status: 'not-computed', amount: null, text: `${categoryText} ${t.aids.noExpense}${straddle}` };
  const result = aidAmount({ table, key: category.retained, today: s.today, expense: s.expenseHT });
  if (result.kind !== 'amount') return { ...shell, status: 'not-computed', amount: null, text: t.aids.mprNoSchedule };
  const capped = result.capped && table.ceilings?.depense !== undefined ? ` ${t.aids.capped(table.ceilings.depense)}` : '';
  return {
    ...shell,
    status: 'estimated',
    amount: result.amount,
    text: `${categoryText} ${t.aids.mprAmount}${capped}${straddle}`,
    scheduleDate: table.source.date,
  };
}

/** Coup de pouce « Chauffage » : chiffré seulement avec le barème fourni par l'entreprise. */
function coupDePouceAid(ctx: TradeContext, s: Situation): AidEstimate {
  const table = findAidTable(ctx.template, ctx.client, PAC_AIDS.coupDePouce);
  const shell = {
    ...baseAid(table, { id: PAC_AIDS.coupDePouce, label: t.aids.coupDePouceLabel, authority: t.aids.coupDePouceAuthority }),
    conditions: t.aids.coupDePouceConditions,
    scheduleDate: null,
    validUntil: table?.validUntil ?? null,
    source: table?.source ?? null,
    excludes: table?.excludes ?? [PAC_AIDS.offreIntegree],
  };
  if (!FOSSIL.has(s.heating)) return { ...shell, status: 'not-eligible', amount: null, text: t.aids.coupDePouceFossilOnly };
  if (!table || tableState(table, s.today) !== 'valid') return { ...shell, status: 'not-computed', amount: null, text: t.aids.coupDePouceNotSet };
  if (s.climate.kind !== 'metropole') return { ...shell, status: 'not-computed', amount: null, text: t.aids.coupDePouceOverseas };
  if (s.expenseHT === null) return { ...shell, status: 'not-computed', amount: null, text: t.aids.noExpense };
  const band = surfaceBand(s.surface);
  const result = aidAmount({ table, key: `${s.climate.zone}.${band}`, today: s.today, expense: s.expenseHT });
  if (result.kind !== 'amount') return { ...shell, status: 'not-computed', amount: null, text: t.aids.coupDePouceNotSet };
  return {
    ...shell,
    status: 'estimated',
    amount: result.amount,
    text: t.aids.coupDePouceAmount(s.climate.zone, t.aids.surfaceBands[band] ?? band),
    scheduleDate: table.source.date,
  };
}

/** Offre intégrée : signalée quand la situation semble y correspondre ; jamais chiffrée. */
function offreIntegreeAid(ctx: TradeContext, s: Situation): AidEstimate | null {
  if (s.today < '2026-11-17') return null;
  if (s.housing !== 'maison' || s.mainHome !== true || !FOSSIL.has(s.heating)) return null;
  const ceilings = findAidTable(ctx.template, ctx.client, PAC_AIDS.ceilings);
  const bracket = s.bracket ? RFR_BRACKETS[s.bracket] : undefined;
  if (!ceilings || !bracket || tableState(ceilings, s.today) !== 'valid') return null;
  const category = bracketCategory(ceilings, s.idf ? 'idf' : 'hors-idf', s.persons, bracket);
  const modest = (value: IncomeCategory): boolean => value === 'bleu' || value === 'jaune';
  if (!category || !modest(category.best)) return null;
  return {
    id: PAC_AIDS.offreIntegree,
    label: t.aids.offreIntegreeLabel,
    authority: t.aids.offreIntegreeAuthority,
    status: 'not-computed',
    amount: null,
    text: modest(category.retained) ? t.aids.offreIntegreeText : t.aids.offreIntegreeMaybe,
    conditions: t.aids.offreIntegreeConditions,
    scheduleDate: null,
    validUntil: null,
    source: OFFRE_INTEGREE_SOURCE,
    excludes: [PAC_AIDS.mpr, PAC_AIDS.coupDePouce],
  };
}

function savingsOf(heating: string, bill: number, heatingLabel: string): { savings: EnergySavings | null; note: string | null } {
  const { scop, electricityPrice, gasPrice, gasBoilerEfficiency, margin } = PAC_SAVINGS;
  let pacCost: number;
  const assumptions = [t.savings.bill(bill), t.savings.scop(scop), t.savings.electricity(electricityPrice)];
  if (heating === 'electrique') {
    pacCost = bill / scop;
  } else if (heating === 'gaz') {
    pacCost = (bill * gasBoilerEfficiency * electricityPrice) / (gasPrice * scop);
    assumptions.push(t.savings.gas(gasPrice, gasBoilerEfficiency));
  } else {
    return { savings: null, note: t.savings.notComputed(heatingLabel) };
  }
  const central = bill - pacCost;
  if (central <= 0) return { savings: null, note: t.savings.none };
  assumptions.push(t.savings.margin);
  const tens = (value: number): number => Math.round(value / 10) * 10;
  return {
    savings: { low: tens(central * (1 - margin)), high: tens(central * (1 + margin)), assumptions, sources: SAVINGS_SOURCES },
    note: null,
  };
}

function computePac(ctx: TradeContext): TradeComputation {
  const { grid } = ctx;
  const heating = ctx.option('chauffageActuel');
  const housing = ctx.option('logement');
  const emitters = ctx.option('emetteurs');
  const insulation = ctx.option('isolation') as (typeof PAC_INSULATION)[number];
  const type = ctx.optionOr('typePac', 'a-definir');
  const altitude = ctx.optionOr('altitude', 'moins-400') as AltitudeClass;
  const surface = ctx.number('surface');
  const ecs = ctx.flag('ecs') === true;
  const climate = climateOf(ctx.region.department);
  const vatRuleId = PAC_VAT;

  /* Puissance. */
  let sizing: EnergySizing | null = null;
  let sizingNote: string | null = null;
  let power: number | null = null;
  const computed = pacHeatingPower({ surface, insulation, department: ctx.region.department, altitude });
  if (computed) {
    const { exact, g, base, climate } = computed;
    power = computed.kw;
    sizing = {
      label: t.sizing.heatingLabel,
      unit: t.units.kw,
      value: power,
      low: Math.max(1, half(exact * (1 - PAC_SIZING.spread), 'floor')),
      high: half(exact * (1 + PAC_SIZING.spread), 'ceil'),
      assumptions: [
        t.sizing.surface(surface),
        t.sizing.insulation(ctx.label('isolation', insulation), g),
        t.sizing.climate(climate.subZone === 'H3' ? 'H3' : `${climate.zone} (${climate.subZone})`, t.sizing.altitude[altitude] ?? '', base),
        t.sizing.method,
        t.sizing.toConfirm,
      ],
      sources: [G_SOURCE, BASE_TEMPERATURE_SOURCE, CLIMATE_ZONE_SOURCE],
    };
  } else {
    sizingNote = climate.kind === 'outre-mer' ? t.sizing.overseas : t.sizing.unknownPlace;
  }

  /* Lignes. */
  const position = power === null ? 0 : clamp01((power - PAC_SIZING.minKw) / (PAC_SIZING.maxKw - PAC_SIZING.minKw));
  const typeLabel = type === 'a-definir' ? t.pac.typeUnknown : ctx.label('typePac', type).toLowerCase();
  let unitPrice = 0;
  let unitKeys: string[] = [PAC_GRID.monobloc, PAC_GRID.biBloc];
  if (power !== null) {
    if (type === 'monobloc') {
      unitKeys = [PAC_GRID.monobloc];
      unitPrice = grid.priceAt(PAC_GRID.monobloc, position);
    } else if (type === 'bi-bloc') {
      unitKeys = [PAC_GRID.biBloc];
      unitPrice = grid.priceAt(PAC_GRID.biBloc, position);
    } else {
      unitPrice = (grid.priceAt(PAC_GRID.monobloc, position) + grid.priceAt(PAC_GRID.biBloc, position)) / 2;
    }
  }
  const round = (value: number): number => Math.round(value * 100) / 100;
  const lines: DraftLine[] = [
    {
      id: 'pac',
      label: power === null ? t.pac.unitUnsized(typeLabel) : t.pac.unit(typeLabel, power),
      category: 'supply',
      quantity: 1,
      unit: t.units.unit,
      unitPriceHT: round(unitPrice),
      gridKeys: unitKeys,
      vatRuleId,
      main: true,
    },
  ];
  if (ecs) {
    lines.push({
      id: 'ecs',
      label: t.pac.ecs,
      category: 'option',
      quantity: 1,
      unit: t.units.unit,
      unitPriceHT: grid.price(PAC_GRID.ecs),
      gridKeys: [PAC_GRID.ecs],
      vatRuleId,
    });
  }
  lines.push({
    id: 'pose',
    label: t.pac.pose,
    category: 'labor',
    quantity: 1,
    unit: t.units.flatFee,
    unitPriceHT: power === null ? 0 : round(grid.priceAt(PAC_GRID.pose, position)),
    gridKeys: [PAC_GRID.pose],
    vatRuleId,
  });
  if (heating !== 'electrique') {
    lines.push({
      id: 'desembouage',
      label: t.pac.desembouage,
      category: 'labor',
      quantity: 1,
      unit: t.units.flatFee,
      unitPriceHT: grid.price(PAC_GRID.desembouage),
      gridKeys: [PAC_GRID.desembouage],
      vatRuleId,
    });
  }
  if (BOILERS.has(heating)) {
    lines.push({
      id: 'depose-chaudiere',
      label: t.pac.deposeChaudiere(ctx.label('chauffageActuel', heating)),
      category: 'civil',
      quantity: 1,
      unit: t.units.flatFee,
      unitPriceHT: grid.price(PAC_GRID.deposeChaudiere),
      gridKeys: [PAC_GRID.deposeChaudiere],
      vatRuleId,
    });
  }
  if (heating === 'fioul') {
    lines.push({
      id: 'depose-cuve',
      label: t.pac.deposeCuve,
      category: 'civil',
      quantity: 1,
      unit: t.units.flatFee,
      unitPriceHT: grid.price(PAC_GRID.deposeCuve),
      gridKeys: [PAC_GRID.deposeCuve],
      vatRuleId,
    });
  }
  if (heating === 'electrique') {
    lines.push({
      id: 'reseau',
      label: t.pac.reseau,
      category: 'supply',
      quantity: 1,
      unit: t.units.flatFee,
      unitPriceHT: grid.price(PAC_GRID.reseau),
      gridKeys: [PAC_GRID.reseau],
      vatRuleId,
    });
  }

  /* Avis. */
  const notices: Notice[] = [{ kind: 'info', code: 'pac-dimensionnement', severity: 'info', text: t.pac.notices.sizing }];
  if (climate.kind === 'outre-mer') notices.push({ kind: 'info', code: 'pac-outre-mer', severity: 'warning', text: t.pac.notices.overseas });
  if (climate.kind === 'unknown') notices.push({ kind: 'info', code: 'pac-zone-inconnue', severity: 'warning', text: t.pac.notices.noZone });
  if (power !== null && power > PAC_SIZING.maxKw) {
    notices.push({ kind: 'info', code: 'pac-forte-puissance', severity: 'warning', text: t.pac.notices.highPower(power) });
  }
  if (emitters === 'radiateurs-fonte-acier') notices.push({ kind: 'info', code: 'pac-emetteurs', severity: 'info', text: t.pac.notices.emitters });
  if (heating === 'electrique') notices.push({ kind: 'info', code: 'pac-chauffage-electrique', severity: 'warning', text: t.pac.notices.electric });
  if (housing === 'appartement') notices.push({ kind: 'info', code: 'pac-copropriete', severity: 'info', text: t.pac.notices.apartment });
  notices.push({ kind: 'info', code: 'pac-bruit', severity: 'info', text: t.pac.notices.noise });
  notices.push({ kind: 'info', code: 'pac-entretien', severity: 'info', text: t.pac.notices.maintenance });

  /* Aides. */
  const internalWarnings: string[] = [];
  const persons = ctx.numberOr('foyer', 1);
  const bracketId = ctx.optionOr('rfr', RFR_UNKNOWN);
  const situation: Situation = {
    heating,
    housing,
    mainHome: ctx.flag('residencePrincipale'),
    olderThan2: ctx.flag('logementPlus2Ans'),
    surface,
    persons,
    bracket: bracketId === RFR_UNKNOWN ? null : bracketId,
    climate,
    idf: isIleDeFrance(ctx.region.department),
    today: ctx.today,
    expenseHT: aidExpenseHT(lines),
  };
  const aids: AidEstimate[] = [];
  const mpr = mprAid(ctx, situation, internalWarnings);
  if (mpr) aids.push(mpr);
  aids.push(coupDePouceAid(ctx, situation));
  const offre = offreIntegreeAid(ctx, situation);
  if (offre) aids.push(offre);
  const aidNotes: string[] = [];
  if (aids.some((aid) => aid.status === 'estimated')) aidNotes.push(t.aids.capping);
  aidNotes.push(t.aids.next2027);

  const { savings, note: savingsNote } = savingsOf(heating, ctx.number('factureChauffage'), ctx.label('chauffageActuel', heating));
  const energy: EnergyDraft = { sizing, sizingNote, aids, aidNotes, savings, savingsNote };

  const derived: DerivedQuantity[] = [];
  if (power !== null) derived.push({ id: 'puissance', label: t.pac.derivedPower, value: power, unit: t.units.kw });
  derived.push({ id: 'surface', label: t.pac.derivedSurface, value: surface, unit: 'm²' });

  return { lines, notices, derived, energy, internalWarnings, leadTime: null };
}

function scorePac(input: EstimatorInput): ScoreRule[] {
  const heating = input.chauffageActuel;
  if (heating === 'fioul') return [{ label: t.pac.scoreFioul, points: 30 }];
  if (heating === 'gaz') return [{ label: t.pac.scoreGaz, points: 20 }];
  return [];
}

export const pacModule: TradeModule = {
  id: 'pac',
  requiredGridKeys: Object.values(PAC_GRID),
  requiredVatRules: [PAC_VAT],
  requiredFields: {
    chauffageActuel: PAC_HEATING,
    logement: PAC_HOUSING,
    residencePrincipale: null,
    logementPlus2Ans: null,
    surface: null,
    cp: null,
    altitude: PAC_ALTITUDES,
    emetteurs: PAC_EMITTERS,
    ecs: null,
    isolation: PAC_INSULATION,
    typePac: PAC_TYPES,
    foyer: null,
    rfr: [...Object.keys(RFR_BRACKETS), RFR_UNKNOWN],
    factureChauffage: null,
  },
  offers: null,
  energy: energyFamily,
  compute: computePac,
  score: scorePac,
};
