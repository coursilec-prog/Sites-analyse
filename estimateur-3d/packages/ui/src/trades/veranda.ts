import type { VerandaParams } from '@e3d/scene3d';
import type { UiTrade } from './types';
import { colorOf, compact, number, pick, text } from './values';
import type { Values } from './values';

const VERANDA_SHAPE: Record<string, NonNullable<VerandaParams['shape']>> = {
  rectangulaire: 'rectangle',
  'en-l': 'l-shape',
  'pan-coupe': 'cut-corner',
};
const VERANDA_ROOF: Record<string, NonNullable<VerandaParams['roof']>> = {
  verre: 'glass',
  polycarbonate: 'polycarbonate',
  'toit-plein-isole': 'insulated',
  mixte: 'mixed',
};
const VERANDA_STRUCTURE: Record<string, NonNullable<VerandaParams['structure']>> = {
  alu: 'aluminium',
  pvc: 'pvc',
  bois: 'wood',
  acier: 'steel',
};
const VERANDA_OPENING: Record<string, NonNullable<VerandaParams['opening']>> = {
  coulissant: 'sliding',
  galandage: 'pocket',
  frappe: 'hinged',
};

function veranda(values: Values): VerandaParams {
  return compact<VerandaParams>({
    family: 'glazed',
    preset: 'veranda',
    width: number(values, 'largeur') ?? 5,
    depth: number(values, 'avancee') ?? 3.5,
    shape: pick(VERANDA_SHAPE, text(values, 'forme')),
    roof: pick(VERANDA_ROOF, text(values, 'toit')),
    structure: pick(VERANDA_STRUCTURE, text(values, 'structure')),
    color: colorOf(values),
    leaves: number(values, 'vantaux'),
    opening: pick(VERANDA_OPENING, text(values, 'ouvertures')),
  });
}

export const trade: UiTrade = { scene: { preset: { family: 'glazed', preset: 'veranda' }, build: veranda } };
