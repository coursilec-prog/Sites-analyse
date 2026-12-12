/**
 * The trade manifest (build/trades.ts) and the registries generated from it: every trade of the
 * repository is listed, each has its file in every package, and the committed registries match.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { REGISTRY_FILES, REPO_ROOT, TRADES, renderRegistry, staleRegistries, tradesOf } from '../build/trades';

const templates = readdirSync(join(REPO_ROOT, 'configs/templates'))
  .filter((name) => name.endsWith('.json'))
  .map((name) => JSON.parse(readFileSync(join(REPO_ROOT, 'configs/templates', name), 'utf8')) as { pricingModule: string; scene: { preset: string } | null });

describe('trade manifest', () => {
  it('lists the trade of every template, with the preset of its scene', () => {
    for (const template of templates) {
      expect(TRADES, template.pricingModule).toContainEqual({ id: template.pricingModule, scene: template.scene?.preset ?? null });
    }
    expect(new Set(TRADES.map((trade) => trade.id)).size).toBe(TRADES.length);
  });

  it('finds the file of each trade in every package', () => {
    for (const trade of TRADES) {
      expect(existsSync(join(REPO_ROOT, 'packages/core/src/trades', `${trade.id}.ts`)), trade.id).toBe(true);
      expect(existsSync(join(REPO_ROOT, 'packages/ui/src/trades', `${trade.id}.ts`)), trade.id).toBe(true);
      if (!trade.scene) continue;
      expect(existsSync(join(REPO_ROOT, 'packages/scene3d/src/presets', `${trade.scene}.ts`)), trade.scene).toBe(true);
      expect(existsSync(join(REPO_ROOT, 'packages/scene3d/src/model/presets', `${trade.scene}.ts`)), trade.scene).toBe(true);
    }
  });

  it('matches the committed registries (otherwise run pnpm trades)', () => {
    expect(staleRegistries()).toEqual([]);
  });

  it('reduces each registry to the trade of a client', () => {
    const pac = templates.find((template) => template.pricingModule === 'pac');
    expect(pac).toBeDefined();
    const kept = tradesOf(pac!);
    expect(kept.map((trade) => trade.id)).toEqual(['pac']);
    const core = renderRegistry('core', kept);
    expect(core).toContain("export * from './pac';");
    expect(core).not.toContain("from './climatisation'");
    expect(renderRegistry('scene', kept)).toContain("import { preset as houseEnergy } from './house-energy';");
    expect(renderRegistry('model', kept)).not.toContain('floorplan');
    expect(() => tradesOf({ pricingModule: 'metier-absent', scene: null })).toThrow(/absent du manifeste/);
    expect(Object.keys(REGISTRY_FILES)).toEqual(['core', 'ui', 'scene', 'model']);
  });
});
