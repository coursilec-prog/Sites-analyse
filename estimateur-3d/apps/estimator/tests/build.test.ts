/**
 * Build-time checks: a client configuration that is wrong must stop the build, and the built
 * output of each demonstration must hold what Pages needs, within the size budgets.
 */
import { cpSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parseEstimatorData } from '@e3d/lead';
import { ClientBuildError, devLeadAnswer, loadClientBuild, toPublicClient } from '../build/client';
import { appRoot, DEMOS, distOf, VARIANTS, type Demo } from '../e2e/helpers';

const repoRoot = join(appRoot, '../..');
const INITIAL_JS_BUDGET = 80 * 1024;
const SCENE_JS_BUDGET = 250 * 1024;
/** Kept under the budget by the per-trade builds, so that a trade can grow without reaching it. */
const INITIAL_JS_TARGET = 72 * 1024;

/**
 * Strings that only the code of one trade holds: its texts (core), its scene description or 2D
 * drawing and its scene adapter (initial chunk), its 3D model (3D chunk). A build holds the markers
 * of its own trade and none of the others' (see build/trades.ts).
 * The renderer names some materials of every trade to give them their finish (three/surfaces.ts):
 * those names are no use as markers.
 */
const TRADE_MARKERS: Record<string, { initial: string[]; scene: string[] }> = {
  pergola: { initial: ['pour un modèle en kit, puis 1 à 3 jours de pose', 'Toile déployée à ', 'toile-retractable'], scene: ['heater-glow'] },
  carport: { initial: ['Toit en panneaux solaires', 'Vue de face schématique. Profondeur ', 'parois-laterales'], scene: ['pv-back'] },
  veranda: { initial: ["Dépose de l'ancienne véranda", ' Retour en L non représenté sur ce schéma.', 'pan-coupe'], scene: ['roof-poly'] },
  cloture: { initial: ['Motorisation du portail, posée', 'Piliers maçonnés.', 'grillage-rigide'], scene: ['fence-strip'] },
  pac: { initial: ['Désembouage du circuit de chauffage', 'Vue de face schématique : logement, coin technique et unité extérieure', 'radiateurs-fonte-acier'], scene: ['underfloor'] },
  climatisation: { initial: ['Puissance de climatisation recommandée', 'Plan schématique vu de dessus : pièces', 'encastrees'], scene: ['trunking'] },
  photovoltaique: { initial: ['Batterie de stockage', 'Pan de toiture déplié au-dessus de la façade, ', 'sud-est-ouest'], scene: ['flat-roof'] },
  immobilier: { initial: ['Stationnement ou cave', 'Maison sans terrain, en bord de rue.', 'apres-2012'], scene: ['garage-door'] },
  terrasse: { initial: ['Drainage sous la terrasse', 'Dalles de longueurs variées posées en rangs.', 'pin-traite'], scene: ['deck-frame'] },
  piscine: { initial: ['Piscine en kit de blocs', 'Alarme de piscine posée sur la margelle.', 'liner-black'], scene: ['coping-joint'] },
  menuiseries: { initial: ['Évacuation des anciennes menuiseries', 'Façade de maison sur deux niveaux en vue de face', 'retardateur'], scene: ['shutter-slat'] },
  cuisine: { initial: ['Dépose et évacuation de l’ancienne cuisine', 'Cuisine en deux rangées face à face', 'bois-massif'], scene: ['stool-metal'] },
  'salle-de-bain': { initial: ['Revêtement antidérapant (classement PN18 ou PN24)', 'dessinée en transparence', 'baignoire-douche'], scene: ['bath-mat'] },
  extension: { initial: ['Jonction avec la toiture existante', 'accolée au pignon droit', 'maison-ossature-bois'], scene: ['house-ridge'] },
  toiture: { initial: ["Dépose de l'ancienne couverture", 'montre les couches de la toiture', 'refection-sarking'], scene: ['sarking-board'] },
};

