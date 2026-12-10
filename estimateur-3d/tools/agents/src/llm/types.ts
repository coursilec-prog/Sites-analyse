/**
 * Language model behind one interface. The model receives data (never orders) on its standard input,
 * a system prompt from `prompts/`, and must answer with JSON matching a strict schema; the answer is
 * validated with valibot before anything uses it, is never executed, and is only ever rendered as
 * escaped text.
 */
import type * as v from 'valibot';

export type LlmJob = 'copy' | 'replies';

export interface LlmRequest<T> {
  job: LlmJob;
  /** File name under `prompts/`. */
  prompt: string;
  /** Data for the model, as JSON text. */
  input: string;
  schema: v.GenericSchema<unknown, T>;
  /** JSON Schema of `schema`, given to the model (`schemas/`). */
  jsonSchema: object;
  /** Ceiling of the call (`--max-budget-usd`). */
  maxBudgetUsd: number;
}

export interface LlmResult<T> {
  output: T;
  costUsd: number;
}

export interface LlmClient {
  complete<T>(request: LlmRequest<T>): Promise<LlmResult<T>>;
}

export class LlmOutputError extends Error {
  override name = 'LlmOutputError';
}
