/**
 * Pure view logic of the estimator: where the journey starts, which step is the contact step,
 * and which blocks the result panel shows. No DOM here, so that it can be tested in Node.
 */
import {
  createJourneyState,
  formatEuro,
  parseShareHash,
  roundEuro,
  validateStep,
  visibleSteps,
} from '@e3d/core';
import type {
  ClientConfig,
  EnergyOutcome,
  EstimatorInput,
  FieldDef,
  JourneyState,
  Notice,
  PublicEstimate,
  SeparateItem,
  StepDef,
  TradeTemplate,
} from '@e3d/core';
import { ui } from './strings';

/**
 * Amount of the detail of an estimate (lines and totals), to the euro: an estimate is a range, the
 * cents of the engine would be a false precision. Display only: the computed amounts keep their cents.
 */
export function formatDetailEuro(amount: number): string {
  // `|| 0`: no « -0 € » for a small negative amount.
  return formatEuro(roundEuro(amount) || 0);
}

/** A row of the detail to the euro, HT + VAT = TTC as shown: the VAT takes the rounding difference. */
export function detailRow(amounts: { ht: number; ttc: number }): { ht: number; vat: number; ttc: number } {
  const ht = roundEuro(amounts.ht) || 0;
  const ttc = roundEuro(amounts.ttc) || 0;
  return { ht, vat: ttc - ht, ttc };
}

/**
 * Totals of the detail to the euro: HT and TTC rounded, the VAT of each rate rounded, the rounding
 * difference given to the largest one, so that HT + every VAT = TTC as shown.
 */
export function detailTotals(totals: Pick<PublicEstimate['totals'], 'ht' | 'ttc' | 'byVatRate'>): {
  ht: number;
  ttc: number;
  byVatRate: { rate: number; vat: number }[];
} {
  const { ht, vat, ttc } = detailRow(totals);
  const byVatRate = totals.byVatRate.map((entry) => ({ rate: entry.rate, vat: roundEuro(entry.vat) || 0 }));
  const largest = byVatRate.reduce<{ rate: number; vat: number } | undefined>((best, entry) => (!best || Math.abs(entry.vat) > Math.abs(best.vat) ? entry : best), undefined);
  if (largest) largest.vat += vat - byVatRate.reduce((sum, entry) => sum + entry.vat, 0);
  return { ht, ttc, byVatRate };
}

/** First field of type `contact` in a step, or null. */
export function contactFieldOf(template: TradeTemplate, step: StepDef | undefined): FieldDef | null {
  for (const id of step?.fields ?? []) {
    const field = template.fields[id];
    if (field?.type === 'contact') return field;
  }
  return null;
}

/** The step that carries the contact form: the result is shown from there on. */
export function isContactStep(template: TradeTemplate, step: StepDef | undefined): boolean {
  return contactFieldOf(template, step) !== null;
}

/** Index of the first step, before `limit`, whose visible fields are not all valid ; -1 when none. */
export function firstInvalidStepIndex(
  template: TradeTemplate,
  client: ClientConfig,
  input: EstimatorInput,
  limit: number,
): number {
  const steps = visibleSteps(template, input);
  for (let index = 0; index < Math.min(limit, steps.length); index += 1) {
    const step = steps[index];
    if (!step || isContactStep(template, step)) continue;
    if (!validateStep(template, step.id, input, client).valid) return index;
  }
  return -1;
}

export interface InitialJourney {
  journey: JourneyState;
  /** True when the journey was restored from a valid share link. */
  shared: boolean;
}

/**
 * Starting point of the journey. A valid share link (`#e=…`) restores the configuration:
 * the visitor lands on the result when every step before the contact form is complete,
 * otherwise on the first step, with the shared answers already filled in.
 * An invalid or tampered link is ignored as a whole: the journey starts from the defaults.
 */
export function initialJourney(template: TradeTemplate, client: ClientConfig, hash: unknown): InitialJourney {
  const shared = parseShareHash(template, hash, client);
  if (!shared.ok) return { journey: createJourneyState(template, client), shared: false };

  const journey = createJourneyState(template, client, shared.input);
  const steps = visibleSteps(template, journey.input);
  const contactIndex = steps.findIndex((step) => isContactStep(template, step));
  const last = contactIndex >= 0 ? contactIndex : steps.length - 1;
  const invalid = firstInvalidStepIndex(template, client, journey.input, last + (contactIndex >= 0 ? 0 : 1));
  const reached = invalid >= 0 ? invalid : last;
  const completedSteps = steps.slice(0, reached).map((step) => step.id);
  const landing = invalid >= 0 ? steps[0] : steps[last];
  return { journey: { ...journey, stepId: landing?.id ?? journey.stepId, completedSteps }, shared: true };
}

export type ResultSection =
  | { kind: 'price-range' }
  | { kind: 'breakdown'; vatNotices: Notice[] }
  | { kind: 'offers' }
  | { kind: 'urbanism'; notices: Notice[] }
  | { kind: 'separate'; items: SeparateItem[] }
  | { kind: 'notices'; notices: Notice[] }
  | { kind: 'lead-time'; text: string }
  | { kind: 'booking'; url: string }
  | { kind: 'sizing'; energy: EnergyOutcome }
  | { kind: 'aids'; energy: EnergyOutcome }
  | { kind: 'savings'; energy: EnergyOutcome }
  | { kind: 'valuation-market' }
  | { kind: 'valuation-adjustments' }
  | { kind: 'valuation-visit' };

