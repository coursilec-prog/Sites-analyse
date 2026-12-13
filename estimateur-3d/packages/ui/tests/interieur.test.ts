/**
 * Interior trades in the interface: the kitchen drawn with the cabinets that are priced, the
 * bathroom drawn with the bathtub it replaces, the joinery drawn from the priced products.
 */
import { createJourneyState, joineryItems, kitchenPlan } from '@e3d/core';
import type { EstimatorInput } from '@e3d/core';
import { describeScene } from '@e3d/scene3d';
import { describe, expect, it } from 'vitest';
import { scenePresetOf, toSceneParams } from '../src/scene-adapter';
import { loadDemo } from './fixtures';

const NBSP = /[  ]/g;

function sceneText(demoId: string, patch: EstimatorInput): { text: string; input: EstimatorInput } {
  const { template, client } = loadDemo(demoId);
  const input = { ...createJourneyState(template, client).input, ...patch };
  const params = toSceneParams(template, input);
  expect(params).not.toBeNull();
  return { text: describeScene(scenePresetOf(template)!, params!).replace(NBSP, ' '), input };
}

/** Number before a label of the description (« 8 meubles bas »), 0 when absent. */
function countOf(text: string, singular: string, plural: string): number {
  const match = new RegExp(`(\\d+) (?:${plural}|${singular})\\b`, 'u').exec(text);
  return match ? Number(match[1]) : 0;
}

describe('kitchen scene', () => {
  const cases: EstimatorInput[] = [];
  for (const implantation of ['i', 'l', 'u', 'parallele', 'ilot', 'peninsule']) {
    for (const meublesHauts of ['aucun', 'partiels', 'pleine-longueur']) {
      for (const colonnes of [0, 1, 2, 4]) {
        for (const [murA, murB, murC] of [
          [1.8, 1.8, 1.8],
          [3.6, 2.4, 2.4],
          [4.25, 3.15, 2.05],
          [6, 6, 6],
        ]) {
          cases.push({ implantation, meublesHauts, colonnes, murA, murB, murC });
        }
      }
    }
  }

  it('draws the cabinets and columns that the estimate prices', () => {
    for (const patch of cases) {
      const { text, input } = sceneText('demo-cuisine', patch);
      const plan = kitchenPlan(input);
      const context = JSON.stringify(patch);
      expect(countOf(text, 'meuble bas', 'meubles bas'), context).toBe(plan.runs.reduce((sum, run) => sum + run.cabinets.length, 0));
      expect(countOf(text, 'meuble haut', 'meubles hauts'), context).toBe(plan.runs.reduce((sum, run) => sum + run.wallCabinets.length, 0));
      expect(countOf(text, 'colonne', 'colonnes'), context).toBe(plan.columns);
    }
    expect(cases.length).toBeGreaterThan(200);
  });

  it('names the fronts, their colour and the worktop as chosen', () => {
    const { text } = sceneText('demo-cuisine', { facades: 'laque', couleurFacades: 'ral-5003', plan: 'quartz' });
    expect(text).toContain('façades laquées brillantes');
    expect(text).toContain('plan de travail en quartz');
  });
});

describe('bathroom scene', () => {
  it('keeps the replaced bathtub as a ghost only when the project replaces it', () => {
    expect(sceneText('demo-salle-de-bain', { projet: 'baignoire-douche', nouvelleDouche: 'securisee' }).text).toContain(
      'douche sécurisée à seuil réduit, porte pivotante et barre d’appui à la place de l’ancienne baignoire',
    );
    expect(sceneText('demo-salle-de-bain', { projet: 'renovation-complete', douche: 'baignoire' }).text).not.toContain('ancienne baignoire');
  });
});

describe('joinery scene', () => {
  it('draws the products and counts of the estimate', () => {
    const patch = { produits: ['fenetre', 'porte-entree', 'volet-roulant'], fenetreQuantite: 3, voletSeulQuantite: 2 };
    const { text, input } = sceneText('demo-menuiseries', patch);
    const items = joineryItems(input);
    expect(items.map((item) => item.quantity)).toEqual([3, 1, 2]);
    expect(text).toContain('3 fenêtres');
    expect(text).toContain('1 porte d’entrée');
    expect(text).toContain('2 volets roulants sur des fenêtres existantes');
  });

  it('draws the bare facade while no product is chosen', () => {
    expect(sceneText('demo-menuiseries', { produits: [] }).text).toContain('sans menuiserie choisie');
  });
});
