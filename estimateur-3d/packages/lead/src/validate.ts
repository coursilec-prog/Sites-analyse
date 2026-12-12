/**
 * Light, strict validation of `LeadSubmission` (contract: `@e3d/core`), with no dependency.
 * - unknown first-level fields (of the submission and of the lead) are rejected;
 * - nested objects are rebuilt from the known fields only, so nothing unexpected is delivered;
 * - every string is bounded; single-line fields refuse control characters (header injection).
 * An error carries a static field path and a rule name, never a value: it is safe to log.
 */
import type {
  ConsentProof,
  Lead,
  LeadEstimateSummary,
  LeadPriority,
  LeadSubmission,
  LeadValuationSummary,
  TradeId,
} from '@e3d/core';
import { isEmailAddress } from './env';
import { TRADE_LABELS } from './format';

export type ValidationResult<T> = { ok: true; value: T } | { ok: false; path: string; rule: string };

export const TURNSTILE_TOKEN_MAX = 2048;

export const LIMITS = {
  name: 80,
  email: 254,
  phone: 30,
  message: 2000,
  summaryItems: 60,
  summaryLabel: 120,
  summaryValue: 500,
  inputsKeys: 100,
  inputsJson: 16000,
  inputsDepth: 4,
  estimateLines: 60,
  lineLabel: 160,
  notices: 20,
  notice: 600,
  consentText: 1000,
  version: 80,
  url: 500,
  utmKeys: 10,
  utmKey: 40,
  utmValue: 200,
  reasons: 20,
  reason: 200,
  warnings: 20,
  warning: 400,
  amount: 100_000_000,
} as const;

class Invalid {
  constructor(
    readonly path: string,
    readonly rule: string,
  ) {}
}

function fail(path: string, rule: string): never {
  throw new Invalid(path, rule);
}

type Json = Record<string, unknown>;

const SINGLE_LINE_CONTROL = /[\u0000-\u001f\u007f\p{Zl}\p{Zp}]/u;
const MULTI_LINE_CONTROL = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:\d{2})$/;
const PHONE = /^\+?[\d\s().-]+$/;
const PRIORITIES: readonly LeadPriority[] = ['prioritaire', 'normal', 'faible'];
const TRADES = Object.keys(TRADE_LABELS) as TradeId[];

const SUBMISSION_KEYS = ['lead', 'turnstileToken', 'hp', 'elapsedMs'];
const LEAD_KEYS = [
  'schemaVersion', 'formVersion', 'clientId', 'trade', 'createdAt', 'identity', 'contact',
  'project', 'estimate', 'consents', 'source', 'score', 'warnings',
];

function asObject(value: unknown, path: string): Json {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) fail(path, 'object');
  return value as Json;
}

function rejectUnknownKeys(object: Json, allowed: readonly string[], path: string): void {
  for (const key of Object.keys(object)) {
    if (!allowed.includes(key)) fail(path, 'unknown-field');
  }
}

interface StringRule {
  max: number;
  /** Minimum length once trimmed. Default 0. */
  min?: number;
  multiline?: boolean;
  pattern?: RegExp;
}

function asString(value: unknown, path: string, rule: StringRule): string {
  if (typeof value !== 'string') fail(path, 'string');
  if (value.length > rule.max) fail(path, 'too-long');
  const text = value.trim();
  if (text.length < (rule.min ?? 0)) fail(path, 'too-short');
  if ((rule.multiline ? MULTI_LINE_CONTROL : SINGLE_LINE_CONTROL).test(text)) fail(path, 'control-char');
  if (rule.pattern && !rule.pattern.test(text)) fail(path, 'format');
  return text;
}

/** Optional string: absent, null or blank all mean « not provided ». */
function asOptionalString(value: unknown, path: string, rule: StringRule): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'string' && value.trim() === '') return undefined;
  return asString(value, path, rule);
}

function asNumber(value: unknown, path: string, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) fail(path, 'number');
  if (value < min || value > max) fail(path, 'range');
  return value;
}

function asBoolean(value: unknown, path: string): boolean {
  if (typeof value !== 'boolean') fail(path, 'boolean');
  return value;
}

function asArray(value: unknown, path: string, max: number): unknown[] {
  if (!Array.isArray(value)) fail(path, 'array');
  if (value.length > max) fail(path, 'too-many');
  return value;
}

