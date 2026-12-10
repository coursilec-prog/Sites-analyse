/**
 * HTTP behind one interface. `FixtureTransport` answers from files (simulation and tests);
 * `LiveTransport` uses `fetch` with a timeout, a size cap, no automatic redirect and no cookie.
 * Paid and sending services never get a live transport (see adapters-default.ts).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { FIXTURES_DIR } from '../paths';

export interface HttpRequest {
  url: string;
  method?: 'GET' | 'POST';
  headers?: Record<string, string>;
  body?: string;
}

export interface HttpResponse {
  status: number;
  /** Lower-case header names. */
  headers: Record<string, string>;
  body: string;
  url: string;
}

export interface HttpTransport {
  request(request: HttpRequest): Promise<HttpResponse>;
}

export class AdapterNotConnectedError extends Error {
  override name = 'AdapterNotConnectedError';
  constructor(
    readonly adapter: string,
    readonly needs: string,
  ) {
    super(`Adaptateur « ${adapter} » non branché : ${needs}. Aucun appel n'est fait.`);
  }
}

export class HttpError extends Error {
  override name = 'HttpError';
}

export type FixtureRoute = (url: URL, request: HttpRequest) => HttpResponse | null;

/** Answers from fixture routes; a request no route answers fails loudly (never a silent network call). */
export class FixtureTransport implements HttpTransport {
  readonly log: HttpRequest[] = [];

  constructor(private readonly routes: readonly FixtureRoute[]) {}

  async request(request: HttpRequest): Promise<HttpResponse> {
    this.log.push(request);
    const url = new URL(request.url);
    for (const route of this.routes) {
      const response = route(url, request);
      if (response) return response;
    }
    throw new HttpError(`Aucune fixture pour ${url.origin}${url.pathname}`);
  }
}

export function fixtureText(...parts: string[]): string {
  return readFileSync(join(FIXTURES_DIR, ...parts), 'utf8');
}

export function jsonResponse(url: string, body: unknown, status = 200): HttpResponse {
  return { status, headers: { 'content-type': 'application/json; charset=utf-8' }, body: JSON.stringify(body), url };
}

export function htmlResponse(url: string, body: string, status = 200, headers: Record<string, string> = {}): HttpResponse {
  return { status, headers: { 'content-type': 'text/html; charset=utf-8', ...headers }, body, url };
}

export interface LiveTransportOptions {
  userAgent: string;
  timeoutMs: number;
  maxBytes: number;
  fetchImpl?: typeof fetch;
}

/** Real HTTP. Redirects are returned, not followed: the caller decides whether the target is allowed. */
export class LiveTransport implements HttpTransport {
  constructor(private readonly options: LiveTransportOptions) {}

  async request(request: HttpRequest): Promise<HttpResponse> {
    const doFetch = this.options.fetchImpl ?? fetch;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.options.timeoutMs);
    try {
      const response = await doFetch(request.url, {
        method: request.method ?? 'GET',
        headers: { 'user-agent': this.options.userAgent, accept: 'text/html,application/json;q=0.9,*/*;q=0.5', ...request.headers },
        body: request.body,
        redirect: 'manual',
        credentials: 'omit',
        signal: controller.signal,
      });
      const headers: Record<string, string> = {};
      response.headers.forEach((value, key) => {
        headers[key.toLowerCase()] = value;
      });
      const body = await readCapped(response, this.options.maxBytes);
      return { status: response.status, headers, body, url: request.url };
    } catch (error) {
      throw new HttpError(controller.signal.aborted ? `Délai dépassé pour ${new URL(request.url).host}` : `Requête échouée vers ${new URL(request.url).host}`);
    } finally {
      clearTimeout(timer);
    }
  }
}

async function readCapped(response: Response, maxBytes: number): Promise<string> {
  if (!response.body) return '';
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel();
      throw new HttpError(`Réponse trop volumineuse (plus de ${maxBytes} octets)`);
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks).toString('utf8');
}
