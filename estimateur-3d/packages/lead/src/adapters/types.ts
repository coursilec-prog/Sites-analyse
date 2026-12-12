/**
 * Delivery contract. Same shape as the `LeadAdapter` of the former PAC estimator
 * (one `deliver` method), with a result that can never be mistaken for a success.
 */
import type { Lead } from '@e3d/core';
import type { MailAddress } from '../env';

/** Server-side facts added to the lead before delivery. */
export interface LeadReceipt {
  reference: string;
  /** ISO 8601, clock of the Function. */
  receivedAt: string;
  /** Salted hash of the visitor IP (consent evidence); null when it could not be computed. */
  ipHash: string | null;
  ipHashMethod: string;
  /**
   * True when estimate, score, summary and warnings were recomputed by the Function from the
   * answers; false when they are the ones sent by the browser, unchecked.
   */
  recomputed: boolean;
}

/** What is actually delivered: the validated lead plus the receipt. Never contains the clear IP. */
export interface DeliveredLead extends Lead {
  receipt: LeadReceipt;
}

export interface EmailAttachment {
  filename: string;
  contentType: string;
  /** UTF-8 text content. */
  content: string;
}

export interface OutgoingEmail {
  from: MailAddress;
  to: string[];
  replyTo?: string;
  subject: string;
  text: string;
  html: string;
  attachments?: EmailAttachment[];
}

/**
 * `code` is a short machine code, safe to log:
 * `ok`, `timeout`, `network`, `http-<status>`, `bad-response`, `exception` or a channel code (`E_…`).
 * It never carries a message from the remote service, which could echo personal data.
 */
export interface DeliveryResult {
  ok: boolean;
  code: string;
  /** Number of calls actually made. */
  attempts: number;
}

export interface LeadPackage {
  reference: string;
  lead: DeliveredLead;
  /**
   * Email to the business, already rendered. Required by the email channels; absent for the
   * optional channels, which run first so that their outcome can be written in that email.
   */
  email?: OutgoingEmail;
}

/** Result of an email channel asked to deliver a package that carries no email. */
export const NO_EMAIL: DeliveryResult = { ok: false, code: 'no-email', attempts: 0 };

export interface LeadAdapter {
  readonly name: string;
  deliver(pkg: LeadPackage): Promise<DeliveryResult>;
}

/** An email channel can also send an arbitrary message (confirmation to the prospect). */
export interface EmailAdapter extends LeadAdapter {
  send(email: OutgoingEmail): Promise<DeliveryResult>;
}

export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface HttpAdapterOptions {
  fetch?: FetchLike;
  timeoutMs?: number;
}
