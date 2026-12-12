/**
 * Privacy information shown to the visitor: short notice under the form, long version on demand.
 *
 * The company (the client of the editor) is the data controller. The texts only use what the
 * client configuration contains ; they cite no legal reference and promise no compliance.
 * Drafts written by the editor, not sourced: to be reviewed by a lawyer (legal basis in particular).
 */
import type { ClientConfig } from '@e3d/core';
import { LegalConfigError, requireText } from './errors';
import { frenchTypography as fr } from './typography';

export type ShortNoticeClient = Pick<ClientConfig, 'brand' | 'contact' | 'legal'>;

/** What the estimator page does beyond the client configuration (set from the trade template). */
export interface NoticeOptions {
  /**
   * The page suggests addresses while the visitor types one: the typed characters are sent to the
   * public geocoding service of the IGN (Géoplateforme), straight from the browser.
   */
  addressSuggestions?: boolean;
}

/** Third party that receives the typed address, as named to the visitor. */
export const ADDRESS_SERVICE_LABEL = "service public de géocodage de l'IGN (Géoplateforme)";
export type LongNoticeClient = Pick<ClientConfig, 'brand' | 'contact' | 'legal' | 'flags' | 'leads' | 'analytics'>;

export interface ShortNotice {
  /** One paragraph: controller, purposes, legal basis, retention, recipients, rights, contact. */
  text: string;
  /** Label of the link to the privacy policy of the company. */
  linkLabel: string;
  href: string;
}

export type NoticeSectionId =
  | 'controller'
  | 'data'
  | 'purposes'
  | 'legal-basis'
  | 'retention'
  | 'recipients'
  | 'transfers'
  | 'rights'
  | 'contact'
  | 'trackers';

export interface NoticeSection {
  id: NoticeSectionId;
  title: string;
  paragraphs: string[];
}

/** Email service that carries the lead, as named to the visitor. */
export const EMAIL_PROVIDER_LABEL: Record<ClientConfig['leads']['channel'], string> = {
  brevo: 'Brevo',
  resend: 'Resend',
  'cf-email': 'Cloudflare',
};

function retention(client: ShortNoticeClient): string {
  const months = client.legal.retentionMonths;
  if (!Number.isInteger(months) || months < 1) {
    throw new LegalConfigError(`Invalid legal.retentionMonths "${months}": a whole number of months is required.`);
  }
  return `${months} mois`;
}

function identity(client: ShortNoticeClient) {
  const name = requireText(client.brand.name, 'brand.name');
  return {
    name,
    legalName: requireText(client.brand.legalName, 'brand.legalName'),
    email: requireText(client.contact.email, 'contact.email'),
    privacyPolicyUrl: requireText(client.legal.privacyPolicyUrl, 'legal.privacyPolicyUrl'),
  };
}

/** Short notice displayed under the contact form. */
export function shortNotice(client: ShortNoticeClient, options: NoticeOptions = {}): ShortNotice {
  const { name, legalName, email, privacyPolicyUrl } = identity(client);
  return {
    text: fr(
      `${legalName} est responsable du traitement des informations saisies dans ce formulaire. ` +
        "Elles servent à répondre à votre demande d'estimation et à vous recontacter à ce sujet, sur la base de votre consentement. " +
        `Elles sont conservées ${retention(client)} au plus, sont destinées à ${name} et à ses prestataires techniques, et ne sont jamais revendues. ` +
        (options.addressSuggestions
          ? `Pour vous proposer des adresses, les caractères de l'adresse que vous tapez sont envoyés au ${ADDRESS_SERVICE_LABEL}, sans aucune autre donnée. `
          : '') +
        `Vous pouvez retirer votre consentement et exercer vos droits (accès, rectification, effacement, opposition) en écrivant à ${email}.`,
    ),
    linkLabel: 'Politique de confidentialité',
    href: privacyPolicyUrl,
  };
}