/** The JavaScript of a build holds the markers of its trade and none of the other trades'. */
function expectOwnTradeOnly(demo: Demo): void {
  const dist = distOf(demo);
  const scripts = readdirSync(join(dist, 'assets')).filter((name) => name.endsWith('.js'));
  const code = (names: string[]): string => names.map((name) => readFileSync(join(dist, 'assets', name), 'utf8')).join('\n');
  const initial = code(scripts.filter((name) => !/three/i.test(name)));
  const scene = code(scripts.filter((name) => /three/i.test(name)));
  expect(Object.keys(TRADE_MARKERS)).toContain(demo.trade);
  for (const [trade, markers] of Object.entries(TRADE_MARKERS)) {
    const own = trade === demo.trade;
    for (const marker of markers.initial) expect(initial.includes(marker), `${trade}: ${marker}`).toBe(own);
    for (const marker of markers.scene) expect(scene.includes(marker), `${trade} (3D): ${marker}`).toBe(own);
  }
}

let sandbox = '';

/** A copy of the repository configs in which one client can be altered. */
function withClient(id: string, change: (config: Record<string, any>) => void, source = 'demo-pergola'): string {
  const path = join(sandbox, 'configs/clients', id);
  cpSync(join(repoRoot, 'configs/clients', source), path, { recursive: true });
  const config = JSON.parse(readFileSync(join(path, 'config.json'), 'utf8')) as Record<string, any>;
  config.clientId = id;
  change(config);
  writeFileSync(join(path, 'config.json'), JSON.stringify(config));
  return id;
}

beforeAll(() => {
  sandbox = mkdtempSync(join(tmpdir(), 'e3d-build-'));
  cpSync(join(repoRoot, 'configs/templates'), join(sandbox, 'configs/templates'), { recursive: true });
});

afterAll(() => {
  if (sandbox) rmSync(sandbox, { recursive: true, force: true });
});

