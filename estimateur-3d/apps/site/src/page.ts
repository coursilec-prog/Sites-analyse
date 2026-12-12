/**
 * Model of a page and of what every page can read. Pages are plain functions of the context:
 * no global state, so that tests can render the site with another configuration.
 */
import type { JSX } from 'preact';
import type { TradeId } from '@e3d/core';
import type { SiteConfig } from './config';
import type { ResolvedTrade, TradeSample } from './data';
import type { DemoHeights } from './demo-frame';
import type { LegalDocument } from './legal';

export type BuildMode = 'draft' | 'production';

export interface Crumb {
  name: string;
  path: string;
}

export interface ScriptSpec {
  src: string;
  loading: 'async' | 'defer';
  /** `data-*` attributes and the like (escaped). */
  attrs?: Record<string, string>;
}

export interface PageSpec {
  /** Path of the page, with a trailing slash (`/tarif/`), or `/404.html`. */
  path: string;
  /** `<title>`, brand included. */
  title: string;
  description: string;
  /** Indexable: in the sitemap and without `noindex` (in production). */
  index: boolean;
  /** Breadcrumb after the home page; empty for the home page. */
  crumbs: Crumb[];
  jsonLd: Record<string, unknown>[];
  main: JSX.Element;
  scripts: ScriptSpec[];
}

export interface Poster {
  href: string;
  width: number;
  height: number;
  alt: string;
  /** Picture of the home page card (decorative). */
  card: { href: string; width: number; height: number };
}

export interface SiteContext {
  config: SiteConfig;
  mode: BuildMode;
  /** `https://www.example.fr`, from `config.domain`. */
  origin: string;
  trades: ResolvedTrade[];
  /** Trades published with their demonstration, in the order of the configuration. */
  ready: ResolvedTrade[];
  samples: Map<TradeId, TradeSample>;
  posters: Map<TradeId, Poster>;
  legal: LegalDocument[];
  heights: DemoHeights;
  /** Script of the contact form, hashed path. */
  contactScript: string;
  /** Where the contact form posts. */
  formAction: string;
  /** Date shown on the legal documents (JJ/MM/AAAA). */
  documentDate: string;
}
