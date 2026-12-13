/**
 * Texts of the result page of every demonstration: no paragraph is said twice, word for word or
 * nearly (a mandatory mention that a trade notice says again in its own words, two notices on the
 * same point…). Citations of a source may repeat, and what only screen readers or the printed
 * summary get is left aside.
 */
import type { Server } from 'node:http';
import type { Browser } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeServer, DEMOS, distOf, launch, open, originOf, reachResult, serveDist } from './helpers';

/** Shorter texts (« 1 forfait », a total) may rightly come back. */
const MIN_LENGTH = 40;
/**
 * Two paragraphs sharing this many words in a row say the same thing. Below, set phrases may rightly
 * come back (« à confirmer auprès de votre mairie (PLU) » follows every planning badge).
 */
const SAME_RUN = 10;

/**
 * Repetitions known and left to the files of their trade, by the words said twice. The test fails as
 * soon as one of them is gone, so that its entry goes too.
 */
const KNOWN: Record<string, string[]> = {
  // Its two VAT rules end their labels alike, after a notice of the trade on the same rates.
  'demo-climatisation': ['5,5 % seulement si toutes les conditions du taux réduit sont réunies le taux définitif figure sur le devis'],
  // Its two VAT rules (roofing, insulation) repeat the same condition on the age of the home.
  'demo-toiture': ['% si le logement est achevé depuis plus de 2 ans 20 % sinon le taux définitif figure sur le devis'],
};

function wordsOf(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/’/gu, "'")
    .split(/[\s()«»:;!?]+/u)
    .map((word) => word.replace(/^[.,]+|[.,]+$/gu, ''))
    .filter(Boolean);
}

/** Longest run of words found in both texts. */
function commonRun(a: string, b: string): string[] {
  const x = wordsOf(a);
  const y = wordsOf(b);
  let best: string[] = [];
  let lengths = new Array<number>(y.length + 1).fill(0);
  for (let i = 1; i <= x.length; i += 1) {
    const next = new Array<number>(y.length + 1).fill(0);
    for (let j = 1; j <= y.length; j += 1) {
      if (x[i - 1] !== y[j - 1]) continue;
      next[j] = (lengths[j - 1] ?? 0) + 1;
      if ((next[j] ?? 0) > best.length) best = x.slice(i - (next[j] ?? 0), i);
    }
    lengths = next;
  }
  return best;
}

let browser: Browser;
const servers: Server[] = [];

beforeAll(async () => {
  for (const demo of DEMOS) servers.push(await serveDist(distOf(demo), demo.port));
  // The text does not depend on the 3D view: its schematic stand-in is enough.
  browser = await launch({ webgl: false });
});

afterAll(async () => {
  await browser?.close();
  await Promise.all(servers.map(closeServer));
});

describe('result page', () => {
  it('takes a mandatory mention said again in other words for a repetition, not a set phrase', () => {
    const mention = "Toute piscine enterrée non close doit être équipée d'au moins un dispositif de sécurité normalisé (NF P90-306 à 309).";
    const reworded =
      "Obligation légale : une piscine enterrée ou semi-enterrée non close doit être équipée d'au moins un dispositif de sécurité normalisé (barrière, alarme, couverture ou abri).";
    expect(commonRun(mention, reworded).length).toBeGreaterThanOrEqual(SAME_RUN);
    const badge = "Formalités d'urbanisme : indication calculée à partir de vos réponses, à confirmer auprès de votre mairie (PLU).";
    expect(commonRun(badge, 'Ces règles sont indicatives : à confirmer auprès de votre mairie (PLU).').length).toBeLessThan(SAME_RUN);
  });

  for (const demo of DEMOS) {
    it(`${demo.id}: says no paragraph twice`, async () => {
      const { context, page, watch } = await open(browser, originOf(demo));
      try {
        await reachResult(page);
        expect(await page.getAttribute('.app', 'data-view')).toBe('result');
        const paragraphs = await page.evaluate(
          (min) =>
            [...document.querySelectorAll('.app p')]
              .filter((p) => !p.closest('.sr-only, .print-sheet') && !p.classList.contains('source'))
              .map((p) => (p.textContent ?? '').replace(/\s+/gu, ' ').trim())
              .filter((text) => text.length >= min),
          MIN_LENGTH,
        );
        expect(paragraphs.length).toBeGreaterThan(3);
        const twice: string[] = [];
        const known: string[] = [];
        paragraphs.forEach((text, index) => {
          for (const other of paragraphs.slice(index + 1)) {
            const run = commonRun(text, other).join(' ');
            if (KNOWN[demo.id]?.includes(run)) known.push(run);
            else if (text === other || run.split(' ').length >= SAME_RUN) twice.push(`« ${text} » / « ${other} » : « ${run} »`);
          }
        });
        expect(twice).toEqual([]);
        expect(known).toEqual(KNOWN[demo.id] ?? []);
        expect(watch.errors).toEqual([]);
      } finally {
        await context.close();
      }
    });
  }
});
