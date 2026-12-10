/**
 * Email templates. They only assemble an `EmailDocument`; escaping lives in `email-document.ts`.
 * All visible text is French, with no-break spaces before « : » and in amounts.
 */
import type { ConsentProof, LeadEstimateSummary, LeadValuationSummary, TradeId } from '@e3d/core';
import type { DeliveredLead, DeliveryResult } from './adapters/types';
import { type EmailDocument, type EmailLink, type EmailRow, type EmailSection, renderHtml, renderText } from './email-document';
import {
  CONSENT_LABELS,
  formatDateTime,
  formatEuro,
  formatInteger,
  formatVatRate,
  mailtoHref,
  NBSP,
  PRIORITY_LABELS,
  telHref,
  TRADE_LABELS,
  whatsappHref,
} from './format';
import type { ProspectContent } from './recompute';

export interface RenderedEmail {
  subject: string;
  text: string;
  html: string;
}

export interface CompanyInfo {
  name: string;
  phone: string | null;
}

/** Outcome of an optional channel (webhook, Google Sheet), reported to the business. */
export interface SecondaryReport {
  label: string;
  result: DeliveryResult;
}

export interface BusinessEmailInput {
  lead: DeliveredLead;
  company: CompanyInfo;
  secondary: SecondaryReport[];
  /** Internal notes added by the Function (configuration, refused attachment). */
  serverNotes: string[];
  /** False when the channel refused the attachment and the email is sent without it. */
  attachmentIncluded: boolean;
}

/**
 * The confirmation goes to an address typed by a visitor: it is built from server data only
 * (configuration, template, values recomputed by the Function), never from a text the visitor typed.
 */
export interface ProspectEmailInput {
  reference: string;
  trade: TradeId;
  company: CompanyInfo;
  content: ProspectContent;
}

export const LEAD_ATTACHMENT_NAME = 'lead.json';
export const INDICATIVE_MENTION =
  'Cette estimation est indicative et non contractuelle. Elle a été calculée à partir de vos réponses ' +
  'et ne constitue ni un devis ni un engagement de prix. Seul un devis établi après étude de votre projet engage l’entreprise.';

/**
 * Immobilier: the result is the value of the property, not the price of a job. Same commitments as
 * the legal mention under the range: produced automatically, neither an expert appraisal nor a signed valuation.
 */
export const VALUATION_MENTION =
  `Cette estimation est indicative et non contractuelle. Elle a été produite automatiquement à partir de vos réponses et des ventes passées de votre secteur${NBSP}: ` +
  'ce n’est ni une expertise ni un avis de valeur signé. Un conseiller peut l’affiner lors d’une visite du bien.';

const CONFIDENCE_LABELS: Record<LeadValuationSummary['confidence'], string> = {
  elevee: 'élevé',
  moyenne: 'moyen',
  faible: 'faible',
};

const PROPERTY_LABELS: Record<LeadValuationSummary['propertyType'], string> = {
  appartement: 'Appartement',
  maison: 'Maison',
};

/** `0.052` -> « +5,2 % », `-0.09` -> « −9 % ». */
function formatChange(effect: number): string {
  const percent = Math.round(Math.abs(effect) * 1000) / 10;
  const sign = percent === 0 ? '' : effect > 0 ? '+' : '−';
  return `${sign}${String(percent).replace('.', ',')}${NBSP}%`;
}

/** `2025-12-31` -> « 31/12/2025 ». */
function formatDay(iso: string): string {
  const [year, month, day] = iso.split('-');
  return `${day}/${month}/${year}`;
}

const TONES = { prioritaire: 'high', normal: 'normal', faible: 'low' } as const;

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function yesNo(value: boolean): string {
  return value ? 'oui' : 'non';
}

/** « Nouvelle demande · pergola · priorité haute · EST-261210-K7QX4M ». No personal data in a subject. */
export function buildSubject(lead: DeliveredLead): string {
  return `Nouvelle demande · ${TRADE_LABELS[lead.trade]} · ${PRIORITY_LABELS[lead.score.priority]} · ${lead.receipt.reference}`;
}

export function buildLeadJson(lead: DeliveredLead): string {
  return `${JSON.stringify(lead, null, 2)}\n`;
}

function consentValue(consent: ConsentProof): string {
  const state = consent.granted ? 'accordé' : 'non accordé';
  return `${state} le ${formatDateTime(consent.at)} · ${consent.at}\n«${NBSP}${consent.text}${NBSP}»\nFormulaire ${consent.version}`;
}

