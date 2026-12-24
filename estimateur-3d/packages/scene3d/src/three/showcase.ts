/**
 * Entry of the property of the showcase: a page tells its story by saying where it is, and gets back
 * where each domain is on screen. On demand, like the scenes: it shares their stage.
 */
import { ZONES, buildEstate } from '../showcase/estate';
import { firstOn } from '../showcase/pick';
import type { Stop } from '../showcase/story';
import { builtAt, layersOf, pointAt, sightOf, storyAside } from '../showcase/story';
import { Staging } from '../staging/staging';
import type { Vec3 } from '../model/parts';
import type { SceneInsets, ShowcaseHandle, ShowcaseOptions } from '../types';
import { isLowPowerDevice, prefersReducedMotion } from '../webgl';
import { Color } from 'three';
import { Stage } from './stage';

/** How fast what is on screen goes after the page, per second. */
const PULL = 9;
/** Light of the rooms in the evening: under the ceiling of the living room, then its strength. */
const LAMP = [4.2, 2.3, -3.2, 9] as const;
/** Where the label of a domain is tied: on the piece itself, where the other ones leave it in sight. */
const LABELS: Readonly<Record<string, Vec3>> = {
  toiture: [-1.9, 3.9, -1],
  photovoltaique: [4.85, 4.6, -1.95],
  menuiseries: [-1.3, 1.4, 0.05],
  veranda: [10.2, 2.9, -5.4],
  extension: [-4.7, 3.2, -2.2],
  pergola: [6, 2.6, 3.1],
  terrasse: [9.9, 0.5, 1.6],
  'piscine-spa': [3.8, 0, 5.5],
  carport: [-9.4, 3.1, -2.2],
  'cloture-portail': [-9.3, 1.2, 9.35],
  'pompe-a-chaleur': [8.95, 1.5, -2.55],
  climatisation: [8.75, 1.9, -0.9],
  cuisine: [2.7, 6.1, -4.2],
  'salle-de-bain': [-2.1, 6.1, -4.2],
  'agence-immobiliere': [-5.4, 1.9, 8.55],
};
/** The rooms are under the roof: it lifts when the page points at one of them, and the label goes down to it. */
const ROOMS: Readonly<Record<string, Vec3>> = { cuisine: [2.7, 1.2, -6.6], 'salle-de-bain': [-0.8, 1.2, -6.9] };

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
  /** What the page asks for, and what is on screen: place in the story, how far the client leans over it, roof lifted for a room. */
  let goal: [number, number, number, number] = [opts.at ?? 0, 0, 0, 0];
  let shown = goal;
  let last = -1;
  let drawn = '';
  let disposed = false;

  const show = (): void => {
    const [at, azimuth, polar, lifted] = shown;
    const { from, to, way, works, lid: told, dusk } = pointAt(story, at);
    const lid = Math.max(told, lifted);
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
    }) as [number, number, number, number];
    shown = next;
    show();
    const moving = next.some((value, i) => value !== goal[i]);
    last = moving ? now : -1;
    return moving;
  };
  stage.onResize = show;
  const move = (next: [number, number, number, number], now = reducedMotion): void => {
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
    go: (at, now) => move([at, goal[1], goal[2], goal[3]], now),
    lean: (azimuth, polar) => move([goal[0], azimuth, polar, goal[3]]),
    get at() {
      return shown[0];
    },
    labels() {
      const built = there();
      const low = shown[3];
      const ties = { ...LABELS };
      for (const [id, room] of Object.entries(ROOMS)) {
        const roof = LABELS[id] ?? room;
        ties[id] = [roof[0] + (room[0] - roof[0]) * low, roof[1] + (room[1] - roof[1]) * low, roof[2] + (room[2] - roof[2]) * low];
      }
      return stage.locate(ties).map(({ front, ...label }) => ({ ...label, built: front ? (built.get(label.id) ?? 1) : 0 }));
    },
    pick(x, y) {
      const { from, way } = stage.sight(x, y);
      const built = there();
      const lid = Math.max(pointAt(story, shown[0]).lid, shown[3]);
      const lifted = (tag = ''): boolean => lid > 0.3 && (tag === 'toiture' || tag === 'photovoltaique');
      const piece = firstOn(model, from, way, ({ tag }) => (built.get(tag ?? '') ?? 1) > 0.5 && !lifted(tag));
      return piece?.tag && piece.tag in ZONES ? piece.tag : null;
    },
    highlight(domains) {
      stage.highlight(domains);
      move([goal[0], goal[1], goal[2], domains?.some((id) => id in ROOMS) ? 1 : 0]);
    },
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
