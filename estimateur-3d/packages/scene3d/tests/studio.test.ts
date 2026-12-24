import { MeshPhysicalMaterial, MeshStandardMaterial, ShaderLib, UniformsUtils } from 'three';
import type { DataTexture, WebGLProgramParametersWithUniforms } from 'three';
import { describe, expect, it } from 'vitest';
import { squeezeGlsl } from '../scripts/squeeze-glsl.mjs';
import { defaultSceneParams, resolveParams } from '../src/index';
import type { PresetName, SceneParams, ScenePreset } from '../src/index';
import { grassSpots, groundLevel, printOf, printOfPoly, siteShade } from '../src/layout/site';
import type { SiteShade } from '../src/layout/site';
import { SITE_MATERIALS } from '../src/model/common';
import { buildModel } from '../src/model/index';
import { pierced } from '../src/model/interior';
import type { MaterialSpec, Part, SceneModel } from '../src/model/parts';
import { treeSpots } from '../src/three/foliage';
import { roomEnvironment, skyEnvironment } from '../src/three/light';
import { SHADOW_PARS, SitePlan, shadeStudio } from '../src/three/shading';
import { lampOf } from '../src/three/stage';
import { surfaceOf } from '../src/three/surfaces';

const PRESETS: ScenePreset[] = [
  { family: 'frame', preset: 'pergola' },
  { family: 'frame', preset: 'carport' },
  { family: 'glazed', preset: 'veranda' },
  { family: 'fence', preset: 'cloture' },
  { family: 'energy', preset: 'house-energy' },
  { family: 'energy', preset: 'floorplan' },
  { family: 'energy', preset: 'roof' },
  { family: 'building', preset: 'immobilier' },
  { family: 'ground', preset: 'terrasse' },
  { family: 'pool', preset: 'piscine' },
  { family: 'interior', preset: 'joinery' },
  { family: 'interior', preset: 'kitchen' },
  { family: 'interior', preset: 'bathroom' },
  { family: 'roof', preset: 'toiture' },
  { family: 'volume', preset: 'extension' },
];

/** Settings that change the shape of each scene, on top of its default ones. */
const OTHERS: Record<PresetName, object[]> = {
  pergola: [{ width: 7, depth: 6, roof: 'canvas', sides: { left: 'zip-screen', front: 'glass', right: 'slats' }, led: true, heater: true }, { width: 2, depth: 2, mount: 'freestanding', roof: 'wood' }],
  carport: [{ width: 8, vehicles: 3, roof: 'solar', mount: 'wall', sideWalls: { right: true, back: true } }, { width: 3, vehicles: 1, vehicleKind: 'van', mount: 'between-walls', roof: 'steel-deck' }],
  veranda: [{ width: 8, depth: 5, shape: 'l-shape', roof: 'mixed', opening: 'hinged', openAmount: 1 }, { width: 2, depth: 2, shape: 'cut-corner', roof: 'glass' }],
  cloture: [{ length: 80, type: 'wall-railing', gate: { kind: 'sliding', width: 4, open: 1 }, pedestrianGate: true }, { length: 6, type: 'wood', gate: undefined, pillars: false }],
  'house-energy': [{ floorArea: 300, emitters: 'underfloor', hotWaterTank: true, unitType: 'split', powerKw: 16, oldHeating: 'boiler-and-tank' }, { floorArea: 40, housing: 'apartment' }],
  floorplan: [{ rooms: [60, 50, 40, 30, 20, 10, 5, 60].map((area) => ({ area })), unitKind: 'cassette', outdoor: 'balcony', darkUnits: true }, { rooms: [{ area: 5 }], housing: 'apartment', outdoor: 'roof' }],
  roof: [{ roofShape: 'hip', panArea: 80, pitch: 45, facing: 'south-east', battery: true }, { roofShape: 'flat', panArea: 20 }, { roofShape: 'shed', facing: 'east-west', battery: true }],
  immobilier: [{ area: 500, rooms: 15, storeys: 3, plot: 5000, style: 'traditional', garden: true, terrace: true, balcony: true, parking: true }, { kind: 'apartment', area: 30, floor: 4, balcony: true }],
  terrasse: [{ length: 15, width: 10, shape: 'l-shape', material: 'stone', raised: true, railing: 40, steps: 6, lights: 12, planter: true, lawn: 300, path: true }, { terrace: false, lawn: 200, lawnKind: 'turf' }],
  piscine: [{ length: 12, width: 6, shape: 'freeform', safety: 'enclosure', heatPump: true, robot: true, deck: 50, deckMaterial: 'composite' }, { spa: { seats: 5, kind: 'freestanding' } }],
  joinery: [
    { items: [{ kind: 'bay', count: 2, width: 4, height: 2.6, opening: 'sliding' }, { kind: 'entrance-door', count: 1 }, { kind: 'shutter', count: 4 }], material: 'wood', shutter: 'solar', openAmount: 0.5 },
    { items: [{ kind: 'french-window', count: 3, opening: 'casement' }], shutter: 'electric', shutterClosure: 1 },
  ],
  kitchen: [{ layout: 'u-shape', wallA: 4, wallB: 3, wallC: 3, fronts: 'solid-wood', newFloor: true, splashback: true }, { layout: 'island', wallUnits: 'none', columns: 3, appliances: 'none' }],
  bathroom: [{ area: 12, shape: 'attic', bathing: 'both', doubleBasin: true, wc: 'wall-hung', walls: 'tiles', floor: 'vinyl' }, { area: 3, bathing: 'bathtub', wc: 'none', walls: 'paint', newFloor: true }],
  toiture: [{ shape: 'complex', groundArea: 200, pitch: 45, covering: 'slate', storeys: 3, roofWindows: 6, dormers: 2, chimneys: 2, gutters: false, insulation: 'sarking', cutaway: 1 }, { shape: 'flat', gutters: false }, { shape: 'hip', gutters: false }],
  extension: [{ kind: 'raised-storey', area: 60, roof: 'gable', cladding: 'render', bays: 2 }, { kind: 'garage', area: 20, roof: 'shed' }, { kind: 'timber-house', area: 120, roof: 'gable' }],
};

