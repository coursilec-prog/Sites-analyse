/**
 * Builds the page of a demonstration from its manifest, with the prospect demonstration mode of the
 * estimator (`apps/estimator/build/prospect-demo.ts`). The build runs in a child process that only
 * receives what it needs: no key, no token, nothing of the job's environment. Nothing is deployed.
 *
 * Output, in `demos/<slug>/site/`:
 *   d/<token>/index.html, d/<token>/assets/   the page, served under its private address
 *   _headers, robots.txt, 404.html            the same for every demonstration
 */
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { REPO_ROOT } from '../paths';

export const ESTIMATOR_ROOT = join(REPO_ROOT, 'apps/estimator');
/** A build takes a few seconds; past this, something is stuck. */
const BUILD_TIMEOUT_MS = 180_000;

export class DemoSiteError extends Error {
  override name = 'DemoSiteError';
}

function viteBin(): string {
  const require = createRequire(join(ESTIMATOR_ROOT, 'package.json'));
  const manifest = require.resolve('vite/package.json');
  const pkg = JSON.parse(readFileSync(manifest, 'utf8')) as { bin?: string | Record<string, string> };
  const bin = typeof pkg.bin === 'string' ? pkg.bin : pkg.bin?.vite;
  if (!bin) throw new DemoSiteError('Exécutable de Vite introuvable.');
  return join(dirname(manifest), bin);
}

export interface DemoSiteInput {
  /** `demos/<slug>/demo.json` */
  manifestFile: string;
  /** `demos/<slug>/site` */
  siteDir: string;
  /** Who made the mock-up (identity, address), shown in its footer. */
  editor: string | null;
}

/** Runs the build; resolves with the folder of the page, rejects with the end of the build log. */
export function buildDemoSite(input: DemoSiteInput, token: string): Promise<string> {
  const env: Record<string, string> = {
    PATH: process.env.PATH ?? '/usr/bin:/bin',
    NODE_ENV: 'production',
    E3D_PROSPECT_DEMO: input.manifestFile,
    E3D_PROSPECT_DEMO_OUT: input.siteDir,
  };
  if (process.env.HOME) env.HOME = process.env.HOME;
  if (process.env.TMPDIR) env.TMPDIR = process.env.TMPDIR;
  if (input.editor) env.E3D_PROSPECT_DEMO_EDITOR = input.editor;
  return new Promise((done, fail) => {
    const child = spawn(process.execPath, [viteBin(), 'build', '--config', join(ESTIMATOR_ROOT, 'vite.config.ts'), '--logLevel', 'warn'], {
      cwd: ESTIMATOR_ROOT,
      env,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let log = '';
    const keep = (chunk: Buffer): void => {
      log = (log + chunk.toString('utf8')).slice(-4000);
    };
    child.stdout.on('data', keep);
    child.stderr.on('data', keep);
    const timer = setTimeout(() => child.kill('SIGKILL'), BUILD_TIMEOUT_MS);
    child.on('error', (error) => {
      clearTimeout(timer);
      fail(new DemoSiteError(`Build impossible à lancer : ${error.message}`));
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      const page = join(input.siteDir, 'd', token, 'index.html');
      if (code === 0 && existsSync(page)) {
        done(dirname(page));
        return;
      }
      const tail = log.trim().split('\n').slice(-8).join(' | ');
      fail(new DemoSiteError(`Build de la démo en échec (code ${code ?? 'interrompu'}) : ${tail || 'aucun message'}`));
    });
  });
}

/** Token of the private address of a manifest (`…/d/<token>`), or null. */
export function tokenOfManifest(manifest: unknown): string | null {
  const url = typeof manifest === 'object' && manifest !== null ? (manifest as { url?: unknown }).url : undefined;
  if (typeof url !== 'string') return null;
  return /\/d\/([a-km-z2-9]{24})$/.exec(url)?.[1] ?? null;
}
