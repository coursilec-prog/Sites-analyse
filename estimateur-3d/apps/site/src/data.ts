/**
 * What the site reads from the repository: the trade templates, the demonstration clients, and
 * what a trade page shows of them (questions, price structure, example request, mentions,
 * poster). Everything shown on a trade page comes from the same files as the demonstration it
 * embeds: nothing here is typed by hand.
 *
 * Node only (reads files).
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  buildLead,
  computeEstimate,
  getDefaults,
  validateClientConfig,
  validateTemplate,
  type ClientConfig,
  type Estimate,
  type EstimatorInput,
  type Lead,
  type TradeId,
  type TradeTemplate,
} from '@e3d/core';
import { buildSubject, PRIORITY_LABELS, REFERENCE_PATTERN, TRADE_LABELS, type DeliveredLead } from '@e3d/lead';
import { makeConsentProofs, requiredMentions } from '@e3d/legal';
import { renderFallbackSvg } from '@e3d/scene3d';
import { scenePresetOf, toSceneParams, usesAddressSuggestions } from '@e3d/ui';
import type { SiteConfig } from './config';
import { TRADE_CONTENT, type TradeContent } from './content/trades';
import { capitalize, decodeEntities, percent } from './text';

export const REPO_ROOT = join(import.meta.dirname, '../../..');

export type TradeStatus = 'ready' | 'preparing' | 'hidden';

export interface DemoRef {
  clientId: string;
  /** Origin the demonstration is served from (`embed.js` is loaded from it). */
  origin: string;
}

export interface ResolvedTrade {
  id: TradeId;
  /** « pergola », « véranda »: lower case, as in a sentence. */
  label: string;
  status: TradeStatus;
  /** Page of the trade (`/estimateur-pergola/`), also for a trade in preparation. */
  path: string;
  demo: DemoRef | null;
  content: TradeContent | null;
  /** Why the trade is not ready, for the build report. */
  reason: string | null;
}

/** How a demonstration gets its address: local server (development, tests) or `demos.urls` (production). */
export type DemoOriginResolver = (clientId: string) => string | null;

export function tradePath(id: TradeId): string {
  return `/estimateur-${id}/`;
}

export function tradeLabel(id: TradeId): string {
  return TRADE_LABELS[id];
}

function readJson(path: string): unknown {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function issuesText(issues: readonly { path: string; message: string }[]): string {
  return issues.map((issue) => `${issue.path} : ${issue.message}`).join(' ; ');
}

export function templatePath(id: TradeId): string {
  return join(REPO_ROOT, 'configs/templates', `${id}.json`);
}

export function clientPath(clientId: string): string {
  return join(REPO_ROOT, 'configs/clients', clientId, 'config.json');
}

export function loadTemplate(id: TradeId, today: Date): TradeTemplate {
  const result = validateTemplate(readJson(templatePath(id)), { today });
  if (!result.ok) throw new Error(`Modèle « ${id} » invalide : ${issuesText(result.issues)}`);
  return result.value;
}

export function loadDemoClient(clientId: string, template: TradeTemplate, today: Date): ClientConfig {
  const result = validateClientConfig(readJson(clientPath(clientId)), { today, template });
  if (!result.ok) throw new Error(`Configuration « ${clientId} » invalide : ${issuesText(result.issues)}`);
  return result.value;
}

/**
 * Status of every trade of the configuration. A trade is published with its demonstration only
 * when it has a demonstration client, a template, a hand-written page and an address; otherwise
 * `demos.unavailable` decides between a « démo en préparation » page and no page at all.
 */
export function resolveTrades(config: SiteConfig, demoOrigin: DemoOriginResolver): ResolvedTrade[] {
  return config.trades.map((trade) => {
    const content = TRADE_CONTENT[trade.id] ?? null;
    let reason: string | null = null;
    let origin: string | null = null;
    if (trade.demo === null) reason = 'aucune démo';
    else if (!existsSync(clientPath(trade.demo))) reason = `configuration ${trade.demo} absente`;
    else if (!existsSync(templatePath(trade.id))) reason = `modèle ${trade.id} absent`;
    else if (!content) reason = 'page du métier non écrite (src/content/trades.ts)';
    else {
      origin = demoOrigin(trade.demo);
      if (origin === null) reason = `adresse de la démo non renseignée (demos.urls.${trade.demo})`;
    }
    const ready = reason === null && trade.demo !== null && origin !== null;
    return {
      id: trade.id,
      label: tradeLabel(trade.id),
      status: ready ? 'ready' : config.demos.unavailable,
      path: tradePath(trade.id),
      demo: ready ? { clientId: trade.demo!, origin: origin!.replace(/\/$/, '') } : null,
      content: ready ? content : null,
      reason,
    };
  });
}

/** Fictitious visitor of the example request: `.example` address, telephone number reserved for fiction. */
export const FICTITIOUS_CONTACT = {
  firstName: 'Camille',
  lastName: 'Exemple',
  email: 'camille@exemple.example',
  phone: '01 99 00 12 34',
} as const;

/** Answers of the example request, on top of the defaults of the template. */
const EXAMPLE_ANSWERS: EstimatorInput = { cp: '69003', delai: '3-6-mois', logementPlus2Ans: true, zoneUrbaine: 'oui' };

const REFERENCE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';

/** Reference of the example request: stable from one build to the next, same format as a real one. */
export function exampleReference(tradeId: string, date: Date): string {
  const digest = createHash('sha256').update(`exemple:${tradeId}`).digest();
  let suffix = '';
  for (let index = 0; index < 6; index += 1) suffix += REFERENCE_ALPHABET.charAt(digest[index]! % REFERENCE_ALPHABET.length);
  const pad = (value: number): string => String(value).padStart(2, '0');
  const reference = `EST-${pad(date.getUTCFullYear() % 100)}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}-${suffix}`;
  if (!REFERENCE_PATTERN.test(reference)) throw new Error(`Référence d'exemple invalide : ${reference}`);
  return reference;
}

export interface QuestionStep {
  title: string;
  questions: { id: string; label: string; options: string[] }[];
}

export interface TradeSample {
  trade: ResolvedTrade;
  template: TradeTemplate;
  client: ClientConfig;
  /** Steps and questions of the journey, contact step excluded. */
  steps: QuestionStep[];
  /** Estimate of the default configuration of the demonstration. */
  estimate: Estimate;
  /** Example request built by the real lead builder, with a fictitious visitor. */
  lead: DeliveredLead;
  subject: string;
  priorityLabel: string;
  /**
   * Locked mentions of the estimator, with « votre entreprise » for the fictitious company. `link`:
   * the whole mention is a link to a page of the company (its address is not shown).
   */
  mentions: { id: string; text: string; link: boolean }[];
  vatRules: string[];
  /**
   * Static picture of the default configuration (SVG document) and its text alternative; `card`,
   * the picture of the home page card, shows a long fence as a shorter stretch.
   */
  poster: { svg: string; alt: string; card: string } | null;
}

/** A VAT rule as the page lists it: its label, with its rate when the label does not say it (« installation photovoltaïque : 20 % »). */
export function vatRuleText(rule: TradeTemplate['vatRules'][number]): string {
  return /\d\s*%/.test(rule.label) || rule.when ? rule.label : `${rule.label} : ${percent(rule.rate)}`;
}

function optionLabels(field: TradeTemplate['fields'][string]): string[] {
  const options = (field as { options?: { label: string }[] }).options;
  return options ? options.map((option) => option.label) : [];
}

function journeySteps(template: TradeTemplate): QuestionStep[] {
  const steps: QuestionStep[] = [];
  for (const step of template.steps) {
    const questions = step.fields.flatMap((id) => {
      const field = template.fields[id];
      return field && field.type !== 'contact' ? [{ id, label: field.label, options: optionLabels(field) }] : [];
    });
    if (questions.length > 0) steps.push({ title: step.title, questions });
  }
  return steps;
}

/** The fictitious company of the demonstrations is replaced by the reader's own. */
function generalize(text: string, client: ClientConfig): string {
  return text.split(client.brand.legalName ?? client.brand.name).join('votre entreprise').split(client.brand.name).join('votre entreprise');
}

/** Longest stretch of fence drawn on a card: at 30 m, the drawing would be a thin line there. */
const CARD_FENCE_LENGTH = 6;

function posterOf(template: TradeTemplate, input: EstimatorInput): TradeSample['poster'] {
  const preset = scenePresetOf(template);
  const params = toSceneParams(template, input);
  if (!preset || !params) return null;
  const svg = renderFallbackSvg(preset, params);
  const label = /aria-label="([^"]*)"/.exec(svg)?.[1];
  const card =
    'length' in params && params.length > CARD_FENCE_LENGTH ? renderFallbackSvg(preset, { ...params, length: CARD_FENCE_LENGTH }) : svg;
  return { svg, alt: label ? decodeEntities(label) : `Vue du projet : ${tradeLabel(template.id as TradeId)}`, card };
}

