/**
 * Schematic stand-in of the 3D view: an SVG document shown as an image, which the browser displays
 * only if it reads as XML (an attribute given twice is enough to break it). Every preset, with the
 * variants that draw with their own strokes, goes through the XML parser of the browser; every
 * demonstration then shows its own drawing when WebGL is missing.
 */
import type { Server } from 'node:http';
import { defaultSceneParams, renderFallbackSvg, type SceneParams, type ScenePreset } from '@e3d/scene3d';
import type { Browser } from 'playwright';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { closeServer, DEMOS, distOf, launch, open, originOf, sceneSettled, serveDist } from './helpers';

const PRESETS: readonly ScenePreset[] = [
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

/** Variants drawn with their own stroke colour or width, on top of the default parameters. */
const VARIANTS: Partial<Record<ScenePreset['preset'], Record<string, unknown>[]>> = {
  floorplan: [{ concealedLines: true }, { concealedLines: false }, { unitKind: 'ducted' }],
  'house-energy': [{ emitters: 'underfloor' }, { oldHeating: 'boiler-and-tank' }],
  piscine: [{ safety: 'fence' }, { safety: 'slatted-cover' }, { safety: 'bar-cover' }, { safety: 'enclosure' }],
};

function drawings(): Array<[string, string]> {
  return PRESETS.flatMap((preset) =>
    [{}, ...(VARIANTS[preset.preset] ?? [])].map((variant): [string, string] => {
      const params = { ...defaultSceneParams(preset), ...variant } as SceneParams;
      return [`${preset.preset} ${JSON.stringify(variant)}`, renderFallbackSvg(preset, params)];
    }),
  );
}

let browser: Browser;
const servers: Server[] = [];

beforeAll(async () => {
  for (const demo of DEMOS) servers.push(await serveDist(distOf(demo), demo.port));
  browser = await launch({ webgl: false });
});

afterAll(async () => {
  await browser?.close();
  await Promise.all(servers.map(closeServer));
});

describe('schematic view', () => {
  it('reads as XML for every preset and variant', async () => {
    const list = drawings();
    expect(list.length).toBe(PRESETS.length + 9);
    const page = await browser.newPage();
    try {
      const read = await page.evaluate(
        (entries) =>
          entries.map(([name, svg]) => {
            const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
            const error = doc.getElementsByTagName('parsererror')[0];
            return error ? `${name}: ${(error.textContent ?? '').trim()}` : doc.documentElement.nodeName;
          }),
        list,
      );
      expect(read).toEqual(list.map(() => 'svg'));
    } finally {
      await page.close();
    }
  });

  for (const demo of DEMOS) {
    it(`${demo.id}: shows its drawing without WebGL`, async () => {
      const { context, page, watch } = await open(browser, originOf(demo));
      try {
        expect(await sceneSettled(page)).toBe('fallback');
        // Decoding the data URL is asynchronous; an SVG that is not XML never gets a size.
        await page.waitForFunction(() => {
          const image = document.querySelector<HTMLImageElement>('img.scene__fallback');
          return image !== null && image.complete && image.naturalWidth > 0;
        });
        expect(watch.errors).toEqual([]);
      } finally {
        await context.close();
      }
    });
  }
});