const SCENES = PRESETS.flatMap((preset) =>
  [{}, ...OTHERS[preset.preset]].map((more, i) => [`${preset.preset} ${i}`, resolveParams({ ...defaultSceneParams(preset), ...more } as SceneParams)] as const),
);

/** Pieces that the decor draws again: walls and openings of the house, cars, floors, the toilet. */
const REDRAWN = /^(wall|facade|plinth|roof-edge|window|window-frame|opening|door|entrance-door|battery|car-.*|floor-joint|kitchen-floor|bath-floor|ceramic|ghost|gravel)$/;

const sorted = (parts: readonly Part[]): string[] => parts.map((p) => JSON.stringify([p.mat, p.shape, p.p, p.s, p.r ?? null])).sort();

describe('decor of the studio look', () => {
  it.each(SCENES)('leaves the product, the framing and the plain drawing alone: %s', (_, params) => {
    const plain = buildModel(params);
    const studio = buildModel(params, 'studio');
    expect(studio.focus).toEqual(plain.focus);
    expect(studio.bounds).toEqual(plain.bounds);
    expect(studio.ground).toEqual(plain.ground);
    expect(plain.parts.some((p) => p.mat.startsWith('decor-'))).toBe(false);
    const there = new Set(sorted(studio.parts));
    expect(sorted(plain.parts.filter((p) => !REDRAWN.test(p.mat))).filter((p) => !there.has(p))).toEqual([]);
    expect(studio.polys).toEqual(expect.arrayContaining(plain.polys));
  });

  it.each(SCENES)('only adds materials named decor- or already used by the setting: %s', (_, params) => {
    const plain = buildModel(params);
    const studio = buildModel(params, 'studio');
    for (const { mat } of [...studio.parts, ...studio.polys]) {
      expect(studio.materials[mat], mat).toBeDefined();
      if (!plain.materials[mat]) expect(mat.startsWith('decor-') || mat in SITE_MATERIALS, mat).toBe(true);
    }
    for (const { mat, p, s, r } of studio.parts) {
      expect([...p, ...s, ...(r ?? [])].every(Number.isFinite), mat).toBe(true);
      expect(Math.min(...s), `${mat} ${s.join()}`).toBeGreaterThan(0);
    }
    expect(buildModel(params, 'studio')).toEqual(studio);
  });

  it('keeps a rounded toilet on its spot, whatever its wall', () => {
    let seen = 0;
    for (const area of [3, 4.5, 6, 9, 14]) {
      for (const shape of ['rectangle', 'l-shape', 'attic'] as const) {
        for (const wc of ['floor', 'wall-hung'] as const) {
          const params = resolveParams({ ...defaultSceneParams({ family: 'interior', preset: 'bathroom' }), area, shape, wc } as SceneParams);
          const studio = buildModel(params, 'studio');
          const kept = new Set(sorted(studio.parts));
          const boxes = buildModel(params).parts.filter((p) => p.mat === 'ceramic' && !kept.has(sorted([p])[0] as string)).map(printOf);
          const rounds = studio.polys.filter((poly) => poly.key.startsWith('wc-')).map(printOfPoly);
          expect(rounds.length > 0).toBe(boxes.length > 0);
          if (boxes.length === 0) continue;
          seen++;
          for (const side of ['x0', 'z0', 'x1', 'z1', 'y0', 'y1'] as const) {
            const edge = (prints: typeof boxes): number => (side.endsWith('0') ? Math.min : Math.max)(...prints.map((p) => p[side]));
            expect(Math.abs(edge(rounds) - edge(boxes)), `${wc} ${area} ${shape} ${side}`).toBeLessThan(0.07);
          }
        }
      }
    }
    expect(seen).toBeGreaterThan(6);
  });
});

