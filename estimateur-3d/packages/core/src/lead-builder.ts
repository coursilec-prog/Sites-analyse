/**
 * Construction d'un `Lead` conforme au contrat de `lead.ts`, côté navigateur.
 * Les coordonnées ne viennent que du champ `contact` ; elles ne passent jamais par l'état partagé.
 */
import type { EnergyOutcome } from './energy';
import { frEnergie } from './i18n/fr-energie';
import { computeEstimate } from './engine';
import type { Estimate } from './estimate';
import { fr } from './i18n/fr';
import { formatQuantity } from './i18n/format';
import type { ConsentProof, Lead, LeadEstimateSummary } from './lead';
import type { ClientConfig, EstimatorInput, FieldDef, FieldType, TradeTemplate } from './schema';
import { contactFromInput, scoreLead } from './scoring';
import { normalizeInput, optionLabel, validateContact, visibleFields, visibleSteps } from './steps';
import type { ContactValue } from './steps';

export class LeadError extends Error {
  readonly code: 'first-name' | 'reach' | 'consent';
  constructor(code: 'first-name' | 'reach' | 'consent', message: string) {
    super(message);
    this.name = 'LeadError';
    this.code = code;
  }
}

function formatValue(field: FieldDef, value: unknown, client: ClientConfig): string {
  if (value === undefined || value === null || value === '') return fr.common.notProvided;
  switch (field.type) {
    case 'cards':
    case 'select':
    case 'color':
      return typeof value === 'string' ? optionLabel(field, value, client) : fr.common.notProvided;
    case 'cards-multi': {
      if (!Array.isArray(value) || value.length === 0) return fr.common.none;
      return value.map((item) => optionLabel(field, String(item), client)).join(fr.common.listSeparator);
    }
    case 'slider':
    case 'stepper':
      return typeof value === 'number' ? formatQuantity(value, field.unit ?? '') : fr.common.notProvided;
    case 'toggle':
      return value === true ? fr.common.yes : fr.common.no;
    case 'rooms':
    case 'lines':
      return Array.isArray(value) ? fr.common.items(value.length) : fr.common.notProvided;
    default:
      return typeof value === 'string' ? value : fr.common.notProvided;
  }
}

/**
 * Récapitulatif lisible « Champ : valeur », dans l'ordre du parcours, sans le champ contact.
 * `types` limite le récapitulatif à ces types de champs (par exemple les valeurs fermées, sans texte libre).
 */
export function buildLeadSummary(
  template: TradeTemplate,
  client: ClientConfig,
  input: EstimatorInput,
  options: { types?: readonly FieldType[] } = {},
): { label: string; value: string }[] {
  const normalized = normalizeInput(template, input);
  const summary: { label: string; value: string }[] = [];
  for (const step of visibleSteps(template, input)) {
    for (const field of visibleFields(template, step, input)) {
      if (field.type === 'contact') continue;
      if (options.types && !options.types.includes(field.type)) continue;
      const value = normalized[field.id];
      if (value === undefined && !field.required) continue;
      summary.push({ label: field.label, value: formatValue(field, value, client) });
    }
  }
  return summary;
}

/** Résumé d'estimation transmis dans le lead : ce que le visiteur a vu, sans le bloc interne. */
/** Puissance, aides, reste à charge et économies, en tête des avis du lead (métiers de l'énergie). */
function energySummary(energy: EnergyOutcome): string[] {
  const out: string[] = [];
  const { sizing } = energy;
  if (sizing) out.push(frEnergie.lead.sizing(sizing.label, sizing.value, sizing.low, sizing.high, sizing.unit));
  if (energy.aids.length > 0) {
    out.push(frEnergie.lead.aids(energy.aidsScheduleDate, energy.aids.map((aid) => frEnergie.lead.aidPart(aid.label, aid.amount, aid.status))));
  }
  if (energy.netCost) out.push(frEnergie.lead.netCost(energy.netCost.low, energy.netCost.high));
  if (energy.savings) out.push(frEnergie.lead.savings(energy.savings.low, energy.savings.high));
  return out;
}

