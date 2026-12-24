/**
 * The property told while a page is scrolled: from one stop to the next, the camera goes to other domains
 * and what the way brings is built. Pure: the scene only asks where everything is at a given point.
 */
import type { Aside, MaterialSpec, PolyPart, SceneModel, Vec3 } from '../model/parts';
import { boxFrom, tagged } from '../model/parts';
import type { Come, Layer, Open, Piece } from '../staging/layers';
import type { ShowcaseStop } from '../types';
import { POOL } from './additions';
import { ZONES } from './estate';

export type Stop = ShowcaseStop;

/** What a stop shows: angles, and the points to keep in the picture. */
export interface Sight {
  azimuth: number;
  polar: number;
  points: readonly Vec3[];
}

/* ------------------------------------------------------------------ works */

type Turn = readonly [from: number, to: number];

/** Pieces of a domain: their tag and materials, how they come, and their turn among the works of the domain. */
type Row = readonly [tag: string, mats: RegExp, come: Come, turn: Turn, more?: { along?: Layer['along']; open?: Open; when?: (piece: Piece) => boolean }];

const flat = (p: Piece): boolean => 'outline' in p;
/** The chimney goes up through the roof, on the left of its middle. */
const chimney = (p: Piece): boolean => 's' in p && Math.abs(p.p[0] + 0.7) < 0.5 && p.p[1] > 4 && p.p[2] < -4.4 && p.s[0] < 0.8;
const wheel = (p: Piece): boolean => 's' in p && p.shape === 'cylinder' && p.p[1] < 0.6;
const tub = (p: Piece): boolean => p.p[0] > 9.5;
const inWall = (p: Piece): boolean => p.p[0] < -2 || p.p[0] > 8;

/** The lid of the house, high enough to leave the picture and take its shade away. */
const LID: Open = { up: 15 };

const WORKS: Readonly<Record<string, readonly Row[]>> = {
  murs: [
    ['sol', /^plinth$/, 'rise', [0, 0.2]],
    ['sol', /^(floor|bath-floor)$/, 'lay', [0.1, 0.5], { along: 'x' }],
    ['murs', /^wall$/, 'rise', [0.25, 0.9]],
    ['murs', /^decor-trim$/, 'drop', [0.75, 1]],
    ['sol', /^coping$/, 'lay', [0.5, 1], { along: 'x' }],
  ],
  toiture: [
    ['toiture', /^decor-trim$/, 'drop', [0, 0.3], { open: LID, when: (p) => !inWall(p) }],
    ['toiture', /^wall$/, 'rise', [0.05, 0.35], { open: LID, when: flat }],
    ['toiture', /^roof-cover$/, 'lay', [0.2, 0.8], { along: 'y', open: LID }],
    ['toiture', /^(wall|coping|decor-ridge)$/, 'rise', [0.55, 0.85], { along: 'y', open: LID, when: chimney }],
    ['toiture', /^decor-ridge$/, 'drop', [0.65, 0.92], { along: 'x', open: LID }],
    ['toiture', /^gutter$/, 'slide', [0.6, 0.8], { open: LID }],
    ['toiture', /^(structure|window|decor-trim|coping)$/, 'drop', [0.75, 1], { open: LID }],
    ['murs', /^gutter$/, 'rise', [0.7, 0.95]],
  ],
  photovoltaique: [
    ['photovoltaique', /^gutter$/, 'lay', [0, 0.35], { open: LID }],
    ['photovoltaique', /^pv-module$/, 'lay', [0.2, 1], { along: 'x', open: LID }],
  ],
  menuiseries: [['menuiseries', /./, 'slide', [0, 1], { along: 'x' }]],
  veranda: [
    ['veranda', /^(plinth|decor-paving)$/, 'rise', [0, 0.25]],
    ['veranda', /^structure$/, 'rise', [0.12, 0.7]],
    ['veranda', /^glass$/, 'slide', [0.5, 0.92], { along: 'z' }],
    ['veranda', /^louver$/, 'drop', [0.7, 0.95], { along: 'z' }],
    ['veranda', /./, 'whole', [0.75, 1]],
  ],
  extension: [
    ['extension', /^(plinth|decor-paving)$/, 'rise', [0, 0.2], { when: (p) => p.p[1] < 1 }],
    ['extension', /^soil$/, 'rise', [0.08, 0.5]],
    ['extension', /^cladding/, 'rise', [0.3, 0.85], { along: 'x' }],
    ['extension', /^(gravel|plinth)$/, 'drop', [0.6, 0.8]],
    ['extension', /^(structure|window)$/, 'slide', [0.6, 0.95], { when: (p) => p.p[1] < 2.6 }],
    ['extension', /./, 'drop', [0.75, 1]],
  ],
  terrasse: [
    ['terrasse', /^soil$/, 'spread', [0, 0.2]],
    ['terrasse', /^deck-/, 'lay', [0.05, 0.75], { along: 'x' }],
    ['terrasse', /^led$/, 'grow', [0.7, 0.85]],
    ['terrasse', /./, 'whole', [0.7, 1]],
  ],
  pergola: [
    ['pergola', /^structure$/, 'rise', [0, 0.6], { when: (p) => p.p[0] < 4.9 || p.p[0] > 7.1 || p.p[1] > 1.4 }],
    ['pergola', /^louver$/, 'drop', [0.4, 0.92], { along: 'x' }],
    ['pergola', /^led$/, 'grow', [0.85, 1]],
    ['pergola', /./, 'whole', [0.75, 1]],
  ],
  'piscine-spa': [
    ['fouille', /./, 'dig', [0, 0.32]],
    ['piscine-spa', /./, 'whole', [0.62, 1], { when: tub }],
    ['piscine-spa', /^pool-floor$/, 'spread', [0.25, 0.42]],
    ['piscine-spa', /^pool-wall$/, 'rise', [0.28, 0.5]],
    ['piscine-spa', /^water$/, 'fill', [0.58, 0.95]],
    ['piscine-spa', /^(coping|joint)$/, 'lay', [0.42, 0.72], { along: 'x' }],
    ['piscine-spa', /./, 'grow', [0.5, 0.65]],
  ],
  carport: [
    ['sol', /^gravel$/, 'spread', [0, 0.35]],
    ['carport', /^structure$/, 'whole', [0.65, 1], { when: wheel }],
    ['carport', /^structure$/, 'rise', [0.2, 0.7]],
    ['carport', /^polycarbonate$/, 'lay', [0.5, 0.85], { along: 'x' }],
    ['carport', /./, 'whole', [0.65, 1]],
  ],
  'cloture-portail': [['cloture-portail', /./, 'rise', [0, 1], { along: 'x' }]],
  'pompe-a-chaleur': [['pompe-a-chaleur', /./, 'whole', [0, 1]]],
  climatisation: [['climatisation', /./, 'whole', [0, 1]]],
  cuisine: [
    ['cuisine', /^(front|structure|chrome|gutter)$/, 'slide', [0, 0.7], { along: 'x', when: (p) => p.p[1] < 0.95 }],
    ['cuisine', /./, 'drop', [0.35, 1], { along: 'x' }],
  ],
  'salle-de-bain': [
    ['salle-de-bain', /^(joint|pool-wall)$/, 'spread', [0, 0.35]],
    ['salle-de-bain', /^glass$/, 'slide', [0.4, 0.75]],
    ['salle-de-bain', /./, 'drop', [0.2, 1], { along: 'x' }],
  ],
  interieur: [['interieur', /./, 'whole', [0, 1]]],
  jardin: [['jardin', /./, 'grow', [0, 1], { along: 'x' }]],
  'agence-immobiliere': [['agence-immobiliere', /./, 'whole', [0, 1]]],
};

