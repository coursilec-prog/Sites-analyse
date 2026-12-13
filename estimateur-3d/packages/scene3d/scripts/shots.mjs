// Renders each preset in representative configurations and writes PNG files to dev/shots/.
// Usage: node scripts/shots.mjs [filter]   (filter = substring of the shot name)
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { WEBGL_ARGS, benchUrl, chromium, openBench, packageDir, startBench } from './bench-server.mjs';

const DESKTOP = { width: 1280, height: 800 };
const MOBILE = { width: 390, height: 844, dpr: 2 };

/** [name, preset, params, extra query] */
const SHOTS = [
  ['pergola-bioclimatic-wall', 'pergola', { width: 4, depth: 3, height: 2.5, louverAngle: 45 }],
  ['pergola-closed-led-zip', 'pergola', {
    width: 6, depth: 4, height: 2.6, louverAngle: 0, led: true, heater: true, left: 'zip-screen', front: 'glass', color: '#f1f0ea',
  }],
  ['pergola-freestanding-wood', 'pergola', {
    width: 4.5, depth: 3.5, height: 2.4, roof: 'wood', mount: 'freestanding', color: '#9a6b3f', back: 'slats',
  }],
  ['pergola-canvas-top', 'pergola', { width: 5, depth: 3.5, height: 2.5, roof: 'canvas', canvasDeployed: 0.7 }, { view: 'top' }],
  ['carport-double-alu', 'carport', { width: 6, depth: 5, height: 2.3, vehicles: 2 }],
  ['carport-solar-wide', 'carport', { width: 8, depth: 6, height: 2.5, roof: 'solar', vehicles: 3, material: 'steel' }],
  ['carport-wood-wall-van', 'carport', {
    width: 3.5, depth: 6.5, height: 2.7, material: 'wood', roof: 'steel-deck', mount: 'wall', vehicles: 1,
    vehicleKind: 'van', wallBack: true, color: '#9a6b3f',
  }],
  ['veranda-rect-glass', 'veranda', { width: 5, depth: 3.5 }],
  ['veranda-cut-corner-pvc', 'veranda', {
    width: 6, depth: 4, shape: 'cut-corner', structure: 'pvc', color: '#f1f0ea', roof: 'mixed', leaves: 4, openAmount: 0.6,
  }],
  ['veranda-l-wood', 'veranda', { width: 5, depth: 3, shape: 'l-shape', structure: 'wood', color: '#9a6b3f', roof: 'insulated' }],
  ['cloture-mesh-swing', 'cloture', { length: 20, height: 1.5, gateOpen: 0.6 }],
  ['cloture-alu-sliding-long', 'cloture', {
    length: 80, height: 1.8, type: 'aluminium-slats', color: '#383e42', gateKind: 'sliding', gateWidth: 4,
    gateStyle: 'solid', gateOpen: 0.5, pedestrianGate: true,
  }],
  ['cloture-wall-railing', 'cloture', {
    length: 12, height: 1.6, type: 'wall-railing', color: '#0e0e10', gateStyle: 'open', pedestrianGate: true,
  }],
  ['cloture-wood-front', 'cloture', { length: 10, height: 1.8, type: 'wood', color: '#9a6b3f', gate: false }, { view: 'front' }],
  ['house-energy-gas-radiators', 'house-energy', { floorArea: 100, powerKw: 6, oldHeating: 'boiler', neighbourDistance: 4 }],
  ['house-energy-oil-large', 'house-energy', { floorArea: 150, powerKw: 15, oldHeating: 'boiler-and-tank', neighbourDistance: 2 }],
  ['house-energy-apartment-floor', 'house-energy', {
    floorArea: 70, housing: 'apartment', emitters: 'underfloor', unitType: 'monobloc', hotWaterTank: false, powerKw: 5,
  }],
  ['floorplan-trisplit-wall', 'floorplan', {
    rooms: [{ area: 30, kw: 3.5 }, { area: 12, kw: 2 }, { area: 11, kw: 2 }], unitKind: 'wall', outdoor: 'ground', lineLength: 5,
  }],
  ['floorplan-five-rooms-balcony', 'floorplan', {
    rooms: [{ area: 28, kw: 3.5 }, { area: 12, kw: 2 }, { area: 11, kw: 2 }, { area: 14, kw: 2 }, { area: 9, kw: 2 }],
    unitKind: 'console', outdoor: 'balcony', concealedLines: true, darkUnits: true, housing: 'apartment',
  }],
  ['floorplan-ducted-roof', 'floorplan', {
    rooms: [{ area: 45, kw: 5 }, { area: 25, kw: 3.5 }, { area: 15, kw: 2 }], unitKind: 'ducted', outdoor: 'roof',
  }],
  ['roof-gable-south', 'roof', { roofShape: 'gable', panArea: 30, pitch: 30, facing: 'south' }],
  ['roof-hip-southeast', 'roof', { roofShape: 'hip', panArea: 40, pitch: 35, facing: 'south-east', battery: true }],
  ['roof-flat', 'roof', { roofShape: 'flat', panArea: 60 }],
  ['roof-shed-east-large', 'roof', { roofShape: 'shed', panArea: 80, pitch: 15, facing: 'east-west' }],
  ['immobilier-maison-jardin', 'immobilier', { kind: 'house', area: 110, rooms: 5, storeys: 2, plot: 600, garden: true, terrace: true, parking: true }],
  ['immobilier-maison-ancienne', 'immobilier', {
    kind: 'house', area: 140, rooms: 6, storeys: 2, plot: 1200, style: 'traditional', garden: true, balcony: true,
  }],
  ['immobilier-maison-contemporaine', 'immobilier', {
    kind: 'house', area: 160, rooms: 6, storeys: 2, plot: 900, style: 'contemporary', garden: false, terrace: true, parking: true,
  }],
  ['immobilier-appartement-residence', 'immobilier', { kind: 'apartment', area: 65, rooms: 3, floor: 2, balcony: true, parking: true }],
  ['immobilier-appartement-ancien', 'immobilier', { kind: 'apartment', area: 95, rooms: 4, floor: 3, style: 'traditional', balcony: true }],
  ['immobilier-appartement-tour', 'immobilier', { kind: 'apartment', area: 70, rooms: 3, floor: 18, style: 'postwar', garden: true }],
  ['immobilier-appartement-rdc', 'immobilier', {
    kind: 'apartment', area: 80, rooms: 4, floor: 0, style: 'contemporary', garden: true, terrace: true,
  }],
  ['terrasse-composite', 'terrasse', { length: 5, width: 4 }],
  ['terrasse-raised-pine', 'terrasse', { length: 6, width: 4, material: 'pine', raised: true, steps: 5, railing: 12, lights: 6, planter: true }],
  ['terrasse-l-porcelain-garden', 'terrasse', {
    length: 8, width: 5, shape: 'l-shape', material: 'porcelain', steps: 1, lawn: 80, lawnKind: 'turf', path: true, pathLength: 8,
  }],
  ['terrasse-exotic-top', 'terrasse', { length: 7, width: 4, material: 'exotic', steps: 2, lights: 8 }, { view: 'top' }],
  ['terrasse-stone-planter', 'terrasse', { length: 5, width: 3.5, material: 'stone', planter: true }],
  ['terrasse-concrete-gravel', 'terrasse', {
    length: 6, width: 4, material: 'concrete', lawn: 60, path: true, pathLength: 10, pathWidth: 1, pathMaterial: 'gravel',
  }],
  ['terrasse-garden-only', 'terrasse', { terrace: false, lawn: 150, path: true, pathLength: 12, pathMaterial: 'slabs' }],
  ['piscine-coque-pierre-alarme', 'piscine', { length: 8, width: 4, deck: 20, safety: 'alarm' }],
  ['piscine-roman-liner-volet', 'piscine', {
    length: 10, width: 5, shape: 'roman', finish: 'liner-blue', safety: 'slatted-cover', deck: 35, deckMaterial: 'composite',
    lights: true, heatPump: true,
  }],
  ['piscine-libre-carrelage-barriere', 'piscine', {
    length: 9, width: 4.5, shape: 'freeform', finish: 'tiles', safety: 'fence', deck: 30, deckMaterial: 'concrete', bottom: 'slope', robot: true,
  }],
  ['piscine-arrondie-sable-couverture', 'piscine', { length: 7, width: 3.5, shape: 'rounded', finish: 'liner-sand', safety: 'bar-cover', deck: 0, stairs: true }],
  ['piscine-abri-gris', 'piscine', { length: 10, width: 5, finish: 'liner-grey', safety: 'enclosure', deck: 40, stairs: true }],
  ['piscine-mini-noir-top', 'piscine', { length: 3, width: 3, finish: 'liner-black', deck: 10, deckMaterial: 'composite', safety: 'alarm' }, { view: 'top' }],
  ['piscine-spa-rigide', 'piscine', { spa: true, spaSeats: 4, spaKind: 'freestanding', safety: 'none' }],
  ['piscine-spa-encastrable', 'piscine', { spa: true, spaSeats: 6, spaKind: 'inground', safety: 'none' }],
  ['joinery-pvc-tilt-door', 'joinery', {}],
  ['joinery-alu-bay-pocket', 'joinery', {
    items: [{ kind: 'bay', count: 1, width: 3, height: 2.15, opening: 'pocket' }, { kind: 'window', count: 3, width: 1.2, height: 1.35, opening: 'casement' }],
    material: 'aluminium', color: '#383e42', innerColor: '#f1f0ea', glazing: 'triple', shutter: 'solar', openAmount: 0.6,
  }],
  ['joinery-wood-french-sliding', 'joinery', {
    items: [{ kind: 'french-window', count: 2, width: 1.2, height: 2.15, opening: 'sliding' }, { kind: 'shutter', count: 2, width: 1.15, height: 1 }],
    material: 'wood', color: '#9a6b3f', innerColor: '#9a6b3f', shutter: 'manual', shutterOnlyDrive: 'manual', shutterClosure: 0.6,
  }],
  ['kitchen-l-default', 'kitchen', {}],
  ['kitchen-u-wood-quartz', 'kitchen', {
    layout: 'u-shape', wallA: 3, wallB: 2.4, wallC: 2.4, wallUnits: 'full', columns: 2, fronts: 'solid-wood', frontColor: '#27352a',
    worktop: 'quartz', appliances: 'premium', splashback: true,
  }],
  ['kitchen-island-lacquer', 'kitchen', {
    layout: 'island', wallA: 4.2, columns: 2, island: 'sink', fronts: 'lacquer', frontColor: '#383e42', worktop: 'granite', newFloor: true,
  }],
  ['kitchen-galley-wood', 'kitchen', { layout: 'galley', wallA: 3.6, wallB: 3, columns: 2, frontColor: '#9a6b3f', worktop: 'wood', appliances: 'essential' }],
  ['kitchen-peninsula-blue', 'kitchen', { layout: 'peninsula', wallA: 3.4, wallB: 2.6, frontColor: '#2a3756', fronts: 'laminate', worktop: 'ceramic', wallUnits: 'none' }],
  ['kitchen-straight-top', 'kitchen', { layout: 'straight', wallA: 4.2, columns: 2, appliances: 'comfort' }, { view: 'top' }],
  ['bathroom-default', 'bathroom', {}],
  ['bathroom-senior-shower', 'bathroom', {
    area: 5, bathing: 'safe-shower', replacedBathtub: true, seat: true, grabBars: true, thermostatic: true, nonSlip: true, wc: 'floor',
  }],
  ['bathroom-large-both-paint', 'bathroom', {
    area: 12, bathing: 'both', doubleBasin: true, range: 'premium', wc: 'wall-hung', walls: 'paint', floor: 'vinyl',
  }],
  ['bathroom-attic-walkin', 'bathroom', { area: 7, shape: 'attic', bathing: 'walk-in', walls: 'panels', range: 'essential' }],
  ['bathroom-l-bathtub-top', 'bathroom', { area: 8, shape: 'l-shape', bathing: 'bathtub', grabBars: true }, { view: 'top' }],
  ['toiture-deux-pans-ecorche', 'toiture', { shape: 'gable', groundArea: 100, pitch: 35, covering: 'clay-tile', storeys: 2, insulation: 'under-rafters', cutaway: 1 }],
  ['toiture-quatre-pans-ardoise-sarking', 'toiture', {
    shape: 'hip', groundArea: 150, pitch: 45, covering: 'slate', storeys: 3, roofWindows: 2, chimneys: 1, insulation: 'sarking', cutaway: 1,
  }],
  ['toiture-lucarnes-fenetres', 'toiture', { shape: 'gable', groundArea: 140, pitch: 45, covering: 'concrete-tile', dormers: 3, roofWindows: 4, chimneys: 2 }],
  ['toiture-complexe-zinc', 'toiture', { shape: 'complex', groundArea: 180, pitch: 35, covering: 'metal', storeys: 2, roofWindows: 1, chimneys: 1 }],
  ['toiture-un-pan-shingle', 'toiture', { shape: 'shed', groundArea: 60, pitch: 20, covering: 'shingle', storeys: 1, roofWindows: 2 }],
  ['toiture-plat', 'toiture', { shape: 'flat', groundArea: 120, storeys: 2, roofWindows: 2, chimneys: 1 }],
  ['extension-plain-pied-bois', 'extension', { kind: 'ground-floor', area: 25, houseArea: 100, roof: 'flat', cladding: 'timber', bays: 1, wideBays: true }],
  ['extension-plain-pied-enduit-deux-pans', 'extension', { kind: 'ground-floor', area: 60, houseArea: 160, roof: 'gable', cladding: 'render', bays: 3, wideBays: true }],
  ['extension-surelevation', 'extension', { kind: 'raised-storey', area: 60, houseArea: 110, roof: 'flat', cladding: 'timber', bays: 2, wideBays: false }],
  ['extension-garage', 'extension', { kind: 'garage', area: 20, houseArea: 100, roof: 'shed', cladding: 'render', bays: 1, wideBays: false }],
  ['extension-piece-vitree', 'extension', { kind: 'glazed-room', area: 18, houseArea: 90, roof: 'flat' }],
  ['extension-maison-bois', 'extension', { kind: 'timber-house', area: 120, roof: 'gable' }],
];

