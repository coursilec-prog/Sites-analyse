import type { VehicleKind } from '../types';
import { VEHICLES } from '../layout/frame';
import type { MaterialSpec, Part } from './parts';
import { box, boxFrom, cylinder, wedge } from './parts';

const BODY_COLORS = ['#5d7891', '#c9c7c1', '#8f3d35'] as const;

export const VEHICLE_MATERIALS: Record<string, MaterialSpec> = {
  'car-body-0': { kind: 'solid', color: BODY_COLORS[0], roughness: 0.35, castShadow: true, receiveShadow: true },
  'car-body-1': { kind: 'solid', color: BODY_COLORS[1], roughness: 0.35, castShadow: true, receiveShadow: true },
  'car-body-2': { kind: 'solid', color: BODY_COLORS[2], roughness: 0.35, castShadow: true, receiveShadow: true },
  'car-glass': { kind: 'solid', color: '#27323c', roughness: 0.15, castShadow: true },
  'car-tire': { kind: 'solid', color: '#1c1c1e', roughness: 0.9, castShadow: true },
  'car-hub': { kind: 'solid', color: '#b4b8bd', roughness: 0.4 },
  'car-light': { kind: 'solid', color: '#f6f3e0', roughness: 0.3 },
  'car-tail': { kind: 'solid', color: '#a8261f', roughness: 0.4 },
};

const HALF_PI = Math.PI / 2;

function wheels(halfWidth: number, radius: number, zs: readonly number[]): Part[] {
  const parts: Part[] = [];
  const width = 0.22;
  for (const z of zs) {
    for (const side of [-1, 1]) {
      // Proud of the body side by 2 cm: no coplanar faces.
      const x = side * (halfWidth - width / 2 + 0.02);
      // Unit cylinders stand along Y: roll them so that the axle runs along X.
      parts.push(cylinder('car-tire', [x, radius, z], [radius * 2, width, radius * 2], [0, 0, HALF_PI]));
      parts.push(cylinder('car-hub', [x + side * 0.008, radius, z], [radius * 1.15, width, radius * 1.15], [0, 0, HALF_PI]));
    }
  }
  return parts;
}

function lights(halfWidth: number, halfLength: number, y: number): Part[] {
  const parts: Part[] = [];
  for (const side of [-1, 1]) {
    parts.push(box('car-light', [side * (halfWidth - 0.3), y, halfLength], [0.36, 0.11, 0.03]));
    parts.push(box('car-tail', [side * (halfWidth - 0.28), y + 0.04, -halfLength], [0.34, 0.1, 0.03]));
  }
  parts.push(box('car-glass', [0, y - 0.22, halfLength], [halfWidth * 1.0, 0.14, 0.025]));
  return parts;
}

/**
 * Low-definition scale vehicle made of a few boxes, wedges and cylinders.
 * Local frame: centre of the footprint on the ground, nose towards +Z.
 */
export function vehicleParts(kind: VehicleKind, colorIndex: number): Part[] {
  const { length, width, height } = VEHICLES[kind];
  const body = `car-body-${colorIndex % BODY_COLORS.length}`;
  const hw = width / 2;
  const hl = length / 2;
  const parts: Part[] = [];
  if (kind === 'car') {
    const belt = 0.82; // bottom of the windows
    const top = height - 0.06;
    parts.push(boxFrom(body, [-hw, 0.2, -hl], [width, 0.42, length]));
    parts.push(boxFrom(body, [-hw + 0.01, 0.62, -hl + 0.08], [width - 0.02, belt - 0.62, length - 0.2]));
    // Greenhouse: a block of glazing with a sloped windscreen and rear window.
    const cw = width - 0.2;
    const front = 0.1;
    const rear = -1.2;
    parts.push(boxFrom('car-glass', [-cw / 2, belt, rear], [cw, top - belt, front - rear]));
    parts.push(wedge('car-glass', [0, (belt + top) / 2, front + 0.375], [0.75, top - belt, cw], [0, -HALF_PI, 0]));
    parts.push(wedge('car-glass', [0, (belt + top) / 2, rear - 0.325], [0.65, top - belt, cw], [0, HALF_PI, 0]));
    parts.push(boxFrom(body, [-cw / 2 - 0.01, top, rear - 0.05], [cw + 0.02, 0.06, front - rear + 0.1]));
    for (const side of [-1, 1]) {
      parts.push(box(body, [side * (cw / 2), (belt + top) / 2, -0.52], [0.03, top - belt, 0.09]));
    }
    parts.push(...wheels(hw, 0.32, [-1.38, 1.38]));
    parts.push(...lights(hw, hl, 0.66));
  } else {
    const belt = 1.15;
    const cab = 1.15; // front face of the body; the bonnet is ahead of it
    parts.push(boxFrom(body, [-hw, 0.25, -hl], [width, belt - 0.25, length]));
    parts.push(boxFrom(body, [-hw, belt, -hl], [width, height - belt, cab + hl]));
    // Steep windscreen and cab side windows.
    parts.push(wedge('car-glass', [0, belt + 0.525, cab + 0.275], [0.55, 1.05, width - 0.08], [0, -HALF_PI, 0]));
    for (const side of [-1, 1]) {
      parts.push(box('car-glass', [side * hw, belt + 0.5, cab - 0.5], [0.012, 0.6, 0.8]));
    }
    parts.push(...wheels(hw, 0.36, [-1.75, 1.85]));
    parts.push(...lights(hw, hl, 0.85));
  }
  return parts;
}
