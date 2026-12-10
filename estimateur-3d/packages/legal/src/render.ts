/**
 * Small template engine for the contract drafts (browser-safe, no file access).
 * - `{{variable}}` is replaced ; rendering FAILS when a variable of the template is missing or blank ;
 * - `[À COMPLÉTER : …]` fields are left as they are, so that nobody can overlook them.
 */
import type { ClientConfig } from '@e3d/core';
import { EMAIL_PROVIDER_LABEL } from './notice';
import { frenchTypography as fr } from './typography';

const VARIABLE = /\{\{\s*([A-Za-z][A-Za-z0-9]*)\s*\}\}/g;
const OPEN_FIELD = /\[À COMPLÉTER[  ]*:[^\]]*\]/g;

export class TemplateVariableError extends Error {
  override name = 'TemplateVariableError';
  readonly missing: readonly string[];

  constructor(missing: readonly string[], template?: string) {
    super(`Missing template variable(s)${template ? ` for "${template}"` : ''}: ${missing.join(', ')}.`);
    this.missing = missing;
  }
}

/** Names of the `{{variables}}` used by a template, in order of first appearance. */
export function templateVariables(source: string): string[] {
  return [...new Set([...source.matchAll(VARIABLE)].map((match) => match[1] as string))];
}

/** `[À COMPLÉTER : …]` fields still present in a text, without duplicates. */
export function openFields(text: string): string[] {
  return [...new Set(text.match(OPEN_FIELD) ?? [])];
}

/**
 * Replaces every `{{variable}}`. Throws a `TemplateVariableError` listing ALL the missing or blank
 * variables. Extra variables are ignored, values are inserted as they are (no second pass).
 */
export function renderTemplateSource(source: string, variables: Readonly<Record<string, string>>, template?: string): string {
  const missing = templateVariables(source).filter((name) => (variables[name] ?? '').trim() === '');
  if (missing.length > 0) throw new TemplateVariableError(missing, template);
  return source.replace(VARIABLE, (_, name: string) => variables[name] as string);
}

/**
 * Variables of the client-facing drafts, read from the client configuration.
 * What the configuration does not hold becomes a visible `[À COMPLÉTER : …]` field, never a guess.
 */
export function clientTemplateVariables(
  client: Pick<ClientConfig, 'brand' | 'contact' | 'legal' | 'leads' | 'domain'>,
): Record<string, string> {
  const open = (what: string) => fr(`[À COMPLÉTER : ${what}]`);
  const { insurance, rge } = client.legal;
  return {
    clientName: client.brand.name,
    clientLegalName: client.brand.legalName,
    clientSiret: client.legal.siret,
    clientEmail: client.contact.email,
    clientPhone: client.contact.phone ?? open("téléphone de l'entreprise"),
    clientAddress: client.contact.address ?? open("adresse du siège de l'entreprise"),
    clientInsurance: insurance
      ? fr(
          [insurance.insurer, insurance.policy && `contrat n° ${insurance.policy}`, insurance.area && `zone couverte : ${insurance.area}`]
            .filter(Boolean)
            .join(', '),
        )
      : open("assureur, numéro de contrat et zone couverte de l'assurance décennale"),
    clientRge: rge
      ? `${rge.domains.join(', ')}${rge.validUntil ? ` (valable jusqu'au ${rge.validUntil.split('-').reverse().join('/')})` : ''}`
      : 'Sans objet',
    estimatorHost: client.domain.host,
    estimatorUrl: `https://${client.domain.host}`,
    retentionMonths: String(client.legal.retentionMonths),
    emailProvider: EMAIL_PROVIDER_LABEL[client.leads.channel],
    leadRecipients: client.leads.recipients.join(', '),
    privacyPolicyUrl: client.legal.privacyPolicyUrl,
    legalNoticeUrl: client.legal.legalNoticeUrl,
  };
}
