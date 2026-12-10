/**
 * Dropcontact, fallback for a nominative address only, never called: request builders, response
 * parser, fixture client. One credit per address found. Refused upstream for sole traders and
 * companies under 10 employees (`provenance.ts`).
 *
 * Open point (see the report): the service needs the name of a person to find a nominative address;
 * the pipeline keeps no leader names, so the live adapter would have to read one at call time.
 * Response format from the public documentation, not checked by a call.
 */
import * as v from 'valibot';
import type { HttpRequest } from '../web/http';
import { AdapterNotConnectedError, HttpError } from '../web/http';

export interface DropcontactQuery {
  siren: string;
  company: string;
  website: string | null;
}

export interface DropcontactFound {
  email: string;
  qualification: string;
}

export interface DropcontactClient {
  findNominative(query: DropcontactQuery): Promise<DropcontactFound | null>;
}

export const DROPCONTACT_BATCH_URL = 'https://api.dropcontact.io/batch';

export function dropcontactRequests(query: DropcontactQuery, requestId = '{request_id}'): [HttpRequest, HttpRequest] {
  return [
    {
      url: DROPCONTACT_BATCH_URL,
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-access-token': '{clé}' },
      body: JSON.stringify({
        data: [{ company: query.company, website: query.website ?? undefined, num_siren: query.siren }],
        siren: true,
        language: 'fr',
      }),
    },
    { url: `${DROPCONTACT_BATCH_URL}/${encodeURIComponent(requestId)}`, method: 'GET', headers: { 'x-access-token': '{clé}' } },
  ];
}

const ResultSchema = v.object({
  success: v.boolean(),
  error: v.optional(v.boolean(), false),
  data: v.optional(
    v.array(v.object({ email: v.optional(v.array(v.object({ email: v.string(), qualification: v.optional(v.string(), '') })), []) })),
    [],
  ),
});

/** Keeps only an address qualified as nominative and professional. */
export function parseDropcontactResult(body: unknown): DropcontactFound | null {
  const result = v.safeParse(ResultSchema, body);
  if (!result.success || result.output.error || !result.output.success) throw new HttpError('Réponse Dropcontact inattendue.');
  for (const row of result.output.data) {
    for (const entry of row.email) {
      if (entry.qualification === 'nominative@pro') return { email: entry.email, qualification: entry.qualification };
    }
  }
  return null;
}

export class FixtureDropcontact implements DropcontactClient {
  readonly calls: DropcontactQuery[] = [];

  constructor(private readonly table: Readonly<Record<string, unknown>>) {}

  async findNominative(query: DropcontactQuery): Promise<DropcontactFound | null> {
    this.calls.push(query);
    const response = this.table[query.siren];
    return response === undefined ? null : parseDropcontactResult(response);
  }
}

export class DropcontactNotConnected implements DropcontactClient {
  async findNominative(): Promise<DropcontactFound | null> {
    throw new AdapterNotConnectedError('dropcontact', 'abonnement Dropcontact, clé E3D_DROPCONTACT_KEY et décision sur la lecture du nom du dirigeant');
  }
}
