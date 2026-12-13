/**
 * Pure layout of the `extension` scene: the existing house (a box under a two-face roof, on one or
 * two storeys) and the new volume — against its right gable wall (ground floor, glazed room,
 * garage), on top of its right end (raised storey), or a whole timber-frame house on its own —
 * with the roof of the new volume and its bays. Frame: X along the house front, Z towards the
 * street, origin at the centre of the house footprint on the ground.
 */
import type { ResolvedExtension } from '../params';
import type { Gable, PitchedRoof } from './roof-faces';
import { pitchedRoof, turnRoof } from './roof-faces';

export const VOLUME = {
  storey: 2.7,
  /** Footprints: length = 1,6 × depth. */
  ratio: 1.6,
  /** Above this floor area, the existing house (or the timber house) has two storeys. */
  twoStoreysFrom: 140,
  housePitch: 35,
  houseOverhang: 0.35,
  overhang: 0.25,
  /** The new ground-floor volume stands back from the house front. */
  setback: 0.4,
  parapet: 0.35,
  shedPitch: 10,
  gablePitch: 30,
  garageHeight: 2.5,
  door: { width: 2.4, height: 2.1 },
  bay: { width: 2.4, height: 2.15 },
  window: { width: 1, height: 1.25, sill: 0.9 },
  gap: 0.7,
  /** Roof slabs: covering above the face plane, structure below it. */
  cover: 0.05,
  structure: 0.15,
} as const;

export interface Box3 {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z0: number;
  z1: number;
}

/** A bay on a facade: `side` front (+Z) or right (+X), centre along the facade, opening size. */
export interface Bay {
  side: 'front' | 'right';
  at: number;
  y: number;
  width: number;
  height: number;
  wide: boolean;
}

export interface ExtensionLayout {
  /** Existing house, or null for a timber-frame house on its own. */
  house: { box: Box3; storeys: number; roof: PitchedRoof | null } | null;
  /** The new volume. */
  volume: Box3;
  /** Its roof: faces (shed, gable) or a flat roof behind a parapet (null). */
  roof: PitchedRoof | null;
  roofPitch: number;
  /** Wall triangles under the verges of the house roof and of the new roof. */
  houseGables: Gable[];
  gables: Gable[];
  /** Area actually drawn (a raised storey is limited to the house footprint). */
  drawnArea: number;
  storeys: number;
  bays: Bay[];
  /** Garage door on the front of the volume. */
  door: { at: number; width: number; height: number } | null;
}

function houseFootprint(area: number, storeys: number): { width: number; depth: number } {
  const depth = Math.sqrt(area / storeys / VOLUME.ratio);
  return { width: depth * VOLUME.ratio, depth };
}

/** Roof of a new volume, its eaves at `wallTop`; attached volumes slope away from the house (+X). */
function volumeRoof(kind: ResolvedExtension['roof'], v: Box3, attached: boolean): { roof: PitchedRoof | null; pitch: number } {
  const w = v.x1 - v.x0;
  const d = v.z1 - v.z0;
  const cx = (v.x0 + v.x1) / 2;
  const cz = (v.z0 + v.z1) / 2;
  const o = VOLUME.overhang;
  if (kind === 'flat') return { roof: null, pitch: 0 };
  // Against the house, the roof stops at its wall: no overhang on that side.
  const inset = attached ? o / 2 : 0;
  if (kind === 'gable') {
    const box = { cx: cx + inset, cz, width: w - 2 * inset, depth: d, wallTop: v.y1 };
    return { roof: pitchedRoof('gable', box, VOLUME.gablePitch, o, 'new-'), pitch: VOLUME.gablePitch };
  }
  if (attached) {
    // Single face looking +X, rising towards the house wall.
    const local = pitchedRoof('shed', { cx: 0, cz: 0, width: d, depth: w - 2 * inset, wallTop: v.y1 }, VOLUME.shedPitch, o, 'new-');
    return { roof: turnRoof(local, Math.PI / 2, cx + inset, cz), pitch: VOLUME.shedPitch };
  }
  return { roof: pitchedRoof('shed', { cx, cz, width: w, depth: d, wallTop: v.y1 }, VOLUME.shedPitch, o, 'new-'), pitch: VOLUME.shedPitch };
}

