/**
 * Typographie française : espace insécable avant ; : ! ? » € % et après «,
 * ainsi qu'entre un nombre et son unité. Les chaînes sont écrites avec des espaces
 * ordinaires puis passées par `typo()`, pour rester lisibles dans le code.
 */
export const NBSP = ' ';
/** Espace fine insécable, celle que produit `Intl.NumberFormat('fr-FR')` dans les nombres. */
export const NNBSP = ' ';

const BEFORE_PUNCTUATION = / ([;:!?»€%])/g;
const AFTER_OPENING_QUOTE = /« /g;
const NUMBER_UNIT = /(\d) (m²|ml|m|h|kWh|kWc|ans?|jours?|semaines?|mois)(?![\p{L}\d])/gu;

export function typo(text: string): string {
  return text
    .replace(BEFORE_PUNCTUATION, `${NBSP}$1`)
    .replace(AFTER_OPENING_QUOTE, `«${NBSP}`)
    .replace(NUMBER_UNIT, `$1${NBSP}$2`);
}
