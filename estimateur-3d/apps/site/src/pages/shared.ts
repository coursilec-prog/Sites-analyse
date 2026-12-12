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

/** Ids shared by every published demonstration (none when fewer than two are published). */
function sharedIds(ctx: SiteContext, idsOf: (sample: TradeSample) => string[]): Set<string> {
  const samples = [...ctx.samples.values()];
  if (samples.length < 2) return new Set();
  const [first, ...rest] = samples.map((sample) => new Set(idsOf(sample)));
  return new Set([...first!].filter((id) => rest.every((ids) => ids.has(id))));
}

/** Questions asked by every published estimator: a trade page lists only its own. */
export function commonQuestionIds(ctx: SiteContext): Set<string> {
  return sharedIds(ctx, (sample) => sample.steps.flatMap((step) => step.questions.map((question) => question.id)));
}

/** Locked mentions shown by every published estimator: quoted once, on the page « Fonctionnement ». */
export function commonMentionIds(ctx: SiteContext): Set<string> {
  return sharedIds(ctx, (sample) => sample.mentions.map((mention) => mention.id));
}
