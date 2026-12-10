/**
 * Step 5: acceptance run of the estimator as served, either locally (`wrangler pages dev` on the
 * deliverable, outgoing services replaced by a local stand-in) or online against a given address.
 * HTTP checks (headers, robots, weight, Function), then the journey to the form in Chromium with
 * every request recorded. A test submission is made locally (it reaches the stand-in only) and
 * online only on explicit request (`--envoi-test`).
 */
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright';
import type { Browser, Page, Route } from 'playwright';
import { buildContentSecurityPolicy } from '@e3d/lead';
import { livrableDigest, readManifest, INITIAL_JS_BUDGET, kb } from './build-step';
import { loadClient, record } from './client';
import type { LoadedClient } from './client';
import { DeliverError, EXIT } from './context';
import type { Context } from './context';
import type { Check, CheckStatus } from './control-step';
import { renderChecks } from './control-step';
import { TURNSTILE_DUMMY_TOKEN } from './defaults';
import { writeText } from './files';
import { prepareLocalSite, startPagesDev, startStub } from './local';
import type { Stub } from './local';
import { portOf } from './paths';
import { join } from 'node:path';

const TURNSTILE_ORIGIN = 'https://challenges.cloudflare.com';
const WEBGL_ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const REFERENCE = /^EST-\d{6}-[2-9A-HJKMNP-Z]{6}$/;

/** Obviously fictitious visitor of the test submission. */
export const TEST_VISITOR = {
  firstName: 'Camille',
  lastName: 'Exemple-Recette',
  email: 'camille.exemple-recette@courriel.example',
  phone: '01 99 00 12 34',
  message: 'Demande de test de la mise en ligne, à ignorer.',
};

/** Stand-in for the anti-robot script in the local run: it hands the token the test secret key accepts. */
const FAKE_TURNSTILE = `(() => {
  const widgets = new Map();
  let next = 0;
  window.turnstile = {
    render(container, options) {
      const id = 'recette-' + (next += 1);
      const box = document.createElement('div');
      box.textContent = 'Vérification anti-robot simulée (recette locale)';
      box.style.cssText = 'padding:12px;border:1px solid #c9ccd1;border-radius:6px;font:14px system-ui,sans-serif';
      (typeof container === 'string' ? document.querySelector(container) : container).append(box);
      widgets.set(id, options);
      setTimeout(() => options.callback(${JSON.stringify(TURNSTILE_DUMMY_TOKEN)}), 30);
      return id;
    },
    reset(id) { const options = widgets.get(id); if (options) setTimeout(() => options.callback(${JSON.stringify(TURNSTILE_DUMMY_TOKEN)}), 30); },
    remove(id) { widgets.delete(id); },
    getResponse() { return ${JSON.stringify(TURNSTILE_DUMMY_TOKEN)}; },
  };
})();`;

export interface Target {
  /** Where the HTTP checks connect (`http://127.0.0.1:<port>` locally). */
  base: string;
  /** Origin of the page as the browser sees it: the real host of the estimator. */
  origin: string;
  local: boolean;
}

export interface RecetteResult {
  checks: Check[];
  reference: string | null;
  external: { url: string; declared: boolean }[];
}

function head(headers: Headers, name: string): string {
  return headers.get(name) ?? '';
}

/** `text/html; charset=utf-8` -> `text/html`: the reports are French prose, the parameters add nothing. */
function mediaType(contentType: string): string {
  return contentType.split(';')[0]?.trim() ?? '';
}

async function get(target: Target, path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`${target.base}${path}`, { redirect: 'manual', signal: AbortSignal.timeout(15_000), ...init });
}

/** First postcode of the service area, to stay in the zone of the client. */
export function samplePostcode(serviceArea: readonly string[]): string {
  const code = serviceArea[0] ?? '69';
  if (/^\d{3}$/.test(code)) return `${code}00`;
  if (/^2[AB]$/i.test(code)) return '20000';
  return `${code}000`;
}