const filter = process.argv[2] ?? '';
/** Optional view override for a quick look: SHOT_VIEW=front node scripts/shots.mjs pergola */
const viewOverride = process.env.SHOT_VIEW ? { view: process.env.SHOT_VIEW } : {};
const outDir = resolve(packageDir, 'dev/shots');
await mkdir(outDir, { recursive: true });

const server = await startBench();
const browser = await chromium.launch({ args: WEBGL_ARGS });
let failures = 0;
try {
  for (const [name, preset, params, extra = {}] of SHOTS) {
    if (!name.includes(filter)) continue;
    for (const [suffix, viewport, query] of [
      ['desktop', DESKTOP, { bare: '1' }],
      ['mobile', MOBILE, { low: '1' }],
    ]) {
      const page = await openBench(browser, benchUrl(preset, params, { rm: '1', ...query, ...extra, ...viewOverride }), viewport);
      const mode = await page.evaluate(() => window.__bench.mode());
      const stats = await page.evaluate(() => window.__bench.stats());
      const file = resolve(outDir, `${name}-${suffix}.png`);
      await page.screenshot({ path: file });
      const ok = mode === 'webgl' && page.errors.length === 0;
      if (!ok) failures++;
      console.log(
        `${ok ? 'ok  ' : 'FAIL'} ${name}-${suffix}.png  mode=${mode}  draws=${stats?.peakDrawCalls ?? '-'}  tris=${stats?.triangles ?? '-'}` +
          (page.errors.length ? `  errors=${JSON.stringify(page.errors)}` : ''),
      );
      await page.context().close();
    }
  }
} finally {
  await browser.close();
  await server.close();
}
process.exit(failures ? 1 : 0);
