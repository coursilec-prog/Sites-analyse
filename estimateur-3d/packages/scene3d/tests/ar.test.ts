import { readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { Color, DoubleSide, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, Scene, Vector2, Vector3 } from 'three';
import type { Group } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { arMode, arRoute, defaultSceneParams, openArSession } from '../src/index';
import type { PresetName, SceneParams, ScenePreset } from '../src/index';
import type { Baked } from '../src/ar/bake';
import { bake, inJoint, layUv, layoutOf, toneOf } from '../src/ar/bake';
import { Swipe, facing, isFloor, settle } from '../src/ar/gestures';
import { behindScreen, onScreen } from '../src/ar/paint';
import { dugPool, flatPool, lightNet, sunk, sunkColour, waterColour } from '../src/ar/pool-top';
import { TABLE_SPAN, productOf, tableScale } from '../src/ar/product';
import { viewerHints } from '../src/ar/quick-look';
import { bakeForViewer, usdzOf } from '../src/ar/usdz';
import { basinLayout, polygonBounds } from '../src/layout/pool';
import { GROUND_DROP } from '../src/model/common';
import { resolvePool } from '../src/params';
import { Live, PartRenderer } from '../src/three/part-renderer';
import { SitePlan, Way, shadeStudio } from '../src/three/shading';
import { surfaceOf } from '../src/three/surfaces';

const PRESETS: ScenePreset[] = [
  { family: 'frame', preset: 'pergola' },
  { family: 'frame', preset: 'carport' },
  { family: 'glazed', preset: 'veranda' },
  { family: 'fence', preset: 'cloture' },
  { family: 'ground', preset: 'terrasse' },
  { family: 'pool', preset: 'piscine' },
  { family: 'interior', preset: 'kitchen' },
  { family: 'interior', preset: 'bathroom' },
  { family: 'interior', preset: 'joinery' },
  { family: 'energy', preset: 'house-energy' },
  { family: 'energy', preset: 'floorplan' },
  { family: 'energy', preset: 'roof' },
  { family: 'building', preset: 'immobilier' },
  { family: 'roof', preset: 'toiture' },
  { family: 'volume', preset: 'extension' },
];
const REAL: PresetName[] = ['pergola', 'carport', 'veranda', 'cloture', 'terrasse', 'piscine', 'kitchen'];

const params = (preset: PresetName, over: Record<string, unknown> = {}): SceneParams => {
  const found = PRESETS.find((p) => p.preset === preset);
  if (!found) throw new Error(preset);
  return { ...defaultSceneParams(found), ...over } as SceneParams;
};

/** Page without a drawing context: the models come out in plain colours. */
function withCanvas(): void {
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => null }) });
}

interface Box {
  min: [number, number, number];
  max: [number, number, number];
}

/** Extent of the pieces made of some matters, `below` a height (everything by default). */
function extent(group: Group, matters: RegExp = /./, below = Infinity): Box {
  const box: Box = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  group.traverse((object) => {
    if (!(object instanceof Mesh) || !matters.test(object.name)) return;
    const p = object.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const at = [p.getX(i), p.getY(i), p.getZ(i)] as const;
      if (at[1] > below) continue;
      for (const axis of [0, 1, 2] as const) {
        box.min[axis] = Math.min(box.min[axis], at[axis]);
        box.max[axis] = Math.max(box.max[axis], at[axis]);
      }
    }
  });
  return box;
}
const span = (box: Box, axis: 0 | 1 | 2): number => box.max[axis] - box.min[axis];

/** Lowest point of the pieces above a height: what one walks under. */
function underside(group: Group, matters: RegExp, above: number): number {
  let low = Infinity;
  group.traverse((object) => {
    if (!(object instanceof Mesh) || !matters.test(object.name)) return;
    const p = object.geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) if (p.getY(i) > above) low = Math.min(low, p.getY(i));
  });
  return low;
}

const CLOSE = 0.02;
const near = (value: number, wanted: number): void => {
  expect(Math.abs(value - wanted), `${value.toFixed(3)} m, ${wanted} m set`).toBeLessThanOrEqual(CLOSE);
};

afterEach(() => {
  vi.unstubAllGlobals();
});

/* ------------------------------------------------------------- the product */