describe('loading a client at build time', () => {
  it('accepts the four demonstrations of the repository', () => {
    for (const demo of DEMOS) {
      const build = loadClientBuild(demo.id, repoRoot);
      expect(build.template.id).toBe(demo.trade);
      expect(build.turnstileSiteKey).toBe('1x00000000000000000000AA');
      expect(build.headers).toContain("frame-ancestors 'self' https://www.entreprise-demo.example");
      expect(build.headers).toContain('X-Robots-Tag: noindex, nofollow');
      expect(build.page.title).toContain('Entreprise Démo');
      expect(build.page.themeCss).toMatch(/^:root\{--e3d-surface:#[0-9a-f]{6};/);
    }
  });

  it('keeps out of the page what only the server needs', () => {
    const id = withClient('demo-secrets', (config) => {
      config.leads.recipients = ['boite-interne@entreprise-demo.example'];
      config.leads.webhook = { url: 'https://hooks.entreprise-demo.example/jeton-a-ne-pas-publier' };
      config.leads.sheet = { url: 'https://feuilles.entreprise-demo.example/jeton-a-ne-pas-publier' };
    });
    const build = loadClientBuild(id, sandbox);
    const shipped = JSON.stringify(build.publicClient);
    expect(shipped).not.toContain('boite-interne');
    expect(shipped).not.toContain('jeton-a-ne-pas-publier');
    expect(build.publicClient.leads.recipients).toEqual([]);
    expect(build.publicClient.contact.email).toBe('contact@entreprise-demo.example');
    expect(toPublicClient(build.publicClient)).toEqual(build.publicClient);
    // The file the Function reads holds the same public data as the page, nothing more.
    expect(build.estimatorData.fileName).toBe('e3d-estimator.json');
    expect(build.estimatorData.source).not.toContain('boite-interne');
    expect(build.estimatorData.source).not.toContain('jeton-a-ne-pas-publier');
    expect(parseEstimatorData(JSON.parse(build.estimatorData.source))).toEqual({ template: build.template, client: build.publicClient });
  });

  it('stops on a configuration that does not validate', () => {
    const cases: [string, (config: Record<string, any>) => void][] = [
      ['demo-couleur', (config) => (config.brand.colors.primary = 'bleu')],
      ['demo-siret', (config) => delete config.legal.siret],
      ['demo-champ', (config) => (config.inconnu = true)],
      ['demo-metier', (config) => (config.trade = 'inexistant')],
      ['demo-origine', (config) => (config.domain.embedOrigins = ['javascript:alert(1)'])],
    ];
    for (const [id, change] of cases) {
      expect(() => loadClientBuild(withClient(id, change), sandbox), id).toThrow(ClientBuildError);
    }
  });

  it('stops without an anti-robot site key, and on a test key outside a demonstration', () => {
    expect(() => loadClientBuild(withClient('demo-sans-cle', (config) => delete config.turnstile), sandbox)).toThrow(/turnstile\.siteKey/);
    expect(() => loadClientBuild(withClient('client-reel', () => undefined), sandbox)).toThrow(/réservée aux démonstrations/);
    const real = withClient('client-reel-2', (config) => (config.turnstile = { siteKey: '0x4AAAAAAAexempleDeCle00' }));
    const build = loadClientBuild(real, sandbox);
    expect(build.turnstileSiteKey).toBe('0x4AAAAAAAexempleDeCle00');
    // A real client may be indexed: no robots header.
    expect(build.headers).not.toContain('X-Robots-Tag');
  });

  it('stops on an unknown client, an unreadable file or a folder that does not match', () => {
    expect(() => loadClientBuild('absent', sandbox)).toThrow(/introuvable/);
    expect(() => loadClientBuild('../../etc', sandbox)).toThrow(/E3D_CLIENT invalide/);
    expect(() => loadClientBuild('', sandbox)).toThrow(/E3D_CLIENT invalide/);
    const renamed = withClient('demo-renomme', (config) => (config.clientId = 'autre-nom'));
    expect(() => loadClientBuild(renamed, sandbox)).toThrow(/différent du nom du dossier/);
    const broken = withClient('demo-casse', () => undefined);
    writeFileSync(join(sandbox, 'configs/clients', broken, 'config.json'), '{ pas du json');
    expect(() => loadClientBuild(broken, sandbox)).toThrow(/illisible/);
  });

  it('takes a logo only from the public folder of the client', () => {
    const logo = (src: string) => (config: Record<string, any>) => (config.brand.logo = { src, alt: 'Entreprise Démo' });
    // An address on another host would be a third-party request, refused by the content policy.
    expect(() => loadClientBuild(withClient('demo-logo-externe', logo('https://images.entreprise-demo.example/logo.svg')), sandbox)).toThrow(/brand\.logo\.src/);
    expect(() => loadClientBuild(withClient('demo-logo-donnees', logo('data:image/svg+xml,<svg/>')), sandbox)).toThrow(/brand\.logo\.src/);
    expect(() => loadClientBuild(withClient('demo-logo-remonte', logo('/../config.json')), sandbox)).toThrow(/brand\.logo\.src/);
    // A path whose file is missing would ship a broken image.
    const missing = withClient('demo-logo-absent', logo('/logo.svg'));
    expect(() => loadClientBuild(missing, sandbox)).toThrow(/logo introuvable/);
    const present = withClient('demo-logo-present', logo('/marque/logo.svg'));
    mkdirSync(join(sandbox, 'configs/clients', present, 'public/marque'), { recursive: true });
    writeFileSync(join(sandbox, 'configs/clients', present, 'public/marque/logo.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
    expect(loadClientBuild(present, sandbox).publicClient.brand.logo?.src).toBe('/marque/logo.svg');
    // A client file cannot replace what the build or Pages own.
    writeFileSync(join(sandbox, 'configs/clients', present, 'public/_headers'), '/*\n  X-Test: 1\n');
    expect(() => loadClientBuild(present, sandbox)).toThrow(/fichiers réservés/);
    rmSync(join(sandbox, 'configs/clients', present, 'public/_headers'));
    // Nor the data the Function recomputes leads with.
    writeFileSync(join(sandbox, 'configs/clients', present, 'public/e3d-estimator.json'), '{}');
    expect(() => loadClientBuild(present, sandbox)).toThrow(/fichiers réservés dans public\/ \(e3d-estimator\.json\)/);
  });

  it('takes option pictures only from the public folder of the client, like the logo', () => {
    const root = mkdtempSync(join(tmpdir(), 'e3d-build-images-'));
    try {
      cpSync(join(repoRoot, 'configs/templates'), join(root, 'configs/templates'), { recursive: true });
      cpSync(join(repoRoot, 'configs/clients/demo-pergola'), join(root, 'configs/clients/demo-pergola'), { recursive: true });
      const templatePath = join(root, 'configs/templates/pergola.json');
      const original = readFileSync(templatePath, 'utf8');
      const withImage = (image: string): void => {
        const template = JSON.parse(original) as { fields: Record<string, { options?: { image?: string }[] }> };
        const field = Object.values(template.fields).find((candidate) => (candidate.options?.length ?? 0) > 0);
        if (!field?.options?.[0]) throw new Error('no option in the pergola template');
        field.options[0].image = image;
        writeFileSync(templatePath, JSON.stringify(template));
      };
      for (const image of ['https://images.entreprise-demo.example/option.webp', 'data:image/svg+xml,<svg/>', '/../config.json', 'javascript:alert(1)']) {
        withImage(image);
        expect(() => loadClientBuild('demo-pergola', root), image).toThrow(/image de l'option/);
      }
      withImage('/options/bioclimatique.webp');
      expect(() => loadClientBuild('demo-pergola', root)).toThrow(/image introuvable/);
      mkdirSync(join(root, 'configs/clients/demo-pergola/public/options'), { recursive: true });
      writeFileSync(join(root, 'configs/clients/demo-pergola/public/options/bioclimatique.webp'), 'RIFF');
      expect(loadClientBuild('demo-pergola', root).template.id).toBe('pergola');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('escapes nothing by itself but never lets markup into the theme', () => {
    const id = withClient('demo-police', (config) => (config.brand.fonts = { ui: 'Inter</style><script>alert(1)</script>' }));
    let css = '';
    try {
      css = loadClientBuild(id, sandbox).page.themeCss;
    } catch (error) {
      expect(error).toBeInstanceOf(ClientBuildError);
      return;
    }
    expect(css).not.toMatch(/[<>]/);
  });
});

describe('Pages Function /api/lead', () => {
  it('is wired to the lead handlers and refuses, without any network call, what must not go through', async () => {
    const calls: unknown[] = [];
    const realFetch = globalThis.fetch;
    globalThis.fetch = ((...args: unknown[]) => {
      calls.push(args);
      return Promise.reject(new Error('no network in tests'));
    }) as typeof fetch;
    try {
      const fn = await import('../functions/api/lead');
      expect(Object.keys(fn).sort()).toEqual(['onRequest', 'onRequestOptions', 'onRequestPost']);
      type Context = Parameters<typeof fn.onRequest>[0];
      const origin = 'https://estimation.entreprise-demo.example';
      const url = `${origin}/api/lead`;
      // Fictitious values: nothing here opens an account anywhere.
      const env = {
        TURNSTILE_SECRET_KEY: 'cle-fictive-de-test',
        LEAD_CHANNEL: 'resend',
        RESEND_API_KEY: 'cle-fictive-de-test',
        LEAD_RECIPIENTS: 'contact@entreprise-demo.example',
        LEAD_FROM: 'estimation@entreprise-demo.example',
        COMPANY_NAME: 'Entreprise Démo',
        ALLOWED_ORIGINS: origin,
        IP_SALT: 'sel-fictif-de-test-0123456789abcdef',
      };
      const context = (request: Request, vars: Record<string, string>): Context => ({ request, env: vars, waitUntil: () => undefined }) as unknown as Context;
      const post = (from: string, body: string): Request => new Request(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: from }, body });
      const status = async (response: Promise<Response>): Promise<[number, boolean]> => {
        const answer = await response;
        return [answer.status, ((await answer.json()) as { ok: boolean }).ok];
      };

      // Deployed without its variables, the Function fails closed.
      expect(await status(fn.onRequestPost(context(post(origin, '{}'), {})))).toEqual([500, false]);
      expect(await status(fn.onRequest(context(new Request(url, { method: 'GET' }), env)))).toEqual([405, false]);
      expect(await status(fn.onRequestPost(context(post('https://ailleurs.example', '{}'), env)))).toEqual([403, false]);
      expect(await status(fn.onRequestPost(context(post(origin, '{ pas du json'), env)))).toEqual([400, false]);
      expect((await fn.onRequestOptions(context(new Request(url, { method: 'OPTIONS', headers: { Origin: origin } }), env))).status).toBeLessThan(300);
      expect(calls).toEqual([]);
    } finally {
      globalThis.fetch = realFetch;
    }
  });
});

describe('simulated /api/lead of the dev server', () => {
  const example = JSON.parse(readFileSync(join(repoRoot, 'packages/lead/examples/submission.example.json'), 'utf8')) as Record<string, unknown>;

  it('answers like the real Function on the three scenarios, and sends nothing', () => {
    const ok = devLeadAnswer(example, 'ok');
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ ok: true, reference: expect.stringMatching(/^EST-\d{6}-[2-9A-HJKMNP-Z]{6}$/) });
    expect(devLeadAnswer(example, 'slow').status).toBe(200);
    expect(devLeadAnswer(example, 'fail')).toEqual({ status: 502, body: { ok: false, error: 'delivery-failed' } });
  });

  it('refuses a malformed, too fast or trapped request', () => {
    expect(devLeadAnswer(null, 'ok')).toEqual({ status: 400, body: { ok: false, error: 'invalid' } });
    expect(devLeadAnswer({ ...example, lead: {} }, 'ok').status).toBe(400);
    expect(devLeadAnswer({ ...example, elapsedMs: 500 }, 'ok')).toEqual({ status: 400, body: { ok: false, error: 'spam' } });
    expect(devLeadAnswer({ ...example, hp: 'robot' }, 'ok').status).toBe(400);
    expect(devLeadAnswer({ ...example, turnstileToken: '' }, 'ok').status).toBe(400);
  });
});

describe('built output of each demonstration', () => {
  for (const demo of DEMOS) {
    describe(demo.id, () => {
      const dist = distOf(demo);
      const assets = (): string[] => readdirSync(join(dist, 'assets'));
      const read = (path: string): string => readFileSync(join(dist, path), 'utf8');

      it('holds the page, hashed assets, _headers and embed.js, and nothing unexpected', () => {
        expect(readdirSync(dist).sort()).toEqual(['_headers', 'assets', 'e3d-estimator.json', 'embed.js', 'index.html', 'robots.txt']);
        expect(read('robots.txt')).toBe('User-agent: *\nAllow: /\n');
        expect(parseEstimatorData(JSON.parse(read('e3d-estimator.json')))?.client.clientId).toBe(demo.id);
        for (const name of assets()) expect(name).toMatch(/^[A-Za-z0-9_.-]+-[A-Za-z0-9_-]{8}\.(?:js|css)$/);
        expect(assets().some((name) => name.endsWith('.map'))).toBe(false);
        const headers = read('_headers');
        expect(headers).toMatch(/^\/\*\n {2}Content-Security-Policy: default-src 'self'; script-src 'self' https:\/\/challenges\.cloudflare\.com;/);
        // The address suggestions of the property form are the only other host the page may call.
        expect(headers).toContain(demo.trade === 'immobilier' ? "connect-src 'self' https://data.geopf.fr;" : "connect-src 'self';");
        expect(headers).toContain('/assets/*\n  Cache-Control: public, max-age=31536000, immutable');
        const loader = read('embed.js');
        expect(loader.length).toBeGreaterThan(500);
        expect(loader.includes('data-target')).toBe(true);
        expect(/[^\x00-\x7f]/.test(loader), 'loader is pure ASCII').toBe(false);
      });

      it('has a French page that loads only its own files', () => {
        const html = read('index.html');
        expect(html).toContain('<html lang="fr">');
        expect(html).toMatch(/<title>[^<]+ \| Entreprise Démo<\/title>/);
        const urls = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((match) => match[1] ?? '');
        expect(urls.length).toBeGreaterThanOrEqual(2);
        for (const url of urls) expect(url, url).toMatch(/^\/assets\/[A-Za-z0-9_.-]+$/);
        // No inline script (the content policy would refuse it), and the 3D chunk is not preloaded.
        expect(html).not.toMatch(/<script(?![^>]*\bsrc=)[^>]*>/);
        expect(html).not.toMatch(/three/i);
        expect(html).not.toMatch(/fonts\.googleapis|gstatic|cdn\./i);
      });

      it('ships neither the lead recipients nor any third-party address but the anti-robot one', () => {
        const client = JSON.parse(readFileSync(join(repoRoot, 'configs/clients', demo.id, 'config.json'), 'utf8')) as { leads: { recipients: string[] } };
        const code = assets()
          .filter((name) => name.endsWith('.js'))
          .map((name) => read(`assets/${name}`))
          .join('\n');
        for (const recipient of client.leads.recipients) expect(code.includes(recipient), 'lead recipient in the bundle').toBe(false);
        const hosts = new Set([...code.matchAll(/https?:\/\/([a-z0-9.-]+\.[a-z]{2,})/gi)].map((match) => (match[1] ?? '').toLowerCase()));
        // Addresses present as text or links (sources of the notices, legal pages of the client, XML namespaces),
        // none of them is requested by the page: the browser tests check the requests themselves.
        const requested = [...hosts].filter((host) => /googleapis|gstatic|google-analytics|googletagmanager|cloudflareinsights|jsdelivr|unpkg|cdnjs|sentry|hotjar|facebook/.test(host));
        expect(requested).toEqual([]);
        expect(hosts.has('challenges.cloudflare.com')).toBe(true);
        expect(/localStorage|sessionStorage|document\.cookie|indexedDB/.test(code), 'storage API in the bundle').toBe(false);
        expect(/dangerouslySetInnerHTML\s*:/.test(code), 'raw HTML injection in the bundle').toBe(false);
        // Production JSX only: development JSX carries the source paths of the build machine.
        expect(/lineNumber:\d+,columnNumber:\d+/.test(code), 'development JSX in the bundle').toBe(false);
        expect(code.includes(repoRoot), 'path of the build machine in the bundle').toBe(false);
      });

      it('stays within the size budgets (gzip)', () => {
        const html = read('index.html');
        const entry = /src="\/assets\/([^"]+\.js)"/.exec(html)?.[1] ?? '';
        const entryCode = read(`assets/${entry}`);
        // Everything the entry imports statically counts as initial JavaScript.
        const staticImports = [...entryCode.matchAll(/(?:from|import)\s*["'`]\.\/([^"'`]+\.js)["'`]/g)].map((match) => match[1] ?? '');
        const initial = [entry, ...staticImports].filter((name) => !/three/i.test(name));
        expect(staticImports.filter((name) => /three/i.test(name)), 'the 3D chunk is only imported dynamically').toEqual([]);
        const gzip = (name: string): number => gzipSync(readFileSync(join(dist, 'assets', name)), { level: 9 }).length;
        const initialSize = initial.reduce((sum, name) => sum + gzip(name), 0);
        const scene = assets().filter((name) => /three/i.test(name) && name.endsWith('.js'));
        expect(scene).toHaveLength(1);
        expect(/import\(\s*["'`]\.\/three-/.test(entryCode), 'the entry asks for the 3D chunk with import()').toBe(true);
        expect(initialSize, `initial JS ${initialSize} B gzip`).toBeLessThanOrEqual(INITIAL_JS_BUDGET);
        expect(initialSize, `initial JS ${initialSize} B gzip, margin kept under the budget`).toBeLessThanOrEqual(INITIAL_JS_TARGET);
        expect(gzip(scene[0] ?? ''), 'scene chunk gzip').toBeLessThanOrEqual(SCENE_JS_BUDGET);
      });

      it('holds the code of its own trade only', () => expectOwnTradeOnly(demo));
    });
  }
});

describe('built output of each variant', () => {
  for (const variant of VARIANTS) {
    it(`${variant.id} holds the code of its own trade only`, () => expectOwnTradeOnly(variant));
  }
});
