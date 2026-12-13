/**
 * Manifeste des métiers et registres qui en sont tirés.
 *
 * Chaque métier a un fichier par paquet, toujours au même endroit :
 *   - packages/core/src/trades/<métier>.ts          exporte `<métier>Module` (module de prix) ;
 *   - packages/ui/src/trades/<métier>.ts            exporte `trade` (adaptateur de scène, blocs de résultat propres) ;
 *   - packages/scene3d/src/presets/<scène>.ts       exporte `preset` (paramètres, texte, notice, dessin 2D) ;
 *   - packages/scene3d/src/model/presets/<scène>.ts exporte `model` (modèle 3D, chargé à la demande).
 *
 * Les quatre registres (`REGISTRY_FILES`) importent ces fichiers pour tous les métiers du manifeste :
 * tests, scripts et serveur de développement voient donc tous les métiers. Le build d'un client
 * (`vite build`, et la Function de `tools/deliver`) remplace chaque registre par sa version réduite
 * au seul métier de la config : le code des autres métiers n'entre pas dans le module graph.
 *
 * Ajouter un métier : une ligne dans `TRADES`, puis `pnpm trades` (réécrit les registres ;
 * apps/estimator/tests/trades.test.ts échoue tant qu'ils ne sont pas à jour).
 *
 * Ce fichier n'importe que Node : `node apps/estimator/build/trades.ts` l'exécute tel quel.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { Plugin } from 'vite';

export interface TradeEntry {
  /** Identifiant du métier (`pricingModule` du template). */
  id: string;
  /** Préréglage de sa scène (`scene.preset` du template), ou null sans scène. */
  scene: string | null;
}

/** Manifeste : un métier par ligne, dans l'ordre d'enregistrement. */
export const TRADES: readonly TradeEntry[] = [
  { id: 'pergola', scene: 'pergola' },
  { id: 'carport', scene: 'carport' },
  { id: 'veranda', scene: 'veranda' },
  { id: 'cloture', scene: 'cloture' },
  { id: 'pac', scene: 'house-energy' },
  { id: 'climatisation', scene: 'floorplan' },
  { id: 'photovoltaique', scene: 'roof' },
  { id: 'immobilier', scene: 'immobilier' },
  { id: 'terrasse', scene: 'terrasse' },
  { id: 'piscine', scene: 'piscine' },
  { id: 'menuiseries', scene: 'joinery' },
  { id: 'cuisine', scene: 'kitchen' },
  { id: 'salle-de-bain', scene: 'bathroom' },
  { id: 'extension', scene: 'extension' },
  { id: 'toiture', scene: 'toiture' },
];

export type RegistryKind = 'core' | 'ui' | 'scene' | 'model';

/** Registres générés, relatifs à la racine du monorepo. */
export const REGISTRY_FILES: Readonly<Record<RegistryKind, string>> = {
  core: 'packages/core/src/trades/registry.ts',
  ui: 'packages/ui/src/trades/registry.ts',
  scene: 'packages/scene3d/src/presets/registry.ts',
  model: 'packages/scene3d/src/model/presets/registry.ts',
};

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../../..');

/** `house-energy` → `houseEnergy` */
function camel(id: string): string {
  return id.replace(/-([a-z0-9])/g, (_, letter: string) => letter.toUpperCase());
}

/** Clé d'objet : l'identifiant tel quel quand c'est un nom valide, sinon entre guillemets. */
function key(id: string): string {
  return /^[A-Za-z_$][\w$]*$/.test(id) ? id : `'${id}'`;
}

function entry(id: string): string {
  return key(id) === camel(id) ? id : `${key(id)}: ${camel(id)}`;
}

const HEADER = [
  '/**',
  ' * Registre des métiers de ce paquet : fichier généré par `pnpm trades` depuis le manifeste',
  " * apps/estimator/build/trades.ts, à ne pas modifier à la main. Le build d'un client le remplace",
  ' * par une version réduite à son seul métier.',
  ' */',
];

