export { handleLead, createPagesHandlers, MIN_ELAPSED_MS } from './handler';
export type { LeadContext, LeadTimeouts, PagesFunctionContext, PagesHandler, PagesHandlers } from './handler';

export { resolveConfig, normalizeOrigin, isEmailAddress } from './env';
export type { AssetsBinding, Env, LeadChannel, LeadConfig, ConfigResult, MailAddress } from './env';

export {
  checkLead,
  loadEstimatorData,
  parseEstimatorData,
  ESTIMATOR_DATA_PATH,
  ESTIMATOR_DATA_FORMAT,
} from './recompute';
export type { EstimatorData, ProspectContent, ServerCheck } from './recompute';

export { validateSubmission, validateLead, LIMITS, TURNSTILE_TOKEN_MAX } from './validate';
export type { ValidationResult } from './validate';

export { verifyTurnstile, TURNSTILE_VERIFY_URL } from './turnstile';
export type { TurnstileOutcome, TurnstileRequest } from './turnstile';

export { createReference, REFERENCE_PATTERN } from './reference';
export { hashIp, hmacSha256Hex, sha256Hex, IP_HASH_METHOD } from './crypto';
export { MAX_BODY_BYTES } from './http';

export {
  renderBusinessEmail,
  renderProspectEmail,
  buildSubject,
  buildLeadJson,
  LEAD_ATTACHMENT_NAME,
  INDICATIVE_MENTION,
  VALUATION_MENTION,
} from './templates';
export type { BusinessEmailInput, ProspectEmailInput, RenderedEmail, CompanyInfo, SecondaryReport } from './templates';
export { escapeHtml, formatEuro, formatDateTime, normalizePhone, telHref, whatsappHref, TRADE_LABELS, PRIORITY_LABELS } from './format';

export type {
  LeadAdapter,
  EmailAdapter,
  LeadPackage,
  DeliveredLead,
  LeadReceipt,
  DeliveryResult,
  OutgoingEmail,
  EmailAttachment,
  FetchLike,
  HttpAdapterOptions,
} from './adapters/types';
export { BrevoAdapter, BREVO_ENDPOINT, brevoAttachmentName } from './adapters/brevo';
export { ResendAdapter, RESEND_ENDPOINT } from './adapters/resend';
export { CfEmailAdapter } from './adapters/cf-email';
export type { CfSendEmailBinding, CfEmailMessage } from './adapters/cf-email';
export {
  WebhookAdapter,
  signWebhookBody,
  WEBHOOK_SIGNATURE_HEADER,
  WEBHOOK_REFERENCE_HEADER,
  WEBHOOK_ATTEMPT_HEADER,
} from './adapters/webhook';
export type { WebhookAdapterOptions } from './adapters/webhook';
export { SheetsAdapter, buildSheetRow, neutralizeCell } from './adapters/sheets';

export { buildHeadersFile, buildContentSecurityPolicy, buildPagesVariables } from './headers';
export type { HeadersFileOptions, CspDirective, PagesVariables, PagesVariablesOptions } from './headers';