describe('what leaves the picture for the home of the client', () => {
  it('stands at real size when it is a thing of the garden, the yard or the kitchen', () => {
    for (const preset of PRESETS) expect(arMode(preset)).toBe(REAL.includes(preset.preset) ? 'real' : 'table');
  });

  it('leaves the house, the ground, the cars and the plants behind', () => {
    for (const name of REAL) {
      const { model } = productOf(params(name));
      const matters = new Set([...model.parts, ...model.polys].map((piece) => piece.mat));
      expect(matters.size, name).toBeGreaterThan(0);
      const scenery = [...matters].filter((mat) => /^(wall|room-wall|plinth|window|window-frame|roof-edge|lawn|turf|road|pavement|gravel|car-|plant-(leaf|pot|top)|decor-|ghost-|kitchen-floor)/.test(mat));
      expect(scenery, name).toEqual([]);
    }
  });

  it('keeps the floor of a veranda, which is part of it', () => {
    expect(productOf(params('veranda')).model.parts.some((part) => part.mat === 'slab')).toBe(true);
  });

  it('keeps the whole house of a scale model, without its street', () => {
    const { model } = productOf(params('immobilier'));
    const matters = new Set([...model.parts, ...model.polys].map((piece) => piece.mat));
    expect(matters.has('wall')).toBe(true);
    for (const street of ['road', 'line', 'sidewalk']) expect(matters.has(street)).toBe(false);
  });

  it('dresses that house as the picture does, without the path to its door', () => {
    const matters = new Set(productOf(params('toiture')).model.parts.map((part) => part.mat));
    for (const decor of ['decor-shutter', 'decor-door', 'decor-trim', 'decor-shrub']) expect(matters.has(decor), decor).toBe(true);
    expect(matters.has('decor-paving')).toBe(false);
  });

  it('takes a usual scale, so that the model holds on a table', () => {
    expect(tableScale(2)).toBe(5);
    expect(tableScale(13.19)).toBe(30);
    expect(tableScale(TABLE_SPAN * 50)).toBe(50);
    expect(tableScale(TABLE_SPAN * 50 + 0.01)).toBe(75);
    for (const metres of [0.5, 3, 7.7, 12, 26, 64, 180, 400]) expect(metres / tableScale(metres)).toBeLessThanOrEqual(TABLE_SPAN);
  });
});

/* --------------------------------------------------------------- the file */

describe('the exported model', () => {
  beforeEach(withCanvas);

  it('stands on the ground, centred, for every product', () => {
    for (const preset of PRESETS) {
      const baked = bakeForViewer(params(preset.preset));
      const box = extent(baked.group);
      const name = preset.preset;
      expect(box.min[1], name).toBeCloseTo(0, 4);
      expect(box.min[0] + box.max[0], name).toBeCloseTo(0, 4);
      expect(box.min[2] + box.max[2], name).toBeCloseTo(0, 4);
      expect(baked.triangles, name).toBeGreaterThan(50);
      expect(baked.triangles, name).toBeLessThan(30_000);
      if (baked.denominator > 1) expect(Math.max(span(box, 0), span(box, 2)), name).toBeLessThan(TABLE_SPAN + 0.05);
      baked.dispose();
    }
  });

  it('has the size set by the client, within 2 cm', () => {
    for (const [width, depth, height] of [[3, 3, 2.2], [4.35, 3.6, 2.5], [7, 4, 3]] as const) {
      const { group } = bakeForViewer(params('pergola', { width, depth, height }));
      near(span(extent(group, /^structure$/, 1), 0), width);
      near(span(extent(group, /^structure$/), 2), depth);
      near(underside(group, /^structure$/, 1), height);
    }
    for (const [width, depth, height] of [[3, 5, 2.2], [5.5, 5.8, 2.6]] as const) {
      const { group } = bakeForViewer(params('carport', { width, depth, height }));
      near(span(extent(group, /^structure$/, 1), 0), width);
      near(span(extent(group, /^structure$/, 1), 2), depth);
      near(underside(group, /^structure$/, 1), height);
    }
    for (const [length, width] of [[4, 3], [7.45, 3.2]] as const) {
      const { group } = bakeForViewer(params('terrasse', { length, width }));
      const box = extent(group, /^deck/);
      // The boards of the edge stand out by the thickness of the fascia.
      expect(span(box, 0)).toBeGreaterThanOrEqual(length - CLOSE);
      expect(span(box, 0)).toBeLessThanOrEqual(length + 0.05);
      expect(span(box, 2)).toBeGreaterThanOrEqual(width - CLOSE);
      expect(span(box, 2)).toBeLessThanOrEqual(width + 0.05);
    }
    for (const [length, width] of [[6, 3], [10.5, 4.5]] as const) {
      const box = extent(bakeForViewer(params('piscine', { length, width })).group, /^water$/);
      near(span(box, 0), length);
      near(span(box, 2), width);
    }
    for (const wallA of [2.4, 4.2]) near(span(extent(bakeForViewer(params('kitchen', { layout: 'straight', wallA })).group, /^carcass$/), 0), wallA);
    for (const groundArea of [60, 140]) {
      const baked = bakeForViewer(params('toiture', { shape: 'gable', groundArea }));
      const box = extent(baked.group, /^wall$/, 1 / baked.denominator);
      near(Math.sqrt(span(box, 0) * span(box, 2)) * baked.denominator, Math.sqrt(groundArea));
    }
  });

  it('has faces that all look outwards, and one matter per mesh', () => {
    for (const name of ['pergola', 'veranda', 'piscine', 'toiture'] as const) {
      const { group } = bakeForViewer(params(name));
      group.traverse((object) => {
        if (!(object instanceof Mesh)) return;
        const [p, n, index] = [object.geometry.getAttribute('position'), object.geometry.getAttribute('normal'), object.geometry.getIndex()];
        if (!index) throw new Error('no index');
        const at = (i: number): Vector3 => new Vector3().fromBufferAttribute(p, index.getX(i));
        for (let i = 0; i < index.count; i += 3) {
          const face = at(i + 1).sub(at(i)).cross(at(i + 2).sub(at(i)));
          if (face.length() < 1e-9) continue;
          expect(face.normalize().dot(new Vector3().fromBufferAttribute(n, index.getX(i))), object.name).toBeGreaterThan(0.2);
        }
      });
    }
  });

  it('is a stored archive whose files start on multiples of 64 bytes, as iOS wants', async () => {
    const bytes = await usdzOf(bakeForViewer(params('carport')));
    const view = new DataView(bytes.buffer);
    const names: string[] = [];
    for (let at = 0; view.getUint32(at, true) === 0x04034b50; ) {
      const [flags, method, size] = [view.getUint16(at + 6, true), view.getUint16(at + 8, true), view.getUint32(at + 18, true)];
      const [name, extra] = [view.getUint16(at + 26, true), view.getUint16(at + 28, true)];
      const data = at + 30 + name + extra;
      names.push(new TextDecoder().decode(bytes.subarray(at + 30, at + 30 + name)));
      expect([flags & 1, method, data % 64]).toEqual([0, 0, 0]);
      at = data + size;
    }
    expect(names[0]).toMatch(/\.usda$/);
    expect(names.length).toBeGreaterThan(2);
  });
});

