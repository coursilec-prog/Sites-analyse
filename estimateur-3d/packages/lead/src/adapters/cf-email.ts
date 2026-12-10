import { utf8ToBase64 } from '../crypto';
import { DEFAULT_EMAIL_TIMEOUT_MS } from './brevo';
import { TimeoutError, withTimeout } from './http';
import { NO_EMAIL } from './types';
import type { DeliveryResult, EmailAdapter, LeadPackage, OutgoingEmail } from './types';

/**
 * Structured message of the Cloudflare `send_email` binding, as documented on
 * « Email Sending Workers API » (developers.cloudflare.com, read on 10/12/2026).
 */
export interface CfEmailMessage {
  from: string | { email: string; name: string };
  to: string | string[];
  subject: string;
  text?: string;
  html?: string;
  replyTo?: string;
  attachments?: {
    content: string;
    filename: string;
    type: string;
    disposition: 'attachment' | 'inline';
  }[];
}

/** Minimal shape of the binding: `env.SEND_EMAIL.send(message)`. */
export interface CfSendEmailBinding {
  send(message: CfEmailMessage): Promise<unknown>;
}

export function buildCfEmailMessage(email: OutgoingEmail): CfEmailMessage {
  const message: CfEmailMessage = {
    from: email.from.name ? { email: email.from.email, name: email.from.name } : email.from.email,
    to: email.to,
    subject: email.subject,
    text: email.text,
    html: email.html,
  };
  if (email.replyTo) message.replyTo = email.replyTo;
  if (email.attachments && email.attachments.length > 0) {
    message.attachments = email.attachments.map((attachment) => ({
      content: utf8ToBase64(attachment.content),
      filename: attachment.filename,
      type: attachment.contentType,
      disposition: 'attachment' as const,
    }));
  }
  return message;
}

/**
 * Cloudflare Email Service through the `send_email` binding (structured API).
 *
 * NOT verified against a real account. Prerequisites to check before using it for a client:
 * - the binding can be declared on a Pages project (documented for Workers);
 * - the sender domain is onboarded to Email Service (else `E_SENDER_DOMAIN_NOT_AVAILABLE`);
 * - the plan allows the recipients, or they are verified destination addresses
 *   (else `E_RECIPIENT_PLAN_RESTRICTED` / `E_RECIPIENT_NOT_ALLOWED`);
 * - onboarding the domain does not change the MX records of the client's mailbox.
 * A resolved `send()` is treated as accepted; a thrown error is a failure.
 */
export class CfEmailAdapter implements EmailAdapter {
  readonly name = 'cf-email';

  constructor(
    private readonly binding: CfSendEmailBinding,
    private readonly options: { timeoutMs?: number } = {},
  ) {}

  deliver(pkg: LeadPackage): Promise<DeliveryResult> {
    return pkg.email ? this.send(pkg.email) : Promise.resolve(NO_EMAIL);
  }

  async send(email: OutgoingEmail): Promise<DeliveryResult> {
    try {
      await withTimeout(
        this.binding.send(buildCfEmailMessage(email)),
        this.options.timeoutMs ?? DEFAULT_EMAIL_TIMEOUT_MS,
      );
      return { ok: true, code: 'ok', attempts: 1 };
    } catch (error) {
      if (error instanceof TimeoutError) return { ok: false, code: 'timeout', attempts: 1 };
      // Only the documented machine code (`E_…`) is kept; the message may quote an address.
      const code = (error as { code?: unknown } | null)?.code;
      return {
        ok: false,
        code: typeof code === 'string' && /^E_[A-Z_]{1,60}$/.test(code) ? code : 'exception',
        attempts: 1,
      };
    }
  }
}
