/**
 * File helpers: JSON reading with clear messages, stable JSON writing, hashes of files and folders.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
// `@e3d/legal/templates` declares a minimal `node:fs` (text reads only) that shadows the Node typings
// of `readFileSync` in every program importing it: bytes are read through the `fs` specifier.
import { readFileSync as readFileBytes } from 'fs';
import { dirname, join, relative, sep } from 'node:path';
import { DeliverError } from './context';

export function readJsonFile(path: string, what: string): unknown {
  if (!existsSync(path)) throw new DeliverError(`${what} introuvable : ${path}`);
  let text: string;
  try {
    text = readFileSync(path, 'utf8');
  } catch (error) {
    throw new DeliverError(`${what} illisible (${path}) : ${error instanceof Error ? error.message : String(error)}`);
  }
  try {
    return JSON.parse(text) as unknown;
  } catch (error) {
    throw new DeliverError(`${what} : JSON invalide (${path}) : ${error instanceof Error ? error.message : String(error)}`);
  }
}

/** JSON as the generator of the monorepo writes it: two spaces, non-breaking spaces kept visible. */
export function toJson(value: unknown): string {
  return `${JSON.stringify(value, null, 2).replace(/\u00a0/g, '\\u00a0').replace(/\u202f/g, '\\u202f')}\n`;
}

export function writeText(path: string, content: string | Uint8Array): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

export function writeJson(path: string, value: unknown): void {
  writeText(path, toJson(value));
}

export function sha256(content: string | Uint8Array): string {
  return createHash('sha256').update(content).digest('hex');
}

/** Content of a file as bytes. */
export function readBytes(path: string): Buffer {
  return readFileBytes(path);
}

export function sha256File(path: string): string {
  return sha256(readBytes(path));
}

/** Every file under `dir`, as paths relative to it with forward slashes, sorted. */
export function listFiles(dir: string): string[] {
  const out: string[] = [];
  const walk = (current: string): void => {
    for (const name of readdirSync(current)) {
      const path = join(current, name);
      if (statSync(path).isDirectory()) walk(path);
      else out.push(relative(dir, path).split(sep).join('/'));
    }
  };
  if (existsSync(dir)) walk(dir);
  return out.sort();
}

export interface FileEntry {
  path: string;
  bytes: number;
  sha256: string;
}

export function describeFiles(dir: string): FileEntry[] {
  return listFiles(dir).map((path) => {
    const content = readBytes(join(dir, path));
    return { path, bytes: content.length, sha256: sha256(content) };
  });
}

/** One digest for a whole folder: names and contents. */
export function hashTree(dir: string): string {
  return sha256(describeFiles(dir).map((file) => `${file.path}\0${file.sha256}`).join('\n'));
}
