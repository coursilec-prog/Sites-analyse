import { assertNoForbiddenWording, PDF_TITLE } from '@e3d/legal';
import { describe, expect, it } from 'vitest';
import { ui } from '../src/strings';

/** Every string of the interface, functions called with sample values. */
function collect(node: unknown, path: string, out: { path: string; text: string }[]): void {
  if (typeof node === 'string') out.push({ path, text: node });
  else if (typeof node === 'function') {
    const fn = node as (...args: unknown[]) => unknown;
    collect(fn(2, 6, 'Entreprise Démo', 'x'), `${path}()`, out);
    collect(fn('Pergola', 'Entreprise Démo', 'm', 'x'), `${path}("…")`, out);
    collect(fn(-0.05, 0.15), `${path}(%)`, out);
  } else if (node !== null && typeof node === 'object') {
    for (const [key, value] of Object.entries(node)) collect(value, path ? `${path}.${key}` : key, out);
  }
}

const strings: { path: string; text: string }[] = [];
collect(ui, '', strings);

describe('interface strings', () => {
  it('collects the whole interface', () => {
    expect(strings.length).toBeGreaterThan(120);
  });

  it('contain no forbidden wording', () => {
    for (const { path, text } of strings) expect(() => assertNoForbiddenWording(text), `${path}: ${text}`).not.toThrow();
    expect(() => assertNoForbiddenWording(PDF_TITLE, { context: 'pdf-title' })).not.toThrow();
  });

  it('follow French typography: non-breaking space before double punctuation, no straight quotes', () => {
    for (const { path, text } of strings) {
      expect(text, path).not.toMatch(/\S[;!?]/u);
      expect(text, path).not.toMatch(/ [:;!?]/);
      expect(text, path).not.toMatch(/\S:(?:\s|$)/u);
      expect(text, path).not.toMatch(/"/);
      expect(text, path).not.toMatch(/\.\.\./);
    }
  });

  it('address the visitor formally', () => {
    for (const { path, text } of strings) expect(text, path).not.toMatch(/\b(?:tu|ton|ta|tes|toi)\b/i);
  });

  it('never call the estimate a quote', () => {
    const allowed = new Set(['result.quoteOnly', 'result.quoteOnlySpoken', 'result.unpriced', 'result.offerQuoteOnly']);
    for (const { path, text } of strings) {
      if (allowed.has(path)) continue;
      expect(text.toLowerCase(), path).not.toContain('devis');
    }
  });

  it('promise no delay, guarantee or popularity', () => {
    for (const { path, text } of strings) {
      expect(text, path).not.toMatch(/\b(?:sous \d+ ?h|24 ?h|48 ?h|garanti|gratuit|meilleur|n°\s?1|avis clients?|déjà \d+|personnes ont)\b/i);
    }
  });
});
