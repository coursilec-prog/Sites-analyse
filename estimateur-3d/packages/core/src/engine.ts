/**
 * Moteur de prix : `computeEstimate(template, client, input) -> Estimate`.
 * Synchrone et pur (hors date du jour, injectable). Les formules vivent dans `trades/<métier>.ts` ;
 * ce fichier applique ce qui est commun : grille fusionnée, coefficient régional, TVA par ligne,
 * minimum de facturation, totaux, arrondi à la centaine en TTC, fourchette, notices.
 */
import type {
  Amounts,
  DerivedQuantity,
  Estimate,
  EstimateLine,
  EstimateRange,
  EstimateStatus,
  EstimateTotals,
  LineCategory,
  Notice,
  NoticeKind,
  PropertyValuation,
  VatBreakdown,
} from './estimate';
import { LINE_CATEGORIES } from './estimate';
import { createGridReader, mergeGrid } from './grid';
import type { EnergyDraft, EnergyOutcome } from './energy';
import type { GridReader } from './grid';
import { fr } from './i18n/fr';
import { resolveToday } from './i18n/format';
import { roundCents, roundToHundred } from './money';
import { resolveRegion } from './regions';
import type { RegionResolution } from './regions';
import type { ClientConfig, EstimatorInput, ISODate, LegalFlag, PriceGrid, TradeTemplate, VatRate } from './schema';
import { getField, normalizeInput, optionLabel, validateField } from './steps';
import { getTradeModule } from './trades/index';
import type { DraftLine, TradeContext, TradeModule } from './trades/types';
import { resolveVat } from './vat';
import type { VatResolution } from './vat';

/** (J) Fourchette par défaut du brief : −5 % / +15 %, ancrée sur le prix calculé. */
export const DEFAULT_RANGE: ClientConfig['range'] = { low: -0.05, high: 0.15 };

export class EstimateError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'EstimateError';
  }
}

export interface ComputeOptions {
  /** Date de référence (tests, date de dépôt). Défaut : date du jour. */
  today?: ISODate | Date;
  /** Module de prix à utiliser à la place de celui du registre (tests). */
  module?: TradeModule;
}

const mergedGridCache = new WeakMap<PriceGrid, WeakMap<PriceGrid, PriceGrid>>();

/** Grille effective d'un client : `client.grid` sur `template.defaultGrid`, clé par clé (mise en cache). */
export function resolveGrid(template: Pick<TradeTemplate, 'defaultGrid'>, client: Pick<ClientConfig, 'grid'>): PriceGrid {
  const clientGrid = client.grid ?? {};
  let byClient = mergedGridCache.get(template.defaultGrid);
  if (!byClient) {
    byClient = new WeakMap();
    mergedGridCache.set(template.defaultGrid, byClient);
  }
  let merged = byClient.get(clientGrid);
  if (!merged) {
    merged = mergeGrid(template.defaultGrid, clientGrid);
    byClient.set(clientGrid, merged);
  }
  return merged;
}

function postcodeOf(template: TradeTemplate, input: EstimatorInput): unknown {
  for (const field of Object.values(template.fields)) {
    if (field.type === 'postcode') return input[field.id];
  }
  return undefined;
}

