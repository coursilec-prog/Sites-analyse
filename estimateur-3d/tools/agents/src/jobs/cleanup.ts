/**
 * `cleanup` (daily): deletes what must not be kept. Expired demos and the demos of companies that
 * asked to stop; companies 3 years after the later of sourcing and last contact (clients excepted),
 * with their contacts, audits, messages and replies; raw extractions after 90 days; websites given
 * by Google Places after 30 days (only the place id may be kept). The suppression list is never
 * touched.
 */
import { addDays, parisDay } from '../clock';
import { isSuppressed } from '../guards/suppression';
import { companiesPastRetention, purgePastRetention } from '../guards/retention';
import type { JobDefinition } from './types';

export const RAW_RETENTION_DAYS = 90;
export const PLACES_CACHE_DAYS = 30;

export const cleanupJob: JobDefinition = {
  name: 'cleanup',
  summary: 'Supprime les démos expirées, les données au-delà de leur durée de conservation et le cache Google Places de plus de 30 jours.',
  adapters: [],
  secrets: [],
  readsUntrustedWeb: false,
  async run(ctx) {
    const now = ctx.clock.now();
    const iso = now.toISOString();

    const demos = ctx.db.all<{ slug: string; expires_at: string; siren: string | null; domain: string | null; status: string }>(
      `SELECT d.slug, d.expires_at, c.siren, c.domain, c.status FROM demos d JOIN companies c ON c.id = d.company_id WHERE d.deleted_at IS NULL`,
    );
    for (const demo of demos) {
      const stopped = demo.status === 'excluded' || isSuppressed(ctx.db, { siren: demo.siren, domain: demo.domain });
      if (demo.expires_at > iso && !stopped) continue;
      ctx.store.remove(`demos/${demo.slug}`);
      ctx.db.run('UPDATE demos SET deleted_at = ? WHERE slug = ?', [iso, demo.slug]);
      ctx.journal.count(stopped ? 'demos_deleted_on_request' : 'demos_expired');
    }

    // Demo folders of companies purged below go with them.
    const past = companiesPastRetention(ctx.db, now);
    const purgedSlugs = ctx.db.all<{ slug: string }>('SELECT slug FROM demos WHERE company_id IN (SELECT value FROM json_each(?))', [JSON.stringify(past)]);
    const purged = purgePastRetention(ctx.db, now);
    if (purged > 0) {
      for (const { slug } of purgedSlugs) ctx.store.remove(`demos/${slug}`);
      ctx.journal.count('companies_purged', purged);
    }

    const rawLimit = parisDay(addDays(now, -RAW_RETENTION_DAYS));
    for (const source of ctx.store.list('raw')) {
      for (const file of ctx.store.list(`raw/${source}`)) {
        const day = /^(\d{4}-\d{2}-\d{2})\.jsonl$/.exec(file)?.[1];
        if (day && day < rawLimit) {
          ctx.store.remove(`raw/${source}/${file}`);
          ctx.journal.count('raw_files_deleted');
        }
      }
    }

    const cleared = ctx.db.run(
      `UPDATE companies SET website = NULL, domain = NULL, website_source = NULL
       WHERE website_source = 'google-places' AND place_fetched_at IS NOT NULL AND place_fetched_at < ?`,
      [addDays(now, -PLACES_CACHE_DAYS).toISOString()],
    ).changes;
    if (cleared > 0) ctx.journal.count('places_websites_cleared', cleared);

    return { status: 'ok', summary: 'Nettoyage fait ; la liste de suppression n’est jamais purgée.' };
  },
};
