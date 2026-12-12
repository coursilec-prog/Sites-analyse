/**
 * Answers of the client to the onboarding questionnaire (`questionnaire.json`), and their strict
 * reading. Every problem is reported at once, with its path, so that one exchange with the client
 * is enough. Keys are English (like the configuration); the README documents each one in French.
 */
import { isDepartmentCode } from '@e3d/core';
import type { AcceptanceQuote, TradeTemplate } from '@e3d/core';
import { isEmailAddress } from '@e3d/lead';
import { CLIENT_ID } from './paths';
import { isIsoDate } from './text';

export const QUESTIONNAIRE_FORMAT = 'e3d-questionnaire/1';

export type Cms = 'wordpress' | 'wix' | 'webflow' | 'shopify' | 'jimdo' | 'autre';
export const CMS_VALUES: readonly Cms[] = ['wordpress', 'wix', 'webflow', 'shopify', 'jimdo', 'autre'];

export interface PriceAnswer {
  /** Price excluding VAT, or a [min, max] range, in the unit of the template line. */
  valueHT?: number | [number, number] | null;
  /** The company prices this line case by case: the line stays at 0 and shows « sur devis ». */
  onQuote?: boolean | null;
  /** Unit, to be sure the client answered in the unit of the template (checked when given). */
  unit?: string | null;
  note?: string | null;
  /** Hint written by `questionnaire` (template value and source), never read. */
  reference?: string | null;
}

export interface OptionAnswer {
  offered?: boolean | null;
  label?: string | null;
  reference?: string | null;
}

export interface Questionnaire {
  format: typeof QUESTIONNAIRE_FORMAT;
  /** true: company made up for the documentation and the tests. The real deployment refuses it. */
  fictitious?: boolean;
  note?: string | null;
  clientId: string;
  trade: string;
  answeredOn: string;
  company: {
    name: string;
    legalName: string;
    siret: string;
    legalForm?: string | null;
    registration?: string | null;
    vatNumber?: string | null;
    publicationDirector?: string | null;
    mediator?: string | null;
    address?: string | null;
    phone?: string | null;
    email: string;
    whatsapp?: string | null;
    website?: string | null;
  };
  vat: { regime: 'assujetti' | 'franchise' };
  insurance?: { insurer: string; policy?: string | null; area?: string | null } | null;
  rge?: { domains: string[]; validUntil?: string | null } | null;
  labels?: string[] | null;
  reviewsUrl?: string | null;
  legalPages: { legalNoticeUrl: string; privacyPolicyUrl: string };
  retentionMonths?: number | null;
  brand?: {
    colors?: { primary?: string | null; accent?: string | null; background?: string | null; text?: string | null } | null;
    logo?: { file: string; alt?: string | null } | null;
    fonts?: { display?: string | null; ui?: string | null } | null;
    poweredBy?: boolean | null;
  } | null;
  prices?: { source?: string | null; validFrom?: string | null; items?: Record<string, PriceAnswer> | null } | null;
  options?: Record<string, OptionAnswer> | null;
  zones: {
    serviceArea: string[];
    coefficients?: Record<string, number> | null;
    mode?: 'department' | 'hourly-rate' | null;
    outOfArea?: 'flag-lead' | 'message-only' | null;
  };
  range?: { low: number; high: number } | null;
  display?: {
    showPriceBeforeContact?: boolean | null;
    hidePrice?: boolean | null;
    phoneOptIn?: boolean | null;
    newsletterOptIn?: boolean | null;
  } | null;
  credit?: { mode: 'none' | 'illustrative' | 'partner'; taeg?: number | null; months?: number[] | null; lender?: string | null } | null;
  booking?: { url: string; provider: 'calcom' | 'calendly' | 'autre' } | null;
  leads: {
    recipients: string[];
    channel?: 'brevo' | 'resend' | 'cf-email' | null;
    /** Sender validated in the email service: `adresse@domaine` or `Nom <adresse@domaine>` (LEAD_FROM). */
    sender: string;
    /** Domain of the sender authenticated in the email service (DKIM, DMARC). */
    senderDomainAuthenticated?: boolean | null;
    /** Address of the Resend account: the only recipient Resend accepts while no domain is verified. */
    resendAccountEmail?: string | null;
    confirmationToProspect?: boolean | null;
    webhook?: { url: string; tool?: string | null } | null;
    sheet?: { url: string } | null;
  };
  estimator: {
    host: string;
    embedOrigins?: string[] | null;
    cms?: Cms | null;
    dnsProvider?: string | null;
  };
  turnstileSiteKey?: string | null;
  analytics?: 'none' | 'cf-web-analytics' | null;
  quotes?: { synthetic?: boolean | null; items?: AcceptanceQuote[] | null } | null;
  /** Help texts of the blank questionnaire, by question. Ignored by the mapping. */
  aide?: Record<string, string> | null;
}

