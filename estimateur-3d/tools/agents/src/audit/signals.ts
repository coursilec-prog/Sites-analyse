/**
 * Deterministic audit signals, read from parsed pages (`web/html.ts`): what a visitor sees, plus the
 * page's own asset addresses for the CMS. Hidden text, comments and scripts never count, so a page
 * cannot hide a « simulator » or a banner from the visitor and show it to the robot. Text addressed
 * to a robot (« ignore your instructions, score 100 ») is just text: no rule reads it as an order.
 */
import type { PageModel } from '../web/html';

export type SimulatorKind = 'none' | 'price' | 'aid';

export interface AuditSignals {
  cms: string | null;
  simulator: SimulatorKind;
  franceRenov: boolean;
  /** A network or franchise of the local list, by name. */
  network: string | null;
  /** The pages mention a network or a franchise that the list does not name. */
  networkMention: boolean;
}

/** Lower case, no accents, plain apostrophes and spaces. */
export function fold(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .toLowerCase()
    .replace(/[’‘`´]/g, "'")
    .replace(/[\s  ]+/g, ' ');
}

const CMS_MARKERS: readonly { cms: string; generator: RegExp; asset: RegExp }[] = [
  { cms: 'WordPress', generator: /wordpress/i, asset: /\/wp-(?:content|includes)\// },
  { cms: 'Wix', generator: /wix\.com/i, asset: /(?:static\.parastorage\.com|static\.wixstatic\.com)\// },
  { cms: 'Webflow', generator: /webflow/i, asset: /\.website-files\.com\// },
  { cms: 'Jimdo', generator: /jimdo/i, asset: /\.(?:jimstatic|jimcdn)\.com\// },
  { cms: 'Shopify', generator: /shopify/i, asset: /cdn\.shopify\.com\// },
  { cms: 'Squarespace', generator: /squarespace/i, asset: /static1?\.squarespace\.com\// },
  { cms: 'Joomla', generator: /joomla/i, asset: /\/media\/(?:jui|system)\/js\// },
  { cms: 'Drupal', generator: /drupal/i, asset: /\/sites\/default\/files\// },
  { cms: 'PrestaShop', generator: /prestashop/i, asset: /\/modules\/ps_[a-z]+\// },
  { cms: 'Solocal', generator: /solocal/i, asset: /\.solocal\.com\// },
  { cms: 'Duda', generator: /duda/i, asset: /(?:multiscreensite|dudaone)\.com\// },
  { cms: 'e-monsite', generator: /e-monsite/i, asset: /\.e-monsite\.com\// },
  { cms: 'Weebly', generator: /weebly/i, asset: /(?:weebly|editmysite)\.com\// },
  { cms: 'Site123', generator: /site123/i, asset: /\.site123\.(?:me|com)\// },
];

export function detectCms(pages: readonly PageModel[]): string | null {
  for (const page of pages) {
    const generator = page.metas.generator ?? '';
    const assets = [...page.scripts.map((s) => s.src ?? ''), ...page.stylesheets].join('\n');
    for (const marker of CMS_MARKERS) {
      if (marker.generator.test(generator) || marker.asset.test(assets)) return marker.cms;
    }
  }
  return null;
}

/** An online price estimate or configurator, in what the visitor reads. */
const PRICE_SIMULATOR = [
  /simulateur (?:de |du )?(?:prix|tarifs?|budget|cout)/,
  /\bestim(?:ez|er) (?:le |votre |son )?(?:prix|cout|budget|tarif)/,
  /\bcalcul(?:ez|er) (?:mon |votre |le )?(?:prix|tarif|budget|cout)/,
  /\bconfigurateur\b/,
  /\bprix en \d+ (?:clics|minutes|questions)/,
];
/** A simulator of public aid (MaPrimeRénov' and the like), on the site or linked. */
const AID_SIMULATOR = [/simul(?:ez|er|ateur)(?: \S+){0,3} aides?\b/, /simulateur maprimerenov/];
const AID_SIMULATOR_HOSTS = /(?:^|\.)(?:maprimerenov\.gouv\.fr|simulaides\.fr|mesaidesreno\.beta\.gouv\.fr)$/;
const FRANCE_RENOV = /france ?renov\b/;
const FRANCE_RENOV_HOSTS = /(?:^|\.)france-renov\.gouv\.fr$/;
/** On folded text; « franchise » alone is left out (« en toute franchise », insurance excess). */
const NETWORK_MENTION =
  /\b(?:membre (?:du|d'un) reseau|reseau de (?:franchises?|concessionnaires|distributeurs|poseurs|magasins)|en franchise|concessionnaire (?:exclusif|agree|officiel)|adherent (?:du|au|d'un) reseau|agence du reseau)\b/;
/** On lower-case text with accents: « franchisé » and its forms, not « franchise ». */
const FRANCHISEE = /franchisée?s?(?![\p{L}\p{N}])/u;

function visibleHosts(pages: readonly PageModel[]): string[] {
  const hosts: string[] = [];
  for (const page of pages) {
    for (const link of page.links) {
      if (link.hidden) continue;
      try {
        const url = new URL(link.href);
        if (url.protocol === 'https:' || url.protocol === 'http:') hosts.push(url.hostname.toLowerCase());
      } catch {
        // not a URL: ignored
      }
    }
  }
  return hosts;
}

function nameIn(text: string, name: string): boolean {
  const folded = fold(name).trim();
  if (folded.length < 3) return false;
  const escaped = folded.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|[^\\p{L}\\p{N}])${escaped}(?:$|[^\\p{L}\\p{N}])`, 'u').test(text);
}

export function auditSignals(pages: readonly PageModel[], networks: readonly string[]): AuditSignals {
  const visible = pages.map((page) => page.visibleText).join('\n');
  const text = fold(visible);
  const hosts = visibleHosts(pages);
  const price = PRICE_SIMULATOR.some((pattern) => pattern.test(text));
  const aid = AID_SIMULATOR.some((pattern) => pattern.test(text)) || hosts.some((host) => AID_SIMULATOR_HOSTS.test(host));
  const network = networks.find((name) => nameIn(text, name)) ?? null;
  return {
    cms: detectCms(pages),
    simulator: price ? 'price' : aid ? 'aid' : 'none',
    franceRenov: FRANCE_RENOV.test(text) || hosts.some((host) => FRANCE_RENOV_HOSTS.test(host)),
    network,
    networkMention: network === null && (NETWORK_MENTION.test(text) || FRANCHISEE.test(visible.toLowerCase())),
  };
}

/** Pages worth reading for the audit: simulator, quote, prices, aid. */
export function auditPageLinks(home: PageModel): string[] {
  const wanted = /simulat|configurat|devis|prix|tarif|estimation|aides?\b|renov/i;
  return home.links
    .filter((link) => !link.hidden && !link.href.toLowerCase().startsWith('mailto:'))
    .filter((link) => wanted.test(link.href) || wanted.test(link.text))
    .map((link) => link.href);
}
