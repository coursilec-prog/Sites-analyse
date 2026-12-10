/**
 * `audit` (daily, no LLM, no key): reads the home page of each company with an address, and the
 * pages about prices, quotes or aid, then records deterministic signals (CMS, existing simulator,
 * France Rénov', network or franchise), the brand colours of its CSS, the mobile performance
 * (PageSpeed adapter) and an explained fit score. Exclusions are applied to the company.
 */
import { addDays, parisDay } from '../clock';
import { need } from '../context';
import { fitScore } from '../audit/fit';
import { extractPalette } from '../audit/palette';
import type { PageSpeedResult } from '../audit/pagespeed';
import { auditPageLinks, auditSignals } from '../audit/signals';
import { isSuppressed } from '../guards/suppression';
import { AdapterNotConnectedError } from '../web/http';
import { departmentFilter, limitOf, tradeFilter } from './options';
import type { JobDefinition } from './types';

interface Row {
  id: number;
  siren: string | null;
  website: string;
  domain: string;
  rge: number;
}

/** An audit is reused for this many days. */
export const AUDIT_TTL_DAYS = 30;

export const auditJob: JobDefinition = {
  name: 'audit',
  summary: 'Audite le site des entreprises joignables (CMS, simulateur, France Rénov’, réseau, vitesse mobile) et calcule un score d’adéquation expliqué.',
  adapters: ['web', 'pagespeed'],
  secrets: [],
  readsUntrustedWeb: true,
  async run(ctx) {
    const web = need(ctx, 'web');
    const pagespeed = need(ctx, 'pagespeed');
    const today = parisDay(ctx.clock.now());
    const since = parisDay(addDays(ctx.clock.now(), -AUDIT_TTL_DAYS));
    const rows = ctx.db.all<Row>(
      `SELECT c.id, c.siren, c.website, c.domain, c.rge FROM companies c
       WHERE c.status = 'sourced' AND c.website IS NOT NULL AND c.domain IS NOT NULL
         AND EXISTS (SELECT 1 FROM contacts ct WHERE ct.company_id = c.id AND ct.opted_out = 0 AND ct.verification <> 'invalid')
         AND (:refresh = 1 OR NOT EXISTS (SELECT 1 FROM audits a WHERE a.company_id = c.id AND a.audit_date >= :since))
         AND (:trade IS NULL OR c.trade = :trade) AND (:department IS NULL OR c.department = :department)
       ORDER BY c.id LIMIT :limit`,
      { since, refresh: ctx.options.refresh === true, trade: tradeFilter(ctx), department: departmentFilter(ctx), limit: limitOf(ctx, 30) },
    );
    let pagespeedConnected = true;
    let kept = 0;
    for (const row of rows) {
      if (isSuppressed(ctx.db, { siren: row.siren, domain: row.domain })) {
        ctx.journal.count('suppressed');
        continue;
      }
      const { pages } = await web.crawl(row.website, auditPageLinks);
      ctx.journal.count('sites_read');
      ctx.journal.count('pages_read', pages.length);
      const signals = auditSignals(pages, ctx.config.agents.networks);
      let speed: PageSpeedResult | null = null;
      if (pages.length > 0 && pagespeedConnected) {
        try {
          speed = await pagespeed.run(row.website);
          ctx.journal.count(speed ? 'pagespeed_measured' : 'pagespeed_without_result');
        } catch (error) {
          if (!(error instanceof AdapterNotConnectedError)) throw error;
          pagespeedConnected = false;
          ctx.journal.count('pagespeed_not_connected');
        }
      }
      const fit = fitScore({ ...signals, reachable: pages.length > 0, speed, rge: row.rge === 1 });
      const palette = extractPalette(pages.flatMap((page) => page.styles));
      const now = ctx.clock.now().toISOString();
      ctx.db.transaction(() => {
        ctx.db.run(
          `INSERT INTO audits (company_id, audit_date, url, reachable, cms, simulator, france_renov, network, mobile_score, lcp_ms,
             pagespeed_at, palette, fit_score, fit_reasons, excluded, created_at)
           VALUES (:company, :day, :url, :reachable, :cms, :simulator, :franceRenov, :network, :mobile, :lcp, :speedAt, :palette,
             :score, :reasons, :excluded, :now)
           ON CONFLICT (company_id, audit_date) DO UPDATE SET url = excluded.url, reachable = excluded.reachable, cms = excluded.cms,
             simulator = excluded.simulator, france_renov = excluded.france_renov, network = excluded.network,
             mobile_score = excluded.mobile_score, lcp_ms = excluded.lcp_ms, pagespeed_at = excluded.pagespeed_at,
             palette = excluded.palette, fit_score = excluded.fit_score, fit_reasons = excluded.fit_reasons,
             excluded = excluded.excluded, created_at = excluded.created_at`,
          {
            company: row.id,
            day: today,
            url: pages[0]?.url ?? row.website,
            reachable: pages.length > 0,
            cms: signals.cms,
            simulator: signals.simulator,
            franceRenov: signals.franceRenov,
            network: signals.network,
            mobile: speed?.performance ?? null,
            lcp: speed?.lcpMs ?? null,
            speedAt: speed ? now : null,
            palette: palette.length > 0 ? JSON.stringify(palette) : null,
            score: fit.score,
            reasons: JSON.stringify(fit.reasons),
            excluded: fit.excluded,
            now,
          },
        );
        if (fit.excluded) {
          ctx.db.run(`UPDATE companies SET status = 'excluded', exclusion_reason = ? WHERE id = ?`, [fit.reasons.join(' ; '), row.id]);
        }
      });
      ctx.journal.count(fit.excluded ? 'excluded' : 'kept');
      if (!fit.excluded) kept += 1;
    }
    return { status: 'ok', summary: `${rows.length} site(s) audité(s), ${kept} retenu(s).` };
  },
};
