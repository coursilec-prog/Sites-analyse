/**
 * French typography helpers.
 *
 * One single non-breaking space is used everywhere (U+00A0). The narrow variant
 * (U+202F) is avoided on purpose: it is missing from the standard PDF fonts and
 * would print as an empty box in the "Estimation budgétaire" document.
 *
 * This file has no import so that `scripts/fix-typography.mjs` can load it with
 * plain Node.
 */

export const NBSP = ' ';

/**
 * Applies the project typography to a French text written with plain spaces:
 * non-breaking space before ; : ! ? » € %, after «, and inside numbers ("15 000").
 * Only replaces spaces that are already there: it never inserts or removes a character,
 * so URLs, times and code are left untouched.
 */
export function frenchTypography(text: string): string {
  return text
    .replace(/(?<=\d)[   ](?=\d{3}(?!\d))/g, NBSP)
    .replace(/[   ]+(?=[;:!?»€%])/g, NBSP)
    .replace(/«[   ]+/g, `«${NBSP}`);
}

/** Replaces every non-breaking or thin space with a plain space (for comparisons and searches). */
export function plainSpaces(text: string): string {
  return text.replace(/[   ]/g, ' ');
}

/** Removes what must not be checked as French prose: code spans, URLs and template variables. */
function proseOnly(text: string): string {
  return text
    .replace(/`[^`\n]*`/g, '')
    .replace(/\bhttps?:\/\/[^\s)>\]]+/g, '')
    .replace(/\{\{\s*\w+\s*\}\}/g, 'X');
}

export interface TypographyIssue {
  /** 1-based line number. */
  line: number;
  rule: 'space-before-punctuation' | 'space-inside-guillemets' | 'space-before-unit' | 'space-inside-number';
  excerpt: string;
}

/**
 * Lists the places where a text breaks the project typography.
 * Returns an empty array when the text is clean.
 */
export function typographyIssues(text: string): TypographyIssue[] {
  const issues: TypographyIssue[] = [];
  const checks: { rule: TypographyIssue['rule']; pattern: RegExp }[] = [
    // A plain (breaking) space before high punctuation.
    { rule: 'space-before-punctuation', pattern: /[   ][;:!?]/g },
    // No space at all before ; ! ? (letters, digits or closing brackets right before).
    { rule: 'space-before-punctuation', pattern: /[\p{L}\p{N})\]»'][;!?]/gu },
    // No space before a colon that ends a word and is followed by a space or the end of the line.
    { rule: 'space-before-punctuation', pattern: /[\p{L})\]»]:(?=\s|$)/gmu },
    { rule: 'space-inside-guillemets', pattern: /«(?! )|(?<! )»/g },
    { rule: 'space-before-unit', pattern: /(?<! )[€%]/g },
    { rule: 'space-inside-number', pattern: /\d[   ]\d{3}(?!\d)/g },
  ];
  proseOnly(text).split('\n').forEach((line, index) => {
    for (const { rule, pattern } of checks) {
      for (const match of line.matchAll(pattern)) {
        const at = match.index;
        issues.push({ line: index + 1, rule, excerpt: line.slice(Math.max(0, at - 20), at + 20).trim() });
      }
    }
  });
  return issues;
}
