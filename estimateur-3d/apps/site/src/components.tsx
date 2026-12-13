/**
 * Pieces shared by the pages. Text comes from this code, the configuration and the templates;
 * Preact escapes all of it (no raw HTML anywhere).
 */
import type { ComponentChildren, JSX } from 'preact';
import type { FaqItem } from './content/trades';
import type { ResolvedTrade } from './data';
import type { Crumb, SiteContext } from './page';

export function Mark(): JSX.Element {
  return (
    <svg class="brand__mark" viewBox="0 0 32 32" width="28" height="28" aria-hidden="true" focusable="false">
      <path d="M16 3 28 9.5v13L16 29 4 22.5v-13Z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" />
      <path d="M4 9.5 16 16l12-6.5M16 16v13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" />
    </svg>
  );
}

const NAV: readonly { href: string; label: string }[] = [
  { href: '/#metiers', label: 'Métiers' },
  { href: '/methode/', label: 'Fonctionnement' },
  { href: '/tarif/', label: 'Tarif' },
  { href: '/faq/', label: 'FAQ' },
];

export function Header({ ctx, current }: { ctx: SiteContext; current: string }): JSX.Element {
  return (
    <header class="site-header">
      <div class="wrap site-header__inner">
        <a class="brand" href="/" aria-current={current === '/' ? 'page' : undefined}>
          <Mark />
          <span>{ctx.config.brand.name}</span>
        </a>
        <nav class="nav" aria-label="Navigation principale">
          <ul>
            {NAV.map((item) => (
              <li>
                <a href={item.href} aria-current={item.href === current ? 'page' : undefined}>
                  {item.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <a class="btn btn--small site-header__cta" href="/demo/" aria-current={current === '/demo/' ? 'page' : undefined}>
          Demander une démo
        </a>
      </div>
    </header>
  );
}

export function DraftBanner({ ctx }: { ctx: SiteContext }): JSX.Element | null {
  if (ctx.mode !== 'draft') return null;
  return (
    <div class="draft-banner" role="note">
      <div class="wrap">
        <strong>Brouillon</strong> : version de travail, non indexée. Les champs surlignés et les pages légales restent à compléter et
        à faire relire avant la mise en ligne.
      </div>
    </div>
  );
}

export function Footer({ ctx }: { ctx: SiteContext }): JSX.Element {
  const { config } = ctx;
  return (
    <footer class="site-footer">
      <div class="wrap site-footer__grid">
        <div>
          <p class="brand brand--footer">
            <Mark />
            <span>{config.brand.name}</span>
          </p>
          <p class="muted">Estimateurs de prix en 3D pour les artisans et les entreprises du bâtiment et de l’aménagement.</p>
          <p>
            <a href={`mailto:${config.contactEmail}`}>{config.contactEmail}</a>
          </p>
        </div>
        <nav aria-label="Démos par métier">
          <p class="site-footer__title">Démos</p>
          <ul>
            {ctx.ready.map((trade) => (
              <li>
                <a href={trade.path}>Estimateur {trade.label}</a>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label="L’offre">
          <p class="site-footer__title">L’offre</p>
          <ul>
            <li>
              <a href="/methode/">Fonctionnement</a>
            </li>
            <li>
              <a href="/tarif/">Tarif</a>
            </li>
            <li>
              <a href="/faq/">Questions fréquentes</a>
            </li>
            <li>
              <a href="/demo/">Demander une démo</a>
            </li>
          </ul>
        </nav>
        <nav aria-label="Informations légales">
          <p class="site-footer__title">Informations légales</p>
          <ul>
            {ctx.legal.map((doc) => (
              <li>
                <a href={doc.path}>{doc.name}</a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </footer>
  );
}

export function Breadcrumbs({ crumbs }: { crumbs: Crumb[] }): JSX.Element | null {
  if (crumbs.length === 0) return null;
  return (
    <nav class="crumbs wrap" aria-label="Fil d’Ariane">
      <ol>
        <li>
          <a href="/">Accueil</a>
        </li>
        {crumbs.map((crumb, index) =>
          index === crumbs.length - 1 ? (
            <li aria-current="page">{crumb.name}</li>
          ) : (
            <li>
              <a href={crumb.path}>{crumb.name}</a>
            </li>
          ),
        )}
      </ol>
    </nav>
  );
}

export function Section(props: {
  id?: string;
  title: string;
  lead?: ComponentChildren;
  tone?: 'alt' | 'plain';
  children: ComponentChildren;
}): JSX.Element {
  const headingId = props.id ? `${props.id}-titre` : undefined;
  return (
    <section id={props.id} class={`section${props.tone === 'alt' ? ' section--alt' : ''}`} aria-labelledby={headingId}>
      <div class="wrap">
        <h2 id={headingId}>{props.title}</h2>
        {props.lead ? <p class="section__lead">{props.lead}</p> : null}
        {props.children}
      </div>
    </section>
  );
}

/** Primary call to action, and the booking link when one is configured. */
export function CallToAction({ ctx, trade, light }: { ctx: SiteContext; trade?: ResolvedTrade; light?: boolean }): JSX.Element {
  const href = trade ? `/demo/?metier=${trade.id}` : '/demo/';
  return (
    <p class="actions">
      <a class={`btn${light ? ' btn--light' : ''}`} href={href}>
        {trade ? `Demander ma démo ${trade.label}` : 'Demander ma démo personnalisée'}
      </a>
      {ctx.config.booking.url ? (
        <a class={`btn btn--ghost${light ? ' btn--ghost-light' : ''}`} href={ctx.config.booking.url} rel="noopener">
          Réserver 20 min
        </a>
      ) : null}
    </p>
  );
}

export function CtaBand({
  ctx,
  title,
  text,
  trade,
}: {
  ctx: SiteContext;
  title: string;
  text: ComponentChildren;
  trade?: ResolvedTrade;
}): JSX.Element {
  return (
    <section class="cta-band" aria-labelledby="cta-titre">
      <div class="wrap">
        <h2 id="cta-titre">{title}</h2>
        <p>{text}</p>
        <CallToAction ctx={ctx} trade={trade} light />
      </div>
    </section>
  );
}

/**
 * Live demonstration: `embed.js`, loaded from the origin of the demonstration, puts the iframe in
 * the frame and resizes it. The frame keeps the height the estimator will take (`demo-frame.ts`);
 * until then it shows a picture of the starting configuration. Without JavaScript, the picture stays
 * and a sentence says why there is no demonstration.
 */
export function DemoEmbed({ ctx, trade, title }: { ctx: SiteContext; trade: ResolvedTrade; title: string }): JSX.Element {
  const poster = ctx.posters.get(trade.id);
  const id = `demo-${trade.id}`;
  // Immobilier: an agency, the value of a property from DVF sales, a schematic picture of the property.
  const valuation = ctx.samples.get(trade.id)?.estimate.valuation !== undefined;
  return (
    <figure class="demo" aria-labelledby={`${id}-titre`}>
      <div class="demo__bar">
        <p class="demo__title" id={`${id}-titre`}>
          <span class="demo__live" aria-hidden="true" />
          {title}
        </p>
        {trade.demo ? (
          <a class="demo__open" href={`${trade.demo.origin}/`} target="_blank" rel="noopener">
            Ouvrir en plein écran<span class="visually-hidden"> (nouvel onglet)</span>
          </a>
        ) : null}
      </div>
      <div class={`demo__frame demo__frame--${trade.id}`} id={id}>
        <div class="demo__placeholder">
          {poster ? <img class="demo__poster" src={poster.href} width={poster.width} height={poster.height} alt={poster.alt} /> : null}
          <p class="demo__loading" aria-hidden="true">
            {valuation ? 'Chargement de la démo…' : 'Chargement de la démo 3D…'}
          </p>
          <noscript>
            <p class="demo__noscript">
              La démo interactive a besoin de JavaScript. Ci-dessus, la configuration de départ ; activez JavaScript pour composer
              votre propre projet.
            </p>
          </noscript>
        </div>
      </div>
      <figcaption class="demo__caption">
        {valuation
          ? 'Démo d’une agence fictive, avec les ventes DVF agrégées des secteurs de la démo. Votre estimateur reprend vos couleurs et les ventes de vos secteurs.'
          : 'Démo d’une entreprise fictive, avec une grille de prix de démonstration non calibrée. Votre estimateur reprend vos couleurs et votre grille.'}
      </figcaption>
    </figure>
  );
}

export function FaqList({ items, headingLevel = 3 }: { items: FaqItem[]; headingLevel?: 2 | 3 }): JSX.Element {
  const Heading = `h${headingLevel}` as 'h3';
  return (
    <div class="faq">
      {items.map((item) => (
        <div class="faq__item">
          <Heading>{item.question}</Heading>
          {item.answer.map((paragraph) => (
            <p>{paragraph}</p>
          ))}
        </div>
      ))}
    </div>
  );
}

/** « pergola, carport, véranda et clôture ». */
export function listing(labels: readonly string[]): string {
  if (labels.length <= 1) return labels.join('');
  return `${labels.slice(0, -1).join(', ')} et ${labels[labels.length - 1]}`;
}
