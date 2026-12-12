/**
 * Contrat du lead, partagé entre le navigateur (construction, scoring)
 * et la Pages Function `POST /api/lead` (validation, livraison).
 * Aucune de ces données ne va dans l'état partagé (hash) ni dans localStorage.
 */
import type { TradeId } from './schema';

/** Preuve de consentement : texte exact affiché, version du formulaire, horodatage ISO 8601. */
export interface ConsentProof {
  granted: boolean;
  text: string;
  version: string;
  at: string;
}

export type LeadPriority = 'prioritaire' | 'normal' | 'faible';

export interface LeadEstimateSummary {
  currency: 'EUR';
  lowTTC: number;
  centralTTC: number;
  highTTC: number;
  lines: { label: string; totalTTC: number; vatRate: number }[];
  /** Mentions et alertes affichées au visiteur (urbanisme, TVA retenue…). */
  notices: string[];
  /** Immobilier : base de la fourchette de valeur (les montants ci-dessus sont alors une valeur, sans TVA). */
  valuation?: LeadValuationSummary;
}

/** Immobilier : ce que le visiteur a vu de la valeur de son bien. */
export interface LeadValuationSummary {
  propertyType: 'maison' | 'appartement';
  surface: number;
  sector: string;
  /** Ventes comparables du secteur et période couverte. */
  sales: number;
  period: { from: string; to: string };
  perSqm: { low: number; central: number; high: number };
  confidence: 'elevee' | 'moyenne' | 'faible';
  /** Ajustements appliqués : libellé et effet relatif (0.05 = +5 %). */
  adjustments: { label: string; effect: number }[];
}

export interface Lead {
  schemaVersion: 2;
  /** `<templateId>@<templateVersion>` */
  formVersion: string;
  clientId: string;
  trade: TradeId;
  /** ISO 8601, heure du navigateur. */
  createdAt: string;
  identity: { firstName: string; lastName?: string };
  /** Email ou téléphone : l'un des deux est requis. */
  contact: { email?: string; phone?: string; message?: string };
  project: {
    postcode?: string;
    department?: string;
    inServiceArea?: boolean;
    /** Entrées brutes du parcours (hors champ contact). */
    inputs: Record<string, unknown>;
    /** Récapitulatif lisible « Champ : valeur », dans l'ordre du parcours. */
    summary: { label: string; value: string }[];
  };
  /** null si le client masque le prix (`flags.hidePrice`). */
  estimate: LeadEstimateSummary | null;
  consents: {
    recontact: ConsentProof;
    phone?: ConsentProof;
    newsletter?: ConsentProof;
  };
  source: {
    utm?: Record<string, string>;
    referrer?: string;
    page?: string;
    embed: boolean;
  };
  score: { value: number; priority: LeadPriority; reasons: string[] };
  /** Avertissements internes pour l'entreprise (ex. barème d'aides expiré). Jamais affichés au visiteur. */
  warnings: string[];
}

/** Corps de la requête `POST /api/lead`. */
export interface LeadSubmission {
  lead: Lead;
  turnstileToken: string;
  /** Honeypot : doit rester vide. */
  hp: string;
  /** Durée de saisie côté navigateur, en millisecondes. */
  elapsedMs: number;
}

/** Réponse de la Function. Le navigateur n'affiche un succès que sur `ok: true` (HTTP 2xx). */
export type LeadResponse =
  | { ok: true; reference: string }
  | { ok: false; error: 'invalid' | 'forbidden' | 'spam' | 'delivery-failed' | 'server' };