const tanDeg = (deg: number): number => Math.tan((deg * Math.PI) / 180);
/** Height lost under the face plane by the roof structure, measured vertically. */
const drop = (pitch: number): number => VOLUME.structure / Math.cos((pitch * Math.PI) / 180);

/** Triangles across X at both ends (x0, x1) of a two-face roof whose ridge runs along X. */
function ridgeAlongX(v: Box3, pitch: number, ends: Array<'x0' | 'x1'>): Gable[] {
  const d = v.z1 - v.z0;
  const cz = (v.z0 + v.z1) / 2;
  const cx = (v.x0 + v.x1) / 2;
  return ends.map((end) => {
    const x = v[end];
    return { a: [x, v.y1, v.z1], b: [x, v.y1, v.z0], apex: [x, v.y1 + (d / 2) * tanDeg(pitch) - drop(pitch), cz], inside: [cx, cz] };
  });
}

/** Volume gables: under the verges of its roof (the side against the house needs none). */
function volumeGables(kind: ResolvedExtension['roof'], v: Box3, attached: boolean, pitch: number): Gable[] {
  const cx = (v.x0 + v.x1) / 2;
  const cz = (v.z0 + v.z1) / 2;
  if (kind === 'flat') return [];
  if (kind === 'gable') return ridgeAlongX(v, pitch, attached ? ['x1'] : ['x0', 'x1']);
  if (attached) {
    const rise = (v.x1 - v.x0) * tanDeg(pitch) - drop(pitch);
    return [v.z0, v.z1].map((z) => ({ a: [v.x1, v.y1, z], b: [v.x0, v.y1, z], apex: [v.x0, v.y1 + rise, z], inside: [cx, cz] }));
  }
  const rise = (v.z1 - v.z0) * tanDeg(pitch) - drop(pitch);
  return [v.x0, v.x1].map((x) => ({ a: [x, v.y1, v.z1], b: [x, v.y1, v.z0], apex: [x, v.y1 + rise, v.z0], inside: [cx, cz] }));
}

/** Bays in a row on a facade of `length`, centred; returns those that fit. */
function bayRow(length: number, count: number, wide: boolean): number[] {
  const w = wide ? VOLUME.bay.width : VOLUME.window.width;
  const fit = Math.max(0, Math.floor((length - 0.6 + VOLUME.gap) / (w + VOLUME.gap)));
  const n = Math.min(count, fit);
  const used = n * w + (n - 1) * VOLUME.gap;
  return Array.from({ length: n }, (_, i) => -used / 2 + w / 2 + i * (w + VOLUME.gap));
}

