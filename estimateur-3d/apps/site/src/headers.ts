/**
 * `_headers` of the site (Cloudflare Pages format, also read by the local server).
 *
 * The policy of the estimator (`buildHeadersFile` of `@e3d/lead`) does not fit a page that frames
 * it: the site gets its own, as strict: nothing but its own files, its inline style (by hash), and
 * the origins of the demonstrations it embeds (`embed.js` and the iframe). No other origin is
 * reachable from the browser.
 */
import { createHash } from 'node:crypto';
import type { PageSpec, SiteContext } from './page';

export function styleHash(css: string): string {
  return `'sha256-${createHash('sha256').update(css, 'utf8').digest('base64')}'`;
}

function originOf(url: string): string | null {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' ? parsed.origin : null;
  } catch {
    return null;
  }
}

/** Origins of the demonstrations framed by the site. */
export function demoOrigins(ctx: SiteContext): string[] {
  return [...new Set(ctx.ready.flatMap((trade) => (trade.demo ? [trade.demo.origin] : [])))].sort();
}

export function contentSecurityPolicy(ctx: SiteContext, css: string): string {
  const demos = demoOrigins(ctx);
  const endpoint = originOf(ctx.formAction);
  const self = (extra: (string | null)[]): string => ["'self'", ...extra.filter((value): value is string => value !== null)].join(' ');
  const directives = [
    "default-src 'none'",
    `script-src ${self(demos)}`,
    `style-src ${styleHash(css)}`,
    "img-src 'self'",
    `frame-src ${demos.length > 0 ? demos.join(' ') : "'none'"}`,
    `connect-src ${self([endpoint])}`,
    `form-action ${self([endpoint])}`,
    "base-uri 'none'",
    "frame-ancestors 'none'",
  ];
  if (ctx.mode === 'production') directives.push('upgrade-insecure-requests');
  return directives.join('; ');
}

export function headersFile(ctx: SiteContext, css: string, pages: readonly PageSpec[]): string {
  const lines = [
    '/*',
    `  Content-Security-Policy: ${contentSecurityPolicy(ctx, css)}`,
    '  X-Content-Type-Options: nosniff',
    '  Referrer-Policy: strict-origin-when-cross-origin',
    '  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()',
    '  Cross-Origin-Opener-Policy: same-origin',
  ];
  // A draft is never indexed, whatever the page.
  if (ctx.mode !== 'production') lines.push('  X-Robots-Tag: noindex');
  lines.push('', '/assets/*', '  Cache-Control: public, max-age=31536000, immutable');
  if (ctx.mode === 'production') {
    for (const page of pages) {
      if (!page.index) lines.push('', page.path, '  X-Robots-Tag: noindex');
    }
  }
  return `${lines.join('\n')}\n`;
}
