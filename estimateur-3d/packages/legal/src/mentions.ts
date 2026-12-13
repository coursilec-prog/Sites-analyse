/**
 * Mentions and banners displayed by the estimator.
 *
 * The French texts marked "brief, exact" are copied word for word from the brief
 * (section "packages/legal"); only the typography is normalised (non-breaking spaces).
 * Nothing here is legal advice: every text must be reviewed by a lawyer before a real launch.
 *
 * Status of the checks made on 10/12/2026:
 * - France Rénov' banner: text and URL read in the "arrêté du 07/07/2026" (NOR ECOC2611290A) as
 *   reproduced by INERIS, https://aida.ineris.fr/reglementation/arrete-070726-relatif-a-linformation-lexistence-role-service-public-performance
 *   (Légifrance itself could not be reached). See the note on `franceRenovBanner`.
 * - Credit warning: wording and date (20/11/2026) only seen on secondary sources ; not rechecked on a primary source.
 * - Every other text: taken from the brief, not rechecked.
 */
import type { ClientConfig, CreditMode, ISODate, LegalFlag, TradeTemplate } from '@e3d/core';
import { LegalConfigError, formatDateFr, requireText } from './errors';
import { shortNotice } from './notice';
import { NBSP, frenchTypography as fr } from './typography';

export { assertNoForbiddenWording } from './forbidden';

// ---------------------------------------------------------------------------
// Exact texts
// ---------------------------------------------------------------------------

/** Only title allowed for the generated PDF (never "Devis"). */
export const PDF_TITLE = 'Estimation budgétaire';

/** Brief, exact. Shown for every trade. `companyName` is the name the visitor knows. */
export function estimationMention(companyName: string): string {
  const company = requireText(companyName, 'company name for the estimation mention');
  return fr(
    'Estimation indicative et non contractuelle, établie à partir des informations saisies. ' +
      'Ni une offre, ni un devis : le prix définitif sera fixé par un devis détaillé après visite technique. ' +
      `Seul un devis écrit et signé engage ${company}.`,
  );
}

/** Brief, exact. No final full stop. */
export const FRANCE_RENOV_TEXT =
  'Avant de vous engager, le service public vous informe gratuitement pour préparer et sécuriser votre projet';

/** Site address that ends the official message (annex I of the arrêté du 07/07/2026). */
export const FRANCE_RENOV_SITE = 'www.france-renov.gouv.fr';

/**
 * Text of the banner: the brief sentence followed by the official ending.
 * Gap with the brief, which stops at "votre projet": the official message ends with the site address.
 */
export const FRANCE_RENOV_BANNER_TEXT = fr(`${FRANCE_RENOV_TEXT} : ${FRANCE_RENOV_SITE}`);

/** Brief, exact, and identical to the address given by the arrêté for online media. */
export const FRANCE_RENOV_URL = 'https://france-renov.gouv.fr/servicepublic';

export interface FranceRenovBanner {
  text: string;
  /** The whole banner is the link. */
  href: string;
  /** Developer-facing, never displayed. */
  note: string;
}

/**
 * France Rénov' banner (energy renovation).
 *
 * WARNING, open point: according to annex II of the arrêté, the online message is a clickable
 * web banner that follows the graphic charter of annex III, or, when the site cannot hold it,
 * an official PNG/JPEG image downloadable from the public service site. A plain restyled text
 * may therefore not be enough. The banner must stay readable, distinct from the advertising,
 * and never be altered, hidden or separated from it (article 2).
 */
export function franceRenovBanner(): FranceRenovBanner {
  return {
    text: FRANCE_RENOV_BANNER_TEXT,
    href: FRANCE_RENOV_URL,
    note: fr(
      "Annexe II de l'arrêté du 07/07/2026 : bannière web cliquable qui suit la charte graphique de l'annexe III, " +
        'ou encart image officiel. Le visuel officiel reste à récupérer sur le site du service public et à faire valider.',
    ),
  };
}

/** Brief, exact. Mandatory as soon as a credit simulation is displayed. */
export const CREDIT_WARNING = fr("Attention ! Un crédit coûte de l'argent et doit être remboursé.");

/** Brief, exact (lower case, no full stop). */
export const CREDIT_SIMULATION_LABEL = "simulation indicative, ce n'est pas une offre de crédit";

