import { findForbiddenWording, typographyIssues } from '@e3d/legal';
import { REFERENCE_PATTERN } from '@e3d/lead';
import { describe, expect, it } from 'vitest';
import siteConfig from '../site.config';
import { buildSite, minifyCss, ProductionBlockedError } from '../src/build';
import { contentSecurityPolicy, styleHash } from '../src/headers';
import { renderHead, robotsTxt, sitemapXml } from '../src/seo';
import { decodeEntities, visibleText } from '../src/text';
import { completedConfig, draftSite, LOCAL_DEMOS, NOW } from './helpers';

/** Every trade of the product has a demonstration: one page each, in the order of the configuration. */
const TRADE_PAGES = siteConfig.trades.map((trade) => `/estimateur-${trade.id}/`);

/** Visible text of the `<main>` element only (header and footer are the same on every page). */
function mainText(html: string): string {
  return visibleText(/<main[^>]*>([\s\S]*)<\/main>/.exec(html)?.[1] ?? '');
}

/** 5-word sequences of a text, lower-cased, punctuation ignored. */
function shingles(text: string): Set<string> {
  const words = text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const set = new Set<string>();
  for (let index = 0; index + 5 <= words.length; index += 1) set.add(words.slice(index, index + 5).join(' '));
  return set;
}

function share(part: readonly string[], whole: ReadonlySet<string> | readonly string[]): number {
  const size = 'size' in whole ? whole.size : whole.length;
  return size === 0 ? 0 : part.length / size;
}

/** Visible text of a page, with its title and description. */
function pageText(html: string): string {
  const title = decodeEntities(/<title>([^<]*)<\/title>/.exec(html)?.[1] ?? '');
  const description = decodeEntities(/<meta name="description" content="([^"]*)">/.exec(html)?.[1] ?? '');
  return `${visibleText(html)}\n${title}\n${description}`;
}

/** « devis » for the quote of the company, the only one that sets the price: never for what the estimator shows. */
const QUOTE_OF_THE_COMPANY = [/« sur devis »/g, /\bcelui (?:de votre|du) devis\b/g, /\bseul (?:votre|un) devis\b/g, /\bun devis (?:écrit|détaillé)/g, /\bni un devis\b/gi];

/** Passages that use « devis » for something else than the quote of the company. */
function resultCalledQuote(text: string): string[] {
  const rest = QUOTE_OF_THE_COMPANY.reduce((current, pattern) => current.replace(pattern, ' '), text.replace(/\s+/g, ' '));
  return [...rest.matchAll(/.{0,40}\bdevis\b.{0,20}/gi)].map((match) => match[0]);
}

const NUMBER_WORDS = 'deux|trois|quatre|cinq|six|sept|huit|neuf|dix|douze|quinze|vingt|trente|quarante|cinquante|cent|mille|plusieurs|des dizaines de|des centaines de';
/** A number of requests, customers or leads: a figure nobody can check, never on the site. */
const COUNTED = new RegExp(
  `(?:\\d[\\d\\s\\u00a0\\u202f.,]*?\\s*(?:%\\s*(?:de|d’)\\s*)?|\\b(?:${NUMBER_WORDS})\\s+)(?:(?:nouvelles?|nouveaux|vraies?|vrais|autres)\\s+)?(?:demandes|clients|leads)\\b`,
  'i',
);

