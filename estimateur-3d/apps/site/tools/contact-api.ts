/**
 * Local stand-in for the endpoint of the contact form (development and tests only). It checks a
 * request like the real one should, sends nothing anywhere and logs no personal data: only the
 * trade and the outcome. Contract of the real endpoint (to be deployed by the publisher):
 *
 * - `POST`, `application/x-www-form-urlencoded`, fields of `FORM_FIELDS`;
 * - refused (422) when the company, the trade, a valid email or the consent is missing;
 * - a filled honeypot is answered like a success and dropped;
 * - `Accept: application/json` → `200 {"ok":true}`; otherwise `303` to `/demo/merci/`.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { FORM_FIELDS } from '../src/pages/contact';

const MAX_BODY = 8 * 1024;
const EMAIL = /^[^\s@<>"]+@[^\s@<>"]+\.[a-z]{2,63}$/i;

export interface ContactOutcome {
  accepted: boolean;
  trade: string | null;
  errors: string[];
}

export function checkContactRequest(fields: URLSearchParams): ContactOutcome {
  const errors: string[] = [];
  const value = (name: string): string => (fields.get(name) ?? '').trim();
  if (!value(FORM_FIELDS.company) || value(FORM_FIELDS.company).length > 120) errors.push(FORM_FIELDS.company);
  if (!value(FORM_FIELDS.trade)) errors.push(FORM_FIELDS.trade);
  if (!EMAIL.test(value(FORM_FIELDS.email))) errors.push(FORM_FIELDS.email);
  if (value(FORM_FIELDS.consent) !== 'oui' || !value(FORM_FIELDS.consentText) || !value(FORM_FIELDS.consentVersion)) {
    errors.push(FORM_FIELDS.consent);
  }
  return { accepted: errors.length === 0, trade: value(FORM_FIELDS.trade) || null, errors };
}

export function createContactApi(onOutcome: (outcome: ContactOutcome) => void = () => undefined) {
  return (request: IncomingMessage, response: ServerResponse): void => {
    if (request.method !== 'POST') {
      response.writeHead(405, { allow: 'POST' }).end();
      return;
    }
    if (!String(request.headers['content-type'] ?? '').startsWith('application/x-www-form-urlencoded')) {
      response.writeHead(415).end();
      return;
    }
    let size = 0;
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > MAX_BODY) request.destroy();
      else chunks.push(chunk);
    });
    request.on('end', () => {
      const fields = new URLSearchParams(Buffer.concat(chunks).toString('utf8'));
      const wantsJson = String(request.headers.accept ?? '').includes('application/json');
      const spam = (fields.get(FORM_FIELDS.honeypot) ?? '') !== '';
      const outcome = spam ? { accepted: true, trade: null, errors: [] } : checkContactRequest(fields);
      if (!spam) onOutcome(outcome);
      if (!outcome.accepted) {
        response.writeHead(422, { 'content-type': wantsJson ? 'application/json' : 'text/plain; charset=utf-8' });
        response.end(wantsJson ? JSON.stringify({ ok: false, errors: outcome.errors }) : `Champs à corriger : ${outcome.errors.join(', ')}`);
        return;
      }
      if (wantsJson) {
        response.writeHead(200, { 'content-type': 'application/json' }).end('{"ok":true}');
        return;
      }
      response.writeHead(303, { location: '/demo/merci/' }).end();
    });
  };
}
