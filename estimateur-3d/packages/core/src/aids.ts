/**
 * Aides publiques : lecture des barèmes datés (`AidTable`), catégorie de revenus, cumul.
 * Fonctions pures. Règles tenues partout :
 * - une aide n'est chiffrée qu'avec un barème en vigueur à la date de référence, et porte sa date ;
 * - un barème expiré ou pas encore en vigueur ne chiffre rien (le texte le dit) ;
 * - une aide ne dépasse jamais la dépense prise en compte ;
 * - deux aides incompatibles (`excludes`) ne s'additionnent jamais : la première de la liste est retenue.
 */
import type { AidTable, ClientConfig, ISODate, Source, TradeTemplate } from './schema';

export type IncomeCategory = 'bleu' | 'jaune' | 'violet' | 'rose';
/** Catégories qui ont un plafond ; au-delà du plafond Violet, la catégorie est Rose. */
export const CAPPED_CATEGORIES = ['bleu', 'jaune', 'violet'] as const;
export type CappedCategory = (typeof CAPPED_CATEGORIES)[number];

export const CATEGORY_LABELS: Record<IncomeCategory, string> = {
  bleu: 'Bleu (revenus très modestes)',
  jaune: 'Jaune (revenus modestes)',
  violet: 'Violet (revenus intermédiaires)',
  rose: 'Rose (revenus supérieurs)',
};

/**
 * Tranches de revenu fiscal de référence [min, max[ (max null : sans limite), communes aux métiers
 * qui demandent le revenu du foyer (pompe à chaleur, menuiseries, salle de bain).
 */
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

export type AidStatus = 'estimated' | 'not-eligible' | 'not-computed';

export interface AidEstimate {
  id: string;
  label: string;
  authority: string;
  status: AidStatus;
  /** Montant estimé en euros (une aide n'est pas soumise à la TVA) ; null sauf pour `estimated`. */
  amount: number | null;
  /** Ce que le visiteur lit : base du calcul, ou raison de la non-éligibilité ou du non-calcul. */
  text: string;
  conditions: string[];
  /** Date du barème appliqué : c'est elle que porte la mention « barème en vigueur au … ». */
  scheduleDate: ISODate | null;
  /** Date limite du barème (date de dépôt du dossier). */
  validUntil: ISODate | null;
  source: Source | null;
  excludes: string[];
}

export type TableState = 'valid' | 'expired' | 'not-yet-valid';

export function tableState(table: Pick<AidTable, 'validFrom' | 'validUntil'>, today: ISODate): TableState {
  if (today < table.validFrom) return 'not-yet-valid';
  if (today > table.validUntil) return 'expired';
  return 'valid';
}

/** Barème d'id `id` : celui du client s'il en déclare un, sinon celui du template. */
export function findAidTable(
  template: Pick<TradeTemplate, 'defaultAids'>,
  client: Pick<ClientConfig, 'aids'>,
  id: string,
): AidTable | null {
  return client.aids?.find((table) => table.id === id) ?? template.defaultAids?.find((table) => table.id === id) ?? null;
}

/* ------------------------------------------------------------------------------------------------
 * Plafonds de ressources : clés `<zone>.<catégorie>.<personnes>` (1 à 5) et `<zone>.<catégorie>.supp`
 * (par personne supplémentaire), zone `idf` ou `hors-idf`, dans `ceilings` d'un barème.
 * ---------------------------------------------------------------------------------------------- */

export type IncomeArea = 'idf' | 'hors-idf';

export function incomeCeiling(table: AidTable, area: IncomeArea, category: CappedCategory, persons: number): number | null {
  const ceilings = table.ceilings ?? {};
  const size = Math.max(1, Math.floor(persons));
  const base = ceilings[`${area}.${category}.${Math.min(size, 5)}`];
  if (base === undefined) return null;
  if (size <= 5) return base;
  const extra = ceilings[`${area}.${category}.supp`];
  return extra === undefined ? null : base + (size - 5) * extra;
}

/** Catégorie d'un revenu fiscal de référence exact : la première dont le plafond n'est pas dépassé. */
export function incomeCategory(table: AidTable, area: IncomeArea, persons: number, rfr: number): IncomeCategory | null {
  for (const category of CAPPED_CATEGORIES) {
    const ceiling = incomeCeiling(table, area, category, persons);
    if (ceiling === null) return null;
    if (rfr <= ceiling) return category;
  }
  return 'rose';
}

export interface BracketCategory {
  /** Catégorie retenue : celle de la borne haute de la tranche, la moins favorable. */
  retained: IncomeCategory;
  /** Catégorie de la borne basse : la plus favorable que la tranche permette. */
  best: IncomeCategory;
}

/**
 * Catégorie d'une tranche de revenu [min, max[ (max null = sans limite). Quand la tranche chevauche
 * un plafond, la catégorie la moins favorable est retenue : l'aide n'est jamais surestimée.
 */