/** Source d'un registre pour les métiers donnés (tous pour le fichier du dépôt, un seul pour un build). */
export function renderRegistry(kind: RegistryKind, trades: readonly TradeEntry[]): string {
  const ids = trades.map((trade) => trade.id);
  const scenes = [...new Set(trades.flatMap((trade) => (trade.scene ? [trade.scene] : [])))];
  const lines = [...HEADER];
  if (kind === 'core') {
    lines.push("import type { TradeModule } from './types';");
    for (const id of ids) lines.push(`import { ${camel(id)}Module } from './${id}';`);
    lines.push('');
    for (const id of ids) lines.push(`export * from './${id}';`);
    lines.push('', `export const TRADE_MODULES: readonly TradeModule[] = [${ids.map((id) => `${camel(id)}Module`).join(', ')}];`);
  } else if (kind === 'ui') {
    lines.push("import type { UiTrade } from './types';");
    for (const id of ids) lines.push(`import { trade as ${camel(id)} } from './${id}';`);
    lines.push('', `export const UI_TRADES: Readonly<Record<string, UiTrade>> = { ${ids.map(entry).join(', ')} };`);
  } else {
    const [type, name, constant] = kind === 'scene' ? ['PresetKit', 'preset', 'PRESETS'] : ['ModelKit', 'model', 'MODELS'];
    lines.push(`import type { ${type} } from './types';`);
    for (const scene of scenes) lines.push(`import { ${name} as ${camel(scene)} } from './${scene}';`);
    lines.push('', `export const ${constant}: Readonly<Record<string, ${type}>> = { ${scenes.map(entry).join(', ')} };`);
  }
  return `${lines.join('\n')}\n`;
}

/** Ce qu'un template demande : son module de prix et le métier qui fournit sa scène. */
export function tradesOf(template: { pricingModule: string; scene: { preset: string } | null }): TradeEntry[] {
  const wanted = TRADES.filter((trade) => trade.id === template.pricingModule || (template.scene !== null && trade.scene === template.scene.preset));
  if (!wanted.some((trade) => trade.id === template.pricingModule)) {
    throw new Error(`Métier « ${template.pricingModule} » absent du manifeste apps/estimator/build/trades.ts.`);
  }
  return wanted;
}

/**
 * Plugin du build d'un client : chaque registre est remplacé par sa version réduite aux métiers
 * de `template`. Sans effet en développement (`vite` sert tous les métiers).
 */
export function tradeRegistries(template: () => { pricingModule: string; scene: { preset: string } | null }): Plugin {
  const files = new Map<string, RegistryKind>(
    (Object.entries(REGISTRY_FILES) as [RegistryKind, string][]).map(([kind, path]) => [resolve(REPO_ROOT, path), kind]),
  );
  return {
    name: 'e3d-trade-registries',
    apply: 'build',
    load(id) {
      const kind = files.get(id.split('?')[0] ?? id);
      return kind ? renderRegistry(kind, tradesOf(template())) : null;
    },
  };
}

/** Registres du dépôt dont le contenu ne correspond plus au manifeste. */
export function staleRegistries(root = REPO_ROOT): string[] {
  return (Object.entries(REGISTRY_FILES) as [RegistryKind, string][])
    .filter(([kind, path]) => {
      let current = '';
      try {
        current = readFileSync(resolve(root, path), 'utf8');
      } catch {
        return true;
      }
      return current !== renderRegistry(kind, TRADES);
    })
    .map(([, path]) => path);
}

// `node apps/estimator/build/trades.ts` (ou `pnpm trades`) : réécrit les registres.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const path of staleRegistries()) {
    const kind = (Object.keys(REGISTRY_FILES) as RegistryKind[]).find((name) => REGISTRY_FILES[name] === path) as RegistryKind;
    mkdirSync(dirname(resolve(REPO_ROOT, path)), { recursive: true });
    writeFileSync(resolve(REPO_ROOT, path), renderRegistry(kind, TRADES));
    console.log(`registre réécrit : ${path}`);
  }
  console.log(`${TRADES.length} métiers dans le manifeste.`);
}