export function summarizeEstimate(estimate: Estimate): LeadEstimateSummary {
  const notices = estimate.notices.map((notice) =>
    notice.title ? fr.lead.noticeWithTitle(notice.title, notice.text) : notice.text,
  );
  for (const item of estimate.separate) {
    if (item.amount !== null) notices.push(fr.lead.separateItem(item.label, item.amount));
  }
  if (estimate.energy) notices.unshift(...energySummary(estimate.energy));
  const valuation = estimate.valuation;
  return {
    currency: 'EUR',
    lowTTC: estimate.range.lowTTC,
    centralTTC: estimate.range.centralTTC,
    highTTC: estimate.range.highTTC,
    lines: estimate.lines.map((line) => ({ label: line.label, totalTTC: line.totalTTC, vatRate: line.vatRate })),
    notices,
    ...(valuation?.market && valuation.sector && valuation.perSqm && valuation.confidence
      ? {
          valuation: {
            propertyType: valuation.propertyType,
            surface: valuation.surface,
            sector: valuation.sector.label,
            sales: valuation.market.sales,
            period: valuation.market.period,
            perSqm: valuation.perSqm,
            confidence: valuation.confidence,
            adjustments: valuation.adjustments.map((adjustment) => ({ label: adjustment.label, effect: adjustment.effect })),
          },
        }
      : {}),
  };
}

export interface BuildLeadArgs {
  template: TradeTemplate;
  client: ClientConfig;
  /** Saisie complète du parcours (le champ `contact` y est lu si `contact` n'est pas fourni). */
  input: EstimatorInput;
  /** Estimation déjà calculée ; recalculée si absente. */
  estimate?: Estimate | null;
  contact?: ContactValue;
  /** Preuves de consentement : texte exact affiché, version, horodatage. `recontact` doit être accordé. */
  consents: { recontact: ConsentProof; phone?: ConsentProof; newsletter?: ConsentProof };
  source?: { utm?: Record<string, string>; referrer?: string; page?: string; embed?: boolean };
  /** Horodatage de création (tests). Défaut : maintenant. */
  now?: Date;
}

function trimmed(value: string | undefined): string | undefined {
  const text = value?.trim();
  return text ? text : undefined;
}

export function buildLead(args: BuildLeadArgs): Lead {
  const { template, client, input } = args;
  const contact = args.contact ?? contactFromInput(template, input);
  const errors = validateContact(contact);
  if (!contact || errors.firstName) throw new LeadError('first-name', fr.lead.errors.firstName);
  if (errors.reach || errors.email || errors.phone) {
    throw new LeadError('reach', errors.email ?? errors.phone ?? fr.lead.errors.reach);
  }
  if (!args.consents.recontact.granted) throw new LeadError('consent', fr.lead.errors.consent);

  const now = args.now ?? new Date();
  const estimate = args.estimate === undefined ? computeEstimate(template, client, input, { today: now }) : args.estimate;
  const inputs = normalizeInput(template, input);
  const warnings: string[] = estimate ? [...estimate.internal.warnings] : [];

  let estimateSummary: LeadEstimateSummary | null = null;
  if (client.flags.hidePrice) warnings.push(fr.lead.estimateHidden);
  else if (estimate?.status === 'quote-only') warnings.push(estimate.valuation ? fr.lead.visitNeeded : fr.lead.quoteOnly);
  else if (estimate) estimateSummary = summarizeEstimate(estimate);

  const region = estimate?.region;
  if (region?.inServiceArea === false && region.department && client.regions.outOfArea === 'flag-lead') {
    warnings.unshift(fr.lead.outOfArea(region.department));
  }

  const lastName = trimmed(contact.lastName);
  const email = trimmed(contact.email);
  const phone = trimmed(contact.phone);
  const message = trimmed(contact.message);
  const source = args.source ?? {};

  return {
    schemaVersion: 2,
    formVersion: `${template.id}@${template.version}`,
    clientId: client.clientId,
    trade: template.id,
    createdAt: now.toISOString(),
    identity: { firstName: contact.firstName.trim(), ...(lastName ? { lastName } : {}) },
    contact: { ...(email ? { email } : {}), ...(phone ? { phone } : {}), ...(message ? { message } : {}) },
    project: {
      ...(region?.postcode ? { postcode: region.postcode } : {}),
      ...(region?.department ? { department: region.department } : {}),
      ...(region && region.inServiceArea !== null ? { inServiceArea: region.inServiceArea } : {}),
      inputs,
      summary: buildLeadSummary(template, client, input),
    },
    estimate: estimateSummary,
    consents: {
      recontact: args.consents.recontact,
      ...(args.consents.phone ? { phone: args.consents.phone } : {}),
      ...(args.consents.newsletter ? { newsletter: args.consents.newsletter } : {}),
    },
    source: {
      ...(source.utm && Object.keys(source.utm).length > 0 ? { utm: source.utm } : {}),
      ...(source.referrer ? { referrer: source.referrer } : {}),
      ...(source.page ? { page: source.page } : {}),
      embed: source.embed ?? false,
    },
    score: scoreLead({ template, client, input, estimate: estimate ?? null, contact }),
    warnings,
  };
}
