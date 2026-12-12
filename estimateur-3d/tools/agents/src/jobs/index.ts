import { approveJob, rejectJob } from './approve';
import { auditJob } from './audit';
import { cleanupJob } from './cleanup';
import { copyJob } from './copy';
import { deliverabilityJob, resumeSendingJob } from './deliverability';
import { demoJob } from './demo';
import { demoBuildJob } from './demo-build';
import { enrichJob } from './enrich';
import { enrichDropcontactJob } from './enrich-dropcontact';
import { initJob } from './init';
import { pushJob } from './push';
import { repliesJob } from './replies';
import { approveReplyJob, rejectReplyJob } from './reply-decision';
import { sourceJob } from './source';
import { statusJob } from './status';
import type { JobDefinition } from './types';
import { verifyJob } from './verify';
import { videoJob } from './video';

export const JOBS: readonly JobDefinition[] = [initJob, statusJob, sourceJob, enrichJob, enrichDropcontactJob, verifyJob, auditJob, demoJob, demoBuildJob, videoJob, copyJob, approveJob, rejectJob, pushJob, repliesJob, approveReplyJob, rejectReplyJob, deliverabilityJob, resumeSendingJob, cleanupJob];

export function findJob(name: string): JobDefinition | undefined {
  return JOBS.find((job) => job.name === name);
}
