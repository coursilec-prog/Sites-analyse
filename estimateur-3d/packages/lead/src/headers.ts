/**
 * Generators for the deployment tool: the `_headers` file of the Pages project
 * and the variables of the Function derived from a client config.
 * Note: `_headers` does not apply to the responses of Pages Functions; `handleLead` sets its own.
 */
import type { ClientConfig } from '@e3d/core';
import type { Env } from './env';

export type CspDirective =
  | 'default-src' | 'script-src' | 'style-src' | 'img-src' | 'font-src' | 'connect-src'
  | 'frame-src' | 'worker-src' | 'base-uri' | 'form-action' | 'object-src';

export interface HeadersFileOptions {
  /** Value of `X-Robots-Tag` (`'noindex'` for a demo). Omitted when absent or false. */
  robots?: string | false;
  /** Paths of the content-hashed assets, cached as immutable. Default: `['/assets/*']` (Vite). */
  hashedAssetPaths?: string[];
  /** `max-age` of `/embed.js`, in seconds: stable URL, short cache. Default 300. */
  embedMaxAge?: number;
  /** Extra sources per directive, added to the defaults (for example a geocoding API in `connect-src`). */
  extraCsp?: Partial<Record<CspDirective, string[]>>;
  /**
   * The page loads the anti-robot widget (default). `false` (a page whose form sends nothing, such as a
   * prospect demonstration) leaves its host out of `script-src` and `frame-src`.
   */
  antiRobot?: boolean;
  /**
   * Folder the page is served from, `/` by default. Every rule is written under it (`/d/<token>/*`), so
   * that the rules of several pages can share the `_headers` file of one Pages project.
   */
  basePath?: string;
  /** The output ships `/embed.js` (default). `false` drops its rule. */
  embedScript?: boolean;
}

type HeadersFileConfig = Pick<ClientConfig, 'domain'> & Partial<Pick<ClientConfig, 'analytics'>>;

const TURNSTILE = 'https://challenges.cloudflare.com';

/** `https://www.client.fr`, or a CSP host wildcard such as `https://*.filesusr.com` (Wix HTML element). */
const FRAME_ANCESTOR = /^https?:\/\/(?:\*\.)?[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)*(?::\d{1,5})?$/;
/**
 * Suffixes a host wildcard may use: only frames that cannot be listed one by one (`filesusr.com`, the
 * HTML element of Wix sites, is not a public suffix). `https://*.com`, `https://*.co.uk` or
 * `https://*.pages.dev` would let every site frame the estimator. Same list as `matchOrigin` in `@e3d/embed`.
 */
const WILDCARD_FRAME_SUFFIXES: readonly string[] = ['filesusr.com'];