/* ------------------------------------------------------------- site plan */

const matte: MaterialSpec = { kind: 'solid', color: '#888888', castShadow: true };
const scene = (parts: Part[], materials: Record<string, MaterialSpec> = {}): SceneModel => ({
  parts,
  polys: [],
  materials: { thing: matte, ...materials },
  ground: { y: 0, color: '#ffffff' },
  timeOfDay: 15,
  focus: { min: [-2, 0, -2], max: [2, 2, 2] },
  bounds: { min: [-2, 0, -2], max: [2, 2, 2] },
});
const block = (mat: string, p: Part['p'], s: Part['s']): Part => ({ mat, shape: 'box', p, s });

/** Shade of a level at a place, 0 to 1. */
function shadeAt(shade: SiteShade, level: number, x: number, z: number): number {
  const i = Math.floor(((x - shade.x) / shade.width) * shade.columns);
  const j = Math.floor(((z - shade.z) / shade.depth) * shade.rows);
  return (shade.data[(j * shade.columns + i) * 4 + level] ?? Number.NaN) / 255;
}

describe('contact shade', () => {
  it('is dark at the foot of what stands on the ground, gone a few steps away', () => {
    const shade = siteShade(scene([block('thing', [0, 0.5, 0], [1, 1, 1])]));
    expect(shade.levels[0]).toBe(0);
    expect(shadeAt(shade, 0, 0.52, 0)).toBeGreaterThan(0.25);
    expect(shadeAt(shade, 0, 1, 0)).toBeLessThan(shadeAt(shade, 0, 0.6, 0));
    expect(shadeAt(shade, 0, 3, 3)).toBe(0);
  });

  it('is deeper under a low table than under a high roof, and glass hides nothing', () => {
    const under = (mat: string, y: number): number => shadeAt(siteShade(scene([block(mat, [0, y, 0], [2, 0.05, 2])], { glass: { kind: 'glass', color: '#ffffff' } })), 0, 0, 0);
    expect(under('thing', 0.5)).toBeGreaterThan(under('thing', 2.5));
    expect(under('thing', 2.5)).toBeGreaterThan(0.05);
    expect(under('glass', 2.5)).toBe(0);
  });

  it('is the same each time, for any part of a model', () => {
    const model = buildModel(resolveParams(defaultSceneParams({ family: 'frame', preset: 'pergola' })), 'studio');
    expect(siteShade(model)).toEqual(siteShade(model));
    for (const parts of [[], model.parts.slice(0, 1), model.parts.slice(0, 40)]) expect(siteShade({ ...model, parts }).data.length).toBeGreaterThan(0);
  });
});

describe('tufts of grass', () => {
  const slab = (w: number): SceneModel => scene([block('thing', [0, 0, 0], [w, 0.1, 2])]);

  it('grow along what is built, never on it', () => {
    const spots = grassSpots(slab(2), 900);
    expect(spots.length).toBeGreaterThan(40);
    expect(spots.length).toBeLessThanOrEqual(900);
    for (const { x, y, z, size } of spots) {
      expect(Math.abs(x) > 1 || Math.abs(z) > 1).toBe(true);
      expect(y).toBe(0);
      expect(size).toBeLessThan(0.16);
    }
  });

  it('stay where they are when the product grows', () => {
    const places = (w: number): string[] => grassSpots(slab(w), 5000).filter((s) => s.x < -1.3 && s.x > -2.4 && Math.abs(s.z) > 1.2).map((s) => `${s.x},${s.z}`);
    const later = new Set(places(2.2));
    const before = places(2);
    expect(before.length).toBeGreaterThan(5);
    expect(before.filter((s) => later.has(s)).length).toBe(before.length);
  });

  it('leave the water and its surround alone', () => {
    const model = buildModel(resolveParams(defaultSceneParams({ family: 'pool', preset: 'piscine' })), 'studio');
    const water = model.polys.find((poly) => poly.mat === 'water');
    const [x, z] = [water?.p[0] ?? 0, water?.p[2] ?? 0];
    for (const spot of grassSpots(model, 2000)) {
      expect(spot.y).toBeGreaterThanOrEqual(groundLevel(model) - 1e-9);
      expect(Math.hypot(spot.x - x, spot.z - z) > 0.5).toBe(true);
    }
  });
});

