/**
 * Builds the whole site in memory, then writes it. Two modes:
 * - `draft` (default): every page, « brouillon » banner, nothing indexable, open fields shown;
 * - `production`: refused while anything is undecided (`productionBlockers`): brand, domain,
 *   identity of the publisher, legal review, form destination, open legal fields, demonstrations.
 * In both modes a page containing a forbidden wording (`@e3d/legal`) stops the build.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import type { TradeId } from '@e3d/core';
import { findForbiddenWording } from '@e3d/legal';
import { localDemoOrigin } from '../tools/ports';
import { productionBlockers, validateSiteConfig, type SiteConfig } from './config';
import { buildTradeSample, resolveTrades, type TradeSample } from './data';
import { demoFrameCss, loadDemoHeights, type DemoHeights } from './demo-frame';
import { headersFile } from './headers';
import { renderLegalDocuments } from './legal';
import type { BuildMode, PageSpec, Poster, SiteContext } from './page';
import { demoPage, thanksPage } from './pages/contact';
import { homePage } from './pages/home';
import { legalPage, notFoundPage } from './pages/legal';
import { faqPage, methodePage, tarifPage } from './pages/offer';
import { preparingPage, tradePage } from './pages/trade';
import { renderPage } from './render';
import { robotsTxt, sitemapXml } from './seo';
import { frenchDate, isoDate, visibleText } from './text';

const SRC = import.meta.dirname;

export type DemoSource = { kind: 'local'; port: number } | { kind: 'config' };

export interface SiteBuildOptions {
  mode: BuildMode;
  /** Where the demonstrations are served from. Production requires `config` (`demos.urls`). */
  demos: DemoSource;
  /** Date of the build (legal documents, example requests). Default: now. */
  now?: Date;
  heights?: DemoHeights;
}

export interface BuiltPage {
  spec: PageSpec;
  /** Path of the file in the output folder (`tarif/index.html`). */
  file: string;
  html: string;
}

export interface BuiltSite {
  ctx: SiteContext;
  css: string;
  pages: BuiltPage[];
  /** Every output file, by path relative to the output folder. */
  files: Map<string, string>;
  /** What keeps this configuration from production (empty in a production build). */
  blockers: string[];
  /** Trades not published, with the reason. */
  notes: string[];
}

export class ProductionBlockedError extends Error {
  override name = 'ProductionBlockedError';
  readonly blockers: readonly string[];

  constructor(blockers: readonly string[]) {
    super(`Build de production refusé, ${blockers.length} point(s) à régler :\n${blockers.map((line) => `  - ${line}`).join('\n')}`);
    this.blockers = blockers;
  }
}

export class SiteContentError extends Error {
  override name = 'SiteContentError';
}

function shortHash(content: string): string {
  return createHash('sha256').update(content).digest('hex').slice(0, 10);
}

/** Comments and blank space removed. The stylesheet has no string containing these characters. */
export function minifyCss(css: string): string {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\s+/g, ' ')
    .replace(/\s*([{}:;,>])\s*/g, '$1')
    .replace(/;}/g, '}')
    .trim();
}

async function minifyJs(file: string, code: string): Promise<string> {
  const { minify } = await import('vite');
  const result = await minify(file, code, {});
  if (result.errors.length > 0) throw new Error(`${file} : ${result.errors.map((error) => error.message).join(' ; ')}`);
  return result.code;
}

function posterSize(svg: string): { width: number; height: number } {
  const box = /viewBox="([-\d.]+) ([-\d.]+) ([\d.]+) ([\d.]+)"/.exec(svg);
  if (!box) return { width: 640, height: 400 };
  return { width: Math.round(Number(box[3])), height: Math.round(Number(box[4])) };
}

export function outputFile(path: string): string {
  if (path.endsWith('.html')) return path.slice(1);
  return `${path.slice(1)}index.html`;
}

export function demoOriginResolver(config: SiteConfig, demos: DemoSource): (clientId: string) => string | null {
  if (demos.kind === 'local') return (clientId) => localDemoOrigin(clientId, demos.port);
  return (clientId) => config.demos.urls[clientId] ?? null;
}

