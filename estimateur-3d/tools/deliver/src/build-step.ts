/**
 * Step 3a: build of the client. The deliverable is exactly what goes to Cloudflare Pages:
 * `livrable/dist` (the estimator built for this client, with `_headers` and `embed.js`) and
 * `livrable/functions/api/lead.js` (the Function, bundled into one file with no import), plus
 * `MANIFEST.json` (digests, sizes, origin) that the check and the deployment compare against.
 */
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { gzipSync } from 'node:zlib';
import type { TradeTemplate } from '@e3d/core';
import { tradeRegistries } from '@e3d/estimator/build/trades';
import { currentAcceptance } from './acceptance-step';
import { loadClient, record } from './client';
import type { LoadedClient } from './client';
import { DeliverError, EXIT } from './context';
import type { Context } from './context';
import { describeFiles, readBytes, readJsonFile, sha256, writeJson } from './files';
import type { FileEntry } from './files';
import { ESTIMATOR_ROOT } from './paths';
import type { ClientPaths } from './paths';
import { textTable } from './text';

const KB = 1024;
/** Same budgets as the estimator (apps/estimator/scripts/size.mjs). */
export const INITIAL_JS_BUDGET = 80 * KB;
export const LAZY_JS_BUDGET = 250 * KB;

export interface SizeReport {
  initialJsGzip: number;
  largestLazyJsGzip: number;
  totalBytes: number;
  files: number;
  rows: { kind: string; file: string; bytes: number; gzip: number }[];
}

export interface Manifest {
  format: 'e3d-livrable/1';
  clientId: string;
  builtAt: string;
  configSha256: string;
  quotesSha256: string | null;
  acceptance: { at: string; outcome: 'ok' | 'derogation' };
  templateVersion: string;
  /** Commit of the monorepo the deliverable was built from, `-modifie` when the tree had changes. */
  source: string | null;
  files: FileEntry[];
  /** Digest of every file of `dist/` and `functions/`. */
  livrableSha256: string;
  sizes: SizeReport;
}

