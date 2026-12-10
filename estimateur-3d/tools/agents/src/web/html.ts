/**
 * Reads an untrusted HTML page into plain data, with the WHATWG parser (parse5): the tree is the one
 * a browser would build, whatever the markup tricks. Nothing is executed, nothing is fetched.
 *
 * - Visible text only: scripts, styles, templates, comments and hidden elements (`hidden`,
 *   `aria-hidden`, `display:none`, `visibility:hidden`, zero size or opacity, off-screen) are kept
 *   apart and never used as data.
 * - Links are resolved against the page address; `<base>` is ignored (a trap page can point it to
 *   another site).
 * - Addresses protected by Cloudflare (`data-cfemail`) are decoded.
 */
import { parse } from 'parse5';
import type { DefaultTreeAdapterTypes } from 'parse5';

type Node = DefaultTreeAdapterTypes.Node;
type Element = DefaultTreeAdapterTypes.Element;

export interface PageLink {
  href: string;
  text: string;
  hidden: boolean;
}

export interface PageModel {
  url: string;
  title: string;
  lang: string | null;
  visibleText: string;
  hiddenText: string;
  comments: string[];
  links: PageLink[];
  /** `name` or `property` (lower case) → content. */
  metas: Record<string, string>;
  scripts: { src: string | null; type: string; inline: string }[];
  jsonLd: unknown[];
  /** Inline `<style>` blocks and `style` attributes. */
  styles: string[];
  stylesheets: string[];
  cfEmails: string[];
  iframes: string[];
}

