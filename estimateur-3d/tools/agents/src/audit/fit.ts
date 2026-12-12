/**
 * Fit score (0 to 100), deterministic and explained. Exclusions first: a site that cannot be read,
 * a member of a listed network or franchise, a site that already offers a price simulator. Then
 * points for what makes an online estimator useful to the company, each with its reason.
 */
import type { AuditSignals } from './signals';
import type { PageSpeedResult } from './pagespeed';

export interface FitInput extends AuditSignals {
  reachable: boolean;
  speed: PageSpeedResult | null;
  rge: boolean;
}

export interface Fit {
  score: number;
  excluded: boolean;
  /** Short French reasons, shown to the operator. */
  reasons: string[];
}

/** CMS on which an iframe or a script can be added by the site owner. */
const EMBED_FRIENDLY = new Set(['WordPress', 'Wix', 'Webflow', 'Jimdo', 'Shopify', 'Squarespace', 'Joomla', 'Drupal', 'PrestaShop', 'Duda', 'e-monsite', 'Weebly', 'Site123']);

export const FIT_WEIGHTS = {
  base: 50,
  noSimulator: 20,
  aidSimulatorOnly: 5,
  slowMobile: 10,
  fastMobile: -5,
  embedFriendly: 5,
  closedPlatform: -10,
  franceRenov: 5,
  rge: 5,
  networkMention: -20,
} as const;

export function fitScore(input: FitInput): Fit {
  if (!input.reachable) return { score: 0, excluded: true, reasons: ['site illisible (robots.txt, erreur ou hôte non public)'] };
  if (input.network) return { score: 0, excluded: true, reasons: [`membre du réseau « ${input.network} »`] };
  if (input.simulator === 'price') return { score: 0, excluded: true, reasons: ['simulateur de prix déjà en place'] };

  const w = FIT_WEIGHTS;
  let score: number = w.base;
  const reasons: string[] = [];
  if (input.simulator === 'none') {
    score += w.noSimulator;
    reasons.push('aucun simulateur en ligne');
  } else {
    score += w.aidSimulatorOnly;
    reasons.push('simulateur d’aides seulement, pas de prix');
  }
  if (input.speed) {
    if (input.speed.performance < 50) {
      score += w.slowMobile;
      reasons.push(`site lent sur mobile (score ${input.speed.performance} sur 100)`);
    } else if (input.speed.performance >= 90) {
      score += w.fastMobile;
      reasons.push('site déjà rapide sur mobile');
    }
  }
  if (input.cms && EMBED_FRIENDLY.has(input.cms)) {
    score += w.embedFriendly;
    reasons.push(`site ${input.cms} : intégration simple`);
  } else if (input.cms) {
    score += w.closedPlatform;
    reasons.push(`plateforme ${input.cms} : intégration à vérifier`);
  }
  if (input.franceRenov) {
    score += w.franceRenov;
    reasons.push('mentionne France Rénov’');
  }
  if (input.rge) {
    score += w.rge;
    reasons.push('entreprise RGE');
  }
  if (input.networkMention) {
    score += w.networkMention;
    reasons.push('mention d’un réseau ou d’une franchise, à vérifier');
  }
  return { score: Math.max(0, Math.min(100, score)), excluded: false, reasons };
}