describe('trees', () => {
  it('stand behind the product or beside it, never in front', () => {
    const spots = treeSpots({ min: [-3, 0, -3], max: [3, 3, 3] });
    expect(spots.length).toBeGreaterThan(1);
    for (const { x, z } of spots) expect(z < 3 || Math.abs(x) > 3).toBe(true);
  });
});

/* ---------------------------------------------------- light and surfaces */

describe('light of the studio', () => {
  it.each([['garden', skyEnvironment], ['room', roomEnvironment]])('is a small finite map, computed without a renderer: %s', (_, make) => {
    const { texture, dispose } = make();
    const faces = texture.image as unknown as Array<{ mipmaps: Array<{ width: number; data: Uint16Array }> }>;
    expect(faces).toHaveLength(6);
    for (const { mipmaps } of faces) {
      expect(mipmaps.map((m) => m.width)).toEqual([64, 32, 16, 8]);
      // Half floats: 0x7c00 and above are infinite, or not numbers.
      for (const { data } of mipmaps) expect(data.every((v) => v < 0x7c00)).toBe(true);
    }
    expect((texture as { isPMREMTexture?: boolean }).isPMREMTexture).toBe(true);
    dispose();
  });
});

describe('surfaces', () => {
  const solid = (color: string, more: Partial<MaterialSpec> = {}): MaterialSpec => ({ kind: 'solid', color, ...more });

  it('keep the colours that were chosen', () => {
    for (const color of ['#383e42', '#f5f5f5', '#93a58f', '#7a2f2a', '#2f5d3a']) {
      for (const id of ['structure', 'front', 'panel', 'wall', 'tiles', 'pool-floor', 'slat']) expect(surfaceOf(id, solid(color)).color, `${id} ${color}`).toBeUndefined();
    }
  });

  it('tell the matters apart', () => {
    expect(surfaceOf('house-roof', solid('#a65b40', { roughness: 0.85 })).pattern).toBe('clay-tile');
    expect(surfaceOf('house-roof', solid('#434b57', { roughness: 0.7 })).pattern).toBe('slate');
    expect(surfaceOf('new-roof', solid('#7c848a', { roughness: 0.5 })).pattern).toBeUndefined();
    expect(surfaceOf('deck-0', solid('#9b7048', { surface: 'wood' })).pattern).toBe('wood');
    expect(surfaceOf('floor', solid('#cfcbc2')).pattern).toBeUndefined();
    expect(surfaceOf('window', solid('#5d6b75')).matter).toBe('pane');
    expect(surfaceOf('glass', { kind: 'glass', color: '#ffffff' }).matter).toBe('glass');
  });
});

/* -------------------------------------------------------------- programs */

/** What three gives to `onBeforeCompile`. */
function compiled(material: MeshStandardMaterial): { vertexShader: string; fragmentShader: string } {
  const { vertexShader, fragmentShader, uniforms } = ShaderLib.standard;
  const shader = { vertexShader, fragmentShader, uniforms: UniformsUtils.clone(uniforms) };
  material.onBeforeCompile(shader as unknown as WebGLProgramParametersWithUniforms, undefined as never);
  return shader;
}

