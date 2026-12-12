/**
 * Schémas de configuration du moteur v2.
 * Extrait normatif du brief (section « Schémas de config ») : ne pas renommer
 * un champ sans mettre à jour les templates, les configs clients et le JSON Schema.
 */

export type ISODate = string; // 'AAAA-MM-JJ'

export type TradeId =
  | 'pergola' | 'carport' | 'veranda' | 'cloture' | 'terrasse' | 'piscine'
  | 'extension' | 'toiture' | 'menuiseries' | 'cuisine' | 'salle-de-bain'
  | 'pac' | 'climatisation' | 'photovoltaique' | 'immobilier';

export type Family = 'exterieur' | 'bassin' | 'bati' | 'interieur' | 'energie' | 'immobilier';

export type VatRate = 0.055 | 0.1 | 0.2;

export interface Source { label: string; url?: string; date: ISODate }

export type ConditionOp = 'eq' | 'neq' | 'in' | 'gt' | 'gte' | 'lt' | 'lte';

export type Condition =
  | { field: string; op: ConditionOp; value: unknown }
  | { all: Condition[] }
  | { any: Condition[] };

export type FieldType =
  | 'cards' | 'cards-multi' | 'slider' | 'stepper' | 'toggle' | 'select'
  | 'color' | 'postcode' | 'address' | 'rooms' | 'lines' | 'contact';

export type FieldEffect = 'price' | 'scene' | 'vat' | 'aids' | 'legal' | 'score';

export interface FieldOption { id: string; label: string; image?: string; badge?: string }

export interface FieldDef {
  id: string;
  type: FieldType;
  label: string;
  help?: string;
  required: boolean;
  options?: FieldOption[];
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  /** Listes (`rooms`, `lines`) : nombre maximal de lignes. */
  maxItems?: number;
  default?: unknown;
  visibleIf?: Condition;
  affects: FieldEffect[];
}

export interface StepDef { id: string; title: string; cta: string; fields: string[] }

export interface VatRule {
  id: string;
  label: string;
  /** Taux si la condition est vraie (ou toujours, sans condition). */
  rate: VatRate;
  when?: Condition;
  otherwise?: VatRate;
  source: Source;
}

export type LegalFlag =
  | 'estimation-indicative' | 'france-renov' | 'credit' | 'urbanisme' | 'taxe-amenagement'
  | 'securite-piscine' | 'aides-datees' | 'rge' | 'demarchage-interdit' | 'dvf'
  | 'honoraires-immo' | 'opt-in-telephone' | 'maprimeadapt';

export type PriceUnit = '€/m²' | '€/ml' | '€/u' | '€' | '€/Wc' | '€/h' | '%';

export interface PriceEntry {
  /** HT ; [min, max] si la source donne une fourchette. */
  value: number | [number, number];
  unit: PriceUnit;
  source: Source;
  /** false = valeur de marché par défaut, jamais calibrée sur les devis du client. */
  calibrated: boolean;
}

export type PriceGrid = Record<string, PriceEntry>;

export interface AidTable {
  id: string;
  label: string;
  authority: string;
  /** Montants par catégorie de revenus ou par cas. */
  amounts: Record<string, number>;
  ceilings?: Record<string, number>;
  conditions: string[];
  /** Ids d'aides non cumulables. */
  excludes?: string[];
  validFrom: ISODate;
  validUntil: ISODate;
  source: Source;
}

export interface SceneRef { family: string; preset: string }

export interface TradeTemplate {
  id: TradeId;
  version: string;
  family: Family;
  label: string;
  steps: StepDef[];
  fields: Record<string, FieldDef>;
  /** Module de prix : packages/core/src/trades/<id>.ts */
  pricingModule: TradeId;
  vatRules: VatRule[];
  /** Blocs de résultat, dans l'ordre d'affichage. */
  outputs: string[];
  scene: SceneRef | null;
  legalFlags: LegalFlag[];
  defaultGrid: PriceGrid;
  defaultAids?: AidTable[];
}

export type CreditMode = 'none' | 'illustrative' | 'partner';

/*
 * Immobilier : statistiques de ventes (DVF) de la zone du client, produites par `tools/dvf`.
 * Uniquement des agrégats d'au moins `minSales` ventes : ni adresse, ni vente isolée.
 */

export type PropertyType = 'maison' | 'appartement';

/** Quartiles d'un prix au m², en euros. */
export interface PriceQuartiles { p25: number; p50: number; p75: number }

/** Ventes d'un type de bien dans un secteur. */
export interface MarketTypeStats {
  /** Ventes retenues après nettoyage. */
  sales: number;
  /** Prix au m² des ventes, tels quels. */
  perSqm: PriceQuartiles;
  /** Prix au m² des mêmes ventes ramenées au bien de référence du secteur (surface, terrain, sans dépendance). */
  adjustedPerSqm: PriceQuartiles;
  /** Bien de référence : surface habitable médiane et, pour les maisons, terrain médian (m²). */
  reference: { surface: number; land?: number };
  /** Prix au m² médian par année civile, pour les années d'au moins `minSales` ventes. */
  years?: { year: number; sales: number; p50: number }[];
}

