/**
 * Moteur d'étapes : visibilité des champs et des étapes, valeurs par défaut, validation,
 * et un état de parcours sérialisable (objets simples, fonctions pures).
 */
import { evaluateCondition } from './conditions';
import { fr } from './i18n/fr';
import { departmentFromPostcode } from './regions';
import type { ClientConfig, EstimatorInput, FieldDef, FieldOption, StepDef, TradeTemplate } from './schema';

type ClientOptions = Pick<ClientConfig, 'options'>;

/** Valeur d'un champ de type `contact`. Seule donnée personnelle du parcours : jamais partagée ni stockée. */
export interface ContactValue {
  firstName: string;
  lastName?: string;
  email?: string;
  phone?: string;
  message?: string;
}

const OPTION_TYPES: ReadonlySet<FieldDef['type']> = new Set(['cards', 'cards-multi', 'select', 'color']);
const NUMERIC_TYPES: ReadonlySet<FieldDef['type']> = new Set(['slider', 'stepper']);
const MAX_TEXT_LENGTH = 300;
const EMAIL_PATTERN = /^[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']{2,}$/;
const PHONE_PATTERN = /^(?:(?:\+|00)\d{9,14}|0[1-9]\d{8})$/;

export function isOptionField(field: FieldDef): boolean {
  return OPTION_TYPES.has(field.type);
}

export function isNumericField(field: FieldDef): boolean {
  return NUMERIC_TYPES.has(field.type);
}

export function getField(template: TradeTemplate, fieldId: string): FieldDef {
  const field = Object.prototype.hasOwnProperty.call(template.fields, fieldId) ? template.fields[fieldId] : undefined;
  if (!field) throw new Error(fr.errors.fieldMissing(fieldId));
  return field;
}

/**
 * Options d'un champ après application de `client.options` : une option désactivée disparaît,
 * un libellé client remplace celui du template.
 * (J) Une entrée cliente vise `champ.option` (forme recommandée) ou, à défaut, l'id d'option seul.
 */
export function resolveFieldOptions(field: FieldDef, client?: ClientOptions): FieldOption[] {
  const options = field.options ?? [];
  const overrides = client?.options;
  if (!overrides || overrides.length === 0) return options;
  const resolved: FieldOption[] = [];
  for (const option of options) {
    const override =
      overrides.find((candidate) => candidate.id === `${field.id}.${option.id}`) ??
      overrides.find((candidate) => candidate.id === option.id);
    if (override && !override.enabled) continue;
    resolved.push(override?.label ? { ...option, label: override.label } : option);
  }
  return resolved;
}

/** Libellé d'une option, ou l'id si elle est inconnue. */
export function optionLabel(field: FieldDef, optionId: string, client?: ClientOptions): string {
  return resolveFieldOptions(field, client).find((option) => option.id === optionId)?.label ?? optionId;
}

function fieldIds(template: TradeTemplate): string[] {
  return Object.keys(template.fields);
}

/**
 * Valeurs effectives : saisie du visiteur complétée par les valeurs par défaut, limitée aux champs visibles.
 * Un champ masqué perd sa valeur, ce qui peut masquer à son tour les champs qui en dépendent (point fixe).
 */
function resolveEffective(template: TradeTemplate, input: EstimatorInput): { values: EstimatorInput; visible: Set<string> } {
  const ids = fieldIds(template);
  let visible = new Set(ids);
  let values: EstimatorInput = {};
  for (let pass = 0; pass <= ids.length; pass += 1) {
    values = {};
    for (const id of ids) {
      if (!visible.has(id)) continue;
      const field = template.fields[id];
      if (!field) continue;
      const value = input[id] ?? field.default;
      if (value !== undefined && value !== null) values[id] = value;
    }
    const next = new Set<string>();
    for (const id of ids) {
      const field = template.fields[id];
      if (field && (!field.visibleIf || evaluateCondition(field.visibleIf, values))) next.add(id);
    }
    const stable = next.size === visible.size && [...next].every((id) => visible.has(id));
    visible = next;
    if (stable) break;
  }
  const filtered: EstimatorInput = {};
  for (const [id, value] of Object.entries(values)) if (visible.has(id)) filtered[id] = value;
  return { values: filtered, visible };
}

export function isFieldVisible(template: TradeTemplate, fieldId: string, input: EstimatorInput): boolean {
  return resolveEffective(template, input).visible.has(fieldId);
}

/** Champs visibles d'une étape, dans l'ordre déclaré. */
export function visibleFields(template: TradeTemplate, step: StepDef | string, input: EstimatorInput): FieldDef[] {
  const stepDef = typeof step === 'string' ? template.steps.find((candidate) => candidate.id === step) : step;
  if (!stepDef) return [];
  const { visible } = resolveEffective(template, input);
  const fields: FieldDef[] = [];
  for (const id of stepDef.fields) {
    const field = template.fields[id];
    if (field && visible.has(id)) fields.push(field);
  }
  return fields;
}

/** Étapes qui ont au moins un champ visible. */
export function visibleSteps(template: TradeTemplate, input: EstimatorInput): StepDef[] {
  const { visible } = resolveEffective(template, input);
  return template.steps.filter((step) => step.fields.some((id) => visible.has(id)));
}

/** Valeurs par défaut des champs visibles au départ. Une option par défaut désactivée par le client est écartée. */
export function getDefaults(template: TradeTemplate, client?: ClientOptions): EstimatorInput {
  const { values } = resolveEffective(template, {});
  const defaults: EstimatorInput = {};
  for (const [id, value] of Object.entries(values)) {
    const field = template.fields[id];
    if (field && validateField(field, value, client) === null) defaults[id] = value;
  }
  return defaults;
}

/**
 * Entrées prêtes pour le calcul : champs connus et visibles, valeurs par défaut appliquées,
 * champ `contact` exclu (aucune donnée personnelle ne va dans le moteur de prix).
 */
export function normalizeInput(template: TradeTemplate, input: EstimatorInput): EstimatorInput {
  const { values } = resolveEffective(template, input);
  const normalized: EstimatorInput = {};
  for (const [id, value] of Object.entries(values)) {
    if (template.fields[id]?.type === 'contact') continue;
    normalized[id] = value;
  }
  return normalized;
}

function isEmpty(value: unknown): boolean {
  return value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0);
}