export function buildTradeSample(trade: ResolvedTrade, now: Date): TradeSample {
  if (!trade.demo) throw new Error(`Le métier ${trade.id} n'a pas de démo.`);
  const template = loadTemplate(trade.id, now);
  const client = loadDemoClient(trade.demo.clientId, template, now);
  const input: EstimatorInput = { ...getDefaults(template, client), ...EXAMPLE_ANSWERS };
  for (const key of Object.keys(EXAMPLE_ANSWERS)) if (!template.fields[key]) delete input[key];
  const estimate = computeEstimate(template, client, input, { today: now });
  const lead: Lead = buildLead({
    template,
    client,
    input,
    estimate,
    contact: { ...FICTITIOUS_CONTACT },
    consents: makeConsentProofs({ recontact: true }, client, template, now),
    source: { embed: true },
    now,
  });
  const delivered: DeliveredLead = {
    ...lead,
    // As in production: the Function recomputed the lead with the data of the deployed page.
    receipt: { reference: exampleReference(trade.id, now), receivedAt: now.toISOString(), ipHash: null, ipHashMethod: 'aucune', recomputed: true },
  };
  // Same context as the estimator (`packages/ui/src/state.ts`): the aid mention carries the date of
  // the schedule behind the amounts of this estimate, and is not due when none is shown.
  const aidsScheduleDate = client.flags.hidePrice ? null : (estimate.energy?.aidsScheduleDate ?? null);
  const mentions = requiredMentions(template, client, {
    ...(aidsScheduleDate ? { aidsScheduleDate } : { aidsDisplayed: false }),
    dvfUpdatedAt: client.market?.source.updatedAt,
    addressSuggestions: usesAddressSuggestions(template),
  })
    .filter((mention) => mention.id !== 'rgpd-notice')
    .map((mention) => ({
      id: mention.id,
      text: generalize(mention.text, client),
      link: Boolean(mention.href) && !mention.linkLabel && !mention.text.includes(new URL(mention.href!, 'https://x.invalid').host),
    }));
  return {
    trade,
    template,
    client,
    steps: journeySteps(template),
    estimate,
    lead: delivered,
    subject: buildSubject(delivered),
    priorityLabel: capitalize(PRIORITY_LABELS[delivered.score.priority]),
    mentions,
    vatRules: template.vatRules.map(vatRuleText),
    poster: posterOf(template, getDefaults(template, client)),
  };
}
