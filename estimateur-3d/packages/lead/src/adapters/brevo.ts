import { utf8ToBase64 } from '../crypto';
import { defaultFetch, postOnce } from './http';
import { NO_EMAIL } from './types';
import type { DeliveryResult, EmailAdapter, HttpAdapterOptions, LeadPackage, OutgoingEmail } from './types';

export const BREVO_ENDPOINT = 'https://api.brevo.com/v3/smtp/email';
export const DEFAULT_EMAIL_TIMEOUT_MS = 8000;

/**
 * Attachment extensions accepted by the Brevo transactional API (reference page of `POST /v3/smtp/email`,
 * read on 10/12/2026). `json` is NOT in the list: an attachment named `lead.json` is refused.
 */
const BREVO_EXTENSIONS = new Set(
  (
    'xlsx xls ods docx docm doc csv pdf txt gif jpg jpeg png tif tiff rtf bmp cgm css shtml html htm zip xml ' +
    'ppt pptx tar ez ics mobi msg pub eps odt mp3 m4a m4v wma ogg flac wav aif aifc aiff mp4 mov avi mkv ' +
    'mpeg mpg wmv pkpass xlsm'
  ).split(' '),
);

/** `lead.json` -> `lead.json.txt`: same content, an extension Brevo accepts. */
export function brevoAttachmentName(filename: string): string {
  const extension = filename.includes('.') ? (filename.split('.').pop() ?? '').toLowerCase() : '';
  return BREVO_EXTENSIONS.has(extension) ? filename : `${filename}.txt`;
}

export function buildBrevoBody(email: OutgoingEmail): Record<string, unknown> {
  const body: Record<string, unknown> = {
    sender: email.from.name ? { email: email.from.email, name: email.from.name } : { email: email.from.email },
    to: email.to.map((address) => ({ email: address })),
    subject: email.subject,
    htmlContent: email.html,
    textContent: email.text,
  };
  if (email.replyTo) body.replyTo = { email: email.replyTo };
  if (email.attachments && email.attachments.length > 0) {
    body.attachment = email.attachments.map((attachment) => ({
      name: brevoAttachmentName(attachment.filename),
      content: utf8ToBase64(attachment.content),
    }));
  }
  return body;
}

/** Brevo transactional API. One call, no automatic retry: Brevo documents no idempotency key. */
export class BrevoAdapter implements EmailAdapter {
  readonly name = 'brevo';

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
      BREVO_ENDPOINT,
      {
        method: 'POST',
        headers: {
          'api-key': this.apiKey,
          'content-type': 'application/json',
          accept: 'application/json',
        },
        body: JSON.stringify(buildBrevoBody(email)),
      },
      this.options.timeoutMs ?? DEFAULT_EMAIL_TIMEOUT_MS,
    );
  }
}
