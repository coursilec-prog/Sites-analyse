/**
 * One page to one HTML document: head written by `seo.ts`, body rendered by Preact, then the French
 * typography applied to the text (never to tags, attributes, scripts or styles).
 */
import { renderToString } from 'preact-render-to-string';
import { DraftBanner, Footer, Header } from './components';
import type { PageSpec, SiteContext } from './page';
import { renderHead } from './seo';
import { typographHtml } from './text';

function Body({ ctx, page }: { ctx: SiteContext; page: PageSpec }) {
  return (
    <body>
      <a class="skip" href="#contenu">
        Aller au contenu
      </a>
      <DraftBanner ctx={ctx} />
      <Header ctx={ctx} current={page.path} />
      <main id="contenu" tabIndex={-1}>
        {page.main}
      </main>
      <Footer ctx={ctx} />
      {page.scripts.map((script) => (
        <script src={script.src} async={script.loading === 'async'} defer={script.loading === 'defer'} {...script.attrs} />
      ))}
    </body>
  );
}

export function renderPage(ctx: SiteContext, page: PageSpec, css: string): string {
  const body = renderToString(<Body ctx={ctx} page={page} />);
  return typographHtml(`<!doctype html><html lang="fr"><head>${renderHead(ctx, page, css)}</head>${body}</html>`);
}