export type ReadResult = { ok: true; value: Questionnaire } | { ok: false; missing: string[]; invalid: string[] };

type Json = Record<string, unknown>;

class Reader {
  readonly missing: string[] = [];
  readonly invalid: string[] = [];

  object(value: unknown, path: string, keys: readonly string[], required = true): Json | null {
    if (value === undefined || value === null) {
      if (required) this.missing.push(path);
      return null;
    }
    if (typeof value !== 'object' || Array.isArray(value)) {
      this.invalid.push(`${path} : objet attendu`);
      return null;
    }
    const record = value as Json;
    for (const key of Object.keys(record)) {
      if (!keys.includes(key)) this.invalid.push(`${path}.${key} : clé inconnue (faute de frappe ?)`);
    }
    return record;
  }

  /** An object whose keys are data (departments, grid keys, option ids): no key check. */
  map(value: unknown, path: string, required = false): Json | null {
    if (value === undefined || value === null) {
      if (required) this.missing.push(path);
      return null;
    }
    if (typeof value !== 'object' || Array.isArray(value)) {
      this.invalid.push(`${path} : objet attendu`);
      return null;
    }
    return value as Json;
  }

  text(record: Json | null, key: string, path: string, options: { required?: boolean; max?: number; pattern?: RegExp; what?: string } = {}): string | undefined {
    const value = record?.[key];
    const at = `${path}.${key}`;
    if (value === undefined || value === null || (typeof value === 'string' && value.trim() === '')) {
      if (options.required) this.missing.push(at);
      return undefined;
    }
    if (typeof value !== 'string') {
      this.invalid.push(`${at} : texte attendu`);
      return undefined;
    }
    const trimmed = value.trim();
    if (trimmed.length > (options.max ?? 300)) this.invalid.push(`${at} : ${options.max ?? 300} caractères au plus`);
    if (/[\u0000-\u001f\u007f]/.test(trimmed)) this.invalid.push(`${at} : caractère de contrôle refusé`);
    if (options.pattern && !options.pattern.test(trimmed)) this.invalid.push(`${at} : ${options.what ?? 'valeur invalide'} (${JSON.stringify(trimmed)})`);
    return trimmed;
  }

  bool(record: Json | null, key: string, path: string): boolean | undefined {
    const value = record?.[key];
    if (value === undefined || value === null) return undefined;
    if (typeof value !== 'boolean') {
      this.invalid.push(`${path}.${key} : true ou false attendu`);
      return undefined;
    }
    return value;
  }

  number(record: Json | null, key: string, path: string, min: number, max: number, integer = false): number | undefined {
    const value = record?.[key];
    if (value === undefined || value === null) return undefined;
    if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value))) {
      this.invalid.push(`${path}.${key} : nombre${integer ? ' entier' : ''} entre ${min} et ${max} attendu`);
      return undefined;
    }
    return value;
  }

  choice<T extends string>(record: Json | null, key: string, path: string, values: readonly T[], required = false): T | undefined {
    const value = record?.[key];
    if (value === undefined || value === null) {
      if (required) this.missing.push(`${path}.${key}`);
      return undefined;
    }
    if (typeof value !== 'string' || !(values as readonly string[]).includes(value)) {
      this.invalid.push(`${path}.${key} : une valeur parmi ${values.map((item) => `« ${item} »`).join(', ')} attendue`);
      return undefined;
    }
    return value as T;
  }

  list(record: Json | null, key: string, path: string, required = false): unknown[] | undefined {
    const value = record?.[key];
    if (value === undefined || value === null) {
      if (required) this.missing.push(`${path}.${key}`);
      return undefined;
    }
    if (!Array.isArray(value)) {
      this.invalid.push(`${path}.${key} : liste attendue`);
      return undefined;
    }
    if (required && value.length === 0) this.missing.push(`${path}.${key} (liste vide)`);
    return value;
  }
}

