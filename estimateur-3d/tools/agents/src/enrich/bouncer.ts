/**
 * Bouncer (address verification), never called: request builder, response parser, fixture client.
 * Mapping: deliverable → valid (catch-all when the domain accepts everything), undeliverable →
 * invalid (the address is then deleted), risky on an accept-all domain → catch-all, else unknown.
 * Response format from the public documentation (v1.1), not checked by a call.
 */
import * as v from 'valibot';
import type { HttpRequest } from '../web/http';
import { AdapterNotConnectedError, HttpError } from '../web/http';

export type Verification = 'valid' | 'invalid' | 'catch-all' | 'unknown';

export interface VerifyResult {
  verification: Verification;
  reason: string;
}

export interface BouncerClient {
  verify(email: string): Promise<VerifyResult>;
}

export const BOUNCER_VERIFY_URL = 'https://api.usebouncer.com/v1.1/email/verify';

export function bouncerRequest(email: string): HttpRequest {
  const url = new URL(BOUNCER_VERIFY_URL);
  url.searchParams.set('email', email);
  url.searchParams.set('timeout', '10');
  return { url: url.href, method: 'GET', headers: { 'x-api-key': '{clé}' } };
}

const ResponseSchema = v.object({
  email: v.string(),
  status: v.picklist(['deliverable', 'risky', 'undeliverable', 'unknown']),
  reason: v.optional(v.string(), ''),
  domain: v.optional(v.object({ acceptAll: v.optional(v.string(), 'unknown') })),
});

export function parseBouncer(body: unknown): VerifyResult {
  const result = v.safeParse(ResponseSchema, body);
  if (!result.success) throw new HttpError('Réponse Bouncer inattendue.');
  const { status, reason, domain } = result.output;
  const acceptAll = domain?.acceptAll === 'yes';
  if (status === 'undeliverable') return { verification: 'invalid', reason };
  if (status === 'deliverable') return { verification: acceptAll ? 'catch-all' : 'valid', reason };
  if (status === 'risky' && acceptAll) return { verification: 'catch-all', reason };
  return { verification: 'unknown', reason };
}

export class FixtureBouncer implements BouncerClient {
  readonly calls: string[] = [];

  constructor(private readonly table: Readonly<Record<string, unknown>>) {}

  async verify(email: string): Promise<VerifyResult> {
    this.calls.push(email);
    const response = this.table[email] ?? { email, status: 'deliverable', reason: 'accepted_email', domain: { acceptAll: 'no' } };
    return parseBouncer(response);
  }
}

export class BouncerNotConnected implements BouncerClient {
  async verify(): Promise<VerifyResult> {
    throw new AdapterNotConnectedError('bouncer', 'compte Bouncer, clé E3D_BOUNCER_KEY et accord sur la dépense');
  }
}
