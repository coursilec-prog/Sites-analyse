/**
 * Every value a visitor can pick must give the 3D view parameters it understands: known
 * enum members, numbers inside the documented ranges (nothing is silently clamped), hex colours.
 */
import { createJourneyState, isFieldVisible, resolveFieldOptions } from '@e3d/core';
import type { EstimatorInput, FieldDef, TradeTemplate } from '@e3d/core';
import { describeScene, renderFallbackSvg, resolveParams } from '@e3d/scene3d';
import type { SceneParams } from '@e3d/scene3d';
import { describe, expect, it } from 'vitest';
import { scenePresetOf, toSceneParams } from '../src/scene-adapter';
import { demos, loadDemo } from './fixtures';
import type { DemoFixture } from './fixtures';

const ENUMS: Record<string, Record<string, readonly string[]>> = {
  pergola: { roof: ['louvers', 'fixed', 'canvas', 'wood'], mount: ['wall', 'freestanding'] },
  carport: {
    material: ['aluminium', 'wood', 'steel'],
    roof: ['polycarbonate', 'steel-deck', 'solar'],
    mount: ['freestanding', 'wall', 'between-walls'],
    vehicleKind: ['car', 'van'],
  },
  veranda: {
    shape: ['rectangle', 'l-shape', 'cut-corner'],
    roof: ['glass', 'polycarbonate', 'insulated', 'mixed'],
    structure: ['aluminium', 'pvc', 'wood', 'steel'],
    opening: ['sliding', 'pocket', 'hinged'],
  },
  cloture: { type: ['mesh-panel', 'aluminium-slats', 'wood', 'composite', 'wall-railing'] },
  'house-energy': {
    housing: ['house', 'apartment'],
    emitters: ['radiators', 'underfloor'],
    unitType: ['split', 'monobloc'],
    oldHeating: ['none', 'boiler', 'boiler-and-tank'],
  },
  floorplan: {
    unitKind: ['wall', 'console', 'cassette', 'ducted'],
    outdoor: ['ground', 'wall', 'balcony', 'roof'],
    housing: ['house', 'apartment'],
  },
  roof: {
    roofShape: ['gable', 'hip', 'flat', 'shed'],
    facing: ['south', 'south-east', 'east-west'],
  },
  immobilier: { kind: ['house', 'apartment'], style: ['traditional', 'postwar', 'suburban', 'contemporary'] },
  terrasse: {
    shape: ['rectangle', 'l-shape'],
    material: ['pine', 'exotic', 'composite', 'porcelain', 'stone', 'concrete'],
    lawnKind: ['seeded', 'turf'],
  },
  piscine: {
    shape: ['rectangle', 'rounded', 'roman', 'freeform'],
    bottom: ['flat', 'slope'],
    finish: ['white', 'liner-blue', 'liner-sand', 'liner-grey', 'liner-black', 'membrane', 'tiles'],
    safety: ['none', 'alarm', 'fence', 'slatted-cover', 'bar-cover', 'enclosure'],
    deckMaterial: ['concrete', 'composite', 'stone'],
  },
  joinery: {
    material: ['pvc', 'aluminium', 'wood', 'mixed'],
    glazing: ['double', 'triple', 'acoustic', 'security'],
    shutter: ['none', 'manual', 'electric', 'solar'],
    shutterOnlyDrive: ['manual', 'electric', 'solar'],
  },
  kitchen: {
    layout: ['straight', 'l-shape', 'u-shape', 'galley', 'island', 'peninsula'],
    wallUnits: ['none', 'partial', 'full'],
    island: ['plain', 'sink', 'hob'],
    fronts: ['melamine', 'laminate', 'lacquer', 'solid-wood'],
    worktop: ['laminate', 'wood', 'quartz', 'granite', 'ceramic'],
    appliances: ['none', 'essential', 'comfort', 'premium'],
  },
  bathroom: {
    shape: ['rectangle', 'l-shape', 'attic'],
    bathing: ['walk-in', 'low-tray', 'safe-shower', 'bathtub', 'both'],
    walls: ['tiles', 'panels', 'paint'],
    floor: ['tiles', 'vinyl'],
    range: ['essential', 'comfort', 'premium'],
    wc: ['wall-hung', 'floor', 'none'],
  },
  toiture: {
    shape: ['gable', 'hip', 'shed', 'flat', 'complex'],
    covering: ['clay-tile', 'concrete-tile', 'slate', 'metal', 'shingle'],
    insulation: ['none', 'sarking', 'under-rafters'],
  },
  extension: {
    kind: ['ground-floor', 'raised-storey', 'garage', 'glazed-room', 'timber-house'],
    roof: ['flat', 'shed', 'gable'],
    cladding: ['timber', 'render'],
  },
};
const SIDE_CLOSURES = ['none', 'zip-screen', 'glass', 'slats'];
const GATE_KINDS = ['swing', 'sliding'];
const GATE_STYLES = ['solid', 'open', 'semi-open'];
const PATH_MATERIALS = ['gravel', 'pavers', 'slabs', 'concrete'];
const SPA_KINDS = ['freestanding', 'inground'];
const JOINERY_KINDS = ['window', 'french-window', 'bay', 'entrance-door', 'shutter'];
const JOINERY_OPENINGS = ['casement', 'tilt-turn', 'sliding', 'fixed', 'pocket'];
const BATHROOM_SAFETY = ['seat', 'grab-bars', 'pivot-door', 'thermostatic', 'non-slip'];
const OPTION_TYPES = new Set(['cards', 'cards-multi', 'select', 'color']);
const NUMERIC_TYPES = new Set(['slider', 'stepper']);

