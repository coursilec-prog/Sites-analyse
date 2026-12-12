/**
 * `demo-build` (after `demo`, no LLM, no network): builds the page of each demonstration still valid,
 * from its manifest, in `demos/<slug>/site/` (served under `/d/<token>/`). Nothing is deployed: putting
 * the sites online is a separate decision.
 */
import { buildDemoSite, tokenOfManifest } from '../demo/site';
import { limitOf, tradeFilter } from './options';
import type { JobDefinition } from './types';

interface Row {
  slug: string;
  token: string;
}

/** Who made the mock-up, shown in its footer: the identity and address that sign the emails. */
export function demoEditor(sender: { legalIdentity: string; postalAddress: string }): string {
  return `${sender.legalIdentity}, ${sender.postalAddress}`;
}

/** Demonstrations neither deleted nor expired, oldest first (`--id <slug>` for one of them). */
export function liveDemos(ctx: Parameters<JobDefinition['run']>[0]): Row[] {
  return ctx.db.all<Row>(
    `SELECT d.slug, d.token FROM demos d JOIN companies c ON c.id = d.company_id
     WHERE d.deleted_at IS NULL AND d.expires_at > :now
       AND (:slug IS NULL OR d.slug = :slug) AND (:trade IS NULL OR c.trade = :trade)
     ORDER BY d.created_at, d.slug LIMIT :limit`,
    { now: ctx.clock.now().toISOString(), slug: ctx.options.id ?? null, trade: tradeFilter(ctx), limit: limitOf(ctx, 20) },
  );
}

export const demoBuildJob: JobDefinition = {
  name: 'demo-build',
  summary: 'Construit la page de chaque maquette en cours (demos/<slug>/site/, servie sous /d/<jeton>/), sans rien mettre en ligne.',
  adapters: [],
  secrets: [],
  readsUntrustedWeb: false,
  async run(ctx) {
    const editor = demoEditor(ctx.config.sender);
    let built = 0;
    for (const row of liveDemos(ctx)) {
      const manifestPath = `demos/${row.slug}/demo.json`;
      const text = ctx.store.read(manifestPath);
      if (text === null) {
        ctx.journal.error('manifeste absent', row.slug);
        continue;
      }
      let manifest: unknown;
      try {
        manifest = JSON.parse(text) as unknown;
      } catch {
        ctx.journal.error('manifeste illisible', row.slug);
        continue;
      }
      // The address in the manifest is the one recorded for the company: a copy from elsewhere is refused.
      if (tokenOfManifest(manifest) !== row.token) {
        ctx.journal.error('adresse du manifeste différente de celle enregistrée', row.slug);
        continue;
      }
      if (ctx.store.exists(`demos/${row.slug}/site/d/${row.token}/index.html`) && !ctx.options.refresh) {
        ctx.journal.count('demo_sites_kept');
        continue;
      }
      ctx.store.remove(`demos/${row.slug}/site`);
      try {
        await buildDemoSite({ manifestFile: ctx.store.path(manifestPath), siteDir: ctx.store.path(`demos/${row.slug}/site`), editor }, row.token);
        built += 1;
        ctx.journal.count('demo_sites_built');
        ctx.log(`  ${row.slug} : demos/${row.slug}/site/d/<jeton>/`);
      } catch (error) {
        ctx.store.remove(`demos/${row.slug}/site`);
        ctx.journal.error(error instanceof Error ? error.message : String(error), row.slug);
      }
    }
    return { status: 'ok', summary: `${built} page(s) de démo construite(s), rien n’est mis en ligne.` };
  },
};
