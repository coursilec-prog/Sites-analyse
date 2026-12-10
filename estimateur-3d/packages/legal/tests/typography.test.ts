import { describe, expect, it } from 'vitest';
import { NBSP, frenchTypography, plainSpaces, typographyIssues } from '../src/index';

describe('typography', () => {
  it('puts a non-breaking space before ; : ! ? » € %, after «, and inside numbers', () => {
    expect(frenchTypography('Attention ! Prix : 15 000 € ; remise de 10 % sur « offre » ?')).toBe(
      `Attention${NBSP}! Prix${NBSP}: 15${NBSP}000${NBSP}€${NBSP}; remise de 10${NBSP}% sur «${NBSP}offre${NBSP}»${NBSP}?`,
    );
    expect(frenchTypography('https://exemple.test/a?b=1 à 10 h')).toBe('https://exemple.test/a?b=1 à 10 h');
    expect(plainSpaces(`Prix${NBSP}: 1${NBSP}000${NBSP}€`)).toBe('Prix : 1 000 €');
  });

  it('reports a breaking or missing space, and ignores URLs, code and variables', () => {
    const rules = (text: string) => typographyIssues(text).map((issue) => issue.rule);
    expect(rules('Attention ! Un crédit')).toEqual(['space-before-punctuation']);
    expect(rules('Attention! Un crédit')).toEqual(['space-before-punctuation']);
    expect(rules('Durée: 48 mois')).toEqual(['space-before-punctuation']);
    expect(rules('Prix : 945 €')).toEqual(['space-before-punctuation', 'space-before-unit']);
    expect(rules('« devis »')).toEqual(['space-inside-guillemets', 'space-inside-guillemets']);
    expect(rules('15 000 euros, soit 10%')).toEqual(['space-before-unit', 'space-inside-number']);
    expect(rules(`Voir https://exemple.test/a?b=1 et \`a: b\`${NBSP}; {{variable}}${NBSP}: 10 h`)).toEqual([]);
    expect(typographyIssues('ligne propre\nDurée: 3 ans')[0]).toMatchObject({ line: 2 });
  });
});
