/**
 * Consent boxes of the contact form.
 *
 * Rules of the brief: separate boxes, never pre-ticked, no "partner" of any kind.
 * 1. `recontact`  : the company contacts the visitor again about the estimate.
 * 2. `phone`      : phone calls. Two wordings, chosen by the trade template:
 *    - opt-in (loi 2025-594, décret 2026-662, prior consent since 11/08/2026, consumers only):
 *      company name, purpose, one year at most, timestamped proof ;
 *    - explicit callback request, for trades flagged `demarchage-interdit` (energy renovation):
 *      phone canvassing is banned there, a call is only allowed in answer to an explicit request,
 *      within 5 working days. TO BE VALIDATED BY A LAWYER.
 *    Source read on 10/12/2026: CNIL, https://cnil.fr/fr/node/168599 (not rechecked on Légifrance).
 * 3. `newsletter` : optional.
 *
 * The wordings are drafts by the editor: the brief only describes them. Not legal advice.
 */
import type { ClientConfig, ConsentProof, Lead, TradeId, TradeTemplate } from '@e3d/core';
import { LegalConfigError, requireText } from './errors';
import { frenchTypography as fr } from './typography';

export type ConsentKind = 'recontact' | 'phone' | 'newsletter';

/** `opt-in`: consent to commercial calls. `callback-request`: explicit request to be called back. */
export type PhoneConsentMode = 'opt-in' | 'callback-request';

export type ConsentClient = Pick<ClientConfig, 'brand' | 'trade' | 'flags'>;
export type ConsentTemplate = Pick<TradeTemplate, 'legalFlags'>;

export interface ConsentRequest {
  kind: ConsentKind;
  /** Exact text of the box, typography included. */
  text: string;
  /** Stable identifier of the wording: `<kind>-<short hash of the text>`. */
  version: string;
  /** Always `false`: a consent box is never pre-ticked. */
  defaultChecked: false;
  /** `true` for `recontact` only: needed to send the request, never to see the result. */
  requiredToSubmit: boolean;
  /** Only for `phone`. */
  phoneMode?: PhoneConsentMode;
}

/** Ticked state of the boxes. A missing key means "not ticked". */
export type ConsentState = Partial<Record<ConsentKind, boolean>>;

/** Maximum validity of a phone opt-in, in months (brief: one year at most). */
export const PHONE_OPT_IN_MAX_MONTHS = 12;

/** Maximum delay to call back after an explicit request, in working days (to be validated by a lawyer). */
export const CALLBACK_MAX_WORKING_DAYS = 5;

/** Purpose of the calls, as written in the phone opt-in. */
const PROJECT_PHRASE: Record<TradeId, string> = {
  pergola: 'mon projet de pergola',
  carport: 'mon projet de carport',
  veranda: 'mon projet de véranda',
  cloture: 'mon projet de clôture ou de portail',
  terrasse: 'mon projet de terrasse',
  piscine: 'mon projet de piscine',
  extension: "mon projet d'extension",
  toiture: 'mon projet de toiture',
  menuiseries: 'mon projet de menuiseries',
  cuisine: 'mon projet de cuisine',
  'salle-de-bain': 'mon projet de salle de bain',
  pac: 'mon projet de pompe à chaleur',
  climatisation: 'mon projet de climatisation',
  photovoltaique: 'mon projet de panneaux photovoltaïques',
  immobilier: 'mon projet immobilier',
};

