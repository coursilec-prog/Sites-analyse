import { auditJob } from './audit';
import { enrichJob } from './enrich';
import { enrichDropcontactJob } from './enrich-dropcontact';
import { initJob } from './init';
import { sourceJob } from './source';
import { statusJob } from './status';
import type { JobDefinition } from './types';
import { verifyJob } from './verify';

export const JOBS: readonly JobDefinition[] = [initJob, statusJob, sourceJob, enrichJob, enrichDropcontactJob, verifyJob, auditJob];

export function findJob(name: string): JobDefinition | undefined {
  return JOBS.find((job) => job.name === name);
}
