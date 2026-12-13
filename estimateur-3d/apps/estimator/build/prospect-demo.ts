/**
 * Prospect demonstration: the estimator of one trade, built for a company that did not ask for it,
 * from the manifest that `tools/agents` writes in `data/demos/<slug>/demo.json`.
 *
 * An explicit build mode (`E3D_PROSPECT_DEMO=<manifest>`), never reached through a client
 * configuration. It starts from the demonstration of the trade (`configs/clients/demo-<trade>`) and
 * only takes from the manifest the company name, as text, and two colours, checked for contrast like
 * those of a client. On top of the estimator:
 *   - the banner of the manifest, permanent, and the prices labelled as examples;
 *   - `noindex` in the page and in `X-Robots-Tag`, no sitemap, and a robots.txt that blocks nothing
 *     (a blocked page cannot tell a robot not to index it);
 *   - a form that sends nothing: no Function, no anti-robot widget, no third-party request at all;
 *   - after `expiresAt`, « Démonstration expirée » instead of the estimator;
 *   - an output ready to be served under `/d/<token>/`.
 *
 * Output (`E3D_PROSPECT_DEMO_OUT=<site>`): `<site>/d/<token>/` holds the page and its assets;
 * `<site>/_headers`, `<site>/robots.txt` and `<site>/404.html` are the same for every demonstration,
 * so that the sites of several demonstrations merge into one Pages project by copying their folders.
 * Nothing here deploys anything.
 */
import { readFileSync } from 'node:fs';
import type { TradeId } from '@e3d/core';
import { TRADE_IDS, typo } from '@e3d/core';
import { buildHeadersFile } from '@e3d/lead';
import { ui } from '@e3d/ui';
import { ClientBuildError, loadClientBuild, ROBOTS_TXT } from './client';
import type { ClientBuild } from './client';

export const PROSPECT_DEMO_ENV = 'E3D_PROSPECT_DEMO';
export const PROSPECT_DEMO_OUT_ENV = 'E3D_PROSPECT_DEMO_OUT';
export const PROSPECT_DEMO_EDITOR_ENV = 'E3D_PROSPECT_DEMO_EDITOR';

/** Label of the prices of a demonstration, as written by `tools/agents`. */
export const PROSPECT_PRICE_LABEL = 'prix d’exemple';

/** Alphabet of the tokens of `tools/agents` (no l, 0 or 1), 24 characters. */
export const PROSPECT_TOKEN = /^[a-km-z2-9]{24}$/;

/** Every demonstration of a Pages project shares these rules: the assets of each one are content-hashed. */
export const PROSPECT_ASSET_RULE = '/d/:token/assets/*';

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const HEX = /^#[0-9A-Fa-f]{6}$/;
const ROBOTS_VALUE = /^[a-z]+(?:, ?[a-z]+)*$/;
/** Control and format characters (bidirectional overrides among them): never in a displayed text. */
const HIDDEN_CHARS = /[\p{Cc}\p{Cf}]/u;

export class ProspectDemoError extends ClientBuildError {}

/** What a demonstration takes from its manifest. */
export interface ProspectDemo {
  slug: string;
  token: string;
  /** `/d/<token>/` */
  basePath: string;
  /** Host of the private address (the demonstrations project). */
  host: string;
  trade: TradeId;
  companyName: string;
  colors: { primary: string; accent: string };
  priceLabel: string;
  banner: string;
  robots: string;
  createdAt: string;
  expiresAt: string;
}

const MANIFEST_KEYS = ['slug', 'url', 'trade', 'company', 'colors', 'logo', 'prices', 'banner', 'robots', 'createdAt', 'expiresAt'] as const;

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Keys of `value` outside `allowed`, and keys of `allowed` missing from it. */
function keyIssues(value: Record<string, unknown>, allowed: readonly string[], where: string): string[] {
  const issues = Object.keys(value)
    .filter((key) => !allowed.includes(key))
    .map((key) => `${where}${key} : champ inattendu (une démonstration ne prend que le nom et les couleurs de l'entreprise)`);
  for (const key of allowed) if (!(key in value)) issues.push(`${where}${key} : champ manquant`);
  return issues;
}

function plainText(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  if (value.trim() !== value || value.length === 0 || value.length > max || HIDDEN_CHARS.test(value)) return null;
  return value;
}

function isoInstant(value: unknown): number | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(value)) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? time : null;
}

/**
 * Checks a manifest strictly: a field it does not know is refused, so that no other data of the
 * company can reach the page through it.
 */