export function measureSizes(dist: string): SizeReport {
  const html = existsSync(join(dist, 'index.html')) ? readFileSync(join(dist, 'index.html'), 'utf8') : '';
  const referenced = new Set([...html.matchAll(/(?:src|href)="\/?(assets\/[^"]+)"/g)].map((match) => match[1]));
  const files = describeFiles(dist);
  const gzip = (file: string): number => gzipSync(readBytes(join(dist, file)), { level: 9 }).length;
  const rows = files
    .filter((file) => /\.(?:js|css|html)$/.test(file.path))
    .map((file) => {
      const kind = file.path.endsWith('.js') && file.path.startsWith('assets/') ? (referenced.has(file.path) ? 'js initial' : 'js à la demande') : file.path.split('.').pop() ?? '';
      return { kind, file: file.path, bytes: file.bytes, gzip: gzip(file.path) };
    });
  return {
    initialJsGzip: rows.filter((row) => row.kind === 'js initial').reduce((sum, row) => sum + row.gzip, 0),
    largestLazyJsGzip: Math.max(0, ...rows.filter((row) => row.kind === 'js à la demande').map((row) => row.gzip)),
    totalBytes: files.reduce((sum, file) => sum + file.bytes, 0),
    files: files.length,
    rows,
  };
}

export function kb(bytes: number): string {
  return `${(bytes / KB).toFixed(1).replace('.', ',')} Ko`;
}

function gitSource(repoRoot: string): string | null {
  try {
    const head = execFileSync('git', ['rev-parse', '--short=12', 'HEAD'], { cwd: repoRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    const dirty = execFileSync('git', ['status', '--porcelain', '--', 'apps', 'packages', 'configs/templates'], { cwd: repoRoot, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    return dirty ? `${head}-modifie` : head;
  } catch {
    return null;
  }
}

/** Runs the Vite build of the estimator for one client, in its own process (the client is chosen by the environment). */
function buildEstimator(ctx: Context, paths: ClientPaths): Promise<string> {
  const vite = join(dirname(createRequire(import.meta.url).resolve('vite/package.json')), 'bin/vite.js');
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(ctx.env)) if (value !== undefined) env[key] = value;
  Object.assign(env, { E3D_CLIENT: paths.clientId, E3D_CONFIG_ROOT: paths.configRoot, NODE_ENV: 'production' });
  return new Promise((done, fail) => {
    const child = spawn(process.execPath, [vite, 'build', '--config', join(ESTIMATOR_ROOT, 'vite.config.ts'), '--outDir', paths.dist, '--emptyOutDir'], {
      cwd: ESTIMATOR_ROOT,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let output = '';
    child.stdout.on('data', (chunk: Buffer) => (output += chunk.toString('utf8')));
    child.stderr.on('data', (chunk: Buffer) => (output += chunk.toString('utf8')));
    child.on('error', fail);
    child.on('close', (code) => {
      if (code === 0) done(output);
      else {
        const tail = output.replace(/\x1b\[[0-9;]*m/g, '').trim().split('\n').slice(-12);
        fail(new DeliverError(`Build du client « ${paths.clientId} » en échec (code ${code}).`, EXIT.refused, tail));
      }
    });
  });
}

/** Bundles the Pages Function into a single file with no import, so that the deployment needs nothing of the monorepo. */
async function bundleFunction(paths: ClientPaths, template: TradeTemplate): Promise<void> {
  const { build } = await import('vite');
  await build({
    configFile: false,
    root: ESTIMATOR_ROOT,
    logLevel: 'warn',
    publicDir: false,
    // Like the page: the trade registries keep only the trade of this client.
    plugins: [tradeRegistries(() => template)],
    ssr: { noExternal: true, target: 'webworker' },
    build: {
      ssr: 'functions/api/lead.ts',
      outDir: dirname(paths.functionFile),
      emptyOutDir: true,
      minify: false,
      target: 'es2022',
      copyPublicDir: false,
      rollupOptions: { output: { entryFileNames: 'lead.js', format: 'es' } },
    },
  });
  const code = readFileSync(paths.functionFile, 'utf8');
  if (/^\s*import\s|\bimport\(|\brequire\(/m.test(code)) {
    throw new DeliverError('Function : le fichier produit importe encore un module, il ne serait pas autonome.', EXIT.refused);
  }
}

export interface BuildOptions {
  clientId: string;
  command: string;
}

export function readManifest(paths: ClientPaths): Manifest | null {
  return existsSync(paths.manifest) ? (readJsonFile(paths.manifest, 'Manifeste du livrable') as Manifest) : null;
}

/** Stops unless the bench covers this exact configuration (or a recorded waiver does). */
export function requireAcceptance(client: LoadedClient): { at: string; outcome: 'ok' | 'derogation' } {
  const acceptance = currentAcceptance(client);
  if (!acceptance) {
    throw new DeliverError(
      `Pas de banc d'acceptation valable pour la config actuelle de « ${client.config.clientId} » (jamais passé, refusé, ou config et devis modifiés depuis) : pnpm deliver acceptation --client ${client.config.clientId}.`,
      EXIT.refused,
    );
  }
  return acceptance;
}

/** `pnpm deliver build --client <id>` */
export async function runBuild(ctx: Context, options: BuildOptions): Promise<number> {
  const client = loadClient(ctx, options.clientId);
  const { paths, config } = client;
  const acceptance = requireAcceptance(client);
  if (!config.turnstile?.siteKey) {
    throw new DeliverError(
      `Clé de site Turnstile absente : créez le widget Turnstile dans le compte Cloudflare du client (nom d'hôte ${config.domain.host}), reportez la clé de site dans le questionnaire (turnstileSiteKey) et relancez pnpm deliver config --client ${config.clientId}.`,
    );
  }
  rmSync(paths.livrable, { recursive: true, force: true });
  const output = await buildEstimator(ctx, paths);
  await bundleFunction(paths, client.template);

  const warnings = output
    .replace(/\x1b\[[0-9;]*m/g, '')
    .split('\n')
    .filter((line) => line.includes(`[${config.clientId}]`))
    .map((line) => line.slice(line.indexOf(`[${config.clientId}]`) + config.clientId.length + 2).trim());
  const sizes = measureSizes(paths.dist);
  const files = describeFiles(paths.livrable).filter((file) => file.path !== 'MANIFEST.json');
  const manifest: Manifest = {
    format: 'e3d-livrable/1',
    clientId: config.clientId,
    builtAt: ctx.now().toISOString(),
    configSha256: client.configSha,
    quotesSha256: client.quotesSha,
    acceptance,
    templateVersion: config.templateVersion,
    source: gitSource(ctx.repoRoot),
    files,
    livrableSha256: livrableDigest(paths),
    sizes,
  };
  writeJson(paths.manifest, manifest);

  ctx.io.say(`Livrable de « ${config.clientId} » : ${paths.livrable}`);
  ctx.io.raw(
    textTable([
      ['fichier', 'octets', 'gzip', 'type'],
      ...sizes.rows.map((row) => [row.file, String(row.bytes), kb(row.gzip), row.kind]),
      ['functions/api/lead.js', String(files.find((file) => file.path === 'functions/api/lead.js')?.bytes ?? 0), '', 'Function'],
    ]).join('\n'),
  );
  ctx.io.say(`JS initial ${kb(sizes.initialJsGzip)} gzip (budget ${kb(INITIAL_JS_BUDGET)}), plus gros fichier à la demande ${kb(sizes.largestLazyJsGzip)} (budget ${kb(LAZY_JS_BUDGET)}).`);
  for (const warning of warnings) ctx.io.say(`  build : ${warning}`);
  ctx.io.say(`Prochaine étape : pnpm deliver controle --client ${config.clientId}`);
  record(ctx, paths, {
    step: 'build',
    command: options.command,
    outcome: 'ok',
    summary: `Livrable construit : ${files.length} fichiers, ${kb(sizes.totalBytes)} dans dist.`,
    data: {
      livrableSha256: manifest.livrableSha256,
      configSha256: client.configSha,
      source: manifest.source,
      files: files.length,
      initialJsGzip: sizes.initialJsGzip,
      largestLazyJsGzip: sizes.largestLazyJsGzip,
    },
  });
  return EXIT.ok;
}

/** Digest of what is deployed: `dist/` and `functions/`, names and contents. */
export function livrableDigest(paths: ClientPaths): string {
  const entries = describeFiles(paths.livrable).filter((file) => file.path !== 'MANIFEST.json');
  return sha256(entries.map((file) => `${file.path}\0${file.sha256}`).join('\n'));
}
