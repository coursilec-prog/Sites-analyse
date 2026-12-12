import { climRooms } from '@e3d/core';
import type { FloorplanParams, IndoorUnitKind, OutdoorPlacement } from '@e3d/scene3d';
import { ENERGY_BLOCKS } from '../components/EnergyBlocks';
import type { UiTrade } from './types';
import { compact, number, PAC_HOUSING, pick, text } from './values';
import type { Values } from './values';

const CLIM_UNITS: Record<string, IndoorUnitKind> = {
  mural: 'wall',
  console: 'console',
  cassette: 'cassette',
  gainable: 'ducted',
};
const CLIM_OUTDOOR: Record<string, OutdoorPlacement> = {
  sol: 'ground',
  mur: 'wall',
  balcon: 'balcony',
  toit: 'roof',
};

/** Rooms drawn by the scene; the estimate stops at the same number (beyond, the price is to be established). */
const MAX_FLOORPLAN_ROOMS = 8;

function floorplan(values: Values): FloorplanParams {
  // Same rooms and unit sizes as the estimate (surfaces bounded to 5–60 m²); names stay out of the scene.
  const rooms = climRooms(values['pieces'])
    .slice(0, MAX_FLOORPLAN_ROOMS)
    .map((room) => ({ area: room.area, kw: room.unitKw }));
  const finish = text(values, 'finition');
  const range = text(values, 'gamme');
  return compact<FloorplanParams>({
    family: 'energy',
    preset: 'floorplan',
    rooms,
    unitKind: pick(CLIM_UNITS, text(values, 'typeUnite')),
    outdoor: pick(CLIM_OUTDOOR, text(values, 'emplacementExterieur')),
    concealedLines: finish === undefined ? undefined : finish === 'encastrees',
    lineLength: number(values, 'distanceLiaisons'),
    darkUnits: range === undefined ? undefined : range === 'design',
    housing: pick(PAC_HOUSING, text(values, 'logement')),
  });
}

export const trade: UiTrade = { scene: { preset: { family: 'energy', preset: 'floorplan' }, build: floorplan }, blocks: ENERGY_BLOCKS };
