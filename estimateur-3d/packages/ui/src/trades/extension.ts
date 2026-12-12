import type { ExtensionCladding, ExtensionKind, ExtensionParams, ExtensionRoof } from '@e3d/scene3d';
import type { UiTrade } from './types';
import { compact, number, pick, text } from './values';
import type { Values } from './values';

const EXTENSION_KIND: Record<string, ExtensionKind> = {
  'plain-pied': 'ground-floor',
  surelevation: 'raised-storey',
  garage: 'garage',
  'piece-vitree': 'glazed-room',
  'maison-ossature-bois': 'timber-house',
};
const EXTENSION_ROOF: Record<string, ExtensionRoof> = {
  plate: 'flat',
  monopente: 'shed',
  'deux-pans': 'gable',
};
/** A technique left to the company is drawn in plain render, like masonry. */
const EXTENSION_CLADDING: Record<string, ExtensionCladding> = {
  'ossature-bois': 'timber',
  maconnerie: 'render',
  conseil: 'render',
};

function extension(values: Values): ExtensionParams {
  const kind = pick(EXTENSION_KIND, text(values, 'type'));
  const wide = values.baieGrandeLargeur;
  return compact<ExtensionParams>({
    family: 'volume',
    preset: 'extension',
    kind,
    area: number(values, kind === 'timber-house' ? 'surfaceMaison' : 'surfaceCreee'),
    houseArea: number(values, 'surfaceHabitableActuelle'),
    roof: pick(EXTENSION_ROOF, text(values, 'toiture')),
    cladding: pick(EXTENSION_CLADDING, text(values, 'technique')),
    bays: number(values, 'baies'),
    wideBays: typeof wide === 'boolean' ? wide : undefined,
  });
}

export const trade: UiTrade = { scene: { preset: { family: 'volume', preset: 'extension' }, build: extension } };
