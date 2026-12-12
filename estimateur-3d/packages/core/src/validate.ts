/**
 * Validation des configs : schéma valibot, puis contrôles croisés que le schéma ne sait pas exprimer
 * (références entre étapes, champs et conditions, clés de grille requises par le module du métier,
 * dates réelles, barèmes d'aides expirés, verrou France Rénov' de la famille énergie…).
 * Une seule erreur rend la config invalide ; les avertissements n'empêchent pas le chargement.
 */
import { toJsonSchema } from '@valibot/to-json-schema';
import * as v from 'valibot';
import { conditionFields } from './conditions';
import { ClientConfigSchema, TradeTemplateSchema } from './config-schema';
import { fr } from './i18n/fr';
import { isValidISODate, resolveToday } from './i18n/format';
import { isDepartmentCode } from './regions';
import type {
  AidTable,
  ClientConfig,
  Family,
  ISODate,
  MarketData,
  PriceGrid,
  PriceQuartiles,
  TradeId,
  TradeTemplate,
} from './schema';
import { isNumericField, isOptionField, validateField } from './steps';
import { getTradeModule } from './trades/index';

export interface ConfigIssue {
  /** Chemin pointé dans la config (ex. `fields.fermeture.visibleIf`). */
  path: string;
  message: string;
  severity: 'error' | 'warning';
}

export type ValidationResult<T> =
  | { ok: true; value: T; warnings: ConfigIssue[] }
  | { ok: false; issues: ConfigIssue[] };

export interface ValidateOptions {
  /** Date de référence pour l'expiration des barèmes (tests). Défaut : date du jour. */
  today?: ISODate | Date;
}

/** Famille de chaque métier. Les métiers de la famille énergie verrouillent le bandeau France Rénov'. */
export const TRADE_FAMILY: Readonly<Record<TradeId, Family>> = {
  pergola: 'exterieur',
  carport: 'exterieur',
  veranda: 'exterieur',
  cloture: 'exterieur',
  terrasse: 'exterieur',
  piscine: 'bassin',
  extension: 'bati',
  toiture: 'bati',
  menuiseries: 'interieur',
  cuisine: 'interieur',
  'salle-de-bain': 'interieur',
  pac: 'energie',
  climatisation: 'energie',
  photovoltaique: 'energie',
  immobilier: 'immobilier',
};

/** Libellés de bouton refusés : un CTA dit ce qui se passe (« Voir mon prix »), jamais « Suivant ». */
const GENERIC_CTAS = new Set(['suivant', 'suivante', 'continuer', 'valider', 'ok', 'next', 'étape suivante', 'etape suivante']);

class Issues {
  readonly list: ConfigIssue[] = [];
  error(path: string, message: string): void {
    this.list.push({ path, message, severity: 'error' });
  }
  warning(path: string, message: string): void {
    this.list.push({ path, message, severity: 'warning' });
  }
  result<T>(value: T): ValidationResult<T> {
    const errors = this.list.filter((issue) => issue.severity === 'error');
    if (errors.length > 0) return { ok: false, issues: this.list };
    return { ok: true, value, warnings: this.list };
  }
}

function schemaIssues(issues: readonly v.BaseIssue<unknown>[]): ConfigIssue[] {
  return issues.map((issue) => {
    const path = v.getDotPath(issue) ?? '';
    return { path, message: fr.config.schema(path, issue.message), severity: 'error' as const };
  });
}

function checkGrid(grid: PriceGrid, basePath: string, out: Issues): void {
  for (const [key, entry] of Object.entries(grid)) {
    const path = `${basePath}.${key}`;
    if (!entry.source.label.trim()) out.error(path, fr.config.sourceMissing(key));
    if (!isValidISODate(entry.source.date)) out.error(path, fr.config.sourceDate(key, entry.source.date));
    const values = typeof entry.value === 'number' ? [entry.value] : entry.value;
    if (values.some((value) => !Number.isFinite(value))) out.error(path, fr.errors.gridValue(key));
    if (Array.isArray(entry.value) && entry.value[0] > entry.value[1]) out.error(path, fr.config.priceRange(key));
    if (entry.unit !== '%' && values.some((value) => value < 0)) out.error(path, fr.config.priceNegative(key));
  }
}

