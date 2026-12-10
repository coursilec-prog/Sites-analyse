import { initJob } from './init';
import { sourceJob } from './source';
import { statusJob } from './status';
import type { JobDefinition } from './types';

export const JOBS: readonly JobDefinition[] = [initJob, statusJob, sourceJob];

export function findJob(name: string): JobDefinition | undefined {
  return JOBS.find((job) => job.name === name);
}
