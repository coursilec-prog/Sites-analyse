import type { AdapterName, JobContext } from '../context';

export interface JobOutcome {
  status: 'ok' | 'partial';
  /** One line for the operator, in French. */
  summary: string;
}

export interface JobDefinition {
  name: string;
  /** What the job does, in French (shown by `--help`). */
  summary: string;
  /** Adapters handed to the job; nothing else is reachable through the context. */
  adapters: readonly AdapterName[];
  /** Environment variables the job may read in live mode; every other secret is removed. */
  secrets: readonly string[];
  /** The job reads untrusted web content: no sending key may be present. */
  readsUntrustedWeb: boolean;
  run(ctx: JobContext): Promise<JobOutcome>;
}
