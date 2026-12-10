/**
 * Server-side check of what the browser computed.
 *
 * The estimator build writes `e3d-estimator.json` next to the page: the public configuration of the
 * client and its trade template, exactly as the page uses them. The Function reads it through the
 * `ASSETS` binding (same deployment, so always the data of the page that sent the request), checks
 * the answers of the journey against it and recomputes estimate, score, summary and warnings with
 * `@e3d/core`. The values sent by the browser are only compared, to report a difference.
 */
import {
  buildLead,
  buildLeadSummary,
  buildShareHash,
  type ClientConfig,
  type EstimatorInput,
  type Lead,
  type LeadEstimateSummary,
  SHAREABLE_FIELD_TYPES,
  type TradeTemplate,
  validateJourney,
} from '@e3d/core';
import { type ConsentKind, verifyConsentProof } from '@e3d/legal';
import type { AssetsBinding } from './env';
import { CONSENT_LABELS, formatEuro, formatInteger, NBSP, PRIORITY_LABELS } from './format';

/** Path of the data file at the root of the built estimator. */
export const ESTIMATOR_DATA_PATH = '/e3d-estimator.json';
/** Version of the file format: written by the build, checked here. */
export const ESTIMATOR_DATA_FORMAT = 1;
export const ESTIMATOR_DATA_TIMEOUT_MS = 2000;

export interface EstimatorData {
  template: TradeTemplate;
  /** Public configuration of the client, as shipped in the page (no recipients, webhook or sheet). */
  client: ClientConfig;
}

/** What the confirmation to the prospect may contain: server data only, never a text typed by the visitor. */
export interface ProspectContent {
  /** Answers with closed values only (options, numbers, yes or no, postcode), labelled by the template. */
  summary: { label: string; value: string }[];
  estimate: LeadEstimateSummary | null;
  /** « Revoir mon estimation »: configured host, root path, hash re-encoded by `buildShareHash`. */
  estimatorUrl: string | null;
}

export interface ServerCheck {
  /** True when estimate, score, summary and warnings were recomputed by the Function. */
  recomputed: boolean;
  /** Lead to deliver: recomputed values, or the browser's ones when nothing could be recomputed. */
  lead: Lead;
  /** Notes for the business: differences with the browser, consent proofs, reason of a failure. */
  notes: string[];
  /** Null when nothing was recomputed: no confirmation is sent then. */
  prospect: ProspectContent | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Light shape check: the file was validated by the build; this only guards against a missing or foreign file. */
export function parseEstimatorData(value: unknown): EstimatorData | null {
  if (!isRecord(value) || value.format !== ESTIMATOR_DATA_FORMAT) return null;
  const { template, client } = value;
  if (!isRecord(template) || !isRecord(client)) return null;
  if (typeof template.id !== 'string' || template.id !== client.trade) return null;
  if (!isRecord(template.fields) || !Array.isArray(template.steps) || typeof client.clientId !== 'string') return null;
  return { template: template as unknown as TradeTemplate, client: client as unknown as ClientConfig };
}

/** Reads the data file of the deployment. Null when it is missing, unreadable or late. */
export async function loadEstimatorData(
  assets: AssetsBinding | undefined,
  requestUrl: string,
  timeoutMs = ESTIMATOR_DATA_TIMEOUT_MS,
): Promise<EstimatorData | null> {
  if (!assets || typeof assets.fetch !== 'function') return null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), timeoutMs);
  });
  const load = (async () => {
    const response = await assets.fetch(new URL(ESTIMATOR_DATA_PATH, requestUrl).href);
    return response.ok ? parseEstimatorData(await response.json()) : null;
  })().catch(() => null);
  try {
    return await Promise.race([load, late]);
  } finally {
    clearTimeout(timer);
  }
}

type Attempt = { ok: true; lead: Lead } | { ok: false; reason: string };

function hasFiniteNumbers(lead: Lead): boolean {
  const estimate = lead.estimate;
  const amounts = estimate
    ? [estimate.lowTTC, estimate.centralTTC, estimate.highTTC, ...estimate.lines.map((line) => line.totalTTC)]
    : [];
  return [lead.score.value, ...amounts].every(Number.isFinite);
}

function recompute(browser: Lead, { template, client }: EstimatorData, receivedAt: Date): Attempt {
  const inputs = browser.project.inputs;
  try {
    if (!validateJourney(template, inputs, client, { skipContact: true }).valid) {
      return { ok: false, reason: 'réponses du parcours invalides pour l’estimateur déployé' };
    }
    const { identity, contact } = browser;
    const lead = buildLead({
      template,
      client,
      input: inputs,
      contact: { ...identity, ...contact },
      consents: browser.consents,
      source: browser.source,
      now: receivedAt,
    });
    if (!hasFiniteNumbers(lead)) return { ok: false, reason: 'calcul impossible' };
    // The creation time stays the browser's (contract of `Lead`); the receipt carries the server's.
    return { ok: true, lead: { ...lead, createdAt: browser.createdAt } };
  } catch {
    return { ok: false, reason: 'calcul impossible' };
  }
}

