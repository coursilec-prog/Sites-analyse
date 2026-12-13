/**
 * `demo` (daily, no LLM): prepares the mock-up of each retained company (audit kept, fit score high
 * enough, verified address) and records its private address. The page itself is built by
 * `demo-build` and filmed by `video`.
 */
import { addDays } from '../clock';
import { displayName } from '../copy/labels';
import { sendableVerifications } from '../enrich/contacts';
import { demoManifest, demoToken, slugify } from '../demo/manifest';
import { departmentFilter, limitOf, tradeFilter } from './options';
import type { JobDefinition } from './types';

/** Below this fit score no demo is prepared. */
export const MIN_FIT_SCORE = 60;

interface Row {
  id: number;
  name: string;
  trade: string;
  palette: string | null;
}

export const demoJob: JobDefinition = {
  name: 'demo',
  summary: 'Prépare la maquette (données) et l’adresse privée de chaque entreprise retenue par l’audit.',
  adapters: [],
  secrets: [],
  readsUntrustedWeb: false,
  async run(ctx) {
    const now = ctx.clock.now();
    const usable = sendableVerifications(ctx.config.agents.sending.allowCatchAll);
    const rows = ctx.db.all<Row>(
      `SELECT c.id, c.name, c.trade, a.palette FROM companies c
       JOIN audits a ON a.id = (SELECT id FROM audits WHERE company_id = c.id ORDER BY audit_date DESC LIMIT 1)
       WHERE c.status = 'sourced' AND a.excluded = 0 AND a.fit_score >= :minFit
         AND EXISTS (SELECT 1 FROM contacts ct WHERE ct.company_id = c.id AND ct.opted_out = 0
                     AND ct.verification IN (SELECT value FROM json_each(:usable)))
         AND NOT EXISTS (SELECT 1 FROM demos d WHERE d.company_id = c.id AND d.deleted_at IS NULL AND d.expires_at > :now)
         AND (:trade IS NULL OR c.trade = :trade) AND (:department IS NULL OR c.department = :department)
       ORDER BY a.fit_score DESC, c.id LIMIT :limit`,
      {
        minFit: MIN_FIT_SCORE,
        usable: JSON.stringify(usable),
        now: now.toISOString(),
        trade: tradeFilter(ctx),
        department: departmentFilter(ctx),
        limit: limitOf(ctx, 20),
      },
    );
    for (const row of rows) {
      const token = demoToken();
      const base = slugify(displayName(row.name));
      let slug = base;
      for (let n = 2; ctx.db.get('SELECT 1 FROM demos WHERE slug = ?', [slug]) !== undefined; n += 1) slug = `${base}-${n}`;
      const url = demoUrl(ctx.config.agents.demos.baseUrl, token);
      const expiresAt = addDays(now, ctx.config.agents.demos.ttlDays).toISOString();
      const palette = row.palette ? (JSON.parse(row.palette) as string[]) : [];
      const manifest = demoManifest({ slug, url, trade: row.trade, companyName: displayName(row.name), palette, createdAt: now.toISOString(), expiresAt });
      ctx.store.write(`demos/${slug}/demo.json`, `${JSON.stringify(manifest, null, 2)}\n`);
      ctx.db.run('INSERT INTO demos (slug, company_id, token, created_at, expires_at) VALUES (?, ?, ?, ?, ?)', [slug, row.id, token, now.toISOString(), expiresAt]);
      ctx.journal.count('demos_prepared');
    }
    return { status: 'ok', summary: `${rows.length} maquette(s) préparée(s).` };
  },
};

export function demoUrl(baseUrl: string, token: string): string {
  return `${baseUrl.replace(/\/+$/, '')}/d/${token}`;
}
