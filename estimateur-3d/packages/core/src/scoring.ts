/**
 * Score d'un lead, de 0 à 100. Critères génériques du brief : délai, budget déclaré, complétude,
 * zone desservie, taille du projet ; plus les règles propres au métier (`TradeModule.score`).
 * « prioritaire » à partir de 60, « normal » à partir de 35.
 * (J) Les pondérations ci-dessous ne viennent pas du brief : à ajuster avec les premiers leads réels.
 */
import type { Estimate } from './estimate';
import { fr } from './i18n/fr';
import type { LeadPriority } from './lead';
import type { ClientConfig, EstimatorInput, TradeTemplate } from './schema';
import { normalizeInput, resolveFieldOptions, validateContact, validateField, visibleSteps, visibleFields } from './steps';
import type { ContactValue } from './steps';
import { getTradeModule } from './trades/index';

export const SCORE_THRESHOLDS = { prioritaire: 60, normal: 35 } as const;

export const SCORE_WEIGHTS = {
  /** Délai : première option du champ `delai` (la plus proche), deuxième, suivantes. */
  timeline: [30, 18, 6],
  inArea: 20,
  areaUnknown: 8,
  /** Complétude : part des champs visibles renseignés. */
  completeness: 12,
  reachBoth: 8,
  reachOne: 4,
  /** Taille du projet : paliers de prix central TTC, du plus grand au plus petit. */
  size: [
    { min: 20000, points: 20 },
    { min: 10000, points: 15 },
    { min: 5000, points: 10 },
    { min: 1, points: 5 },
  ],
  budgetMatch: 10,
  budgetClose: 5,
} as const;

/** Id du champ de délai et du champ de budget déclaré (s'ils existent dans le template). */
export const TIMELINE_FIELD = 'delai';
export const BUDGET_FIELD = 'budget';

export interface LeadScore {
  value: number;
  priority: LeadPriority;
  reasons: string[];
}

export interface ScoreLeadArgs {
  template: TradeTemplate;
  client: ClientConfig;
  input: EstimatorInput;
  /** Estimation calculée, ou null si le projet n'a pas pu être chiffré. */
  estimate: Estimate | null;
  /** Coordonnées ; défaut : la valeur du champ `contact` de la saisie. */
  contact?: ContactValue | null;
}

export function priorityFor(value: number): LeadPriority {
  if (value >= SCORE_THRESHOLDS.prioritaire) return 'prioritaire';
  if (value >= SCORE_THRESHOLDS.normal) return 'normal';
  return 'faible';
}

/** Valeur du premier champ de type `contact` de la saisie, si elle a la bonne forme. */
export function contactFromInput(template: TradeTemplate, input: EstimatorInput): ContactValue | null {
  for (const field of Object.values(template.fields)) {
    if (field.type !== 'contact') continue;
    const value = input[field.id];
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) return value as ContactValue;
  }
  return null;
}

export function scoreLead(args: ScoreLeadArgs): LeadScore {
  const { template, client, input, estimate } = args;
  const normalized = normalizeInput(template, input);
  const reasons: string[] = [];
  let total = 0;
  const add = (points: number, reason: string): void => {
    total += points;
    reasons.push(reason);
  };

  // Délai.
  const timelineField = template.fields[TIMELINE_FIELD];
  if (timelineField) {
    const options = resolveFieldOptions(timelineField, client);
    const index = options.findIndex((option) => option.id === normalized[TIMELINE_FIELD]);
    const option = options[index];
    if (option) {
      const weights = SCORE_WEIGHTS.timeline;
      const points = weights[Math.min(index, weights.length - 1)] ?? 0;
      add(points, fr.scoring.timeline(option.label, points));
    } else {
      add(0, fr.scoring.timelineMissing);
    }
  }

  // Budget déclaré (si le template pose la question).
  const budget = normalized[BUDGET_FIELD];
  if (typeof budget === 'number' && estimate && estimate.range.centralTTC > 0) {
    if (budget >= estimate.range.lowTTC) add(SCORE_WEIGHTS.budgetMatch, fr.scoring.budget(SCORE_WEIGHTS.budgetMatch));
    else if (budget >= estimate.range.lowTTC * 0.8) add(SCORE_WEIGHTS.budgetClose, fr.scoring.budget(SCORE_WEIGHTS.budgetClose));
    else add(0, fr.scoring.budgetLow(0));
  }

  // Complétude du parcours (hors coordonnées), puis moyens de contact.
  let visibleCount = 0;
  let answered = 0;
  for (const step of visibleSteps(template, input)) {
    for (const field of visibleFields(template, step, input)) {
      if (field.type === 'contact') continue;
      visibleCount += 1;
      const value = normalized[field.id];
      const filled = value !== undefined && !(Array.isArray(value) && value.length === 0 && field.required);
      if (filled && validateField(field, value, client) === null) answered += 1;
    }
  }
  const ratio = visibleCount > 0 ? answered / visibleCount : 0;
  const completenessPoints = Math.round(SCORE_WEIGHTS.completeness * ratio);
  add(completenessPoints, fr.scoring.completeness(ratio * 100, completenessPoints));

  const contact = args.contact ?? contactFromInput(template, input);
  if (contact) {
    const errors = validateContact(contact);
    const hasEmail = Boolean(contact.email?.trim()) && !errors.email;
    const hasPhone = Boolean(contact.phone?.trim()) && !errors.phone;
    if (hasEmail && hasPhone) add(SCORE_WEIGHTS.reachBoth, fr.scoring.reachBoth(SCORE_WEIGHTS.reachBoth));
    else if (hasEmail || hasPhone) add(SCORE_WEIGHTS.reachOne, fr.scoring.reachOne(SCORE_WEIGHTS.reachOne));
  }

  // Zone desservie.
  const inArea = estimate?.region.inServiceArea ?? null;
  if (inArea === true) add(SCORE_WEIGHTS.inArea, fr.scoring.inArea(SCORE_WEIGHTS.inArea));
  else if (inArea === false) add(0, fr.scoring.outOfArea);
  else add(SCORE_WEIGHTS.areaUnknown, fr.scoring.areaUnknown(SCORE_WEIGHTS.areaUnknown));

  // Taille du projet.
  const central = estimate && estimate.status !== 'quote-only' ? estimate.range.centralTTC : 0;
  const tier = SCORE_WEIGHTS.size.find((candidate) => central >= candidate.min);
  if (tier) add(tier.points, (estimate?.valuation ? fr.scoring.propertyValue : fr.scoring.size)(central, tier.points));
  else add(0, fr.scoring.sizeUnknown);

  // Règles propres au métier.
  for (const rule of getTradeModule(template.pricingModule)?.score?.(normalized) ?? []) {
    add(rule.points, fr.scoring.tradeRule(rule.label, rule.points));
  }

  const value = Math.max(0, Math.min(100, Math.round(total)));
  return { value, priority: priorityFor(value), reasons };
}
