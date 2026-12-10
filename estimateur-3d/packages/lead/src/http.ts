import type { LeadResponse } from '@e3d/core';

/** 32 Ko, measured on the bytes actually read. */
export const MAX_BODY_BYTES = 32 * 1024;

export type BodyResult = { ok: true; text: string } | { ok: false; reason: 'too-large' | 'unreadable' };

/** Reads the body with a hard cap: `Content-Length` is only a shortcut, the stream is what counts. */
export async function readBodyLimited(request: Request, maxBytes: number = MAX_BODY_BYTES): Promise<BodyResult> {
  const declared = Number(request.headers.get('content-length') ?? '');
  if (Number.isFinite(declared) && declared > maxBytes) return { ok: false, reason: 'too-large' };
  if (!request.body) return { ok: true, text: '' };

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        return { ok: false, reason: 'too-large' };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, reason: 'unreadable' };
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return { ok: true, text: new TextDecoder('utf-8', { fatal: true }).decode(bytes) };
  } catch {
    return { ok: false, reason: 'unreadable' };
  }
}

export function isJsonContentType(request: Request): boolean {
  const type = (request.headers.get('content-type') ?? '').split(';')[0] ?? '';
  return type.trim().toLowerCase() === 'application/json';
}

/** Headers of every response of the Function. CORS headers only for an allowed origin. */
export function baseHeaders(allowedOrigin: string | null): Headers {
  const headers = new Headers({
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    Vary: 'Origin',
  });
  if (allowedOrigin) headers.set('Access-Control-Allow-Origin', allowedOrigin);
  return headers;
}

export function jsonResponse(status: number, body: LeadResponse, allowedOrigin: string | null): Response {
  const headers = baseHeaders(allowedOrigin);
  headers.set('Content-Type', 'application/json; charset=utf-8');
  return new Response(JSON.stringify(body), { status, headers });
}

export function preflightResponse(allowedOrigin: string): Response {
  const headers = baseHeaders(allowedOrigin);
  headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
  headers.set('Access-Control-Allow-Headers', 'Content-Type');
  headers.set('Access-Control-Max-Age', '600');
  return new Response(null, { status: 204, headers });
}