export async function httpChecks(target: Target, client: LoadedClient): Promise<Check[]> {
  const { config } = client;
  const checks: Check[] = [];
  const add = (id: string, label: string, status: CheckStatus, detail: string): void => {
    checks.push({ id, label, status, detail });
  };
  const demo = config.clientId.startsWith('demo-');
  const page = await get(target, '/');
  const html = await page.text();
  add('page', 'Page de l’estimateur', page.status === 200 && head(page.headers, 'content-type').includes('text/html') ? 'ok' : 'echec', `GET / : ${page.status} ${mediaType(head(page.headers, 'content-type'))}`);

  const problems: string[] = [];
  const csp = head(page.headers, 'content-security-policy');
  if (csp !== buildContentSecurityPolicy(config)) problems.push(csp ? 'politique de contenu différente de celle de la config' : 'Content-Security-Policy absent');
  if (head(page.headers, 'x-content-type-options') !== 'nosniff') problems.push('nosniff absent');
  if (!head(page.headers, 'referrer-policy')) problems.push('Referrer-Policy absent');
  const robotsHeader = head(page.headers, 'x-robots-tag');
  if (!demo && /noindex/i.test(robotsHeader)) problems.push('X-Robots-Tag noindex sur un vrai client');
  if (demo && !/noindex/i.test(robotsHeader)) problems.push('démonstration sans X-Robots-Tag noindex');
  if (!target.local && !target.base.startsWith('https://')) problems.push('adresse sans HTTPS');
  add('en-tetes', 'En-têtes de sécurité servis', problems.length === 0 ? 'ok' : 'echec', problems.length === 0 ? `CSP conforme (frame-ancestors ${/frame-ancestors ([^;]+)/.exec(csp)?.[1] ?? ''}), nosniff, ${head(page.headers, 'referrer-policy')}` : problems.join(' ; '));

  const robots = await get(target, '/robots.txt');
  const robotsText = await robots.text();
  if (robots.status === 200 && head(robots.headers, 'content-type').startsWith('text/plain')) {
    const blocked = /^\s*disallow:\s*\/\s*$/im.test(robotsText);
    add('robots', 'robots.txt', blocked && !demo ? 'echec' : 'ok', blocked ? 'Disallow: / (indexation bloquée)' : 'aucun blocage');
  } else {
    const meta = /<meta[^>]+name=["']robots["'][^>]*>/i.exec(html)?.[0] ?? '';
    add(
      'robots',
      'robots.txt',
      !demo && /noindex/i.test(meta) ? 'echec' : 'attention',
      `pas de fichier robots.txt (${robots.status}, ${mediaType(head(robots.headers, 'content-type')) || 'sans type'}) : Pages sert la page de l'estimateur à cette adresse ; aucune consigne pour les robots${meta ? `, balise ${meta}` : ', pas de balise meta robots'}`,
    );
  }

  // Weight of the first view: the page and what it asks for.
  const referenced = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((match) => match[1] ?? '');
  let decoded = Buffer.byteLength(html);
  let gzipped = gzipSync(html).length;
  let initialJs = 0;
  let cacheProblem = '';
  for (const path of referenced) {
    const response = await get(target, path);
    const body = Buffer.from(await response.arrayBuffer());
    decoded += body.length;
    const size = gzipSync(body, { level: 9 }).length;
    gzipped += size;
    if (path.endsWith('.js')) initialJs += size;
    if (!/immutable/.test(head(response.headers, 'cache-control'))) cacheProblem = `${path} sans cache immuable (${head(response.headers, 'cache-control') || 'aucun'})`;
  }
  add(
    'poids',
    'Poids de la première vue',
    initialJs <= INITIAL_JS_BUDGET && !cacheProblem ? 'ok' : 'echec',
    `${referenced.length + 1} fichiers, ${kb(decoded)} décompressés, ${kb(gzipped)} en gzip dont JS ${kb(initialJs)} (budget ${kb(INITIAL_JS_BUDGET)})${cacheProblem ? ` ; ${cacheProblem}` : ''}`,
  );

  const embed = await get(target, '/embed.js');
  await embed.arrayBuffer();
  add(
    'embed',
    'Chargeur embed.js',
    embed.status === 200 && /javascript/.test(head(embed.headers, 'content-type')) && /max-age=300/.test(head(embed.headers, 'cache-control')) ? 'ok' : 'echec',
    `${embed.status} ${mediaType(head(embed.headers, 'content-type'))}, cache ${head(embed.headers, 'cache-control') || 'aucun'}`,
  );

  // The Function, without sending anything: method, origin, preflight, content type.
  const origin = target.origin;
  const getLead = await get(target, '/api/lead');
  await getLead.arrayBuffer();
  const preflight = await get(target, '/api/lead', { method: 'OPTIONS', headers: { origin, 'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type' } });
  await preflight.arrayBuffer();
  const foreign = await get(target, '/api/lead', { method: 'POST', headers: { origin: 'https://intrus.invalid', 'content-type': 'application/json' }, body: '{}' });
  await foreign.arrayBuffer();
  const plain = await get(target, '/api/lead', { method: 'POST', headers: { origin, 'content-type': 'text/plain' }, body: 'x' });
  await plain.arrayBuffer();
  const functionProblems: string[] = [];
  if (getLead.status === 500) functionProblems.push('GET répond 500 : variables ou secrets de la Function incomplets');
  else if (getLead.status !== 405 || !/POST/.test(head(getLead.headers, 'allow'))) functionProblems.push(`GET répond ${getLead.status} au lieu de 405`);
  if (preflight.status !== 204 || head(preflight.headers, 'access-control-allow-origin') !== origin) functionProblems.push(`pré-vérification ${preflight.status}, origine autorisée « ${head(preflight.headers, 'access-control-allow-origin')} »`);
  if (foreign.status !== 403) functionProblems.push(`origine étrangère : ${foreign.status} au lieu de 403`);
  if (plain.status !== 415) functionProblems.push(`text/plain : ${plain.status} au lieu de 415`);
  add(
    'function',
    'Function /api/lead',
    functionProblems.length === 0 ? 'ok' : 'echec',
    functionProblems.length === 0 ? `variables complètes (GET 405), pré-vérification 204 pour ${origin}, origine étrangère 403, text/plain 415` : functionProblems.join(' ; '),
  );

  if (!target.local) {
    for (const [label, url] of [
      ['Mentions légales', config.legal.legalNoticeUrl],
      ['Politique de confidentialité', config.legal.privacyPolicyUrl],
    ] as const) {
      try {
        const response = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(15_000) });
        await response.arrayBuffer();
        const servedByEstimator = new URL(response.url).host === config.domain.host && !/\.html?$|\/$/.test(new URL(response.url).pathname) && head(response.headers, 'content-security-policy') !== '';
        add('pages-legales', label, response.status === 200 && !servedByEstimator ? 'ok' : 'echec', `${url} : ${response.status}${servedByEstimator ? ', page de l’estimateur servie à la place' : ''}`);
      } catch (error) {
        add('pages-legales', label, 'echec', `${url} : ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  }
  return checks;
}

async function answerStep(page: Page, postcode: string): Promise<void> {
  for (const input of await page.locator('.step .input--postcode').all()) {
    if ((await input.inputValue()) === '') await input.fill(postcode);
  }
  const groups = page.locator('.step fieldset.field');
  for (let index = 0; index < (await groups.count()); index += 1) {
    const group = groups.nth(index);
    const radios = group.locator('input[type="radio"]');
    if ((await radios.count()) > 0 && (await group.locator('input[type="radio"]:checked').count()) === 0) await radios.first().check({ force: true });
  }
}

export interface BrowserOptions {
  submit: boolean;
  visitorEmail: string;
}

export async function browserChecks(target: Target, client: LoadedClient, options: BrowserOptions): Promise<RecetteResult> {
  const { config } = client;
  const checks: Check[] = [];
  const add = (id: string, label: string, status: CheckStatus, detail: string): void => {
    checks.push({ id, label, status, detail });
  };
  const host = new URL(target.origin).hostname;
  const args = [...WEBGL_ARGS];
  if (target.local) args.push(`--host-resolver-rules=MAP ${host} 127.0.0.1`, `--unsafely-treat-insecure-origin-as-secure=${target.origin}`, '--no-proxy-server');
  const declared = new Set([TURNSTILE_ORIGIN, ...(config.analytics === 'cf-web-analytics' ? ['https://static.cloudflareinsights.com', 'https://cloudflareinsights.com'] : [])]);
  const external: { url: string; declared: boolean }[] = [];
  const errors: string[] = [];
  let reference: string | null = null;
  let browser: Browser | null = null;
  try {
    browser = await chromium.launch({ args });
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'fr-FR' });
    await context.route('**/*', async (route: Route) => {
      const url = new URL(route.request().url());
      if (url.origin === target.origin || url.protocol === 'data:' || url.protocol === 'blob:') return route.continue();
      const isDeclared = declared.has(url.origin);
      external.push({ url: `${url.origin}${url.pathname}`, declared: isDeclared });
      if (!isDeclared) return route.abort('blockedbyclient');
      if (!target.local) return route.continue();
      if (url.origin === TURNSTILE_ORIGIN && url.pathname.endsWith('/api.js')) return route.fulfill({ status: 200, contentType: 'text/javascript; charset=utf-8', body: FAKE_TURNSTILE });
      return route.abort('blockedbyclient');
    });
    const page = await context.newPage();
    page.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text().slice(0, 200));
    });
    page.on('pageerror', (error) => errors.push(`erreur de script : ${error.message.slice(0, 200)}`));
    const response = await page.goto(`${target.origin}/`, { waitUntil: 'load', timeout: 45_000 });
    await page.waitForSelector('.app', { timeout: 30_000 });
    add('chargement', 'Chargement dans Chromium', response?.status() === 200 ? 'ok' : 'echec', `${response?.status() ?? '?'} sur ${target.origin}/`);

    const postcode = samplePostcode(config.regions.serviceArea);
    let steps = 0;
    for (; steps < 15; steps += 1) {
      if ((await page.getAttribute('.app', 'data-view')) !== 'config') break;
      const step = await page.getAttribute('.app', 'data-step');
      await answerStep(page, postcode);
      await page.locator('.step__nav button[type="submit"]').click();
      await page.waitForFunction((previous) => document.querySelector('.app')?.getAttribute('data-view') !== 'config' || document.querySelector('.app')?.getAttribute('data-step') !== previous, step, { timeout: 15_000 });
    }
    const view = await page.getAttribute('.app', 'data-view');
    const priceExpected = config.flags.showPriceBeforeContact && !config.flags.hidePrice;
    const priceShown = (await page.locator('[data-testid="price-range"]').count()) > 0;
    const formShown = await page.locator('[data-testid="lead-submit"]').isVisible().catch(() => false);
    const scene = (await page.getAttribute('.scene', 'data-status').catch(() => null)) ?? 'absente';
    add(
      'parcours',
      'Parcours jusqu’au formulaire',
      view !== 'config' && formShown && priceShown === priceExpected ? 'ok' : 'echec',
      `${steps} étape(s), vue « ${view ?? '?'} », fourchette ${priceShown ? 'affichée' : 'non affichée'}${priceExpected ? '' : ' (attendu : masquée avant contact)'}, formulaire ${formShown ? 'affiché' : 'absent'}, vue 3D « ${scene} »`,
    );

    if (options.submit && formShown) {
      await page.fill('#e3d-contact-firstName', TEST_VISITOR.firstName);
      await page.fill('#e3d-contact-lastName', TEST_VISITOR.lastName);
      await page.fill('#e3d-contact-email', options.visitorEmail);
      if (await page.locator('#e3d-contact-phone').count()) await page.fill('#e3d-contact-phone', TEST_VISITOR.phone);
      if (await page.locator('#e3d-contact-message').count()) await page.fill('#e3d-contact-message', TEST_VISITOR.message);
      if (await page.locator('#e3d-consent-recontact').count()) await page.check('#e3d-consent-recontact');
      await page.click('[data-testid="lead-submit"]');
      const outcome = await page
        .waitForSelector('[data-testid="lead-success"], [data-testid="lead-failure"]', { timeout: 60_000 })
        .then((element) => element.getAttribute('data-testid'))
        .catch(() => 'aucune réponse');
      reference = outcome === 'lead-success' ? ((await page.textContent('[data-testid="lead-reference"]'))?.trim() ?? null) : null;
      add('envoi', 'Demande de test', reference && REFERENCE.test(reference) ? 'ok' : 'echec', reference ? `référence ${reference}` : `pas de confirmation (${outcome})`);
    }
    await context.close();

    const mobile = await browser.newContext({ viewport: { width: 375, height: 740 }, locale: 'fr-FR', isMobile: true, hasTouch: true });
    await mobile.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.origin === target.origin || url.protocol === 'data:' || url.protocol === 'blob:') return route.continue();
      return url.origin === TURNSTILE_ORIGIN && target.local ? route.fulfill({ status: 200, contentType: 'text/javascript', body: FAKE_TURNSTILE }) : target.local ? route.abort() : route.continue();
    });
    const small = await mobile.newPage();
    await small.goto(`${target.origin}/`, { waitUntil: 'load', timeout: 45_000 });
    await small.waitForSelector('.app', { timeout: 30_000 });
    const overflow = await small.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    add('mobile', 'Largeur mobile (375 px)', overflow <= 1 ? 'ok' : 'echec', overflow <= 1 ? 'aucun débordement horizontal' : `${overflow} px de débordement horizontal`);
    await mobile.close();
  } finally {
    await browser?.close();
  }

  const undeclared = external.filter((request) => !request.declared);
  const cspErrors = errors.filter((error) => /Content Security Policy/i.test(error));
  add(
    'tiers',
    'Aucune requête vers un tiers non déclaré',
    undeclared.length === 0 && cspErrors.length === 0 ? 'ok' : 'echec',
    undeclared.length === 0 && cspErrors.length === 0
      ? `${external.length} requête(s) hors de l'origine, toutes vers ${[...new Set(external.map((request) => new URL(request.url).host))].join(', ') || 'aucun tiers'} (déclaré dans la politique de contenu${target.local ? ', simulé en local' : ''})`
      : [...undeclared.map((request) => request.url), ...cspErrors].slice(0, 5).join(' ; '),
  );
  const otherErrors = errors.filter((error) => !/Content Security Policy/i.test(error));
  add('console', 'Erreurs dans la console', otherErrors.length === 0 ? 'ok' : 'attention', otherErrors.length === 0 ? 'aucune' : otherErrors.slice(0, 3).join(' ; '));
  return { checks, reference, external };
}

/** What the local stand-in received for the test submission: one check per outgoing service. */
export function stubChecks(stub: Stub, client: LoadedClient, reference: string | null, visitorEmail: string, pagesOutput: string): Check[] {
  const { config } = client;
  const checks: Check[] = [];
  const calls = stub.calls;
  const turnstile = calls.filter((call) => call.service === 'turnstile');
  checks.push({
    id: 'sortie-turnstile',
    label: 'Vérification Turnstile côté serveur',
    status: turnstile.length > 0 && turnstile.every((call) => call.tokenAccepted) ? 'ok' : 'echec',
    detail: `${turnstile.length} appel(s) à siteverify (doublure locale), jeton ${turnstile.every((call) => call.tokenAccepted) ? 'accepté' : 'refusé'}`,
  });
  const emails = calls.filter((call) => call.service === 'brevo' || call.service === 'resend');
  const recipients = [...config.leads.recipients].map((address) => address.toLowerCase()).sort();
  const business = emails.find((call) => JSON.stringify([...(call.to ?? [])].map((address) => address.toLowerCase()).sort()) === JSON.stringify(recipients));
  const businessOk = business !== undefined && business.service === config.leads.channel && reference !== null && (business.subject ?? '').includes(reference) && (business.attachments ?? []).length > 0;
  checks.push({
    id: 'sortie-email',
    label: `Email de la demande (${config.leads.channel})`,
    status: businessOk ? 'ok' : 'echec',
    detail: business ? `vers ${recipients.length} destinataire(s) de la config, objet avec la référence, pièce jointe ${(business.attachments ?? []).join(', ')}` : `aucun email vers les destinataires (${emails.length} email(s) reçus par la doublure)`,
  });
  const confirmation = emails.find((call) => (call.to ?? []).map((address) => address.toLowerCase()).includes(visitorEmail.toLowerCase()));
  checks.push({
    id: 'sortie-confirmation',
    label: 'Confirmation au visiteur',
    status: Boolean(confirmation) === config.leads.confirmationToProspect ? 'ok' : 'echec',
    detail: config.leads.confirmationToProspect ? (confirmation ? 'envoyée au visiteur de test' : 'attendue, non envoyée') : confirmation ? 'envoyée alors qu’elle est désactivée' : 'désactivée, rien envoyé au visiteur',
  });
  if (config.leads.webhook) {
    const hook = calls.find((call) => call.service === 'webhook');
    checks.push({ id: 'sortie-webhook', label: 'Webhook', status: hook?.signed && hook.reference === reference ? 'ok' : 'echec', detail: hook ? `signé ${hook.signed ? 'oui' : 'non'}, référence ${hook.reference ?? 'absente'}` : 'non appelé' });
  }
  if (config.leads.sheet) {
    const sheet = calls.find((call) => call.service === 'sheet');
    checks.push({ id: 'sortie-feuille', label: 'Google Sheet', status: sheet ? 'ok' : 'echec', detail: sheet ? 'ligne envoyée à la doublure' : 'non appelée' });
  }
  const unknown = calls.filter((call) => call.service === 'inconnu');
  const refused = pagesOutput.split('\n').filter((line) => line.includes('sortie refusée'));
  checks.push({
    id: 'sortie-autres',
    label: 'Aucun autre appel sortant de la Function',
    status: unknown.length === 0 && refused.length === 0 ? 'ok' : 'echec',
    detail: unknown.length === 0 && refused.length === 0 ? `${calls.length} appel(s), tous vers un service attendu` : [...unknown.map((call) => call.path), ...refused].slice(0, 3).join(' ; '),
  });
  return checks;
}

export interface RecetteOptions {
  clientId: string;
  local: boolean;
  url?: string;
  sendTest: boolean;
  command: string;
}

/** `pnpm deliver recette --client <id> --local | --url <adresse> [--envoi-test]` */
export async function runRecette(ctx: Context, options: RecetteOptions): Promise<number> {
  if (options.local === (options.url !== undefined)) throw new DeliverError('Recette : --local (wrangler pages dev sur le livrable) ou --url <adresse> (en ligne), l’un des deux.');
  const client = loadClient(ctx, options.clientId);
  const { paths, config } = client;
  let result: RecetteResult;
  let target: Target;
  let livrableSha: string | null = null;

  if (options.local) {
    const manifest = readManifest(paths);
    if (!manifest) throw new DeliverError(`Pas de livrable : pnpm deliver build --client ${config.clientId}`);
    livrableSha = livrableDigest(paths);
    if (livrableSha !== manifest.livrableSha256) throw new DeliverError('Livrable modifié depuis le build : relancez pnpm deliver build.', EXIT.refused);
    const port = portOf('pagesDev', ctx.portOffset);
    target = { base: `http://127.0.0.1:${port}`, origin: `http://${config.domain.host}:${port}`, local: true };
    const stub = await startStub(portOf('stub', ctx.portOffset), config.domain.host);
    const site = prepareLocalSite(paths, config, client.settings.leadFrom, target.origin, stub.url);
    try {
      ctx.io.say(`Recette locale : wrangler pages dev sur une copie du livrable, ${target.origin} (résolu vers 127.0.0.1), services sortants remplacés par une doublure locale.`);
      const dev = await startPagesDev(site, { port, inspectorPort: portOf('inspector', ctx.portOffset), env: ctx.env });
      try {
        const checks = await httpChecks(target, client);
        result = await browserChecks(target, client, { submit: true, visitorEmail: TEST_VISITOR.email });
        result.checks.unshift(...checks);
        result.checks.push(...stubChecks(stub, client, result.reference, TEST_VISITOR.email, dev.output()));
      } finally {
        await dev.stop();
      }
    } finally {
      await stub.close();
      site.remove();
    }
  } else {
    let url: URL;
    try {
      url = new URL(options.url ?? '');
    } catch {
      throw new DeliverError(`Adresse invalide : « ${options.url ?? ''} ».`);
    }
    if (url.protocol !== 'https:') throw new DeliverError('Recette en ligne : adresse https:// attendue.');
    if (url.host !== config.domain.host && !url.host.endsWith('.pages.dev')) {
      throw new DeliverError(`Recette en ligne : ${url.host} n'est ni l'hôte de l'estimateur (${config.domain.host}) ni une adresse .pages.dev du projet.`);
    }
    target = { base: url.origin, origin: url.origin, local: false };
    let visitorEmail = TEST_VISITOR.email;
    if (options.sendTest) {
      if (url.host !== config.domain.host) throw new DeliverError(`Envoi de test : seulement sur ${config.domain.host}, la seule origine que la Function accepte.`);
      if (config.leads.confirmationToProspect) {
        const mailbox = ctx.env.E3D_RECETTE_EMAIL?.trim();
        if (!mailbox) throw new DeliverError("Envoi de test : la confirmation au visiteur est activée, elle partirait vers une adresse fictive. Définissez E3D_RECETTE_EMAIL avec une boîte que vous lisez.");
        visitorEmail = mailbox;
      }
      ctx.io.say(`Envoi de test demandé : une vraie demande part vers ${config.leads.recipients.length} destinataire(s) du client, avec une identité fictive.`);
    }
    const checks = await httpChecks(target, client);
    result = await browserChecks(target, client, { submit: options.sendTest, visitorEmail });
    result.checks.unshift(...checks);
    if (!options.sendTest) result.checks.push({ id: 'envoi', label: 'Demande de test', status: 'attention', detail: 'non faite (ajoutez --envoi-test pour envoyer une vraie demande de test)' });
    else if (result.reference) result.checks.push({ id: 'reception', label: 'Réception par le client', status: 'attention', detail: `à confirmer par le client : email de la demande ${result.reference}` });
  }

  const failed = result.checks.filter((check) => check.status === 'echec');
  const reportPath = join(paths.reports, options.local ? 'recette-locale.md' : 'recette-en-ligne.md');
  writeText(reportPath, renderChecks(client, result.checks, ctx.now().toISOString()).replace(/^# Contrôle du livrable/, options.local ? '# Recette locale' : `# Recette en ligne (${target.origin})`));
  for (const check of result.checks) ctx.io.say(`${check.status === 'ok' ? 'ok       ' : check.status === 'attention' ? 'attention' : 'ÉCHEC    '}  ${check.label} : ${check.detail}`);
  ctx.io.say(`Compte rendu : ${reportPath}`);
  record(ctx, paths, {
    step: 'recette',
    command: options.command,
    outcome: failed.length === 0 ? 'ok' : 'refus',
    summary: `Recette ${options.local ? 'locale' : `en ligne sur ${target.origin}`} : ${result.checks.length} contrôles, ${failed.length} échec(s).`,
    data: {
      mode: options.local ? 'local' : 'en-ligne',
      url: options.local ? null : target.origin,
      livrableSha256: livrableSha,
      reference: result.reference,
      testSubmission: options.local || options.sendTest,
      external: result.external.length,
      failed: failed.map((check) => check.id),
    },
  });
  if (failed.length > 0) throw new DeliverError(`Recette : ${failed.length} contrôle(s) en échec.`, EXIT.refused, failed.map((check) => `${check.label} : ${check.detail}`));
  return EXIT.ok;
}