export interface MarketSector {
  /** Code postal, ou identifiant kebab-case d'un regroupement de codes postaux défini par l'agence. */
  id: string;
  label: string;
  /** Codes postaux couverts ; un code postal n'appartient qu'à un secteur. */
  postcodes: string[];
  maison?: MarketTypeStats;
  appartement?: MarketTypeStats;
}

/**
 * Effets estimés sur les ventes de la zone (régression du logarithme du prix au m², à secteur égal).
 * `sales: 0` : effets non estimés, donc nuls.
 */
export interface MarketModel {
  /** Élasticité du prix au m² à la surface habitable. */
  surface: number;
  /** Écart des ventes comprenant une dépendance (garage, parking ou cave). */
  dependency: number;
  /** Élasticité du prix au m² au terrain (maisons). */
  land?: number;
  sales: number;
}

export interface MarketData {
  /** Attribution exigée par la Licence Ouverte : producteur, licence, date de mise à jour des fichiers. */
  source: { label: string; license: string; updatedAt: ISODate };
  /** Dates de mutation couvertes. */
  period: { from: ISODate; to: ISODate };
  generatedAt: ISODate;
  /** En dessous de ce nombre de ventes, aucune valeur n'est affichée : une visite est proposée. */
  minSales: number;
  models: { maison?: MarketModel; appartement?: MarketModel };
  sectors: MarketSector[];
}

export interface ClientConfig {
  schemaVersion: 2;
  clientId: string;
  trade: TradeId;
  templateVersion: string;
  brand: {
    name: string;
    legalName: string;
    /** Interdit dans une démo non sollicitée. */
    logo?: { src: string; alt: string };
    colors: { primary: string; accent: string; bg?: string; ink?: string };
    fonts?: { display?: string; ui?: string };
    /** Mention discrète de l'éditeur. */
    poweredBy: boolean;
  };
  contact: { phone?: string; email: string; address?: string; whatsapp?: string };
  booking?: { url: string; provider: 'calcom' | 'calendly' | 'autre' };
  legal: {
    siret: string;
    insurance?: { insurer: string; policy?: string; area?: string };
    rge?: { domains: string[]; validUntil?: ISODate };
    /** Uniquement les labels réellement détenus. */
    labels?: string[];
    legalNoticeUrl: string;
    privacyPolicyUrl: string;
    /** Immobilier : barème d'honoraires. */
    honorairesUrl?: string;
    retentionMonths: number;
  };
  flags: {
    /** Forcé à true pour les métiers de la famille énergie. */
    franceRenov: boolean;
    credit: { mode: CreditMode; taeg?: number; months?: number[]; lender?: string };
    phoneOptIn: boolean;
    newsletterOptIn: boolean;
    /** Défaut : true. */
    showPriceBeforeContact: boolean;
    /** Cuisinistes : 3D + rendez-vous, sans prix. */
    hidePrice: boolean;
  };
  /** Grille du client : surcharge defaultGrid clé par clé. */
  grid: PriceGrid;
  options: { id: string; enabled: boolean; label?: string }[];
  vatOverrides?: { ruleId: string; rate: VatRate; note: string }[];
  regions: {
    mode: 'department' | 'hourly-rate';
    /** Code département -> coefficient, ou taux horaire en mode 'hourly-rate'. */
    coefficients: Record<string, number>;
    /** Départements desservis. */
    serviceArea: string[];
    outOfArea: 'flag-lead' | 'message-only';
  };
  aids?: AidTable[];
  /** Ex. { low: -0.05, high: 0.15 }, ancrée sur le prix calculé. */
  range: { low: number; high: number };
  leads: {
    recipients: string[];
    channel: 'brevo' | 'resend' | 'cf-email';
    webhook?: { url: string };
    sheet?: { url: string };
    confirmationToProspect: boolean;
  };
  domain: { host: string; embedOrigins: string[] };
  /**
   * Widget anti-robot du formulaire de contact. `siteKey` est la clé de site Turnstile (publique) ;
   * la clé secrète reste dans les secrets du projet Pages, jamais dans une config.
   */
  turnstile?: { siteKey: string };
  analytics: 'none' | 'cf-web-analytics';
  dates: { gridValidFrom: ISODate; reviewedAt: ISODate };
  /** Immobilier : ventes DVF agrégées de la zone du client (`tools/dvf`). */
  market?: MarketData;
}

/** État saisi par le visiteur : id de champ -> valeur. Jamais de donnée personnelle hors du champ `contact`. */
export type EstimatorInput = Record<string, unknown>;
