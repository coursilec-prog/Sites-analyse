import { initJob } from './init';
import { statusJob } from './status';
import type { JobDefinition } from './types';

export const JOBS: readonly JobDefinition[] = [initJob, statusJob];

export function findJob(name: string): JobDefinition | undefined {
  return JOBS.find((job) => job.name === name);
}
