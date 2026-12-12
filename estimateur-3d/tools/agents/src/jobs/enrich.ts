/**
 * `enrich` (daily, no LLM, no key): reads the website of each sourced company and keeps the address
 * it publishes there, generic first. robots.txt is respected, a few pages per site, 2 s at least
 * between two pages. The pages are untrusted data: hidden text, comments and scripts are ignored,
 * addresses on another domain are refused, nothing found on a page is ever followed as an order.
 */
import { need } from '../context';
import { addSiteContact } from '../enrich/contacts';
import type { CompanyForContact } from '../enrich/contacts';
import { extractEmails } from '../enrich/extract-email';
import { judgeEmail } from '../guards/email-policy';
import { isSuppressed } from '../guards/suppression';
import { contactPageLinks } from '../web/fetcher';
import { departmentFilter, limitOf, tradeFilter } from './options';
import type { JobDefinition } from './types';

interface Row {
  id: number;
  siren: string | null;
  website: string;
  domain: string;
  sole_trader: number | null;
  headcount_band: string | null;
}

/** At most this many generic addresses per company; a nominative one only when there is no generic one. */
const MAX_GENERIC = 3;

export const enrichJob: JobDefinition = {
  name: 'enrich',
  summary: 'Lit le site de chaque entreprise sourcée (robots.txt respecté, débit poli) et garde l’adresse qu’il publie, générique d’abord.',
  adapters: ['web'],
  secrets: [],
  readsUntrustedWeb: true,
  async run(ctx) {
    const web = need(ctx, 'web');
    const rows = ctx.db.all<Row>(
      `SELECT id, siren, website, domain, sole_trader, headcount_band FROM companies
       WHERE status = 'sourced' AND website IS NOT NULL AND domain IS NOT NULL
         AND (:trade IS NULL OR trade = :trade) AND (:department IS NULL OR department = :department)
         AND (:refresh = 1 OR enriched_at IS NULL)
       ORDER BY id LIMIT :limit`,
      { trade: tradeFilter(ctx), department: departmentFilter(ctx), refresh: ctx.options.refresh === true, limit: limitOf(ctx, 50) },
    );
    let withAddress = 0;
    for (const row of rows) {
      const now = ctx.clock.now().toISOString();
      if (isSuppressed(ctx.db, { siren: row.siren, domain: row.domain })) {
        ctx.journal.count('suppressed');
        continue;
      }
      const company: CompanyForContact = {
        id: row.id,
        domain: row.domain,
        soleTrader: row.sole_trader === null ? null : row.sole_trader === 1,
        headcountBand: row.headcount_band,
      };
      const { pages, report } = await web.crawl(row.website, contactPageLinks);
      ctx.journal.count('sites_read');
      ctx.journal.count('pages_read', pages.length);
      if (report.robotsDisallowed > 0) ctx.journal.count('pages_refused_by_robots', report.robotsDisallowed);
      if (report.offsite > 0) ctx.journal.count('links_elsewhere_ignored', report.offsite);
      if (pages.length === 0) ctx.journal.count('site_unreadable');

      const found = pages.flatMap(extractEmails);
      const accepted: { email: string; kind: string; score: number; index: number }[] = [];
      found.forEach((item, index) => {
        const verdict = judgeEmail({ email: item.email, siteDomain: row.domain });
        if (!verdict.ok) {
          ctx.journal.count(`address_refused_${verdict.reason.replaceAll('-', '_')}`);
          return;
        }
        if (accepted.some((item) => item.email === verdict.email)) return;
        if (isSuppressed(ctx.db, { email: verdict.email })) {
          ctx.journal.count('address_suppressed');
          return;
        }
        accepted.push({ email: verdict.email, kind: verdict.kind, score: verdict.score, index });
      });
      accepted.sort((a, b) => b.score - a.score || a.index - b.index);
      const generic = accepted.filter((item) => item.kind === 'generic');
      const kept = generic.length > 0 ? generic.slice(0, MAX_GENERIC) : accepted.slice(0, 1);
      if (generic.length > 0 && accepted.length > generic.length) ctx.journal.count('nominative_not_kept', accepted.length - generic.length);
      for (const item of kept) {
        const source = found[item.index];
        if (!source) continue;
        const result = addSiteContact(ctx.db, company, source, now);
        ctx.journal.count(result === 'added' ? `address_added_${item.kind}` : `address_${result}`);
      }
      if (kept.length > 0) withAddress += 1;
      else ctx.journal.count('no_address_published');
      ctx.db.run('UPDATE companies SET enriched_at = ? WHERE id = ?', [now, row.id]);
    }
    return { status: 'ok', summary: `${rows.length} site(s) lu(s), ${withAddress} avec une adresse publiée retenue.` };
  },
};