/* ---------------------------------------------------- same look as the scene */

describe('the look of the scene, computed for the phones', () => {
  it('follows the shader it copies: change `layUv` and `toneOf` with it', () => {
    const material = new MeshStandardMaterial();
    shadeStudio(material, { plan: new SitePlan(), batch: true, tone: 0.16 });
    const shader = { uniforms: {}, vertexShader: '#include <uv_vertex>', fragmentShader: '' };
    material.onBeforeCompile(shader as never, null as never);
    for (const line of [
      'partSpot = instanceMatrix * partSpot;',
      'partSeed = fract( sin( dot( floor( instanceMatrix[ 3 ].xyz * 50.0 + 0.5 ), vec3( 26.651, 8.233, 47.719 ) ) ) * vec2( 397.585, 114.731 ) );',
      'float way = floor( finish.z * 0.5 );',
      'if ( way == 1.0 ) partTone += STUDIO_TONE * ( partSeed.x - 0.5 );',
      'vec3 q = partSpot.xyz * partTurn;',
      'vec3 across = vec3( a.x > 0.5 ? q.zy : ( a.y > 0.5 ? q.xz : q.xy ), 1.0 );',
      'vec2 side = way > 2.5 ? vec2( 1.0 ) : ( a.x > 0.5 ? partSize.zy : ( a.y > 0.5 ? partSize.xz : partSize.xy ) );',
      'across.xy = uv * side;',
      'if ( way < 1.5 ) across.xy = ( side.y > side.x ? across.yx : across.xy ) * vec2( 0.45, 1.0 ) + partSeed * 7.0;',
      'vMapUv = ( mapTransform * across ).xy;',
    ]) expect(shader.vertexShader).toContain(line);
  });

  it('has the colour, the finish and the layout that the scene gives to each matter', () => {
    withCanvas();
    const ways = Object.keys(Way) as Array<keyof typeof Way>;
    let compared = 0;
    for (const { preset } of PRESETS) {
      const product = productOf(params(preset));
      const { model } = product;
      const baked = bake(product, { textureSize: 64 });
      const scene = new Scene();
      const live = new PartRenderer(scene, true, { dress: () => undefined }, new Live());
      for (const [id, spec] of Object.entries(model.materials)) {
        const mine = baked.group.children.filter((child): child is Mesh<never, MeshStandardMaterial> => child instanceof Mesh && child.name === id);
        live.sync({ ...model, parts: model.parts.filter((part) => part.mat === id), polys: model.polys.filter((poly) => poly.mat === id) });
        scene.traverse((object) => {
          const finish = object instanceof InstancedMesh && object.visible ? object.geometry.getAttribute('finish') : undefined;
          // Leaves, water and lawn have a shader of their own.
          if (!finish || !(object instanceof InstancedMesh) || !object.count) return;
          const color = new Color();
          object.getColorAt(0, color);
          const surface = surfaceOf(id, spec);
          expect(ways[Math.floor(finish.getZ(0) / 2)], `${preset} ${id}: the scene has a new rule, \`layoutOf\` must follow`).toBe(layoutOf(id, spec));
          expect(mine.length, `${preset} ${id}`).toBeGreaterThan(0);
          for (const { material } of mine) {
            expect(material.roughness, `${preset} ${id}`).toBeCloseTo(finish.getX(0), 5);
            // Of a sheet one sees through, the scene writes the opacity there; it draws both faces of the translucent ones.
            const clear = spec.kind === 'glass' || spec.kind === 'translucent';
            const [mineY, sceneY] = [clear ? material.opacity : material.metalness, finish.getY(0)];
            expect(mineY, `${preset} ${id}`).toBeCloseTo(spec.kind === 'translucent' ? 1 - (1 - sceneY) ** 2 : sceneY, 5);
            const gain = surface.matter === 'pane' ? 0.5 : material.color.g / color.g;
            expect(Math.abs(gain - 1), `${preset} ${id}`).toBeLessThanOrEqual(surface.matter === 'pane' ? 0.5 : (surface.tone ?? 0) / 2 + 1e-6);
            for (const c of ['r', 'g', 'b'] as const) expect(material.color[c], `${preset} ${id}`).toBeCloseTo(color[c] * gain, 5);
          }
          compared++;
        });
      }
      live.dispose();
      baked.dispose();
    }
    expect(compared).toBeGreaterThan(100);
  });

  /** Faces of the pieces made of some matters: where each one is, and where it looks. */
  const facets = (group: Group, matters: RegExp): Array<{ at: Vector3; looks: Vector3 }> => {
    const out: Array<{ at: Vector3; looks: Vector3 }> = [];
    group.traverse((object) => {
      if (!(object instanceof Mesh) || !matters.test(object.name)) return;
      const [p, n, index] = [object.geometry.getAttribute('position'), object.geometry.getAttribute('normal'), object.geometry.getIndex()];
      for (let i = 0; i < (index?.count ?? 0); i += 3) {
        const [a, b, c] = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(p, index?.getX(i + k) ?? 0)) as [Vector3, Vector3, Vector3];
        out.push({ at: a.add(b).add(c).divideScalar(3), looks: new Vector3().fromBufferAttribute(n, index?.getX(i) ?? 0) });
      }
    });
    return out;
  };

  it('leaves the joints between boards, tiles and doors in the dark, as the scene does by shading its edges', () => {
    const board = { min: [0, 0, 0], max: [3, 0.03, 0.15] } as Parameters<typeof inJoint>[0];
    const after = (gap: number, x = 0) => ({ min: [x, 0, 0.15 + gap], max: [3 + x, 0.03, 0.3 + gap] }) as typeof board;
    expect([0.01, 0.02].map((gap) => inJoint(board, 2, 1, [board, after(gap)]))).toEqual([true, false]);
    expect([inJoint(board, 2, 1, [board, after(0.01, 1.5)]), inJoint(board, 2, -1, [board, after(0.01)]), inJoint(board, 1, 1, [board, after(0.01)])]).toEqual([false, false, false]);

    withCanvas();
    const baked = (preset: PresetName, over = {}): Group => bake(productOf(params(preset, over)), { textureSize: 64 }).group;
    for (const material of ['composite', 'porcelain', 'stone']) {
      const group = baked('terrasse', { length: 6.52, width: 3.83, shape: 'rectangle', material, raised: false, steps: 0, railing: 0 });
      const { max } = extent(group);
      // Only the outer sides stay in the light, those of the edge boards included.
      const pale = facets(group, /^deck-\d$/).filter(({ at, looks }) => Math.abs(looks.y) < 0.5 && Math.abs(looks.x) * (max[0] - Math.abs(at.x)) + Math.abs(looks.z) * (max[2] - Math.abs(at.z)) > 0.03);
      expect(pale.length, material).toBe(0);
      expect(facets(group, /^deck-\d-shade$/).filter(({ looks }) => looks.y > 0.5).length, material).toBe(0);
    }
    const kitchen = baked('kitchen', { layout: 'straight', wallA: 6 });
    // The hob and the sink lie on the worktop, the handles on the doors: neither is in the dark for that.
    expect(facets(kitchen, /-shade$/).filter(({ at, looks }) => (looks.y > 0.5 && Math.abs(at.y - 0.9) < 0.02) || (looks.z > 0.5 && at.z > 0.29)).length).toBe(0);
    expect(facets(kitchen, /^front-shade$/).length).toBeGreaterThan(40);
    expect(facets(kitchen, /^carcass-shade$/).length).toBeGreaterThan(10);
    // Too thin to be seen on a scale model.
    for (const { preset } of PRESETS.filter((p) => !REAL.includes(p.preset))) expect(facets(baked(preset), /-shade$/).length, preset).toBe(0);
  });

  const upright = { size: new Vector3(1, 1, 1), place: new Vector3(), turn: new Matrix4() };

  it('lays the drawings in metres, from the corner of the faces', () => {
    const uv = (normal: Vector3): number[] => {
      const t = new Vector2(1, 1);
      layUv(t, normal, { ...upright, size: new Vector3(4, 0.2, 1.5) }, new Vector3(), 'corner');
      return t.toArray();
    };
    expect(uv(new Vector3(0, 0, 1))).toEqual([4, 0.2]);
    expect(uv(new Vector3(0, 1, 0))).toEqual([4, 1.5]);
    expect(uv(new Vector3(-1, 0, 0))).toEqual([1.5, 0.2]);
  });

  it('runs on from one part of a wall to the next', () => {
    const turn = new Matrix4().makeRotationY(Math.PI / 2);
    const at = (x: number): number[] => {
      const t = new Vector2();
      layUv(t, new Vector3(0, 0, 1), { ...upright, place: new Vector3(x, 0, 0), turn }, new Vector3(3, 1.2, -2.5), 'across');
      return t.toArray();
    };
    // The same point of the wall has the same drawing, whichever part it belongs to.
    expect(at(0)).toEqual(at(7));
    expect(at(0)[0]).toBeCloseTo(2.5, 9);
    expect(at(0)[1]).toBeCloseTo(1.2, 9);
    // On the side of the part, then on its top: the two directions of the face.
    const faces = [new Vector3(1, 0, 0), new Vector3(0, 1, 0)].map((normal) => {
      const t = new Vector2();
      layUv(t, normal, upright, new Vector3(3, 1.2, -2.5), 'across');
      return t.toArray();
    });
    expect(faces).toEqual([[-2.5, 1.2], [3, -2.5]]);
  });

  it('runs along the boards, from a different place on each', () => {
    const fract = (v: number): number => v - Math.floor(v);
    const board = (place: Vector3, size: Vector3): number[] => {
      const t = new Vector2(1, 1);
      layUv(t, new Vector3(0, 1, 0), { ...upright, size, place }, new Vector3(), 'board');
      return t.toArray();
    };
    // 1,06 m x 50 = 53, 0,2 m x 50 = 10: the numbers the shader reads.
    const seed = Math.sin(10 * 26.651 + 5 * 8.233 + 53 * 47.719);
    const [u = 0, v = 0] = board(new Vector3(0.2, 0.1, 1.06), new Vector3(3, 0.027, 0.14));
    expect(u).toBeCloseTo(3 * 0.45 + 7 * fract(seed * 397.585), 6);
    expect(v).toBeCloseTo(0.14 + 7 * fract(seed * 114.731), 6);
    // Laid the other way, the grain follows the board.
    const [across = 0] = board(new Vector3(0.2, 0.1, 1.06), new Vector3(0.14, 0.027, 3));
    expect(across).toBeCloseTo(u, 6);
  });

  it('gives each board a tone of its own', () => {
    const tones = Array.from({ length: 40 }, (_, i) => toneOf(new Vector3(0.14 * i, 0.1, 1)));
    expect(Math.min(...tones)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...tones)).toBeLessThan(1);
    expect(new Set(tones.map((t) => Math.floor(t * 3))).size).toBe(3);
  });
});