export function extensionLayout(p: ResolvedExtension): ExtensionLayout {
  const V = VOLUME;
  const wide = p.wideBays;
  const bayHeight = wide ? V.bay.height : V.window.height;
  const bayY = wide ? 0 : V.window.sill;

  if (p.kind === 'timber-house') {
    const storeys = p.area > V.twoStoreysFrom ? 2 : 1;
    const { width, depth } = houseFootprint(p.area, storeys);
    const volume: Box3 = { x0: -width / 2, x1: width / 2, y0: 0, y1: storeys * V.storey, z0: -depth / 2, z1: depth / 2 };
    const { roof, pitch } = volumeRoof(p.roof, volume, false);
    return { house: null, volume, roof, roofPitch: pitch, houseGables: [], gables: volumeGables(p.roof, volume, false, pitch), drawnArea: p.area, storeys, bays: [], door: null };
  }

  const houseStoreys = p.houseArea > V.twoStoreysFrom ? 2 : 1;
  const { width: W, depth: D } = houseFootprint(p.houseArea, houseStoreys);
  const H = houseStoreys * V.storey;
  const houseBox: Box3 = { x0: -W / 2, x1: W / 2, y0: 0, y1: H, z0: -D / 2, z1: D / 2 };

  if (p.kind === 'raised-storey') {
    const width = Math.min(W, Math.max(2.5, p.area / D));
    const volume: Box3 = { x0: W / 2 - width, x1: W / 2, y0: H, y1: H + V.storey, z0: -D / 2, z1: D / 2 };
    const rest = W - width;
    // The old roof stays over the rest of the house, its gable against the new storey.
    const houseRoof =
      rest > 0.8
        ? pitchedRoof('gable', { cx: -W / 2 + (rest - V.houseOverhang) / 2, cz: 0, width: rest - V.houseOverhang, depth: D, wallTop: H }, V.housePitch, V.houseOverhang, 'house-')
        : null;
    const { roof, pitch } = volumeRoof(p.roof, volume, false);
    const front = bayRow(width, p.bays, wide).map((x) => ({ side: 'front' as const, at: (volume.x0 + volume.x1) / 2 + x, y: H + bayY, width: wide ? V.bay.width : V.window.width, height: bayHeight, wide }));
    const side = bayRow(D, p.bays - front.length, wide).map((z) => ({ side: 'right' as const, at: z, y: H + bayY, width: wide ? V.bay.width : V.window.width, height: bayHeight, wide }));
    return {
      house: { box: houseBox, storeys: houseStoreys, roof: houseRoof },
      volume,
      roof,
      roofPitch: pitch,
      houseGables: houseRoof ? ridgeAlongX({ ...houseBox, x1: W / 2 - width }, V.housePitch, ['x0']) : [],
      gables: volumeGables(p.roof, volume, false, pitch),
      drawnArea: Math.round(width * D),
      storeys: 1,
      bays: [...front, ...side],
      door: null,
    };
  }

  const garage = p.kind === 'garage';
  const depth = garage ? Math.min(7, Math.max(4.5, Math.sqrt(p.area * 1.8))) : Math.min(Math.max(2.5, D - V.setback), Math.max(2.5, Math.sqrt(p.area)));
  const width = p.area / depth;
  const z1 = D / 2 - V.setback;
  const volume: Box3 = { x0: W / 2, x1: W / 2 + width, y0: 0, y1: garage ? V.garageHeight : V.storey, z0: z1 - depth, z1 };
  const { roof, pitch } = volumeRoof(p.roof, volume, true);
  const houseRoof = pitchedRoof('gable', { cx: 0, cz: 0, width: W, depth: D, wallTop: H }, V.housePitch, V.houseOverhang, 'house-');
  const size = wide ? V.bay.width : V.window.width;
  let bays: Bay[] = [];
  let door: ExtensionLayout['door'] = null;
  if (p.kind === 'glazed-room') {
    bays = [];
  } else if (garage) {
    door = { at: (volume.x0 + volume.x1) / 2, width: Math.min(V.door.width, width - 0.6), height: V.door.height };
    bays = bayRow(depth, p.bays, wide).map((z) => ({ side: 'right' as const, at: (volume.z0 + volume.z1) / 2 + z, y: bayY, width: size, height: bayHeight, wide }));
  } else {
    const front = bayRow(width, p.bays, wide).map((x) => ({ side: 'front' as const, at: (volume.x0 + volume.x1) / 2 + x, y: bayY, width: size, height: bayHeight, wide }));
    const side = bayRow(depth, p.bays - front.length, wide).map((z) => ({ side: 'right' as const, at: (volume.z0 + volume.z1) / 2 + z, y: bayY, width: size, height: bayHeight, wide }));
    bays = [...front, ...side];
  }
  return {
    house: { box: houseBox, storeys: houseStoreys, roof: houseRoof },
    volume,
    roof,
    roofPitch: pitch,
    houseGables: ridgeAlongX(houseBox, V.housePitch, ['x0', 'x1']),
    gables: volumeGables(p.roof, volume, true, pitch),
    drawnArea: p.area,
    storeys: 1,
    bays,
    door,
  };
}