/** Erreurs par sous-champ d'un contact : prénom requis, email ou téléphone requis et bien formés. */
export function validateContact(value: unknown): Partial<Record<keyof ContactValue | 'reach', string>> {
  const errors: Partial<Record<keyof ContactValue | 'reach', string>> = {};
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    errors.firstName = fr.validation.contactShape;
    return errors;
  }
  const contact = value as Record<string, unknown>;
  const text = (key: string): string => (typeof contact[key] === 'string' ? (contact[key] as string).trim() : '');
  const firstName = text('firstName');
  const email = text('email');
  const phone = text('phone').replace(/[\s.\-()]/g, '');
  if (!firstName) errors.firstName = fr.validation.contactFirstName;
  else if (firstName.length > MAX_TEXT_LENGTH) errors.firstName = fr.validation.textTooLong(MAX_TEXT_LENGTH);
  if (!email && !phone) errors.reach = fr.validation.contactReach;
  if (email && !EMAIL_PATTERN.test(email)) errors.email = fr.validation.contactEmail;
  if (phone && !PHONE_PATTERN.test(phone)) errors.phone = fr.validation.contactPhone;
  if (text('lastName').length > MAX_TEXT_LENGTH) errors.lastName = fr.validation.textTooLong(MAX_TEXT_LENGTH);
  if (text('message').length > 2000) errors.message = fr.validation.textTooLong(2000);
  return errors;
}

function validateNumber(field: FieldDef, value: unknown): string | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fr.validation.number;
  const unit = field.unit ?? '';
  if (field.min !== undefined && value < field.min - 1e-9) return fr.validation.min(field.min, unit);
  if (field.max !== undefined && value > field.max + 1e-9) return fr.validation.max(field.max, unit);
  const step = field.step ?? (field.type === 'stepper' ? 1 : undefined);
  if (step !== undefined && step > 0) {
    const steps = (value - (field.min ?? 0)) / step;
    if (Math.abs(steps - Math.round(steps)) > 1e-6) return fr.validation.step(step);
  }
  return null;
}

