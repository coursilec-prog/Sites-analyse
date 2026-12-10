/**
 * Téléchargement des fichiers DVF géolocalisés d'Etalab, un par année et par département.
 * Les fichiers bruts vont dans `data/dvf/raw/` (ignoré par Git) : ils ne sont jamais committés.
 */
import { createWriteStream } from 'node:fs';
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { ReadableStream as WebReadableStream } from 'node:stream/web';

export const GEO_DVF_BASE_URL = 'https://files.data.gouv.fr/geo-dvf/latest/csv';

/** Départements absents de DVF : Alsace et Moselle (livre foncier), Mayotte. */
export const NOT_IN_DVF: Record<string, string> = {
  '57': 'Moselle',
  '67': 'Bas-Rhin',
  '68': 'Haut-Rhin',
  '976': 'Mayotte',
};

/** Normalise un code département (« 1 » → « 01 ») et refuse ceux que DVF ne couvre pas. */
export function departmentCode(input: string): string {
  const code = input.trim().toUpperCase();
  const normalized = /^\d$/.test(code) ? `0${code}` : code;
  const absent = NOT_IN_DVF[normalized];
  if (absent) throw new Error(`Département ${normalized} (${absent}) absent des fichiers DVF.`);
  if (!/^(?:0[1-9]|[1-8]\d|9[0-5]|2A|2B|97[1-4])$/.test(normalized) || normalized === '20') {
    throw new Error(`Code département invalide : ${input}.`);
  }
  return normalized;
}

export function fileUrl(year: number, department: string): string {
  return `${GEO_DVF_BASE_URL}/${year}/departements/${department}.csv.gz`;
}

export function localPath(dir: string, year: number, department: string): string {
  return join(dir, String(year), `${department}.csv.gz`);
}

export interface FileMeta {
  url: string;
  /** Date de dernière modification annoncée par le serveur, AAAA-MM-JJ. */
  lastModified: string | null;
  bytes: number;
  downloadedAt: string;
}

export const metaPath = (file: string): string => `${file}.meta.json`;

export async function readMeta(file: string): Promise<FileMeta | null> {
  try {
    return JSON.parse(await readFile(metaPath(file), 'utf8')) as FileMeta;
  } catch {
    return null;
  }
}

function isoDay(httpDate: string | null): string | null {
  if (!httpDate) return null;
  const time = Date.parse(httpDate);
  return Number.isNaN(time) ? null : new Date(time).toISOString().slice(0, 10);
}

export interface DownloadOptions {
  years: readonly number[];
  departments: readonly string[];
  dir: string;
  /** Retélécharge même si le fichier est déjà là. */
  force?: boolean;
  fetchImpl?: typeof fetch;
  now?: () => Date;
  log?: (line: string) => void;
}

/** Télécharge les fichiers demandés ; renvoie le chemin et les métadonnées de chacun. */
export async function download(opts: DownloadOptions): Promise<{ file: string; meta: FileMeta; skipped: boolean }[]> {
  const fetchImpl = opts.fetchImpl ?? fetch;
  const now = opts.now ?? (() => new Date());
  const log = opts.log ?? (() => undefined);
  const results: { file: string; meta: FileMeta; skipped: boolean }[] = [];
  for (const rawDepartment of opts.departments) {
    const department = departmentCode(rawDepartment);
    for (const year of opts.years) {
      const file = localPath(opts.dir, year, department);
      const existing = await readMeta(file);
      const present = await stat(file).then(
        (info) => info.size > 0,
        () => false,
      );
      if (existing && present && !opts.force) {
        log(`déjà présent : ${file}`);
        results.push({ file, meta: existing, skipped: true });
        continue;
      }
      const url = fileUrl(year, department);
      const response = await fetchImpl(url);
      if (!response.ok || !response.body) {
        throw new Error(`Téléchargement refusé (${response.status}) : ${url}`);
      }
      await mkdir(dirname(file), { recursive: true });
      const partial = `${file}.part`;
      await pipeline(Readable.fromWeb(response.body as WebReadableStream<Uint8Array>), createWriteStream(partial));
      await rename(partial, file);
      const meta: FileMeta = {
        url,
        lastModified: isoDay(response.headers.get('last-modified')),
        bytes: (await stat(file)).size,
        downloadedAt: now().toISOString(),
      };
      await writeFile(metaPath(file), `${JSON.stringify(meta, null, 2)}\n`, 'utf8');
      log(`téléchargé : ${file} (${meta.bytes} octets, mis à jour le ${meta.lastModified ?? 'date inconnue'})`);
      results.push({ file, meta, skipped: false });
    }
  }
  return results;
}