function checkAids(aids: readonly AidTable[] | undefined, basePath: string, today: ISODate, out: Issues): void {
  aids?.forEach((aid, index) => {
    const path = `${basePath}[${index}]`;
    const datesValid = isValidISODate(aid.validFrom) && isValidISODate(aid.validUntil);
    if (!datesValid || aid.validFrom > aid.validUntil) {
      out.error(path, fr.config.aidDates(aid.id));
      return;
    }
    if (!isValidISODate(aid.source.date)) out.error(path, fr.config.sourceDate(aid.id, aid.source.date));
    // Un barème expiré met la CI en rouge.
    if (aid.validUntil < today) out.error(path, fr.config.aidExpired(aid.id, aid.validUntil));
  });
}

function checkDuplicates(ids: readonly string[], kind: string, path: string, out: Issues): void {
  const seen = new Set<string>();
  for (const id of ids) {
    if (seen.has(id)) out.error(path, fr.config.duplicateId(kind, id));
    seen.add(id);
  }
}

function crossCheckTemplate(template: TradeTemplate, today: ISODate, out: Issues): void {
  const fieldIds = new Set(Object.keys(template.fields));

  // Étapes : champs existants, chaque champ dans une seule étape.
  checkDuplicates(template.steps.map((step) => step.id), 'Étape', 'steps', out);
  const usage = new Map<string, number>();
  for (const step of template.steps) {
    if (GENERIC_CTAS.has(step.cta.trim().toLowerCase())) out.error(`steps.${step.id}.cta`, fr.config.ctaGeneric(step.id, step.cta));
    for (const fieldId of step.fields) {
      if (!fieldIds.has(fieldId)) out.error(`steps.${step.id}.fields`, fr.config.stepUnknownField(step.id, fieldId));
      usage.set(fieldId, (usage.get(fieldId) ?? 0) + 1);
    }
  }

  // Champs : id, options, bornes, valeur par défaut, visibleIf.
  for (const [key, field] of Object.entries(template.fields)) {
    const path = `fields.${key}`;
    if (field.id !== key) out.error(path, fr.config.fieldIdMismatch(key, field.id));
    const count = usage.get(key) ?? 0;
    if (count === 0) out.error(path, fr.config.fieldNotInStep(key));
    if (count > 1) out.error(path, fr.config.fieldInSeveralSteps(key));

    if (isOptionField(field)) {
      if (!field.options || field.options.length === 0) out.error(`${path}.options`, fr.config.optionsMissing(key));
      const seen = new Set<string>();
      for (const option of field.options ?? []) {
        if (seen.has(option.id)) out.error(`${path}.options`, fr.config.optionsDuplicate(key, option.id));
        seen.add(option.id);
      }
    }
    if (isNumericField(field)) {
      if (field.min === undefined || field.max === undefined) out.error(path, fr.config.boundsMissing(key));
      else if (field.min >= field.max || (field.step !== undefined && field.step <= 0)) out.error(path, fr.config.boundsInvalid(key));
    }
    if (field.default !== undefined) {
      const reason = validateField(field, field.default);
      if (reason !== null) out.error(`${path}.default`, fr.config.defaultInvalid(key, reason));
    }
    if (field.visibleIf) {
      for (const target of conditionFields(field.visibleIf)) {
        if (!fieldIds.has(target)) out.error(`${path}.visibleIf`, fr.config.visibleIfUnknownField(key, target));
      }
    }
  }

  // Règles de TVA.
  checkDuplicates(template.vatRules.map((rule) => rule.id), 'Règle de TVA', 'vatRules', out);
  for (const rule of template.vatRules) {
    if (!isValidISODate(rule.source.date)) out.error(`vatRules.${rule.id}.source`, fr.config.sourceDate(rule.id, rule.source.date));
    for (const target of rule.when ? conditionFields(rule.when) : []) {
      if (!fieldIds.has(target)) out.error(`vatRules.${rule.id}.when`, fr.config.vatWhenUnknownField(rule.id, target));
    }
  }

  if (template.outputs.length === 0) out.error('outputs', fr.config.outputsEmpty);
  if (!template.legalFlags.includes('estimation-indicative')) out.error('legalFlags', fr.config.flagMissing('estimation-indicative'));
  if (template.family !== TRADE_FAMILY[template.id]) {
    out.warning('family', fr.config.schema('family', `« ${TRADE_FAMILY[template.id]} » attendu pour « ${template.id} ».`));
  }

  checkGrid(template.defaultGrid, 'defaultGrid', out);
  checkAids(template.defaultAids, 'defaultAids', today, out);

  // Module de prix : clés de grille, règles de TVA et champs qu'il lit.
  const module = getTradeModule(template.pricingModule);
  if (!module) {
    out.error('pricingModule', fr.config.pricingModuleUnknown(template.pricingModule));
    return;
  }
  for (const key of module.requiredGridKeys) {
    if (!Object.prototype.hasOwnProperty.call(template.defaultGrid, key)) out.error(`defaultGrid.${key}`, fr.config.gridKeyRequired(key));
  }
  const ruleIds = new Set(template.vatRules.map((rule) => rule.id));
  for (const ruleId of module.requiredVatRules) {
    if (!ruleIds.has(ruleId)) out.error('vatRules', fr.config.vatRuleRequired(ruleId));
  }
  for (const [fieldId, knownOptions] of Object.entries(module.requiredFields)) {
    const field = template.fields[fieldId];
    if (!field) {
      out.error(`fields.${fieldId}`, fr.config.fieldRequired(fieldId));
      continue;
    }
    if (knownOptions === null) continue;
    for (const option of field.options ?? []) {
      if (!knownOptions.includes(option.id)) out.error(`fields.${fieldId}.options`, fr.config.optionRequired(fieldId, option.id));
    }
  }
}