/**
 * Valide la valeur d'un champ. Renvoie un message français, ou null si la valeur est acceptable.
 * Requis, min / max / pas, ids d'options (options désactivées par le client refusées).
 */
export function validateField(field: FieldDef, value: unknown, client?: ClientOptions): string | null {
  if (field.type === 'toggle') {
    if (value === undefined || value === null) return field.required ? fr.validation.yesOrNo : null;
    return typeof value === 'boolean' ? null : fr.validation.yesOrNo;
  }
  if (isEmpty(value)) {
    if (!field.required) return null;
    if (field.type === 'cards-multi') return fr.validation.chooseAtLeastOne;
    return isOptionField(field) ? fr.validation.chooseOption : fr.validation.required;
  }

  switch (field.type) {
    case 'cards':
    case 'select':
    case 'color': {
      if (typeof value !== 'string') return fr.validation.chooseOption;
      return resolveFieldOptions(field, client).some((option) => option.id === value) ? null : fr.validation.unknownOption;
    }
    case 'cards-multi': {
      if (!Array.isArray(value)) return fr.validation.list;
      const allowed = new Set(resolveFieldOptions(field, client).map((option) => option.id));
      const seen = new Set<string>();
      for (const item of value) {
        if (typeof item !== 'string' || !allowed.has(item)) return fr.validation.unknownOption;
        if (seen.has(item)) return fr.validation.duplicateOption;
        seen.add(item);
      }
      return null;
    }
    case 'slider':
    case 'stepper':
      return validateNumber(field, value);
    case 'postcode':
      return departmentFromPostcode(value) === null ? fr.validation.postcode : null;
    case 'address': {
      if (typeof value !== 'string') return fr.validation.text;
      return value.length > MAX_TEXT_LENGTH ? fr.validation.textTooLong(MAX_TEXT_LENGTH) : null;
    }
    case 'rooms':
      return Array.isArray(value) ? validateRooms(field, value) : fr.validation.list;
    case 'lines':
      return Array.isArray(value) ? null : fr.validation.list;
    case 'contact': {
      const errors = validateContact(value);
      return errors.firstName ?? errors.reach ?? errors.email ?? errors.phone ?? errors.lastName ?? errors.message ?? null;
    }
    default:
      return fr.validation.text;
  }
}

/**
 * Pièces : au plus `maxItems` lignes ; avec `min` et `max`, chaque surface doit être dans ces bornes
 * (m²). Sans ces bornes, toute liste est acceptée, comme auparavant.
 */
function validateRooms(field: FieldDef, rows: readonly unknown[]): string | null {
  if (field.maxItems !== undefined && rows.length > field.maxItems) return fr.validation.roomCount(field.maxItems);
  if (field.min === undefined || field.max === undefined) return null;
  for (const row of rows) {
    const area = typeof row === 'object' && row !== null ? (row as Record<string, unknown>).area : undefined;
    if (typeof area !== 'number' || !Number.isFinite(area) || area < field.min || area > field.max) {
      return fr.validation.roomArea(field.min, field.max);
    }
  }
  return null;
}

export interface StepValidation {
  valid: boolean;
  /** id de champ -> message d'erreur. */
  errors: Record<string, string>;
}

/** Valide les champs visibles d'une étape (valeurs par défaut prises en compte). */
export function validateStep(
  template: TradeTemplate,
  stepId: string,
  input: EstimatorInput,
  client?: ClientOptions,
): StepValidation {
  const errors: Record<string, string> = {};
  const { values } = resolveEffective(template, input);
  for (const field of visibleFields(template, stepId, input)) {
    const error = validateField(field, values[field.id], client);
    if (error !== null) errors[field.id] = error;
  }
  return { valid: Object.keys(errors).length === 0, errors };
}

