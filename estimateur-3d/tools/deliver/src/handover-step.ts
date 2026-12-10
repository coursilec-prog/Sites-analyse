/**
 * Step 6: handover. The handover sheet and the legal pages of the client come from the templates of
 * `@e3d/legal`, filled with the configuration and the delivery settings; what neither gives stays
 * « [À COMPLÉTER : …] » and is listed. Plus the integration code for the site of the client, the
 * access to revoke and when, and the guided steps to limit the sending rate.
 */
import { join } from 'node:path';
import { clientTemplateVariables, openFields } from '@e3d/legal';
import { renderTemplate } from '@e3d/legal/templates';
import { loadClient, record } from './client';
import type { LoadedClient } from './client';
import { DeliverError, EXIT } from './context';
import type { Context } from './context';
import { defaultProjectName } from './deploy-step';
import { writeText } from './files';
import { lastEntry } from './journal';
import { frenchDate, frenchTypography, isIsoDate, typographyMarkdown } from './text';

const FIELD_TEXT = {
  recipientChange: "[À COMPLÉTER : procédure de changement du destinataire des demandes, selon l'installation]",
  editorContact: "[À COMPLÉTER : email de contact de l'éditeur]",
  legalForm: '[À COMPLÉTER : forme juridique et, pour une société, capital social]',
  registration: "[À COMPLÉTER : numéro d'immatriculation au registre compétent et ville du greffe ou de la chambre]",
  vat: '[À COMPLÉTER : numéro de TVA intracommunautaire, ou mention de la franchise en base]',
  director: '[À COMPLÉTER : nom du directeur de la publication]',
  mediator: '[À COMPLÉTER : nom et coordonnées du médiateur de la consommation]',
  realEstate: '[À COMPLÉTER : agence immobilière seulement : carte professionnelle, garantie financière et autres mentions propres à la profession]',
  sheetLine: '[À COMPLÉTER : garder cette ligne seulement si une feuille Google Sheets reçoit les demandes]',
  webhookLine: "[À COMPLÉTER : garder cette ligne seulement si un webhook transmet les demandes, et nommer l'outil destinataire]",
} as const;

/** The open fields as the templates write them: French typography, non-breaking space before the colons. */
const FIELD = Object.fromEntries(Object.entries(FIELD_TEXT).map(([key, text]) => [key, frenchTypography(text)])) as { [K in keyof typeof FIELD_TEXT]: string };

/** `2026-12-10` -> `10 décembre 2026` (`1er` for the first day). */
export function longFrenchDate(iso: string): string {
  const date = new Date(`${iso}T12:00:00Z`);
  const text = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(date);
  return text.replace(/^1 /, '1er ');
}

/** Rebuilds the list « Champs à compléter » of the header from the fields still open in the text. */
export function refreshOpenFieldList(text: string): string {
  const [header = '', ...rest] = text.split('\n---\n');
  const body = rest.join('\n---\n');
  const remaining = openFields(body);
  const list = remaining.length > 0 ? remaining.map((field) => `- ${field}`).join('\n') : '- aucun : tous les champs ont été remplis par l’outil de livraison';
  const updated = header.replace(/(\*\*Champs à compléter\*\*\n\n)(?:- .*\n?)+/, `$1${list}\n`);
  return rest.length > 0 ? `${updated}\n---\n${body}` : updated;
}

/** Removes every line that holds a given open field (a line « to keep only if… » that does not apply). */
function dropLinesWith(text: string, field: string): string {
  return text
    .split('\n')
    .filter((line) => !line.includes(field))
    .join('\n');
}