function valuationSections(estimate: LeadEstimateSummary, valuation: LeadValuationSummary, title: string): EmailSection[] {
  const { perSqm, period } = valuation;
  return [
    {
      title,
      rows: [
        { label: 'Fourchette de valeur', value: `${formatEuro(estimate.lowTTC)} à ${formatEuro(estimate.highTTC)}` },
        { label: 'Valeur centrale', value: formatEuro(estimate.centralTTC) },
        {
          label: 'Prix au m²',
          value: `${formatEuro(perSqm.central)}/m² (de ${formatEuro(perSqm.low)} à ${formatEuro(perSqm.high)})`,
        },
        { label: 'Bien', value: `${PROPERTY_LABELS[valuation.propertyType]} de ${formatInteger(valuation.surface)}${NBSP}m²` },
        { label: 'Secteur', value: valuation.sector },
        {
          label: 'Ventes comparables',
          value: `${formatInteger(valuation.sales)} ventes DVF du ${formatDay(period.from)} au ${formatDay(period.to)}`,
        },
        { label: 'Indice de confiance', value: CONFIDENCE_LABELS[valuation.confidence] },
      ],
    },
    {
      title: 'Ajustements appliqués',
      bullets: valuation.adjustments.map((adjustment) => `${adjustment.label}${NBSP}: ${formatChange(adjustment.effect)}`),
    },
    { title: 'Mentions affichées au visiteur', bullets: estimate.notices },
  ];
}

function estimateSections(lead: DeliveredLead, title: string): EmailSection[] {
  const estimate = lead.estimate;
  if (!estimate) {
    const paragraph =
      lead.trade === 'immobilier'
        ? `Aucune valeur n’a été affichée au visiteur${NBSP}: voir les avertissements plus bas.`
        : `Prix masqué pour ce parcours${NBSP}: aucun montant n’a été affiché au visiteur.`;
    return [{ title, paragraphs: [paragraph] }];
  }
  if (estimate.valuation) return valuationSections(estimate, estimate.valuation, title);
  return [
    {
      title,
      rows: [
        { label: 'Fourchette', value: `${formatEuro(estimate.lowTTC)} à ${formatEuro(estimate.highTTC)} TTC` },
        { label: 'Prix central', value: `${formatEuro(estimate.centralTTC)} TTC` },
      ],
    },
    {
      title: 'Détail de l’estimation',
      bullets: estimate.lines.map(
        (line) => `${line.label}${NBSP}: ${formatEuro(line.totalTTC)} TTC (TVA ${formatVatRate(line.vatRate)})`,
      ),
    },
    { title: 'Mentions affichées au visiteur', bullets: estimate.notices },
  ];
}

function secondaryValue(result: DeliveryResult): string {
  const attempts = `${result.attempts}${NBSP}tentative${result.attempts > 1 ? 's' : ''}`;
  return result.ok
    ? `transmis (${attempts})`
    : `ÉCHEC après ${attempts} (code ${result.code}). Cette demande n’y figure pas${NBSP}: reportez-la à la main.`;
}