function frameAncestor(origin: string): string {
  const value = assertValid(FRAME_ANCESTOR, origin.trim().toLowerCase().replace(/\/$/, ''), 'embed origin');
  const wildcard = /^https?:\/\/\*\.(.+)$/.exec(value);
  if (wildcard && !WILDCARD_FRAME_SUFFIXES.includes(wildcard[1] ?? '')) {
    throw new Error(
      `buildHeadersFile: invalid embed origin: ${JSON.stringify(value)} (host wildcard allowed only on ${WILDCARD_FRAME_SUFFIXES.join(', ')})`,
    );
  }
  return value;
}
const CSP_SOURCE = /^[A-Za-z0-9'*:/._-]+$/;
/** `/` or `/d/abc/`: segments of plain characters, never `.` or `..`. */
const BASE_PATH = /^\/(?:(?!\.{1,2}\/)[A-Za-z0-9._-]+\/)*$/;
const HEADER_VALUE = /^[\x20-\x7e]+$/;
const ASSET_PATH = /^\/[A-Za-z0-9/._*:-]*$/;

function assertValid(pattern: RegExp, value: string, what: string): string {
  if (!pattern.test(value)) throw new Error(`buildHeadersFile: invalid ${what}: ${JSON.stringify(value)}`);
  return value;
}

function unique(values: string[]): string[] {
  return [...new Set(values)];
}

/** The policy as a single header value. `frame-ancestors` is `'self'` plus `domain.embedOrigins`, nothing else. */
export function buildContentSecurityPolicy(config: HeadersFileConfig, options: HeadersFileOptions = {}): string {
  const directives: Record<CspDirective, string[]> = {
    'default-src': ["'self'"],
    'script-src': options.antiRobot === false ? ["'self'"] : ["'self'", TURNSTILE],
    'style-src': ["'self'", "'unsafe-inline'"],
    'img-src': ["'self'", 'data:', 'blob:'],
    'font-src': ["'self'"],
    'connect-src': ["'self'"],
    'frame-src': options.antiRobot === false ? ["'none'"] : [TURNSTILE],
    'worker-src': ["'self'", 'blob:'],
    'base-uri': ["'self'"],
    'form-action': ["'self'"],
    'object-src': ["'none'"],
  };
  if (config.analytics === 'cf-web-analytics') {
    directives['script-src'].push('https://static.cloudflareinsights.com');
    directives['connect-src'].push('https://cloudflareinsights.com');
  }
  for (const [directive, sources] of Object.entries(options.extraCsp ?? {})) {
    const target = directives[directive as CspDirective];
    if (!target) throw new Error(`buildHeadersFile: unknown CSP directive: ${JSON.stringify(directive)}`);
    for (const source of sources ?? []) target.push(assertValid(CSP_SOURCE, source, 'CSP source'));
  }
  const ancestors = config.domain.embedOrigins.map(frameAncestor);
  const parts = Object.entries(directives).map(([directive, sources]) => `${directive} ${unique(sources).join(' ')}`);
  parts.push(`frame-ancestors ${unique(["'self'", ...ancestors]).join(' ')}`);
  return parts.join('; ');
}

/**
 * Content of the Pages `_headers` file: CSP with `frame-ancestors` limited to `domain.embedOrigins`,
 * `nosniff`, `Referrer-Policy`, HSTS, `Permissions-Policy`, immutable cache on hashed assets, short cache on `/embed.js`,
 * and an optional `X-Robots-Tag`. Throws on a value that could break or inject a header.
 * A page served from a sub-folder (`basePath`) gets its rules under that folder.
 */
export function buildHeadersFile(config: HeadersFileConfig, options: HeadersFileOptions = {}): string {
  const global = [
    `Content-Security-Policy: ${buildContentSecurityPolicy(config, options)}`,
    'X-Content-Type-Options: nosniff',
    'Referrer-Policy: strict-origin-when-cross-origin',
    // HTTPS only on this host for a year. No `includeSubDomains`: the estimator may sit on the client's apex domain.
    'Strict-Transport-Security: max-age=31536000',
    // Features the page never uses (full screen stays allowed: presentation mode).
    'Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  ];
  if (options.robots) global.push(`X-Robots-Tag: ${assertValid(HEADER_VALUE, options.robots, 'X-Robots-Tag')}`);

  const base = assertValid(BASE_PATH, options.basePath ?? '/', 'base path');
  const under = (path: string): string => `${base}${path.slice(1)}`;
  const blocks: [string, string[]][] = [[under('/*'), global]];
  for (const path of options.hashedAssetPaths ?? ['/assets/*']) {
    blocks.push([under(assertValid(ASSET_PATH, path, 'asset path')), ['Cache-Control: public, max-age=31536000, immutable']]);
  }
  if (options.embedScript !== false) {
    const embedMaxAge = options.embedMaxAge ?? 300;
    if (!Number.isInteger(embedMaxAge) || embedMaxAge < 0) throw new Error('buildHeadersFile: invalid embedMaxAge');
    blocks.push([under('/embed.js'), [`Cache-Control: public, max-age=${embedMaxAge}`]]);
  }

  return `${blocks.map(([path, lines]) => `${path}\n${lines.map((line) => `  ${line}`).join('\n')}`).join('\n\n')}\n`;
}

export interface PagesVariables {
  /** Plain variables (`wrangler.toml` `[vars]` or dashboard). */
  vars: Partial<Record<keyof Env, string>>;
  /** Names of the secrets to set by hand with `wrangler pages secret put`. Never stored in the repository. */
  secrets: (keyof Env)[];
}

export interface PagesVariablesOptions {
  /**
   * `LEAD_FROM`, required by `resolveConfig` but absent from `ClientConfig`: the sender validated in the
   * email service. Added to `vars` when given.
   */
  leadFrom?: string;
}

/** Maps a client config to the environment of the Function. Secrets are only named, never valued. */
export function buildPagesVariables(config: ClientConfig, options: PagesVariablesOptions = {}): PagesVariables {
  const vars: PagesVariables['vars'] = {
    LEAD_CHANNEL: config.leads.channel,
    LEAD_RECIPIENTS: config.leads.recipients.join(','),
    COMPANY_NAME: config.brand.name,
    ALLOWED_ORIGINS: `https://${config.domain.host}`,
    CONFIRMATION_TO_PROSPECT: String(config.leads.confirmationToProspect),
  };
  if (options.leadFrom !== undefined) vars.LEAD_FROM = options.leadFrom.trim();
  if (config.contact.phone) vars.COMPANY_PHONE = config.contact.phone;
  if (config.leads.webhook) vars.WEBHOOK_URL = config.leads.webhook.url;

  const secrets: (keyof Env)[] = ['TURNSTILE_SECRET_KEY', 'IP_SALT'];
  if (config.leads.channel === 'brevo') secrets.push('BREVO_API_KEY');
  if (config.leads.channel === 'resend') secrets.push('RESEND_API_KEY');
  if (config.leads.webhook) secrets.push('WEBHOOK_SECRET');
  // The Apps Script URL is a capability: whoever knows it can append rows.
  if (config.leads.sheet) secrets.push('SHEET_URL');
  return { vars, secrets };
}
