/**
 * Step 3b: check of the deliverable before it is sent. Everything is read from the files on disk;
 * nothing is called on the network. A failed check stops the delivery (code 1).
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildContentSecurityPolicy, buildHeadersFile } from '@e3d/lead';
import { currentAcceptance } from './acceptance-step';
import { INITIAL_JS_BUDGET, kb, LAZY_JS_BUDGET, livrableDigest, measureSizes, readManifest } from './build-step';
import { loadClient, record } from './client';
import type { LoadedClient } from './client';
import { DeliverError, EXIT } from './context';
import type { Context } from './context';
import { TURNSTILE_TEST_SECRET_KEYS, TURNSTILE_TEST_SITE_KEYS } from './defaults';
import { listFiles, writeText } from './files';
import { BANNED_CLAIMS_LIST, BANNED_CLAIMS_SCRIPT } from './paths';
import { markdownTable, typographyMarkdown } from './text';

export type CheckStatus = 'ok' | 'attention' | 'echec';

export interface Check {
  id: string;
  label: string;
  status: CheckStatus;
  detail: string;
}

/** Limits of Cloudflare Pages that a static deliverable can hit. */
export const PAGES_LIMITS = { files: 20_000, fileBytes: 25 * 1024 * 1024, headerRules: 100, headerLineChars: 2_000 } as const;