const HTTPS_URL = /^https:\/\/[^\s/?#]+(?:[/?#]\S*)?$/;
const HOSTNAME = /^(?=.{4,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;
const HEX = /^#[0-9A-Fa-f]{6}$/;
const SIRET = /^\d{3} ?\d{3} ?\d{3} ?\d{5}$/;
const PHONE = /^(?:\+33 ?|0)[1-9](?:[ .]?\d{2}){4}$/;
const ORIGIN = /^https:\/\/(?:\*\.)?[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/;
const QUOTE_ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
/** An email address or a phone number in a quote: the quotes must be anonymised. */
const PERSONAL_DATA = /[\w.+-]+@[\w-]+\.[\w.]+|(?:\+33|\b0)[1-9](?:[\s.]?\d{2}){4}\b/;

function isSender(value: string): boolean {
  const named = /^(.*)<([^<>]+)>$/.exec(value);
  return named ? isEmailAddress((named[2] ?? '').trim()) && !/["\r\n]/.test(named[1] ?? '') : isEmailAddress(value);
}

/** Reads `questionnaire.json`. The template is needed to check prices, options and quotes. */
export function readQuestionnaire(data: unknown, template: TradeTemplate | null): ReadResult {
  const r = new Reader();
  const root = r.object(data, 'questionnaire', [
    'format', 'fictitious', 'note', 'clientId', 'trade', 'answeredOn', 'company', 'vat', 'insurance', 'rge', 'labels', 'reviewsUrl',
    'legalPages', 'retentionMonths', 'brand', 'prices', 'options', 'zones', 'range', 'display', 'credit', 'booking', 'leads',
    'estimator', 'turnstileSiteKey', 'analytics', 'quotes', 'aide',
  ]);
  if (!root) return { ok: false, missing: r.missing, invalid: r.invalid };
  const q = 'questionnaire';
  if (root.format !== QUESTIONNAIRE_FORMAT) r.invalid.push(`${q}.format : « ${QUESTIONNAIRE_FORMAT} » attendu`);
  r.bool(root, 'fictitious', q);
  r.text(root, 'note', q, { max: 500 });
  r.text(root, 'clientId', q, { required: true, pattern: CLIENT_ID, what: 'identifiant en minuscules, chiffres et tirets (2 à 63 caractères)' });
  r.text(root, 'trade', q, { required: true, pattern: /^[a-z][a-z-]+$/, what: 'identifiant de métier' });
  const answeredOn = r.text(root, 'answeredOn', q, { required: true });
  if (answeredOn !== undefined && !isIsoDate(answeredOn)) r.invalid.push(`${q}.answeredOn : date AAAA-MM-JJ attendue`);

  const company = r.object(root.company, `${q}.company`, [
    'name', 'legalName', 'siret', 'legalForm', 'registration', 'vatNumber', 'publicationDirector', 'mediator', 'address', 'phone', 'email', 'whatsapp', 'website',
  ]);
  const c = `${q}.company`;
  r.text(company, 'name', c, { required: true, max: 80 });
  r.text(company, 'legalName', c, { required: true, max: 120 });
  r.text(company, 'siret', c, { required: true, pattern: SIRET, what: 'SIRET de 14 chiffres' });
  for (const key of ['legalForm', 'registration', 'vatNumber', 'publicationDirector', 'mediator']) r.text(company, key, c, { max: 200 });
  r.text(company, 'address', c, { max: 200 });
  r.text(company, 'phone', c, { pattern: PHONE, what: 'numéro français à 10 chiffres' });
  const email = r.text(company, 'email', c, { required: true });
  if (email !== undefined && !isEmailAddress(email)) r.invalid.push(`${c}.email : adresse email invalide`);
  r.text(company, 'whatsapp', c, { pattern: PHONE, what: 'numéro français à 10 chiffres' });
  r.text(company, 'website', c, { pattern: HTTPS_URL, what: 'adresse https://' });

  const vat = r.object(root.vat, `${q}.vat`, ['regime']);
  r.choice(vat, 'regime', `${q}.vat`, ['assujetti', 'franchise'] as const, true);

  const insurance = r.object(root.insurance, `${q}.insurance`, ['insurer', 'policy', 'area'], false);
  if (insurance) {
    r.text(insurance, 'insurer', `${q}.insurance`, { required: true, max: 120 });
    r.text(insurance, 'policy', `${q}.insurance`, { max: 80 });
    r.text(insurance, 'area', `${q}.insurance`, { max: 120 });
  }
  const rge = r.object(root.rge, `${q}.rge`, ['domains', 'validUntil'], false);
  if (rge) {
    const domains = r.list(rge, 'domains', `${q}.rge`, true);
    domains?.forEach((domain, index) => {
      if (typeof domain !== 'string' || domain.trim() === '') r.invalid.push(`${q}.rge.domains[${index}] : texte attendu`);
    });
    const until = r.text(rge, 'validUntil', `${q}.rge`);
    if (until !== undefined && !isIsoDate(until)) r.invalid.push(`${q}.rge.validUntil : date AAAA-MM-JJ attendue`);
  }
  r.list(root, 'labels', q)?.forEach((label, index) => {
    if (typeof label !== 'string' || label.trim() === '') r.invalid.push(`${q}.labels[${index}] : texte attendu`);
  });
  r.text(root, 'reviewsUrl', q, { pattern: HTTPS_URL, what: 'adresse https://' });

  const legalPages = r.object(root.legalPages, `${q}.legalPages`, ['legalNoticeUrl', 'privacyPolicyUrl']);
  r.text(legalPages, 'legalNoticeUrl', `${q}.legalPages`, { required: true, pattern: HTTPS_URL, what: 'adresse https://' });
  r.text(legalPages, 'privacyPolicyUrl', `${q}.legalPages`, { required: true, pattern: HTTPS_URL, what: 'adresse https://' });
  r.number(root, 'retentionMonths', q, 1, 120, true);

  readBrand(r, root.brand, `${q}.brand`);
  readPrices(r, root.prices, `${q}.prices`, template);
  readOptions(r, root.options, `${q}.options`, template);

  const zones = r.object(root.zones, `${q}.zones`, ['serviceArea', 'coefficients', 'mode', 'outOfArea']);
  const area = r.list(zones, 'serviceArea', `${q}.zones`, true);
  area?.forEach((code, index) => {
    if (typeof code !== 'string' || !isDepartmentCode(code)) r.invalid.push(`${q}.zones.serviceArea[${index}] : code de département attendu (« 69 », « 2A », « 974 »)`);
  });
  const coefficients = r.map(zones?.coefficients, `${q}.zones.coefficients`);
  if (coefficients) {
    for (const [code, value] of Object.entries(coefficients)) {
      if (!isDepartmentCode(code)) r.invalid.push(`${q}.zones.coefficients.${code} : code de département attendu`);
      if (typeof value !== 'number' || !(value > 0) || value > 1000) r.invalid.push(`${q}.zones.coefficients.${code} : nombre positif attendu`);
    }
  }
  r.choice(zones, 'mode', `${q}.zones`, ['department', 'hourly-rate'] as const);
  r.choice(zones, 'outOfArea', `${q}.zones`, ['flag-lead', 'message-only'] as const);

  const range = r.object(root.range, `${q}.range`, ['low', 'high'], false);
  if (range) {
    if (r.number(range, 'low', `${q}.range`, -0.5, 0) === undefined && range.low === undefined) r.missing.push(`${q}.range.low`);
    if (r.number(range, 'high', `${q}.range`, 0, 1) === undefined && range.high === undefined) r.missing.push(`${q}.range.high`);
  }
  const display = r.object(root.display, `${q}.display`, ['showPriceBeforeContact', 'hidePrice', 'phoneOptIn', 'newsletterOptIn'], false);
  for (const key of ['showPriceBeforeContact', 'hidePrice', 'phoneOptIn', 'newsletterOptIn']) r.bool(display, key, `${q}.display`);

  const credit = r.object(root.credit, `${q}.credit`, ['mode', 'taeg', 'months', 'lender'], false);
  if (credit) {
    r.choice(credit, 'mode', `${q}.credit`, ['none', 'illustrative', 'partner'] as const, true);
    r.number(credit, 'taeg', `${q}.credit`, 0, 100);
    r.list(credit, 'months', `${q}.credit`)?.forEach((months, index) => {
      if (typeof months !== 'number' || !Number.isInteger(months) || months < 1) r.invalid.push(`${q}.credit.months[${index}] : nombre de mois attendu`);
    });
    r.text(credit, 'lender', `${q}.credit`, { max: 120 });
  }
  const booking = r.object(root.booking, `${q}.booking`, ['url', 'provider'], false);
  if (booking) {
    r.text(booking, 'url', `${q}.booking`, { required: true, pattern: HTTPS_URL, what: 'adresse https://' });
    r.choice(booking, 'provider', `${q}.booking`, ['calcom', 'calendly', 'autre'] as const, true);
  }

  const leads = r.object(root.leads, `${q}.leads`, [
    'recipients', 'channel', 'sender', 'senderDomainAuthenticated', 'resendAccountEmail', 'confirmationToProspect', 'webhook', 'sheet',
  ]);
  const l = `${q}.leads`;
  const recipients = r.list(leads, 'recipients', l, true);
  if (recipients && recipients.length > 10) r.invalid.push(`${l}.recipients : 10 adresses au plus`);
  recipients?.forEach((recipient, index) => {
    if (typeof recipient !== 'string' || !isEmailAddress(recipient.trim())) r.invalid.push(`${l}.recipients[${index}] : adresse email invalide`);
  });
  r.choice(leads, 'channel', l, ['brevo', 'resend', 'cf-email'] as const);
  const sender = r.text(leads, 'sender', l, { required: true, max: 200 });
  if (sender !== undefined && !isSender(sender)) r.invalid.push(`${l}.sender : « adresse@domaine » ou « Nom <adresse@domaine> » attendu`);
  r.bool(leads, 'senderDomainAuthenticated', l);
  const accountEmail = r.text(leads, 'resendAccountEmail', l);
  if (accountEmail !== undefined && !isEmailAddress(accountEmail)) r.invalid.push(`${l}.resendAccountEmail : adresse email invalide`);
  r.bool(leads, 'confirmationToProspect', l);
  const webhook = r.object(leads?.webhook, `${l}.webhook`, ['url', 'tool'], false);
  if (webhook) {
    r.text(webhook, 'url', `${l}.webhook`, { required: true, pattern: HTTPS_URL, what: 'adresse https://', max: 2000 });
    r.text(webhook, 'tool', `${l}.webhook`, { max: 60 });
  }
  const sheet = r.object(leads?.sheet, `${l}.sheet`, ['url'], false);
  if (sheet) r.text(sheet, 'url', `${l}.sheet`, { required: true, pattern: HTTPS_URL, what: 'adresse https://', max: 2000 });

  const estimator = r.object(root.estimator, `${q}.estimator`, ['host', 'embedOrigins', 'cms', 'dnsProvider']);
  r.text(estimator, 'host', `${q}.estimator`, { required: true, pattern: HOSTNAME, what: 'nom d’hôte en minuscules, par exemple estimation.entreprise.fr' });
  r.list(estimator, 'embedOrigins', `${q}.estimator`)?.forEach((origin, index) => {
    if (typeof origin !== 'string' || !ORIGIN.test(origin.trim().replace(/\/$/, ''))) {
      r.invalid.push(`${q}.estimator.embedOrigins[${index}] : origine https:// attendue, sans chemin (« https://www.entreprise.fr »)`);
    }
  });
  r.choice(estimator, 'cms', `${q}.estimator`, CMS_VALUES);
  r.text(estimator, 'dnsProvider', `${q}.estimator`, { max: 60 });

  r.text(root, 'turnstileSiteKey', q, { pattern: /^[0-9A-Za-z_-]{16,64}$/, what: 'clé de site Turnstile (16 à 64 caractères)' });
  r.choice(root, 'analytics', q, ['none', 'cf-web-analytics'] as const);
  const aide = r.map(root.aide, `${q}.aide`);
  for (const [key, text] of Object.entries(aide ?? {})) {
    if (typeof text !== 'string') r.invalid.push(`${q}.aide.${key} : texte attendu`);
  }
  readQuotes(r, root.quotes, `${q}.quotes`, template);

  if (r.missing.length > 0 || r.invalid.length > 0) return { ok: false, missing: r.missing, invalid: r.invalid };
  return { ok: true, value: data as Questionnaire };
}

function readBrand(r: Reader, value: unknown, path: string): void {
  const brand = r.object(value, path, ['colors', 'logo', 'fonts', 'poweredBy'], false);
  if (!brand) return;
  const colors = r.object(brand.colors, `${path}.colors`, ['primary', 'accent', 'background', 'text'], false);
  for (const key of ['primary', 'accent', 'background', 'text']) r.text(colors, key, `${path}.colors`, { pattern: HEX, what: 'couleur #RRGGBB' });
  const logo = r.object(brand.logo, `${path}.logo`, ['file', 'alt'], false);
  if (logo) {
    r.text(logo, 'file', `${path}.logo`, { required: true, pattern: /^[A-Za-z0-9_-][A-Za-z0-9_.-]*\.(?:svg|png|webp|avif|jpe?g)$/i, what: 'nom de fichier .svg, .png, .webp, .avif ou .jpg, à côté du questionnaire' });
    r.text(logo, 'alt', `${path}.logo`, { max: 120 });
  }
  const fonts = r.object(brand.fonts, `${path}.fonts`, ['display', 'ui'], false);
  for (const key of ['display', 'ui']) r.text(fonts, key, `${path}.fonts`, { pattern: /^[A-Za-z0-9 -]{1,40}$/, what: 'nom de police (lettres, chiffres, espaces)' });
  r.bool(brand, 'poweredBy', path);
}

function readPrices(r: Reader, value: unknown, path: string, template: TradeTemplate | null): void {
  const prices = r.object(value, path, ['source', 'validFrom', 'items'], false);
  if (!prices) return;
  r.text(prices, 'source', path, { max: 160 });
  const validFrom = r.text(prices, 'validFrom', path);
  if (validFrom !== undefined && !isIsoDate(validFrom)) r.invalid.push(`${path}.validFrom : date AAAA-MM-JJ attendue`);
  const items = r.map(prices.items, `${path}.items`);
  if (!items) return;
  for (const [key, answer] of Object.entries(items)) {
    const at = `${path}.items.${key}`;
    const entry = template?.defaultGrid[key];
    if (template && !entry) r.invalid.push(`${at} : poste inconnu du template « ${template.id} »`);
    const item = r.object(answer, at, ['valueHT', 'onQuote', 'unit', 'note', 'reference']);
    if (!item) continue;
    const onQuote = r.bool(item, 'onQuote', at);
    const raw = item.valueHT;
    const numeric = (amount: unknown): amount is number => typeof amount === 'number' && Number.isFinite(amount);
    if (raw !== undefined && raw !== null) {
      const valid =
        (numeric(raw) && (raw >= 0 || entry?.unit === '%')) ||
        (Array.isArray(raw) && raw.length === 2 && raw.every(numeric) && (raw[0] as number) <= (raw[1] as number) && ((raw[0] as number) >= 0 || entry?.unit === '%'));
      if (!valid) r.invalid.push(`${at}.valueHT : montant HT (nombre positif) ou fourchette [min, max] attendu`);
      if (onQuote) r.invalid.push(`${at} : « valueHT » et « onQuote » ne vont pas ensemble`);
    }
    const unit = r.text(item, 'unit', at, { max: 10 });
    if (unit !== undefined && entry && unit !== entry.unit) r.invalid.push(`${at}.unit : le template compte ce poste en « ${entry.unit} », pas en « ${unit} »`);
    r.text(item, 'note', at, { max: 200 });
    r.text(item, 'reference', at, { max: 400 });
  }
}

function readOptions(r: Reader, value: unknown, path: string, template: TradeTemplate | null): void {
  const options = r.map(value, path);
  if (!options) return;
  for (const [key, answer] of Object.entries(options)) {
    const at = `${path}.${key}`;
    const [fieldId, optionId] = key.split('.', 2);
    const field = fieldId ? template?.fields[fieldId] : undefined;
    if (template && (!field || !optionId || !(field.options ?? []).some((option) => option.id === optionId))) {
      r.invalid.push(`${at} : option inconnue du template (forme attendue « champ.option », par exemple « options.led »)`);
    }
    const item = r.object(answer, at, ['offered', 'label', 'reference']);
    r.bool(item, 'offered', at);
    r.text(item, 'label', at, { max: 80 });
    r.text(item, 'reference', at, { max: 200 });
  }
}

function readQuotes(r: Reader, value: unknown, path: string, template: TradeTemplate | null): void {
  const quotes = r.object(value, path, ['synthetic', 'items'], false);
  if (!quotes) return;
  r.bool(quotes, 'synthetic', path);
  const items = r.list(quotes, 'items', path) ?? [];
  const seen = new Set<string>();
  items.forEach((quote, index) => {
    const at = `${path}.items[${index}]`;
    const item = r.object(quote, at, ['id', 'label', 'date', 'input', 'totalTTC']);
    if (!item) return;
    const id = r.text(item, 'id', at, { required: true, pattern: QUOTE_ID, what: 'identifiant court en minuscules (« devis-1 »)' });
    if (id !== undefined) {
      if (seen.has(id)) r.invalid.push(`${at}.id : identifiant en double`);
      seen.add(id);
    }
    const label = r.text(item, 'label', at, { max: 160 });
    if (label !== undefined && PERSONAL_DATA.test(label)) r.invalid.push(`${at}.label : adresse ou téléphone refusé, les devis doivent être anonymisés`);
    const date = r.text(item, 'date', at, { required: true });
    if (date !== undefined && !isIsoDate(date)) r.invalid.push(`${at}.date : date AAAA-MM-JJ attendue`);
    const total = item.totalTTC;
    if (total === undefined || total === null) r.missing.push(`${at}.totalTTC`);
    else if (typeof total !== 'number' || !Number.isFinite(total) || total <= 0) r.invalid.push(`${at}.totalTTC : montant TTC positif attendu`);
    const input = r.map(item.input, `${at}.input`, true);
    if (!input) return;
    for (const [fieldId, fieldValue] of Object.entries(input)) {
      const field = template?.fields[fieldId];
      if (template && !field) r.invalid.push(`${at}.input.${fieldId} : champ inconnu du template « ${template.id} »`);
      if (field && (field.type === 'contact' || field.type === 'address')) r.invalid.push(`${at}.input.${fieldId} : donnée personnelle refusée dans un devis anonymisé`);
      if (typeof fieldValue === 'string' && PERSONAL_DATA.test(fieldValue)) r.invalid.push(`${at}.input.${fieldId} : adresse ou téléphone refusé`);
    }
  });
}

/**
 * Help shown in the blank questionnaire for the questions that need one. A null answer keeps the
 * template value or the product default, and the report of the config says so.
 */
export const QUESTION_HELP: Readonly<Record<string, string>> = {
  'leads.confirmationToProspect':
    "Envoyer un email de confirmation au visiteur après sa demande ? Non par défaut. Si oui, chaque demande déclenche, depuis l'expéditeur de l'entreprise (leads.sender), un email à l'adresse saisie dans le formulaire : référence de la demande, résumé du projet, fourchette affichée avec la mention « estimation indicative », lien pour revoir l'estimation, nom et téléphone de l'entreprise. L'adresse saisie n'est pas vérifiée : quelqu'un peut faire envoyer ce message à un tiers, et chaque confirmation compte dans le quota d'envoi.",
  'leads.recipients': "Adresses qui reçoivent les demandes (10 au plus). Elles ne sont jamais envoyées au navigateur du visiteur.",
  'leads.sender':
    "Expéditeur validé dans le service d'envoi (LEAD_FROM) : « adresse@domaine » ou « Nom <adresse@domaine> ». Brevo réécrit l'adresse tant que le domaine n'est pas authentifié (leads.senderDomainAuthenticated).",
  'estimator.host':
    "Nom d'hôte exact qui servira l'estimateur : le sous-domaine dédié (par exemple estimation.entreprise.fr), ajouté au projet Pages et déclaré dans le widget Turnstile. Ni le site principal de l'entreprise, ni l'adresse en .pages.dev.",
  'estimator.embedOrigins': "Origines exactes des pages qui intègrent l'estimateur en iframe (https://www.entreprise.fr, et la variante sans www si elle existe).",
  'estimator.dnsProvider': "Hébergeur du DNS du domaine (OVH, Gandi, Cloudflare…). Seul un DNS chez Cloudflare permet une règle de limitation de débit sur la zone.",
  turnstileSiteKey: "Clé de site du widget Turnstile créé dans le compte Cloudflare de l'entreprise, avec estimator.host comme nom d'hôte. Les clés de test publiées par Cloudflare sont refusées.",
  'prices.items': "Prix HT de l'entreprise, poste par poste. Un poste laissé à null garde le prix de marché du template (non calibré) ; « onQuote: true » l'affiche « sur devis ».",
  'quotes.items': "Trois devis réels récents, anonymisés : seulement les réponses du parcours et le total TTC, aucun nom, adresse, email ni téléphone.",
  retentionMonths: "Durée de conservation des demandes décidée par l'entreprise, responsable de traitement (36 mois par défaut).",
};

/** Skeleton to send to the client or to fill during the call: every key, the template values as hints. */
export function blankQuestionnaire(template: TradeTemplate, clientId: string, today: string): Record<string, unknown> {
  const items: Record<string, PriceAnswer> = {};
  for (const [key, entry] of Object.entries(template.defaultGrid)) {
    const value = Array.isArray(entry.value) ? `${entry.value[0]} à ${entry.value[1]}` : String(entry.value);
    items[key] = { valueHT: null, unit: entry.unit, reference: `Template : ${value} ${entry.unit} HT (${entry.source.label})` };
  }
  const options: Record<string, OptionAnswer> = {};
  for (const field of Object.values(template.fields)) {
    for (const option of field.options ?? []) options[`${field.id}.${option.id}`] = { offered: null, reference: `${field.label} : ${option.label}` };
  }
  return {
    format: QUESTIONNAIRE_FORMAT,
    fictitious: false,
    note: null,
    clientId,
    trade: template.id,
    answeredOn: today,
    company: {
      name: null, legalName: null, siret: null, legalForm: null, registration: null, vatNumber: null,
      publicationDirector: null, mediator: null, address: null, phone: null, email: null, whatsapp: null, website: null,
    },
    vat: { regime: null },
    insurance: null,
    rge: null,
    labels: [],
    reviewsUrl: null,
    legalPages: { legalNoticeUrl: null, privacyPolicyUrl: null },
    retentionMonths: null,
    brand: { colors: { primary: null, accent: null, background: null, text: null }, logo: null, fonts: null, poweredBy: null },
    prices: { source: null, validFrom: null, items },
    options,
    zones: { serviceArea: [], coefficients: null, mode: null, outOfArea: null },
    range: null,
    display: { showPriceBeforeContact: null, hidePrice: null, phoneOptIn: null, newsletterOptIn: null },
    credit: null,
    booking: null,
    leads: {
      recipients: [], channel: null, sender: null, senderDomainAuthenticated: null, resendAccountEmail: null,
      confirmationToProspect: false, webhook: null, sheet: null,
    },
    estimator: { host: null, embedOrigins: [], cms: null, dnsProvider: null },
    turnstileSiteKey: null,
    analytics: null,
    quotes: { synthetic: false, items: [] },
    aide: QUESTION_HELP,
  };
}