/**
 * Brief, exact when `rgeRequired` is true (default).
 * `scheduleDate` is the date of the aid schedule actually used for the computation.
 * `rgeRequired: false` drops the last sentence, for aids that do not depend on the RGE label.
 */
export function aidsMention(scheduleDate: ISODate, options: { rgeRequired?: boolean } = {}): string {
  const base = `Aides estimées selon le barème en vigueur au ${formatDateFr(scheduleDate)}, sous réserve d'éligibilité.`;
  return fr(options.rgeRequired === false ? base : `${base} Entreprise RGE requise.`);
}

/** What the aid display may never contain (brief). Logos and colours cannot be checked by code. */
export const AIDS_DISPLAY_RULES = {
  officialLogosAllowed: false,
  officialColorsAllowed: false,
  forbiddenWording: [`0${NBSP}€`, 'reste à charge zéro'],
} as const;

/** Brief, exact. */
export const IMMO_RANGE_MENTION = 'Fourchette indicative produite automatiquement, ni expertise ni avis de valeur signé.';

/** Brief, exact. `updatedAt` is the update date of the DVF data set actually used. */
export function dvfMention(updatedAt: ISODate): string {
  return fr(
    `Données : Demandes de valeurs foncières (DGFiP), Licence Ouverte 2.0, mise à jour du ${formatDateFr(updatedAt)}.`,
  );
}

/** Label of the mandatory link to the agency fee schedule (wording by the editor, not sourced). */
export const HONORAIRES_LINK_LABEL = "Barème d'honoraires de l'agence";

/** Brief, exact. */
export const POOL_SAFETY_MENTION =
  "Toute piscine enterrée non close doit être équipée d'au moins un dispositif de sécurité normalisé (NF P90-306 à 309).";

/** Brief, exact. Always follows a planning badge or a development tax amount. */
export const TOWN_HALL_SUFFIX = 'à confirmer auprès de votre mairie (PLU)';

/** Appends the mandatory suffix to a computed badge: "Déclaration préalable, à confirmer auprès de votre mairie (PLU)". */
export function withTownHallSuffix(badge: string): string {
  return fr(`${requireText(badge, 'planning badge')}, ${TOWN_HALL_SUFFIX}`);
}

/** Brief, exact (lower case, no full stop). */
export const MAPRIMEADAPT_TEXT =
  "assistance à maîtrise d'ouvrage obligatoire, ne pas commencer les travaux avant l'accord";

// ---------------------------------------------------------------------------
// Credit display rules
// ---------------------------------------------------------------------------

/** Figures of a displayed credit simulation. All of them are mandatory as soon as a rate is shown. */
export interface CreditFigures {
  /** Borrowed amount, in euros. */
  amount: number;
  /** Annual percentage rate, in percent: 6.42 means 6,42 %. */
  taegPercent: number;
  /** Duration, in months. */
  months: number;
  /** Monthly instalment, in euros. */
  monthlyPayment: number;
  /** Total cost of the credit (interest and fees), in euros. */
  totalCost: number;
}

export interface CreditDisplay {
  /** `CREDIT_WARNING`, to be shown with the simulation, as readable as the figures. */
  warning: string;
  /** "Simulation indicative, ce n'est pas une offre de crédit." */
  label: string;
  /** TAEG, duration, monthly instalment, total cost and total amount due, one item per line. */
  lines: string[];
  /** Lender name in `partner` mode, when the configuration gives one. */
  lender?: string;
}

function formatNumberFr(value: number, decimals: number): string {
  const [integer = '0', fraction] = Math.abs(value).toFixed(decimals).split('.');
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
  return `${value < 0 ? '-' : ''}${grouped}${fraction ? `,${fraction}` : ''}`;
}

/** "1 354,40 €" ; whole amounts are written without cents. */
export function formatEuro(value: number): string {
  return `${formatNumberFr(value, Number.isInteger(value) ? 0 : 2)}${NBSP}€`;
}

/**
 * What may be displayed about credit.
 * - `mode: 'none'`: returns `null`. No monthly instalment, no rate, nothing.
 * - otherwise: TAEG, duration, total cost and monthly instalment are all mandatory ; a missing or
 *   absurd figure throws. The result never contains any promise of easy approval.
 *
 * The `illustrative` mode is a design choice of the brief (J) that a lawyer must validate.
 */