const TEXT_FILE = /\.(?:html|js|mjs|css|json|txt|svg|xml|webmanifest)$|(?:^|\/)_headers$|(?:^|\/)_redirects$/;
const FORBIDDEN_FILES = /(?:^|\/)(?:\.dev\.vars|\.env(?:\..*)?|wrangler\.(?:toml|json|jsonc)|\.npmrc|.*\.map)$/;
const SECRET_VALUES: { label: string; pattern: RegExp }[] = [
  { label: 'clé Brevo', pattern: /xkeysib-[0-9a-f]{20,}|xsmtpsib-[0-9a-f]{20,}/ },
  { label: 'clé Resend', pattern: /\bre_[A-Za-z0-9]{8,}_[A-Za-z0-9]{8,}/ },
  { label: 'clé secrète Turnstile', pattern: /\b0x4AAAAAAA[0-9A-Za-z_-]{25,}\b/ },
  { label: 'clé privée', pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { label: 'jeton Cloudflare', pattern: /CLOUDFLARE_API_TOKEN\s*[=:]\s*["']?[A-Za-z0-9_-]{20,}/ },
];

interface BannedClaimsModule {
  loadPatterns(listText: string): unknown[];
  scanText(text: string, patterns: unknown[]): { label: string; line: number; excerpt: string }[];
}

async function bannedClaims(): Promise<BannedClaimsModule> {
  return (await import(pathToFileURL(BANNED_CLAIMS_SCRIPT).href)) as BannedClaimsModule;
}

/** `_headers` as Pages reads it: a path line, then indented `Name: value` lines. */
export function parseHeadersFile(text: string): { path: string; headers: [string, string][] }[] {
  const rules: { path: string; headers: [string, string][] }[] = [];
  for (const line of text.split('\n')) {
    if (line.trim() === '' || line.trim().startsWith('#')) continue;
    if (!/^\s/.test(line)) rules.push({ path: line.trim(), headers: [] });
    else {
      const at = line.indexOf(':');
      rules[rules.length - 1]?.headers.push([line.slice(0, at).trim(), line.slice(at + 1).trim()]);
    }
  }
  return rules;
}

function legalPathExists(dist: string, url: string, host: string): boolean | null {
  const parsed = new URL(url);
  if (parsed.host !== host) return null;
  const path = parsed.pathname.replace(/\/$/, '');
  return [`${path}.html`, `${path}/index.html`, path].some((candidate) => candidate !== '' && existsSync(join(dist, candidate)) && statSync(join(dist, candidate)).isFile());
}

/** Runs the Function bundle with an empty environment: it must answer by itself, without calling anything. */
async function probeFunction(file: string, host: string): Promise<{ ok: boolean; detail: string }> {
  const calls: string[] = [];
  const realFetch = globalThis.fetch;
  const realConsole = { log: console.log, warn: console.warn, error: console.error, info: console.info };
  globalThis.fetch = ((input: RequestInfo | URL) => {
    calls.push(String(input instanceof Request ? input.url : input));
    return Promise.reject(new Error('réseau interdit pendant le contrôle'));
  }) as typeof fetch;
  console.log = console.warn = console.error = console.info = () => undefined;
  try {
    const module = (await import(`${pathToFileURL(file).href}?controle=${Date.now()}`)) as Record<string, unknown>;
    const names = ['onRequestPost', 'onRequestOptions', 'onRequest'];
    const missing = names.filter((name) => typeof module[name] !== 'function');
    if (missing.length > 0) return { ok: false, detail: `exports absents : ${missing.join(', ')}` };
    const handler = module.onRequestPost as (context: unknown) => Promise<Response>;
    const pending: Promise<unknown>[] = [];
    const response = await handler({
      request: new Request(`https://${host}/api/lead`, { method: 'POST', headers: { origin: `https://${host}`, 'content-type': 'application/json' }, body: '{}' }),
      env: {},
      waitUntil: (promise: Promise<unknown>) => pending.push(promise),
    });
    await Promise.allSettled(pending);
    const body = (await response.json()) as { ok?: boolean; error?: string };
    if (calls.length > 0) return { ok: false, detail: `appel réseau sans configuration : ${calls.join(', ')}` };
    if (response.status !== 500 || body.ok !== false) return { ok: false, detail: `réponse inattendue sans configuration : ${response.status}` };
    return { ok: true, detail: 'exports onRequestPost, onRequestOptions, onRequest ; sans variables, répond 500 « server » sans aucun appel réseau' };
  } catch (error) {
    return { ok: false, detail: `chargement impossible : ${error instanceof Error ? error.message : String(error)}` };
  } finally {
    globalThis.fetch = realFetch;
    Object.assign(console, realConsole);
  }
}

export async function checkLivrable(client: LoadedClient): Promise<Check[]> {
  const { paths, config } = client;
  const checks: Check[] = [];
  const add = (id: string, label: string, status: CheckStatus, detail: string): void => {
    checks.push({ id, label, status, detail });
  };
  const demo = config.clientId.startsWith('demo-');
  const manifest = readManifest(paths);
  if (!manifest || !existsSync(paths.dist)) {
    add('livrable', 'Livrable présent', 'echec', `aucun livrable : pnpm deliver build --client ${config.clientId}`);
    return checks;
  }

  // Origin and integrity.
  const digest = livrableDigest(paths);
  add('livrable', 'Livrable identique au build', digest === manifest.livrableSha256 ? 'ok' : 'echec', digest === manifest.livrableSha256 ? `empreinte ${digest.slice(0, 12)}` : 'fichiers modifiés depuis le build : relancez le build');
  add('config', 'Config identique à celle du build', manifest.configSha256 === client.configSha ? 'ok' : 'echec', manifest.configSha256 === client.configSha ? `empreinte ${client.configSha.slice(0, 12)}` : 'config modifiée depuis le build : relancez acceptation puis build');
  const acceptance = currentAcceptance(client);
  if (!acceptance) add('acceptation', "Banc d'acceptation", 'echec', 'aucun banc valable pour cette config');
  else if (acceptance.outcome === 'derogation') add('acceptation', "Banc d'acceptation", 'attention', `dérogation de ${acceptance.derogation?.by ?? '?'} : ${acceptance.derogation?.reason ?? ''}`);
  else add('acceptation', "Banc d'acceptation", 'ok', `réussi le ${acceptance.at.slice(0, 10)}`);
  add('source', 'Code source du build', manifest.source && !manifest.source.endsWith('-modifie') ? 'ok' : 'attention', manifest.source ? (manifest.source.endsWith('-modifie') ? `${manifest.source} : construit avec des modifications non commitées` : `commit ${manifest.source}`) : 'commit inconnu');

  // Files Pages needs.
  const distFiles = listFiles(paths.dist);
  const needed = ['index.html', '_headers', 'embed.js'];
  if (config.brand.logo) needed.push(config.brand.logo.src.replace(/^\//, ''));
  const absent = needed.filter((file) => !distFiles.includes(file));
  if (!distFiles.some((file) => /^assets\/.+\.js$/.test(file))) absent.push('assets/*.js');
  if (!existsSync(paths.functionFile)) absent.push('functions/api/lead.js');
  add('fichiers', 'Fichiers attendus', absent.length === 0 ? 'ok' : 'echec', absent.length === 0 ? `${needed.join(', ')}, assets, functions/api/lead.js` : `absents : ${absent.join(', ')}`);
  const allFiles = listFiles(paths.livrable).filter((file) => file !== 'MANIFEST.json');
  const forbidden = allFiles.filter((file) => FORBIDDEN_FILES.test(file));
  add('fichiers-interdits', 'Aucun fichier de secrets ni de développement', forbidden.length === 0 ? 'ok' : 'echec', forbidden.length === 0 ? 'ni .dev.vars, ni .env, ni wrangler.toml, ni carte de source' : forbidden.join(', '));

  // Headers.
  const headersPath = join(paths.dist, '_headers');
  if (existsSync(headersPath)) {
    const text = readFileSync(headersPath, 'utf8');
    const expected = buildHeadersFile(config, demo ? { robots: 'noindex, nofollow' } : {});
    const rules = parseHeadersFile(text);
    const global = rules.find((rule) => rule.path === '/*')?.headers ?? [];
    const value = (name: string): string | undefined => global.find(([key]) => key.toLowerCase() === name.toLowerCase())?.[1];
    const problems: string[] = [];
    if (text !== expected) problems.push('différent du fichier produit par buildHeadersFile pour cette config');
    if (value('Content-Security-Policy') !== buildContentSecurityPolicy(config)) problems.push('politique de contenu inattendue');
    if (value('X-Content-Type-Options') !== 'nosniff') problems.push('nosniff absent');
    if (!value('Referrer-Policy')) problems.push('Referrer-Policy absent');
    if (!rules.some((rule) => rule.path === '/assets/*' && rule.headers.some(([, v]) => v.includes('immutable')))) problems.push('cache immuable des assets absent');
    if (!rules.some((rule) => rule.path === '/embed.js')) problems.push('règle de /embed.js absente');
    if (rules.length > PAGES_LIMITS.headerRules) problems.push(`${rules.length} règles (Pages en accepte ${PAGES_LIMITS.headerRules})`);
    if (text.split('\n').some((line) => line.length > PAGES_LIMITS.headerLineChars)) problems.push(`ligne de plus de ${PAGES_LIMITS.headerLineChars} caractères`);
    const robots = value('X-Robots-Tag');
    if (!demo && robots && /noindex/i.test(robots)) problems.push('X-Robots-Tag noindex sur un vrai client');
    const ancestors = /frame-ancestors ([^;]+)/.exec(value('Content-Security-Policy') ?? '')?.[1] ?? '';
    add('headers', 'Fichier _headers', problems.length === 0 ? 'ok' : 'echec', problems.length === 0 ? `${rules.length} règles ; frame-ancestors ${ancestors}` : problems.join(' ; '));
  }

  // Sizes and Pages limits.
  const sizes = measureSizes(paths.dist);
  const big = allFiles.filter((file) => statSync(join(paths.livrable, file)).size > PAGES_LIMITS.fileBytes);
  const sizeProblems: string[] = [];
  if (sizes.initialJsGzip > INITIAL_JS_BUDGET) sizeProblems.push(`JS initial ${kb(sizes.initialJsGzip)} gzip > ${kb(INITIAL_JS_BUDGET)}`);
  if (sizes.largestLazyJsGzip > LAZY_JS_BUDGET) sizeProblems.push(`JS à la demande ${kb(sizes.largestLazyJsGzip)} gzip > ${kb(LAZY_JS_BUDGET)}`);
  if (big.length > 0) sizeProblems.push(`fichiers de plus de 25 Mo : ${big.join(', ')}`);
  if (distFiles.length > PAGES_LIMITS.files) sizeProblems.push(`${distFiles.length} fichiers (Pages en accepte ${PAGES_LIMITS.files})`);
  add(
    'poids',
    'Poids et limites de Pages',
    sizeProblems.length === 0 ? 'ok' : 'echec',
    sizeProblems.length === 0 ? `JS initial ${kb(sizes.initialJsGzip)} gzip, à la demande ${kb(sizes.largestLazyJsGzip)}, ${distFiles.length} fichiers, ${kb(sizes.totalBytes)}` : sizeProblems.join(' ; '),
  );

  // Contents of the text files.
  const texts = allFiles.filter((file) => TEXT_FILE.test(file)).map((file) => ({ file, text: readFileSync(join(paths.livrable, file), 'utf8') }));
  const banned = await bannedClaims();
  const patterns = banned.loadPatterns(readFileSync(BANNED_CLAIMS_LIST, 'utf8'));
  const claimHits = texts.flatMap(({ file, text }) => banned.scanText(text, patterns).map((hit) => `${file} : ${hit.label} (« ${hit.excerpt.slice(0, 60)} »)`));
  add('chaines-interdites', 'Chaînes interdites (liste de lint:claims)', claimHits.length === 0 ? 'ok' : 'echec', claimHits.length === 0 ? `${texts.length} fichiers texte lus` : claimHits.slice(0, 5).join(' ; '));
  const secretHits = texts.flatMap(({ file, text }) => SECRET_VALUES.filter(({ pattern }) => pattern.test(text)).map(({ label }) => `${file} : ${label}`));
  add('secrets', 'Aucun secret', secretHits.length === 0 ? 'ok' : 'echec', secretHits.length === 0 ? 'aucune clé Brevo, Resend, Turnstile secrète ni clé privée' : secretHits.join(' ; '));

  const siteKey = config.turnstile?.siteKey ?? '';
  const testKeys = [...TURNSTILE_TEST_SITE_KEYS, ...TURNSTILE_TEST_SECRET_KEYS];
  const testHits = texts.filter(({ text }) => testKeys.some((key) => text.includes(key))).map(({ file }) => file);
  const keyShipped = siteKey !== '' && texts.some(({ file, text }) => file.startsWith('dist/assets/') && text.includes(siteKey));
  if (demo) add('turnstile', 'Clé Turnstile', keyShipped ? 'ok' : 'echec', keyShipped ? 'démonstration : clé de test acceptée' : 'clé de site absente du bundle');
  else {
    const problems = [...(testHits.length > 0 ? [`clé de test Cloudflare dans ${testHits.join(', ')}`] : []), ...(keyShipped ? [] : ['clé de site du client absente du bundle'])];
    add('turnstile', 'Clé Turnstile', problems.length === 0 ? 'ok' : 'echec', problems.length === 0 ? 'clé de site du client présente, aucune clé de test' : problems.join(' ; '));
  }

  // What the visitor's browser must never receive.
  const publicEmail = config.contact.email.toLowerCase();
  const leaks: string[] = [];
  const notes: string[] = [];
  for (const recipient of config.leads.recipients) {
    const found = texts.filter(({ text }) => text.toLowerCase().includes(recipient.toLowerCase())).map(({ file }) => file);
    if (found.length === 0) continue;
    if (recipient.toLowerCase() === publicEmail) notes.push(`${recipient} est aussi l'email de contact public, affiché par la page`);
    else leaks.push(`destinataire dans ${found.join(', ')}`);
  }
  for (const [what, url] of [
    ['webhook', config.leads.webhook?.url],
    ['Google Sheet', config.leads.sheet?.url],
  ] as const) {
    if (url && texts.some(({ text }) => text.includes(url))) leaks.push(`adresse du ${what} dans le livrable`);
  }
  if (!demo || leaks.length > 0) {
    add(
      'destinataires',
      'Destinataires, webhook et feuille absents du livrable',
      leaks.length > 0 ? 'echec' : notes.length > 0 ? 'attention' : 'ok',
      leaks.length > 0 ? leaks.join(' ; ') : notes.length > 0 ? notes.join(' ; ') : `${config.leads.recipients.length} destinataire(s) absents du bundle et de la Function`,
    );
  }

  // Legal pages: on the estimator host they must exist, otherwise the visitor gets the estimator again.
  const legalProblems: string[] = [];
  const legalNotes: string[] = [];
  for (const [label, url] of [
    ['mentions légales', config.legal.legalNoticeUrl],
    ['politique de confidentialité', config.legal.privacyPolicyUrl],
  ] as const) {
    const exists = legalPathExists(paths.dist, url, config.domain.host);
    if (exists === false) legalProblems.push(`${label} : ${url} est sur l'hôte de l'estimateur mais aucun fichier ne la sert (Pages renverrait la page de l'estimateur)`);
    else if (exists === null) legalNotes.push(`${label} sur ${new URL(url).host}`);
  }
  add('pages-legales', 'Liens des pages légales', legalProblems.length > 0 ? (demo ? 'attention' : 'echec') : 'ok', legalProblems.length > 0 ? legalProblems.join(' ; ') : `${legalNotes.join(', ')} : à ouvrir à la recette`);

  const probe = await probeFunction(paths.functionFile, config.domain.host);
  add('function', 'Function /api/lead', probe.ok ? 'ok' : 'echec', probe.detail);

  if (client.fictitious.length > 0) add('fictif', 'Client fictif', 'attention', `${client.fictitious.join(', ')} : le déploiement réel sera refusé`);
  return checks;
}

export function renderChecks(client: LoadedClient, checks: readonly Check[], at: string): string {
  const failed = checks.filter((check) => check.status === 'echec').length;
  const parts = [
    `# Contrôle du livrable de « ${client.config.brand.name} » (${client.config.clientId})`,
    '',
    `Le ${at.slice(0, 10)} : ${failed === 0 ? 'livrable bon pour l’envoi' : `${failed} contrôle(s) en échec, rien ne part`}.`,
    '',
    markdownTable(['Contrôle', 'Résultat', 'Détail'], checks.map((check) => [check.label, check.status, check.detail])),
    '',
  ];
  return typographyMarkdown(parts.join('\n'));
}

export interface ControlOptions {
  clientId: string;
  command: string;
}

/** `pnpm deliver controle --client <id>` */
export async function runControl(ctx: Context, options: ControlOptions): Promise<number> {
  const client = loadClient(ctx, options.clientId);
  const checks = await checkLivrable(client);
  const failed = checks.filter((check) => check.status === 'echec');
  const reportPath = join(client.paths.reports, 'controle.md');
  writeText(reportPath, renderChecks(client, checks, ctx.now().toISOString()));
  for (const check of checks) ctx.io.say(`${check.status === 'ok' ? 'ok       ' : check.status === 'attention' ? 'attention' : 'ÉCHEC    '}  ${check.label} : ${check.detail}`);
  ctx.io.say(`Compte rendu : ${reportPath}`);
  const manifest = readManifest(client.paths);
  record(ctx, client.paths, {
    step: 'controle',
    command: options.command,
    outcome: failed.length === 0 ? 'ok' : 'refus',
    summary: failed.length === 0 ? `Livrable contrôlé : ${checks.length} contrôles, ${checks.filter((check) => check.status === 'attention').length} point(s) d'attention.` : `${failed.length} contrôle(s) en échec : ${failed.map((check) => check.id).join(', ')}.`,
    data: {
      livrableSha256: manifest?.livrableSha256 ?? null,
      configSha256: client.configSha,
      failed: failed.map((check) => check.id),
      attention: checks.filter((check) => check.status === 'attention').map((check) => check.id),
    },
  });
  if (failed.length > 0) throw new DeliverError(`Contrôle du livrable : ${failed.length} échec(s), rien ne doit partir.`, EXIT.refused, failed.map((check) => `${check.label} : ${check.detail}`));
  ctx.io.say(`Livrable bon pour l'envoi. Prochaine étape : pnpm deliver recette --client ${client.config.clientId} --local, puis pnpm deliver deploiement --client ${client.config.clientId}`);
  return EXIT.ok;
}