export function parseProspectDemo(raw: unknown): ProspectDemo {
  if (!isObject(raw)) throw new ProspectDemoError('Manifeste de démonstration : objet JSON attendu.');
  const issues = keyIssues(raw, MANIFEST_KEYS, '');

  const slug = typeof raw.slug === 'string' && raw.slug.length <= 60 && SLUG.test(raw.slug) ? raw.slug : null;
  if (!slug) issues.push('slug : identifiant en kebab-case attendu');

  let token: string | null = null;
  let host: string | null = null;
  if (typeof raw.url === 'string') {
    try {
      const url = new URL(raw.url);
      const match = /^\/d\/([^/]+)$/.exec(url.pathname);
      if (url.protocol === 'https:' && !url.username && !url.password && !url.port && !url.search && !url.hash && match && PROSPECT_TOKEN.test(match[1] ?? '')) {
        token = match[1] ?? null;
        host = url.hostname;
      }
    } catch {
      token = null;
    }
  }
  if (!token || !host) issues.push('url : adresse https://<hôte>/d/<jeton de 24 caractères> attendue');

  const trade = typeof raw.trade === 'string' && (TRADE_IDS as readonly string[]).includes(raw.trade) ? (raw.trade as TradeId) : null;
  if (!trade) issues.push(`trade : métier attendu parmi ${TRADE_IDS.join(', ')}`);

  let companyName: string | null = null;
  if (isObject(raw.company)) {
    issues.push(...keyIssues(raw.company, ['name'], 'company.'));
    companyName = plainText(raw.company.name, 120);
  }
  if (!companyName) issues.push("company.name : nom de l'entreprise attendu (texte simple, 120 caractères au plus)");

  let colors: ProspectDemo['colors'] | null = null;
  if (isObject(raw.colors)) {
    issues.push(...keyIssues(raw.colors, ['primary', 'accent'], 'colors.'));
    const { primary, accent } = raw.colors;
    if (typeof primary === 'string' && HEX.test(primary) && typeof accent === 'string' && HEX.test(accent)) colors = { primary, accent };
  }
  if (!colors) issues.push('colors : deux couleurs #RRGGBB attendues (primary, accent)');

  if (raw.logo !== null) issues.push("logo : null attendu (jamais de logo dans une démonstration)");

  let priceLabel: string | null = null;
  if (isObject(raw.prices)) {
    issues.push(...keyIssues(raw.prices, ['label'], 'prices.'));
    if (raw.prices.label === PROSPECT_PRICE_LABEL) priceLabel = PROSPECT_PRICE_LABEL;
  }
  if (!priceLabel) issues.push(`prices.label : « ${PROSPECT_PRICE_LABEL} » attendu`);

  const banner = plainText(raw.banner, 400);
  if (!banner || (companyName && !banner.includes(companyName)) || !banner.includes(PROSPECT_PRICE_LABEL)) {
    issues.push(`banner : texte attendu, avec le nom de l'entreprise et « ${PROSPECT_PRICE_LABEL} »`);
  }

  let robots: string | null = null;
  if (isObject(raw.robots)) {
    issues.push(...keyIssues(raw.robots, ['meta', 'header'], 'robots.'));
    const { meta, header } = raw.robots;
    if (typeof meta === 'string' && meta === header && ROBOTS_VALUE.test(meta) && meta.split(/, ?/).includes('noindex')) robots = meta;
  }
  if (!robots) issues.push('robots : même valeur pour meta et header, avec noindex');

  const created = isoInstant(raw.createdAt);
  const expires = isoInstant(raw.expiresAt);
  if (created === null) issues.push('createdAt : date ISO attendue');
  if (expires === null) issues.push('expiresAt : date ISO attendue');
  if (created !== null && expires !== null && expires <= created) issues.push('expiresAt : postérieure à createdAt attendue');

  if (issues.length > 0 || !slug || !token || !host || !trade || !companyName || !colors || !priceLabel || !banner || !robots) {
    throw new ProspectDemoError(`Manifeste de démonstration invalide :\n${issues.map((issue) => `  - ${issue}`).join('\n')}`);
  }
  return {
    slug,
    token,
    basePath: `/d/${token}/`,
    host,
    trade,
    companyName,
    colors,
    priceLabel,
    banner,
    robots,
    createdAt: raw.createdAt as string,
    expiresAt: raw.expiresAt as string,
  };
}