export function integrationGuide(client: LoadedClient): string {
  const { config, settings } = client;
  const url = `https://${config.domain.host}`;
  const snippet = `<div id="estimateur"></div>\n<script src="${url}/embed.js" data-target="#estimateur" async></script>`;
  const wix = `<div id="estimateur"></div>\n<script src="${url}/embed.js" data-target="#estimateur" data-min-height="900" async></script>`;
  const cms = settings.cms;
  const sections: [string, string, string[]][] = [
    ['wordpress', 'WordPress : bloc « HTML personnalisé »', ["Collez le code dans un bloc « HTML personnalisé » de la page, puis publiez. Certains rôles (auteur, contributeur) et certaines extensions de sécurité retirent les balises script à l'enregistrement : vérifiez la page publiée."]],
    ['webflow', 'Webflow : élément « Code Embed »', ['Ajoutez un élément « Code Embed » à la page, collez le code, publiez le site.']],
    ['shopify', 'Shopify : section « Custom Liquid »', ["Dans l'éditeur de thème, ajoutez une section « Custom Liquid » à la page et collez le code."]],
    ['wix', 'Wix et Wix Studio : élément « HTML iFrame »', [
      "Ajoutez l'élément « Intégrer du code > HTML iFrame », choisissez « Code » et collez le code ci-dessous (hauteur minimale plus grande).",
      "Wix sert ce code depuis son propre domaine intermédiaire : ce domaine doit figurer dans les sites autorisés de la config (estimator.embedOrigins), valeur exacte à relever dans la console du navigateur. Donnez à l'élément une hauteur suffisante pour l'étape la plus longue.",
    ]],
  ];
  const parts = [
    `# Intégrer l'estimateur dans le site de ${config.brand.name}`,
    '',
    `Adresse de l'estimateur : ${url}. Sites autorisés à l'intégrer : ${config.domain.embedOrigins.join(', ') || 'aucun (lien direct seulement)'}. Une page d'un autre domaine ne peut pas l'afficher : ajoutez-le d'abord à la config, puis refaites build, contrôle et mise en ligne.`,
    '',
    'Code à coller dans la page (il ajoute une iframe qui prend la hauteur de son contenu) :',
    '',
    '```html',
    snippet,
    '```',
    '',
  ];
  for (const [id, title, notes] of sections) {
    parts.push(`## ${title}${cms === id ? ' (site du client)' : ''}`, '', ...notes.map((note) => `${note}`), '');
    if (id === 'wix') parts.push('```html', wix, '```', '');
  }
  parts.push(
    '## Autre outil, ou script impossible : un lien',
    '',
    '```html',
    `<a href="${url}/" target="_blank" rel="noopener">Estimer mon projet en ligne</a>`,
    '```',
    '',
    cms === 'jimdo' ? 'Jimdo : utilisez ce lien, sur un bouton natif de la plateforme.' : 'Sur un constructeur de site, utilisez le bouton natif de la plateforme avec cette adresse.',
    '',
    "Après l'intégration : ouvrez la page publiée, faites le parcours jusqu'au formulaire, vérifiez dans la console du navigateur qu'aucune erreur « frame-ancestors » n'apparaît.",
    '',
  );
  return typographyMarkdown(parts.join('\n'));
}

export function revocationGuide(client: LoadedClient, removal: string, project: string): string {
  const { config } = client;
  const lines = [
    `# Accès à retirer après la remise (${config.brand.name})`,
    '',
    `À faire par le client le ${frenchDate(removal)} au plus tard, et à confirmer par écrit.`,
    '',
    "1. **Jeton d'API Cloudflare** donné pour la mise en ligne : Mon profil > Jetons d'API > le jeton créé pour l'estimateur > Supprimer. Il donnait accès à tous les projets Pages du compte, pas seulement à celui-ci.",
    "2. **Membre invité**, si un accès au compte Cloudflare a été donné en plus du jeton : Gérer le compte > Membres > retirer l'accès.",
    `3. **Clé ${config.leads.channel === 'brevo' ? 'Brevo' : config.leads.channel === 'resend' ? 'Resend' : 'du service d’envoi'}** : si elle a été montrée ou transmise à quelqu'un pendant l'installation, en créer une nouvelle, la poser dans les secrets du projet ${project}, puis supprimer l'ancienne.`,
    '4. **Secret Turnstile** : même règle que la clé d’envoi s’il a circulé ; sinon rien à faire.',
    '5. **Mots de passe** communiqués pendant l’installation, le cas échéant : les changer.',
    '',
    "Rien d'autre ne reste ouvert : l'éditeur ne garde ni jeton, ni clé, ni copie des demandes. Le dossier de livraison de l'éditeur contient la config et le journal de livraison, sans aucune demande de visiteur.",
    '',
  ];
  return typographyMarkdown(lines.join('\n'));
}