export async function buildSite(config: SiteConfig, options: SiteBuildOptions): Promise<BuiltSite> {
  const errors = validateSiteConfig(config);
  if (errors.length > 0) throw new Error(`site.config.ts invalide :\n${errors.map((line) => `  - ${line}`).join('\n')}`);
  if (options.mode === 'production' && options.demos.kind !== 'config') {
    throw new Error('Le build de production utilise les adresses publiques des démos (demos.urls), jamais le serveur local.');
  }

  const now = options.now ?? new Date();
  const trades = resolveTrades(config, demoOriginResolver(config, options.demos));
  const ready = trades.filter((trade) => trade.status === 'ready');
  const samples = new Map<TradeId, TradeSample>(ready.map((trade) => [trade.id, buildTradeSample(trade, now)]));
  const documentDate = frenchDate(config.legal.reviewedAt ?? isoDate(now));
  const legal = renderLegalDocuments(config, documentDate);

  // Judged with the public addresses of the demonstrations, whatever this build uses.
  const publicTrades = options.demos.kind === 'config' ? trades : resolveTrades(config, demoOriginResolver(config, { kind: 'config' }));
  const blockers = productionBlockers(config, {
    openLegalFields: Object.fromEntries(legal.map((doc) => [doc.path, doc.openFields])),
    readyTrades: publicTrades.filter((trade) => trade.status === 'ready').map((trade) => trade.id),
    brandMismatches: legal.filter((doc) => doc.brandMismatch).map((doc) => doc.path),
  });
  if (options.mode === 'production' && blockers.length > 0) throw new ProductionBlockedError(blockers);

  const files = new Map<string, string>();
  const asset = (name: string, extension: string, content: string): string => {
    const path = `assets/${name}.${shortHash(content)}.${extension}`;
    files.set(path, content);
    return `/${path}`;
  };

  const posters = new Map<TradeId, Poster>();
  for (const [id, sample] of samples) {
    if (!sample.poster) continue;
    const href = asset(`demo-${id}`, 'svg', sample.poster.svg);
    const { card } = sample.poster;
    posters.set(id, {
      href,
      alt: sample.poster.alt,
      ...posterSize(sample.poster.svg),
      card: { href: card === sample.poster.svg ? href : asset(`demo-${id}-carte`, 'svg', card), ...posterSize(card) },
    });
  }
  const contactScript = asset('contact', 'js', await minifyJs('contact.js', readFileSync(join(SRC, 'client/contact.js'), 'utf8')));
  files.set('favicon.svg', readFileSync(join(SRC, 'client/favicon.svg'), 'utf8'));

  const heights = options.heights ?? loadDemoHeights();
  const css = minifyCss(readFileSync(join(SRC, 'styles.css'), 'utf8') + demoFrameCss(heights, ready.map((trade) => trade.id)));

  const ctx: SiteContext = {
    config,
    mode: options.mode,
    origin: `https://${config.domain}`,
    trades,
    ready,
    samples,
    posters,
    legal,
    heights,
    contactScript,
    formAction: config.contactForm.endpoint ?? '/api/contact',
    documentDate,
  };

  const specs: PageSpec[] = [
    homePage(ctx),
    ...ready.map((trade) => tradePage(ctx, trade)),
    ...trades.filter((trade) => trade.status === 'preparing').map((trade) => preparingPage(ctx, trade)),
    methodePage(ctx),
    tarifPage(ctx),
    faqPage(ctx),
    demoPage(ctx),
    thanksPage(ctx),
    ...legal.map((doc) => legalPage(ctx, doc)),
    notFoundPage(ctx),
  ];

  const problems: string[] = [];
  const pages: BuiltPage[] = specs.map((spec) => {
    const html = renderPage(ctx, spec, css);
    for (const match of findForbiddenWording(visibleText(html))) {
      problems.push(`${spec.path} : ${match.label} (« ${match.excerpt} »)`);
    }
    const file = outputFile(spec.path);
    files.set(file, html);
    return { spec, file, html };
  });
  if (problems.length > 0) throw new SiteContentError(`Formulation interdite :\n${problems.map((line) => `  - ${line}`).join('\n')}`);

  files.set('_headers', headersFile(ctx, css, specs));
  files.set('robots.txt', robotsTxt(ctx));
  files.set('sitemap.xml', sitemapXml(ctx, specs));

  const notes = trades
    .filter((trade) => trade.status !== 'ready')
    .map((trade) => `${trade.id} : ${trade.status === 'hidden' ? 'non publié' : 'page « démo en préparation »'} (${trade.reason})`);
  return { ctx, css, pages, files, blockers, notes };
}

export function writeSite(site: BuiltSite, outDir: string): void {
  rmSync(outDir, { recursive: true, force: true });
  for (const [path, content] of site.files) {
    const target = join(outDir, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
}

export function gzipSize(content: string): number {
  return gzipSync(Buffer.from(content, 'utf8'), { level: 9 }).length;
}

/** Weight of each page: HTML (inline style included) and the files of the site it loads, compressed. */
export function sizeReport(site: BuiltSite): { path: string; html: number; htmlGzip: number; assetsGzip: number }[] {
  return site.pages.map((page) => {
    const assets = [...page.html.matchAll(/(?:src|href)="(\/(?:assets\/[^"]+|favicon\.svg))"/g)].map((match) => match[1]!.slice(1));
    const assetsGzip = [...new Set(assets)].reduce((total, path) => total + gzipSize(site.files.get(path) ?? ''), 0);
    return { path: page.spec.path, html: Buffer.byteLength(page.html), htmlGzip: gzipSize(page.html), assetsGzip };
  });
}
