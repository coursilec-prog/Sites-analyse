import { hmacSha256Hex } from '../crypto';
import { defaultFetch, discardBody, failureCode, fetchWithTimeout } from './http';
import type { DeliveryResult, HttpAdapterOptions, LeadAdapter, LeadPackage } from './types';

export const WEBHOOK_SIGNATURE_HEADER = 'X-E3D-Signature';
export const WEBHOOK_REFERENCE_HEADER = 'X-E3D-Reference';
export const WEBHOOK_ATTEMPT_HEADER = 'X-E3D-Attempt';
export const DEFAULT_WEBHOOK_TIMEOUT_MS = 2500;
/** Two retries after the first attempt, with a short wait before each. */
export const DEFAULT_WEBHOOK_RETRY_DELAYS_MS: readonly number[] = [250, 750];

export interface WebhookAdapterOptions extends HttpAdapterOptions {
  retryDelaysMs?: readonly number[];
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** Worth retrying: no answer, server error, or an explicit « try again ». Other 4xx are permanent. */
function isRetryable(code: string): boolean {
  if (code === 'timeout' || code === 'network') return true;
  const status = Number(code.replace('http-', ''));
  return status >= 500 || status === 408 || status === 425 || status === 429;
}

/** `sha256=<hex>`: HMAC SHA-256 of the exact request body, keyed with the webhook secret. */
export async function signWebhookBody(secret: string, body: string): Promise<string> {
  return `sha256=${await hmacSha256Hex(secret, body)}`;
}

/**
 * Signed webhook (Zapier, Make, n8n, CRM). The body is serialized once, so the signature
 * stays valid across retries and the receiver can deduplicate on the reference.
 * Redirects are not followed: a redirected POST would silently lose its body.
 */
export class WebhookAdapter implements LeadAdapter {
  readonly name = 'webhook';

  constructor(
    private readonly url: string,
    private readonly secret: string,
    private readonly options: WebhookAdapterOptions = {},
  ) {}

  async deliver(pkg: LeadPackage): Promise<DeliveryResult> {
    const fetchImpl = this.options.fetch ?? defaultFetch;
    const delays = this.options.retryDelaysMs ?? DEFAULT_WEBHOOK_RETRY_DELAYS_MS;
    const sleep = this.options.sleep ?? defaultSleep;
    const body = JSON.stringify({ event: 'lead.created', reference: pkg.reference, lead: pkg.lead });
    const signature = await signWebhookBody(this.secret, body);

    let code = 'network';
    let attempts = 0;
    for (let attempt = 1; attempt <= delays.length + 1; attempt += 1) {
      if (attempt > 1) await sleep(delays[attempt - 2] ?? 0);
      attempts = attempt;
      try {
        const response = await fetchWithTimeout(
          fetchImpl,
          this.url,
          {
            method: 'POST',
            redirect: 'manual',
            headers: {
              'content-type': 'application/json',
              'user-agent': 'e3d-lead/1',
              [WEBHOOK_SIGNATURE_HEADER]: signature,
              [WEBHOOK_REFERENCE_HEADER]: pkg.reference,
              [WEBHOOK_ATTEMPT_HEADER]: String(attempt),
            },
            body,
          },
          this.options.timeoutMs ?? DEFAULT_WEBHOOK_TIMEOUT_MS,
        );
        discardBody(response);
        if (response.ok) return { ok: true, code: 'ok', attempts };
        code = `http-${response.status}`;
      } catch (error) {
        code = failureCode(error);
      }
      if (!isRetryable(code)) break;
    }
    return { ok: false, code, attempts };
  }
}