export function bracketCategory(
  table: AidTable,
  area: IncomeArea,
  persons: number,
  bracket: { min: number; max: number | null },
): BracketCategory | null {
  const best = incomeCategory(table, area, persons, bracket.min);
  const retained = bracket.max === null ? 'rose' : incomeCategory(table, area, persons, bracket.max);
  if (best === null || retained === null) return null;
  return { retained, best };
}

/* ------------------------------------------------------------------------------------------------
 * Montant d'un barème.
 * ---------------------------------------------------------------------------------------------- */

export interface AmountLookup {
  table: AidTable;
  /** Clé du montant dans `amounts` (catégorie, zone et tranche…). */
  key: string;
  today: ISODate;
  /** Dépense prise en compte pour plafonner l'aide (TTC). */
  expense: number;
}

export type AmountResult =
  | { kind: 'amount'; amount: number; capped: boolean }
  | { kind: 'no-amount' }
  | { kind: 'expired' }
  | { kind: 'not-yet-valid' };

/**
 * Montant du barème pour `key`, plafonné à la dépense prise en compte (et au plafond `depense` du
 * barème s'il en a un). Pas de montant pour la clé : le cas n'est pas visé par le barème.
 */
export function aidAmount({ table, key, today, expense }: AmountLookup): AmountResult {
  const state = tableState(table, today);
  if (state !== 'valid') return { kind: state };
  const amount = table.amounts[key];
  if (amount === undefined || amount <= 0) return { kind: 'no-amount' };
  const ceiling = table.ceilings?.depense;
  const eligibleExpense = Math.max(0, ceiling === undefined ? expense : Math.min(expense, ceiling));
  const capped = amount > eligibleExpense;
  return { kind: 'amount', amount: Math.round(capped ? eligibleExpense : amount), capped };
}

/**
 * Dépense HT sur laquelle une aide se plafonne, ou null quand l'équipement principal (ligne `main`)
 * n'est pas chiffré : la dépense est alors inconnue et l'aide n'est pas chiffrée.
 */
export function aidExpenseHT(lines: readonly { quantity: number; unitPriceHT: number; main?: boolean }[]): number | null {
  const main = lines.filter((line) => line.main);
  if (main.length === 0 || main.some((line) => line.quantity * line.unitPriceHT <= 0)) return null;
  return lines.reduce((sum, line) => sum + line.quantity * line.unitPriceHT, 0);
}

/* ------------------------------------------------------------------------------------------------
 * Cumul.
 * ---------------------------------------------------------------------------------------------- */

export interface Cumulated {
  /** Aides chiffrées retenues ensemble, dans l'ordre de la liste. */
  kept: AidEstimate[];
  /** Aides chiffrées écartées parce qu'incompatibles avec une aide retenue avant elles. */
  dropped: AidEstimate[];
  total: number | null;
}

/** Additionne les aides chiffrées compatibles entre elles ; `excludes` est lu dans les deux sens. */
export function cumulate(aids: readonly AidEstimate[]): Cumulated {
  const kept: AidEstimate[] = [];
  const dropped: AidEstimate[] = [];
  for (const aid of aids) {
    if (aid.status !== 'estimated' || aid.amount === null) continue;
    const clash = kept.some((other) => other.excludes.includes(aid.id) || aid.excludes.includes(other.id));
    (clash ? dropped : kept).push(aid);
  }
  const total = kept.length > 0 ? kept.reduce((sum, aid) => sum + (aid.amount ?? 0), 0) : null;
  return { kept, dropped, total };
}

/** Date de barème la plus ancienne parmi les aides chiffrées (celle que porte la mention), ou null. */
export function scheduleDateOf(aids: readonly AidEstimate[]): ISODate | null {
  const dates = aids.filter((aid) => aid.status === 'estimated' && aid.scheduleDate !== null).map((aid) => aid.scheduleDate as ISODate);
  return dates.length > 0 ? [...dates].sort()[0]! : null;
}

/**
 * Date de barème à annoncer pour une config, avant tout calcul (contrôle des mentions au build) :
 * la plus ancienne date de source des barèmes en vigueur à `today`, ou null s'il n'y en a aucun.
 */
export function configAidsScheduleDate(
  template: Pick<TradeTemplate, 'defaultAids'>,
  client: Pick<ClientConfig, 'aids'>,
  today: ISODate,
): ISODate | null {
  const ids = new Set([...(template.defaultAids ?? []), ...(client.aids ?? [])].map((table) => table.id));
  const dates = [...ids]
    .map((id) => findAidTable(template, client, id))
    .filter((table): table is AidTable => table !== null && tableState(table, today) === 'valid')
    .map((table) => table.source.date);
  return dates.length > 0 ? [...dates].sort()[0]! : null;
}
