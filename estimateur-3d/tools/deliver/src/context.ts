/**
 * What every command receives: output, environment, clock, folders. Tests build their own context,
 * so that no command ever reads the real terminal, the real clock or the real client folders.
 */
import { createInterface } from 'node:readline';
import { defaultClientsDir, REPO_ROOT } from './paths';
import { frenchTypography } from './text';

/** Exit codes of the command line. */
export const EXIT = {
  ok: 0,
  /** A criterion is not met, a check failed, the operator refused: nothing further happens. */
  refused: 1,
  /** An input is missing or invalid (option, file, answer): the message says which. */
  input: 2,
} as const;

/** A stop with a clear message. `exitCode` 2 for a missing input, 1 for a criterion not met. */
export class DeliverError extends Error {
  override name = 'DeliverError';
  constructor(
    message: string,
    readonly exitCode: number = EXIT.input,
    readonly details: readonly string[] = [],
  ) {
    super(message);
  }
}

export interface Io {
  /** One line of prose for the operator (French typography is applied). */
  say(line?: string): void;
  /** One line printed exactly as given (commands, file paths, tables). */
  raw(line?: string): void;
  /** A warning or an error, on the error stream. */
  warn(line: string): void;
  /** True when a person can type an answer (a terminal on standard input). */
  readonly interactive: boolean;
  /** Asks one question and returns the typed line, or null when nobody can answer. */
  ask(question: string): Promise<string | null>;
}

export interface Context {
  io: Io;
  env: Readonly<Record<string, string | undefined>>;
  now: () => Date;
  repoRoot: string;
  clientsDir: string;
  /** Folder that relative paths given on the command line are read from. */
  cwd: string;
  portOffset: number;
}

export function processIo(): Io {
  return {
    say: (line = '') => process.stdout.write(`${frenchTypography(line)}\n`),
    raw: (line = '') => process.stdout.write(`${line}\n`),
    warn: (line) => process.stderr.write(`${frenchTypography(line)}\n`),
    interactive: Boolean(process.stdin.isTTY),
    ask: (question) => {
      if (!process.stdin.isTTY) return Promise.resolve(null);
      const reader = createInterface({ input: process.stdin, output: process.stdout });
      return new Promise((done) => {
        reader.question(question, (answer) => {
          reader.close();
          done(answer);
        });
      });
    },
  };
}

export function processContext(): Context {
  const env = process.env;
  const offset = Number(env.E3D_PORT_OFFSET ?? 0);
  return {
    io: processIo(),
    env,
    now: () => new Date(),
    repoRoot: REPO_ROOT,
    clientsDir: defaultClientsDir(env),
    // pnpm runs the script from the package folder; INIT_CWD, when set, is where the operator typed it.
    cwd: env.INIT_CWD?.trim() || process.cwd(),
    portOffset: Number.isInteger(offset) && offset >= 0 ? offset : 0,
  };
}

/** Output collected in memory, for the tests. `answers` are returned in order by `ask`. */
export interface MemoryIo extends Io {
  lines: string[];
  warnings: string[];
  questions: string[];
  text(): string;
}

export function memoryIo(options: { interactive?: boolean; answers?: string[] } = {}): MemoryIo {
  const answers = [...(options.answers ?? [])];
  const io: MemoryIo = {
    lines: [],
    warnings: [],
    questions: [],
    interactive: options.interactive ?? false,
    say: (line = '') => io.lines.push(frenchTypography(line)),
    raw: (line = '') => io.lines.push(line),
    warn: (line) => io.warnings.push(frenchTypography(line)),
    ask: (question) => {
      io.questions.push(question);
      if (!io.interactive) return Promise.resolve(null);
      return Promise.resolve(answers.shift() ?? null);
    },
    text: () => [...io.lines, ...io.warnings].join('\n'),
  };
  return io;
}
