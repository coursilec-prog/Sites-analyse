import type { ResolvedTrade } from '../data';
import type { ScriptSpec } from '../page';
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