/** Long notice, section by section, built from the client configuration. */
export function longNotice(client: LongNoticeClient, options: NoticeOptions = {}): NoticeSection[] {
  const { name, legalName, email } = identity(client);
  const siret = client.legal.siret.trim();
  const address = client.contact.address?.trim();
  const provider = EMAIL_PROVIDER_LABEL[client.leads.channel];
  const analytics = client.analytics === 'cf-web-analytics';

  const cloudflareRoles = [
    "hébergement de l'outil",
    'protection du formulaire',
    ...(analytics ? ["mesure d'audience"] : []),
    ...(client.leads.channel === 'cf-email' ? ['acheminement des emails'] : []),
  ];
  const processors = [
    `Cloudflare (${cloudflareRoles.join(', ')})`,
    ...(client.leads.channel === 'cf-email' ? [] : [`${provider} (acheminement des emails)`]),
    ...(client.leads.sheet ? ['Google (feuille de calcul où les demandes sont copiées)'] : []),
    ...(client.leads.webhook ? [`l'outil de suivi des demandes utilisé par ${name}`] : []),
  ];

  const purposes = [
    "répondre à votre demande d'estimation et vous recontacter à ce sujet",
    ...(client.leads.confirmationToProspect
      ? ['vous envoyer par email un récapitulatif de votre estimation, si vous avez indiqué une adresse email']
      : []),
    ...(client.flags.phoneOptIn ? ['vous appeler au sujet de votre projet, si vous avez coché la case correspondante'] : []),
    ...(client.flags.newsletterOptIn
      ? ["vous adresser par email les actualités et les offres de l'entreprise, si vous avez coché la case correspondante"]
      : []),
    'protéger le formulaire contre les envois automatisés',
    'conserver la preuve de vos choix',
  ];

  const sections: NoticeSection[] = [
    {
      id: 'controller',
      title: 'Responsable du traitement',
      paragraphs: [
        `${legalName}${siret ? `, SIRET ${siret}` : ''}${address ? `, ${address}` : ''}.`,
        ...(name === legalName ? [] : [`Nom commercial : ${name}.`]),
      ],
    },
    {
      id: 'data',
      title: 'Données traitées',
      paragraphs: [
        "Les réponses que vous donnez dans l'estimateur et l'estimation affichée ; votre prénom, votre nom si vous l'indiquez, " +
          'votre adresse email ou votre numéro de téléphone et votre message éventuel ; la page et la campagne d\'où vous venez ; ' +
          "vos choix de consentement, avec le texte accepté, la date et l'heure.",
        ...(options.addressSuggestions ? ["L'adresse du bien ou du chantier, si vous l'indiquez."] : []),
        'Un prénom et un moyen de contact (email ou téléphone) sont nécessaires pour vous répondre.',
        'Un indice de priorité est calculé automatiquement à partir de vos réponses ; il sert seulement à organiser le traitement des demandes.',
      ],
    },
    {
      id: 'purposes',
      title: 'Finalités',
      paragraphs: [`Vos données servent à : ${purposes.join(' ; ')}.`],
    },
    {
      id: 'legal-basis',
      title: 'Base légale',
      paragraphs: [
        'Votre consentement, donné en cochant les cases du formulaire. Vous pouvez le retirer à tout moment ; ' +
          'ce retrait ne remet pas en cause ce qui a été fait avant.',
        "La protection du formulaire et la conservation de la preuve de vos choix reposent sur l'intérêt légitime de l'entreprise " +
          'à sécuriser son formulaire et à pouvoir justifier de votre accord.',
      ],
    },
    {
      id: 'retention',
      title: 'Durée de conservation',
      paragraphs: [
        `Vos données sont conservées ${retention(client)} au plus après votre demande, puis supprimées.`,
        "Si vous devenez client de l'entreprise, les données utiles au contrat sont conservées pendant la relation commerciale et les durées prévues par la loi.",
        ...(client.flags.phoneOptIn
          ? [
              'La preuve de votre accord pour être appelé(e) peut être conservée plus longtemps, ' +
                'pendant la durée exigée par la réglementation sur le démarchage téléphonique.',
            ]
          : []),
      ],
    },
    {
      id: 'recipients',
      title: 'Destinataires',
      paragraphs: [
        `${name} : les personnes chargées de répondre aux demandes.`,
        `Ses prestataires techniques, qui agissent pour son compte : ${processors.join(' ; ')}.`,
        "Le prestataire chargé de l'installation et de la maintenance de l'outil, uniquement pendant ses interventions à la demande de l'entreprise.",
        ...(options.addressSuggestions
          ? [
              `Pendant que vous tapez une adresse, les caractères saisis sont envoyés directement par votre navigateur au ${ADDRESS_SERVICE_LABEL}, ` +
                "qui renvoie des adresses à choisir. Ce service ne reçoit aucune autre donnée du formulaire ; l'adresse n'apparaît ni dans le lien de la page ni dans le lien de partage.",
            ]
          : []),
        "Vos données ne sont ni vendues, ni louées, ni communiquées à d'autres entreprises pour leur propre usage.",
      ],
    },
    {
      id: 'transfers',
      title: "Transferts hors de l'Union européenne",
      paragraphs: [
        "Certains de ces prestataires peuvent traiter des données en dehors de l'Union européenne. " +
          "Les garanties prévues dans ce cas sont précisées dans la politique de confidentialité de l'entreprise.",
      ],
    },
    {
      id: 'rights',
      title: 'Vos droits',
      paragraphs: [
        "Vous pouvez demander l'accès à vos données, leur rectification, leur effacement, la limitation de leur traitement ou leur portabilité, " +
          'vous opposer à leur traitement et retirer votre consentement à tout moment.',
        'Si vous estimez, après nous avoir contactés, que vos droits ne sont pas respectés, vous pouvez adresser une réclamation à la CNIL (www.cnil.fr).',
      ],
    },
    {
      id: 'contact',
      title: 'Contact',
      paragraphs: [
        `Pour toute question ou pour exercer vos droits : ${email}${address ? `, ou par courrier à ${legalName}, ${address}` : ''}.`,
      ],
    },
    {
      id: 'trackers',
      title: 'Traceurs',
      paragraphs: [
        "L'estimateur n'utilise aucun traceur publicitaire.",
        analytics
          ? 'La fréquentation est mesurée avec Cloudflare Web Analytics.'
          : "Aucun outil de mesure d'audience n'est installé.",
        'Un dispositif anti-spam (Cloudflare Turnstile) vérifie que le formulaire est envoyé par une personne.',
      ],
    },
  ];

  return sections.map((section) => ({ ...section, title: fr(section.title), paragraphs: section.paragraphs.map(fr) }));
}

/** Long notice as plain text: a title line, its paragraphs, a blank line between sections. */
export function longNoticeText(client: LongNoticeClient, options: NoticeOptions = {}): string {
  return longNotice(client, options)
    .map((section) => [section.title, ...section.paragraphs].join('\n'))
    .join('\n\n');
}
