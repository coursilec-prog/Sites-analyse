import type { CarportParams } from '@e3d/scene3d';
import type { UiTrade } from './types';
import { colorOf, compact, list, number, pick, text } from './values';
import type { Values } from './values';

const CARPORT_VEHICLES: Record<string, Pick<CarportParams, 'vehicles' | 'vehicleKind'>> = {
  '1-vehicule': { vehicles: 1, vehicleKind: 'car' },
  '2-vehicules': { vehicles: 2, vehicleKind: 'car' },
  '3-vehicules': { vehicles: 3, vehicleKind: 'car' },
  'camping-car': { vehicles: 1, vehicleKind: 'van' },
};
const CARPORT_MATERIAL: Record<string, NonNullable<CarportParams['material']>> = {
  alu: 'aluminium',
  bois: 'wood',
  acier: 'steel',
};
const CARPORT_ROOF: Record<string, NonNullable<CarportParams['roof']>> = {
  polycarbonate: 'polycarbonate',
  'bac-acier': 'steel-deck',
  solaire: 'solar',
};
const CARPORT_MOUNT: Record<string, NonNullable<CarportParams['mount']>> = {
  autoporte: 'freestanding',
  adosse: 'wall',
  'entre-murs': 'between-walls',
};

function carport(values: Values): CarportParams {
  const options = list(values, 'options');
  const vehicles = pick(CARPORT_VEHICLES, text(values, 'vehicules'));
  return compact<CarportParams>({
    family: 'frame',
    preset: 'carport',
    width: number(values, 'largeur') ?? 6,
    depth: number(values, 'profondeur') ?? 5,
    height: number(values, 'hauteur') ?? 2.3,
    material: pick(CARPORT_MATERIAL, text(values, 'materiau')),
    roof: pick(CARPORT_ROOF, text(values, 'toit')),
    mount: pick(CARPORT_MOUNT, text(values, 'implantation')),
    vehicles: vehicles?.vehicles,
    vehicleKind: vehicles?.vehicleKind,
    color: colorOf(values),
    sideWalls: options.includes('parois-laterales') ? { left: true, right: true } : undefined,
    noCenterPost: options.includes('sans-poteau-central'),
  });
}

export const trade: UiTrade = { scene: { preset: { family: 'frame', preset: 'carport' }, build: carport } };