export function buildBusinessDocument(input: BusinessEmailInput): EmailDocument {
  const { lead, company } = input;
  const { identity, contact, project, consents, source, score, receipt } = lead;
  const firstName = identity.firstName;

  const actions: EmailLink[] = [];
  const contactRows: EmailRow[] = [{ label: 'Prénom', value: firstName }];
  if (identity.lastName) contactRows.push({ label: 'Nom', value: identity.lastName });
  if (contact.phone) {
    const tel = telHref(contact.phone);
    const whatsapp = whatsappHref(
      contact.phone,
      `Bonjour ${firstName}, ici ${company.name}. Je fais suite à votre demande d’estimation.`,
    );
    contactRows.push(
      tel
        ? { label: 'Téléphone', value: contact.phone, link: { href: tel, label: 'Appeler ce numéro' } }
        : { label: 'Téléphone', value: contact.phone },
    );
    if (tel) actions.push({ href: tel, label: `Appeler ${firstName}` });
    if (whatsapp) actions.push({ href: whatsapp, label: 'Écrire sur WhatsApp' });
  }
  if (contact.email) {
    const mailto = mailtoHref(contact.email, `Votre demande d’estimation (${receipt.reference})`);
    contactRows.push({ label: 'E-mail', value: contact.email, link: { href: mailto, label: 'Répondre par e-mail' } });
    actions.push({ href: mailto, label: 'Répondre par e-mail' });
  }
  if (contact.message) contactRows.push({ label: 'Message', value: contact.message });

  const projectRows: EmailRow[] = [{ label: 'Métier', value: TRADE_LABELS[lead.trade] }];
  if (project.postcode) projectRows.push({ label: 'Code postal', value: project.postcode });
  if (project.department) projectRows.push({ label: 'Département', value: project.department });
  if (project.inServiceArea !== undefined) {
    projectRows.push({ label: 'Dans votre zone d’intervention', value: yesNo(project.inServiceArea) });
  }
  for (const item of project.summary) projectRows.push({ label: item.label, value: item.value });

  const consentRows: EmailRow[] = [{ label: CONSENT_LABELS.recontact, value: consentValue(consents.recontact) }];
  if (consents.phone) consentRows.push({ label: CONSENT_LABELS.phone, value: consentValue(consents.phone) });
  if (consents.newsletter) consentRows.push({ label: CONSENT_LABELS.newsletter, value: consentValue(consents.newsletter) });
  consentRows.push({
    label: 'Empreinte de l’adresse IP (SHA-256 salée)',
    value: receipt.ipHash ?? 'non calculée',
  });

  const originRows: EmailRow[] = [
    { label: 'Affichage', value: source.embed ? 'intégré à votre site (iframe)' : 'page de l’estimateur' },
  ];
  if (source.page) originRows.push({ label: 'Page', value: source.page });
  if (source.referrer) originRows.push({ label: 'Provenance', value: source.referrer });
  if (source.utm && Object.keys(source.utm).length > 0) {
    originRows.push({
      label: 'Campagne (UTM)',
      value: Object.entries(source.utm)
        .map(([key, value]) => `${key}=${value}`)
        .join(', '),
    });
  }
  originRows.push({ label: 'Formulaire', value: lead.formVersion });

  const footer = [
    `Demande reçue par l’estimateur en ligne de ${company.name}.`,
    'L’estimation affichée au visiteur est indicative et non contractuelle.',
    `Ce message contient des données personnelles${NBSP}: ne le transférez qu’aux personnes chargées d’y répondre.`,
  ];
  if (input.attachmentIncluded) {
    footer.unshift(`Pièce jointe${NBSP}: ${LEAD_ATTACHMENT_NAME} (données complètes de la demande).`);
  }

  // Recomputed: estimate, score and warnings come from the Function. Otherwise they are the browser's, unchecked.
  const checked = receipt.recomputed;
  return {
    badge: {
      text: `${capitalize(PRIORITY_LABELS[score.priority])} · score ${formatInteger(score.value)}/100${checked ? '' : ' (non vérifié)'}`,
      tone: TONES[score.priority],
    },
    headline: `Nouvelle demande · ${TRADE_LABELS[lead.trade]}`,
    intro: [`Référence${NBSP}: ${receipt.reference}`, `Reçue le ${formatDateTime(receipt.receivedAt)}`],
    actions,
    sections: [
      { title: 'Contact', rows: contactRows },
      ...estimateSections(lead, checked ? 'Estimation recalculée par le serveur' : 'Estimation envoyée par le navigateur, non vérifiée'),
      { title: 'Projet', rows: projectRows },
      { title: 'Pourquoi ce score', bullets: score.reasons },
      { title: 'Consentements', rows: consentRows },
      // What the browser sent and what the Function observed stay apart: a forged warning cannot pass for a server note.
      { title: checked ? 'Avertissements de l’estimation' : 'Avertissements du navigateur', bullets: lead.warnings },
      { title: 'Notes du serveur', bullets: input.serverNotes },
      {
        title: 'Transmission à vos outils',
        rows: input.secondary.map((report) => ({ label: report.label, value: secondaryValue(report.result) })),
      },
      { title: 'Origine', rows: originRows },
    ],
    footer,
  };
}

export function renderBusinessEmail(input: BusinessEmailInput): RenderedEmail {
  const subject = buildSubject(input.lead);
  const document = buildBusinessDocument(input);
  return { subject, text: renderText(document), html: renderHtml(document, subject) };
}

export function buildProspectDocument(input: ProspectEmailInput): EmailDocument {
  const { company, content } = input;
  const sections: EmailSection[] = [{ title: 'Votre projet', rows: content.summary.map(({ label, value }) => ({ label, value })) }];
  // The mention is part of the message itself, not small print, and stays even when no price is given.
  // A property value has no VAT: no « TTC » after it.
  const valuation = input.trade === 'immobilier';
  sections.push({
    title: 'Estimation indicative',
    rows: content.estimate
      ? [
          valuation
            ? { label: 'Fourchette de valeur', value: `${formatEuro(content.estimate.lowTTC)} à ${formatEuro(content.estimate.highTTC)}` }
            : { label: 'Fourchette', value: `${formatEuro(content.estimate.lowTTC)} à ${formatEuro(content.estimate.highTTC)} TTC` },
        ]
      : [],
    paragraphs: [valuation ? VALUATION_MENTION : INDICATIVE_MENTION],
  });
  if (content.estimate) sections.push({ title: 'À savoir', bullets: content.estimate.notices });
  return {
    headline: 'Votre demande a bien été transmise',
    // No first name: it is a text typed by the visitor, and this message goes to an address typed by the visitor.
    intro: [
      'Bonjour,',
      `Votre demande d’estimation (${TRADE_LABELS[input.trade]}) a bien été transmise à ${company.name}.`,
      `Référence${NBSP}: ${input.reference}`,
    ],
    actions: content.estimatorUrl ? [{ href: content.estimatorUrl, label: 'Revoir mon estimation' }] : [],
    sections,
    footer: [
      company.phone ? `${company.name} · ${company.phone}` : company.name,
      'Vous recevez ce message parce qu’une demande d’estimation a été envoyée avec cette adresse. ' +
        'Si vous n’en êtes pas à l’origine, vous pouvez l’ignorer.',
    ],
  };
}

export function renderProspectEmail(input: ProspectEmailInput): RenderedEmail {
  const subject = `Votre demande d’estimation · ${input.company.name}`;
  const document = buildProspectDocument(input);
  return { subject, text: renderText(document), html: renderHtml(document, subject) };
}
