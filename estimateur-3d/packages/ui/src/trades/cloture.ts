import type { FenceParams, GateParams } from '@e3d/scene3d';
import type { UiTrade } from './types';
import { colorOf, compact, number, pick, text } from './values';
import type { Values } from './values';

const FENCE_TYPE: Record<string, NonNullable<FenceParams['type']>> = {
  'grillage-rigide': 'mesh-panel',
  'alu-lames': 'aluminium-slats',
  bois: 'wood',
  composite: 'composite',
  'muret-grille': 'wall-railing',
};
const GATE_KIND: Record<string, GateParams['kind']> = {
  battant: 'swing',
  coulissant: 'sliding',
  // A cantilever gate slides too: the scene has no separate drawing for it.
  autoportant: 'sliding',
};
const GATE_STYLE: Record<string, NonNullable<GateParams['style']>> = {
  plein: 'solid',
  ajoure: 'open',
  'semi-ajoure': 'semi-open',
  // Contemporary gates are drawn with full horizontal slats.
  contemporain: 'solid',
};
const FENCE_PROJECTS: Record<string, { gate: boolean; fence: boolean }> = {
  portail: { gate: true, fence: false },
  cloture: { gate: false, fence: true },
  'les-deux': { gate: true, fence: true },
};

function fence(values: Values): FenceParams {
  const project = pick(FENCE_PROJECTS, text(values, 'projet')) ?? { gate: true, fence: true };
  const gate: GateParams | null = project.gate
    ? compact<GateParams>({
        kind: pick(GATE_KIND, text(values, 'ouverture')) ?? 'swing',
        width: number(values, 'largeurPortail') ?? 3.5,
        style: pick(GATE_STYLE, text(values, 'stylePortail')),
      })
    : null;
  return compact<FenceParams>({
    family: 'fence',
    preset: 'cloture',
    length: project.fence ? (number(values, 'longueur') ?? 20) : 0,
    height: number(values, 'hauteur') ?? 1.5,
    type: project.fence ? pick(FENCE_TYPE, text(values, 'typeCloture')) : undefined,
    color: colorOf(values),
    gate,
    pedestrianGate: values['portillon'] === true,
    // Existing or to be built: masonry pillars stand around the gate in both cases.
    pillars: project.gate ? true : undefined,
  });
}

export const trade: UiTrade = { scene: { preset: { family: 'fence', preset: 'cloture' }, build: fence } };
