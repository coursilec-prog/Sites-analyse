/**
 * Test context: a temporary folder of clients, output in memory, a fixed clock. Nothing reads the
 * real terminal or the real client folders, nothing leaves the machine.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { plainSpaces } from '@e3d/legal';
import type { Context, MemoryIo } from '../src/context';
import { memoryIo } from '../src/context';
import { DELIVER_ROOT, REPO_ROOT } from '../src/paths';

export const EXAMPLE = join(DELIVER_ROOT, 'examples/questionnaire.example.json');
export const EXAMPLE_ID = 'atelier-fictif-pergolas';
export const NOW = new Date('2026-12-10T10:00:00Z');

export interface TestContext extends Context {
  io: MemoryIo;
}

export function testContext(clientsDir: string, options: { interactive?: boolean; answers?: string[]; env?: Record<string, string>; now?: Date } = {}): TestContext {
  return {
    io: memoryIo({ ...(options.interactive !== undefined ? { interactive: options.interactive } : {}), ...(options.answers ? { answers: options.answers } : {}) }),
    env: { E3D_PORT_OFFSET: process.env.E3D_PORT_OFFSET ?? '0', PATH: process.env.PATH ?? '', HOME: process.env.HOME ?? '', ...(options.env ?? {}) },
    now: () => options.now ?? NOW,
    repoRoot: REPO_ROOT,
    clientsDir,
    cwd: DELIVER_ROOT,
    portOffset: Number(process.env.E3D_PORT_OFFSET ?? 0),
  };
}

export function tempDir(prefix: string): { dir: string; remove(): void } {
  const dir = mkdtempSync(join(tmpdir(), `e3d-deliver-${prefix}-`));
  return { dir, remove: () => rmSync(dir, { recursive: true, force: true }) };
}

/** The fictitious example, changed by `edit`, written next to a copy of its logo. Returns its path. */
export function writeQuestionnaire(dir: string, edit: (q: Record<string, any>) => void = () => undefined, name = 'questionnaire.json'): string {
  const q = JSON.parse(readFileSync(EXAMPLE, 'utf8')) as Record<string, any>;
  edit(q);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'logo.svg'), readFileSync(join(DELIVER_ROOT, 'examples/logo.svg')));
  const path = join(dir, name);
  writeFileSync(path, JSON.stringify(q, null, 2));
  return path;
}

export function journalText(clientsDir: string, clientId = EXAMPLE_ID): string {
  return readFileSync(join(clientsDir, clientId, 'journal.jsonl'), 'utf8');
}

/** What the command printed, with plain spaces instead of the typographic ones (to match messages). */
export function printed(ctx: TestContext): string {
  return plainSpaces(ctx.io.text());
}
