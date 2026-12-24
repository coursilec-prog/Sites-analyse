// Runtime checks in a real (headless) Chromium: draw calls, snapshot, dispose / remount,
// update() leaks, render on demand, reduced motion, context loss, pixel ratio cap, SVG fallback.
// Usage: node scripts/verify.mjs [--studio] [--general] [presets…]
// `--studio`: that look only. Presets: only the checks made for each of them. `--general`: only the others.
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { WEBGL_ARGS, benchUrl, chromium, openBench, packageDir, settle, startBench } from './bench-server.mjs';

const DESKTOP = { width: 1280, height: 800 };
const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  — ${detail}` : ''}`);
};
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/** Heaviest realistic configuration of each preset, for the draw-call budget. */
const HEAVY = {
  pergola: { width: 7, depth: 6, height: 3, led: true, heater: true, left: 'zip-screen', right: 'slats', front: 'glass' },
  carport: { width: 8, depth: 7.5, roof: 'solar', vehicles: 3, mount: 'wall', wallRight: true, wallBack: true },
  veranda: { width: 8, depth: 5, shape: 'cut-corner', roof: 'mixed', leaves: 8, openAmount: 0.5 },
  cloture: { length: 200, type: 'wall-railing', gateKind: 'sliding', gateOpen: 0.5, pedestrianGate: true },
  'house-energy': { floorArea: 300, housing: 'house', emitters: 'radiators', hotWaterTank: true, unitType: 'split', powerKw: 16, oldHeating: 'boiler-and-tank' },
  floorplan: {
    rooms: [60, 50, 40, 30, 20, 10, 5, 60].map((area) => ({ area, kw: Math.min(7, Math.max(2, Math.round(area * 0.225) / 2)) })),
    unitKind: 'cassette', outdoor: 'balcony', concealedLines: false, darkUnits: true, lineLength: 30,
  },
  roof: { roofShape: 'hip', panArea: 80, pitch: 45, facing: 'south-east', battery: true },
  immobilier: {
    kind: 'house', area: 500, rooms: 15, storeys: 3, plot: 10000, style: 'traditional', garden: true, terrace: true, balcony: true, parking: true,
  },
  terrasse: {
    length: 15, width: 10, shape: 'l-shape', material: 'exotic', raised: true, railing: 60, steps: 10, lights: 20, planter: true,
    lawn: 2000, lawnKind: 'turf', path: true, pathLength: 50, pathWidth: 3, pathMaterial: 'pavers',
  },
  piscine: {
    length: 12, width: 6, shape: 'roman', bottom: 'slope', finish: 'tiles', safety: 'fence', stairs: true, lights: true,
    heatPump: true, robot: true, deck: 50, deckMaterial: 'stone',
  },
  joinery: {
    items: [
      { kind: 'window', count: 20, width: 1.35, height: 1.2, opening: 'tilt-turn' },
      { kind: 'french-window', count: 4, opening: 'casement' },
      { kind: 'bay', count: 4, width: 4, height: 2.6, opening: 'sliding' },
      { kind: 'entrance-door', count: 2 },
      { kind: 'shutter', count: 20 },
    ],
    material: 'mixed', glazing: 'triple', shutter: 'solar', shutterClosure: 1,
  },
  kitchen: {
    layout: 'u-shape', wallA: 6, wallB: 6, wallC: 6, wallUnits: 'full', columns: 4, fronts: 'solid-wood', worktop: 'quartz',
    appliances: 'premium', splashback: true, newFloor: true,
  },
  bathroom: {
    area: 15, shape: 'l-shape', bathing: 'both', doubleBasin: true, wc: 'wall-hung', walls: 'tiles', floor: 'tiles', range: 'premium',
    seat: true, grabBars: true, pivotDoor: true, thermostatic: true, nonSlip: true,
  },
  toiture: {
    shape: 'complex', groundArea: 300, pitch: 50, covering: 'slate', storeys: 3, roofWindows: 10, dormers: 6, chimneys: 4,
    gutters: true, insulation: 'sarking', cutaway: 1,
  },
  extension: { kind: 'ground-floor', area: 80, houseArea: 400, roof: 'gable', cladding: 'timber', bays: 4, wideBays: true },
};