/** On the way from a stop to the next one, 0 to 1: when the camera moves, when the pieces come. */
const TRAVEL: Turn = [0.02, 0.62];
const BUILD: Turn = [0.28, 0.96];
/** What lifts or goes dark does it with the camera. */
const TURN: Turn = [0.05, 0.6];
/** Everything goes back to the bare land. */
const UNDO: Turn = [0.04, 0.9];

const share = ([from, to]: Turn, t: number): number => Math.min(1, Math.max(0, (t - from) / (to - from)));
const smooth = (t: number): number => t * t * (3 - 2 * t);
const within = ([from, to]: Turn, [a, b]: Turn): Turn => [from + (to - from) * a, from + (to - from) * b];

/** Turns of several domains that come one after the other, each of them starting before the last one is over. */
function queue(count: number): Turn[] {
  const step = 1 / (count + 0.6);
  return Array.from({ length: count }, (_, i): Turn => [i * step, Math.min(1, i * step + step * 1.6)]);
}

/** The works go from the first stop to the last one, or from the second one when all is there to begin with. */
const startOf = (story: readonly Stop[]): number => (story[0]?.built && story.length > 2 ? 1 : 0);

/** Layers of the property, with their turns in this story. What no stop builds is there from the start. */
export function layersOf(story: readonly Stop[]): Layer[] {
  const start = startOf(story);
  const ways = Math.max(1, story.length - 1 - start);
  const turns = new Map<string, Turn>();
  story.forEach(({ builds = [] }, stop) => {
    if (stop <= start) return;
    const way: Turn = [(stop - 1 - start) / ways, (stop - start) / ways];
    queue(builds.length).forEach((turn, i) => turns.set(builds[i] as string, within(within(way, BUILD), turn)));
  });
  return [
    { id: 'terrain', of: (_, p) => /^(lawn|soil)$/.test(p.mat) && p.tag === 'sol', come: 'stay', site: true, turn: null },
    ...Object.entries(WORKS).flatMap(([id, rows]) =>
      rows.map(([tag, mats, come, turn, { along, open, when } = {}]): Layer => {
        const own = turns.get(id);
        return {
          id,
          of: (_, piece) => piece.tag === tag && mats.test(piece.mat) && (!when || when(piece)),
          come,
          ...(along && { along }),
          ...(open && { open }),
          turn: own ? within(own, turn) : null,
        };
      }),
    ),
  ];
}