const SKIP_TEXT = new Set(['script', 'style', 'noscript', 'template', 'textarea', 'select', 'option', 'iframe', 'object', 'svg', 'math', 'title', 'head']);
const BLOCK = new Set([
  'address', 'article', 'aside', 'blockquote', 'br', 'dd', 'div', 'dl', 'dt', 'fieldset', 'figcaption', 'figure', 'footer',
  'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr', 'li', 'main', 'nav', 'ol', 'p', 'pre', 'section', 'table',
  'td', 'th', 'tr', 'ul', 'label', 'button',
  // A link is a word boundary too: « Écrivez-nous<a>contact@…</a> » must not glue the two.
  'a',
]);
const HIDING_STYLE =
  /display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0(?:\.0+)?\s*(?:;|$)|font-size\s*:\s*0(?:px|em|rem|%)?\s*(?:;|$)|(?:width|height)\s*:\s*0(?:px)?\s*(?:;|$)|(?:left|top|text-indent|margin-left)\s*:\s*-\d{3,}px|clip\s*:\s*rect\(\s*0/i;

const MAX_TEXT = 300_000;
const MAX_LINKS = 1000;
const MAX_INLINE = 100_000;

function attr(element: Element, name: string): string | null {
  return element.attrs.find((a) => a.name === name)?.value ?? null;
}

function isHiddenElement(element: Element): boolean {
  if (attr(element, 'hidden') !== null) return true;
  if ((attr(element, 'aria-hidden') ?? '').toLowerCase() === 'true') return true;
  if (element.tagName === 'input' && (attr(element, 'type') ?? '').toLowerCase() === 'hidden') return true;
  const style = attr(element, 'style');
  return style !== null && HIDING_STYLE.test(style);
}

function resolve(href: string, base: string): string | null {
  try {
    const url = new URL(href.trim(), base);
    url.hash = '';
    return url.href;
  } catch {
    return null;
  }
}

/** Cloudflare email protection: first byte is the key, the others are XOR-ed with it. */
export function decodeCloudflareEmail(hex: string): string | null {
  if (!/^(?:[0-9a-f]{2}){2,}$/i.test(hex)) return null;
  const key = Number.parseInt(hex.slice(0, 2), 16);
  let out = '';
  for (let i = 2; i < hex.length; i += 2) out += String.fromCharCode(Number.parseInt(hex.slice(i, i + 2), 16) ^ key);
  return out;
}

function textOf(node: Node): string {
  if (node.nodeName === '#text') return (node as DefaultTreeAdapterTypes.TextNode).value;
  if (!('childNodes' in node)) return '';
  return (node.childNodes as Node[]).map(textOf).join(' ');
}

function collapse(text: string): string {
  return text.replace(/[\s  ]+/g, ' ').trim();
}

export function parsePage(html: string, url: string): PageModel {
  const document = parse(html);
  const visible: string[] = [];
  const hidden: string[] = [];
  const model: PageModel = {
    url,
    title: '',
    lang: null,
    visibleText: '',
    hiddenText: '',
    comments: [],
    links: [],
    metas: {},
    scripts: [],
    jsonLd: [],
    styles: [],
    stylesheets: [],
    cfEmails: [],
    iframes: [],
  };
  let visibleSize = 0;

  const walk = (node: Node, isHidden: boolean, skipText: boolean): void => {
    if (node.nodeName === '#comment') {
      model.comments.push((node as DefaultTreeAdapterTypes.CommentNode).data.slice(0, 2000));
      return;
    }
    if (node.nodeName === '#text') {
      const value = (node as DefaultTreeAdapterTypes.TextNode).value;
      if (skipText) return;
      if (isHidden) hidden.push(value);
      else if (visibleSize < MAX_TEXT) {
        visible.push(value);
        visibleSize += value.length;
      }
      return;
    }
    if (!('tagName' in node)) {
      if ('childNodes' in node) for (const child of node.childNodes as Node[]) walk(child, isHidden, skipText);
      return;
    }
    const element = node as Element;
    const tag = element.tagName;
    const hiddenHere = isHidden || isHiddenElement(element);
    const style = attr(element, 'style');
    if (style) model.styles.push(style.slice(0, 5000));
    switch (tag) {
      case 'html':
        model.lang = attr(element, 'lang');
        break;
      case 'title':
        if (!model.title) model.title = collapse(textOf(element)).slice(0, 300);
        break;
      case 'meta': {
        const name = (attr(element, 'name') ?? attr(element, 'property') ?? attr(element, 'http-equiv') ?? '').toLowerCase();
        const content = attr(element, 'content');
        if (name && content !== null && !(name in model.metas)) model.metas[name] = content.slice(0, 1000);
        break;
      }
      case 'link': {
        const rel = (attr(element, 'rel') ?? '').toLowerCase();
        const href = attr(element, 'href');
        if (rel.split(/\s+/).includes('stylesheet') && href) {
          const resolved = resolve(href, url);
          if (resolved) model.stylesheets.push(resolved);
        }
        break;
      }
      case 'script': {
        const type = (attr(element, 'type') ?? '').toLowerCase();
        const src = attr(element, 'src');
        const inline = textOf(element).slice(0, MAX_INLINE);
        model.scripts.push({ src: src ? resolve(src, url) : null, type, inline });
        if (type === 'application/ld+json') {
          try {
            model.jsonLd.push(JSON.parse(inline));
          } catch {
            // An invalid block is ignored.
          }
        }
        break;
      }
      case 'style':
        model.styles.push(textOf(element).slice(0, MAX_INLINE));
        break;
      case 'iframe': {
        const src = attr(element, 'src');
        const resolved = src ? resolve(src, url) : null;
        if (resolved) model.iframes.push(resolved);
        break;
      }
      case 'a': {
        const href = attr(element, 'href');
        if (href !== null && model.links.length < MAX_LINKS) {
          const lower = href.trim().toLowerCase();
          const resolved = lower.startsWith('mailto:') ? href.trim() : resolve(href, url);
          if (resolved) model.links.push({ href: resolved, text: collapse(textOf(element)).slice(0, 200), hidden: hiddenHere });
          const fragment = /\/cdn-cgi\/l\/email-protection#([0-9a-f]+)/i.exec(href)?.[1];
          if (fragment && !hiddenHere) {
            const decoded = decodeCloudflareEmail(fragment);
            if (decoded) model.cfEmails.push(decoded);
          }
        }
        break;
      }
      default:
        break;
    }
    const cf = attr(element, 'data-cfemail');
    if (cf && !hiddenHere) {
      const decoded = decodeCloudflareEmail(cf);
      if (decoded) model.cfEmails.push(decoded);
    }
    const children = tag === 'template' ? (element as DefaultTreeAdapterTypes.Template).content.childNodes : element.childNodes;
    const skipChildren = skipText || SKIP_TEXT.has(tag);
    if (BLOCK.has(tag)) (hiddenHere ? hidden : visible).push(' ');
    for (const child of children as Node[]) walk(child, hiddenHere, skipChildren);
    if (BLOCK.has(tag)) (hiddenHere ? hidden : visible).push(' ');
  };

  walk(document as unknown as Node, false, false);
  model.visibleText = collapse(visible.join(''));
  model.hiddenText = collapse(hidden.join(' ')).slice(0, MAX_TEXT);
  return model;
}