export function creditDisplay(
  credit: { mode: CreditMode; lender?: string },
  figures?: Partial<CreditFigures>,
): CreditDisplay | null {
  if (credit.mode === 'none') return null;
  const required = ['amount', 'taegPercent', 'months', 'monthlyPayment', 'totalCost'] as const;
  const missing = required.filter((key) => {
    const value = figures?.[key];
    return typeof value !== 'number' || !Number.isFinite(value) || value < 0 || (key !== 'totalCost' && value === 0);
  });
  if (missing.length > 0) {
    throw new LegalConfigError(
      `Credit simulation cannot be displayed: missing or invalid ${missing.join(', ')}. ` +
        'TAEG, duration, total cost and monthly instalment are mandatory together.',
    );
  }
  const { amount, taegPercent, months, monthlyPayment, totalCost } = figures as CreditFigures;
  if (!Number.isInteger(months)) throw new LegalConfigError('Credit duration must be a whole number of months.');
  const lender = credit.mode === 'partner' ? credit.lender?.trim() || undefined : undefined;
  return {
    warning: CREDIT_WARNING,
    label: `Simulation indicative, ce n'est pas une offre de crédit.`,
    lines: [
      `Montant emprunté : ${formatEuro(amount)}`,
      `TAEG : ${formatNumberFr(taegPercent, 2)} %`,
      `Durée : ${months} mois`,
      `Mensualité : ${formatEuro(monthlyPayment)}`,
      `Coût total du crédit : ${formatEuro(totalCost)}`,
      `Montant total dû : ${formatEuro(amount + totalCost)}`,
    ].map(fr),
    ...(lender ? { lender } : {}),
  };
}

// ---------------------------------------------------------------------------
// Mandatory mentions for a trade and a client
// ---------------------------------------------------------------------------

export type MentionPlacement = 'banner-top' | 'under-price' | 'result' | 'form' | 'pdf-footer';

export type MentionId =
  | 'france-renov'
  | 'estimation-indicative'
  | 'immo-fourchette'
  | 'dvf'
  | 'honoraires-immo'
  | 'aides'
  | 'maprimeadapt'
  | 'urbanisme'
  | 'taxe-amenagement'
  | 'securite-piscine'
  | 'credit-warning'
  | 'credit-simulation'
  | 'rgpd-notice';

export interface Mention {
  id: MentionId;
  /** Exact French text to display, typography included. */
  text: string;
  /** Main placement. */
  placement: MentionPlacement;
  /** Other placements where the same text must be repeated. */
  alsoIn: readonly MentionPlacement[];
  /** `true`: the client cannot remove or reword it. */
  locked: boolean;
  /** Legal flag of the trade template that triggers the mention, if any. */
  flag?: LegalFlag;
  /** Link target. Without `linkLabel`, the whole mention is the link. */
  href?: string;
  linkLabel?: string;
  /** Developer-facing note, never displayed. */
  note?: string;
}

export interface MentionContext {
  /** Date of the aid schedule used for the amounts. Mandatory when aids are displayed. */
  aidsScheduleDate?: ISODate;
  /** `false` when no aid amount is displayed for this result (default: `true`): no aid mention then. */
  aidsDisplayed?: boolean;
  /** Update date of the DVF data set. Mandatory for the `dvf` flag. */
  dvfUpdatedAt?: ISODate;
  /** Figures of the credit simulation actually displayed (ignored when the credit mode is `none`). */
  credit?: Partial<CreditFigures>;
  /** The page suggests addresses through the IGN geocoding service: said in the privacy notice. */
  addressSuggestions?: boolean;
}

/** An absolute http(s) URL or a root-relative path, without any space. */
function isLink(value: string): boolean {
  return /^(?:https?:\/\/|\/)\S+$/.test(value);
}

const PLACEMENT_ORDER: readonly MentionPlacement[] = ['banner-top', 'under-price', 'result', 'form', 'pdf-footer'];

/**
 * Ordered list of the mentions and banners that MUST be displayed for this trade and this client.
 *
 * Rules:
 * - `estimation-indicative` is always present and locked ;
 * - `france-renov` is present and locked for the `energie` family, whatever the client flag ;
 *   for another family it follows `client.flags.franceRenov` and stays removable ;
 * - credit mentions only exist when `client.flags.credit.mode` is not `none` ;
 * - a mention that needs a date or a link throws a `LegalConfigError` when it is missing,
 *   rather than being silently dropped.
 */
