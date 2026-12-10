// banned-claims: ignore-file
// This file lists forbidden wordings on purpose: it is the guard, not a claim.
/**
 * Wordings that must never appear in a text shown by the estimator, its PDF,
 * the sales site or a contract template.
 *
 * Sources of the rules:
 * - `brief`     : brief, sections "packages/legal" and "Conventions" ;
 * - `audit`     : wordings ruled out during the content review ;
 * - `judgement` : cautious extension of a brief rule (J), not sourced.
 *
 * A clean result is NOT a legal validation: the list only catches known patterns.
 */

export type ForbiddenRuleId =
  | 'zero-euro'
  | 'zero-reste-a-charge'
  | 'aides-gratuites'
  | 'aide-acquise'
  | 'etat-finance'
  | 'conformite-promise'
  | 'devis-titre'
  | 'devis-valide'
  | 'credit-facilite'
  | 'aucun-demarchage'
  | 'livraison-garantie'
  | 'paiement-securise'
  | 'prix-ferme'
  | 'caution-officielle';

export type ForbiddenRuleSource = 'brief' | 'audit' | 'judgement';

export interface ForbiddenRuleInfo {
  id: ForbiddenRuleId;
  /** Typical forbidden wording, in French. */
  label: string;
  /** Why it is forbidden, in French. */
  reason: string;
  source: ForbiddenRuleSource;
}

export interface ForbiddenWordingMatch extends ForbiddenRuleInfo {
  /** The offending passage, after normalisation of spaces and apostrophes. */
  excerpt: string;
}

export interface ForbiddenWordingOptions {
  /**
   * `body` (default): any displayed text.
   * `pdf-title`: title of the generated PDF, where the word "devis" is forbidden altogether
   * (the only title allowed is "Estimation budgétaire").
   */
  context?: 'body' | 'pdf-title';
}

interface Rule extends ForbiddenRuleInfo {
  find(text: string, context: 'body' | 'pdf-title'): string[];
}

/** Word boundaries that work with accented letters (`\b` is ASCII-only in JavaScript). */
const B = '(?<![\\p{L}\\p{N}])';
const E = '(?![\\p{L}\\p{N}])';

function byPattern(source: string): Rule['find'] {
  const pattern = new RegExp(source, 'giu');
  return (text) => [...text.matchAll(pattern)].map((match) => match[0]);
}

const AID_WORDS = new RegExp(
  `${B}(?:aides${E}|aide (?:financière|publique|de l'état)|primes?${E}|subventions?${E}|maprime\\p{L}*|cee${E}|certificats? d'économies? d'énergie|éco-?ptz)`,
  'iu',
);
const FREE_WORDS = new RegExp(`${B}(?:gratuit\\p{L}*|offert\\p{L}*|cadeau)${E}`, 'iu');
const FREE_WORKS = new RegExp(
  `${B}(?:pompes? à chaleur|pac|isolation|chaudière|rénovation|travaux|panneaux? solaires?)\\s+(?:100 ?% )?(?:gratuit|offert)\\p{L}*`,
  'giu',
);