function createContext(
  template: TradeTemplate,
  client: ClientConfig,
  input: EstimatorInput,
  grid: GridReader,
  region: RegionResolution,
  today: ISODate,
  usedHourlyRate: { value: number | null },
): TradeContext {
  function readOption(fieldId: string): string | undefined {
    const value = input[fieldId];
    if (value === undefined) return undefined;
    const field = getField(template, fieldId);
    if (typeof value !== 'string' || validateField(field, value, client) !== null) {
      throw new EstimateError(fr.errors.inputInvalid(fieldId));
    }
    return value;
  }
  function readNumber(fieldId: string): number | undefined {
    const value = input[fieldId];
    if (value === undefined) return undefined;
    const field = getField(template, fieldId);
    if (typeof value !== 'number' || validateField({ ...field, step: undefined }, value, client) !== null) {
      throw new EstimateError(fr.errors.inputInvalid(fieldId));
    }
    return value;
  }
  function required<T>(fieldId: string, value: T | undefined): T {
    if (value === undefined) throw new EstimateError(fr.errors.inputMissing(fieldId));
    return value;
  }

  return {
    template,
    client,
    input,
    grid,
    region,
    today,
    hourlyRate(gridKey) {
      const gridRate = grid.price(gridKey);
      const rate = region.hourlyRate ?? gridRate;
      usedHourlyRate.value = rate;
      return rate;
    },
    laborFactor(gridKey) {
      const gridRate = grid.price(gridKey);
      if (region.hourlyRate === null || gridRate <= 0) return 1;
      usedHourlyRate.value = region.hourlyRate;
      return region.hourlyRate / gridRate;
    },
    option: (fieldId) => required(fieldId, readOption(fieldId)),
    optionOr: (fieldId, fallback) => readOption(fieldId) ?? fallback,
    options(fieldId) {
      const value = input[fieldId];
      if (value === undefined) return [];
      const field = getField(template, fieldId);
      if (!Array.isArray(value) || validateField(field, value, client) !== null) {
        throw new EstimateError(fr.errors.inputInvalid(fieldId));
      }
      return value as string[];
    },
    number: (fieldId) => required(fieldId, readNumber(fieldId)),
    numberOr: (fieldId, fallback) => readNumber(fieldId) ?? fallback,
    flag(fieldId) {
      const value = input[fieldId];
      if (value === undefined) return undefined;
      if (typeof value !== 'boolean') throw new EstimateError(fr.errors.inputInvalid(fieldId));
      return value;
    },
    label: (fieldId, optionId) => optionLabel(getField(template, fieldId), optionId, client),
  };
}

function emptyAmounts(): Amounts {
  return { ht: 0, vat: 0, ttc: 0 };
}

function computeTotals(lines: readonly EstimateLine[]): EstimateTotals {
  const byCategory = Object.fromEntries(LINE_CATEGORIES.map((category) => [category, emptyAmounts()])) as Record<
    LineCategory,
    Amounts
  >;
  const byRate = new Map<VatRate, VatBreakdown>();
  let ht = 0;
  let vat = 0;
  for (const line of lines) {
    ht += line.totalHT;
    vat += line.totalVAT;
    const category = byCategory[line.category];
    category.ht += line.totalHT;
    category.vat += line.totalVAT;
    const rate = byRate.get(line.vatRate) ?? { rate: line.vatRate, baseHT: 0, vat: 0, ttc: 0 };
    rate.baseHT += line.totalHT;
    rate.vat += line.totalVAT;
    byRate.set(line.vatRate, rate);
  }
  for (const amounts of Object.values(byCategory)) {
    amounts.ht = roundCents(amounts.ht);
    amounts.vat = roundCents(amounts.vat);
    amounts.ttc = roundCents(amounts.ht + amounts.vat);
  }
  const byVatRate = [...byRate.values()]
    .filter((entry) => entry.baseHT !== 0)
    .map((entry) => {
      const baseHT = roundCents(entry.baseHT);
      const vatAmount = roundCents(entry.vat);
      return { rate: entry.rate, baseHT, vat: vatAmount, ttc: roundCents(baseHT + vatAmount) };
    })
    .sort((a, b) => a.rate - b.rate);
  const totalHT = roundCents(ht);
  const totalVAT = roundCents(vat);
  return { ht: totalHT, vat: totalVAT, ttc: roundCents(totalHT + totalVAT), byCategory, byVatRate };
}