export function rateLimitGuide(client: LoadedClient): string {
  const { settings, config } = client;
  const onCloudflare = (settings.dnsProvider ?? '').toLowerCase() === 'cloudflare';
  const service = config.leads.channel === 'brevo' ? 'Brevo' : config.leads.channel === 'resend' ? 'Resend' : 'votre service d’envoi';
  const lines = ['', '## Limiter les envois abusifs', ''];
  lines.push(
    `Chaque demande passe par une vérification anti-robot (Turnstile) contrôlée par le serveur. Il n'existe pas aujourd'hui de limite de débit dans la fonction elle-même : le nombre d'emails envoyés est borné par le quota de votre compte ${service}. Surveillez ses statistiques d'envoi.`,
    '',
  );
  if (onCloudflare) {
    lines.push(
      `Votre domaine est géré par Cloudflare : vous pouvez ajouter une règle gratuite qui freine les envois en rafale. Elle ne se pose qu'avec votre accord, par vous ou avec un accès que vous donnez pour cela :`,
      '',
      `1. dans le tableau de bord Cloudflare, ouvrez votre domaine, puis Sécurité > WAF > Règles de limitation de débit > Créer une règle ;`,
      '2. condition : « Chemin d’URI » égal à « /api/lead » ;',
      '3. caractéristiques : IP ; au-delà de 3 requêtes en 10 secondes ;',
      '4. action : Bloquer, pendant 10 secondes ; enregistrez ;',
      "5. envoyez une demande de test depuis l'estimateur : elle doit toujours arriver.",
      '',
      "L'offre gratuite ne permet qu'une règle de ce type, sur des périodes de 10 secondes : elle freine les rafales, elle ne fixe pas de plafond par jour.",
      '',
    );
  } else {
    lines.push(
      `Votre domaine n'est pas géré par Cloudflare (DNS chez ${settings.dnsProvider ?? 'un autre hébergeur'}) : la règle de limitation de débit de Cloudflare ne peut pas s'appliquer à l'estimateur sans déplacer la gestion du domaine. En cas d'envois anormaux, prévenez l'éditeur ; en urgence, supprimez la clé API dans votre compte ${service} : l'envoi s'arrête aussitôt (le formulaire affiche alors une erreur), puis créez-en une nouvelle et posez-la dans les secrets du projet quand le calme est revenu.`,
      '',
    );
  }
  return typographyMarkdown(lines.join('\n'));
}

export interface HandoverOptions {
  clientId: string;
  date?: string;
  accessRemoval?: string;
  editorContact?: string;
  project?: string;
  command: string;
}

export interface HandoverResult {
  files: string[];
  openFields: Record<string, string[]>;
}

export function buildHandover(client: LoadedClient, options: { date: string; removal: string; editorContact: string | null; project: string }): Record<string, string> {
  const { config, settings } = client;
  const variables = {
    ...clientTemplateVariables(config),
    documentDate: longFrenchDate(options.date),
    accessRemovalDate: longFrenchDate(options.removal),
  };
  const recipientChange = `dans votre compte Cloudflare, Workers & Pages > projet « ${options.project} » > Paramètres > Variables et secrets : modifiez LEAD_RECIPIENTS (adresses séparées par des virgules, 10 au plus) et enregistrez ; la modification vaut pour le déploiement suivant : relancez le dernier déploiement (Déploiements > menu du dernier déploiement > Réessayer), puis envoyez une demande de test. Libellés des menus à vérifier le jour de la remise`;

  let sheet = renderTemplate('fiche-de-remise', variables).replaceAll(FIELD.recipientChange, recipientChange);
  if (options.editorContact) sheet = sheet.replaceAll(FIELD.editorContact, options.editorContact);
  sheet = refreshOpenFieldList(sheet) + rateLimitGuide(client);

  let notice = renderTemplate('mentions-legales-client', variables);
  const identity = settings.legalIdentity;
  for (const [field, value] of [
    [FIELD.legalForm, identity.legalForm],
    [FIELD.registration, identity.registration],
    [FIELD.vat, identity.vatNumber],
    [FIELD.director, identity.publicationDirector],
    [FIELD.mediator, identity.mediator],
  ] as const) {
    if (value) notice = notice.replaceAll(field, value);
  }
  if ((config.trade as string) !== 'agence-immobiliere') notice = dropLinesWith(notice, FIELD.realEstate).replace(/\n{3,}/g, '\n\n');
  notice = refreshOpenFieldList(notice);

  let privacy = renderTemplate('politique-confidentialite-client', variables);
  privacy = config.leads.sheet ? privacy.replaceAll(` ${FIELD.sheetLine}`, '') : dropLinesWith(privacy, FIELD.sheetLine);
  if (!config.leads.webhook) privacy = dropLinesWith(privacy, FIELD.webhookLine);
  else if (settings.webhookTool) privacy = privacy.replace(`- ${FIELD.webhookLine}`, `- ${settings.webhookTool} : outil qui reçoit une copie de chaque demande par webhook.`);
  privacy = refreshOpenFieldList(privacy.replace(/\n{3,}/g, '\n\n'));

  const documents: Record<string, string> = {
    'fiche-de-remise.md': sheet,
    'mentions-legales.md': notice,
    'politique-de-confidentialite.md': privacy,
    'integration.md': integrationGuide(client),
    'revocation.md': revocationGuide(client, options.removal, options.project),
  };
  // The answers and the procedures put in the templates are written with plain spaces.
  return Object.fromEntries(Object.entries(documents).map(([name, text]) => [name, typographyMarkdown(text)]));
}

