/**
 * Résultat du moteur de prix. Tout est sérialisable en JSON (aucune fonction, aucune Date).
 * Le bloc `internal` est destiné à l'entreprise : il ne doit JAMAIS être affiché au particulier
 * (utiliser `toPublicEstimate` avant tout rendu côté visiteur).
 */
import type { EnergyOutcome } from './energy';
import type { ISODate, LegalFlag, PriceQuartiles, PropertyType, Source, TradeId, VatRate } from './schema';

export type LineCategory = 'supply' | 'labor' | 'option' | 'civil' | 'admin';

export const LINE_CATEGORIES: readonly LineCategory[] = ['supply', 'labor', 'option', 'civil', 'admin'];

export interface EstimateLine {
  id: string;
  /** Libellé français, affichable tel quel. */
  label: string;
  category: LineCategory;
  quantity: number;
  /** Unité française affichable : « m² », « ml », « u », « h », « forfait ». */
  unit: string;
  /** Prix unitaire HT, coefficient régional inclus, arrondi au centime. */
  unitPriceHT: number;
  totalHT: number;
  vatRate: VatRate;
  /** Id de la règle de `template.vatRules` appliquée à cette ligne. */
  vatRuleId: string;
  totalVAT: number;
  totalTTC: number;
  /** Clés de grille lues pour calculer cette ligne. */
  gridKeys: string[];
  /** true seulement si toutes les clés de grille utilisées sont calibrées. */
  calibrated: boolean;
  /** Poste demandé mais non chiffré (prix de grille à 0) : montant nul, à préciser au devis. */
  unpriced: boolean;
  /** Précision de calcul lisible (ex. « 2 côtés, 17,5 m² »). */
  detail?: string;
}

export interface Amounts { ht: number; vat: number; ttc: number }

export interface VatBreakdown { rate: VatRate; baseHT: number; vat: number; ttc: number }

export interface EstimateTotals extends Amounts {
  byCategory: Record<LineCategory, Amounts>;
  /** Trié par taux croissant. */
  byVatRate: VatBreakdown[];
}

/** Fourchette TTC arrondie à la centaine, ancrée sur le total calculé. */
export interface EstimateRange {
  lowTTC: number;
  centralTTC: number;
  highTTC: number;
  /** Écarts appliqués (ex. -0.05 et 0.15). */
  lowPct: number;
  highPct: number;
}

/** Poste affiché à part, jamais additionné au total (ex. taxe d'aménagement). */
export interface SeparateItem {
  id: string;
  kind: 'taxe-amenagement' | 'other';
  label: string;
  /** Montant estimé en euros ; null si non chiffrable. */
  amount: number | null;
  /** Hypothèses affichées avec le montant. */
  assumptions: string[];
  source?: Source;
}

export type NoticeKind = 'urbanism' | 'vat' | 'legal' | 'info';

export type UrbanismBadge = 'aucune-formalite' | 'dp' | 'pc' | 'architecte';

export interface Notice {
  kind: NoticeKind;
  /** Identifiant stable, pour les tests et le style. */
  code: string;
  severity: 'info' | 'warning';
  /** Texte court pour un badge (urbanisme). */
  title?: string;
  /** Texte complet, affichable tel quel. */
  text: string;
  badge?: UrbanismBadge;
  source?: Source;
}

export interface DerivedQuantity { id: string; label: string; value: number; unit: string }

export interface LeadTime {
  /** Fabrication ou approvisionnement, en semaines. */
  productionWeeks: [number, number] | null;
  /** Pose, en jours. */
  installDays: [number, number] | null;
  /** Phrase affichable. */
  text: string;
}

export interface EstimateRegion {
  postcode: string | null;
  department: string | null;
  /** null tant que le code postal n'est pas saisi. */
  inServiceArea: boolean | null;
  mode: 'department' | 'hourly-rate';
  /** Coefficient appliqué à toutes les lignes (1 en mode taux horaire). */
  coefficient: number;
  /** Taux horaire HT utilisé pour la pose (null si le métier n'en utilise pas). */
  hourlyRate: number | null;
}

/** Réservé à l'entreprise : jamais montré au particulier. */
export interface EstimateInternal {
  usedGridKeys: string[];
  /** Clés utilisées marquées `calibrated: false`. */
  uncalibratedKeys: string[];
  /** Clés utilisées dont la valeur est 0 (poste non chiffré ou coefficient neutre par défaut). */
  zeroValuedKeys: string[];
  /** Avertissements pour l'entreprise (grille, TVA forcée, zone, barèmes…). */
  warnings: string[];
  /** Règles de TVA dont le taux vient de `client.vatOverrides`. */
  vatOverrides: { ruleId: string; rate: VatRate; note: string }[];
  /** Total TTC exact avant arrondi à la centaine. */
  rawTotalTTC: number;
  /** Complément ajouté pour atteindre le minimum de facturation (HT), 0 sinon. */
  minimumBillingTopUpHT: number;
}