/* --------------------------------------------------------------- the pool */

describe('a pool on the lawn of the client', () => {
  const resolved = (over: Record<string, unknown> = {}) => resolvePool(params('piscine', over) as Parameters<typeof resolvePool>[0]);

  it('is painted flat: nothing is left under the ground', () => {
    withCanvas();
    for (const over of [{}, { shape: 'freeform' }, { shape: 'roman' }, { safety: 'cover' }, { bottom: 'flat', stairs: false }, { robot: true, lights: true }]) {
      const p = resolved(over);
      const flat = flatPool(p, productOf(p).model, 256);
      if (!flat) throw new Error('no basin');
      const water = flat.model.polys.find((poly) => poly.mat === 'water');
      expect((water?.p[1] ?? 0) - flat.floor).toBeCloseTo(0.012, 6);
      expect([...flat.model.parts, ...flat.model.polys].some((piece) => /^(pool-|water-deep|skimmer|robot)/.test(piece.mat))).toBe(false);
      const baked: Baked = bakeForViewer(p);
      expect(extent(baked.group).min[1]).toBeCloseTo(0, 6);
      // The coping keeps a relief above the water.
      expect(extent(baked.group, /^coping$/).max[1]).toBeGreaterThan(0.045);
    }
  });

  it('lies in the ground for the viewers that can hide it, seen through an opening under the coping', () => {
    withCanvas();
    const p = resolved();
    const dug = dugPool(p, productOf(p).model, 256);
    const basin = basinLayout(p);
    if (!dug || !basin) throw new Error('no basin');
    const [water, edge, outside] = [basin.water, dug.opening, basin.coping].map((outline) => polygonBounds(outline));
    if (!water || !edge || !outside) throw new Error('no bounds');
    expect(edge.x0).toBeLessThan(water.x0);
    expect(edge.x0).toBeGreaterThan(outside.x0);
    expect(edge.z1).toBeGreaterThan(water.z1);
    expect(edge.z1).toBeLessThan(outside.z1);
    // Walls down to the water, and nothing under it: the sheet is opaque.
    const pieces = [...dug.model.parts, ...dug.model.polys].map((piece) => piece.mat);
    expect(pieces).toContain('pool-wall');
    expect(pieces.some((mat) => /^(pool-floor|pool-line|water-deep|robot)/.test(mat))).toBe(false);
    expect(dug.model.materials.water?.kind).toBe('solid');
  });

  it('shows what lies in the water, from the lowest to the highest', () => {
    for (const over of [{ robot: true, stairs: true }, { robot: true, shape: 'roman' }, { robot: false, stairs: true, shape: 'freeform' }]) {
      const p = resolved(over);
      const basin = basinLayout(p);
      if (!basin) throw new Error('no basin');
      const line = basin.levels.water - GROUND_DROP;
      const pieces = sunk(productOf(p).model, line);
      expect(pieces.some(({ mat }) => mat === 'robot')).toBe(over.robot);
      expect(pieces.filter(({ mat }) => mat === 'pool-wall').length).toBeGreaterThanOrEqual(3);
      expect(pieces.map(({ top }) => top)).toEqual(pieces.map(({ top }) => top).sort((a, b) => a - b));
      const water = polygonBounds(basin.water);
      for (const { mat, outline, top } of pieces) {
        expect(top, mat).toBeLessThan(line);
        const box = polygonBounds([...outline]);
        expect(box.x1, mat).toBeGreaterThan(water.x0);
        expect(box.x0, mat).toBeLessThan(water.x1);
        expect(box.z0, mat).toBeGreaterThanOrEqual(water.z0 - 1e-6);
        expect(box.z1, mat).toBeLessThanOrEqual(water.z1 + 1e-6);
      }
    }
  });

  it('follows the water of the scene: change `lightNet` and `paintWater` with it', () => {
    const material = new MeshStandardMaterial();
    shadeStudio(material, { plan: new SitePlan(), matter: 'water' });
    const shader = { uniforms: {}, vertexShader: '', fragmentShader: '#include <opaque_fragment>' };
    material.onBeforeCompile(shader as never, null as never);
    for (const line of [
      'at = at * 2.7 + 1.5 * sin( at.yx * vec2( 1.7, 1.3 ) + vec2( 0.0, 1.0 ) ) + 0.6 * sin( at.yx * 3.1 );',
      'vec2 i = at;',
      'for ( int n = 1; n < 5; n ++ ) {',
      'float t = 7.0 + waterFloor.z * ',
      'i = at + vec2( cos( t - i.x ) + sin( t + i.y ), sin( t - i.y ) + cos( t + i.x ) );',
      'vec2 k = vec2( sin( i.x + t ), cos( i.y + t ) );',
      'net += 0.8 * abs( k.x * k.y ) / ( length( k ) + 1e-3 );',
      'net = pow( abs( 1.17 - pow( net * 0.25, 1.4 ) ), 7.0 );',
      'float murk = 1.0 - exp( depth / under.y * 0.5 );',
      'vec3 tint = light * mix( diffuseColor.rgb, waterDeep, saturate( depth * 0.4 ) );',
      'float a = mix( 0.18 + 0.72 * murk, 1.0, mirror );',
      'light * net * 0.3 * ( 1.0 - murk ) / a',
    ]) expect(shader.fragmentShader).toContain(line);
    // What a graphics card gives when it runs these lines, clock stopped.
    for (const [x, z, light] of [[1.3, -0.7, 0.04394], [-2.45, 1.1, 0.178], [-3.9, -1.9, 0.20858], [0.41, 0.93, 0.60637], [-1.17, 0.26, 0.1568]] as const) expect(lightNet(x, z)).toBeCloseTo(light, 2);

    // Both faces of the sheet are drawn, one over the other: hence the `cover` of `waterColour`.
    withCanvas();
    const scene = new Scene();
    const live = new PartRenderer(scene, true, { dress: () => undefined }, new Live());
    live.sync(productOf(resolved()).model);
    const sheets: MeshStandardMaterial[] = [];
    scene.traverse((object) => {
      if (object instanceof Mesh && (object.material as MeshStandardMaterial).normalMap) sheets.push(object.material as MeshStandardMaterial);
    });
    expect(sheets.map(({ transparent, side, forceSinglePass }) => [transparent, side, forceSinglePass])).toEqual([[true, DoubleSide, false]]);
    live.dispose();
    // The screen of `onScreen`.
    const stage = readFileSync(join(import.meta.dirname, '../src/three/stage.ts'), 'utf8');
    expect(stage).toContain('toneMapping = NeutralToneMapping;');
    expect(stage).toContain('toneMappingExposure = 1.08;');
  });

  it('has the colours of the scene, robot included', () => {
    // Read on two pictures of the demo seen from above, with and without the robot, 1.41 m deep, for four liners.
    const measured = {
      white: [[114, 204, 231], [83, 174, 202]],
      'liner-blue': [[82, 163, 223], [74, 142, 194]],
      'liner-sand': [[114, 198, 187], [81, 170, 169]],
      'liner-grey': [[105, 159, 178], [82, 137, 157]],
    };
    for (const [finish, wanted] of Object.entries(measured)) {
      const { materials } = productOf(resolved({ finish, robot: true })).model;
      const colour = (id: string): string => materials[id]?.color ?? '';
      const { shown, cover } = waterColour(colour('water'), colour('water-deep'), 1.41);
      ['pool-floor', 'robot'].forEach((mat, i) => {
        const under = sunkColour(colour(mat));
        shown(0.21).forEach((v, c) => {
          const value = 255 * (cover * v + (1 - cover) * (under[c] ?? 0));
          expect(Math.abs(value - (wanted[i]?.[c] ?? 0)), `${finish} ${mat} ${c}`).toBeLessThan(4);
        });
      });
    }
  });

  it('is painted in the colours that show the same thing under the same light', () => {
    for (const light of [[0.02, 0.05, 0.3], [0.09, 0.4, 0.55], [0.3, 0.7, 0.72], [0.5, 1.1, 1.3]]) {
      const rgb = Float32Array.from(onScreen(light));
      behindScreen(rgb);
      light.forEach((v, c) => expect(Math.abs((rgb[c] ?? 0) - v), `${v}`).toBeLessThan(0.012));
    }
  });
});

