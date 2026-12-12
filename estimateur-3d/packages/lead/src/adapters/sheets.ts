import { defaultFetch, failureCode, fetchWithTimeout, withTimeout } from './http';
import type { DeliveredLead, DeliveryResult, HttpAdapterOptions, LeadAdapter, LeadPackage } from './types';

export const DEFAULT_SHEET_TIMEOUT_MS = 6000;

type Cell = string | number | boolean;

/**
 * A cell that starts with `=`, `+`, `-` or `@` is read as a formula by Google Sheets (`appendRow`).
 * The leading apostrophe forces plain text, so a visitor cannot inject a formula.
 */
export function neutralizeCell(value: Cell): Cell {
  return typeof value === 'string' && /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

/** One flat row, keys in a stable order: the Apps Script appends the values as they come. */
export function buildSheetRow(lead: DeliveredLead): Record<string, Cell> {
  const row: Record<string, Cell> = {
    reference: lead.receipt.reference,
    receivedAt: lead.receipt.receivedAt,
    trade: lead.trade,
    priority: lead.score.priority,
    score: lead.score.value,
    firstName: lead.identity.firstName,
    lastName: lead.identity.lastName ?? '',
    phone: lead.contact.phone ?? '',
    email: lead.contact.email ?? '',
    postcode: lead.project.postcode ?? '',
    inServiceArea: lead.project.inServiceArea ?? '',
    estimateLowTTC: lead.estimate?.lowTTC ?? '',
    estimateHighTTC: lead.estimate?.highTTC ?? '',
    summary: lead.project.summary.map((item) => `${item.label}: ${item.value}`).join(' | '),
    message: lead.contact.message ?? '',
    consentRecontactAt: lead.consents.recontact.at,
    consentPhone: lead.consents.phone?.granted ?? '',
    consentNewsletter: lead.consents.newsletter?.granted ?? '',
    ipHash: lead.receipt.ipHash ?? '',
    // Added after the first deliveries: new columns always go at the end, existing sheets keep their layout.
    recomputed: lead.receipt.recomputed,
  };
  for (const key of Object.keys(row)) {
    const value = row[key];
    if (value !== undefined) row[key] = neutralizeCell(value);
  }
  return row;
}

/**
 * Google Sheet through an Apps Script web app (`doPost`).
 * Apps Script answers a POST with a redirect that must be followed, and serves an HTML page with
 * status 200 when the deployment is not public: only a JSON body `{ "ok": true }` counts as written.
 */
export class SheetsAdapter implements LeadAdapter {
  readonly name = 'sheet';

  constructor(
    private readonly url: string,
    private readonly options: HttpAdapterOptions = {},
  ) {}

  async deliver(pkg: LeadPackage): Promise<DeliveryResult> {
    const timeoutMs = this.options.timeoutMs ?? DEFAULT_SHEET_TIMEOUT_MS;
    try {
      const response = await fetchWithTimeout(
        this.options.fetch ?? defaultFetch,
        this.url,
        {
          method: 'POST',
          redirect: 'follow',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ reference: pkg.reference, row: buildSheetRow(pkg.lead) }),
        },
        timeoutMs,
      );
      if (!response.ok) {
        void response.body?.cancel().catch(() => undefined);
        return { ok: false, code: `http-${response.status}`, attempts: 1 };
      }
      const answer: unknown = await withTimeout(response.json(), timeoutMs).catch(() => null);
      const confirmed = typeof answer === 'object' && answer !== null && (answer as { ok?: unknown }).ok === true;
      return confirmed ? { ok: true, code: 'ok', attempts: 1 } : { ok: false, code: 'bad-response', attempts: 1 };
    } catch (error) {
      return { ok: false, code: failureCode(error), attempts: 1 };
    }
  }
}
