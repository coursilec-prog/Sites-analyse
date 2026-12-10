/**
 * Types and checks of `site.config.ts`. Pure: no file access.
 * `validateSiteConfig` lists what is wrong in any build; `productionBlockers` lists what is not
 * decided yet and keeps the site from going to production.
 */
import { TRADE_IDS, type TradeId } from '@e3d/core';
import { frenchTypography } from '@e3d/legal';

export const TODO_MARK = '[À COMPLÉTER';

/** A value that is not decided yet. Shown as is in a draft, refused by the production build. */
export function todo(what: string): string {
  return frenchTypography(`${TODO_MARK} : ${what}]`);
}

export function isTodo(value: string | null | undefined): boolean {
  return value == null || value.trim() === '' || value.includes(TODO_MARK);
}

export interface SiteTrade {
  id: TradeId;
  /** Demonstration client of `configs/clients`, or null when the trade has none yet. */
  demo: string | null;
}

export type UnavailableTradeMode = 'preparing' | 'hidden';

export interface SiteConfig {
  brand: { name: string; provisional: boolean };
  domain: string;
  contactEmail: string;
  publisher: {
    name: string;
    registration: string;
    registrationDate: string;
    address: string;
    vat: string;
    publicationDirector: string;
    host: string;
  };
  offer: {
    priceHT: number;
    vatRate: number;
    updates: { priceHT: number | null; per: string | null };
    deliveryTime: string | null;
    redesignCreditDays: number | null;
  };
  booking: { url: string | null };
  contactForm: { endpoint: string | null };
  legal: { reviewedAt: string | null; fields: Record<string, string> };
  demos: {
    urls: Record<string, string | null>;
    home: TradeId;
    unavailable: UnavailableTradeMode;
  };
  trades: SiteTrade[];
}

/** Identity function: types the configuration file. */
export function defineSiteConfig(config: SiteConfig): SiteConfig {
  return config;
}

const HOST = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,63}$/i;
const CLIENT_ID = /^[a-z0-9][a-z0-9-]{1,62}$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** `https://host` with nothing after the host: `embed.js` frames the root of the origin it is loaded from. */
export function isDemoOrigin(value: string): boolean {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.pathname === '/' && !url.search && !url.hash && !url.username && value.replace(/\/$/, '') === url.origin;
  } catch {
    return false;
  }
}

function isHttpsUrl(value: string): boolean {
  try {
    return new URL(value).protocol === 'https:' && !/\s/.test(value);
  } catch {
    return false;
  }
}

function isProvisionalHost(host: string): boolean {
  return /(?:^|\.)(?:example|invalid|test|localhost)$/.test(host);
}

