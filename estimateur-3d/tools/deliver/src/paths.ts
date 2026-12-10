/**
 * Where things live. The monorepo holds the code and the trade templates; each client has its own
 * delivery folder, outside git (`data/clients/<id>/` by default, `/data/` is ignored), because a real
 * configuration holds the business data of the client and the repository is public.
 */
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const DELIVER_ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
export const REPO_ROOT = resolve(DELIVER_ROOT, '../..');
export const ESTIMATOR_ROOT = join(REPO_ROOT, 'apps/estimator');
export const TEMPLATES_DIR = join(REPO_ROOT, 'configs/templates');
export const BANNED_CLAIMS_SCRIPT = join(REPO_ROOT, 'tools/lint/banned-claims.mjs');
export const BANNED_CLAIMS_LIST = join(REPO_ROOT, 'tools/lint/banned-claims.txt');

/** Identifier of a client: the name of its folder, as `E3D_CLIENT` expects it. */
export const CLIENT_ID = /^[a-z0-9][a-z0-9-]{1,62}$/;

/**
 * Ports of this package: 5370 to 5379, shifted by `E3D_PORT_OFFSET` like every other test server of
 * the monorepo, so that several checkouts can run side by side.
 */
export const BASE_PORTS = {
  /** `wrangler pages dev` of the local acceptance run. */
  pagesDev: 5370,
  /** Local stand-in for Turnstile, Brevo, Resend, the webhook and the Sheet. */
  stub: 5371,
  /** Inspector of `wrangler pages dev` (its default, 9229, is shared by every Node process). */
  inspector: 5372,
  /** Static server used by the tests of the online checks. */
  testSite: 5373,
} as const;

export type PortName = keyof typeof BASE_PORTS;

export function portOf(name: PortName, offset: number): number {
  return BASE_PORTS[name] + offset;
}

export function defaultClientsDir(env: Readonly<Record<string, string | undefined>>): string {
  const custom = env.E3D_DELIVER_DIR?.trim();
  return custom ? resolve(custom) : join(REPO_ROOT, 'data/clients');
}

export interface ClientPaths {
  clientId: string;
  /** `data/clients/<id>` */
  root: string;
  /** Answers of the client, written by hand from the onboarding form. */
  questionnaire: string;
  /** Root given to the build as `E3D_CONFIG_ROOT` (it holds `configs/`). */
  configRoot: string;
  configDir: string;
  config: string;
  quotes: string;
  publicDir: string;
  templatesDir: string;
  /** Delivery settings that are not part of the client configuration (sender, CMS, project). */
  settings: string;
  /** Exactly what goes to Cloudflare Pages: `dist/` and `functions/`. */
  livrable: string;
  dist: string;
  functionsDir: string;
  functionFile: string;
  manifest: string;
  reports: string;
  handover: string;
  journal: string;
}

export function clientPaths(clientsDir: string, clientId: string): ClientPaths {
  const root = join(clientsDir, clientId);
  const configRoot = root;
  const configDir = join(configRoot, 'configs/clients', clientId);
  const livrable = join(root, 'livrable');
  return {
    clientId,
    root,
    questionnaire: join(root, 'questionnaire.json'),
    configRoot,
    configDir,
    config: join(configDir, 'config.json'),
    quotes: join(configDir, 'acceptance/quotes.json'),
    publicDir: join(configDir, 'public'),
    templatesDir: join(configRoot, 'configs/templates'),
    settings: join(root, 'livraison.json'),
    livrable,
    dist: join(livrable, 'dist'),
    functionsDir: join(livrable, 'functions'),
    functionFile: join(livrable, 'functions/api/lead.js'),
    manifest: join(livrable, 'MANIFEST.json'),
    reports: join(root, 'rapports'),
    handover: join(root, 'remise'),
    journal: join(root, 'journal.jsonl'),
  };
}