/** `pnpm deliver remise --client <id> [--date <AAAA-MM-JJ>] [--retrait-acces <AAAA-MM-JJ>] [--contact-editeur <email>]` */
export async function runHandover(ctx: Context, options: HandoverOptions): Promise<number> {
  const client = loadClient(ctx, options.clientId);
  const { paths, config } = client;
  for (const [name, value] of [
    ['--date', options.date],
    ['--retrait-acces', options.accessRemoval],
  ] as const) {
    if (value !== undefined && !isIsoDate(value)) throw new DeliverError(`${name} : date AAAA-MM-JJ attendue, pas « ${value} ».`);
  }
  const date = options.date ?? client.today;
  const removal = options.accessRemoval ?? date;
  if (removal < date) throw new DeliverError('--retrait-acces : la date de retrait des accès ne peut pas précéder la remise.');
  const contact = options.editorContact?.trim() || ctx.env.E3D_EDITEUR_CONTACT?.trim() || null;
  if (contact && !/^[^\s@<>]+@[^\s@<>]+\.[a-z]{2,}$/i.test(contact)) throw new DeliverError(`Contact de l'éditeur invalide : « ${contact} » (une adresse email).`);
  const deployed = lastEntry(client.journal, 'deploiement', ['ok']);
  const project = options.project ?? (typeof deployed?.data?.project === 'string' ? deployed.data.project : defaultProjectName(config.clientId));
  const documents = buildHandover(client, { date, removal, editorContact: contact, project });

  const open: Record<string, string[]> = {};
  for (const [name, text] of Object.entries(documents)) {
    writeText(join(paths.handover, name), text);
    const fields = openFields(text.split('\n---\n').slice(1).join('\n---\n') || text);
    if (fields.length > 0) open[name] = fields;
  }
  ctx.io.say(`Remise de « ${config.clientId} » préparée dans ${paths.handover} :`);
  for (const name of Object.keys(documents)) ctx.io.say(`  ${name}${open[name] ? ` : ${open[name].length} champ(s) à compléter` : ''}`);
  for (const [name, fields] of Object.entries(open)) for (const field of fields) ctx.io.say(`  à compléter dans ${name} : ${field}`);
  const onlineRecette = lastEntry(client.journal, 'recette', ['ok']);
  const notes: string[] = [];
  if (!deployed) notes.push('mise en ligne pas encore faite (journal)');
  if (onlineRecette?.data?.mode !== 'en-ligne') notes.push('recette en ligne pas encore passée');
  if (client.fictitious.length > 0) notes.push('client fictif');
  if (notes.length > 0) ctx.io.say(`Attention : ${notes.join(' ; ')}. Les documents sont des brouillons à relire, ils portent la mention BROUILLON des modèles.`);
  ctx.io.say(`Accès à retirer le ${frenchDate(removal)} : remise/revocation.md`);
  record(ctx, paths, {
    step: 'remise',
    command: options.command,
    outcome: 'ok',
    summary: `Remise préparée : ${Object.keys(documents).length} documents, ${Object.values(open).reduce((sum, fields) => sum + fields.length, 0)} champ(s) à compléter.`,
    data: { date, accessRemoval: removal, project, documents: Object.keys(documents), openFields: Object.values(open).reduce((sum, fields) => sum + fields.length, 0), notes },
  });
  return EXIT.ok;
}