function rangeText(estimate: LeadEstimateSummary | null): string {
  return estimate ? `${formatEuro(estimate.lowTTC)} à ${formatEuro(estimate.highTTC)} TTC` : 'aucune';
}

function scoreText(lead: Lead): string {
  return `${formatInteger(lead.score.value)}/100 (${PRIORITY_LABELS[lead.score.priority]})`;
}

function sameRange(a: LeadEstimateSummary | null, b: LeadEstimateSummary | null): boolean {
  if (a === null || b === null) return a === b;
  return a.lowTTC === b.lowTTC && a.centralTTC === b.centralTTC && a.highTTC === b.highTTC;
}

/** Differences worth telling the business. Only numbers and fixed sentences: no text sent by the browser. */
function differences(browser: Lead, server: Lead): string[] {
  const notes: string[] = [];
  if (browser.formVersion !== server.formVersion || browser.clientId !== server.clientId || browser.trade !== server.trade) {
    notes.push(
      `Le formulaire envoyé ne correspond pas à l’estimateur déployé (version, client ou métier)${NBSP}: ` +
        'page restée ouverte pendant une mise à jour, ou requête fabriquée.',
    );
  }
  if (!sameRange(browser.estimate, server.estimate)) {
    notes.push(
      `Fourchette envoyée par le navigateur${NBSP}: ${rangeText(browser.estimate)}${NBSP}; ` +
        `recalculée par le serveur${NBSP}: ${rangeText(server.estimate)}. Seule la seconde est reprise dans ce message.`,
    );
  }
  if (browser.score.value !== server.score.value || browser.score.priority !== server.score.priority) {
    notes.push(
      `Score envoyé par le navigateur${NBSP}: ${scoreText(browser)}${NBSP}; recalculé par le serveur${NBSP}: ${scoreText(server)}.`,
    );
  }
  const warnings = new Set(server.warnings);
  if (browser.warnings.length !== server.warnings.length || browser.warnings.some((warning) => !warnings.has(warning))) {
    notes.push(`Avertissements envoyés par le navigateur différents de ceux recalculés par le serveur${NBSP}: seuls ces derniers sont repris.`);
  }
  return notes;
}

const CONSENT_KINDS: readonly ConsentKind[] = ['recontact', 'phone', 'newsletter'];

/**
 * Each proof received must carry the exact text and version of the deployed form. A mismatch is
 * reported to the business; the lead is still delivered (reason in the README).
 */
function consentNotes(consents: Lead['consents'], { template, client }: EstimatorData): string[] {
  const notes: string[] = [];
  for (const kind of CONSENT_KINDS) {
    const proof = consents[kind];
    if (!proof) continue;
    let valid = false;
    try {
      valid = verifyConsentProof(kind, proof, client, template);
    } catch {
      valid = false;
    }
    if (!valid) {
      notes.push(
        `Preuve de consentement «${NBSP}${CONSENT_LABELS[kind]}${NBSP}»${NBSP}: texte ou version différents de ceux du formulaire déployé.`,
      );
    }
  }
  return notes;
}

const HOST_NAME = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

/** Link to the estimator with the same answers: the configured host, the root path, a hash built here. */
function estimatorLink(template: TradeTemplate, client: ClientConfig, inputs: EstimatorInput): string | null {
  const host = client.domain?.host;
  if (typeof host !== 'string' || !HOST_NAME.test(host)) return null;
  return `https://${host}/${buildShareHash(template, inputs, client)}`;
}

function notRecomputed(reason: string): string {
  return (
    `Estimation non recalculée par le serveur (${reason})${NBSP}: la fourchette, le score et les avertissements ` +
    'de ce message sont ceux envoyés par le navigateur, sans contrôle.'
  );
}

/**
 * Recomputes the lead from the answers it carries. Never throws: without data, or with answers the
 * deployed estimator does not accept, the browser's lead is kept and a note says so.
 */
export function checkLead(browser: Lead, data: EstimatorData | null, receivedAt: Date): ServerCheck {
  if (!data) {
    return {
      recomputed: false,
      lead: browser,
      notes: [
        notRecomputed('données de l’estimateur introuvables'),
        `Preuves de consentement non vérifiées${NBSP}: même raison.`,
      ],
      prospect: null,
    };
  }
  const consents = consentNotes(browser.consents, data);
  const attempt = recompute(browser, data, receivedAt);
  if (!attempt.ok) {
    return { recomputed: false, lead: browser, notes: [notRecomputed(attempt.reason), ...consents], prospect: null };
  }
  return {
    recomputed: true,
    lead: attempt.lead,
    notes: [...differences(browser, attempt.lead), ...consents],
    prospect: prospectContent(data, attempt.lead),
  };
}

/** Content of the confirmation; null (no confirmation) in the unexpected case where it cannot be built. */
function prospectContent({ template, client }: EstimatorData, lead: Lead): ProspectContent | null {
  const inputs = lead.project.inputs;
  try {
    return {
      summary: buildLeadSummary(template, client, inputs, { types: SHAREABLE_FIELD_TYPES }),
      estimate: lead.estimate,
      estimatorUrl: estimatorLink(template, client, inputs),
    };
  } catch {
    return null;
  }
}
