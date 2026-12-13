import type { ResolvedTrade, TradeSample } from '../data';
import type { ScriptSpec, SiteContext } from '../page';
import { fr } from '../text';

/** `embed.js` of a demonstration, loaded from its own origin, targeting the frame of `DemoEmbed`. */
export function demoScript(trade: ResolvedTrade): ScriptSpec {
  if (!trade.demo) throw new Error(`Le métier ${trade.id} n'a pas de démo.`);
  return {
    src: `${trade.demo.origin}/embed.js`,
    loading: 'async',
    attrs: { 'data-target': `#demo-${trade.id}`, 'data-title': fr(`Démo de l’estimateur : ${trade.label}`) },
  };
}

export function pageTitle(title: string, brand: string): string {
  return `${title} – ${brand}`;
}

/** Ids found in at least `min` published demonstrations (none when fewer than two are published). */
function sharedIds(ctx: SiteContext, idsOf: (sample: TradeSample) => string[], min: (count: number) => number): Set<string> {
  const samples = [...ctx.samples.values()];
  if (samples.length < 2) return new Set();
  const counts = new Map<string, number>();
  for (const sample of samples) for (const id of new Set(idsOf(sample))) counts.set(id, (counts.get(id) ?? 0) + 1);
  const threshold = Math.max(2, min(samples.length));
  return new Set([...counts].filter(([, count]) => count >= threshold).map(([id]) => id));
}

/**
 * Same question in two estimators: same id and same wording (« Quelle gamme de panneaux ? » is not
 * « Quelle gamme ? »). The postcode is the same question whatever the place it names.
 */
export function questionKey(question: { id: string; label: string }): string {
  return question.id === 'cp' ? 'cp' : `${question.id}\u0000${question.label}`;
}

/**
 * Keys (`questionKey`) of the questions asked by most published estimators: a trade page names
 * them in one sentence and lists only the others.
 */
export function commonQuestionKeys(ctx: SiteContext): Set<string> {
  return sharedIds(
    ctx,
    (sample) => sample.steps.flatMap((step) => step.questions.map(questionKey)),
    (count) => Math.ceil(count / 2),
  );
}

/**
 * Locked mentions shown by several published estimators: quoted once, on the page « Fonctionnement »,
 * and only named on the trade pages.
 */
export function commonMentionIds(ctx: SiteContext): Set<string> {
  return sharedIds(ctx, (sample) => sample.mentions.map((mention) => mention.id), () => 2);
}

/** The text of each common mention, taken from the first published demonstration that shows it. */
export function commonMentions(ctx: SiteContext): { id: string; text: string }[] {
  const common = commonMentionIds(ctx);
  const quoted = new Map<string, string>();
  for (const sample of ctx.samples.values()) {
    for (const mention of sample.mentions) if (common.has(mention.id) && !quoted.has(mention.id)) quoted.set(mention.id, mention.text);
  }
  return [...quoted].map(([id, text]) => ({ id, text }));
}