export function requiredMentions(
  template: Pick<TradeTemplate, 'family' | 'legalFlags'>,
  client: Pick<ClientConfig, 'brand' | 'contact' | 'legal' | 'flags'>,
  context: MentionContext = {},
): Mention[] {
  const flags = new Set<LegalFlag>(template.legalFlags);
  const mentions: Mention[] = [];
  const pdf: readonly MentionPlacement[] = ['pdf-footer'];

  const energy = template.family === 'energie';
  if (energy || client.flags.franceRenov) {
    const banner = franceRenovBanner();
    mentions.push({
      id: 'france-renov',
      text: banner.text,
      placement: 'banner-top',
      alsoIn: pdf,
      locked: energy,
      flag: 'france-renov',
      href: banner.href,
      note: banner.note,
    });
  }

  mentions.push({
    id: 'estimation-indicative',
    text: estimationMention(client.brand.name),
    placement: client.flags.hidePrice ? 'result' : 'under-price',
    alsoIn: pdf,
    locked: true,
    flag: 'estimation-indicative',
  });

  if (template.family === 'immobilier') {
    mentions.push({ id: 'immo-fourchette', text: IMMO_RANGE_MENTION, placement: 'under-price', alsoIn: pdf, locked: true });
  }

  if (flags.has('dvf')) {
    if (!context.dvfUpdatedAt) throw new LegalConfigError('The `dvf` flag needs `context.dvfUpdatedAt`.');
    mentions.push({
      id: 'dvf',
      text: dvfMention(context.dvfUpdatedAt),
      placement: 'result',
      alsoIn: pdf,
      locked: true,
      flag: 'dvf',
    });
  }

  if (flags.has('honoraires-immo')) {
    const href = (client.legal.honorairesUrl ?? '').trim();
    if (!isLink(href)) {
      throw new LegalConfigError('The `honoraires-immo` flag needs `client.legal.honorairesUrl` (link to the agency fee schedule).');
    }
    mentions.push({
      id: 'honoraires-immo',
      text: HONORAIRES_LINK_LABEL,
      placement: 'result',
      alsoIn: pdf,
      locked: true,
      flag: 'honoraires-immo',
      href,
    });
  }

  if (flags.has('aides-datees') && context.aidsDisplayed !== false) {
    if (!context.aidsScheduleDate) {
      throw new LegalConfigError('The `aides-datees` flag needs `context.aidsScheduleDate`: an aid is never shown without its date.');
    }
    mentions.push({
      id: 'aides',
      text: aidsMention(context.aidsScheduleDate, { rgeRequired: flags.has('rge') }),
      placement: 'result',
      alsoIn: pdf,
      locked: true,
      flag: 'aides-datees',
      note: fr('Jamais de logo ni de couleurs officiels : voir `AIDS_DISPLAY_RULES`.'),
    });
  }

  if (flags.has('maprimeadapt') && context.aidsDisplayed !== false) {
    mentions.push({
      id: 'maprimeadapt',
      text: fr(`MaPrimeAdapt' : ${MAPRIMEADAPT_TEXT}.`),
      placement: 'result',
      alsoIn: pdf,
      locked: true,
      flag: 'maprimeadapt',
    });
  }

  if (flags.has('urbanisme')) {
    mentions.push({
      id: 'urbanisme',
      text: fr(`Formalités d'urbanisme : indication calculée à partir de vos réponses, ${TOWN_HALL_SUFFIX}.`),
      placement: 'result',
      alsoIn: pdf,
      locked: true,
      flag: 'urbanisme',
      note: fr('Chaque badge calculé est lui-même suivi du suffixe : utiliser `withTownHallSuffix`.'),
    });
  }

  if (flags.has('taxe-amenagement')) {
    mentions.push({
      id: 'taxe-amenagement',
      text: fr(`Taxe d'aménagement : montant estimé, ${TOWN_HALL_SUFFIX}.`),
      placement: 'result',
      alsoIn: pdf,
      locked: true,
      flag: 'taxe-amenagement',
    });
  }

  if (flags.has('securite-piscine')) {
    mentions.push({
      id: 'securite-piscine',
      text: POOL_SAFETY_MENTION,
      placement: 'result',
      alsoIn: pdf,
      locked: true,
      flag: 'securite-piscine',
    });
  }

  if (client.flags.credit.mode !== 'none') {
    const display = context.credit ? creditDisplay(client.flags.credit, context.credit) : null;
    mentions.push({
      id: 'credit-warning',
      text: CREDIT_WARNING,
      placement: 'result',
      alsoIn: pdf,
      locked: true,
      flag: 'credit',
    });
    mentions.push({
      id: 'credit-simulation',
      text: display
        ? [display.label, ...display.lines.map((line) => `${line}.`), ...(display.lender ? [fr(`Prêteur : ${display.lender}.`)] : [])].join(' ')
        : fr(`Simulation indicative, ce n'est pas une offre de crédit.`),
      placement: 'result',
      alsoIn: pdf,
      locked: true,
      flag: 'credit',
      note: fr('Tout taux affiché impose TAEG, durée, coût total et mensualité : valider les chiffres avec `creditDisplay`.'),
    });
  }

  const notice = shortNotice(client, { addressSuggestions: context.addressSuggestions === true });
  mentions.push({
    id: 'rgpd-notice',
    text: notice.text,
    placement: 'form',
    alsoIn: [],
    locked: true,
    href: notice.href,
    linkLabel: notice.linkLabel,
  });

  return mentions
    .map((mention, index) => ({ mention, index }))
    .sort(
      (a, b) =>
        PLACEMENT_ORDER.indexOf(a.mention.placement) - PLACEMENT_ORDER.indexOf(b.mention.placement) || a.index - b.index,
    )
    .map(({ mention }) => mention);
}