/**
 * - `priced` : tout est chiffré ;
 * - `partial` : au moins un poste secondaire n'est pas chiffré (voir les notices) ;
 * - `quote-only` : le cœur du projet n'est pas chiffrable avec la grille, afficher « sur devis »
 *   (en immobilier : aucune valeur affichable, une visite est proposée).
 */
export type EstimateStatus = 'priced' | 'partial' | 'quote-only';

/** Immobilier : un effet appliqué au prix au m² de départ. */
export interface ValuationAdjustment {
  id: string;
  /** Libellé français, affichable tel quel. */
  label: string;
  /** Effet relatif sur le prix au m² : 0.05 = +5 %. */
  effect: number;
  /** `dvf` : estimé sur les ventes de la zone ; `grid` : coefficient de la grille, sourcé ou hypothèse. */
  origin: 'dvf' | 'grid';
  gridKey?: string;
  source: Source;
  /** true seulement pour un coefficient calibré par l'agence. */
  calibrated: boolean;
}

export type ValuationConfidence = 'elevee' | 'moyenne' | 'faible';

/** Pourquoi aucune valeur n'est affichée : pas de statistiques, secteur absent, trop peu de ventes du type. */
export type ValuationVisitReason = 'no-market' | 'no-sector' | 'few-sales';

export interface ValuationMarketBasis {
  /** Ventes retenues du type de bien dans le secteur. */
  sales: number;
  period: { from: ISODate; to: ISODate };
  /** Prix au m² des ventes du secteur, tels quels. */
  perSqm: PriceQuartiles;
  /** Bien de référence des ventes ramenées : surface médiane, terrain médian (maisons). */
  reference: { surface: number; land?: number };
  /** Point de départ : prix au m² médian des ventes ramenées au bien de référence. */
  basePerSqm: number;
  /** Évolution du prix au m² médian entre les deux dernières années publiées. */
  trend: { fromYear: number; toYear: number; change: number } | null;
  /** Attribution des données (Licence Ouverte 2.0). */
  source: { label: string; license: string; updatedAt: ISODate };
}

/**
 * Immobilier : valeur d'un bien, à la place des lignes de travaux. Pas de TVA : `Estimate.range`
 * reprend la fourchette de valeur (au millier d'euros), les totaux restent à 0.
 */
export interface PropertyValuation {
  outcome: 'value' | 'visit-needed';
  reason: ValuationVisitReason | null;
  propertyType: PropertyType;
  /** Surface habitable déclarée, en m². */
  surface: number;
  sector: { id: string; label: string } | null;
  market: ValuationMarketBasis | null;
  adjustments: ValuationAdjustment[];
  /** Prix au m² retenus, arrondis à 10 €. */
  perSqm: { low: number; central: number; high: number } | null;
  /** Valeur estimée, arrondie au millier d'euros. */
  value: { low: number; central: number; high: number } | null;
  confidence: ValuationConfidence | null;
  /** Seuil de ventes en dessous duquel aucune valeur n'est affichée. */
  minSales: number;
}

export interface Estimate {
  schemaVersion: 2;
  trade: TradeId;
  templateVersion: string;
  clientId: string;
  /** Date de calcul, AAAA-MM-JJ. */
  computedAt: ISODate;
  currency: 'EUR';
  status: EstimateStatus;
  lines: EstimateLine[];
  totals: EstimateTotals;
  range: EstimateRange;
  separate: SeparateItem[];
  notices: Notice[];
  derived: Record<string, DerivedQuantity>;
  leadTime: LeadTime | null;
  region: EstimateRegion;
  /** Drapeaux légaux actifs pour cette estimation (template + cas particuliers du métier). */
  legalFlags: LegalFlag[];
  /** Puissance, aides, reste à charge et économies : métiers de la famille Énergie seulement. */
  energy?: EnergyOutcome;
  /** Immobilier : valeur du bien (aucune ligne de travaux, aucune TVA). Absent pour les autres métiers. */
  valuation?: PropertyValuation;
  internal: EstimateInternal;
}

export type PublicEstimate = Omit<Estimate, 'internal'>;

/** Copie sans le bloc interne : c'est la seule forme à passer aux composants côté visiteur. */
export function toPublicEstimate(estimate: Estimate): PublicEstimate {
  const { internal: _internal, ...rest } = estimate;
  return rest;
}
