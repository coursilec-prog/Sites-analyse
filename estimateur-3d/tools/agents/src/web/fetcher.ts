/**
 * Polite, confined crawling of a prospect's own website.
 *
 * - Only the site's domain (and its subdomains): links and redirects elsewhere are not followed.
 * - robots.txt is read first and checked before every page (`robots.ts`).
 * - At least `minDelayMs` (2 s by default) between two requests, more if `Crawl-delay` asks for it.
 * - A few pages at most (home page, then contact and legal pages).
 * - In live mode, the host must resolve to public addresses only.
 * - Pages are parsed into data (`html.ts`); nothing in them is executed or obeyed.
 */
import { hostMatches, normalizeDomain } from '../guards/normalize';
import { forbiddenSourceReason } from '../guards/sources-policy';
import { parsePage } from './html';
import type { PageModel } from './html';
import type { HttpTransport } from './http';
import { isPrivateAddress } from './ip';
import { RateLimiter, realSleep } from './rate-limit';
import type { Sleep } from './rate-limit';
import { DISALLOW_ALL, robotsFromResponse } from './robots';
import type { RobotsPolicy } from './robots';

export interface SiteFetcherOptions {
  /** Product token matched against robots.txt groups. */
  agentToken: string;
  minDelayMs: number;
  maxPages: number;
  sleep?: Sleep;
  now?: () => number;
  /** Live mode: resolves the host; any private address stops the crawl. */
  resolveHost?: (host: string) => Promise<string[]>;
}

export interface CrawlReport {
  fetched: number;
  robotsDisallowed: number;
  offsite: number;
  errors: string[];
}

export interface CrawlResult {
  pages: PageModel[];
  report: CrawlReport;
}

const MAX_REDIRECTS = 3;

export class SiteFetcher {
  constructor(
    private readonly transport: HttpTransport,
    private readonly options: SiteFetcherOptions,
  ) {}

  /**
   * Fetches the start page, then the pages `pick` chooses from it (same site only), up to `maxPages`.
   */
  async crawl(startUrl: string, pick: (home: PageModel) => string[]): Promise<CrawlResult> {
    const report: CrawlReport = { fetched: 0, robotsDisallowed: 0, offsite: 0, errors: [] };
    let start: URL;
    try {
      start = new URL(startUrl);
    } catch {
      report.errors.push('adresse de site invalide');
      return { pages: [], report };
    }
    const domain = normalizeDomain(start.hostname);
    if (domain === null || (start.protocol !== 'https:' && start.protocol !== 'http:')) {
      report.errors.push('adresse de site invalide');
      return { pages: [], report };
    }
    if (forbiddenSourceReason(start.href) !== null) {
      report.errors.push('site sur une source interdite');
      return { pages: [], report };
    }
    const limiter = new RateLimiter(this.options.minDelayMs, this.options.sleep ?? realSleep, this.options.now);
    const robots = await this.robots(start, limiter, report);
    if (robots.crawlDelayMs !== null) limiter.atLeast(robots.crawlDelayMs);

    const pages: PageModel[] = [];
    const seen = new Set<string>();
    const queue: string[] = [start.href];
    while (queue.length > 0 && pages.length < this.options.maxPages) {
      const next = queue.shift() as string;
      if (seen.has(next)) continue;
      seen.add(next);
      const page = await this.fetchPage(next, domain, robots, limiter, report);
      if (!page) continue;
      pages.push(page);
      if (pages.length === 1) {
        for (const candidate of pick(page)) {
          const url = this.sameSite(candidate, domain);
          if (url === null) report.offsite += 1;
          else if (!seen.has(url) && !queue.includes(url)) queue.push(url);
        }
      }
    }
    return { pages, report };
  }

  private sameSite(href: string, domain: string): string | null {
    try {
      const url = new URL(href);
      if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
      if (!hostMatches(url.hostname, domain)) return null;
      url.hash = '';
      return url.href;
    } catch {
      return null;
    }
  }

  private async hostIsPublic(host: string): Promise<boolean> {
    if (!this.options.resolveHost) return true;
    try {
      const addresses = await this.options.resolveHost(host);
      return addresses.length > 0 && addresses.every((address) => !isPrivateAddress(address));
    } catch {
      return false;
    }
  }

  private async robots(start: URL, limiter: RateLimiter, report: CrawlReport): Promise<RobotsPolicy> {
    if (!(await this.hostIsPublic(start.hostname))) {
      report.errors.push('hôte non public');
      return DISALLOW_ALL;
    }
    await limiter.wait();
    try {
      const response = await this.transport.request({ url: new URL('/robots.txt', start).href });
      report.fetched += 1;
      if (response.status >= 300 && response.status < 400) return robotsFromResponse(404, '', this.options.agentToken);
      return robotsFromResponse(response.status, response.body, this.options.agentToken);
    } catch {
      report.errors.push('robots.txt injoignable : aucune page lue');
      return DISALLOW_ALL;
    }
  }

  private async fetchPage(url: string, domain: string, robots: RobotsPolicy, limiter: RateLimiter, report: CrawlReport): Promise<PageModel | null> {
    let current = url;
    for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
      const target = new URL(current);
      if (!robots.isAllowed(`${target.pathname}${target.search}`)) {
        report.robotsDisallowed += 1;
        return null;
      }
      if (!(await this.hostIsPublic(target.hostname))) {
        report.errors.push('hôte non public');
        return null;
      }
      await limiter.wait();
      let response;
      try {
        response = await this.transport.request({ url: current });
      } catch (error) {
        report.errors.push(error instanceof Error ? error.message : 'requête échouée');
        return null;
      }
      report.fetched += 1;
      if (response.status >= 300 && response.status < 400 && response.headers.location) {
        const next = this.sameSite(new URL(response.headers.location, current).href, domain);
        if (next === null) {
          report.offsite += 1;
          return null;
        }
        current = next;
        continue;
      }
      if (response.status !== 200) {
        report.errors.push(`statut ${response.status}`);
        return null;
      }
      const type = response.headers['content-type'] ?? 'text/html';
      if (!/text\/html|application\/xhtml\+xml/i.test(type)) {
        report.errors.push('contenu non HTML');
        return null;
      }
      return parsePage(response.body, current);
    }
    report.errors.push('trop de redirections');
    return null;
  }
}

/** Pages worth reading for a contact address: contact, legal notice, about. */
export function contactPageLinks(home: PageModel): string[] {
  const wanted = /contact|nous-?joindre|coordonn|mentions|legal|l[eé]gales|a-?propos|qui-sommes|societe|entreprise/i;
  return home.links
    .filter((link) => !link.hidden && !link.href.toLowerCase().startsWith('mailto:'))
    .filter((link) => wanted.test(link.href) || wanted.test(link.text))
    .map((link) => link.href);
}