/** Parameter sweeps used to look for leaks: every update changes the geometry. */
const SWEEPS = {
  pergola: (i) => ({
    width: 2 + (i % 11) * 0.5, depth: 2 + (i % 9) * 0.5, roof: ['louvers', 'fixed', 'canvas', 'wood'][i % 4],
    mount: i % 3 ? 'wall' : 'freestanding', left: ['none', 'zip-screen', 'glass', 'slats'][i % 4], led: i % 2 === 0,
    louverAngle: (i * 17) % 135,
  }),
  carport: (i) => ({
    width: 2.5 + (i % 12) * 0.5, depth: 4.5 + (i % 7) * 0.5, roof: ['polycarbonate', 'steel-deck', 'solar'][i % 3],
    mount: ['freestanding', 'wall', 'between-walls'][i % 3], vehicles: i % 4, wallBack: i % 2 === 0,
  }),
  veranda: (i) => ({
    width: 2 + (i % 13) * 0.5, depth: 2 + (i % 7) * 0.5, shape: ['rectangle', 'l-shape', 'cut-corner'][i % 3],
    roof: ['glass', 'polycarbonate', 'insulated', 'mixed'][i % 4], leaves: 1 + (i % 8), roofPitch: 5 + (i % 6) * 5,
  }),
  cloture: (i) => ({
    length: (i * 13) % 120, height: 1 + (i % 6) * 0.2,
    type: ['mesh-panel', 'aluminium-slats', 'wood', 'composite', 'wall-railing'][i % 5],
    gate: i % 4 !== 3, gateKind: i % 2 ? 'swing' : 'sliding', pedestrianGate: i % 3 === 0, gateOpen: (i % 5) / 4,
  }),
  floorplan: (i) => ({
    rooms: Array.from({ length: 1 + (i % 8) }, (_, k) => ({ area: 5 + ((i * 7 + k * 13) % 56) })),
    unitKind: ['wall', 'console', 'cassette', 'ducted'][i % 4], outdoor: ['ground', 'wall', 'balcony', 'roof'][(i >> 1) % 4],
    concealedLines: i % 3 === 0, darkUnits: i % 5 === 0, lineLength: 1 + (i % 30), housing: i % 2 ? 'house' : 'apartment',
  }),
  'house-energy': (i) => ({
    floorArea: 40 + ((i * 23) % 261), housing: i % 3 === 2 ? 'apartment' : 'house', emitters: i % 4 === 1 ? 'underfloor' : 'radiators',
    hotWaterTank: i % 2 === 0, unitType: i % 5 === 3 ? 'monobloc' : 'split', powerKw: 4 + (i % 13),
    oldHeating: ['none', 'boiler', 'boiler-and-tank'][i % 3], neighbourDistance: 1 + (i % 10),
  }),
  roof: (i) => ({
    roofShape: ['gable', 'hip', 'flat', 'shed'][i % 4], panArea: 10 + ((i * 7) % 71), pitch: (i * 5) % 50,
    facing: ['south', 'south-east', 'east-west'][i % 3], battery: i % 2 === 0,
  }),
  immobilier: (i) => ({
    kind: i % 2 ? 'apartment' : 'house', area: 9 + ((i * 37) % 490), rooms: 1 + (i % 15), storeys: 1 + (i % 3),
    plot: (i * 413) % 10000, floor: (i * 7) % 41, style: ['traditional', 'postwar', 'suburban', 'contemporary'][i % 4],
    balcony: i % 3 === 0, terrace: i % 4 === 1, garden: i % 2 === 0, parking: i % 5 < 2,
  }),
  terrasse: (i) => ({
    terrace: i % 7 !== 6, length: 1 + (i % 15), width: 1 + (i % 10) * 0.9, shape: i % 2 ? 'l-shape' : 'rectangle',
    material: ['pine', 'exotic', 'composite', 'porcelain', 'stone', 'concrete'][i % 6], raised: i % 3 === 0,
    railing: (i * 7) % 60, steps: i % 11, lights: i % 21, planter: i % 2 === 0, lawn: (i * 97) % 2000,
    lawnKind: i % 2 ? 'turf' : 'seeded', path: i % 4 !== 3, pathLength: 1 + ((i * 3) % 50),
    pathMaterial: ['gravel', 'pavers', 'slabs', 'concrete'][i % 4],
  }),
  piscine: (i) => ({
    length: 3 + (i % 19) * 0.5, width: 2 + (i % 9) * 0.5, shape: ['rectangle', 'rounded', 'roman', 'freeform'][i % 4],
    bottom: i % 2 ? 'slope' : 'flat', finish: ['white', 'liner-blue', 'liner-sand', 'liner-grey', 'liner-black', 'membrane', 'tiles'][i % 7],
    safety: ['none', 'alarm', 'fence', 'slatted-cover', 'bar-cover', 'enclosure'][i % 6], stairs: i % 3 === 0, lights: i % 2 === 0,
    heatPump: i % 4 === 1, robot: i % 5 === 2, deck: (i * 7) % 51, deckMaterial: ['concrete', 'composite', 'stone'][i % 3],
    spa: i % 9 === 8, spaSeats: 2 + (i % 7), spaKind: i % 2 ? 'inground' : 'freestanding',
  }),
  joinery: (i) => ({
    kind: ['window', 'french-window', 'bay', 'entrance-door', 'shutter'][i % 5], count: 1 + (i % 20), width: 0.4 + (i % 8) * 0.45,
    height: 0.4 + (i % 9) * 0.25, opening: ['casement', 'tilt-turn', 'sliding', 'fixed', 'pocket'][i % 5], door: i % 2 === 0,
    material: ['pvc', 'aluminium', 'wood', 'mixed'][i % 4], shutter: ['none', 'manual', 'electric', 'solar'][i % 4], openAmount: (i % 5) / 4,
  }),
  kitchen: (i) => ({
    layout: ['straight', 'l-shape', 'u-shape', 'galley', 'island', 'peninsula'][i % 6], wallA: 1.8 + (i % 22) * 0.2,
    wallB: 1.8 + ((i * 3) % 22) * 0.2, wallC: 1.8 + ((i * 7) % 22) * 0.2, wallUnits: ['none', 'partial', 'full'][i % 3], columns: i % 5,
    island: ['plain', 'sink', 'hob'][i % 3], fronts: ['melamine', 'laminate', 'lacquer', 'solid-wood'][i % 4],
    appliances: ['none', 'essential', 'comfort', 'premium'][i % 4], splashback: i % 2 === 0, newFloor: i % 3 === 0,
  }),
  bathroom: (i) => ({
    area: 2 + (i % 27) * 0.5, shape: ['rectangle', 'l-shape', 'attic'][i % 3], bathing: ['walk-in', 'low-tray', 'safe-shower', 'bathtub', 'both'][i % 5],
    replacedBathtub: i % 2 === 0, doubleBasin: i % 3 === 0, wc: ['wall-hung', 'floor', 'none'][i % 3], walls: ['tiles', 'panels', 'paint'][i % 3],
    floor: i % 2 ? 'vinyl' : 'tiles', range: ['essential', 'comfort', 'premium'][i % 3], seat: i % 2 === 1, grabBars: i % 4 === 0,
  }),
  toiture: (i) => ({
    shape: ['gable', 'hip', 'shed', 'flat', 'complex'][i % 5], groundArea: 40 + ((i * 37) % 261), pitch: 15 + ((i * 7) % 36),
    covering: ['clay-tile', 'concrete-tile', 'slate', 'metal', 'shingle'][i % 5], storeys: 1 + (i % 3), roofWindows: i % 11,
    dormers: i % 7, chimneys: i % 5, gutters: i % 2 === 0, insulation: ['none', 'sarking', 'under-rafters'][i % 3], cutaway: i % 2,
  }),
  extension: (i) => ({
    kind: ['ground-floor', 'raised-storey', 'garage', 'glazed-room', 'timber-house'][i % 5], area: 5 + ((i * 13) % 196),
    houseArea: 30 + ((i * 29) % 371), roof: ['flat', 'shed', 'gable'][i % 3], cladding: i % 2 ? 'render' : 'timber', bays: i % 5,
    wideBays: i % 3 !== 0,
  }),
};