/** Notices about amounts: meaningless when the client hides its prices. */
const PRICE_NOTICE_CODES = new Set(['unpriced-items', 'quote-only', 'minimum-billing']);
/** The engine notice duplicates the mandatory legal mention, which is always displayed in full. */
const INDICATIVE_NOTICE_CODE = 'estimation-indicative';

/**
 * Blocks of the result panel, in the order of `template.outputs`.
 *
 * Whatever the template declares, nothing the visitor must be told is dropped: a notice or a
 * separate item whose block is missing from `outputs` is appended at the end. A block with
 * nothing to show is left out. With `flags.hidePrice`, no amount of any kind is displayed.
 */
export function resultSections(
  template: Pick<TradeTemplate, 'outputs'>,
  client: Pick<ClientConfig, 'flags' | 'booking'>,
  estimate: PublicEstimate,
): ResultSection[] {
  const hidePrice = client.flags.hidePrice;
  const quoteOnly = estimate.status === 'quote-only';
  const visible = estimate.notices.filter(
    (notice) => notice.code !== INDICATIVE_NOTICE_CODE && !(hidePrice && (notice.kind === 'vat' || PRICE_NOTICE_CODES.has(notice.code))),
  );
  let urbanism = visible.filter((notice) => notice.kind === 'urbanism');
  let vat = visible.filter((notice) => notice.kind === 'vat');
  let other = visible.filter((notice) => notice.kind !== 'urbanism' && notice.kind !== 'vat');
  let separate = hidePrice ? [] : [...estimate.separate];

  const sections: ResultSection[] = [];
  const seen = new Set<string>();
  for (const block of template.outputs) {
    if (seen.has(block)) continue;
    seen.add(block);
    switch (block) {
      case 'price-range':
        if (!hidePrice) sections.push({ kind: 'price-range' });
        break;
      case 'breakdown':
        if (!hidePrice && !quoteOnly && estimate.lines.length > 0) {
          sections.push({ kind: 'breakdown', vatNotices: vat });
          vat = [];
        }
        break;
      case 'offers':
        if (!hidePrice) sections.push({ kind: 'offers' });
        break;
      case 'urbanism':
        if (urbanism.length > 0) sections.push({ kind: 'urbanism', notices: urbanism });
        urbanism = [];
        break;
      case 'taxe-amenagement': {
        const items = separate.filter((item) => item.kind === 'taxe-amenagement');
        if (items.length > 0) sections.push({ kind: 'separate', items });
        separate = separate.filter((item) => item.kind !== 'taxe-amenagement');
        break;
      }
      case 'notices':
        if (other.length > 0) sections.push({ kind: 'notices', notices: other });
        other = [];
        break;
      case 'lead-time':
        if (estimate.leadTime) sections.push({ kind: 'lead-time', text: estimate.leadTime.text });
        break;
      case 'booking':
        if (client.booking) sections.push({ kind: 'booking', url: client.booking.url });
        break;
      case 'sizing':
        if (estimate.energy && (estimate.energy.sizing || estimate.energy.sizingNote)) sections.push({ kind: 'sizing', energy: estimate.energy });
        break;
      case 'aids':
        // Aid amounts and the net cost are amounts: never shown when the client hides its prices.
        if (!hidePrice && estimate.energy && (estimate.energy.aids.length > 0 || estimate.energy.aidNotes.length > 0)) {
          sections.push({ kind: 'aids', energy: estimate.energy });
        }
        break;
      case 'savings':
        if (!hidePrice && estimate.energy && (estimate.energy.savings || estimate.energy.savingsNote)) sections.push({ kind: 'savings', energy: estimate.energy });
        break;
      // Immobilier: sales of the sector and step-by-step calculation (amounts), then the visit offer.
      case 'valuation-market':
        if (!hidePrice && estimate.valuation?.market) sections.push({ kind: 'valuation-market' });
        break;
      case 'valuation-adjustments':
        if (!hidePrice && estimate.valuation?.outcome === 'value') sections.push({ kind: 'valuation-adjustments' });
        break;
      case 'valuation-visit':
        if (estimate.valuation) sections.push({ kind: 'valuation-visit' });
        break;
      default:
        // Unknown block: nothing to render. The build reports it.
        break;
    }
  }

  if (separate.length > 0) sections.push({ kind: 'separate', items: separate });
  const leftovers = [...urbanism, ...vat, ...other];
  if (leftovers.length > 0) sections.push({ kind: 'notices', notices: leftovers });
  return sections;
}

/** Block ids of `template.outputs` this interface knows how to render. */
export const KNOWN_RESULT_BLOCKS: readonly string[] = [
  'price-range',
  'breakdown',
  'offers',
  'urbanism',
  'taxe-amenagement',
  'notices',
  'lead-time',
  'booking',
  'sizing',
  'aids',
  'savings',
  'valuation-market',
  'valuation-adjustments',
  'valuation-visit',
];

/**
 * Texts that lead to the contact form. They promise an email only when the client sends a
 * confirmation to the prospect (`leads.confirmationToProspect`); otherwise the visitor is recontacted.
 */
export function contactTexts(client: Pick<ClientConfig, 'leads'>): { toContact: string; gatedText: string } {
  return client.leads.confirmationToProspect
    ? { toContact: ui.result.toContact, gatedText: ui.result.gatedText }
    : { toContact: ui.result.toContactNoEmail, gatedText: ui.result.gatedTextNoEmail };
}