function asIsoDateTime(value: unknown, path: string): string {
  const text = asString(value, path, { max: 40, min: 1, pattern: ISO_DATE_TIME });
  if (Number.isNaN(Date.parse(text))) fail(path, 'format');
  return text;
}

function asStringList(value: unknown, path: string, maxItems: number, rule: StringRule): string[] {
  return asArray(value, path, maxItems).map((item) => asString(item, path, rule));
}

function asConsent(value: unknown, path: string): ConsentProof {
  const consent = asObject(value, path);
  return {
    granted: asBoolean(consent.granted, `${path}.granted`),
    text: asString(consent.text, `${path}.text`, { max: LIMITS.consentText, min: 1, multiline: true }),
    version: asString(consent.version, `${path}.version`, { max: LIMITS.version, min: 1 }),
    at: asIsoDateTime(consent.at, `${path}.at`),
  };
}

function asEstimate(value: unknown, path: string): LeadEstimateSummary | null {
  if (value === null) return null;
  const estimate = asObject(value, path);
  if (estimate.currency !== 'EUR') fail(`${path}.currency`, 'enum');
  const amount = (key: 'lowTTC' | 'centralTTC' | 'highTTC'): number =>
    asNumber(estimate[key], `${path}.${key}`, 0, LIMITS.amount);
  const lowTTC = amount('lowTTC');
  const centralTTC = amount('centralTTC');
  const highTTC = amount('highTTC');
  const lines = asArray(estimate.lines, `${path}.lines`, LIMITS.estimateLines).map((item) => {
    const line = asObject(item, `${path}.lines`);
    return {
      label: asString(line.label, `${path}.lines.label`, { max: LIMITS.lineLabel, min: 1 }),
      totalTTC: asNumber(line.totalTTC, `${path}.lines.totalTTC`, -LIMITS.amount, LIMITS.amount),
      vatRate: asNumber(line.vatRate, `${path}.lines.vatRate`, 0, 1),
    };
  });
  const notices = asStringList(estimate.notices, `${path}.notices`, LIMITS.notices, {
    max: LIMITS.notice,
    multiline: true,
  });
  const summary: LeadEstimateSummary = { currency: 'EUR', lowTTC, centralTTC, highTTC, lines, notices };
  if (estimate.valuation !== undefined && estimate.valuation !== null) {
    summary.valuation = asValuation(estimate.valuation, `${path}.valuation`);
  }
  return summary;
}

/** Immobilier: basis of the value range (sector, comparable sales, adjustments). */
function asValuation(value: unknown, path: string): LeadValuationSummary {
  const valuation = asObject(value, path);
  const propertyType = valuation.propertyType;
  if (propertyType !== 'maison' && propertyType !== 'appartement') fail(`${path}.propertyType`, 'enum');
  const confidence = valuation.confidence;
  if (confidence !== 'elevee' && confidence !== 'moyenne' && confidence !== 'faible') fail(`${path}.confidence`, 'enum');
  const period = asObject(valuation.period, `${path}.period`);
  const perSqm = asObject(valuation.perSqm, `${path}.perSqm`);
  const price = (key: 'low' | 'central' | 'high'): number => asNumber(perSqm[key], `${path}.perSqm.${key}`, 0, LIMITS.amount);
  const sales = asNumber(valuation.sales, `${path}.sales`, 0, LIMITS.amount);
  if (!Number.isInteger(sales)) fail(`${path}.sales`, 'integer');
  return {
    propertyType,
    surface: asNumber(valuation.surface, `${path}.surface`, 0, LIMITS.amount),
    sector: asString(valuation.sector, `${path}.sector`, { max: LIMITS.lineLabel, min: 1 }),
    sales,
    period: {
      from: asString(period.from, `${path}.period.from`, { max: 10, pattern: ISO_DATE }),
      to: asString(period.to, `${path}.period.to`, { max: 10, pattern: ISO_DATE }),
    },
    perSqm: { low: price('low'), central: price('central'), high: price('high') },
    confidence,
    adjustments: asArray(valuation.adjustments, `${path}.adjustments`, LIMITS.estimateLines).map((item) => {
      const adjustment = asObject(item, `${path}.adjustments`);
      return {
        label: asString(adjustment.label, `${path}.adjustments.label`, { max: LIMITS.lineLabel, min: 1 }),
        effect: asNumber(adjustment.effect, `${path}.adjustments.effect`, -1, 10),
      };
    }),
  };
}