describe('programs of the studio', () => {
  it('find every place they are hooked to in the shaders of three', () => {
    const material = new MeshStandardMaterial();
    shadeStudio(material, { plan: new SitePlan(), batch: true, matter: 'pane' });
    const { vertexShader, fragmentShader } = compiled(material);
    for (const word of ['attribute vec4 finish', 'partSeed = fract', 'vSite = vec4']) expect(vertexShader).toContain(word);
    for (const word of ['float siteShade', 'vFaceU.w', 'metalnessFactor = vFinish.y', 'nonPerturbedNormal', 'float open =', 'STUDIO_PANE', 'STUDIO_WATER', 'STUDIO_GLASS']) expect(fragmentShader).toContain(word);
    // The nine taps took the place of the random disc.
    expect(SHADOW_PARS).toContain('wu[ i ] * wv[ j ]');
    expect(SHADOW_PARS.match(/#if|#elif|#else|#endif/g)?.filter((w) => w === '#if').length).toBe(SHADOW_PARS.match(/#endif/g)?.length);
  });

  it('leave its own defines to real glass, however many times it is dressed', () => {
    const material = new MeshPhysicalMaterial();
    const plan = new SitePlan();
    shadeStudio(material, { plan, across: true });
    shadeStudio(material, { plan, matter: 'glass' });
    expect(material.defines).toEqual({ STANDARD: '', PHYSICAL: '', STUDIO_GLASS: '' });
  });

  it('get the new plan of a site in the same uniforms', () => {
    const plan = new SitePlan();
    const { siteMap } = plan.uniforms;
    const small = siteShade(scene([block('thing', [0, 0.5, 0], [1, 1, 1])]), 32);
    plan.set(small);
    const first: DataTexture = siteMap.value;
    plan.set({ ...small, data: small.data.slice() });
    expect(siteMap.value).toBe(first);
    plan.set(siteShade(scene([block('thing', [0, 0.5, 0], [1, 1, 1])]), 48));
    expect(siteMap.value).not.toBe(first);
  });
});

describe('evening', () => {
  const lamp = (params: ScenePreset, timeOfDay: number): [number, number, number, number] => lampOf(buildModel(resolveParams({ ...params, timeOfDay } as SceneParams), 'studio'));

  it('lights the lamps of the product, not those of a day scene', () => {
    const pergola: ScenePreset = { family: 'frame', preset: 'pergola' };
    const lit = { ...pergola, led: true } as ScenePreset;
    expect(lamp(lit, 20)[3]).toBeGreaterThan(0);
    expect(lamp(lit, 15)[3]).toBe(0);
    expect(lamp(pergola, 20)[3]).toBe(0);
    // Under the roof, over the middle of the slab.
    const [x, y, z] = lamp(lit, 20);
    expect(Math.abs(x)).toBeLessThan(0.1);
    expect(y).toBeGreaterThan(2);
    expect(z).toBeGreaterThan(1);
  });

  it('is softer over the spots of a deck, and stays in the water of a pool', () => {
    const pergola = lamp({ family: 'frame', preset: 'pergola', led: true } as ScenePreset, 20)[3];
    const deck = lamp({ family: 'ground', preset: 'terrasse', lights: 8 } as ScenePreset, 20)[3];
    expect(deck).toBeGreaterThan(0);
    expect(deck).toBeLessThan(pergola);
    expect(lamp({ family: 'pool', preset: 'piscine', lights: true } as ScenePreset, 20)[3]).toBeLessThan(0);
    expect(lamp({ family: 'pool', preset: 'piscine', lights: false } as ScenePreset, 20)[3]).toBe(0);
  });
});

describe('squeezed programs', () => {
  const squeeze = (code: string): string => squeezeGlsl().renderChunk(code).code;

  it('lose their comments and spaces, not their meaning', () => {
    expect(squeeze('const a=`\n// note\nvec3 a = b - -c; /* more */\n#define PI 3.14\n  if ( a.x > 0.5 ) discard;\n`')).toBe('const a=`\nvec3 a=b- -c;\n#define PI 3.14\nif(a.x>0.5)discard;\n`');
    expect(squeeze('const b="\\nvec4 q = vec4( 1.0 );\\n#ifdef A\\n\\t#endif\\n"')).toBe('const b="\\nvec4 q=vec4(1.0);\\n#ifdef A\\n#endif\\n"');
  });

  it('leave the other strings alone', () => {
    for (const code of ['const t=`a - b\n c`;', 'const s="vec3 a = b;";', 'const u=`\nvec3 a = ${ b };\n`;']) expect(squeeze(code)).toBe(code);
  });
});

describe('front of the house in one piece', () => {
  it('has the openings of the plain one', () => {
    const wall = pierced('wall', -3, 3, 0, 2.7, 0, 0.3, [{ x0: -1, x1: 1, y0: 0, y1: 2.1 }]);
    expect(wall.outline).toHaveLength(4);
    expect(wall.holes).toHaveLength(1);
    expect(wall.key).not.toBe(pierced('wall', -3, 3, 0, 2.7, 0, 0.3, []).key);
  });
});
