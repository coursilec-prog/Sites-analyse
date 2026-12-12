import { defaultFetch, fetchWithTimeout, withTimeout } from './adapters/http';
import type { FetchLike } from './adapters/types';

export const TURNSTILE_VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';
export const DEFAULT_TURNSTILE_TIMEOUT_MS = 5000;

export type TurnstileOutcome =
  /** `hostname`: host of the page where the challenge was solved, as Cloudflare reports it (null if absent). */
  | { ok: true; hostname: string | null }
  /** `rejected`: Cloudflare said no. `unavailable`: no usable answer, the visitor is not to blame. */
  | { ok: false; reason: 'rejected' | 'unavailable'; codes: string[] };

export interface TurnstileRequest {
  secret: string;
  token: string;
  /** Visitor IP (`CF-Connecting-IP`), sent to Cloudflare only. */
  ip: string | null;
  fetch?: FetchLike;
  timeoutMs?: number;
}

/** Server-side check of the Turnstile token. Anything but an explicit `success: true` is a refusal. */
export async function verifyTurnstile(request: TurnstileRequest): Promise<TurnstileOutcome> {
  const form = new URLSearchParams({ secret: request.secret, response: request.token });
  if (request.ip) form.set('remoteip', request.ip);
  const timeoutMs = request.timeoutMs ?? DEFAULT_TURNSTILE_TIMEOUT_MS;
  const deadline = Date.now() + timeoutMs;
  let payload: unknown;
  try {
    const response = await fetchWithTimeout(
      request.fetch ?? defaultFetch,
      TURNSTILE_VERIFY_URL,
      {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
      },
      timeoutMs,
    );
    if (!response.ok) {
      void response.body?.cancel().catch(() => undefined);
      return { ok: false, reason: 'unavailable', codes: [`http-${response.status}`] };
    }
    // The body shares the deadline: an answer that never ends cannot hold the visitor's request open.
    payload = await withTimeout(response.json(), Math.max(0, deadline - Date.now()));
  } catch {
    return { ok: false, reason: 'unavailable', codes: [] };
  }
  if (typeof payload !== 'object' || payload === null) return { ok: false, reason: 'unavailable', codes: [] };
  const result = payload as { success?: unknown; hostname?: unknown; 'error-codes'?: unknown };
  if (result.success === true) {
    return { ok: true, hostname: typeof result.hostname === 'string' ? result.hostname.toLowerCase() : null };
  }
  const codes = Array.isArray(result['error-codes'])
    ? result['error-codes'].filter((code): code is string => typeof code === 'string' && /^[a-z0-9-]{1,60}$/.test(code))
    : [];
  return { ok: false, reason: 'rejected', codes };
}