/** Mentions to render at a given placement, main and repeated ones, in order. */
export function mentionsAt(mentions: readonly Mention[], placement: MentionPlacement): Mention[] {
  return mentions.filter((mention) => mention.placement === placement || mention.alsoIn.includes(placement));
}

// ---------------------------------------------------------------------------
// Internal reminders for the company (never shown to the visitor)
// ---------------------------------------------------------------------------

export interface ComplianceWarning {
  code:
    | 'demarchage-interdit'
    | 'rge-missing'
    | 'rge-expired'
    | 'credit-review'
    | 'credit-lender-missing'
    | 'france-renov-off'
    | 'retention-long';
  /** French, for the company or the editor. Never displayed to the visitor. */
  message: string;
}

/**
 * Points that the configuration cannot settle by itself. To be surfaced in the delivery report
 * and the handover sheet, never in the estimator.
 */
export function complianceWarnings(
  template: Pick<TradeTemplate, 'family' | 'legalFlags'>,
  client: Pick<ClientConfig, 'legal' | 'flags'>,
  today?: ISODate,
): ComplianceWarning[] {
  const flags = new Set<LegalFlag>(template.legalFlags);
  const warnings: ComplianceWarning[] = [];
  const add = (code: ComplianceWarning['code'], message: string) => warnings.push({ code, message: fr(message) });

  if (flags.has('demarchage-interdit')) {
    add(
      'demarchage-interdit',
      "Métier concerné par l'interdiction du démarchage téléphonique : n'appelez que les personnes qui ont coché la demande de rappel, " +
        'dans les 5 jours ouvrables et seulement au sujet de leur projet. Point à valider par un juriste.',
    );
  }
  if (flags.has('rge') && !client.legal.rge) {
    add('rge-missing', "Le métier affiche « Entreprise RGE requise », mais aucune qualification RGE n'est renseignée pour l'entreprise.");
  }
  const rgeUntil = client.legal.rge?.validUntil;
  if (today && rgeUntil) {
    const expiry = formatDateFr(rgeUntil);
    formatDateFr(today);
    if (rgeUntil < today) add('rge-expired', `La qualification RGE renseignée a expiré le ${expiry}.`);
  }
  if (client.flags.credit.mode !== 'none') {
    add(
      'credit-review',
      "Une simulation de crédit est affichée : ce mode est un choix de conception à faire valider par un juriste avant la mise en ligne.",
    );
    if (client.flags.credit.mode === 'partner' && !client.flags.credit.lender?.trim()) {
      add('credit-lender-missing', "Mode crédit partenaire sans nom de prêteur : le prêteur doit être identifié.");
    }
  }
  if (flags.has('france-renov') && template.family !== 'energie' && !client.flags.franceRenov) {
    add(
      'france-renov-off',
      "Le bandeau France Rénov' est prévu par défaut pour ce métier et a été désactivé : vérifier que l'obligation ne s'applique pas.",
    );
  }
  if (client.legal.retentionMonths > 36) {
    add('retention-long', `Durée de conservation de ${client.legal.retentionMonths} mois : supérieure à 3 ans, à justifier.`);
  }
  return warnings;
}
