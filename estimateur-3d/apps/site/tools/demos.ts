/**
 * Builds the demonstrations shown by the site, for development and tests: the real estimator
 * (`apps/estimator`), one build per demonstration client of `configs/clients`, exactly like
 * `E3D_CLIENT=demo-pergola pnpm --filter @e3d/estimator build`.
 *
 * One change only, made on a temporary copy of the configuration: the local origins of the site
 * are added to `domain.embedOrigins`, otherwise the estimator refuses to be framed by the site
 * (`frame-ancestors`) and never reports its height. The demonstrations deployed for the public
 * site need the same change, with the public origin of the site.
 *
 * Builds are cached in `node_modules/.cache/e3d-site-demos`, keyed by a hash of everything they
 * are made of (estimator, packages, configurations, origins).
 */
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const siteRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const repoRoot = resolve(siteRoot, '../..');
export const estimatorRoot = join(repoRoot, 'apps/estimator');
export const demosCacheRoot = join(siteRoot, 'node_modules/.cache/e3d-site-demos');

const SKIP = new Set(['node_modules', 'dist', '.cache', 'shots', 'tests', 'e2e']);

/** True when `configs/clients/<id>/config.json` exists: the demonstration can be built. */
export function demoConfigExists(clientId: string): boolean {
  return /^[a-z0-9][a-z0-9-]{1,62}$/.test(clientId) && existsSync(join(repoRoot, 'configs/clients', clientId, 'config.json'));
}

function listFiles(path: string, out: string[]): void {
  if (!existsSync(path)) return;
  const stat = statSync(path);
  if (stat.isFile()) {
    out.push(path);
    return;
  }
  for (const name of readdirSync(path).sort()) {
    if (!SKIP.has(name)) listFiles(join(path, name), out);
  }
}

/** Hash of the sources of an estimator build: any change rebuilds the demonstrations. */
export async function sourcesHash(extra: unknown): Promise<string> {
  const files: string[] = [];
  for (const dir of ['apps/estimator', 'packages', 'configs']) listFiles(join(repoRoot, dir), files);
  const hash = createHash('sha256').update(JSON.stringify(extra));
  // `readFile` of `node:fs/promises`: the `node:fs` typings of `packages/legal` only declare the text form of `readFileSync`.
  for (const file of files) hash.update(relative(repoRoot, file)).update('\0').update(await readFile(file)).update('\0');
  return hash.digest('hex');
}

export interface DemoBuildOptions {
  clientIds: readonly string[];
  /** Origins allowed to frame the demonstrations, added to `domain.embedOrigins`. */
  parentOrigins: readonly string[];
  /** Rebuild even when the cache is up to date. */
  force?: boolean;
  log?: (message: string) => void;
}

export function demoDist(clientId: string): string {
  return join(demosCacheRoot, clientId);
}

/** Builds the demonstrations that are missing or out of date. Returns the output folder of each one. */
export async function buildDemos(options: DemoBuildOptions): Promise<Map<string, string>> {
  const log = options.log ?? ((message: string) => console.log(message));
  const ids = [...new Set(options.clientIds)].filter(demoConfigExists).sort();
  const outputs = new Map(ids.map((id) => [id, demoDist(id)] as const));
  const stampFile = join(demosCacheRoot, 'stamp.json');
  const stamp = await sourcesHash({ ids, origins: [...options.parentOrigins].sort() });
  const upToDate =
    !options.force &&
    existsSync(stampFile) &&
    readFileSync(stampFile, 'utf8') === stamp &&
    ids.every((id) => existsSync(join(demoDist(id), 'index.html')));
  if (upToDate) return outputs;

  const { build } = await import('vite');
  const configRoot = mkdtempSync(join(tmpdir(), 'e3d-site-demos-'));
  const previous = { client: process.env.E3D_CLIENT, root: process.env.E3D_CONFIG_ROOT };
  try {
    cpSync(join(repoRoot, 'configs/templates'), join(configRoot, 'configs/templates'), { recursive: true });
    for (const id of ids) {
      const target = join(configRoot, 'configs/clients', id);
      cpSync(join(repoRoot, 'configs/clients', id), target, { recursive: true });
      const configPath = join(target, 'config.json');
      const config = JSON.parse(readFileSync(configPath, 'utf8')) as { domain: { embedOrigins: string[] } };
      config.domain.embedOrigins = [...new Set([...config.domain.embedOrigins, ...options.parentOrigins])];
      writeFileSync(configPath, JSON.stringify(config, null, 2));
    }
    mkdirSync(demosCacheRoot, { recursive: true });
    process.env.E3D_CONFIG_ROOT = configRoot;
    for (const id of ids) {
      log(`[site] démo ${id} : build de l'estimateur…`);
      process.env.E3D_CLIENT = id;
      await build({
        root: estimatorRoot,
        configFile: join(estimatorRoot, 'vite.config.ts'),
        logLevel: 'error',
        build: { outDir: demoDist(id), emptyOutDir: true },
      });
    }
    writeFileSync(stampFile, stamp);
  } finally {
    rmSync(configRoot, { recursive: true, force: true });
    if (previous.client === undefined) delete process.env.E3D_CLIENT;
    else process.env.E3D_CLIENT = previous.client;
    if (previous.root === undefined) delete process.env.E3D_CONFIG_ROOT;
    else process.env.E3D_CONFIG_ROOT = previous.root;
  }
  return outputs;
}