/* -------------------------------------------------------------- the phones */

describe('what the device can do', () => {
  const page = (ar: boolean, userAgent: string, more: Record<string, unknown> = {}): void => {
    vi.stubGlobal('document', { createElement: () => ({ relList: { supports: (token: string) => ar && token === 'ar' } }) });
    vi.stubGlobal('navigator', { userAgent, ...more });
  };
  class Session {
    requestHitTestSource(): void {}
  }
  const xr = (supported: () => Promise<boolean>) => ({ xr: { isSessionSupported: vi.fn(supported) } });
  const ANDROID = 'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Mobile Safari/537.36';
  const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';

  it('opens the viewer of the iPhone from Safari and from Chrome', async () => {
    page(true, `${IPHONE} Version/26.1 Mobile/15E148 Safari/604.1`);
    expect(await arRoute()).toBe('quick-look');
    page(false, `${IPHONE} CriOS/143.0.7499.38 Mobile/15E148 Safari/604.1`);
    expect(await arRoute()).toBe('quick-look');
  });

  it('shows nothing in the browsers built into other applications of the iPhone', async () => {
    page(false, `${IPHONE} Mobile/15E148 Instagram 408.0.0.28.71`);
    expect(await arRoute()).toBeNull();
  });

  it('opens a session on Android when the camera and the floor are within reach', async () => {
    vi.stubGlobal('XRSession', Session);
    const ready = xr(() => Promise.resolve(true));
    page(false, ANDROID, ready);
    expect(await arRoute()).toBe('webxr');
    expect(ready.xr.isSessionSupported).toHaveBeenCalledWith('immersive-ar');
    page(false, ANDROID, xr(() => Promise.resolve(false)));
    expect(await arRoute()).toBeNull();
    // Forbidden by the page that holds this one.
    page(false, ANDROID, xr(() => Promise.reject(new Error('SecurityError'))));
    expect(await arRoute()).toBeNull();
  });

  it('tells a camera that stays closed from a model that fails', async () => {
    const onState = vi.fn();
    const options = { overlay: {} as HTMLElement, onState, onEnd: () => undefined };
    // The words of Chrome when the client refuses (xr_system.cc, OnRequestSessionReturned).
    const refused = () => Promise.reject(new DOMException('The specified session configuration is not supported.', 'NotSupportedError'));
    page(false, ANDROID, { xr: { requestSession: refused } });
    await expect(openArSession(params('pergola'), options)).rejects.toMatchObject({ name: 'NotAllowedError' });
    expect(onState).not.toHaveBeenCalled();

    const end = vi.fn(() => Promise.resolve());
    page(false, ANDROID, { xr: { requestSession: () => Promise.resolve({ addEventListener: () => undefined, end }) } });
    const broken = openArSession(params('pergola'), options);
    await expect(broken).rejects.not.toMatchObject({ name: 'NotAllowedError' });
    // Nothing is left behind: the camera is closed.
    expect(end).toHaveBeenCalledOnce();
  });

  it('shows nothing on a computer, nor without hit tests', async () => {
    page(false, 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)');
    expect(await arRoute()).toBeNull();
    vi.stubGlobal('XRSession', class {});
    page(false, ANDROID, xr(() => Promise.resolve(true)));
    expect(await arRoute()).toBeNull();
  });
});