/** Keys that reach an object's prototype in code that merges the lead (webhook receivers, CRMs). */
const PROTOTYPE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/** `inputs` is passed on as is, so it is walked first: no prototype key, and a bounded depth. */
function checkInputs(value: unknown, path: string, depth: number): void {
  if (value === null || typeof value !== 'object') return;
  if (depth > LIMITS.inputsDepth) fail(path, 'too-deep');
  for (const [key, item] of Object.entries(value)) {
    if (PROTOTYPE_KEYS.has(key)) fail(path, 'forbidden-key');
    checkInputs(item, path, depth + 1);
  }
}

function asProject(value: unknown, path: string): Lead['project'] {
  const source = asObject(value, path);
  const inputs = asObject(source.inputs, `${path}.inputs`);
  checkInputs(inputs, `${path}.inputs`, 0);
  if (Object.keys(inputs).length > LIMITS.inputsKeys) fail(`${path}.inputs`, 'too-many');
  if (JSON.stringify(inputs).length > LIMITS.inputsJson) fail(`${path}.inputs`, 'too-long');
  const summary = asArray(source.summary, `${path}.summary`, LIMITS.summaryItems).map((item) => {
    const entry = asObject(item, `${path}.summary`);
    return {
      label: asString(entry.label, `${path}.summary.label`, { max: LIMITS.summaryLabel, min: 1 }),
      value: asString(entry.value, `${path}.summary.value`, { max: LIMITS.summaryValue, multiline: true }),
    };
  });
  const project: Lead['project'] = { inputs, summary };
  const postcode = asOptionalString(source.postcode, `${path}.postcode`, { max: 5, pattern: /^\d{5}$/ });
  if (postcode !== undefined) project.postcode = postcode;
  const department = asOptionalString(source.department, `${path}.department`, {
    max: 3,
    pattern: /^(?:\d{2,3}|2[AB])$/i,
  });
  if (department !== undefined) project.department = department;
  if (source.inServiceArea !== undefined && source.inServiceArea !== null) {
    project.inServiceArea = asBoolean(source.inServiceArea, `${path}.inServiceArea`);
  }
  return project;
}

function asSource(value: unknown, path: string): Lead['source'] {
  const source = asObject(value, path);
  const result: Lead['source'] = { embed: asBoolean(source.embed, `${path}.embed`) };
  if (source.utm !== undefined && source.utm !== null) {
    const utm = asObject(source.utm, `${path}.utm`);
    const keys = Object.keys(utm);
    if (keys.length > LIMITS.utmKeys) fail(`${path}.utm`, 'too-many');
    const cleaned: Record<string, string> = {};
    for (const key of keys) {
      // The key comes from the visitor: it must not appear in the error path.
      if (!/^[a-z0-9_]+$/i.test(key) || key.length > LIMITS.utmKey) fail(`${path}.utm`, 'format');
      cleaned[key] = asString(utm[key], `${path}.utm`, { max: LIMITS.utmValue });
    }
    result.utm = cleaned;
  }
  const referrer = asOptionalString(source.referrer, `${path}.referrer`, { max: LIMITS.url });
  if (referrer !== undefined) result.referrer = referrer;
  const page = asOptionalString(source.page, `${path}.page`, { max: LIMITS.url });
  if (page !== undefined) result.page = page;
  return result;
}