const RULES: readonly Rule[] = [
  {
    id: 'zero-euro',
    label: '« 0 € »',
    reason: "Une aide n'est jamais présentée comme ramenant le prix à zéro.",
    source: 'brief',
    find: byPattern(`(?<![\\d.,])0(?:[.,]0+)? ?(?:€|euros?${E}|eur${E})|${B}zéro ?(?:€|euros?${E})`),
  },
  {
    id: 'zero-reste-a-charge',
    label: '« reste à charge zéro »',
    reason: "Aucune promesse d'absence de reste à charge.",
    source: 'brief',
    find: byPattern(
      `reste à charge (?:(?:de|à|égal à) )?(?:zéro|nul|0(?![\\d.,]))|zéro reste à charge|(?:sans|aucun) (?:aucun )?reste à charge|${B}rac (?:0|zéro)${E}`,
    ),
  },
  {
    id: 'aides-gratuites',
    label: '« gratuit » associé aux aides',
    reason: 'Une aide publique ne rend pas des travaux gratuits.',
    source: 'brief',
    find: (text) => {
      const hits = [...text.matchAll(FREE_WORKS)].map((match) => match[0]);
      for (const sentence of text.split(/[.!?\n]+/)) {
        if (AID_WORDS.test(sentence) && FREE_WORDS.test(sentence)) hits.push(sentence.trim());
      }
      return hits;
    },
  },
  {
    id: 'aide-acquise',
    label: '« aide garantie »',
    reason: "Une aide n'est jamais présentée comme acquise : elle dépend de l'éligibilité.",
    source: 'brief',
    find: byPattern(`${B}(?:aides?|primes?|subventions?) (?:garanti|assuré|acquis)\\p{L}*`),
  },
  {
    id: 'etat-finance',
    label: "« L'État finance jusqu'à 70 % »",
    reason: "Formulation trompeuse : l'aide est présentée comme certaine et générale.",
    source: 'audit',
    find: byPattern(
      [
        `l'état (?:vous )?(?:finance|paie|paye|offre|rembourse|règle|prend en charge)`,
        `(?:financ|pay|rembours)\\p{L}* par l'état`,
        `pris(?:e|es)? en charge par l'état`,
        `jusqu'à \\d+(?:[.,]\\d+)? ?% (?:d'aides?|de prise en charge|financ\\p{L}*|pris(?:e|es)? en charge|rembours\\p{L}*)`,
        `(?:100 ?%|intégralement|entièrement) (?:financ|pris(?:e|es)? en charge|rembours)\\p{L}*`,
        `(?:financ\\p{L}*|pris(?:e|es)? en charge|rembours\\p{L}*) à 100 ?%`,
      ].join('|'),
    ),
  },
  {
    id: 'conformite-promise',
    label: '« conforme RGAA », « conforme RGPD »',
    reason: "Aucune garantie de conformité n'est promise.",
    source: 'brief',
    find: byPattern(
      [
        `conform(?:e|es|ité) (?:(?:au|à la|aux|avec le|avec la) )?(?:rgpd|rgaa|cnil|wcag)`,
        `(?:rgpd|rgaa)[- ](?:compliant|ready|friendly)`,
        `(?:certifi|labellis|agré)é\\p{L}* (?:rgpd|rgaa|cnil)`,
        `conformité garantie`,
        `garanti\\p{L}* conformes?`,
      ].join('|'),
    ),
  },
  {
    id: 'devis-titre',
    label: '« Devis » comme titre',
    reason: "Une estimation n'est jamais présentée comme un devis. Titre du PDF : « Estimation budgétaire ».",
    source: 'brief',
    find: (text, context) => {
      if (context === 'pdf-title') return [...text.matchAll(new RegExp(`${B}devis${E}`, 'giu'))].map((m) => m[0]);
      const title = new RegExp(`^\\s*(?:#{1,6}\\s*)?(?:\\*\\*|__)?\\s*devis${E}[^.\\n]{0,60}$`, 'iu');
      return text.split('\n').filter((line) => title.test(line)).map((line) => line.trim());
    },
  },
  {
    id: 'devis-valide',
    label: '« DEVIS VALIDÉ »',
    reason: "Formulation trompeuse : l'outil ne valide aucun devis.",
    source: 'audit',
    find: byPattern(`${B}devis validé\\p{L}*`),
  },
  {
    id: 'credit-facilite',
    label: '« crédit facile », « accord immédiat »',
    reason: "Aucune promesse de facilité d'obtention d'un crédit.",
    source: 'brief',
    find: byPattern(
      [
        `crédits? (?:facile|rapide|immédiat|garanti|accepté|sans condition|sans justificatif)\\p{L}*`,
        `financements? (?:facile|garanti|assuré|accepté|sans condition)\\p{L}*`,
        `accord (?:immédiat|garanti|assuré)`,
        `sans justificatifs?`,
      ].join('|'),
    ),
  },
  {
    id: 'aucun-demarchage',
    label: '« Aucun démarchage »',
    reason: "Formulation trompeuse : l'entreprise recontacte bien le visiteur.",
    source: 'audit',
    find: byPattern(`${B}(?:aucun|zéro|sans|jamais de) démarchage`),
  },
  {
    id: 'livraison-garantie',
    label: '« Livraison garantie 48h »',
    reason: "Formulation trompeuse : aucun délai n'est garanti.",
    source: 'audit',
    find: byPattern(
      `livr\\p{L}+ garanti\\p{L}*|garanti\\p{L}* (?:en|sous) \\d+ ?(?:h|heures?|j|jours?)${E}|(?:en|sous) \\d+ ?(?:h|heures?) garanti\\p{L}*`,
    ),
  },
  {
    id: 'paiement-securise',
    label: '« Paiement sécurisé »',
    reason: "Formulation trompeuse : aucun paiement n'est traité par l'outil.",
    source: 'audit',
    find: byPattern(`paiements? (?:100 ?% )?sécurisés?`),
  },
  {
    id: 'prix-ferme',
    label: '« prix garanti », « prix ferme »',
    reason: "Contredit la mention d'estimation : seul un devis signé fixe le prix.",
    source: 'judgement',
    find: byPattern(`${B}(?:prix|tarifs?) (?:fermes?|garantis?)${E}`),
  },
  {
    id: 'caution-officielle',
    label: "« agréé par l'État », « partenaire officiel »",
    reason: "Aucune caution publique n'est revendiquée (pas de logo ni de couleurs officiels).",
    source: 'judgement',
    find: byPattern(`(?:agréé|mandaté|missionné|certifié|approuvé)e?s? par l'état|partenaires? officiels?`),
  },
];

/** The rules, without their matching logic (for documentation and reports). */
export const FORBIDDEN_WORDING_RULES: readonly ForbiddenRuleInfo[] = RULES.map(({ id, label, reason, source }) => ({
  id,
  label,
  reason,
  source,
}));

/** Same comparison form as the monorepo linter: plain spaces, straight apostrophes. */
function normalize(text: string): string {
  return text
    .normalize('NFC')
    .replace(/[   ]/g, ' ')
    .replace(/[’‘ʼ]/g, "'")
    .replace(/[ \t]+/g, ' ');
}

/** Lists every forbidden wording found in a text. An empty array means none of the known patterns matched. */
export function findForbiddenWording(text: string, options: ForbiddenWordingOptions = {}): ForbiddenWordingMatch[] {
  const context = options.context ?? 'body';
  const normalized = normalize(text);
  const matches: ForbiddenWordingMatch[] = [];
  for (const { find, ...info } of RULES) {
    for (const excerpt of find(normalized, context)) matches.push({ ...info, excerpt });
  }
  return matches;
}

export class ForbiddenWordingError extends Error {
  override name = 'ForbiddenWordingError';
  readonly matches: readonly ForbiddenWordingMatch[];

  constructor(matches: readonly ForbiddenWordingMatch[]) {
    super(`Forbidden wording: ${matches.map((match) => `${match.label} ("${match.excerpt}")`).join(' ; ')}`);
    this.matches = matches;
  }
}

/** Throws a `ForbiddenWordingError` when the text contains a forbidden wording. */
export function assertNoForbiddenWording(text: string, options: ForbiddenWordingOptions = {}): void {
  const matches = findForbiddenWording(text, options);
  if (matches.length > 0) throw new ForbiddenWordingError(matches);
}