/** FNV-1a 32 bits over the UTF-8 bytes: an identifier, not a cryptographic proof. */
function shortHash(text: string): string {
  let hash = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(text.normalize('NFC'))) {
    hash ^= byte;
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/** Version identifier of a consent text: changes as soon as one character of the text changes. */
export function consentVersion(kind: ConsentKind, text: string): string {
  return `${kind}-${shortHash(text)}`;
}

/** Name shown to the visitor, with the legal name when it differs (identity of the caller). */
function callerIdentity(client: ConsentClient): string {
  const name = requireText(client.brand.name, 'brand.name');
  const legalName = client.brand.legalName.trim();
  return legalName === '' || legalName.toLowerCase() === name.toLowerCase() ? name : `${name} (${legalName})`;
}

/** Which wording the phone box takes for this trade. */
export function phoneConsentMode(template: ConsentTemplate): PhoneConsentMode {
  return template.legalFlags.includes('demarchage-interdit') ? 'callback-request' : 'opt-in';
}

function consentText(kind: ConsentKind, client: ConsentClient, template: ConsentTemplate | undefined): string {
  const name = requireText(client.brand.name, 'brand.name');
  switch (kind) {
    case 'recontact':
      return fr(`Je souhaite être recontacté(e) par ${name} au sujet de cette estimation.`);
    case 'newsletter':
      return fr(`J'accepte de recevoir par email les actualités et les offres envoyées par ${name}. Je peux me désinscrire à tout moment.`);
    case 'phone': {
      if (!template) {
        throw new LegalConfigError('The phone consent text depends on the trade template (`demarchage-interdit` flag): pass the template.');
      }
      if (phoneConsentMode(template) === 'callback-request') {
        return fr(`Je demande à être rappelé(e) par ${callerIdentity(client)} au sujet de ce projet.`);
      }
      return fr(
        `J'accepte d'être appelé(e) par ${callerIdentity(client)} au sujet de ${PROJECT_PHRASE[client.trade]}, ` +
          'pendant un an au plus à compter de ce jour. ' +
          'Je peux retirer mon accord à tout moment et obtenir la preuve de mon consentement sur simple demande.',
      );
    }
  }
}

function isOffered(kind: ConsentKind, client: ConsentClient): boolean {
  if (kind === 'phone') return client.flags.phoneOptIn;
  if (kind === 'newsletter') return client.flags.newsletterOptIn;
  return true;
}

function request(kind: ConsentKind, client: ConsentClient, template: ConsentTemplate | undefined): ConsentRequest {
  if (!isOffered(kind, client)) {
    throw new LegalConfigError(`The "${kind}" consent box is not offered by this client: no proof can exist for it.`);
  }
  const text = consentText(kind, client, template);
  return {
    kind,
    text,
    version: consentVersion(kind, text),
    defaultChecked: false,
    requiredToSubmit: kind === 'recontact',
    ...(kind === 'phone' && template ? { phoneMode: phoneConsentMode(template) } : {}),
  };
}

/**
 * Boxes to display, in order: `recontact` always, `phone` when `flags.phoneOptIn`,
 * `newsletter` when `flags.newsletterOptIn`. Each one is separate and unticked.
 */
export function consentRequests(template: ConsentTemplate, client: ConsentClient): ConsentRequest[] {
  const kinds: ConsentKind[] = ['recontact', 'phone', 'newsletter'];
  return kinds.filter((kind) => isOffered(kind, client)).map((kind) => request(kind, client, template));
}

/** Initial state of the form: nothing is ticked. */
export function initialConsentState(): Record<ConsentKind, false> {
  return { recontact: false, phone: false, newsletter: false };
}

function isoTimestamp(now: Date | string): string {
  const date = typeof now === 'string' ? new Date(now) : now;
  if (Number.isNaN(date.getTime())) throw new LegalConfigError('Invalid timestamp for the consent proof.');
  return date.toISOString();
}

/**
 * Proof of a choice: exact text displayed, version of that text, ISO 8601 timestamp.
 * A refusal is recorded too (`granted: false`).
 * `template` is mandatory for `phone`, whose wording depends on the trade.
 */
export function makeConsentProof(
  kind: ConsentKind,
  granted: boolean,
  client: ConsentClient,
  now: Date | string,
  template?: ConsentTemplate,
): ConsentProof {
  const { text, version } = request(kind, client, template);
  return { granted, text, version, at: isoTimestamp(now) };
}

/** Proofs of every box offered to the visitor, in the shape expected by `Lead.consents`. */
export function makeConsentProofs(
  state: ConsentState,
  client: ConsentClient,
  template: ConsentTemplate,
  now: Date | string,
): Lead['consents'] {
  const proof = (kind: ConsentKind) => makeConsentProof(kind, state[kind] === true, client, now, template);
  return {
    recontact: proof('recontact'),
    ...(isOffered('phone', client) ? { phone: proof('phone') } : {}),
    ...(isOffered('newsletter', client) ? { newsletter: proof('newsletter') } : {}),
  };
}

/** `true` when a received proof carries the exact text and version currently displayed for this client. */
export function verifyConsentProof(
  kind: ConsentKind,
  proof: ConsentProof,
  client: ConsentClient,
  template?: ConsentTemplate,
): boolean {
  if (!isOffered(kind, client)) return false;
  const expected = request(kind, client, template);
  return proof.text === expected.text && proof.version === expected.version && !Number.isNaN(Date.parse(proof.at));
}

/** A request can be sent only when the visitor asked to be contacted. Phone and newsletter are never required. */
export function canSubmitLead(state: ConsentState): boolean {
  return state.recontact === true;
}

/**
 * Whether the result may be displayed.
 * It depends on the client setting and on the request having been sent, and on nothing else:
 * the phone and newsletter boxes never condition the display of the result.
 */
export function canDisplayResult(
  client: Pick<ClientConfig, 'flags'>,
  progress: { leadSubmitted: boolean; consents?: ConsentState },
): boolean {
  return client.flags.showPriceBeforeContact || progress.leadSubmitted;
}
