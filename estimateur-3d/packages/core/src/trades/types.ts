/**
 * Contrat d'un module de prix métier. Un module est une fonction pure : il lit les entrées
 * normalisées et la grille, et rend des lignes HT « brutes ». Le moteur (`engine.ts`) applique
 * ensuite le coefficient régional, la TVA par ligne, le minimum de facturation et les arrondis.
 */
import type { EnergyDraft, EnergyFamily } from '../energy';
import type { DerivedQuantity, LeadTime, LineCategory, Notice, PropertyValuation, SeparateItem } from '../estimate';
import type { GridReader } from '../grid';
import type { RegionResolution } from '../regions';
import type { ClientConfig, EstimatorInput, ISODate, LegalFlag, TradeId, TradeTemplate } from '../schema';

export interface DraftLine {
  id: string;
  label: string;
  category: LineCategory;
  quantity: number;
  unit: string;
  /** Prix unitaire HT avant coefficient régional. 0 = poste non chiffré. */
  unitPriceHT: number;
  gridKeys: string[];
  /** Id d'une règle de `template.vatRules`. */
  vatRuleId: string;
  detail?: string;
  /** Poste principal : s'il n'est pas chiffré, l'estimation passe en « sur devis ». */
  main?: boolean;
}

export interface TradeComputation {
  lines: DraftLine[];
  derived?: DerivedQuantity[];
  notices?: Notice[];
  /** Postes hors total (taxe d'aménagement…). */
  separate?: SeparateItem[];
  leadTime?: LeadTime | null;
  /** Avertissements pour l'entreprise, jamais montrés au particulier. */
  internalWarnings?: string[];
  /** Minimum de facturation HT : clé de grille du seuil et règle de TVA du complément éventuel. */
  minimumBilling?: { gridKey: string; vatRuleId: string } | null;
  /** Drapeaux légaux ajoutés par le cas calculé (ex. carport solaire). */
  extraLegalFlags?: LegalFlag[];
  /** Bloc énergie (puissance, aides, économies) des métiers de la famille Énergie. */
  energy?: EnergyDraft;
  /**
   * Immobilier : valeur du bien à la place des lignes (alors vides). Le moteur en tire le statut,
   * la fourchette et la mention indicative propre à une valeur ; il n'applique ni TVA ni coefficient.
   */
  valuation?: PropertyValuation;
}

export interface TradeContext {
  template: TradeTemplate;
  client: ClientConfig;
  /** Entrées normalisées : champs visibles, valeurs par défaut appliquées, sans le champ contact. */
  input: EstimatorInput;
  grid: GridReader;
  region: RegionResolution;
  today: ISODate;
  /** Taux horaire HT de pose : celui du département en mode `hourly-rate`, sinon celui de la grille. */
  hourlyRate(gridKey: string): number;
  /** Multiplicateur de la part de main-d'œuvre d'un prix « posé » (1 hors mode `hourly-rate`). */
  laborFactor(gridKey: string): number;
  /** Id d'option d'un champ à choix unique ; erreur explicite si absent ou inconnu du template. */
  option(fieldId: string): string;
  /** Comme `option`, mais rend `fallback` si le champ est absent ou masqué. */
  optionOr(fieldId: string, fallback: string): string;
  /** Ids d'un champ à choix multiple ([] si absent). */
  options(fieldId: string): string[];
  /** Valeur numérique dans les bornes du champ ; erreur explicite sinon. */
  number(fieldId: string): number;
  numberOr(fieldId: string, fallback: number): number;
  /** Valeur d'un interrupteur ; undefined si le visiteur n'a pas répondu. */
  flag(fieldId: string): boolean | undefined;
  /** Libellé affichable d'une option (libellé client pris en compte). */
  label(fieldId: string, optionId: string): string;
}

export type OfferTierId = 'essentiel' | 'confort' | 'premium';

export interface OfferTier {
  tier: OfferTierId;
  /** Id de l'option du champ de gamme qui correspond à cette offre. */
  optionId: string;
}

export interface TradeModule {
  id: TradeId;
  /** Clés de grille que le template doit fournir (contrôle croisé des configs). */
  requiredGridKeys: readonly string[];
  /** Préfixes de clés facultatives qu'une grille cliente peut ajouter (ex. une majoration par département). */
  optionalGridKeyPrefixes?: readonly string[];
  /** Règles de TVA que le template doit déclarer. */
  requiredVatRules: readonly string[];
  /**
   * Champs lus par le module. Pour un champ à options, la liste des ids que le module sait chiffrer ;
   * null pour un champ sans options.
   */
  requiredFields: Readonly<Record<string, readonly string[] | null>>;
  /** Champ qui porte la gamme pour les offres A/B/C, ou null si le métier n'en a pas. */
  offers: { field: string; tiers: readonly OfferTier[] } | null;
  compute(ctx: TradeContext): TradeComputation;
  /**
   * Famille Énergie : complète le brouillon `energy` de `compute` et le résume pour le lead
   * (`energyFamily` de energy.ts). Passer par le module garde ce code hors des builds des autres métiers.
   */
  energy?: EnergyFamily;
  /**
   * Règles de scoring propres au métier (ex. PAC : chauffage au fioul +30). Points signés, ajoutés
   * aux critères génériques ; le total reste borné entre 0 et 100.
   */
  score?(input: EstimatorInput): ScoreRule[];
}

export interface ScoreRule {
  /** Raison lisible par l'entreprise. */
  label: string;
  points: number;
}

export type TradeRegistry = ReadonlyMap<TradeId, TradeModule>;