/** Fourchette TTC arrondie à la centaine, ancrée sur le total calculé (non arrondi). */
export function computeRange(totalTTC: number, range: ClientConfig['range'] = DEFAULT_RANGE): EstimateRange {
  const lowPct = Math.min(0, range.low);
  const highPct = Math.max(0, range.high);
  if (totalTTC <= 0) return { lowTTC: 0, centralTTC: 0, highTTC: 0, lowPct, highPct };
  const centralTTC = Math.max(100, roundToHundred(totalTTC));
  const lowTTC = Math.min(centralTTC, Math.max(0, roundToHundred(totalTTC * (1 + lowPct))));
  const highTTC = Math.max(centralTTC, roundToHundred(totalTTC * (1 + highPct)));
  return { lowTTC, centralTTC, highTTC, lowPct, highPct };
}

/** Immobilier : fourchette de valeur (déjà arrondie au millier d'euros), sans TVA. */
export function valuationRange(valuation: PropertyValuation): EstimateRange {
  const value = valuation.value;
  if (!value || value.central <= 0) return { lowTTC: 0, centralTTC: 0, highTTC: 0, lowPct: 0, highPct: 0 };
  const pct = (amount: number): number => Math.round((amount / value.central - 1) * 1000) / 1000;
  return { lowTTC: value.low, centralTTC: value.central, highTTC: value.high, lowPct: pct(value.low), highPct: pct(value.high) };
}

const NOTICE_ORDER: Record<NoticeKind, number> = { urbanism: 0, vat: 1, legal: 2, info: 3 };

/** Bloc énergie de l'estimation : le module de la famille Énergie le complète (voir `TradeModule.energy`). */
function finalizeEnergyOf(module: TradeModule, draft: EnergyDraft, range: EstimateRange, status: EstimateStatus): EnergyOutcome {
  if (!module.energy) throw new Error(`Module « ${module.id} » : bloc énergie sans \`energy\` pour le compléter.`);
  return module.energy.finalize(draft, range, status);
}

