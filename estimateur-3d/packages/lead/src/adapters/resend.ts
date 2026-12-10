import { utf8ToBase64 } from '../crypto';
import type { MailAddress } from '../env';
import { DEFAULT_EMAIL_TIMEOUT_MS } from './brevo';
import { defaultFetch, postOnce } from './http';
import { NO_EMAIL } from './types';
import type { DeliveryResult, EmailAdapter, HttpAdapterOptions, LeadPackage, OutgoingEmail } from './types';

export const RESEND_ENDPOINT = 'https://api.resend.com/emails';

/** `"Name" <address>`: the name is a quoted string (RFC 5322), so a comma or a quote cannot split the address. */
function formatAddress(address: MailAddress): string {
  const name = (address.name ?? '')
    .replace(/[\u0000-\u001f\u007f<>]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return name ? `"${name.replace(/(["\\])/g, '\\$1')}" <${address.email}>` : address.email;
}

export function buildResendBody(email: OutgoingEmail): Record<string, unknown> {
  const body: Record<string, unknown> = {
    from: formatAddress(email.from),
    to: email.to,
    subject: email.subject,
    html: email.html,
    text: email.text,
  };
  if (email.replyTo) body.reply_to = email.replyTo;
  if (email.attachments && email.attachments.length > 0) {
    body.attachments = email.attachments.map((attachment) => ({
      filename: attachment.filename,
      content: utf8ToBase64(attachment.content),
    }));
  }
  return body;
}

/** Resend API. One call, no automatic retry. */
export class ResendAdapter implements EmailAdapter {
  readonly name = 'resend';

  constructor(
    private readonly apiKey: string,
    private readonly options: HttpAdapterOptions = {},
  ) {}

  deliver(pkg: LeadPackage): Promise<DeliveryResult> {
    return pkg.email ? this.send(pkg.email) : Promise.resolve(NO_EMAIL);
  }

  send(email: OutgoingEmail): Promise<DeliveryResult> {
    return postOnce(
      this.options.fetch ?? defaultFetch,
      RESEND_ENDPOINT,
      {
        method: 'POST',
        headers: { authorization: `Bearer ${this.apiKey}`, 'content-type': 'application/json' },
        body: JSON.stringify(buildResendBody(email)),
      },
      this.options.timeoutMs ?? DEFAULT_EMAIL_TIMEOUT_MS,
    );
  }
}