describe('what every visitor loads', () => {
  it('knows whether to show the button without three, the exporter or the session', () => {
    const src = join(import.meta.dirname, '../src');
    const loaded = new Set<string>();
    const load = (file: string): void => {
      if (loaded.has(file)) return;
      loaded.add(file);
      for (const [, from = ''] of readFileSync(file, 'utf8').matchAll(/^(?:import|export) (?!type\b)[^;]*?from '([^']+)'/gm)) {
        expect(from, relative(src, file)).toMatch(/^\./);
        load(resolve(dirname(file), `${from}.ts`));
      }
    };
    load(join(src, 'index.ts'));
    const mine = [...loaded].map((file) => relative(src, file)).filter((file) => file.startsWith('ar'));
    expect(mine.sort()).toEqual(['ar/index.ts', 'ar/support.ts']);
    expect([...loaded].some((file) => file.startsWith(join(src, 'three')))).toBe(false);
  });
});

describe('what the viewer of the iPhone is told', () => {
  it('forbids pinching at real size only', () => {
    expect(viewerHints(true, undefined)).toBe('allowsContentScaling=0');
    expect(viewerHints(false, undefined)).toBe('');
  });

  it('carries the price in a form the address accepts', () => {
    const hints = viewerHints(true, { action: 'Revenir au prix', title: 'Pergola & store', subtitle: '4 m x 4 m', price: '9 400 €', onAction: () => undefined });
    expect(hints).not.toMatch(/[ €&](?!callTo|checkout|price)/);
    const read = new URLSearchParams(hints);
    expect(read.get('allowsContentScaling')).toBe('0');
    expect(read.get('callToAction')).toBe('Revenir au prix');
    expect(read.get('checkoutTitle')).toBe('Pergola & store');
    expect(read.get('checkoutSubtitle')).toBe('4 m x 4 m');
    expect(read.get('price')).toBe('9 400 €');
  });
});

