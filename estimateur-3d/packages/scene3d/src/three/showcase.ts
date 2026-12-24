/**
 * Entry of the property of the showcase: a page tells its story by saying where it is, and gets back
 * where each domain is on screen. On demand, like the scenes: it shares their stage.
 */
import { ZONES, buildEstate } from '../showcase/estate';
import { firstOn } from '../showcase/pick';
import type { Stop } from '../showcase/story';
import { builtAt, layersOf, pointAt, sightOf, storyAside } from '../showcase/story';
import { Staging } from '../staging/staging';
import type { SceneInsets, ShowcaseHandle, ShowcaseOptions } from '../types';
import { isLowPowerDevice, prefersReducedMotion } from '../webgl';
import { Color } from 'three';
import { Stage } from './stage';

/** How fast what is on screen goes after the page, per second. */
const PULL = 9;
/** Light of the rooms in the evening: under the ceiling of the living room, then its strength. */
const LAMP = [4.2, 2.3, -3.2, 9] as const;
/** Where the label of a domain is tied: over the middle of its zone. */
const LABELS = Object.fromEntries(Object.entries(ZONES).map(([id, { min, max }]) => [id, [(min[0] + max[0]) / 2, max[1], (min[2] + max[2]) / 2] as const]));

export function createShowcase(canvas: HTMLCanvasElement, opts: ShowcaseOptions): ShowcaseHandle {
  const reducedMotion = opts.reducedMotion ?? prefersReducedMotion();
  const story: readonly Stop[] = opts.story;
  const day = opts.background ?? '#eef2f5';
  const night = opts.nightBackground ?? day;
  const layers = layersOf(story);
  const model = buildEstate();
  model.aside = () => storyAside(model);
  const staging = new Staging(layers, false, true);
  const stage = new Stage(canvas, {
    lowPower: opts.lowPower ?? isLowPowerDevice(),
    reducedMotion,
    interactive: false,
    wheelZoom: false,
    background: day,
    look: 'studio',
    trees: false,
    staging,
    turn: null,
    onDraw: opts.onDraw,
    onContextLost: opts.onContextLost,
    onContextRestored: opts.onContextRestored,
  });
  stage.setModel(model);

  const sights = story.map((stop) => sightOf(stop, model));
  const paper = new Color();
  /** What the page asks for, and what is on screen: place in the story, then how far the client leans over it. */
  let goal: [number, number, number] = [opts.at ?? 0, 0, 0];
  let shown = goal;
  let last = -1;
  let drawn = '';
  let disposed = false;

  const show = (): void => {
    const [at, azimuth, polar] = shown;
    const { from, to, way, works, lid, dusk } = pointAt(story, at);
    const key = `${works.toFixed(5)}|${lid.toFixed(4)}`;
    if (key !== drawn) {
      drawn = key;
      staging.setProgress(works);
      staging.setOpening(lid);
      stage.refresh();
    }
    const [a, b] = [sights[from], sights[to]];
    if (a && b) stage.travel(a, b, way, { azimuth, polar });
    stage.dusk(dusk, `#${paper.set(day).lerp(new Color(night), dusk).getHexString()}`, LAMP);
  };

  stage.onFrame = (now) => {
    if (last < 0) return false;
    const dt = last === 0 ? 0.016 : Math.min(0.064, Math.max(0.001, (now - last) / 1000));
    last = now;
    const k = 1 - Math.exp(-PULL * dt);
    const next = shown.map((value, i) => {
      const gap = (goal[i] as number) - value;
      return Math.abs(gap) < (i ? 0.01 : 0.0004) ? (goal[i] as number) : value + gap * k;
    }) as [number, number, number];
    shown = next;
    show();
    const moving = next.some((value, i) => value !== goal[i]);
    last = moving ? now : -1;
    return moving;
  };
  stage.onResize = show;
  const move = (next: [number, number, number], now = reducedMotion): void => {
    if (disposed) return;
    goal = next;
    if (now) {
      shown = next;
      last = -1;
      show();
    } else if (last < 0 && next.some((value, i) => value !== shown[i])) {
      last = 0;
      stage.invalidate();
    }
  };

  show();
  stage.prepare();
  stage.renderNow();

  const there = (): Map<string, number> => builtAt(layers, pointAt(story, shown[0]).works);

  return {
    go: (at, now) => move([at, goal[1], goal[2]], now),
    lean: (azimuth, polar) => move([goal[0], azimuth, polar]),
    get at() {
      return shown[0];
    },
    labels() {
      const built = there();
      return stage.locate(LABELS).map(({ front, ...label }) => ({ ...label, built: front ? (built.get(label.id) ?? 1) : 0 }));
    },
    pick(x, y) {
      const { from, way } = stage.sight(x, y);
      const built = there();
      const { lid } = pointAt(story, shown[0]);
      const lifted = (tag = ''): boolean => lid > 0.3 && (tag === 'toiture' || tag === 'photovoltaique');
      const piece = firstOn(model, from, way, ({ tag }) => (built.get(tag ?? '') ?? 1) > 0.5 && !lifted(tag));
      return piece?.tag && piece.tag in ZONES ? piece.tag : null;
    },
    highlight: (domains) => stage.highlight(domains),
    setInsets(insets: SceneInsets) {
      stage.setInsets(insets);
      show();
    },
    snapshot: () => stage.snapshot(),
    getStats: () => stage.stats(),
    dispose() {
      disposed = true;
      stage.dispose();
    },
  };
}