/** Problems that make the configuration unusable, in any build. */
export function validateSiteConfig(config: SiteConfig): string[] {
  const errors: string[] = [];
  if (!config.brand.name.trim()) errors.push('brand.name : nom de marque vide.');
  if (!HOST.test(config.domain)) errors.push(`domain : nom d'hôte invalide (« ${config.domain} »), sans https:// ni chemin.`);
  if (!EMAIL.test(config.contactEmail)) errors.push(`contactEmail : adresse invalide (« ${config.contactEmail} »).`);

  const { offer } = config;
  if (!(offer.priceHT > 0)) errors.push('offer.priceHT : prix attendu.');
  if (!(offer.vatRate > 0 && offer.vatRate < 1)) errors.push('offer.vatRate : taux attendu entre 0 et 1.');
  const { priceHT, per } = offer.updates;
  if ((priceHT === null) !== (per === null)) errors.push('offer.updates : prix et unité vont ensemble (tous deux null, ou tous deux renseignés).');
  if (priceHT !== null && !(priceHT > 0)) errors.push('offer.updates.priceHT : prix positif attendu.');
  if (offer.deliveryTime !== null && !offer.deliveryTime.trim()) errors.push('offer.deliveryTime : texte vide.');
  if (offer.redesignCreditDays !== null && !(Number.isInteger(offer.redesignCreditDays) && offer.redesignCreditDays > 0 && offer.redesignCreditDays <= 365)) {
    errors.push('offer.redesignCreditDays : nombre de jours attendu.');
  }

  if (config.booking.url !== null && !isHttpsUrl(config.booking.url)) errors.push('booking.url : adresse https attendue.');
  const endpoint = config.contactForm.endpoint;
  if (endpoint !== null && !(/^\/[A-Za-z0-9/_-]*$/.test(endpoint) || isHttpsUrl(endpoint))) {
    errors.push('contactForm.endpoint : chemin du site (/api/contact) ou adresse https attendu.');
  }
  if (config.legal.reviewedAt !== null && !ISO_DATE.test(config.legal.reviewedAt)) errors.push('legal.reviewedAt : date AAAA-MM-JJ attendue.');

  const ids = new Set<string>();
  for (const trade of config.trades) {
    if (!(TRADE_IDS as readonly string[]).includes(trade.id)) errors.push(`trades : métier inconnu « ${trade.id} ».`);
    if (ids.has(trade.id)) errors.push(`trades : métier « ${trade.id} » en double.`);
    ids.add(trade.id);
    if (trade.demo !== null && !CLIENT_ID.test(trade.demo)) errors.push(`trades.${trade.id}.demo : identifiant de démo invalide.`);
  }
  if (!ids.has(config.demos.home)) errors.push(`demos.home : « ${config.demos.home} » absent de trades.`);
  for (const [clientId, url] of Object.entries(config.demos.urls)) {
    if (url !== null && !isDemoOrigin(url)) errors.push(`demos.urls.${clientId} : origine https attendue, sans chemin (https://demo.exemple.fr).`);
  }
  if (config.demos.unavailable !== 'preparing' && config.demos.unavailable !== 'hidden') {
    errors.push('demos.unavailable : « preparing » ou « hidden » attendu.');
  }
  return errors;
}

/** What the build knows beyond the configuration file. */
export interface ProductionContext {
  /** Open `[À COMPLÉTER : …]` fields left in each legal page, by page path. */
  openLegalFields: Record<string, string[]>;
  /** Trades published with a live demonstration. */
  readyTrades: TradeId[];
  /** Legal pages that still name a product other than the configured brand. */
  brandMismatches: string[];
}

/** Undecided values that keep the site from production. Empty: the production build may proceed. */
export function productionBlockers(config: SiteConfig, context: ProductionContext): string[] {
  const blockers: string[] = [];
  if (config.brand.provisional) blockers.push(`brand : nom de marque provisoire (« ${config.brand.name} »).`);
  if (isProvisionalHost(config.domain)) blockers.push(`domain : nom de domaine provisoire (« ${config.domain} »).`);
  const emailHost = config.contactEmail.split('@')[1] ?? '';
  if (isProvisionalHost(emailHost)) blockers.push(`contactEmail : adresse provisoire (« ${config.contactEmail} »).`);
  for (const [key, value] of Object.entries(config.publisher)) {
    if (isTodo(value)) blockers.push(`publisher.${key} : identité légale à compléter.`);
  }
  if (config.legal.reviewedAt === null) blockers.push('legal.reviewedAt : pages légales non relues par un juriste.');
  if (config.contactForm.endpoint === null) blockers.push('contactForm.endpoint : destination du formulaire non configurée.');
  for (const [path, fields] of Object.entries(context.openLegalFields)) {
    if (fields.length > 0) blockers.push(`${path} : ${fields.length} champ(s) « À COMPLÉTER » dans le brouillon juridique.`);
  }
  for (const path of context.brandMismatches) blockers.push(`${path} : le brouillon juridique nomme une autre offre que « ${config.brand.name} ».`);
  if (!context.readyTrades.includes(config.demos.home)) {
    blockers.push(`demos.home : la démo « ${config.demos.home} » de l'accueil n'est pas en ligne (demos.urls) ou sa page n'est pas écrite.`);
  }
  if (context.readyTrades.length === 0) blockers.push('trades : aucun métier avec une démo en ligne.');
  return blockers;
}