/** Presets and looks to check: all of them, or those given on the command line. */
const LOOKS = ['plain', 'studio'].filter((look) => !process.argv.includes('--studio') || look === 'studio');
const only = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));
const generalOnly = process.argv.includes('--general');
for (const list of [HEAVY, SWEEPS]) for (const name of Object.keys(list)) if (generalOnly || (only.length > 0 && !only.includes(name))) delete list[name];
/** The checks that do not depend on a preset. */
const general = generalOnly || only.length === 0;

const server = await startBench();
const browser = await chromium.launch({ args: WEBGL_ARGS });
await mkdir(resolve(packageDir, 'dev/shots'), { recursive: true });

try {
  /*
   * 1. Draw calls, in both looks, in normal and weak-device mode. The two modes do not run the same
   * programs: one that does not compile only leaves a line in the console, and a hole in the picture.
   */
  for (const [preset, params, look, low] of Object.entries(HEAVY).flatMap(([name, heavy]) => LOOKS.flatMap((look) => ['0', '1'].map((low) => [name, heavy, look, low])))) {
    const page = await openBench(browser, benchUrl(preset, params, { rm: '1', bare: '1', low, look }), DESKTOP);
    // Orbit once so that a frame without the shadow pass is counted too.
    await page.evaluate(() => window.__bench.view('front'));
    await settle(page);
    const stats = await page.evaluate(() => window.__bench.stats());
    check(
      `draw calls ${preset}, ${look}${low === '1' ? ' (appareil faible)' : ''}`,
      stats.peakDrawCalls <= 100 && page.errors.length === 0,
      `max ${stats.peakDrawCalls} avec ombres, ${stats.drawCalls} en orbite, ${stats.triangles} triangles${page.errors.length ? ` ; ${page.errors[0].slice(0, 300)}` : ''}`,
    );
    await page.context().close();
  }

  /* 2. snapshot() returns a real PNG. */
  if (general) {
    const page = await openBench(browser, benchUrl('veranda', {}, { rm: '1', bare: '1' }), DESKTOP);
    const shot = await page.evaluate(() => window.__bench.snapshotSize());
    const png = shot.signature === '137,80,78,71,13,10,26,10';
    check('snapshot() PNG non vide', png && shot.type === 'image/png' && shot.size > 20_000, `${shot.size} octets, ${shot.type}`);
    // A blank frame compresses to a few hundred bytes: a second, different view must differ in size.
    await page.evaluate(() => window.__bench.view('top'));
    const top = await page.evaluate(() => window.__bench.snapshotSize());
    check('snapshot() suit la vue courante', top.size !== shot.size, `${shot.size} → ${top.size} octets`);
    await page.context().close();
  }

  /* 3. dispose() then remount on the same canvas, several times, and switch preset. */
  if (general) {
    const page = await openBench(browser, benchUrl('pergola', {}, { rm: '1', bare: '1' }), DESKTOP);
    for (let i = 0; i < 3; i++) {
      await page.evaluate(() => window.__bench.mount());
      await settle(page);
    }
    for (const preset of ['carport', 'veranda', 'cloture', 'house-energy', 'floorplan', 'roof', 'immobilier', 'toiture', 'extension', 'pergola']) {
      await page.evaluate((name) => window.__bench.select(name), preset);
      await settle(page);
    }
    const mode = await page.evaluate(() => window.__bench.mode());
    const shot = await page.evaluate(() => window.__bench.snapshotSize());
    await page.evaluate(() => window.__bench.unmount());
    check('dispose() puis remontage', mode === 'webgl' && shot.size > 20_000 && page.errors.length === 0, `11 remontages, erreurs console : ${page.errors.length}`);
    if (page.errors.length) console.log(page.errors);
    await page.context().close();
  }

  /* 4. 50 successive update() calls: GPU resource counts must not grow. */
  for (const [preset, sweep, look] of Object.entries(SWEEPS).flatMap(([name, sweep]) => LOOKS.map((look) => [name, sweep, look]))) {
    const page = await openBench(browser, benchUrl(preset, {}, { rm: '1', bare: '1', look }), DESKTOP);
    const samples = [];
    for (let i = 0; i < 50; i++) {
      await page.evaluate((patch) => window.__bench.set(patch), sweep(i));
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
      const { geometries, textures } = await page.evaluate(() => window.__bench.stats());
      samples.push({ geometries, textures });
    }
    // Same configurations again: the counts must come back to exactly the same values.
    const second = [];
    for (let i = 0; i < 50; i++) {
      await page.evaluate((patch) => window.__bench.set(patch), sweep(i));
      await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
      const { geometries, textures } = await page.evaluate(() => window.__bench.stats());
      second.push({ geometries, textures });
    }
    const maxG = Math.max(...samples.map((s) => s.geometries));
    const maxG2 = Math.max(...second.map((s) => s.geometries));
    const maxT = Math.max(...samples.map((s) => s.textures));
    const maxT2 = Math.max(...second.map((s) => s.textures));
    const last = second[49];
    check(
      `50 update() sans fuite : ${preset}, ${look}`,
      maxG2 <= maxG && maxT2 <= maxT && last.geometries === samples[49].geometries && page.errors.length === 0,
      `géométries ≤ ${maxG} (2e passe ≤ ${maxG2}), textures ≤ ${maxT} (2e passe ≤ ${maxT2}), fin : ${last.geometries} / ${last.textures}`,
    );
    await page.context().close();
  }

  /* 5. Render on demand, animation, reduced motion. */
  if (general) {
    const page = await openBench(browser, benchUrl('pergola', {}, { bare: '1', rm: '0' }), DESKTOP);
    const before = (await page.evaluate(() => window.__bench.stats())).frames;
    await sleep(700);
    const idle = (await page.evaluate(() => window.__bench.stats())).frames;
    check('rendu à la demande (aucune image au repos)', idle === before, `${idle - before} image en 700 ms`);
    await page.evaluate(() => window.__bench.set({ louverAngle: 120 }));
    await settle(page);
    const animated = (await page.evaluate(() => window.__bench.stats())).frames - idle;
    check('animation des lames', animated >= 5, `${animated} images pour passer de 45° à 120°`);
    await page.evaluate(() => window.__bench.set({ louverAngle: 120 }));
    await sleep(300);
    const same = (await page.evaluate(() => window.__bench.stats())).frames - idle - animated;
    check('update() idempotent', same === 0, `${same} image pour des paramètres identiques`);
    await page.context().close();

    const reduced = await openBench(browser, benchUrl('pergola', {}, { bare: '1', rm: '1' }), DESKTOP);
    const start = (await reduced.evaluate(() => window.__bench.stats())).frames;
    await reduced.evaluate(() => window.__bench.set({ louverAngle: 120 }));
    await settle(reduced);
    const jump = (await reduced.evaluate(() => window.__bench.stats())).frames - start;
    check('prefers-reduced-motion : état final direct', jump <= 2, `${jump} image`);
    await reduced.context().close();

    // The media query itself, without the bench override.
    const context = await browser.newContext({ viewport: DESKTOP, reducedMotion: 'reduce' });
    const media = await context.newPage();
    await media.goto(benchUrl('cloture', {}, { bare: '1' }));
    await media.evaluate(() => window.__bench.ready);
    await settle(media);
    const f0 = (await media.evaluate(() => window.__bench.stats())).frames;
    await media.evaluate(() => window.__bench.set({ gateOpen: 1 }));
    await settle(media);
    const f1 = (await media.evaluate(() => window.__bench.stats())).frames;
    check('media query prefers-reduced-motion détectée', f1 - f0 <= 2, `${f1 - f0} image pour ouvrir le portail`);
    await context.close();

    // Water ripples drift for a few seconds after a change, then the scene is idle again.
    const water = await openBench(browser, benchUrl('piscine', {}, { bare: '1', rm: '0' }), DESKTOP);
    const w0 = (await water.evaluate(() => window.__bench.stats())).frames;
    await water.evaluate(() => window.__bench.set({ length: 9 }));
    await sleep(600);
    const w1 = (await water.evaluate(() => window.__bench.stats())).frames;
    await sleep(3000);
    const w2 = (await water.evaluate(() => window.__bench.stats())).frames;
    await sleep(700);
    const w3 = (await water.evaluate(() => window.__bench.stats())).frames;
    check('eau animée après un changement, puis rendu au repos', w1 - w0 >= 3 && w3 === w2, `${w1 - w0} images en 600 ms, ${w3 - w2} image au repos`);
    await water.context().close();
    const still = await openBench(browser, benchUrl('piscine', {}, { bare: '1', rm: '1' }), DESKTOP);
    const s0 = (await still.evaluate(() => window.__bench.stats())).frames;
    await still.evaluate(() => window.__bench.set({ length: 9 }));
    await sleep(600);
    const s1 = (await still.evaluate(() => window.__bench.stats())).frames;
    check('eau immobile avec prefers-reduced-motion', s1 - s0 <= 2, `${s1 - s0} image`);
    await still.context().close();
  }

  /* 6. WebGL context loss and restoration. */
  if (general) {
    const page = await openBench(browser, benchUrl('carport', {}, { rm: '1', bare: '1' }), DESKTOP);
    const before = await page.evaluate(() => window.__bench.snapshotSize());
    await page.evaluate(() => {
      const canvas = document.getElementById('scene');
      const gl = canvas.getContext('webgl2');
      window.__lose = gl.getExtension('WEBGL_lose_context');
      window.__lose.loseContext();
    });
    await sleep(300);
    const lostSnapshot = await page.evaluate(() => window.__bench.snapshotSize().then(() => 'resolved', () => 'rejected'));
    await page.evaluate(() => window.__bench.set({ width: 7 })); // must not throw while the context is lost
    await page.evaluate(() => window.__lose.restoreContext());
    await sleep(500);
    await settle(page);
    const after = await page.evaluate(() => window.__bench.snapshotSize());
    await page.screenshot({ path: resolve(packageDir, 'dev/shots/context-restored.png') });
    check(
      'perte puis restauration du contexte WebGL',
      lostSnapshot === 'rejected' && after.size > 20_000 && page.errors.length === 0,
      `snapshot pendant la perte : ${lostSnapshot} ; après restauration : ${after.size} octets (avant : ${before.size})`,
    );
    if (page.errors.length) console.log(page.errors);
    await page.context().close();
  }

  /* 6 bis. The light of the « studio » look must come back too. */
  if (general) {
    const page = await openBench(browser, benchUrl('pergola', {}, { rm: '1', bare: '1', look: 'studio' }), DESKTOP);
    const light = () => page.evaluate(() => window.__bench.brightness());
    const before = await light();
    await page.evaluate(() => {
      window.__lose = document.getElementById('scene').getContext('webgl2').getExtension('WEBGL_lose_context');
      window.__lose.loseContext();
    });
    await sleep(300);
    await page.evaluate(() => window.__lose.restoreContext());
    await sleep(500);
    await settle(page);
    const after = await light();
    check('lumière du rendu « studio » après une perte de contexte', Math.abs(after - before) < 1.5, `${before.toFixed(1)} puis ${after.toFixed(1)} sur 255`);
    await page.context().close();
  }

  /* 7. Pixel ratio caps. */
  if (general) {
    const hi = await openBench(browser, benchUrl('pergola', {}, { rm: '1', bare: '1' }), { width: 400, height: 400, dpr: 3 });
    const normal = (await hi.evaluate(() => window.__bench.stats())).pixelRatio;
    await hi.context().close();
    const lo = await openBench(browser, benchUrl('pergola', {}, { rm: '1', bare: '1', low: '1' }), { width: 400, height: 400, dpr: 3 });
    const weak = (await lo.evaluate(() => window.__bench.stats())).pixelRatio;
    await lo.context().close();
    check('devicePixelRatio plafonné', normal === 2 && weak === 1.5, `écran ×3 → ${normal} (normal), ${weak} (appareil faible)`);
  }

  /* 8. Resize follows the canvas. */
  if (general) {
    const page = await openBench(browser, benchUrl('veranda', {}, { rm: '1', bare: '1' }), DESKTOP);
    await page.setViewportSize({ width: 700, height: 500 });
    await sleep(300);
    const size = await page.evaluate(() => {
      const canvas = document.getElementById('scene');
      return { w: canvas.width, h: canvas.height, cw: canvas.clientWidth, ch: canvas.clientHeight };
    });
    check('redimensionnement (ResizeObserver)', size.w === size.cw && size.h === size.ch && size.cw === 700, JSON.stringify(size));
    await page.context().close();
  }
} finally {
  await browser.close();
}