/**
 * The configuration of the trade demonstration, with the name and the colours of the company and
 * nothing else from it. Everything that would speak for the company (phone, address, booking, logo,
 * fonts, embedding sites) is removed; its legal facts stay those of the fictitious demonstration and
 * are never displayed (see `DemoFooter`).
 */
export function prospectDemoClient(raw: unknown, demo: ProspectDemo): unknown {
  if (!isObject(raw) || !isObject(raw.brand) || !isObject(raw.brand.colors) || !isObject(raw.contact) || !isObject(raw.flags)) {
    throw new ProspectDemoError(`Configuration demo-${demo.trade} : brand, contact ou flags illisible.`);
  }
  const { logo: _logo, fonts: _fonts, ...brand } = raw.brand;
  const { booking: _booking, ...rest } = raw;
  return {
    ...rest,
    brand: { ...brand, name: demo.companyName, legalName: demo.companyName, colors: { ...raw.brand.colors, ...demo.colors }, poweredBy: false },
    contact: { email: raw.contact.email },
    // The form sends nothing: the price is shown without asking for contact details first.
    flags: { ...raw.flags, showPriceBeforeContact: true },
    domain: { host: demo.host, embedOrigins: [] },
    analytics: 'none',
  };
}

/** Values injected in `index.html` and in the virtual module of a demonstration. */
export interface ProspectDemoPage {
  banner: string;
  priceLabel: string;
  expiresAt: string;
  editor: string | null;
}

export interface ProspectDemoBuild {
  demo: ProspectDemo;
  build: ClientBuild;
  page: ProspectDemoPage;
  /** Files at the root of the site, shared by every demonstration. */
  site: { headers: string; robots: string; notFound: string };
}

/** Plain text identifying who made the mock-up (`E3D_PROSPECT_DEMO_EDITOR`), or null. */
export function parseEditor(value: string | undefined): string | null {
  const text = value?.trim();
  if (!text) return null;
  const checked = plainText(text, 400);
  if (!checked) throw new ProspectDemoError(`${PROSPECT_DEMO_EDITOR_ENV} : texte simple attendu, 400 caractères au plus.`);
  return checked;
}

function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** Same for every demonstration: no script, no style sheet, nothing to fetch. */
export const PROSPECT_NOT_FOUND_HTML = [
  '<!doctype html>',
  '<html lang="fr">',
  '<head>',
  '<meta charset="utf-8" />',
  '<meta name="viewport" content="width=device-width, initial-scale=1" />',
  '<meta name="robots" content="noindex, nofollow" />',
  '<title>Page introuvable</title>',
  '</head>',
  '<body>',
  '<h1>Page introuvable</h1>',
  `<p>${escapeHtml(typo("Cette adresse ne correspond à aucune démonstration en ligne."))}</p>`,
  '</body>',
  '</html>',
  '',
].join('\n');

export function loadProspectDemoBuild(manifestPath: string, repoRoot: string, editor: string | null = null): ProspectDemoBuild {
  let raw: unknown;
  try {
    raw = JSON.parse(readFileSync(manifestPath, 'utf8')) as unknown;
  } catch (error) {
    throw new ProspectDemoError(`Manifeste de démonstration illisible (${manifestPath}) : ${error instanceof Error ? error.message : String(error)}`);
  }
  const demo = parseProspectDemo(raw);
  const base = loadClientBuild(`demo-${demo.trade}`, repoRoot, (config) => prospectDemoClient(config, demo));
  const label = base.template.label;
  const build: ClientBuild = {
    ...base,
    // No widget is mounted: the key is not even shipped.
    turnstileSiteKey: '',
    headers: '',
    estimatorData: { fileName: '', source: '' },
    page: {
      ...base.page,
      title: typo(`Démonstration · ${ui.app.documentTitle(label, demo.companyName)}`),
      description: typo(`Maquette de démonstration d'un estimateur en ligne : ${label.toLowerCase()}.`),
      noScript: typo('Cette maquette de démonstration a besoin de JavaScript pour fonctionner.'),
    },
  };
  return {
    demo,
    build,
    page: { banner: demo.banner, priceLabel: demo.priceLabel, expiresAt: demo.expiresAt, editor },
    site: {
      headers: buildHeadersFile(build.publicClient, { robots: demo.robots, antiRobot: false, embedScript: false, hashedAssetPaths: [PROSPECT_ASSET_RULE] }),
      robots: ROBOTS_TXT,
      notFound: PROSPECT_NOT_FOUND_HTML,
    },
  };
}