function asLead(value: unknown, path: string): Lead {
  const source = asObject(value, path);
  rejectUnknownKeys(source, LEAD_KEYS, path);

  if (source.schemaVersion !== 2) fail(`${path}.schemaVersion`, 'enum');
  const trade = TRADES.find((candidate) => candidate === source.trade);
  if (!trade) fail(`${path}.trade`, 'enum');

  const identitySource = asObject(source.identity, `${path}.identity`);
  const identity: Lead['identity'] = {
    firstName: asString(identitySource.firstName, `${path}.identity.firstName`, { max: LIMITS.name, min: 1 }),
  };
  const lastName = asOptionalString(identitySource.lastName, `${path}.identity.lastName`, { max: LIMITS.name });
  if (lastName !== undefined) identity.lastName = lastName;

  const contactSource = asObject(source.contact, `${path}.contact`);
  const contact: Lead['contact'] = {};
  const email = asOptionalString(contactSource.email, `${path}.contact.email`, { max: LIMITS.email });
  if (email !== undefined) {
    if (!isEmailAddress(email)) fail(`${path}.contact.email`, 'format');
    contact.email = email;
  }
  const phone = asOptionalString(contactSource.phone, `${path}.contact.phone`, { max: LIMITS.phone, pattern: PHONE });
  if (phone !== undefined) {
    const digits = phone.replace(/\D/g, '').length;
    if (digits < 6 || digits > 15) fail(`${path}.contact.phone`, 'format');
    contact.phone = phone;
  }
  const message = asOptionalString(contactSource.message, `${path}.contact.message`, {
    max: LIMITS.message,
    multiline: true,
  });
  if (message !== undefined) contact.message = message;
  if (contact.email === undefined && contact.phone === undefined) fail(`${path}.contact`, 'contact-required');

  const consentsSource = asObject(source.consents, `${path}.consents`);
  const recontact = asConsent(consentsSource.recontact, `${path}.consents.recontact`);
  if (recontact.granted !== true) fail(`${path}.consents.recontact.granted`, 'consent-required');
  const consents: Lead['consents'] = { recontact };
  if (consentsSource.phone !== undefined && consentsSource.phone !== null) {
    consents.phone = asConsent(consentsSource.phone, `${path}.consents.phone`);
  }
  if (consentsSource.newsletter !== undefined && consentsSource.newsletter !== null) {
    consents.newsletter = asConsent(consentsSource.newsletter, `${path}.consents.newsletter`);
  }

  const scoreSource = asObject(source.score, `${path}.score`);
  const priority = PRIORITIES.find((candidate) => candidate === scoreSource.priority);
  if (!priority) fail(`${path}.score.priority`, 'enum');

  return {
    schemaVersion: 2,
    formVersion: asString(source.formVersion, `${path}.formVersion`, { max: LIMITS.version, min: 1 }),
    clientId: asString(source.clientId, `${path}.clientId`, { max: 64, min: 1, pattern: /^[A-Za-z0-9][A-Za-z0-9._-]*$/ }),
    trade,
    createdAt: asIsoDateTime(source.createdAt, `${path}.createdAt`),
    identity,
    contact,
    project: asProject(source.project, `${path}.project`),
    estimate: asEstimate(source.estimate, `${path}.estimate`),
    consents,
    source: asSource(source.source, `${path}.source`),
    score: {
      value: asNumber(scoreSource.value, `${path}.score.value`, -LIMITS.amount, LIMITS.amount),
      priority,
      reasons: asStringList(scoreSource.reasons, `${path}.score.reasons`, LIMITS.reasons, { max: LIMITS.reason }),
    },
    warnings: asStringList(source.warnings, `${path}.warnings`, LIMITS.warnings, {
      max: LIMITS.warning,
      multiline: true,
    }),
  };
}

function run<T>(build: () => T): ValidationResult<T> {
  try {
    return { ok: true, value: build() };
  } catch (error) {
    if (error instanceof Invalid) return { ok: false, path: error.path, rule: error.rule };
    throw error;
  }
}

export function validateLead(value: unknown): ValidationResult<Lead> {
  return run(() => asLead(value, 'lead'));
}

/** Full validation of the request body. The handler has already checked `hp`, `elapsedMs` and the token. */
export function validateSubmission(value: unknown): ValidationResult<LeadSubmission> {
  return run(() => {
    const body = asObject(value, 'body');
    rejectUnknownKeys(body, SUBMISSION_KEYS, 'body');
    return {
      lead: asLead(body.lead, 'lead'),
      turnstileToken: asString(body.turnstileToken, 'turnstileToken', { max: TURNSTILE_TOKEN_MAX, min: 1 }),
      hp: asString(body.hp, 'hp', { max: 0 }),
      elapsedMs: asNumber(body.elapsedMs, 'elapsedMs', 0, Number.MAX_SAFE_INTEGER),
    };
  });
}
