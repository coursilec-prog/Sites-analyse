/**
 * Simulation and tests: answers from fixtures, validated by the same schema as a real answer.
 * The simulated cost is the ceiling of the call, so the spending cap is exercised.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FIXTURES_DIR } from '../paths';
import type { LlmClient, LlmRequest, LlmResult } from './types';
import { LlmOutputError } from './types';
import { validateOutput } from './validate';

export type FixtureAnswer = (request: LlmRequest<unknown>) => unknown;

export class FixtureLlm implements LlmClient {
  readonly calls: LlmRequest<unknown>[] = [];

  constructor(private readonly answer: FixtureAnswer) {}

  async complete<T>(request: LlmRequest<T>): Promise<LlmResult<T>> {
    this.calls.push(request as LlmRequest<unknown>);
    const raw = this.answer(request as LlmRequest<unknown>);
    if (raw === undefined) throw new LlmOutputError('Aucune réponse de fixture pour cette demande.');
    return { output: validateOutput(request.schema, raw), costUsd: request.maxBudgetUsd };
  }
}

/** Answers stored as `llm/<job>/<key>.json`, the key being computed from the request by `keyOf`. */
export function fixtureFiles(keyOf: (request: LlmRequest<unknown>) => string): FixtureAnswer {
  return (request) => {
    const file = join(FIXTURES_DIR, 'llm', request.job, `${keyOf(request)}.json`);
    return existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as unknown) : undefined;
  };
}