/** Valide un template : schéma, puis contrôles croisés. */
export function validateTemplate(data: unknown, opts: ValidateOptions = {}): ValidationResult<TradeTemplate> {
  const parsed = v.safeParse(TradeTemplateSchema, data);
  if (!parsed.success) return { ok: false, issues: schemaIssues(parsed.issues) };
  const template: TradeTemplate = parsed.output;
  const out = new Issues();
  crossCheckTemplate(template, resolveToday(opts.today), out);
  return out.result(template);
}

function quartilesInOrder(q: PriceQuartiles): boolean {
  return q.p25 <= q.p50 && q.p50 <= q.p75;
}

/**
 * Contrôles des statistiques DVF que le schéma ne sait pas exprimer : dates réelles, secteurs et codes
 * postaux uniques, quartiles ordonnés, et aucun agrégat sous le seuil de ventes (pas de vente isolée).
 */
export function marketDataIssues(market: MarketData): { path: string; message: string }[] {
  const issues: { path: string; message: string }[] = [];
  const dates: [string, string][] = [
    ['market.source.updatedAt', market.source.updatedAt],
    ['market.period.from', market.period.from],
    ['market.period.to', market.period.to],
    ['market.generatedAt', market.generatedAt],
  ];
  for (const [path, date] of dates) {
    if (!isValidISODate(date)) issues.push({ path, message: fr.config.marketDate(path, date) });
  }
  if (market.period.from > market.period.to) issues.push({ path: 'market.period', message: fr.config.marketPeriod });
  const sectorIds = new Set<string>();
  const postcodes = new Set<string>();
  market.sectors.forEach((sector, index) => {
    const path = `market.sectors[${index}]`;
    if (sectorIds.has(sector.id)) issues.push({ path, message: fr.config.marketSectorDuplicate(sector.id) });
    sectorIds.add(sector.id);
    for (const postcode of sector.postcodes) {
      if (postcodes.has(postcode)) issues.push({ path, message: fr.config.marketPostcodeDuplicate(postcode) });
      postcodes.add(postcode);
    }
    if (!sector.maison && !sector.appartement) issues.push({ path, message: fr.config.marketSectorEmpty(sector.id) });
    for (const type of ['maison', 'appartement'] as const) {
      const stats = sector[type];
      if (!stats) continue;
      const typePath = `${path}.${type}`;
      if (stats.sales < market.minSales) {
        issues.push({ path: typePath, message: fr.config.marketBelowThreshold(typePath, stats.sales, market.minSales) });
      }
      if (!quartilesInOrder(stats.perSqm) || !quartilesInOrder(stats.adjustedPerSqm)) {
        issues.push({ path: typePath, message: fr.config.marketQuartiles(typePath) });
      }
      stats.years?.forEach((year, yearIndex) => {
        const yearPath = `${typePath}.years[${yearIndex}]`;
        if (year.sales < market.minSales) {
          issues.push({ path: yearPath, message: fr.config.marketBelowThreshold(yearPath, year.sales, market.minSales) });
        }
      });
    }
  });
  return issues;
}

