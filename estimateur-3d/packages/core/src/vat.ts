/**
 * TVA par ligne. Chaque ligne désigne une règle de `template.vatRules` ; le taux vient de la règle
 * (`rate` si `when` est vraie ou absente, sinon `otherwise`) et peut être remplacé par `client.vatOverrides`.
 *
 * (J) Une surcharge cliente remplace `rate`, le taux appliqué quand la condition est remplie ; la branche
 * `otherwise` reste celle du template. Une entreprise peut ainsi trancher un cas discuté (pergola, carport)
 * sans jamais faire passer au taux réduit un logement de moins de 2 ans.
 */
import { conditionFields, evaluateCondition } from './conditions';
import { fr } from './i18n/fr';
import type { ClientConfig, EstimatorInput, TradeTemplate, VatRate, VatRule } from './schema';

export const STANDARD_VAT_RATE: VatRate = 0.2;

export class VatRuleError extends Error {
  readonly ruleId: string;
  constructor(ruleId: string) {
    super(fr.errors.vatRuleMissing(ruleId));
    this.name = 'VatRuleError';
    this.ruleId = ruleId;
  }
}

export interface VatResolution {
  ruleId: string;
  label: string;
  rate: VatRate;
  /** null si la règle n'a pas de condition. */
  conditionMet: boolean | null;
  /** Vrai si le taux retenu vient de `client.vatOverrides`. */
  overridden: boolean;
  overrideNote?: string;
  /** Champs de la condition restés sans réponse (ex. ancienneté du logement). */
  missingFields: string[];
}

export function findVatRule(template: TradeTemplate, ruleId: string): VatRule {
  const rule = template.vatRules.find((candidate) => candidate.id === ruleId);
  if (!rule) throw new VatRuleError(ruleId);
  return rule;
}

export function resolveVat(
  template: TradeTemplate,
  client: Pick<ClientConfig, 'vatOverrides'>,
  ruleId: string,
  input: EstimatorInput,
): VatResolution {
  const rule = findVatRule(template, ruleId);
  const override = client.vatOverrides?.find((candidate) => candidate.ruleId === ruleId);
  const conditionMet = rule.when ? evaluateCondition(rule.when, input) : null;
  const missingFields = rule.when ? conditionFields(rule.when).filter((field) => input[field] === undefined) : [];

  if (conditionMet === false) {
    return {
      ruleId,
      label: rule.label,
      rate: rule.otherwise ?? STANDARD_VAT_RATE,
      conditionMet,
      overridden: false,
      missingFields,
    };
  }
  return {
    ruleId,
    label: rule.label,
    rate: override ? override.rate : rule.rate,
    conditionMet,
    overridden: override !== undefined,
    ...(override ? { overrideNote: override.note } : {}),
    missingFields,
  };
}
