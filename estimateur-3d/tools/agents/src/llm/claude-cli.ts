/**
 * The brief's headless command, behind the adapter (prepared, not run in this version):
 *
 *   claude --bare -p --output-format json --json-schema '<schema>' --max-budget-usd <n>
 *     --permission-mode dontAsk --tools "" --strict-mcp-config --no-session-persistence
 *     --model <model> --system-prompt-file prompts/<job>.md   < data.json
 *
 * Options checked with `claude --help` (version 2.1.341), without any model call:
 * - `--bare` uses only ANTHROPIC_API_KEY (no subscription, no keychain, no hooks, no CLAUDE.md);
 * - `--json-schema` takes the schema itself (inline JSON), not a path: the schema of `schemas/` is read
 *   and passed as text;
 * - `--tools ""` removes every tool: the model reads web-derived text as data and can neither fetch,
 *   write nor run anything (the brief's `Read,WebFetch` is not needed, the job hands over the data);
 * - `--max-budget-usd` caps each call; the job also checks the monthly cap before calling.
 * The data is sent on standard input. The child process gets a minimal environment: PATH, a
 * temporary HOME and the API key of this job only (one key per job, `E3D_ANTHROPIC_KEY_<JOB>`).
 */
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as v from 'valibot';
import { PROMPTS_DIR } from '../paths';
import { AdapterNotConnectedError } from '../web/http';
import type { LlmClient, LlmJob, LlmRequest, LlmResult } from './types';
import { LlmOutputError } from './types';
import { validateOutput } from './validate';

/** Light model to classify, the stronger one to write. */
export const LLM_MODELS: Readonly<Record<LlmJob, string>> = { copy: 'sonnet', replies: 'haiku' };
export const LLM_KEYS: Readonly<Record<LlmJob, string>> = { copy: 'E3D_ANTHROPIC_KEY_COPY', replies: 'E3D_ANTHROPIC_KEY_REPLIES' };

const MAX_OUTPUT_BYTES = 1_000_000;

export function claudeArgs(request: LlmRequest<unknown>, model = LLM_MODELS[request.job]): string[] {
  return [
    '--bare',
    '-p',
    '--output-format',
    'json',
    '--json-schema',
    JSON.stringify(request.jsonSchema),
    '--max-budget-usd',
    request.maxBudgetUsd.toFixed(2),
    '--permission-mode',
    'dontAsk',
    '--tools',
    '',
    '--strict-mcp-config',
    '--no-session-persistence',
    '--model',
    model,
    '--system-prompt-file',
    join(PROMPTS_DIR, request.prompt),
  ];
}

/** `--output-format json` result (documented fields only); `structured_output` holds the schema answer. */
const CliResultSchema = v.object({
  type: v.literal('result'),
  subtype: v.string(),
  is_error: v.boolean(),
  result: v.optional(v.string()),
  structured_output: v.optional(v.unknown()),
  total_cost_usd: v.optional(v.number(), 0),
});

export function parseClaudeOutput<T>(stdout: string, schema: v.GenericSchema<unknown, T>): LlmResult<T> {
  let raw: unknown;
  try {
    raw = JSON.parse(stdout);
  } catch {
    throw new LlmOutputError('Sortie de claude illisible (JSON attendu).');
  }
  const parsed = v.safeParse(CliResultSchema, raw);
  if (!parsed.success) throw new LlmOutputError('Sortie de claude inattendue.');
  const result = parsed.output;
  if (result.is_error || result.subtype !== 'success') throw new LlmOutputError(`Appel au modèle en échec (${result.subtype}).`);
  let answer = result.structured_output;
  if (answer === undefined) {
    try {
      answer = JSON.parse(result.result ?? '');
    } catch {
      throw new LlmOutputError('Réponse du modèle sans JSON.');
    }
  }
  return { output: validateOutput(schema, answer), costUsd: result.total_cost_usd };
}

export interface ClaudeCliOptions {
  /** API key of a job (`LLM_KEYS`), read from the job's scrubbed environment. */
  keyFor: (job: LlmJob) => string | undefined;
  binary?: string;
  timeoutMs?: number;
}

export class ClaudeCliLlm implements LlmClient {
  constructor(private readonly options: ClaudeCliOptions) {}

  async complete<T>(request: LlmRequest<T>): Promise<LlmResult<T>> {
    const apiKey = this.options.keyFor(request.job);
    if (!apiKey) throw new AdapterNotConnectedError('llm', `clé ${LLM_KEYS[request.job]} absente`);
    const home = mkdtempSync(join(tmpdir(), 'e3d-llm-'));
    try {
      const stdout = await new Promise<string>((resolve, reject) => {
        const child = spawn(this.options.binary ?? 'claude', claudeArgs(request as LlmRequest<unknown>), {
          env: { PATH: process.env.PATH ?? '/usr/bin:/bin', HOME: home, ANTHROPIC_API_KEY: apiKey },
          stdio: ['pipe', 'pipe', 'ignore'],
          timeout: this.options.timeoutMs ?? 120_000,
        });
        const chunks: Buffer[] = [];
        let size = 0;
        child.stdout.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > MAX_OUTPUT_BYTES) child.kill('SIGKILL');
          else chunks.push(chunk);
        });
        child.on('error', () => reject(new LlmOutputError('claude introuvable ou impossible à lancer.')));
        child.on('close', (code) => {
          if (code === 0) resolve(Buffer.concat(chunks).toString('utf8'));
          else reject(new LlmOutputError(`claude s'est arrêté avec le code ${code ?? 'inconnu'}.`));
        });
        child.stdin.end(request.input);
      });
      return parseClaudeOutput(stdout, request.schema);
    } finally {
      rmSync(home, { recursive: true, force: true });
    }
  }
}