/** Values a field can take: every option, both toggle states, the bounds and the middle of a range. */
function valuesOf(field: FieldDef, demo: DemoFixture): unknown[] {
  if (OPTION_TYPES.has(field.type)) {
    const ids = resolveFieldOptions(field, demo.client).map((option) => option.id);
    return field.type === 'cards-multi' ? [[], ...ids.map((id) => [id]), ids] : ids;
  }
  if (field.type === 'toggle') return [true, false];
  if (NUMERIC_TYPES.has(field.type)) {
    const min = field.min ?? 0;
    const max = field.max ?? min;
    const step = field.step ?? 1;
    const middle = min + Math.round((max - min) / 2 / step) * step;
    return [...new Set([min, middle, max])];
  }
  return [];
}

/**
 * An answer set in which `fieldId` is displayed, found by changing at most two other answers.
 * A field hidden in every such set is reported by the caller.
 */
function withVisible(template: TradeTemplate, demo: DemoFixture, base: EstimatorInput, fieldId: string): EstimatorInput | null {
  if (isFieldVisible(template, fieldId, base)) return base;
  const others = Object.values(template.fields).filter((field) => field.id !== fieldId);
  const single: EstimatorInput[] = [];
  for (const other of others) {
    for (const value of valuesOf(other, demo)) single.push({ ...base, [other.id]: value });
  }
  for (const candidate of single) if (isFieldVisible(template, fieldId, candidate)) return candidate;
  for (const candidate of single) {
    for (const other of others) {
      for (const value of valuesOf(other, demo)) {
        const next = { ...candidate, [other.id]: value };
        if (isFieldVisible(template, fieldId, next)) return next;
      }
    }
  }
  return null;
}

/** Every primitive handed to the scene must come back unchanged from `resolveParams`. */
function expectKept(given: unknown, resolved: unknown, path: string): void {
  if (given === null || given === undefined) return;
  if (typeof given === 'object') {
    expect(typeof resolved, path).toBe('object');
    for (const [key, value] of Object.entries(given)) expectKept(value, (resolved as Record<string, unknown> | null)?.[key], `${path}.${key}`);
    return;
  }
  if (typeof given === 'number') {
    expect(Number.isFinite(given), `${path} is finite`).toBe(true);
    expect(resolved, `${path} kept (not clamped)`).toBeCloseTo(given, 9);
    return;
  }
  expect(resolved, path).toBe(given);
}

