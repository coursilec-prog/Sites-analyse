/**
 * Document head, structured data, sitemap and robots.txt. The head is written as text (Preact
 * renders the body): every value is escaped here, JSON-LD with `scriptJson`.
 */
import type { FaqItem } from './content/trades';
import type { PageSpec, SiteContext } from './page';
import { escapeHtml, fr, scriptJson } from './text';

const SCHEMA = 'https://schema.org';

export function canonicalUrl(ctx: SiteContext, page: PageSpec): string | null {
  return page.path.endsWith('.html') ? null : `${ctx.origin}${page.path}`;
}

/** Indexable in this build: production, and the page says so. */
export function isIndexable(ctx: SiteContext, page: PageSpec): boolean {
  return ctx.mode === 'production' && page.index;
}

export function faqJsonLd(items: FaqItem[]): Record<string, unknown> {
  return {
    '@context': SCHEMA,
    '@type': 'FAQPage',
    mainEntity: items.map((item) => ({
      '@type': 'Question',
      name: fr(item.question),
      acceptedAnswer: { '@type': 'Answer', text: fr(item.answer.join(' ')) },
    })),
  };
}

export function serviceJsonLd(ctx: SiteContext): Record<string, unknown> {
  const { config } = ctx;
  return {
    '@context': SCHEMA,
    '@type': 'Service',
    name: config.brand.name,
    serviceType: 'Estimateur de prix en ligne en 3D',
    description: fr(
      'Estimateur de prix en 3D pour un métier, aux couleurs de l’entreprise, installé sur son site et hébergé sur son propre compte Cloudflare.',
    ),
    areaServed: { '@type': 'Country', name: 'France' },
    audience: { '@type': 'BusinessAudience', audienceType: 'Artisans et entreprises du bâtiment et de l’aménagement' },
    provider: { '@type': 'Organization', name: config.brand.name, url: `${ctx.origin}/` },
    offers: {
      '@type': 'Offer',
      url: `${ctx.origin}/tarif/`,
      price: String(config.offer.priceHT),
      priceCurrency: 'EUR',
      priceSpecification: {
        '@type': 'UnitPriceSpecification',
        price: config.offer.priceHT,
        priceCurrency: 'EUR',
        valueAddedTaxIncluded: false,
      },
      eligibleCustomerType: 'https://schema.org/Business',
    },
  };
}

function breadcrumbJsonLd(ctx: SiteContext, page: PageSpec): Record<string, unknown> {
  const items = [{ name: 'Accueil', path: '/' }, ...page.crumbs];
  return {
    '@context': SCHEMA,
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: fr(item.name),
      item: `${ctx.origin}${item.path}`,
    })),
  };
}

function homeJsonLd(ctx: SiteContext): Record<string, unknown>[] {
  const { config } = ctx;
  const site: Record<string, unknown> = {
    '@context': SCHEMA,
    '@type': 'WebSite',
    name: config.brand.name,
    url: `${ctx.origin}/`,
    inLanguage: 'fr-FR',
  };
  // The organisation is described only once its identity is settled (production build).
  if (ctx.mode !== 'production') return [site];
  return [site, { '@context': SCHEMA, '@type': 'Organization', name: config.brand.name, url: `${ctx.origin}/`, email: config.contactEmail }];
}

/** Every structured data block of a page. */
export function pageJsonLd(ctx: SiteContext, page: PageSpec): Record<string, unknown>[] {
  if (page.path.endsWith('.html')) return [];
  const blocks = page.path === '/' ? homeJsonLd(ctx) : [breadcrumbJsonLd(ctx, page)];
  return [...blocks, ...page.jsonLd];
}

export function renderHead(ctx: SiteContext, page: PageSpec, css: string): string {
  const { config } = ctx;
  const title = escapeHtml(fr(page.title));
  const description = escapeHtml(fr(page.description));
  const canonical = canonicalUrl(ctx, page);
  const parts = [
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${title}</title>`,
    `<meta name="description" content="${description}">`,
  ];
  if (!isIndexable(ctx, page)) parts.push('<meta name="robots" content="noindex">');
  if (canonical) parts.push(`<link rel="canonical" href="${escapeHtml(canonical)}">`);
  parts.push(
    `<meta property="og:site_name" content="${escapeHtml(config.brand.name)}">`,
    '<meta property="og:locale" content="fr_FR">',
    '<meta property="og:type" content="website">',
    `<meta property="og:title" content="${title}">`,
    `<meta property="og:description" content="${description}">`,
  );
  if (canonical) parts.push(`<meta property="og:url" content="${escapeHtml(canonical)}">`);
  parts.push(
    '<meta name="theme-color" content="#1f4e79">',
    '<link rel="icon" href="/favicon.svg" type="image/svg+xml">',
    `<style>${css}</style>`,
  );
  for (const block of pageJsonLd(ctx, page)) parts.push(`<script type="application/ld+json">${scriptJson(block)}</script>`);
  return parts.join('');
}

export function sitemapXml(ctx: SiteContext, pages: readonly PageSpec[]): string {
  const urls = pages
    .filter((page) => page.index && !page.path.endsWith('.html'))
    .map((page) => `<url><loc>${escapeHtml(`${ctx.origin}${page.path}`)}</loc></url>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`;
}

export function robotsTxt(ctx: SiteContext): string {
  if (ctx.mode !== 'production') return 'User-agent: *\nDisallow: /\n';
  return `User-agent: *\nAllow: /\n\nSitemap: ${ctx.origin}/sitemap.xml\n`;
}