/** How much of each domain has been built at a given progress of the works, 0 to 1. */
export function builtAt(layers: readonly Layer[], progress: number): Map<string, number> {
  const built = new Map<string, number>();
  const spans = new Map<string, [number, number]>();
  for (const { id, turn } of layers) {
    if (!turn) continue;
    const known = spans.get(id);
    spans.set(id, known ? [Math.min(known[0], turn[0]), Math.max(known[1], turn[1])] : [turn[0], turn[1]]);
  }
  for (const { id } of layers) built.set(id, spans.has(id) ? share(spans.get(id) as Turn, progress) : 1);
  return built;
}

/* ----------------------------------------------------------------- camera */

/** Where the camera looks from a stop. */
export function sightOf({ look = [], azimuth, polar, room = 0.4 }: Stop, model: SceneModel): Sight {
  const zones = look.flatMap((id) => ZONES[id] ?? []);
  const [first] = zones;
  const view = model.view ?? { azimuth: 32, polar: 61 };
  const points = first
    ? zones.flatMap(({ min, max }) => [min[0] - room, max[0] + room].flatMap((x) => [min[1], max[1] + room / 2].flatMap((y) => [min[2] - room, max[2] + room].map((z): Vec3 => [x, y, z]))))
    : (model.frame ?? []);
  return { azimuth: azimuth ?? first?.azimuth ?? view.azimuth, polar: polar ?? first?.polar ?? view.polar, points };
}

/** The story at a point: 2.4 is on the way from the third stop to the fourth one. */
export interface Point {
  from: number;
  to: number;
  /** How far the camera is on its way. */
  way: number;
  works: number;
  /** How high the roof is, and how dark it is outside. */
  lid: number;
  dusk: number;
}

export function pointAt(story: readonly Stop[], at: number): Point {
  const last = Math.max(0, story.length - 1);
  const t = Math.min(last, Math.max(0, at));
  const from = Math.min(Math.max(0, last - 1), Math.floor(t));
  const to = Math.min(last, from + 1);
  const u = t - from;
  const turned = smooth(share(TURN, u));
  const mix = (value: (stop: Stop) => number): number => {
    const [a, b] = [value(story[from] as Stop), value(story[to] as Stop)];
    return a + (b - a) * turned;
  };
  const start = startOf(story);
  const works = t < start ? 1 - smooth(share(UNDO, u)) : last ? (t - start) / (last - start) : 1;
  return { from, to, way: smooth(share(TRAVEL, u)), works, lid: mix((s) => (s.roofless ? 1 : 0)), dusk: mix((s) => s.dusk ?? 0) };
}

/* ----------------------------------------------------------------- pieces */

const EARTH: MaterialSpec = { kind: 'solid', color: '#8d6f52', roughness: 1, castShadow: true, receiveShadow: true };

/** Rows of tiles in place of the sheet that covers a slope: each of them draws the same tiles as the sheet. */
function courses(sheet: PolyPart, count: number): PolyPart[] {
  const xs = sheet.outline.map(([x]) => x);
  const ys = sheet.outline.map(([, y]) => y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return Array.from({ length: count }, (_, i): PolyPart => {
    const [a, b] = [y0 + ((y1 - y0) * i) / count, y0 + ((y1 - y0) * (i + 1)) / count];
    return { ...sheet, key: `${sheet.key}:row${i}`, outline: [[x0, a], [x1, a], [x1, b], [x0, b]] };
  });
}

/** The turf and the earth that are taken out where the pool goes. */
function plug(): { turf: PolyPart; earth: ReturnType<typeof boxFrom> } {
  const { x0, x1, z0, z1 } = POOL;
  const top = -0.06;
  return {
    turf: { key: 'estate-plug', mat: 'lawn', outline: [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], thickness: 0.05, p: [0, top, 0], r: [Math.PI / 2, 0, 0] },
    earth: boxFrom('plug-earth', [x0 + 0.05, top - 1.05, z0 + 0.05], [x1 - x0 - 0.1, 0.98, z1 - z0 - 0.1]),
  };
}

/** What the story adds to the property, and what it takes the place of. */
export function storyAside(model: SceneModel): Aside {
  const sheets = model.polys.filter(({ mat }) => mat === 'roof-cover');
  const { turf: sheet, earth } = plug();
  const pieces = {
    parts: tagged('fouille', [earth]),
    polys: [...tagged('fouille', [sheet]), ...sheets.flatMap((poly) => courses(poly, 13))],
  };
  return { works: pieces, open: pieces, instead: new Set(sheets), materials: { 'plug-earth': EARTH } };
}
