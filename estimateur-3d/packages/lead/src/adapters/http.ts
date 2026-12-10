import type { DeliveryResult, FetchLike } from './types';

export class TimeoutError extends Error {
  constructor() {
    super('timeout');
    this.name = 'TimeoutError';
  }
}

export const defaultFetch: FetchLike = (input, init) => fetch(input, init);

/**
 * `fetch` with a hard deadline. The timer wins even when the underlying call ignores the abort signal,
 * so a hanging upstream can never hold the visitor's request open.
 */
export async function fetchWithTimeout(
  fetchImpl: FetchLike,
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new TimeoutError());
    }, timeoutMs);
  });
  try {
    return await Promise.race([fetchImpl(url, { ...init, signal: controller.signal }), deadline]);
  } finally {
    clearTimeout(timer);
  }
}

/** Runs a promise against a deadline (for bindings that take no abort signal). */
export async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new TimeoutError()), timeoutMs);
  });
  try {
    return await Promise.race([promise, deadline]);
  } finally {
    clearTimeout(timer);
  }
}

/** Maps a thrown error to a log-safe code. The error message is deliberately dropped. */
export function failureCode(error: unknown): string {
  return error instanceof TimeoutError ? 'timeout' : 'network';
}

/** Frees the connection of a response whose body is not needed. */
export function discardBody(response: Response): void {
  void response.body?.cancel().catch(() => undefined);
}

/** One HTTP call classified as a delivery result: 2xx is the only success. */
export async function postOnce(
  fetchImpl: FetchLike,
  url: string,
  init: RequestInit,
  timeoutMs: number,
): Promise<DeliveryResult> {
  try {
    const response = await fetchWithTimeout(fetchImpl, url, init, timeoutMs);
    discardBody(response);
    return response.ok
      ? { ok: true, code: 'ok', attempts: 1 }
      : { ok: false, code: `http-${response.status}`, attempts: 1 };
  } catch (error) {
    return { ok: false, code: failureCode(error), attempts: 1 };
  }
}
