/**
 * PageSpeed Insights (mobile performance), behind an adapter, never called here: request builder,
 * response parser (format of the v5 API, from its documentation), fixture client. The live call
 * would be made without a key (public quota), so that `audit`, which reads web pages, holds none.
 */
import * as v from 'valibot';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { FIXTURES_DIR } from '../paths';
import type { HttpRequest } from '../web/http';
import { AdapterNotConnectedError, HttpError, fixtureText } from '../web/http';

export interface PageSpeedResult {
  /** Lighthouse performance score, 0 to 100. */
  performance: number;
  lcpMs: number | null;
}

export interface PageSpeedClient {
  run(url: string): Promise<PageSpeedResult | null>;
}

export const PAGESPEED_URL = 'https://www.googleapis.com/pagespeedonline/v5/runPagespeed';

export function pageSpeedRequest(siteUrl: string): HttpRequest {
  const url = new URL(PAGESPEED_URL);
  url.searchParams.set('url', siteUrl);
  url.searchParams.set('strategy', 'mobile');
  url.searchParams.set('category', 'performance');
  return { url: url.href, method: 'GET' };
}

const ResponseSchema = v.object({
  lighthouseResult: v.object({
    categories: v.object({ performance: v.object({ score: v.nullable(v.pipe(v.number(), v.minValue(0), v.maxValue(1))) }) }),
    audits: v.optional(
      v.object({ 'largest-contentful-paint': v.optional(v.object({ numericValue: v.optional(v.pipe(v.number(), v.minValue(0))) })) }),
      {},
    ),
  }),
});

export function parsePageSpeed(body: unknown): PageSpeedResult | null {
  const result = v.safeParse(ResponseSchema, body);
  if (!result.success) throw new HttpError('Réponse PageSpeed inattendue.');
  const { categories, audits } = result.output.lighthouseResult;
  if (categories.performance.score === null) return null;
  const lcp = audits['largest-contentful-paint']?.numericValue;
  return { performance: Math.round(categories.performance.score * 100), lcpMs: lcp === undefined ? null : Math.round(lcp) };
}

/** Answers from `web/<host>/_pagespeed.json`; an unknown site has no measure. */
export class FixturePageSpeed implements PageSpeedClient {
  readonly calls: string[] = [];

  async run(url: string): Promise<PageSpeedResult | null> {
    this.calls.push(url);
    const host = new URL(url).hostname.replace(/^www\./, '');
    const file = join('web', host, '_pagespeed.json');
    if (!host.endsWith('.example') || !existsSync(join(FIXTURES_DIR, file))) return null;
    return parsePageSpeed(JSON.parse(fixtureText(file)));
  }
}

export class PageSpeedNotConnected implements PageSpeedClient {
  async run(): Promise<PageSpeedResult | null> {
    throw new AdapterNotConnectedError('pagespeed', 'appel sans clé au service Google PageSpeed Insights, à autoriser');
  }
}