function expectValid(params: SceneParams, context: string): void {
  const record = params as unknown as Record<string, unknown>;
  for (const [key, allowed] of Object.entries(ENUMS[params.preset] ?? {})) {
    if (record[key] !== undefined) expect(allowed, `${context}: ${key}=${String(record[key])}`).toContain(record[key]);
  }
  if (record.color !== undefined) expect(record.color, `${context}: color`).toMatch(/^#[0-9a-f]{6}$/i);
  if (params.preset === 'pergola') {
    for (const closure of Object.values(params.sides ?? {})) expect(SIDE_CLOSURES, `${context}: side closure`).toContain(closure);
  }
  if (params.preset === 'cloture' && params.gate) {
    expect(GATE_KINDS, `${context}: gate kind`).toContain(params.gate.kind);
    if (params.gate.style !== undefined) expect(GATE_STYLES, `${context}: gate style`).toContain(params.gate.style);
  }
  if (params.preset === 'terrasse' && params.path?.material !== undefined) {
    expect(PATH_MATERIALS, `${context}: path material`).toContain(params.path.material);
  }
  if (params.preset === 'piscine' && params.spa?.kind !== undefined) {
    expect(SPA_KINDS, `${context}: spa kind`).toContain(params.spa.kind);
  }
  if (params.preset === 'joinery') {
    if (record.innerColor !== undefined) expect(record.innerColor, `${context}: inner color`).toMatch(/^#[0-9a-f]{6}$/i);
    for (const item of params.items) {
      expect(JOINERY_KINDS, `${context}: joinery kind`).toContain(item.kind);
      if (item.opening !== undefined) expect(JOINERY_OPENINGS, `${context}: opening`).toContain(item.opening);
    }
  }
  if (params.preset === 'kitchen' && params.frontColor !== undefined) expect(params.frontColor, `${context}: front color`).toMatch(/^#[0-9a-f]{6}$/i);
  if (params.preset === 'bathroom') {
    for (const item of params.safety ?? []) expect(BATHROOM_SAFETY, `${context}: safety`).toContain(item);
  }
  const resolved = resolveParams(params);
  // The fence line may legitimately be absent (gate only): the scene then draws no fence.
  expectKept(params, resolved, context);
  expect(describeScene(scenePresetOf({ scene: { family: params.family, preset: params.preset } } as never)!, params).length, `${context}: description`).toBeGreaterThan(20);
  const svg = renderFallbackSvg({ family: params.family, preset: params.preset } as never, params);
  expect(svg.startsWith('<svg'), `${context}: fallback svg`).toBe(true);
}

describe('scene adapter', () => {
  for (const demo of [...demos, loadDemo('demo-immobilier')]) {
    describe(demo.id, () => {
      const { template, client } = demo;
      const base = createJourneyState(template, client).input;

      it('maps the template to a known preset', () => {
        const preset = scenePresetOf(template);
        expect(preset).not.toBeNull();
        expect(preset?.preset).toBe(template.scene?.preset);
      });

      it('gives valid parameters for the default answers', () => {
        const params = toSceneParams(template, base);
        expect(params).not.toBeNull();
        expectValid(params!, 'defaults');
      });

      it('gives valid parameters for every value of every field', () => {
        let checked = 0;
        const neverVisible: string[] = [];
        for (const field of Object.values(template.fields)) {
          const values = valuesOf(field, demo);
          if (values.length === 0) continue;
          const visible = withVisible(template, demo, base, field.id);
          if (!visible) {
            neverVisible.push(field.id);
            continue;
          }
          for (const value of values) {
            const input = { ...visible, [field.id]: value };
            const params = toSceneParams(template, input);
            expect(params, `${field.id}=${JSON.stringify(value)}`).not.toBeNull();
            expectValid(params!, `${field.id}=${JSON.stringify(value)}`);
            checked += 1;
          }
        }
        expect(neverVisible, 'fields that could not be displayed').toEqual([]);
        expect(checked).toBeGreaterThan(20);
      });

      it('follows the answers that the template marks as affecting the scene', () => {
        // At least one option of each scene-affecting option field must change the parameters,
        // unless the scene has no parameter for it (listed here, so that a new field is noticed).
        const unmapped: string[] = [];
        for (const field of Object.values(template.fields)) {
          if (!field.affects?.includes('scene')) continue;
          const values = valuesOf(field, demo);
          const visible = withVisible(template, demo, base, field.id);
          if (values.length < 2 || !visible) continue;
          // Some answers only show in combination with another one (closed sides and their closure type).
          const contexts: EstimatorInput[] = [visible];
          for (const other of Object.values(template.fields)) {
            if (other.id === field.id || !other.affects?.includes('scene')) continue;
            for (const value of valuesOf(other, demo)) {
              const context = { ...visible, [other.id]: value };
              if (isFieldVisible(template, field.id, context)) contexts.push(context);
            }
          }
          const mapped = contexts.some(
            (context) => new Set(values.map((value) => JSON.stringify(toSceneParams(template, { ...context, [field.id]: value })))).size > 1,
          );
          if (!mapped) unmapped.push(field.id);
        }
        expect(unmapped.sort()).toEqual([...(KNOWN_UNMAPPED[demo.id] ?? [])].sort());
      });

      it('ignores values it does not know instead of passing them to the scene', () => {
        const optionFields = Object.values(template.fields).filter((field) => OPTION_TYPES.has(field.type));
        const input: EstimatorInput = { ...base };
        for (const field of optionFields) input[field.id] = field.type === 'cards-multi' ? ['<script>', '__proto__'] : '"><img src=x onerror=alert(1)>';
        const params = toSceneParams(template, input);
        expect(params).not.toBeNull();
        expectValid(params!, 'unknown values');
        expect(JSON.stringify(params)).not.toContain('<');
      });
    });
  }

  it('returns no scene for a template without one', () => {
    const template = { ...demos[0]!.template, scene: null };
    expect(scenePresetOf(template)).toBeNull();
    expect(toSceneParams(template, {})).toBeNull();
  });
});

/** Fields marked as affecting the scene for which the 3D view has no parameter today. */
const KNOWN_UNMAPPED: Record<string, readonly string[]> = {
  // Floor finish: the scene draws one neutral slab.
  'demo-pergola': ['sol'],
  'demo-carport': ['sol'],
  // Gate material, motor, accessories and ground slope have no geometry of their own; pillars are
  // drawn whether they exist already or are to be built.
  'demo-cloture': ['accessoires', 'materiau', 'motorisation', 'piliers', 'terrain'],
};
