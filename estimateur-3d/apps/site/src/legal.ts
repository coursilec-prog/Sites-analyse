/**
 * Legal pages of the site, rendered from the drafts of `packages/legal`: the box and the notes
 * written for the publisher (before the `---` line) are dropped, the identity and the values of
 * `site.config.ts` fill the matching « [À COMPLÉTER : …] » fields, and every field left is
 * reported: the production build refuses to run while there is one.
 */
import { openFields } from '@e3d/legal';
import { renderTemplate, type TemplateName } from '@e3d/legal/templates';
import { isTodo, type SiteConfig } from './config';
import { euros } from './text';

export type LegalPageId = 'mentions-legales' | 'confidentialite' | 'cgv';

export interface LegalDocument {
  id: LegalPageId;
  path: string;
  template: TemplateName;
  /** Short name, for links. */
  name: string;
  /** Text of the document, Markdown, fields filled. */
  markdown: string;
  /** First heading of the document. */
  title: string;
  /** « [À COMPLÉTER : …] » fields left, without duplicates. */
  openFields: string[];
  /** The draft names an offer other than the configured brand. */
  brandMismatch: boolean;
}

const PAGES: readonly { id: LegalPageId; template: TemplateName; name: string; siteHost: boolean }[] = [
  { id: 'mentions-legales', template: 'mentions-legales-editeur', name: 'Mentions légales', siteHost: true },
  { id: 'confidentialite', template: 'confidentialite-editeur', name: 'Confidentialité', siteHost: true },
  { id: 'cgv', template: 'cgv', name: 'Conditions générales de vente', siteHost: false },
];

/** Name the drafts give to the offer. */
export const DRAFT_OFFER_NAME = 'Estimateur 3D Premium';

/** Same comparison form as `packages/legal`: plain spaces, straight apostrophes, lower case. */
function normalize(text: string): string {
  return text
    .normalize('NFC')
    .replace(/[   ]/g, ' ')
    .replace(/[’‘ʼ]/g, "'")
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/** What is between « À COMPLÉTER : » and « ] ». */
export function fieldLabel(field: string): string {
  return field.replace(/^\[À COMPLÉTER[\s  ]*:\s*/, '').replace(/\]$/, '').trim();
}

/** Value of the configuration for a field of the drafts, by the start of its label; null: left open. */
function configValue(label: string, config: SiteConfig): string | null {
  const { publisher, offer, brand } = config;
  const rules: [string, () => string | null][] = [
    ["nom et prénom de l'éditeur", () => publisher.name],
    ['nom exact du registre', () => publisher.registration],
    ["date d'immatriculation de l'éditeur", () => publisher.registrationDate],
    ["adresse professionnelle complète de l'éditeur", () => publisher.address],
    ["email de contact de l'éditeur", () => config.contactEmail],
    ['nom de marque du produit', () => (brand.provisional ? null : brand.name)],
    ["régime de tva de l'éditeur", () => publisher.vat],
    ['nom du directeur de la publication', () => publisher.publicationDirector],
    ["raison sociale, adresse et téléphone de l'hébergeur", () => publisher.host],
    [
      'tarif des mises à jour',
      () => (offer.updates.priceHT !== null && offer.updates.per !== null ? `${euros(offer.updates.priceHT)} HT par ${offer.updates.per}` : null),
    ],
    ['délai de livraison', () => offer.deliveryTime],
    ['délai retenu, entre 60 et 90 jours', () => (offer.redesignCreditDays !== null ? `${offer.redesignCreditDays} jours` : null)],
  ];
  const key = normalize(label);
  for (const [start, value] of rules) {
    if (!key.startsWith(start)) continue;
    const result = value();
    return result === null || isTodo(result) ? null : result;
  }
  return null;
}

/** Value given in `legal.fields`, by exact label (spaces and apostrophes normalised). */
function explicitValue(label: string, config: SiteConfig): string | null {
  const key = normalize(label);
  for (const [name, value] of Object.entries(config.legal.fields)) {
    if (normalize(name) === key && !isTodo(value)) return value;
  }
  return null;
}

export function fillFields(markdown: string, config: SiteConfig): string {
  return markdown.replace(/\[À COMPLÉTER[\s  ]*:[^\]]*\]/g, (field) => {
    const label = fieldLabel(field);
    return explicitValue(label, config) ?? configValue(label, config) ?? field;
  });
}

/** The document itself, without the notes for the publisher that precede the first `---` line. */
export function documentPart(markdown: string): string {
  const lines = markdown.split('\n');
  const separator = lines.findIndex((line) => line.trim() === '---');
  if (separator === -1) throw new Error('Brouillon juridique sans ligne « --- » entre les notes et le document.');
  return lines.slice(separator + 1).join('\n').trim();
}

export function legalPath(id: LegalPageId): string {
  return `/${id}/`;
}

export function renderLegalDocuments(config: SiteConfig, documentDate: string): LegalDocument[] {
  return PAGES.map((page) => {
    const variables: Record<string, string> = { documentDate };
    if (page.siteHost) variables.siteHost = config.domain;
    const markdown = fillFields(documentPart(renderTemplate(page.template, variables)), config);
    const title = /^#\s+(.+)$/m.exec(markdown)?.[1]?.trim() ?? page.name;
    return {
      id: page.id,
      path: legalPath(page.id),
      template: page.template,
      name: page.name,
      markdown,
      title,
      openFields: openFields(markdown),
      brandMismatch: markdown.includes(DRAFT_OFFER_NAME) && config.brand.name !== DRAFT_OFFER_NAME,
    };
  });
}
