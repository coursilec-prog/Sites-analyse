/**
 * Materials of the property. One list for all the trades: each piece keeps the look it has on the page of
 * its own trade, and the ones that are of the same matter share it. Most names tell the « studio » look how
 * to draw the surface (`three/surfaces.ts`).
 */
import { SITE_COLORS } from '../model/common';
import type { MaterialSpec } from '../model/parts';

const matter = (color: string, roughness = 0.85, more: Partial<MaterialSpec> = {}): MaterialSpec => ({ kind: 'solid', color, roughness, castShadow: true, receiveShadow: true, ...more });
const flat = (color: string, roughness = 0.95, more: Partial<MaterialSpec> = {}): MaterialSpec => matter(color, roughness, { castShadow: false, ...more });

export const PALETTE: Readonly<Record<string, MaterialSpec>> = {
  /* The land. */
  lawn: flat(SITE_COLORS.lawn, 1),
  soil: flat('#6b5644', 1),
  gravel: flat('#ece4d4', 1),
  'decor-paving': flat('#d9d2c5'),
  hedge: matter('#5f7d43', 1),
  'decor-shrub': matter('#6f8a4c', 1),
  'plant-leaf': matter('#9dad88', 1),
  'plant-top': matter('#a596d2', 1),
  trunk: matter('#8d8071', 1),

  /* The house. */
  wall: matter('#efe6d6', 0.95, { grain: 'stucco' }),
  plinth: matter('#c3b8a6', 0.95),
  coping: matter('#ebe5d8', 0.8),
  'decor-trim': matter('#f6f1e7', 0.8),
  'roof-cover': matter('#b67350', 0.85),
  'decor-ridge': matter('#ac6c4e', 0.85),
  gutter: matter('#9ba4a9', 0.4, { metalness: 0.3 }),
  window: flat(SITE_COLORS.window, 0.15),
  glass: { kind: 'glass', color: SITE_COLORS.glassTint, opacity: 0.28 },
  'decor-shutter': matter('#8ea496', 0.6),
  cladding: matter('#b78d5f', 0.85),
  'cladding-board': matter('#a87c50', 0.85),

  /* What is added to it. */
  structure: matter('#383e42', 0.5),
  louver: matter('#e9e6de', 0.5),
  polycarbonate: { kind: 'translucent', color: '#dfe8ec', opacity: 0.55, castShadow: true },
  'pv-module': matter('#16233b', 0.6),
  led: { kind: 'emissive', color: '#ffe9c4' },
  unit: matter('#eceeed', 0.45),
  'deck-0': matter('#c39c69', 0.85, { surface: 'wood' }),
  'deck-1': matter('#ad8553', 0.85, { surface: 'wood' }),
  'pool-wall': matter('#e8eff1', 0.55),
  'pool-floor': flat('#dde8ec', 0.6),
  water: { kind: 'translucent', color: '#45bcd4', opacity: 0.5, roughness: 0.06, grain: 'ripple' },
  'car-body-0': matter('#5d7891', 0.35),
  'car-body-1': matter('#c9c7c1', 0.35),
  'car-glass': flat('#23282d', 0.2),

  /* The rooms. */
  floor: flat('#c9a877', 0.8),
  'bath-floor': flat('#d3cfc6', 0.6),
  joint: flat('#b9b3a8', 1),
  front: matter('#2f4f41', 0.6),
  ceramic: matter('#f7f6f2', 0.2),
  chrome: matter('#c3c8cd', 0.22),
  mirror: flat('#cdd9e0', 0.05),
  'decor-wood': matter('#b58b5e', 0.8, { surface: 'wood' }),
  'decor-cloth': matter('#efeae0', 0.95),
  'decor-cushion': matter('#93a79b', 0.95),
};
