import { Breadcrumbs } from '../components';
import type { LegalDocument } from '../legal';
import { Markdown } from '../markdown';
import type { PageSpec, SiteContext } from '../page';
import { pageTitle } from './shared';

/** Legal pages: never indexed (`index: false`), shown with a « brouillon » notice while a field is open. */
export function legalPage(ctx: SiteContext, doc: LegalDocument): PageSpec {
  const draft = ctx.mode === 'draft' || doc.openFields.length > 0 || ctx.config.legal.reviewedAt === null;
  const main = (
    <>
      <Breadcrumbs crumbs={[{ name: doc.name, path: doc.path }]} />
      <article class="section">
        <div class="wrap wrap--narrow prose">
          {draft ? (
            <div class="legal-draft" role="note">
              <p>
                <strong>Brouillon</strong> : texte à faire relire par un juriste, qui ne constitue pas un avis juridique.
                {doc.openFields.length > 0 ? ` ${doc.openFields.length} champ(s) surligné(s) restent à compléter.` : null}
              </p>
            </div>
          ) : null}
          <Markdown source={doc.markdown} />
        </div>
      </article>
    </>
  );
  return {
    path: doc.path,
    title: pageTitle(doc.name, ctx.config.brand.name),
    description: `${doc.name} du site ${ctx.config.domain}.`,
    index: false,
    crumbs: [{ name: doc.name, path: doc.path }],
    jsonLd: [],
    main,
    scripts: [],
  };
}

export function notFoundPage(ctx: SiteContext): PageSpec {
  const main = (
    <section class="hero" aria-labelledby="hero-titre">
      <div class="wrap wrap--narrow">
        <h1 id="hero-titre">Page introuvable</h1>
        <p class="hero__lead">Cette adresse ne correspond à aucune page du site.</p>
        <ul>
          <li>
            <a href="/">Accueil</a>
          </li>
          {ctx.ready.map((trade) => (
            <li>
              <a href={trade.path}>Estimateur {trade.label}</a>
            </li>
          ))}
          <li>
            <a href="/tarif/">Tarif</a>
          </li>
          <li>
            <a href="/demo/">Demander une démo</a>
          </li>
        </ul>
      </div>
    </section>
  );
  return {
    path: '/404.html',
    title: pageTitle('Page introuvable', ctx.config.brand.name),
    description: 'Cette adresse ne correspond à aucune page du site.',
    index: false,
    crumbs: [],
    jsonLd: [],
    main,
    scripts: [],
  };
}