describe('the draft of the site', () => {
  it('has every planned page, one per trade with a demonstration', async () => {
    const site = await draftSite();
    expect(site.pages.map((page) => page.spec.path)).toEqual([
      '/',
      ...TRADE_PAGES,
      '/methode/',
      '/tarif/',
      '/faq/',
      '/demo/',
      '/demo/merci/',
      '/mentions-legales/',
      '/confidentialite/',
      '/cgv/',
      '/404.html',
    ]);
  });

  it('can publish a trade without a demonstration as an honest page, never indexed and without a frame', async () => {
    const config = structuredClone(siteConfig);
    config.demos.unavailable = 'preparing';
    const withoutDemo = ['terrasse', 'immobilier'];
    for (const trade of config.trades) if (withoutDemo.includes(trade.id)) trade.demo = null;
    const site = await buildSite(config, { mode: 'draft', demos: LOCAL_DEMOS, now: NOW });
    const preparing = config.trades.filter((trade) => trade.demo === null).map((trade) => `/estimateur-${trade.id}/`);
    expect(preparing).toEqual(['/estimateur-terrasse/', '/estimateur-immobilier/']);
    for (const path of preparing) {
      const page = site.pages.find((candidate) => candidate.spec.path === path);
      expect(page, path).toBeDefined();
      expect(page!.spec.index).toBe(false);
      const html = site.files.get(`${path.slice(1)}index.html`)!;
      expect(mainText(html)).toContain('démo en préparation');
      expect(html).not.toContain('<iframe');
      expect(html).not.toContain('embed.js');
    }
    const sitemap = site.files.get('sitemap.xml')!;
    expect(sitemap).not.toContain('estimateur-terrasse');
    expect(sitemap).not.toContain('estimateur-immobilier');
    expect(sitemap).toContain('estimateur-piscine');
  });

  it('gives every page one h1, its own title and its own description', async () => {
    const site = await draftSite();
    const titles = new Set<string>();
    const descriptions = new Set<string>();
    for (const page of site.pages) {
      expect(page.html.match(/<h1[\s>]/g), page.spec.path).toHaveLength(1);
      expect(page.html.startsWith('<!doctype html><html lang="fr">'), page.spec.path).toBe(true);
      titles.add(page.spec.title);
      descriptions.add(page.spec.description);
      expect(page.spec.description.length, page.spec.path).toBeLessThanOrEqual(170);
    }
    expect(titles.size).toBe(site.pages.length);
    expect(descriptions.size).toBe(site.pages.length);
  });

  it('is never indexable: noindex everywhere, robots.txt closed', async () => {
    const site = await draftSite();
    for (const page of site.pages) expect(page.html, page.spec.path).toContain('<meta name="robots" content="noindex">');
    expect(site.files.get('robots.txt')).toBe('User-agent: *\nDisallow: /\n');
    expect(site.files.get('_headers')).toContain('X-Robots-Tag: noindex');
  });

  it('follows the French typography and contains no forbidden wording, in the text and the metadata', async () => {
    const site = await draftSite();
    for (const page of site.pages) {
      const text = visibleText(page.html);
      expect(typographyIssues(text), page.spec.path).toEqual([]);
      expect(findForbiddenWording(text), page.spec.path).toEqual([]);
      const title = decodeEntities(/<title>([^<]*)<\/title>/.exec(page.html)?.[1] ?? '');
      const description = decodeEntities(/<meta name="description" content="([^"]*)">/.exec(page.html)?.[1] ?? '');
      expect(title, page.spec.path).not.toBe('');
      expect(description, page.spec.path).not.toBe('');
      expect(typographyIssues(`${title}\n${description}`), page.spec.path).toEqual([]);
    }
  });

  it('never claims what does not exist: no testimonial, counter, rating or urgency, no card payment', async () => {
    const site = await draftSite();
    const banned = [
      /témoignage/i,
      /avis client/i,
      /\d+\s*(?:artisans|clients|entreprises) (?:nous )?(?:font|ont|utilisent)/i,
      /déjà \d+/i,
      /plus que \d+/i,
      /places? restantes?/i,
      /★|☆|\/5\b/,
      /payer maintenant/i,
      /carte bancaire acceptée/i,
      /paiement sécurisé/i,
      /garanti(?:e|s)? (?:\d+|de résultat)/i,
      /hébergé en France/i,
      /SIRET/i,
    ];
    for (const page of site.pages.filter((page) => !page.spec.path.startsWith('/cgv') && !page.spec.path.startsWith('/mentions'))) {
      const text = mainText(page.html);
      for (const pattern of banned) expect(text, `${page.spec.path} ${pattern}`).not.toMatch(pattern);
    }
  });

  it('states the price, the payment by transfer and the VAT of a business in the VAT franchise', async () => {
    const site = await draftSite();
    const tarif = mainText(site.files.get('tarif/index.html')!);
    expect(tarif).toContain('945 € HT');
    expect(tarif).toContain('virement bancaire, sur facture');
    expect(tarif).toContain('Aucun paiement par carte');
    expect(tarif).toContain('1 134 €');
    expect(tarif).toContain('189 €');
    expect(tarif).toContain('à confirmer avec votre comptable');
    expect(tarif).toContain('sur devis');
    expect(tarif).toContain('fixé dans la proposition écrite');
  });

  it('serves pictures a browser can display: SVG files without a duplicate attribute', async () => {
    const site = await draftSite();
    const svgs = [...site.files].filter(([path]) => path.endsWith('.svg'));
    expect(svgs.length).toBeGreaterThanOrEqual(6);
    for (const [path, svg] of svgs) {
      expect(svg, path).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
      for (const tag of svg.match(/<[a-z]+\s[^>]*>/g) ?? []) {
        const names = [...tag.matchAll(/\s([a-z-]+)="/g)].map((match) => match[1]);
        expect(new Set(names).size, `${path} ${tag}`).toBe(names.length);
      }
    }
  });

  it('writes trade pages that do not repeat one another', async () => {
    const site = await draftSite();
    const sets = TRADE_PAGES.map((path) => shingles(mainText(site.files.get(`${path.slice(1)}index.html`)!)));
    // The template of the page (section titles, captions, call to action) is found on most of them (the page of
    // the agency has its own)…
    const counts = new Map<string, number>();
    for (const set of sets) for (const shingle of set) counts.set(shingle, (counts.get(shingle) ?? 0) + 1);
    const template = new Set([...counts].filter(([, count]) => count * 2 >= sets.length).map(([shingle]) => shingle));
    for (const [i, set] of sets.entries()) {
      expect(share([...set].filter((shingle) => template.has(shingle)), set), TRADE_PAGES[i]).toBeLessThan(0.35);
      // …and what is left belongs to the trade: another page shares little of it.
      const own = [...set].filter((shingle) => !template.has(shingle));
      for (const [j, other] of sets.entries()) {
        if (i !== j) expect(share(own.filter((shingle) => other.has(shingle)), own), `${TRADE_PAGES[i]} / ${TRADE_PAGES[j]}`).toBeLessThan(0.15);
      }
    }
  });

  it('never calls the result of the estimator a quote, nor counts requests, customers or leads', async () => {
    // The two checks find what they are meant to find…
    expect(resultCalledQuote('Vos visiteurs obtiennent un devis en ligne.')).toHaveLength(1);
    expect(resultCalledQuote('Le devis affiché est indicatif.')).toHaveLength(1);
    expect(resultCalledQuote('Un poste s’affiche « sur devis » ; le taux définitif reste celui de votre devis.')).toEqual([]);
    expect('30 demandes par mois').toMatch(COUNTED);
    expect('+40 % de clients').toMatch(COUNTED);
    expect('plusieurs nouveaux clients').toMatch(COUNTED);
    expect('1 200 leads').toMatch(COUNTED);
    expect('trois clients').toMatch(COUNTED);
    expect('Demandes de valeurs foncières (DGFiP)').not.toMatch(COUNTED);
    // …and no page says either.
    const site = await draftSite();
    for (const trade of site.ctx.ready) {
      const text = pageText(site.files.get(`${trade.path.slice(1)}index.html`)!);
      expect(resultCalledQuote(text), trade.path).toEqual([]);
      expect(text, trade.path).not.toMatch(COUNTED);
    }
  });

  it('presents the estimator of an agency as a range of value from aggregated sales, never as a priced job', async () => {
    const site = await draftSite();
    const html = site.files.get('estimateur-immobilier/index.html')!;
    const text = mainText(html);
    expect(text).toContain('Comment la fourchette est construite');
    expect(text).toContain('ventes DVF agrégées');
    expect(text).toContain('Données de marché de la configuration');
    expect(text).toContain('Fourchette de valeur');
    expect(text).toContain('votre agence');
    expect(text).toContain('Chargement de la démo…');
    expect(text).toContain('ni expertise ni avis de valeur signé');
    for (const wording of ['TTC', 'TVA', 'Comment le prix est construit', 'démo 3D', 'grille de prix', 'votre entreprise', 'chantier']) {
      expect(text, wording).not.toContain(wording);
    }
    // The other trades keep the price of a job, with its VAT.
    for (const trade of site.ctx.ready.filter((candidate) => candidate.id !== 'immobilier')) {
      const other = mainText(site.files.get(`${trade.path.slice(1)}index.html`)!);
      expect(other, trade.id).toContain('Comment le prix est construit');
      expect(other, trade.id).toContain('Règles de TVA de la configuration');
      expect(other, trade.id).toContain('Chargement de la démo 3D…');
    }
  });

  it('lists each VAT rule of a trade with its rate, and each question once', async () => {
    const site = await draftSite();
    for (const [id, sample] of site.ctx.samples) {
      if (sample.estimate.valuation) continue;
      for (const rule of sample.vatRules) expect(rule, id).toMatch(/\d\s*%/);
    }
    expect(mainText(site.files.get('estimateur-photovoltaique/index.html')!)).toMatch(/Installation photovoltaïque\s:\s20\s%/);
    // The shapes of a shell and of a concrete pool: one question « Quelle forme ? » with every shape.
    const piscine = mainText(site.files.get('estimateur-piscine/index.html')!);
    expect(piscine.match(/Quelle forme\s\?/g)).toHaveLength(2); // the list of questions and the example request
    expect(piscine).toMatch(/Quelle forme\s\? Rectangle, Angles arrondis, Escalier roman, Forme libre/);
  });

  it('dates the aid mention of a trade page with the schedule behind the amounts of its estimate', async () => {
    const site = await draftSite();
    const toiture = site.ctx.samples.get('toiture')!;
    const date = toiture.estimate.energy?.aidsScheduleDate;
    expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const [year, month, day] = date!.split('-');
    const aides = toiture.mentions.find((mention) => mention.id === 'aides');
    expect(aides?.text).toContain(`${day}/${month}/${year}`);
    expect(mainText(site.files.get('estimateur-toiture/index.html')!)).toContain(`${day}/${month}/${year}`);
    // A trade without aid shows no aid mention.
    expect(site.ctx.samples.get('pergola')!.mentions.map((mention) => mention.id)).not.toContain('aides');
  });

  it('publishes in production only the trades whose demonstration has a public address', async () => {
    const config = completedConfig();
    config.demos.urls['demo-immobilier'] = null;
    const site = await buildSite(config, { mode: 'draft', demos: { kind: 'config' }, now: NOW });
    const paths = site.pages.map((page) => page.spec.path);
    expect(paths).not.toContain('/estimateur-immobilier/');
    expect(paths.filter((path) => path.startsWith('/estimateur-'))).toHaveLength(14);
    const sitemap = sitemapXml({ ...site.ctx, mode: 'production' }, site.pages.map((page) => page.spec));
    expect(sitemap).toContain('/estimateur-photovoltaique/');
    expect(sitemap).not.toContain('immobilier');
  });

  it('shows on each trade page an example request built by the real lead builder, with a fictitious visitor', async () => {
    const site = await draftSite();
    for (const [id, sample] of site.ctx.samples) {
      expect(sample.lead.receipt.reference, id).toMatch(REFERENCE_PATTERN);
      expect(sample.lead.contact.email, id).toMatch(/\.example$/);
      expect(sample.lead.contact.phone, id).toMatch(/^01 99 00 \d\d \d\d$/);
      const html = site.files.get(`estimateur-${id}/index.html`)!;
      expect(html).toContain(sample.lead.receipt.reference);
      expect(html).toContain('camille@exemple.example');
      expect(html).not.toContain('Entreprise Démo SARL');
    }
  });

  it('embeds each demonstration with embed.js from its own origin, in a frame that keeps its height', async () => {
    const site = await draftSite();
    for (const trade of site.ctx.ready) {
      const html = site.files.get(`estimateur-${trade.id}/index.html`)!;
      expect(html).toContain(`<script src="http://${trade.demo!.clientId}.localhost:5999/embed.js" async data-target="#demo-${trade.id}"`);
      expect(html).toContain(`id="demo-${trade.id}"`);
      expect(site.css).toContain(`.demo__frame--${trade.id}{min-height:`);
    }
  });

  it('lists only the indexable pages in the sitemap, never a demonstration or a legal page', async () => {
    const site = await draftSite();
    const sitemap = site.files.get('sitemap.xml')!;
    const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
    expect(locs).toEqual(
      ['/', ...TRADE_PAGES, '/methode/', '/tarif/', '/faq/', '/demo/'].map((path) => `https://www.estimateur-3d.example${path}`),
    );
    expect(sitemap).not.toContain('localhost');
  });

  it('allows in its CSP its own files, its inline style by hash and the demonstrations, nothing else', async () => {
    const site = await draftSite();
    const csp = contentSecurityPolicy(site.ctx, site.css);
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain(`style-src ${styleHash(site.css)}`);
    expect(csp).not.toContain('unsafe-inline');
    expect(csp).not.toContain('unsafe-eval');
    expect(csp).toContain("frame-ancestors 'none'");
    const demos = site.ctx.ready.map((trade) => trade.demo!.origin).sort();
    expect(csp).toContain(`frame-src ${demos.join(' ')}`);
    expect(csp).toContain(`script-src 'self' ${demos.join(' ')}`);
    for (const page of site.pages) expect(page.html).toContain(`<style>${site.css}</style>`);
  });

  it('puts the trade of the page in the call to action and nothing personal in any URL', async () => {
    const site = await draftSite();
    const pergola = site.files.get('estimateur-pergola/index.html')!;
    expect(pergola).toContain('href="/demo/?metier=pergola"');
    for (const page of site.pages) {
      for (const match of page.html.matchAll(/href="([^"]*\?[^"]*)"/g)) expect(match[1], page.spec.path).toMatch(/^\/demo\/\?metier=[a-z-]+$/);
    }
    const form = site.files.get('demo/index.html')!;
    expect(form).toContain('method="post"');
    expect(form).not.toMatch(/<input[^>]*type="checkbox"[^>]*checked/);
  });
});

describe('the production build', () => {
  it('fails with the current configuration, listing what is missing, legal identity first', async () => {
    const error = await buildSite(siteConfig, { mode: 'production', demos: { kind: 'config' }, now: NOW }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ProductionBlockedError);
    const blockers = (error as ProductionBlockedError).blockers.join('\n');
    expect(blockers).toContain('publisher.name');
    expect(blockers).toContain('publisher.address');
    expect(blockers).toContain('champ(s) « À COMPLÉTER »');
    expect(blockers).toContain('demos.home');
  });

  it('fails as long as a single legal field is open, even with everything else decided', async () => {
    const config = completedConfig();
    const fields = { ...config.legal.fields };
    delete fields['tribunal compétent'];
    config.legal.fields = fields;
    const error = await buildSite(config, { mode: 'production', demos: { kind: 'config' }, now: NOW }).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ProductionBlockedError);
    expect((error as ProductionBlockedError).blockers).toContain('/cgv/ : 1 champ(s) « À COMPLÉTER » dans le brouillon juridique.');
  });

  it('never uses the local demonstration server', async () => {
    await expect(buildSite(completedConfig(), { mode: 'production', demos: LOCAL_DEMOS, now: NOW })).rejects.toThrow('demos.urls');
  });

  it('is indexable, lists its sitemap and describes the organisation once its identity is settled', async () => {
    const site = await buildSite(completedConfig(), { mode: 'draft', demos: { kind: 'config' }, now: NOW });
    const ctx = { ...site.ctx, mode: 'production' as const };
    const home = site.pages.find((page) => page.spec.path === '/')!.spec;
    const legal = site.pages.find((page) => page.spec.path === '/cgv/')!.spec;
    expect(renderHead(ctx, home, site.css)).not.toContain('noindex');
    expect(renderHead(ctx, home, site.css)).toContain('"@type":"Organization"');
    expect(renderHead(ctx, legal, site.css)).toContain('noindex');
    expect(robotsTxt(ctx)).toContain('Sitemap: https://www.estimateur-3d.example/sitemap.xml');
    expect(sitemapXml(ctx, site.pages.map((page) => page.spec))).not.toContain('/cgv/');
    expect(contentSecurityPolicy(ctx, site.css)).toContain('upgrade-insecure-requests');
    expect(contentSecurityPolicy(ctx, site.css)).toContain('https://demo-pergola.estimateur-3d.example');
  });
});

describe('minifyCss', () => {
  it('keeps the spaces that calc() and clamp() need', () => {
    expect(minifyCss('h1 {\n  font-size: clamp(1rem, 1rem + 2vw, 3rem); /* x */\n}\nli + li { margin: 0 }')).toBe(
      'h1{font-size:clamp(1rem,1rem + 2vw,3rem)}li + li{margin:0}',
    );
  });

});