export function computeEstimate(
  template: TradeTemplate,
  client: ClientConfig,
  input: EstimatorInput,
  opts: ComputeOptions = {},
): Estimate {
  if (client.trade !== template.id) throw new EstimateError(fr.errors.tradeMismatch(client.trade, template.id));
  const module = opts.module ?? getTradeModule(template.pricingModule);
  if (!module) throw new EstimateError(fr.errors.unknownTrade(template.pricingModule));

  const today = resolveToday(opts.today);
  const grid = createGridReader(resolveGrid(template, client));
  const normalized = normalizeInput(template, input);
  const rawPostcode = postcodeOf(template, normalized);
  const region = resolveRegion(client.regions, rawPostcode);
  const usedHourlyRate: { value: number | null } = { value: null };
  const ctx = createContext(template, client, normalized, grid, region, today, usedHourlyRate);
  const result = module.compute(ctx);

  const vatCache = new Map<string, VatResolution>();
  const vatFor = (ruleId: string): VatResolution => {
    let resolution = vatCache.get(ruleId);
    if (!resolution) {
      resolution = resolveVat(template, client, ruleId, normalized);
      vatCache.set(ruleId, resolution);
    }
    return resolution;
  };

  const finalize = (draft: DraftLine, coefficient: number): EstimateLine => {
    const vat = vatFor(draft.vatRuleId);
    const unitPriceHT = roundCents(draft.unitPriceHT * coefficient);
    const totalHT = roundCents(unitPriceHT * draft.quantity);
    const totalVAT = roundCents(totalHT * vat.rate);
    return {
      id: draft.id,
      label: draft.label,
      category: draft.category,
      quantity: draft.quantity,
      unit: draft.unit,
      unitPriceHT,
      totalHT,
      vatRate: vat.rate,
      vatRuleId: vat.ruleId,
      totalVAT,
      totalTTC: roundCents(totalHT + totalVAT),
      gridKeys: [...draft.gridKeys],
      calibrated: grid.areCalibrated(draft.gridKeys),
      unpriced: draft.unitPriceHT === 0,
      ...(draft.detail ? { detail: draft.detail } : {}),
    };
  };

  const valuation = result.valuation;
  if (valuation && result.lines.length > 0) throw new EstimateError(fr.errors.valuationWithLines(template.id));
  const lines = result.lines.map((draft) => finalize(draft, region.coefficient));
  const unpricedMain = result.lines.some((draft) => draft.main === true && draft.unitPriceHT === 0);
  const unpricedLines = lines.filter((line) => line.unpriced);
  const status: EstimateStatus = valuation
    ? valuation.outcome === 'value'
      ? 'priced'
      : 'quote-only'
    : unpricedMain
      ? 'quote-only'
      : unpricedLines.length > 0
        ? 'partial'
        : 'priced';

  const internalWarnings: string[] = [...(result.internalWarnings ?? [])];
  const notices: Notice[] = [...(result.notices ?? [])];

  // Minimum de facturation : comparé au total HT, coefficient régional inclus.
  let minimumBillingTopUpHT = 0;
  if (result.minimumBilling && status !== 'quote-only' && lines.length > 0) {
    const minimum = grid.price(result.minimumBilling.gridKey);
    const currentHT = roundCents(lines.reduce((sum, line) => sum + line.totalHT, 0));
    if (minimum > 0 && currentHT < minimum) {
      minimumBillingTopUpHT = roundCents(minimum - currentHT);
      lines.push(
        finalize(
          {
            id: 'minimum-facturation',
            label: fr.lines.minimumBilling,
            category: 'labor',
            quantity: 1,
            unit: fr.units.flatFee,
            unitPriceHT: minimumBillingTopUpHT,
            gridKeys: [result.minimumBilling.gridKey],
            vatRuleId: result.minimumBilling.vatRuleId,
          },
          1,
        ),
      );
      notices.push({ kind: 'info', code: 'minimum-billing', severity: 'info', text: fr.notices.minimumBilling(minimum) });
      internalWarnings.push(fr.internal.minimumBilling(minimumBillingTopUpHT));
    }
  }

  const totals = computeTotals(lines);
  const range = valuation ? valuationRange(valuation) : computeRange(totals.ttc, client.range ?? DEFAULT_RANGE);

  // TVA retenue : une notice par règle réellement appliquée à une ligne chiffrée. Un module peut la
  // détailler (notice `vat-<règle>`) : un seul paragraphe, le taux retenu d'abord, puis son détail.
  const appliedRules = new Set(lines.filter((line) => !line.unpriced).map((line) => line.vatRuleId));
  let missingVatInfo = false;
  const vatOverrides: Estimate['internal']['vatOverrides'] = [];
  for (const ruleId of appliedRules) {
    const resolution = vatFor(ruleId);
    const code = `vat-${ruleId}`;
    const index = notices.findIndex((notice) => notice.code === code);
    const detailed = notices[index];
    const text = fr.notices.vatApplied(resolution.rate, resolution.label, detailed?.text);
    if (detailed) notices[index] = { ...detailed, kind: 'vat', text };
    else notices.push({ kind: 'vat', code, severity: 'info', text });
    if (resolution.conditionMet === false && resolution.missingFields.length > 0) missingVatInfo = true;
    if (resolution.overridden) {
      const note = resolution.overrideNote ?? '';
      vatOverrides.push({ ruleId, rate: resolution.rate, note });
      internalWarnings.push(fr.internal.vatOverride(ruleId, resolution.rate, note));
    }
  }
  // « Le taux définitif figure sur le devis » : une fois, à la fin du dernier paragraphe de taux.
  const lastVat = notices.map((notice) => notice.kind === 'vat' && appliedRules.has(notice.code.slice(4))).lastIndexOf(true);
  if (lastVat >= 0) notices[lastVat] = { ...notices[lastVat]!, text: `${notices[lastVat]!.text} ${fr.notices.vatFinal}` };
  if (missingVatInfo) {
    notices.push({ kind: 'vat', code: 'vat-missing-info', severity: 'warning', text: fr.notices.vatMissingInfo });
  }

  if (status === 'quote-only' && !valuation) {
    notices.push({ kind: 'info', code: 'quote-only', severity: 'warning', text: fr.notices.quoteOnly });
    internalWarnings.push(fr.internal.quoteOnly);
  }
  if (unpricedLines.length > 0) {
    notices.push({
      kind: 'info',
      code: 'unpriced-items',
      severity: 'warning',
      text: fr.notices.unpriced(unpricedLines.map((line) => line.label)),
    });
    for (const line of unpricedLines) internalWarnings.push(fr.internal.unpricedLine(line.label, line.gridKeys));
  }

  // Zone desservie et coefficient régional.
  if (typeof rawPostcode === 'string' && rawPostcode !== '' && region.department === null) {
    internalWarnings.push(fr.internal.unknownDepartment(rawPostcode));
  }
  if (region.department !== null) {
    if (region.inServiceArea === false) {
      notices.push({ kind: 'info', code: 'out-of-area', severity: 'warning', text: fr.notices.outOfArea });
      internalWarnings.push(fr.internal.outOfArea(region.department));
    }
    // En mode `department`, l'absence de coefficient vaut 1 : rien à signaler.
    if (region.usesDefault && region.mode === 'hourly-rate') {
      internalWarnings.push(fr.internal.noHourlyRate(region.department));
    }
  }

  if (client.templateVersion !== template.version) {
    internalWarnings.push(fr.internal.templateVersionMismatch(client.templateVersion, template.version));
  }

  notices.push({
    kind: 'legal',
    code: 'estimation-indicative',
    severity: 'info',
    text: valuation ? fr.notices.indicativeValuation : fr.notices.indicative,
  });
  const orderedNotices = notices
    .map((notice, index) => ({ notice, index }))
    .sort((a, b) => NOTICE_ORDER[a.notice.kind] - NOTICE_ORDER[b.notice.kind] || a.index - b.index)
    .map((entry) => entry.notice);

  const uncalibratedKeys = grid.uncalibratedKeys();
  const zeroValuedKeys = grid.zeroValuedKeys();
  if (uncalibratedKeys.length > 0) internalWarnings.push(fr.internal.uncalibrated(uncalibratedKeys));
  if (zeroValuedKeys.length > 0) internalWarnings.push(fr.internal.zeroValued(zeroValuedKeys));

  const legalFlags = new Set<LegalFlag>(template.legalFlags);
  if (client.flags.credit.mode === 'none') legalFlags.delete('credit');
  if (client.flags.franceRenov) legalFlags.add('france-renov');
  for (const flag of result.extraLegalFlags ?? []) legalFlags.add(flag);

  const derived: Record<string, DerivedQuantity> = {};
  for (const quantity of result.derived ?? []) derived[quantity.id] = quantity;

  return {
    schemaVersion: 2,
    trade: template.id,
    templateVersion: template.version,
    clientId: client.clientId,
    computedAt: today,
    currency: 'EUR',
    status,
    lines,
    totals,
    range,
    separate: result.separate ?? [],
    notices: orderedNotices,
    derived,
    leadTime: result.leadTime ?? null,
    region: {
      postcode: region.postcode,
      department: region.department,
      inServiceArea: region.inServiceArea,
      mode: region.mode,
      coefficient: region.coefficient,
      hourlyRate: usedHourlyRate.value,
    },
    legalFlags: [...legalFlags],
    ...(result.energy ? { energy: finalizeEnergyOf(module, result.energy, range, status) } : {}),
    ...(valuation ? { valuation } : {}),
    internal: {
      usedGridKeys: grid.usedKeys(),
      uncalibratedKeys,
      zeroValuedKeys,
      warnings: internalWarnings,
      vatOverrides,
      rawTotalTTC: totals.ttc,
      minimumBillingTopUpHT,
    },
  };
}
