/**
 * Deterministic reading of a reply, before any model: a request to stop and an automatic absence
 * notice are recognised by rules, and a rule always wins over the model. Text is also masked
 * (addresses, phone numbers) before it is stored or given to the model.
 */
import { fold } from '../audit/signals';

export type ReplyClass = 'interesse' | 'question' | 'plus-tard' | 'desinscription' | 'mecontent' | 'absence' | 'juridique';
export const REPLY_CLASSES: readonly ReplyClass[] = ['interesse', 'question', 'plus-tard', 'desinscription', 'mecontent', 'absence', 'juridique'];

const STOP = [
  /^\W*stop\W*$/,
  /^\W*stop\b/,
  /\b(?:desinscri\w*|desabonne\w*|unsubscribe|retirez[- ]moi|retirez[- ]nous|supprimez[- ](?:moi|nous|mes|nos)|ne (?:plus|pas) (?:me |nous )?(?:recevoir|contacter|ecrire|relancer|solliciter))\b/,
  /\bne m'ecrivez plus\b|\bne nous ecrivez plus\b|\bplus de (?:mails?|messages?|emails?)\b/,
];
const ABSENCE = /\b(?:absente?s?|en conges?|en vacances|hors du bureau|out of office|reponse automatique|automatic reply|auto-?reply|message automatique)\b/;

const MONTHS: Record<string, number> = {
  janvier: 1, fevrier: 2, mars: 3, avril: 4, mai: 5, juin: 6, juillet: 7, aout: 8, septembre: 9, octobre: 10, novembre: 11, decembre: 12,
};

export function isStopRequest(subject: string, text: string): boolean {
  const body = fold(firstLines(text));
  return STOP.some((pattern) => pattern.test(body)) || /^\W*stop\W*$/.test(fold(subject.replace(/^\s*(?:re|tr)\s*:\s*/i, '')));
}

export function isAbsenceNotice(subject: string, text: string): boolean {
  return ABSENCE.test(fold(`${subject}\n${firstLines(text)}`));
}

/** The return date of an absence notice (« de retour le 4 janvier »), or null. */
export function returnDate(text: string, receivedAt: Date): string | null {
  const folded = fold(text);
  const numeric = /\b(?:jusqu'au|retour le|de retour le|reprise le|a partir du)\s+(\d{1,2})[/.](\d{1,2})(?:[/.](\d{2,4}))?/.exec(folded);
  const written = /\b(?:jusqu'au|retour le|de retour le|reprise le|a partir du)\s+(?:lundi |mardi |mercredi |jeudi |vendredi |samedi |dimanche )?(\d{1,2})(?:er)? (janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre)(?: (\d{4}))?/.exec(folded);
  let day: number;
  let month: number;
  let year: number | null;
  if (written) {
    day = Number(written[1]);
    month = MONTHS[written[2] as string] as number;
    year = written[3] ? Number(written[3]) : null;
  } else if (numeric) {
    day = Number(numeric[1]);
    month = Number(numeric[2]);
    year = numeric[3] ? Number(numeric[3].length === 2 ? `20${numeric[3]}` : numeric[3]) : null;
  } else {
    return null;
  }
  if (day < 1 || day > 31 || month < 1 || month > 12) return null;
  const base = receivedAt.getUTCFullYear();
  let candidate = new Date(Date.UTC(year ?? base, month - 1, day));
  if (year === null && candidate.getTime() < receivedAt.getTime() - 86_400_000) candidate = new Date(Date.UTC(base + 1, month - 1, day));
  if (candidate.getUTCDate() !== day) return null;
  return candidate.toISOString().slice(0, 10);
}

/** Only the new text, not the quoted conversation below it. */
export function firstLines(text: string): string {
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const cut = lines.findIndex(
    (line) =>
      /^\s*>/.test(line) ||
      /^\s*(?:le .{0,80} a [ée]crit|on .{0,80} wrote)\s*:?\s*$/i.test(line) ||
      /^-{2,}\s*(?:message|original)/i.test(line) ||
      /^\s*(?:de|from)\s*:\s*\S/i.test(line),
  );
  return (cut === -1 ? lines : lines.slice(0, cut)).join('\n').slice(0, 4000);
}

const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}/gu;
const PHONE = /(?:\+33[\s.-]?|0)[1-9](?:[\s.-]?\d{2}){4}/g;

export function maskPersonalData(text: string): string {
  return text.replace(EMAIL, '[adresse masquée]').replace(PHONE, '[téléphone masqué]');
}