export interface JourneyValidation extends StepValidation {
  /** Première étape visible en erreur, ou null. */
  firstInvalidStepId: string | null;
}

/** Valide tout le parcours. `skipContact` laisse de côté les champs de type `contact` (prix avant coordonnées). */
export function validateJourney(
  template: TradeTemplate,
  input: EstimatorInput,
  client?: ClientOptions,
  options: { skipContact?: boolean } = {},
): JourneyValidation {
  const errors: Record<string, string> = {};
  let firstInvalidStepId: string | null = null;
  for (const step of visibleSteps(template, input)) {
    const result = validateStep(template, step.id, input, client);
    for (const [fieldId, message] of Object.entries(result.errors)) {
      if (options.skipContact && template.fields[fieldId]?.type === 'contact') continue;
      errors[fieldId] = message;
      firstInvalidStepId ??= step.id;
    }
  }
  return { valid: Object.keys(errors).length === 0, errors, firstInvalidStepId };
}

/** État du parcours : sérialisable tel quel (`JSON.stringify`). Ne jamais le persister avec le champ contact. */
export interface JourneyState {
  templateId: string;
  templateVersion: string;
  stepId: string;
  input: EstimatorInput;
  /** Étapes validées par le visiteur. */
  completedSteps: string[];
}

export function createJourneyState(template: TradeTemplate, client?: ClientOptions, initialInput: EstimatorInput = {}): JourneyState {
  const input = { ...getDefaults(template, client), ...initialInput };
  const first = visibleSteps(template, input)[0] ?? template.steps[0];
  return {
    templateId: template.id,
    templateVersion: template.version,
    stepId: first?.id ?? '',
    input,
    completedSteps: [],
  };
}

/** Enregistre une valeur. Passer `undefined` efface la réponse. */
export function setFieldValue(state: JourneyState, fieldId: string, value: unknown): JourneyState {
  const input = { ...state.input };
  if (value === undefined) delete input[fieldId];
  else input[fieldId] = value;
  return { ...state, input };
}

export interface StepTransition {
  state: JourneyState;
  validation: StepValidation;
  /** Vrai si l'étape courante était la dernière et qu'elle est valide. */
  finished: boolean;
}

/** Valide l'étape courante puis avance à l'étape visible suivante. En cas d'erreur, l'état ne change pas. */
export function goToNextStep(template: TradeTemplate, state: JourneyState, client?: ClientOptions): StepTransition {
  const validation = validateStep(template, state.stepId, state.input, client);
  if (!validation.valid) return { state, validation, finished: false };
  const steps = visibleSteps(template, state.input);
  const index = steps.findIndex((step) => step.id === state.stepId);
  const completedSteps = state.completedSteps.includes(state.stepId)
    ? state.completedSteps
    : [...state.completedSteps, state.stepId];
  const next = steps[index + 1];
  if (!next) return { state: { ...state, completedSteps }, validation, finished: true };
  return { state: { ...state, stepId: next.id, completedSteps }, validation, finished: false };
}

/** Revient à l'étape visible précédente (sans validation). */
export function goToPreviousStep(template: TradeTemplate, state: JourneyState): JourneyState {
  const steps = visibleSteps(template, state.input);
  const index = steps.findIndex((step) => step.id === state.stepId);
  const previous = index > 0 ? steps[index - 1] : undefined;
  return previous ? { ...state, stepId: previous.id } : state;
}

export interface JourneyProgress {
  /** Position de l'étape courante parmi les étapes visibles (0 pour la première). */
  index: number;
  total: number;
  isFirst: boolean;
  isLast: boolean;
  /** Libellé du bouton de l'étape courante. */
  cta: string;
}

export function journeyProgress(template: TradeTemplate, state: JourneyState): JourneyProgress {
  const steps = visibleSteps(template, state.input);
  const index = Math.max(0, steps.findIndex((step) => step.id === state.stepId));
  return {
    index,
    total: steps.length,
    isFirst: index === 0,
    isLast: index === steps.length - 1,
    cta: steps[index]?.cta ?? '',
  };
}