/* ------------------------------------------------------------ hand and eye */

describe('the hand of the client', () => {
  const ray = (degrees: number) => ({ x: Math.sin((degrees * Math.PI) / 180), y: -0.4, z: -Math.cos((degrees * Math.PI) / 180) });

  it('touches when the finger barely moves, turns when it slides', () => {
    const still = new Swipe(ray(5));
    expect(still.move(ray(5.8))).toBe(0);
    expect(still.move(ray(4.4))).toBe(0);
    expect(still.dragged).toBe(false);

    const slide = new Swipe(ray(-10));
    const turns = [-6, 0, 10].map((degrees) => slide.move(ray(degrees)));
    expect(slide.dragged).toBe(true);
    // Twenty degrees of the view, to the right: a quarter turn, the way the finger goes.
    expect(turns.every((turn) => turn > 0)).toBe(true);
    expect(turns.reduce((sum, turn) => sum + turn, 0)).toBeCloseTo((20 * Math.PI * 4.5) / 180, 6);
  });

  it('puts the product on floors, not on walls', () => {
    expect(isFloor({ x: 0, y: 1, z: 0 })).toBe(true);
    expect(isFloor({ x: 0.1, y: 0.97, z: 0.2 })).toBe(true);
    expect(isFloor({ x: 1, y: 0.1, z: 0 })).toBe(false);
    expect(isFloor({ x: 0, y: -1, z: 0 })).toBe(false);
  });

  it('shows the front of the product to the client', () => {
    const front = (yaw: number) => new Vector3(0, 0, 1).applyAxisAngle(new Vector3(0, 1, 0), yaw);
    for (const camera of [new Vector3(0, 1.6, 3), new Vector3(2, 1.6, 0), new Vector3(-1, 1.6, -4)]) {
      const place = new Vector3(0.5, 0, -1);
      const way = camera.clone().sub(place).setY(0).normalize();
      expect(front(facing(place, camera)).dot(way)).toBeCloseTo(1, 9);
    }
  });

  it('settles without going past the end', () => {
    expect([settle(-1), settle(0), settle(1), settle(4)]).toEqual([0, 0, 1, 1]);
    expect(settle(0.5)).toBeGreaterThan(0.5);
  });
});

describe('colours', () => {
  it('stay the ones chosen by the client', () => {
    withCanvas();
    for (const color of ['#383e42', '#f4f4f2']) {
      const { group } = bakeForViewer(params('pergola', { color }));
      const mesh = group.children.find((child) => child.name === 'structure') as Mesh<never, MeshStandardMaterial>;
      expect(`#${mesh.material.color.getHexString()}`).toBe(color);
    }
  });
});
