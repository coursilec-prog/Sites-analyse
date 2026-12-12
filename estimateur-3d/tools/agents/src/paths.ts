/**
 * Where the pipeline reads and writes.
 *
 * Every byte the jobs write goes under one data root, outside version control: the repository is
 * public and the data holds business contacts. Before anything is written, the root is checked with
 * `git check-ignore`; a folder of a git work tree that git does not ignore is refused.
 *
 * Layout (same in both modes):
 *   raw/<source>/<YYYY-MM-DD>.jsonl   raw extractions
 *   e3d.sqlite                         local database
 *   suppression/                       hashed opt-outs, never purged
 *   demos/<slug>/                      mock-up configs
 *   campaigns/<id>/                    drafts.jsonl, approved.jsonl, push-simulation.jsonl
 *   replies/<YYYY-MM>/                 incoming replies (raw events)
 *   clients/<slug>/                    reserved for the delivery tool
 *   runs/<job>/<timestamp>.json        cost, volumes, errors of each run
 *   config/                            local settings (sender identity, budget, mailboxes)
 *
 * Simulation (the default) uses `data/simulation/`, live mode uses `data/`: a simulated run never
 * mixes its rows with real ones.
 */
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const AGENTS_ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
export const REPO_ROOT = resolve(AGENTS_ROOT, '../..');
export const FIXTURES_DIR = join(AGENTS_ROOT, 'fixtures');
export const PROMPTS_DIR = join(AGENTS_ROOT, 'prompts');
export const SCHEMAS_DIR = join(AGENTS_ROOT, 'schemas');
export const EXAMPLE_CONFIG_DIR = join(AGENTS_ROOT, 'config');

export type RunMode = 'simulation' | 'live';

export const DATA_SUBDIRS = ['raw', 'suppression', 'demos', 'campaigns', 'replies', 'clients', 'runs'] as const;

export class UnsafeDataDirError extends Error {
  override name = 'UnsafeDataDirError';
}

export interface Locations {
  /** `E3D_DATA_DIR`, or `data/` at the root of the monorepo. */
  base: string;
  /** Where the jobs write: `<base>` in live mode, `<base>/simulation` in simulation. */
  root: string;
  /** Local settings, shared by both modes: `<base>/config`. */
  configDir: string;
}

export function resolveLocations(mode: RunMode, env: Readonly<Record<string, string | undefined>> = process.env): Locations {
  const custom = env.E3D_DATA_DIR?.trim();
  const base = custom ? resolve(custom) : join(REPO_ROOT, 'data');
  return { base, root: mode === 'simulation' ? join(base, 'simulation') : base, configDir: join(base, 'config') };
}

function nearestExisting(path: string): string {
  let current = resolve(path);
  while (!existsSync(current)) {
    const parent = dirname(current);
    if (parent === current) return current;
    current = parent;
  }
  return current;
}

export type GitStatus = 'outside-git' | 'ignored' | 'not-ignored';

/**
 * Tells whether `dir` may hold private data: outside any git work tree, or ignored by git there.
 * A probe path inside the folder is tested, so that a directory-only pattern (`/data/`) matches
 * even before the folder exists. Tracked files are never reported as ignored by `git check-ignore`.
 */
export function gitStatusOf(dir: string): GitStatus {
  const target = resolve(dir);
  const cwd = nearestExisting(target);
  const inside = spawnSync('git', ['rev-parse', '--is-inside-work-tree'], { cwd, encoding: 'utf8' });
  if (inside.status !== 0 || inside.stdout.trim() !== 'true') return 'outside-git';
  const probe = join(target, '.e3d-probe');
  const check = spawnSync('git', ['check-ignore', '-q', probe], { cwd, encoding: 'utf8' });
  if (check.status === 0) return 'ignored';
  if (check.status === 1) return 'not-ignored';
  throw new UnsafeDataDirError(`git check-ignore a échoué pour ${target} : ${check.stderr.trim()}`);
}

export function assertPrivateDir(dir: string): void {
  const status = gitStatusOf(dir);
  if (status === 'not-ignored') {
    throw new UnsafeDataDirError(
      `Refus d'écrire dans ${dir} : ce dossier appartient au dépôt git et n'est pas ignoré (git check-ignore). ` +
        'Choisissez un dossier ignoré (data/) ou hors du dépôt avec E3D_DATA_DIR.',
    );
  }
}

/**
 * Writes confined to the data root. The root is checked once, at creation; every path is then
 * resolved inside it, and a path that escapes it (`..`, absolute) is refused.
 */
export class DataStore {
  readonly root: string;

  constructor(root: string) {
    this.root = resolve(root);
    assertPrivateDir(this.root);
    mkdirSync(this.root, { recursive: true });
    for (const sub of DATA_SUBDIRS) mkdirSync(join(this.root, sub), { recursive: true });
  }

  /** Absolute path of `relPath` inside the root. Throws when it would leave the root. */
  path(...parts: string[]): string {
    for (const part of parts) {
      if (isAbsolute(part)) throw new UnsafeDataDirError(`Chemin absolu refusé dans le dossier de données : ${part}`);
    }
    const full = resolve(this.root, ...parts);
    const rel = relative(this.root, full);
    if (rel === '') return full;
    if (rel.startsWith('..') || isAbsolute(rel) || rel.split(sep).includes('..')) {
      throw new UnsafeDataDirError(`Chemin hors du dossier de données refusé : ${parts.join('/')}`);
    }
    return full;
  }

  get databaseFile(): string {
    return this.path('e3d.sqlite');
  }

  write(relPath: string, content: string): string {
    const full = this.path(relPath);
    mkdirSync(dirname(full), { recursive: true });
    writeFileSync(full, content, 'utf8');
    return full;
  }

  append(relPath: string, content: string): string {
    const full = this.path(relPath);
    mkdirSync(dirname(full), { recursive: true });
    appendFileSync(full, content, 'utf8');
    return full;
  }

  appendJsonl(relPath: string, rows: readonly unknown[]): string {
    return this.append(relPath, rows.map((row) => `${JSON.stringify(row)}\n`).join(''));
  }

  read(relPath: string): string | null {
    const full = this.path(relPath);
    return existsSync(full) ? readFileSync(full, 'utf8') : null;
  }

  exists(relPath: string): boolean {
    return existsSync(this.path(relPath));
  }

  /** Names of the entries of a folder inside the root (empty when it does not exist). */
  list(relPath: string): string[] {
    const full = this.path(relPath);
    return existsSync(full) ? readdirSync(full) : [];
  }

  remove(relPath: string): void {
    const full = this.path(relPath);
    if (full === this.root) throw new UnsafeDataDirError('Refus de supprimer la racine des données.');
    rmSync(full, { recursive: true, force: true });
  }
}
