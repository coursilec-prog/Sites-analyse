/**
 * Step 1: questionnaire -> `configs/clients/<id>/config.json`, from the template of the trade.
 * Nothing is invented: an answer that is missing leaves the template value (prices, options) or a
 * product default, and the report says so line by line. An answer that the product cannot honour
 * stops the command with the reason.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import {
  TRADE_FAMILY,
  typo,
  validateClientConfig,
  validateField,
  validateTemplate,
} from '@e3d/core';
import type { AcceptanceFile, ClientConfig, PriceEntry, PriceGrid, TradeTemplate } from '@e3d/core';
import { DeliverError, EXIT } from './context';
import type { Context } from './context';
import { PRODUCT_DEFAULTS, TURNSTILE_TEST_SITE_KEYS } from './defaults';
import { readJsonFile, sha256, sha256File, toJson, writeJson, writeText } from './files';
import { appendJournal } from './journal';
import type { ClientPaths } from './paths';
import { clientFolder } from './guard';
import { blankQuestionnaire, readQuestionnaire } from './questionnaire';
import type { Cms, Questionnaire } from './questionnaire';
import { amountHT, frenchDate, markdownTable, masked, parisDate, typographyMarkdown } from './text';

export type Origin = 'réponse' | 'template' | 'défaut du produit' | 'déduit de la réponse' | 'absent';

export interface ReportLine {
  topic: string;
  value: string;
  origin: Origin;
  note?: string;
}

export interface PriceLine {
  key: string;
  value: string;
  origin: 'réponse' | 'template';
  onQuote: boolean;
  source: string;
}

export interface OptionLine {
  id: string;
  label: string;
  offered: boolean;
  origin: 'réponse' | 'template';
}

export interface ConfigReport {
  lines: ReportLine[];
  prices: PriceLine[];
  options: OptionLine[];
  warnings: string[];
}

/** Delivery settings that the client configuration has no field for, kept next to it (`livraison.json`). */
export interface DeliverySettings {
  format: 'e3d-livraison/1';
  clientId: string;
  fictitious: boolean;
  answeredOn: string;
  generatedOn: string;
  /** `LEAD_FROM` of the Function. */
  leadFrom: string;
  senderDomainAuthenticated: boolean | null;
  resendAccountEmail: string | null;
  cms: Cms | null;
  dnsProvider: string | null;
  website: string | null;
  /** Given by the client, not shown by the estimator (no configuration field, no social proof). */
  reviewsUrl: string | null;
  webhookTool: string | null;
  legalIdentity: {
    legalForm: string | null;
    registration: string | null;
    vatNumber: string | null;
    publicationDirector: string | null;
    mediator: string | null;
  };
}

export interface ConfigResult {
  config: ClientConfig;
  quotes: AcceptanceFile | null;
  settings: DeliverySettings;
  /** File name of the logo next to the questionnaire, and the name it gets in `public/`. */
  logo: { file: string; target: string } | null;
  report: ConfigReport;
}

function clean(value: string | null | undefined): string | undefined {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
}

export function loadRepoTemplate(repoRoot: string, trade: string): { template: TradeTemplate; path: string } {
  const path = join(repoRoot, 'configs/templates', `${trade}.json`);
  if (!/^[a-z][a-z-]+$/.test(trade) || !existsSync(path)) {
    throw new DeliverError(`Métier « ${trade} » inconnu : aucun template configs/templates/${trade}.json dans le dépôt.`);
  }
  const checked = validateTemplate(readJsonFile(path, `Template « ${trade} »`));
  if (!checked.ok) {
    throw new DeliverError(`Template « ${trade} » invalide`, EXIT.input, checked.issues.map((issue) => `${issue.path} : ${issue.message}`));
  }
  return { template: checked.value, path };
}

const FICTITIOUS_SIRET = /^0{3} ?0{3} ?0{3} ?0{5}$/;

