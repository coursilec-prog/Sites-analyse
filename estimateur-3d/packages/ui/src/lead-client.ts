/**
 * Sends a `LeadSubmission` to the Pages Function and reports what really happened.
 * A success is reported only for an HTTP 2xx answer whose JSON body says `ok: true`.
 * Everything else (refusal, outage, timeout, unreadable answer) is a failure with a reason.
 */
import type { LeadResponse, LeadSubmission } from '@e3d/core';

/**
 * The Function can take about 22 s in the worst case (anti-robot check, optional tools, email).
 * The browser waits longer than that before giving up, so that a slow success is never shown as a failure.
 */
export const LEAD_TIMEOUT_MS = 35_000;

/** The Function treats a form sent in less than 3 s as a script. */
export const LEAD_MIN_ELAPSED_MS = 3_000;

export const LEAD_ENDPOINT = '/api/lead';

type ServerError = Extract<LeadResponse, { ok: false }>['error'];

export type LeadFailureReason = ServerError | 'network' | 'timeout' | 'bad-response';

export type LeadOutcome =
  | { ok: true; reference: string | null }
  | { ok: false; reason: LeadFailureReason; status: number | null };

export interface SubmitLeadOptions {
  endpoint?: string;
  timeoutMs?: number;
  /** Defaults to the global `fetch`. */
  fetch?: typeof fetch;
}

const SERVER_ERRORS: readonly ServerError[] = ['invalid', 'forbidden', 'spam', 'delivery-failed', 'server'];
const REFERENCE = /^[A-Za-z0-9][A-Za-z0-9-]{2,63}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export async function submitLead(submission: LeadSubmission, options: SubmitLeadOptions = {}): Promise<LeadOutcome> {
  const send = options.fetch ?? fetch;
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, options.timeoutMs ?? LEAD_TIMEOUT_MS);

  try {
    let response: Response;
    let body: unknown = null;
    try {
      response = await send(options.endpoint ?? LEAD_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(submission),
        signal: controller.signal,
        credentials: 'same-origin',
        cache: 'no-store',
      });
      // The body is read inside the same deadline: headers alone do not prove a delivery.
      body = await response.json().catch(() => null);
    } catch {
      return { ok: false, reason: timedOut ? 'timeout' : 'network', status: null };
    }

    if (response.ok) {
      if (!isRecord(body) || body['ok'] !== true) return { ok: false, reason: 'bad-response', status: response.status };
      const reference = body['reference'];
      return { ok: true, reference: typeof reference === 'string' && REFERENCE.test(reference) ? reference : null };
    }
    const error = isRecord(body) && body['ok'] === false ? SERVER_ERRORS.find((code) => code === body['error']) : undefined;
    return { ok: false, reason: error ?? 'server', status: response.status };
  } finally {
    clearTimeout(timer);
  }
}
