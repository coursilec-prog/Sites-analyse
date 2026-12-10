import * as v from 'valibot';
import { LlmOutputError } from './types';

/** Strict validation of a model answer: any extra key, wrong type or size is a refusal. */
export function validateOutput<T>(schema: v.GenericSchema<unknown, T>, value: unknown): T {
  const result = v.safeParse(schema, value);
  if (!result.success) {
    const where = result.issues.map((issue) => v.getDotPath(issue) ?? 'racine').slice(0, 5).join(', ');
    throw new LlmOutputError(`Réponse du modèle refusée par le schéma (${where}).`);
  }
  return result.output;
}
