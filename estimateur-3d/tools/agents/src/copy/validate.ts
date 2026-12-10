/**
 * Checks every email before it can be approved, and again before it is pushed. An email is refused
 * when it has 80 words or more (footer included, subject excluded), lacks the sender's identity, the
 * source of the address or the way to opt out, states a figure (none is sourced here), mentions or
 * links an attachment, links anything but the demo, says « tu », or uses a forbidden wording.
 */
import { findForbiddenWording, typographyIssues } from '@e3d/legal';
import type { SenderIdentity } from '../config';
import { OPT_OUT, sourceSentence } from './footer';

/** « Moins de 80 mots » : 79 at most. */
export const MAX_WORDS = 79;

export interface EmailToCheck {
  subject: string;
  /** Text written by the model, rendered (placeholders replaced), without the footer. */
  written: string;
  footer: string;
  sender: SenderIdentity;
  originLabel: string;
  /** Values put in place of the placeholders (company name, demo link): not checked as prose. */
  substitutions: readonly string[];
}

/** Words as a reader counts them: punctuation alone is not a word, a link is one. */
export function countWords(text: string): number {
  return text.split(/\s+/).filter((token) => /[\p{L}\p{N}]/u.test(token)).length;
}

const ATTACHMENT = /pi[eè]ces?[\s ]+jointes?|ci-joint|\bp\.?[\s ]?j\.?(?![\p{L}])|fichier[\s ]+joint|en[\s ]+annexe|\.(?:pdf|docx?|xlsx?|pptx?|odt|zip|rar|exe)\b/iu;
const LINK = /https?:\/\/|www\.|\b[a-z0-9-]+\.(?:fr|com|net|org|io|eu)\b/i;
const FIGURE = /\d|%|\b(?:deux|trois|quatre|cinq|six|sept|huit|neuf|dix|vingt|trente|cent|mille)[\s ]+(?:fois|pour[\s ]?cent)\b|\b(?:doubl|tripl)\w*/iu;
const TU = /(?<![\p{L}])(?:tu|te|toi|ton|ta|tes)(?![\p{L}])|(?<![\p{L}])t['’](?=\p{L})/iu;
const VOUS = /(?<![\p{L}])(?:vous|votre|vos)(?![\p{L}])/iu;
const EMOJI = /\p{Extended_Pictographic}/u;
const FAKE_REPLY = /^\s*(?:re|tr|fwd?)\s*:/i;

function withoutSubstitutions(text: string, substitutions: readonly string[]): string {
  return substitutions.filter((value) => value.length > 0).reduce((out, value) => out.split(value).join(' X '), text);
}

/** Rules on the text itself, shared by the emails of a sequence and the answers to replies. */
export function proseIssues(written: string, substitutions: readonly string[]): string[] {
  const issues: string[] = [];
  const prose = withoutSubstitutions(written, substitutions);
  if (FIGURE.test(prose)) issues.push('chiffre ou allégation chiffrée sans source');
  if (ATTACHMENT.test(prose)) issues.push('pièce jointe mentionnée');
  if (LINK.test(prose)) issues.push('lien autre que celui de la démo');
  if (/\{\{|\}\}/.test(written)) issues.push('variable non remplacée');
  if (/<[a-z!/]/i.test(written)) issues.push('balise HTML');
  if (EMOJI.test(written)) issues.push('émoji');
  if (written.includes('\u2014')) issues.push('tiret cadratin');
  if (TU.test(prose)) issues.push('tutoiement');
  if (!VOUS.test(prose)) issues.push('vouvoiement absent');
  for (const match of findForbiddenWording(prose)) issues.push(`formulation interdite : ${match.label}`);
  if (typographyIssues(prose).length > 0) issues.push('typographie française');
  return issues;
}

/** An answer to a reply, before the operator approves it. */
export const MAX_REPLY_WORDS = 120;

export function replyDraftIssues(draft: string): string[] {
  const issues = proseIssues(draft, []);
  const words = countWords(draft);
  if (words > MAX_REPLY_WORDS) issues.push(`${words} mots (${MAX_REPLY_WORDS} au plus)`);
  return issues;
}

export function emailIssues(email: EmailToCheck): string[] {
  const issues: string[] = [];
  const prose = withoutSubstitutions(email.written, email.substitutions);
  const subject = withoutSubstitutions(email.subject, email.substitutions);
  const words = countWords(`${email.written}\n${email.footer}`);
  if (words > MAX_WORDS) issues.push(`${words} mots (moins de 80 attendus)`);
  for (const [label, part] of [
    ['signature', email.sender.signature],
    ['identité légale', email.sender.legalIdentity],
    ['adresse postale', email.sender.postalAddress],
  ] as const) {
    if (!email.footer.includes(part)) issues.push(`${label} de l’expéditeur absente`);
  }
  if (!email.footer.includes(sourceSentence(email.originLabel))) issues.push('source de l’adresse absente');
  if (!email.footer.includes(OPT_OUT)) issues.push('moyen simple de ne plus rien recevoir absent');
  if (FIGURE.test(prose) || FIGURE.test(subject)) issues.push('chiffre ou allégation chiffrée sans source');
  if (ATTACHMENT.test(prose) || ATTACHMENT.test(subject)) issues.push('pièce jointe mentionnée');
  if (LINK.test(prose) || LINK.test(subject)) issues.push('lien autre que celui de la démo');
  if (/\{\{|\}\}/.test(email.written + email.subject)) issues.push('variable non remplacée');
  if (/<[a-z!/]/i.test(email.written + email.subject)) issues.push('balise HTML');
  if (EMOJI.test(email.written + email.subject)) issues.push('émoji');
  if ((email.written + email.subject).includes('\u2014')) issues.push('tiret cadratin');
  if (TU.test(prose) || TU.test(subject)) issues.push('tutoiement');
  if (!VOUS.test(prose)) issues.push('vouvoiement absent');
  if (FAKE_REPLY.test(email.subject)) issues.push('objet imitant une réponse');
  if (email.subject.trim().length < 3 || email.subject.length > 90) issues.push('objet trop court ou trop long');
  for (const match of findForbiddenWording(`${prose}\n${subject}`)) issues.push(`formulation interdite : ${match.label}`);
  if (typographyIssues(prose).length > 0) issues.push('typographie française');
  return issues;
}