/** Marks of a made-up client: a deployment for real must refuse them. */
export function fictitiousMarks(config: ClientConfig, settings?: Pick<DeliverySettings, 'fictitious'>): string[] {
  const marks: string[] = [];
  if (settings?.fictitious) marks.push('questionnaire marqué « fictitious »');
  if (FICTITIOUS_SIRET.test(config.legal.siret)) marks.push('SIRET 000 000 000 00000');
  const hosts = [config.domain.host, ...config.domain.embedOrigins.map((origin) => origin.replace(/^https:\/\//, ''))];
  if (hosts.some((host) => /(?:^|\.)(?:example|invalid|test|localhost)$/.test(host))) marks.push('domaine réservé (.example, .invalid, .test)');
  if (/@[^@]*\.(?:example|invalid|test)>?$/.test(config.contact.email) || config.leads.recipients.some((address) => /\.(?:example|invalid|test)$/.test(address))) {
    marks.push('adresse email sur un domaine réservé');
  }
  return marks;
}

/**
 * Pure mapping from the answers to the configuration. Throws a `DeliverError` listing every answer
 * the product cannot honour.
 */
export function questionnaireToConfig(q: Questionnaire, template: TradeTemplate, today: string): ConfigResult {
  const lines: ReportLine[] = [];
  const warnings: string[] = [];
  const stops: string[] = [];
  const line = (topic: string, value: string, origin: Origin, note?: string): void => {
    lines.push(note ? { topic, value, origin, note } : { topic, value, origin });
  };

  if (q.trade !== template.id) stops.push(`Le questionnaire est pour « ${q.trade} », le template est « ${template.id} ».`);
  if (q.vat.regime === 'franchise') {
    stops.push("TVA : franchise en base. Le moteur affiche des prix TTC avec un taux de 5,5, 10 ou 20 % par ligne ; il n'a pas de taux nul ni la mention de l'article 293 B du CGI. À traiter avant toute livraison.");
  }

  // Identity and contact.
  const name = typo(q.company.name.trim());
  const legalName = typo(q.company.legalName.trim());
  line('Nom commercial', name, 'réponse');
  line('Raison sociale', legalName, 'réponse');
  line('SIRET', q.company.siret.trim(), 'réponse');
  const contact: ClientConfig['contact'] = { email: q.company.email.trim() };
  const phone = clean(q.company.phone);
  const address = clean(q.company.address);
  const whatsapp = clean(q.company.whatsapp);
  if (phone) contact.phone = phone;
  if (address) contact.address = address;
  if (whatsapp) contact.whatsapp = whatsapp;
  line('Email de contact (public)', contact.email, 'réponse');
  line('Téléphone', phone ?? '', phone ? 'réponse' : 'absent', phone ? undefined : "pas de bouton d'appel ; « à compléter » dans les mentions légales");
  line('Adresse du siège', address ?? '', address ? 'réponse' : 'absent', address ? undefined : '« à compléter » dans les mentions légales');
  line('WhatsApp', whatsapp ?? '', whatsapp ? 'réponse' : 'absent');

  const legal: ClientConfig['legal'] = {
    siret: q.company.siret.trim(),
    legalNoticeUrl: q.legalPages.legalNoticeUrl.trim(),
    privacyPolicyUrl: q.legalPages.privacyPolicyUrl.trim(),
    retentionMonths: q.retentionMonths ?? PRODUCT_DEFAULTS.retentionMonths,
  };
  line('Mentions légales', legal.legalNoticeUrl, 'réponse');
  line('Politique de confidentialité', legal.privacyPolicyUrl, 'réponse');
  line(
    'Durée de conservation des demandes',
    `${legal.retentionMonths} mois`,
    q.retentionMonths ? 'réponse' : 'défaut du produit',
    q.retentionMonths ? undefined : 'à confirmer par le client, responsable de traitement',
  );
  if (q.insurance) {
    const insurance: NonNullable<ClientConfig['legal']['insurance']> = { insurer: typo(q.insurance.insurer.trim()) };
    const policy = clean(q.insurance.policy);
    const area = clean(q.insurance.area);
    if (policy) insurance.policy = policy;
    if (area) insurance.area = typo(area);
    legal.insurance = insurance;
    line('Assurance décennale', [insurance.insurer, policy, area].filter(Boolean).join(', '), 'réponse');
  } else {
    line('Assurance décennale', '', 'absent', '« à compléter » dans les mentions légales');
  }
  if (q.rge) {
    const until = clean(q.rge.validUntil);
    if (until && until < today) stops.push(`Qualification RGE expirée le ${frenchDate(until)} : elle ne peut pas être affichée. Demandez l'attestation en cours ou retirez « rge ».`);
    legal.rge = { domains: q.rge.domains.map((domain) => typo(domain.trim())), ...(until ? { validUntil: until } : {}) };
    line('Qualification RGE', `${legal.rge.domains.join(', ')}${until ? ` (jusqu'au ${frenchDate(until)})` : ''}`, 'réponse', 'à vérifier sur l’attestation');
    if (!until) warnings.push("RGE sans date de validité : demandez l'attestation pour la dater.");
  } else {
    line('Qualification RGE', '', 'absent');
  }
  const labels = (q.labels ?? []).map((label) => typo(label.trim())).filter(Boolean);
  if (labels.length > 0) {
    legal.labels = labels;
    line('Labels', labels.join(', '), 'réponse', 'seulement les labels réellement détenus : à vérifier sur pièce');
  } else {
    line('Labels', '', 'absent');
  }
  const reviewsUrl = clean(q.reviewsUrl) ?? null;
  line(
    'Lien des avis',
    reviewsUrl ?? '',
    reviewsUrl ? 'réponse' : 'absent',
    reviewsUrl ? "noté dans livraison.json ; l'estimateur n'affiche aucun avis (aucun champ de config, aucune preuve sociale)" : undefined,
  );

  // Brand.
  const colors = q.brand?.colors;
  const brandColors: ClientConfig['brand']['colors'] = {
    primary: clean(colors?.primary) ?? PRODUCT_DEFAULTS.colors.primary,
    accent: clean(colors?.accent) ?? PRODUCT_DEFAULTS.colors.accent,
    bg: clean(colors?.background) ?? PRODUCT_DEFAULTS.colors.bg,
    ink: clean(colors?.text) ?? PRODUCT_DEFAULTS.colors.ink,
  };
  for (const [key, label, answered] of [
    ['primary', 'Couleur principale', clean(colors?.primary)],
    ['accent', "Couleur d'accent", clean(colors?.accent)],
    ['bg', 'Couleur de fond', clean(colors?.background)],
    ['ink', 'Couleur du texte', clean(colors?.text)],
  ] as const) {
    line(label, brandColors[key] ?? '', answered ? 'réponse' : 'défaut du produit', answered ? 'le contraste est vérifié et ajusté au build' : undefined);
  }
  const brand: ClientConfig['brand'] = {
    name,
    legalName,
    colors: brandColors,
    poweredBy: q.brand?.poweredBy ?? PRODUCT_DEFAULTS.poweredBy,
  };
  line('Mention discrète de l’éditeur', brand.poweredBy ? 'oui' : 'non', q.brand?.poweredBy === undefined || q.brand?.poweredBy === null ? 'défaut du produit' : 'réponse');
  let logo: ConfigResult['logo'] = null;
  if (q.brand?.logo) {
    const file = q.brand.logo.file.trim();
    const target = `logo${extname(file).toLowerCase().replace('.jpeg', '.jpg')}`;
    logo = { file, target };
    brand.logo = { src: `/${target}`, alt: typo(clean(q.brand.logo.alt) ?? name) };
    line('Logo', `${file} -> public/${target}`, 'réponse');
  } else {
    line('Logo', '', 'absent', 'le nom de l’entreprise s’affiche en texte');
  }
  const fonts = { display: clean(q.brand?.fonts?.display), ui: clean(q.brand?.fonts?.ui) };
  if (fonts.display || fonts.ui) {
    brand.fonts = { ...(fonts.display ? { display: fonts.display } : {}), ...(fonts.ui ? { ui: fonts.ui } : {}) };
    line('Polices', [fonts.display, fonts.ui].filter(Boolean).join(', '), 'réponse', 'polices système seulement : aucun fichier de police n’est chargé');
  } else {
    line('Polices', 'polices système', 'défaut du produit');
  }

  // Prices: the client grid overrides the template line by line, in HT.
  const grid: PriceGrid = {};
  const prices: PriceLine[] = [];
  const answers = q.prices?.items ?? {};
  const sourceLabel = clean(q.prices?.source) ?? "Grille communiquée par l'entreprise";
  const sourceDate = clean(q.prices?.validFrom) ?? q.answeredOn;
  for (const [key, entry] of Object.entries(template.defaultGrid)) {
    const answer = answers[key];
    const answered = answer && (answer.onQuote === true || (answer.valueHT !== undefined && answer.valueHT !== null));
    if (answer && answered) {
      const note = clean(answer.note);
      const onQuote = answer.onQuote === true;
      const value: PriceEntry['value'] = onQuote ? 0 : (answer.valueHT as PriceEntry['value']);
      const label = typo(`${sourceLabel}, questionnaire du ${frenchDate(q.answeredOn)} : ${onQuote ? 'poste sur devis selon l’entreprise' : 'prix HT communiqué par l’entreprise'}${note ? ` (${note})` : ''}`);
      grid[key] = { value, unit: entry.unit, source: { label, date: sourceDate }, calibrated: false };
      prices.push({ key, value: onQuote ? 'sur devis' : amountHT(value, entry.unit), origin: 'réponse', onQuote, source: label });
    } else {
      const uncosted = entry.value === 0;
      prices.push({
        key,
        value: uncosted ? 'sur devis' : amountHT(entry.value, entry.unit),
        origin: 'template',
        onQuote: uncosted,
        source: `${entry.source.label} (${frenchDate(entry.source.date)})`,
      });
    }
  }
  const answeredPrices = prices.filter((price) => price.origin === 'réponse').length;
  if (answeredPrices === 0) warnings.push('Aucun prix de l’entreprise : toute la grille reste aux prix de marché du template, non calibrés.');
  const marketKept = prices.filter((price) => price.origin === 'template' && !price.onQuote).length;
  if (answeredPrices > 0 && marketKept > 0) warnings.push(`${marketKept} poste(s) restent au prix de marché du template, non calibré : à faire confirmer par l’entreprise.`);

  // Options: offered or not, relabelled or not.
  const options: ClientConfig['options'] = [];
  const optionLines: OptionLine[] = [];
  for (const field of Object.values(template.fields)) {
    for (const option of field.options ?? []) {
      const id = `${field.id}.${option.id}`;
      const answer = q.options?.[id];
      const label = clean(answer?.label);
      if (answer && (answer.offered === true || answer.offered === false)) {
        if (answer.offered === false || label) options.push({ id, enabled: answer.offered, ...(label ? { label: typo(label) } : {}) });
        optionLines.push({ id, label: label ? typo(label) : option.label, offered: answer.offered, origin: 'réponse' });
      } else {
        if (label) options.push({ id, enabled: true, label: typo(label) });
        optionLines.push({ id, label: label ? typo(label) : option.label, offered: true, origin: 'template' });
      }
    }
    if (field.options && field.options.length > 0 && field.required) {
      const remaining = field.options.filter((option) => !options.some((entry) => entry.id === `${field.id}.${option.id}` && !entry.enabled));
      if (remaining.length === 0) stops.push(`Champ « ${field.label} » : toutes ses options seraient retirées, le visiteur ne pourrait plus répondre.`);
    }
  }
  const unanswered = optionLines.filter((option) => option.origin === 'template').length;
  if (unanswered > 0) warnings.push(`${unanswered} option(s) sans réponse : proposées comme dans le template.`);

  // Zones.
  const coefficients = q.zones.coefficients ?? {};
  const regions: ClientConfig['regions'] = {
    mode: q.zones.mode ?? PRODUCT_DEFAULTS.regionsMode,
    coefficients,
    serviceArea: q.zones.serviceArea.map((code) => code.trim()),
    outOfArea: q.zones.outOfArea ?? PRODUCT_DEFAULTS.outOfArea,
  };
  line("Zone d'intervention", regions.serviceArea.join(', '), 'réponse');
  line(
    'Coefficients régionaux',
    Object.entries(coefficients).map(([code, value]) => `${code} : ${value}`).join(', '),
    Object.keys(coefficients).length > 0 ? 'réponse' : 'absent',
    Object.keys(coefficients).length > 0 ? undefined : 'prix identiques dans tous les départements',
  );
  line('Mode régional', regions.mode, q.zones.mode ? 'réponse' : 'défaut du produit');
  line('Hors zone', regions.outOfArea === 'flag-lead' ? 'demande acceptée et signalée' : 'message seulement', q.zones.outOfArea ? 'réponse' : 'défaut du produit');

  const range = q.range ?? PRODUCT_DEFAULTS.range;
  line('Fourchette autour du prix calculé', `${Math.round(range.low * 100)} % / +${Math.round(range.high * 100)} %`, q.range ? 'réponse' : 'défaut du produit');

  const flags: ClientConfig['flags'] = {
    franceRenov: TRADE_FAMILY[template.id] === 'energie',
    credit: q.credit
      ? {
          mode: q.credit.mode,
          ...(q.credit.taeg !== undefined && q.credit.taeg !== null ? { taeg: q.credit.taeg } : {}),
          ...(q.credit.months ? { months: q.credit.months } : {}),
          ...(clean(q.credit.lender) ? { lender: clean(q.credit.lender) as string } : {}),
        }
      : { mode: 'none' },
    phoneOptIn: q.display?.phoneOptIn ?? PRODUCT_DEFAULTS.phoneOptIn,
    newsletterOptIn: q.display?.newsletterOptIn ?? PRODUCT_DEFAULTS.newsletterOptIn,
    showPriceBeforeContact: q.display?.showPriceBeforeContact ?? PRODUCT_DEFAULTS.showPriceBeforeContact,
    hidePrice: q.display?.hidePrice ?? PRODUCT_DEFAULTS.hidePrice,
  };
  const flagOrigin = (value: boolean | null | undefined): Origin => (value === undefined || value === null ? 'défaut du produit' : 'réponse');
  line('Prix affiché avant le formulaire', flags.showPriceBeforeContact ? 'oui' : 'non', flagOrigin(q.display?.showPriceBeforeContact));
  line('Prix masqué', flags.hidePrice ? 'oui' : 'non', flagOrigin(q.display?.hidePrice));
  line('Case « accord pour être appelé »', flags.phoneOptIn ? 'oui' : 'non', flagOrigin(q.display?.phoneOptIn));
  line('Case newsletter', flags.newsletterOptIn ? 'oui' : 'non', flagOrigin(q.display?.newsletterOptIn));
  line('Crédit', flags.credit.mode, q.credit ? 'réponse' : 'défaut du produit');
  if (flags.hidePrice) warnings.push('Prix masqué : l’estimateur ne montre aucune fourchette (réservé en principe aux cuisinistes).');

  // Leads.
  const channel = q.leads.channel ?? PRODUCT_DEFAULTS.channel;
  const recipients = q.leads.recipients.map((recipient) => recipient.trim());
  const leads: ClientConfig['leads'] = {
    recipients,
    channel,
    confirmationToProspect: q.leads.confirmationToProspect ?? PRODUCT_DEFAULTS.confirmationToProspect,
  };
  const webhookUrl = clean(q.leads.webhook?.url);
  const sheetUrl = clean(q.leads.sheet?.url);
  if (webhookUrl) leads.webhook = { url: webhookUrl };
  if (sheetUrl) leads.sheet = { url: sheetUrl };
  line('Destinataires des demandes', `${recipients.length} adresse(s)`, 'réponse', 'jamais envoyées au navigateur');
  line('Canal d’envoi', channel, q.leads.channel ? 'réponse' : 'défaut du produit');
  line('Expéditeur (LEAD_FROM)', q.leads.sender.trim(), 'réponse', 'à valider dans le service d’envoi');
  line(
    'Confirmation au visiteur',
    leads.confirmationToProspect ? 'oui' : 'non',
    flagOrigin(q.leads.confirmationToProspect),
    leads.confirmationToProspect
      ? "email à l'adresse saisie (non vérifiée) : référence, résumé du projet, fourchette, lien, nom et téléphone de l'entreprise"
      : 'aucun email au visiteur',
  );
  if (leads.confirmationToProspect) {
    warnings.push("Confirmation au visiteur activée : chaque demande envoie un email à l'adresse saisie, qui n'est pas vérifiée (un tiers peut la recevoir) et compte dans le quota d'envoi. À garder seulement si l'entreprise le demande explicitement.");
  }
  line('Webhook', webhookUrl ? masked(webhookUrl) : '', webhookUrl ? 'réponse' : 'absent');
  line('Google Sheet', sheetUrl ? masked(sheetUrl) : '', sheetUrl ? 'réponse' : 'absent', sheetUrl ? 'adresse traitée comme un secret (SHEET_URL)' : undefined);
  const authenticated = q.leads.senderDomainAuthenticated ?? null;
  if (channel === 'cf-email') {
    const dns = clean(q.estimator.dnsProvider)?.toLowerCase();
    if (dns !== 'cloudflare') {
      stops.push("Canal « cf-email » : l'envoi d'email par Cloudflare exige que le DNS du domaine soit chez Cloudflare, ce qui n'est pas le cas (estimator.dnsProvider). Choisissez « brevo ».");
    } else {
      warnings.push('Canal « cf-email » : hors standard, jamais essayé sur un vrai compte (voir packages/lead/README.md). Brevo reste le canal par défaut.');
    }
  }
  if (channel === 'brevo' && authenticated !== true) {
    warnings.push(`Brevo sans domaine authentifié : l'envoi part, mais Brevo réécrit l'adresse d'expéditeur (${q.leads.sender.trim()}). Authentifiez le domaine (DKIM, DMARC) pour la garder.`);
  }
  if (channel === 'resend' && authenticated !== true) {
    const account = clean(q.leads.resendAccountEmail)?.toLowerCase();
    if (!account || recipients.some((recipient) => recipient.toLowerCase() !== account)) {
      stops.push("Resend sans domaine vérifié n'envoie qu'à l'adresse du compte Resend : chaque destinataire doit être cette adresse (leads.resendAccountEmail), ou le domaine doit être vérifié (leads.senderDomainAuthenticated: true).");
    } else {
      warnings.push("Resend sans domaine vérifié : seule l'adresse du compte reçoit les demandes. Vérifiez le domaine avant d'ajouter un destinataire.");
    }
  }

  // Domain and integration.
  const host = q.estimator.host.trim().toLowerCase();
  if (host.split('.').length < 3) {
    stops.push(`Domaine « ${host} » : un domaine apex exige la zone DNS chez Cloudflare. Utilisez un sous-domaine (estimation.${host}).`);
  }
  const websiteHost = clean(q.company.website) ? new URL(clean(q.company.website) as string).host : null;
  if (websiteHost && (host === websiteHost || host === websiteHost.replace(/^www\./, ''))) {
    stops.push(`estimator.host « ${host} » est l'adresse du site de l'entreprise : l'estimateur est servi sur son propre sous-domaine (estimation.${websiteHost.replace(/^www\./, '')}), déclaré dans Pages et dans le widget Turnstile.`);
  }
  if (host.endsWith('.pages.dev')) {
    warnings.push(`estimator.host en .pages.dev : l'estimateur resterait sur l'adresse de Cloudflare. Le nom d'hôte doit être celui qui sert réellement l'estimateur, et le même que dans le widget Turnstile.`);
  }
  let embedOrigins = (q.estimator.embedOrigins ?? []).map((origin) => origin.trim().toLowerCase().replace(/\/$/, ''));
  let embedOrigin: Origin = embedOrigins.length > 0 ? 'réponse' : 'absent';
  const website = clean(q.company.website);
  if (embedOrigins.length === 0 && website) {
    embedOrigins = [new URL(website).origin];
    embedOrigin = 'déduit de la réponse';
  }
  if (embedOrigins.some((origin) => new URL(origin.replace('*.', 'wildcard.')).host === host)) {
    stops.push('estimator.embedOrigins ne doit pas contenir l’adresse de l’estimateur lui-même.');
  }
  line('Adresse de l’estimateur', `https://${host}`, 'réponse');
  line(
    'Sites autorisés à intégrer l’estimateur',
    embedOrigins.join(', '),
    embedOrigin,
    embedOrigin === 'déduit de la réponse' ? `origine de company.website ; ajoutez les autres variantes (avec ou sans www) si besoin` : embedOrigin === 'absent' ? 'intégration en iframe impossible ; lien direct seulement' : undefined,
  );
  const cms = q.estimator.cms ?? null;
  line('CMS du site', cms ?? '', cms ? 'réponse' : 'absent');
  if (cms === 'wix' && !embedOrigins.some((origin) => origin.includes('*.'))) {
    warnings.push('Wix : l’élément HTML de Wix ajoute un cadre intermédiaire servi depuis un autre domaine (par exemple https://*.filesusr.com) : à relever par test et à ajouter à estimator.embedOrigins.');
  }
  if (cms === 'jimdo') warnings.push('Jimdo : intégration par simple lien vers le sous-domaine.');

  // Anti-robot widget.
  const siteKey = clean(q.turnstileSiteKey);
  if (siteKey && TURNSTILE_TEST_SITE_KEYS.includes(siteKey) && !q.clientId.startsWith('demo-')) {
    stops.push('turnstileSiteKey : clé de test publiée par Cloudflare (elle accepte tout le monde), refusée pour un client.');
  }
  line(
    'Clé de site Turnstile',
    siteKey ?? '',
    siteKey ? 'réponse' : 'absent',
    siteKey ? undefined : 'à créer dans le compte Cloudflare du client (widget Turnstile, nom d’hôte de l’estimateur) ; obligatoire pour le build',
  );
  if (!siteKey) warnings.push('Pas de clé de site Turnstile : le build s’arrêtera tant qu’elle manque.');
  const analytics = q.analytics ?? PRODUCT_DEFAULTS.analytics;
  line('Mesure d’audience', analytics, q.analytics ? 'réponse' : 'défaut du produit', analytics === 'none' ? 'aucun traceur, pas de bandeau cookies' : 'Cloudflare Web Analytics, déclaré dans la politique de contenu');

  const booking = q.booking ? { url: q.booking.url.trim(), provider: q.booking.provider } : undefined;
  line('Prise de rendez-vous', booking?.url ?? '', booking ? 'réponse' : 'absent');

  const config: ClientConfig = {
    schemaVersion: 2,
    clientId: q.clientId,
    trade: template.id,
    templateVersion: template.version,
    brand,
    contact,
    ...(booking ? { booking } : {}),
    legal,
    flags,
    grid,
    options,
    regions,
    range: { low: range.low, high: range.high },
    leads,
    domain: { host, embedOrigins },
    ...(siteKey ? { turnstile: { siteKey } } : {}),
    analytics,
    dates: { gridValidFrom: sourceDate, reviewedAt: today },
  };

  const checked = validateClientConfig(config, { template, today });
  if (!checked.ok) {
    for (const issue of checked.issues.filter((item) => item.severity === 'error')) stops.push(`${issue.path} : ${issue.message}`);
  } else {
    for (const issue of checked.warnings) warnings.push(`${issue.path} : ${issue.message}`);
  }

  // Acceptance quotes: anonymised inputs and totals, checked against the template fields.
  let quotes: AcceptanceFile | null = null;
  const items = q.quotes?.items ?? [];
  if (items.length > 0) {
    for (const quote of items) {
      for (const [fieldId, value] of Object.entries(quote.input)) {
        const field = template.fields[fieldId];
        const reason = field ? validateField(field, value, config) : null;
        if (reason) stops.push(`Devis « ${quote.id} », champ « ${fieldId} » : ${reason}`);
      }
    }
    quotes = {
      synthetic: q.quotes?.synthetic === true,
      note: q.quotes?.synthetic ? 'Jeu fabriqué : ne vaut pas calibrage.' : `Devis anonymisés fournis par l'entreprise (questionnaire du ${frenchDate(q.answeredOn)}).`,
      quotes: items.map((quote) => ({
        id: quote.id,
        ...(clean(quote.label) ? { label: typo(clean(quote.label) as string) } : {}),
        ...(quote.date ? { date: quote.date } : {}),
        input: quote.input,
        totalTTC: quote.totalTTC,
      })),
    };
    line('Devis pour le banc d’acceptation', `${items.length}${q.quotes?.synthetic ? ' (fabriqués)' : ''}`, 'réponse');
  } else {
    line('Devis pour le banc d’acceptation', '', 'absent', '3 devis réels récents sont attendus avant le build');
    warnings.push("Aucun devis : le banc d'acceptation s'arrêtera (3 devis réels attendus).");
  }

  if (stops.length > 0) {
    throw new DeliverError(`Questionnaire « ${q.clientId} » : ${stops.length} point(s) bloquent la config.`, EXIT.input, stops);
  }

  const settings: DeliverySettings = {
    format: 'e3d-livraison/1',
    clientId: q.clientId,
    fictitious: q.fictitious === true,
    answeredOn: q.answeredOn,
    generatedOn: today,
    leadFrom: q.leads.sender.trim(),
    senderDomainAuthenticated: authenticated,
    resendAccountEmail: clean(q.leads.resendAccountEmail) ?? null,
    cms,
    dnsProvider: clean(q.estimator.dnsProvider) ?? null,
    website: website ?? null,
    reviewsUrl,
    webhookTool: clean(q.leads.webhook?.tool) ?? null,
    legalIdentity: {
      legalForm: clean(q.company.legalForm) ?? null,
      registration: clean(q.company.registration) ?? null,
      vatNumber: clean(q.company.vatNumber) ?? null,
      publicationDirector: clean(q.company.publicationDirector) ?? null,
      mediator: clean(q.company.mediator) ?? null,
    },
  };
  const marks = fictitiousMarks(config, settings);
  if (marks.length > 0) warnings.unshift(`Client fictif (${marks.join(', ')}) : la chaîne se déroule, le déploiement réel sera refusé.`);

  return { config, quotes, settings, logo, report: { lines, prices, options: optionLines, warnings } };
}

/** Refuses an SVG logo that could run code or call another site: it is served by the estimator itself. */
export function checkLogo(path: string): void {
  if (!existsSync(path) || !statSync(path).isFile()) throw new DeliverError(`Logo introuvable : ${path}`);
  const size = statSync(path).size;
  if (size > 300 * 1024) throw new DeliverError(`Logo trop lourd (${Math.round(size / 1024)} Ko) : 300 Ko au plus, il est chargé avec la page.`);
  if (extname(path).toLowerCase() === '.svg') {
    const text = readFileSync(path, 'utf8');
    if (/<script|<foreignObject|\son[a-z]+\s*=|javascript:|(?:href|src)\s*=\s*["']\s*(?:https?:)?\/\//i.test(text)) {
      throw new DeliverError('Logo SVG refusé : script, gestionnaire d’événement ou ressource externe. Fournissez un SVG simple ou un PNG.');
    }
  }
}

export function renderConfigReport(result: ConfigResult, meta: { templateSha: string; questionnaireSha: string; templateVersion: string }): string {
  const { report, config } = result;
  const parts: string[] = [];
  parts.push(`# Configuration de « ${config.brand.name} » (${config.clientId})`, '');
  parts.push(`Générée le ${frenchDate(config.dates.reviewedAt)} depuis le questionnaire du ${frenchDate(result.settings.answeredOn)} et le template « ${config.trade} » ${meta.templateVersion}.`);
  parts.push(`Empreintes : questionnaire ${meta.questionnaireSha.slice(0, 12)}, template ${meta.templateSha.slice(0, 12)}.`, '');
  if (report.warnings.length > 0) {
    parts.push('## Points d’attention', '', ...report.warnings.map((warning) => `- ${warning}`), '');
  }
  parts.push('## Réglages', '');
  parts.push(markdownTable(['Réglage', 'Valeur', 'Origine', 'Note'], report.lines.map((item) => [item.topic, item.value, item.origin, item.note ?? ''])), '');
  parts.push('## Grille de prix (HT)', '');
  parts.push(`${report.prices.filter((price) => price.origin === 'réponse').length} poste(s) donnés par l'entreprise, ${report.prices.filter((price) => price.origin === 'template').length} poste(s) laissés au template. Un poste à 0 s'affiche « sur devis ».`, '');
  parts.push(markdownTable(['Poste', 'Valeur', 'Origine', 'Source'], report.prices.map((price) => [price.key, price.value, price.origin, price.source])), '');
  parts.push('## Options', '');
  parts.push(markdownTable(['Option', 'Libellé', 'Proposée', 'Origine'], report.options.map((option) => [option.id, option.label, option.offered ? 'oui' : 'non', option.origin])), '');
  return typographyMarkdown(`${parts.join('\n')}\n`);
}

export interface ConfigOptions {
  clientId: string;
  /** Questionnaire to read instead of `<client>/questionnaire.json`. */
  questionnaire?: string;
}

/** `pnpm deliver config --client <id>` */
export async function runConfig(ctx: Context, options: ConfigOptions): Promise<number> {
  const { clientId } = options;
  const paths = clientFolder(ctx, clientId);
  const questionnairePath = options.questionnaire ? resolve(ctx.cwd, options.questionnaire) : paths.questionnaire;
  const raw = readJsonFile(questionnairePath, 'Questionnaire');
  const trade = typeof raw === 'object' && raw !== null ? (raw as { trade?: unknown }).trade : undefined;
  if (typeof trade !== 'string') throw new DeliverError('Questionnaire : réponse manquante : questionnaire.trade (métier).');
  const { template, path: templatePath } = loadRepoTemplate(ctx.repoRoot, trade);
  const read = readQuestionnaire(raw, template);
  if (!read.ok) {
    const details = [...read.missing.map((path) => `réponse manquante : ${path}`), ...read.invalid.map((issue) => `réponse invalide : ${issue}`)];
    throw new DeliverError(`Questionnaire incomplet ou invalide (${questionnairePath}) : ${read.missing.length} réponse(s) manquante(s), ${read.invalid.length} invalide(s).`, EXIT.input, details);
  }
  const q = read.value;
  if (q.clientId !== clientId) throw new DeliverError(`Le questionnaire est celui de « ${q.clientId} », pas de « ${clientId} ».`);
  const today = parisDate(ctx.now());
  const result = questionnaireToConfig(q, template, today);
  if (result.logo) checkLogo(join(dirname(questionnairePath), result.logo.file));

  // The configuration root is rebuilt from scratch: nothing stale survives a new questionnaire.
  rmSync(join(paths.configRoot, 'configs'), { recursive: true, force: true });
  writeJson(paths.config, result.config);
  if (result.quotes) writeJson(paths.quotes, result.quotes);
  if (result.logo) {
    mkdirSync(paths.publicDir, { recursive: true });
    copyFileSync(join(dirname(questionnairePath), result.logo.file), join(paths.publicDir, result.logo.target));
  }
  mkdirSync(paths.templatesDir, { recursive: true });
  copyFileSync(templatePath, join(paths.templatesDir, basename(templatePath)));
  writeJson(paths.settings, result.settings);
  const meta = { templateSha: sha256File(templatePath), questionnaireSha: sha256File(questionnairePath), templateVersion: template.version };
  const reportPath = join(paths.reports, 'config.md');
  writeText(reportPath, renderConfigReport(result, meta));

  const fromClient = result.report.prices.filter((price) => price.origin === 'réponse').length;
  ctx.io.say(`Config de « ${clientId} » écrite : ${paths.config}`);
  ctx.io.say(`Template « ${template.id} » ${template.version}, ${fromClient} prix de l'entreprise, ${result.report.prices.length - fromClient} laissés au template, ${result.quotes?.quotes.length ?? 0} devis.`);
  for (const warning of result.report.warnings) ctx.io.say(`  attention : ${warning}`);
  ctx.io.say(`Compte rendu : ${reportPath}`);
  appendJournal(paths, {
    at: ctx.now().toISOString(),
    step: 'config',
    command: `pnpm deliver config --client ${clientId}${options.questionnaire ? ` --questionnaire ${options.questionnaire}` : ''}`,
    outcome: 'ok',
    summary: `Config générée : ${fromClient} prix de l'entreprise, ${result.report.prices.length - fromClient} du template, ${result.report.warnings.length} point(s) d'attention.`,
    ...(ctx.env.E3D_OPERATEUR ? { operator: ctx.env.E3D_OPERATEUR } : {}),
    data: {
      trade: template.id,
      templateVersion: template.version,
      configSha256: sha256(toJson(result.config)),
      questionnaireSha256: meta.questionnaireSha,
      warnings: result.report.warnings.length,
      fictitious: result.settings.fictitious,
    },
  });
  return EXIT.ok;
}

export interface QuestionnaireOptions {
  clientId: string;
  trade: string;
  force: boolean;
  command: string;
}

/** `pnpm deliver questionnaire --client <id> --metier <métier>`: a blank questionnaire to fill. */
export async function runQuestionnaire(ctx: Context, options: QuestionnaireOptions): Promise<number> {
  const { clientId } = options;
  const paths = clientFolder(ctx, clientId);
  const { template } = loadRepoTemplate(ctx.repoRoot, options.trade);
  if (existsSync(paths.questionnaire) && !options.force) {
    throw new DeliverError(`Un questionnaire existe déjà : ${paths.questionnaire}. Rien n'est écrasé ; ajoutez --force pour repartir d'un questionnaire vierge.`);
  }
  const today = parisDate(ctx.now());
  writeJson(paths.questionnaire, blankQuestionnaire(template, clientId, today));
  ctx.io.say(`Questionnaire vierge du métier « ${template.id} » écrit : ${paths.questionnaire}`);
  ctx.io.say(`${Object.keys(template.defaultGrid).length} postes de prix, avec la valeur du template en référence. Une réponse laissée à null garde la valeur du template et le compte rendu le signale.`);
  ctx.io.say(`Exemple rempli (client fictif) : tools/deliver/examples/questionnaire.example.json. Ensuite : pnpm deliver config --client ${clientId}`);
  appendJournal(paths, {
    at: ctx.now().toISOString(),
    step: 'questionnaire',
    command: options.command,
    outcome: 'ok',
    summary: `Questionnaire vierge écrit (métier ${template.id}, template ${template.version}).`,
    ...(ctx.env.E3D_OPERATEUR ? { operator: ctx.env.E3D_OPERATEUR } : {}),
    data: { trade: template.id, templateVersion: template.version },
  });
  return EXIT.ok;
}
