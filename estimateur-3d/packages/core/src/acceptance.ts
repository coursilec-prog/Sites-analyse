/**
 * Banc d'acceptation client : le prix central calculé doit tomber à ±15 % du total TTC
 * de chaque devis réel fourni par le client. Un seul écart bloque la livraison.
 */
import { computeEstimate } from './engine';
import type { ComputeOptions } from './engine';
import type { ClientConfig, EstimatorInput, ISODate, TradeTemplate } from './schema';

export const ACCEPTANCE_TOLERANCE = 0.15;
/** Nombre minimal de devis réels attendus dans `acceptance/quotes.json`. */
export const ACCEPTANCE_MIN_QUOTES = 3;

export interface AcceptanceQuote {
  id: string;
  label?: string;
  /** Date du devis, AAAA-MM-JJ. */
  date?: ISODate;
  /** Entrées du parcours qui correspondent au devis (jamais de donnée personnelle). */
  input: EstimatorInput;
  totalTTC: number;
}

export interface AcceptanceFile {
  /** true = jeu d'essai fabriqué pour exercer le banc ; ne vaut pas calibrage. */
  synthetic?: boolean;
  note?: string;
  quotes: AcceptanceQuote[];
}

export interface AcceptanceResult {
  id: string;
  totalTTC: number;
  centralTTC: number;
  /** Écart relatif signé : (central − total) / total. */
  deviation: number;
  pass: boolean;
}

export interface AcceptanceReport {
  pass: boolean;
  tolerance: number;
  results: AcceptanceResult[];
}

export function runAcceptance(
  template: TradeTemplate,
  client: ClientConfig,
  file: AcceptanceFile,
  opts: ComputeOptions & { tolerance?: number } = {},
): AcceptanceReport {
  const tolerance = opts.tolerance ?? ACCEPTANCE_TOLERANCE;
  const results = file.quotes.map((quote): AcceptanceResult => {
    const estimate = computeEstimate(template, client, quote.input, opts);
    const centralTTC = estimate.range.centralTTC;
    const deviation = quote.totalTTC > 0 ? (centralTTC - quote.totalTTC) / quote.totalTTC : Number.POSITIVE_INFINITY;
    return {
      id: quote.id,
      totalTTC: quote.totalTTC,
      centralTTC,
      deviation,
      pass: estimate.status !== 'quote-only' && Math.abs(deviation) <= tolerance + 1e-9,
    };
  });
  return { pass: results.length > 0 && results.every((result) => result.pass), tolerance, results };
}