function crossCheckClient(client: ClientConfig, template: TradeTemplate | undefined, today: ISODate, out: Issues): void {
  if (TRADE_FAMILY[client.trade] === 'energie' && !client.flags.franceRenov) {
    out.error('flags.franceRenov', fr.config.franceRenovForced(client.trade));
  }
  const credit = client.flags.credit;
  if (credit.mode !== 'none') {
    const complete = credit.taeg !== undefined && (credit.months?.length ?? 0) > 0 && (credit.mode !== 'partner' || Boolean(credit.lender));
    if (!complete) out.error('flags.credit', fr.config.creditIncomplete);
  }

  for (const [key, date] of Object.entries(client.dates)) {
    if (!isValidISODate(date)) out.error(`dates.${key}`, fr.config.sourceDate(key, date));
  }
  if (client.legal.rge?.validUntil !== undefined && !isValidISODate(client.legal.rge.validUntil)) {
    out.error('legal.rge.validUntil', fr.config.sourceDate('rge', client.legal.rge.validUntil));
  }

  for (const [code, value] of Object.entries(client.regions.coefficients)) {
    if (!isDepartmentCode(code)) out.error('regions.coefficients', fr.config.departmentInvalid('regions.coefficients', code));
    if (!(value > 0)) out.error('regions.coefficients', fr.config.coefficientInvalid(code));
  }
  for (const code of client.regions.serviceArea) {
    if (!isDepartmentCode(code)) out.error('regions.serviceArea', fr.config.departmentInvalid('regions.serviceArea', code));
  }

  checkGrid(client.grid, 'grid', out);
  checkAids(client.aids, 'aids', today, out);

  if (client.market) for (const issue of marketDataIssues(client.market)) out.error(issue.path, issue.message);
  if (TRADE_FAMILY[client.trade] === 'immobilier') {
    if (!client.market) out.error('market', fr.config.marketMissing);
    if (!client.legal.honorairesUrl) out.error('legal.honorairesUrl', fr.config.honorairesMissing);
  }

  if (!template) return;
  if (client.trade !== template.id) out.error('trade', fr.config.tradeMismatch(client.trade, template.id));
  if (client.templateVersion !== template.version) {
    out.warning('templateVersion', fr.config.templateVersionMismatch(client.templateVersion, template.version));
  }

  const ruleIds = new Set(template.vatRules.map((rule) => rule.id));
  client.vatOverrides?.forEach((override, index) => {
    if (!ruleIds.has(override.ruleId)) out.error(`vatOverrides[${index}]`, fr.config.vatOverrideUnknown(override.ruleId));
  });

  const optionIds = new Set<string>();
  for (const field of Object.values(template.fields)) {
    for (const option of field.options ?? []) {
      optionIds.add(option.id);
      optionIds.add(`${field.id}.${option.id}`);
    }
  }
  client.options.forEach((option, index) => {
    if (!optionIds.has(option.id)) out.error(`options[${index}]`, fr.config.optionOverrideUnknown(option.id));
  });

  const module = getTradeModule(template.pricingModule);
  const merged = { ...template.defaultGrid, ...client.grid };
  for (const key of module?.requiredGridKeys ?? []) {
    if (!Object.prototype.hasOwnProperty.call(merged, key)) out.error(`grid.${key}`, fr.config.gridKeyRequired(key));
  }
  const prefixes = module?.optionalGridKeyPrefixes ?? [];
  for (const key of Object.keys(client.grid)) {
    const known = Object.prototype.hasOwnProperty.call(template.defaultGrid, key) || prefixes.some((prefix) => key.startsWith(prefix));
    if (!known) out.warning(`grid.${key}`, fr.config.gridKeyUnknown(key));
  }
}

/**
 * Valide une config cliente : schéma, puis contrôles croisés.
 * Avec `template`, vérifie aussi ce qui dépend du métier (règles de TVA et options visées, clés de grille).
 */
export function validateClientConfig(
  data: unknown,
  opts: ValidateOptions & { template?: TradeTemplate } = {},
): ValidationResult<ClientConfig> {
  const parsed = v.safeParse(ClientConfigSchema, data);
  if (!parsed.success) return { ok: false, issues: schemaIssues(parsed.issues) };
  const client: ClientConfig = parsed.output;
  const out = new Issues();
  crossCheckClient(client, opts.template, resolveToday(opts.today), out);
  return out.result(client);
}

/** JSON Schema (draft 2020-12) de `ClientConfig`, pour l'agent de génération de config. */
export function clientConfigJsonSchema(): Record<string, unknown> {
  const schema = toJsonSchema(ClientConfigSchema, { errorMode: 'throw', target: 'draft-2020-12' }) as Record<string, unknown>;
  const { $schema, ...rest } = schema;
  return {
    $schema: $schema ?? 'https://json-schema.org/draft/2020-12/schema',
    title: 'ClientConfig',
    description:
      "Configuration d'un client de l'Estimateur 3D (moteur v2). Générée depuis packages/core/src/config-schema.ts : ne pas modifier à la main.",
    ...rest,
  };
}