/* 9. SVG fallback when WebGL is unavailable. */
if (!general) await server.close();
else {
  const noGl = await chromium.launch({ args: ['--disable-gpu', '--disable-software-rasterizer', '--disable-webgl', '--disable-webgl2'] });
  try {
    for (const preset of ['pergola', 'carport', 'veranda', 'cloture', 'house-energy', 'floorplan', 'roof', 'immobilier', 'terrasse', 'piscine', 'joinery', 'kitchen', 'bathroom', 'toiture', 'extension']) {
      const page = await openBenchNoGl(noGl, benchUrl(preset, preset === 'cloture' ? { length: 80 } : {}));
      const info = await page.evaluate(() => ({
        mode: window.__bench.mode(),
        webgl: !!document.createElement('canvas').getContext('webgl2') || !!document.createElement('canvas').getContext('webgl'),
        svg: document.querySelector('#fallback svg')?.getAttribute('role') ?? null,
        label: document.querySelector('#fallback svg')?.getAttribute('aria-label') ?? '',
        shapes: document.querySelectorAll('#fallback svg rect, #fallback svg polygon').length,
      }));
      await page.screenshot({ path: resolve(packageDir, `dev/shots/fallback-${preset}.png`) });
      check(
        `repli SVG sans WebGL : ${preset}`,
        info.mode === 'svg' && !info.webgl && info.svg === 'img' && info.shapes > 2 && page.errors.length === 0,
        `WebGL disponible : ${info.webgl}, ${info.shapes} formes, « ${info.label.slice(0, 60)}… »`,
      );
      await page.context().close();
    }
  } finally {
    await noGl.close();
    await server.close();
  }
}

async function openBenchNoGl(browserInstance, url) {
  const context = await browserInstance.newContext({ viewport: DESKTOP });
  const page = await context.newPage();
  page.errors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') page.errors.push(message.text());
  });
  page.on('pageerror', (error) => page.errors.push(String(error)));
  await page.goto(url);
  await page.evaluate(() => window.__bench.ready);
  return page;
}

const failed = results.filter((ok) => !ok).length;
console.log(`\n${results.length - failed}/${results.length} vérifications réussies`);
process.exit(failed ? 1 : 0);
