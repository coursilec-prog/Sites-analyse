/**
 * What a model is made of, in the order of the works: the house that is already there, then each piece of
 * the project. Tells how a piece arrives when the project builds itself, and where it goes when the
 * project opens to show its layers. Names are shared with the page, which ties a price to each of them.
 */
import type { Part, PolyPart, SceneModel } from '../model/parts';
import type { PresetName } from '../types';

export type Piece = Part | PolyPart;

export type Come =
  /** Grows up from its foot. */
  | 'rise'
  /** Comes down in one go. */
  | 'drop'
  /** Laid one after the other, from close above. */
  | 'lay'
  /** Unrolls over the ground. */
  | 'spread'
  /** Pushed in from the outside. */
  | 'slide'
  /** Swells in its place. */
  | 'grow'
  /** Same for a whole object, whatever it is made of: a table and its chairs, a car. */
  | 'whole'
  /** Water: comes up from the bottom. */
  | 'fill'
  /** The other way round: there from the start, and taken away when its turn comes. */
  | 'dig'
  /** There from the start. */
  | 'stay';

/** Where the parts of a layer go once the model is open, in metres. */
export interface Open {
  up?: number;
  /** Higher again by this share of the depth of the project: what lies under a large one shows too. */
  over?: number;
  /** Away from the middle of the layer, through the thin side of each part: panes, doors, walls. */
  out?: number;
  /** The other way: the fronts of a kitchen come towards the room. */
  into?: number;
  /** Away from the slope a part lies on. */
  lift?: number;
  front?: number;
  right?: number;
}

export interface Layer {
  id: string;
  /** Tags or materials of its parts, or a closer look at them. */
  of: RegExp | ((name: string, piece: Piece) => boolean);
  /** Materials that hold its label, when some of its parts would mislead: the vanity rather than its mirror. */
  tip?: RegExp;
  come: Come;
  /** Order of its parts; found from their places when it is not said. */
  along?: 'x' | '-x' | 'y' | 'z' | '-z';
  open?: Open;
  /** Its parts make one object, which leaves by its own thin side: a rail with its bars. */
  one?: boolean;
  /** Its sheets are laid strip after strip, about this wide in metres, from their lowest edge up. */
  strips?: number;
  /** Already there, or only there to give the scale: it has no name in the page. */
  site?: boolean;
  /** It has a name in the page all the same: the walls of a room that is done up. */
  known?: boolean;
  /** Share of the time of the works, 1 by default. */
  time?: number;
  /** Its turn in the works, 0 to 1, when a story decides of it; null: there from the start. Otherwise layers follow each other. */
  turn?: readonly [number, number] | null;
  /** Colour it takes once the model is open, and how much thicker its pipes get: thin and white, they would not show. */
  tint?: string;
  swell?: number;
}

/** How the camera turns when the model opens, from the usual view: farther aside, higher. */
export interface Turn {
  azimuth?: number;
  polar?: number;
}

/* ------------------------------------------------------------- closer looks */

const tilted = (p: Piece): boolean => !!p.r && (Math.abs(Math.sin(p.r[0])) > 0.04 || Math.abs(Math.sin(p.r[2])) > 0.04);
const upright = (p: Piece): boolean => 's' in p && !tilted(p) && p.s[1] > 2 * Math.max(p.s[0], p.s[2]);
const small = (p: Piece): boolean => 's' in p && p.s[0] * p.s[2] < 3;
const high = (p: Piece): boolean => p.p[1] > 1.3;
const hung = (p: Piece): boolean => 's' in p && p.p[1] - p.s[1] / 2 > 1.2;
const thick = (p: Piece): boolean => 's' in p && Math.min(p.s[0], p.s[2]) > 0.035;
const named = (of: RegExp, more: (p: Piece) => boolean) => (name: string, p: Piece): boolean => of.test(name) && more(p);

/** The house a project leans on: its walls, its roof, then its windows and what dresses them. */
const HOUSE: readonly Layer[] = [
  { id: 'maison', of: /^(wall|plinth|facade|doorstep|decor-stone|decor-paving|wall-cap|floor|floor-alt|interior-(wall|floor))$/, come: 'rise', site: true, time: 0.8 },
  { id: 'maison-toit', of: /^(roof-edge|house-roof|house-ridge|roof-tiles|tiles|decor-(roof|ridge|gable|gutter|trim))$/, come: 'drop', site: true, time: 0.7 },
  { id: 'maison-ouvertures', of: /^(window|window-frame|door|opening|decor-(shutter|door|steel|frame|shrub)|shrub)$/, come: 'grow', site: true, time: 0.6 },
];
const FURNITURE: Layer = { id: 'mobilier', of: /^(meuble$|decor-)/, come: 'whole', site: true, time: 0.6 };
/** What a house shows once its roof has left, and before it comes. */
const ROOMS: readonly Layer[] = [
  { id: 'cloisons', of: /^inside-/, come: 'rise', site: true, time: 0.6 },
  { id: 'mobilier', of: /^meuble$/, come: 'whole', site: true, time: 0.7 },
];
const GARDEN: Layer = { id: 'jardin', of: /^(hedge|shrub|crown|trunk|plant|plant-top|planter|soil|measure|arrow|decor-shrub)$/, come: 'grow', site: true, time: 0.5 };
const CARS: Layer = { id: 'voitures', of: /^car-/, come: 'whole', along: 'x', site: true, time: 0.8 };

/* ------------------------------------------------------------------ tables */

export const LAYERS: Readonly<Record<PresetName, readonly Layer[]>> = {
  pergola: [
    ...HOUSE,
    { id: 'sol', of: /^(slab|sol)$/, come: 'spread', time: 0.7 },
    { id: 'poteaux', of: named(/^structure$/, upright), come: 'rise', along: 'x' },
    { id: 'cadre', of: /^structure$/, come: 'drop', open: { up: 0.35, over: 0.12 } },
    { id: 'eclairage', of: /^led$/, come: 'grow', open: { up: 0.55, over: 0.2 }, time: 0.5 },
    { id: 'lames', of: /^(louver|canvas|roof-panel)$/, come: 'lay', open: { up: 0.75, over: 0.28 }, time: 1.5 },
    { id: 'chauffage', of: /^heater-/, come: 'grow', open: { front: 0.7, up: 0.3 }, time: 0.5 },
    { id: 'store', of: /^(zip|glass)$/, come: 'drop', open: { out: 1.1 }, time: 0.8 },
    { id: 'capteurs', of: /^capteurs$/, come: 'grow', open: { up: 1, over: 0.36 }, time: 0.4 },
    FURNITURE,
  ],
  carport: [
    ...HOUSE,
    { id: 'sol', of: /^sol$/, come: 'spread', time: 0.7 },
    { id: 'poteaux', of: named(/^structure$/, upright), come: 'rise', along: 'x' },
    { id: 'paroi', of: /^paroi$/, come: 'lay', along: 'y', open: { out: 0.9 } },
    { id: 'rangement', of: /^rangement$/, come: 'lay', along: 'y', open: { out: 0.9 } },
    { id: 'cadre', of: /^structure$/, come: 'drop', open: { up: 0.3, over: 0.1 } },
    { id: 'toit', of: /^polycarbonate$/, come: 'lay', along: 'x', open: { up: 0.7, over: 0.2 }, tint: '#7fb9d3', time: 1.3 },
    { id: 'toit', of: /^(roof-(steel|core|lining)|pv|pv-back)$/, come: 'lay', along: 'x', open: { up: 0.7, over: 0.2 }, time: 1.3 },
    { id: 'gouttiere', of: /^gouttiere$/, come: 'slide', open: { up: 0.5, over: 0.15 }, time: 0.5 },
    { id: 'eclairage', of: /^eclairage$/, tip: /^led/, come: 'grow', open: { front: 0.6 }, time: 0.5 },
    CARS,
  ],
  veranda: [
    ...HOUSE,
    { id: 'dalle', of: /^(slab|dalle)$/, come: 'spread', time: 0.7 },
    { id: 'ossature', of: named(/^structure$/, (p) => !tilted(p)), come: 'rise', along: 'x', time: 1.2 },
    { id: 'chevrons', of: /^structure$/, come: 'drop', along: 'x', open: { up: 0.4, over: 0.13 } },
    { id: 'toit', of: named(/^(roof-panel|roof-poly|glass)$/, tilted), come: 'lay', along: 'x', open: { up: 0.8, over: 0.27 }, time: 1.2 },
    { id: 'vitrage', of: /^(facade-)?glass$/, come: 'slide', along: 'x', open: { out: 0.95 }, time: 1.2 },
    { id: 'carrelage', of: /^carrelage$/, come: 'lay', along: 'x', open: { up: 0.22 }, time: 0.8 },
    { id: 'stores', of: /^stores$/, come: 'lay', along: 'x', open: { up: 0.12, over: 0.04 }, time: 0.8 },
    { id: 'eclairage', of: /^eclairage$/, tip: /^spot$/, come: 'grow', along: 'x', open: { up: 0.24 }, time: 0.5 },
    { id: 'chauffage', of: /^chauffage$/, come: 'slide', open: { front: 0.5, up: 0.3 }, time: 0.5 },
    { id: 'volets', of: /^volets$/, come: 'drop', along: 'x', open: { out: 1.7 }, time: 0.8 },
    FURNITURE,
  ],
  cloture: [
    { id: 'rue', of: /^(pavement|road|gravel)$/, come: 'spread', site: true, time: 0.7 },
    { id: 'pente', of: /^pente$/, come: 'spread', time: 0.6 },
    { id: 'piliers', of: /^(masonry|masonry-cap)$/, come: 'rise', along: 'x' },
    { id: 'poteaux', of: named(/^(fence|fence-post)$/, (p) => upright(p) && thick(p)), come: 'rise', along: 'x' },
    { id: 'soubassement', of: /^soubassement$/, come: 'lay', along: 'x', open: { up: 0.35 }, time: 0.8 },
    { id: 'panneaux', of: /^fence$/, come: 'lay', along: 'x', open: { up: 0.9 }, time: 1.6 },
    { id: 'occultation', of: /^fence-strip$/, come: 'lay', along: 'x', open: { up: 0.9, front: 0.8 } },
    { id: 'portail', of: /^portail/, come: 'slide', along: 'x', open: { front: 1.3 }, time: 1.1 },
    { id: 'portillon', of: /^portillon$/, come: 'slide', open: { front: 1.3 }, time: 0.8 },
    { id: 'suite', of: /^ghost-/, come: 'grow', site: true, time: 0.4 },
  ],
  terrasse: [
    ...HOUSE,
    { id: 'dalle', of: /^dalle$/, come: 'spread', time: 0.7 },
    { id: 'structure', of: /^(deck-frame|deck-masonry|concrete|lambourde|plot)$/, come: 'lay', along: 'x', open: { up: 0.12 } },
    { id: 'marches', of: /^marches$/, come: 'slide', open: { front: 0.9 }, time: 0.7 },
    { id: 'revetement', of: /^(deck-\d|deck-joint|concrete-joint)$/, come: 'lay', open: { up: 0.5, over: 0.38 }, time: 2 },
    { id: 'caniveau', of: /^caniveau$/, come: 'slide', open: { up: 0.62, over: 0.38, front: 0.4 }, time: 0.5 },
    { id: 'garde-corps', of: /^railing$/, come: 'rise', along: 'x', open: { up: 0.9, over: 0.46 } },
    { id: 'eclairage', of: /^deck-light$/, come: 'grow', open: { up: 0.85, over: 0.42 }, time: 0.5 },
    { id: 'jardin', of: /^(lawn-new|turf-|path-|gravel|planter|soil|plant)/, come: 'lay', time: 0.8 },
    { ...FURNITURE, open: { up: 0.5, over: 0.38 } },
  ],
  piscine: [
    ...HOUSE,
    { id: 'pelouse', of: /^lawn$/, come: 'stay', site: true, time: 0.1 },
    { id: 'terrassement', of: /^(fouille|terre)$/, come: 'dig', time: 0.8 },
    { id: 'bassin', of: /^(pool-wall|pool-floor|pool-line|spa-shell|spa-skirt|spa-slab|spa-pillow|skimmer)$/, come: 'rise', open: { up: 1.75 }, time: 1.2 },
    { id: 'projecteurs', of: /^pool-light$/, come: 'grow', open: { up: 3.5 }, time: 0.4 },
    { id: 'margelles', of: /^(coping|coping-joint)$/, come: 'lay', open: { up: 3.2 }, time: 0.9 },
    { id: 'plage', of: /^deck-/, come: 'lay', open: { up: 0.35 }, time: 1.3 },
    { id: 'filtration', of: /^plant-/, come: 'whole', open: { up: 0.4, right: 0.4 }, time: 0.7 },
    { id: 'pac', of: /^heat-pump/, come: 'whole', open: { up: 0.4, right: 0.4 }, time: 0.6 },
    { id: 'eau', of: /^(water|water-deep|water-body)$/, come: 'fill', open: { up: 2.75 }, time: 1.1 },
    { id: 'robot', of: /^robot/, come: 'whole', open: { up: 2.3 }, time: 0.5 },
    { id: 'securite', of: /^(alarm|cover-|enclosure-|fence-)/, come: 'drop', open: { up: 3.9 }, time: 0.8 },
    FURNITURE,
  ],
  'house-energy': [
    { id: 'maison', of: named(/^(pad|floor)$/, (p) => !small(p)), come: 'spread', site: true, time: 0.6 },
    { id: 'maison-murs', of: /^(wall|wall-cap|window)$/, come: 'rise', along: 'x', site: true, time: 1.2 },
    FURNITURE,
    { id: 'ancienne', of: /^old$/, come: 'grow', open: { up: 3.1, front: 0.6 }, time: 0.5 },
    { id: 'emetteurs', of: /^(radiator|loop)$/, come: 'grow', along: 'x', open: { up: 3.1 }, tint: '#f0915c', time: 1.2 },
    { id: 'tampon', of: /^tampon$/, come: 'drop', open: { up: 3.1 }, tint: '#a9c4d6', time: 0.6 },
    { id: 'eau-chaude', of: named(/^appliance/, (p) => 'shape' in p && p.shape === 'cylinder'), come: 'drop', open: { up: 3.1 }, tint: '#f3b083', time: 0.7 },
    { id: 'module', of: /^appliance/, come: 'drop', open: { up: 3.1 }, tint: '#dfe5e8', time: 0.6 },
    { id: 'liaisons', of: /^pipe$/, come: 'grow', along: '-x', open: { up: 3.1 }, tint: '#e0602c', swell: 2.2, time: 1.2 },
    { id: 'unite', of: /^(unit|fan|pad)$/, come: 'slide', open: { up: 3.1 }, time: 0.9 },
    { id: 'balcon', of: /^railing$/, come: 'rise', site: true, time: 0.4 },
    GARDEN,
  ],
  floorplan: [
    { id: 'maison', of: named(/^(pad|floor|floor-alt)$/, (p) => !small(p)), come: 'spread', site: true, time: 0.6 },
    { id: 'maison-murs', of: /^(wall|wall-cap)$/, come: 'rise', along: 'x', site: true, time: 1.2 },
    FURNITURE,
    { id: 'unites', of: /^(appliance|appliance-trim|unit-dark|grille)$/, come: 'slide', along: 'x', open: { up: 2.4 }, tint: '#6db7d8', time: 1 },
    { id: 'liaisons', of: /^(trunking|pipe)$/, come: 'grow', along: 'x', open: { up: 2.4 }, tint: '#2f8fba', swell: 1.6, time: 1.2 },
    { id: 'groupe', of: /^(unit|bracket|fan|pad)$/, come: 'slide', open: { up: 2.4 }, time: 0.9 },
    { id: 'balcon', of: /^(railing|roof)$/, come: 'rise', site: true, time: 0.4 },
  ],
  roof: [
    ...HOUSE,
    { id: 'toit-plat', of: /^flat-roof$/, come: 'drop', site: true, time: 0.5 },
    { id: 'echafaudage', of: /^echafaudage$/, come: 'rise', along: 'x', open: { front: 1.6 }, time: 0.8 },
    { id: 'rails', of: /^(pv-rail|solin)$/, come: 'lay', along: 'x', open: { lift: 0.8 }, time: 0.9 },
    { id: 'panneaux', of: /^pv-(module|black)$/, come: 'lay', along: 'x', open: { lift: 2.1 }, time: 2 },
    { id: 'grille', of: /^grille$/, come: 'grow', open: { lift: 1.45 }, time: 0.6 },
    { id: 'batterie', of: /^battery$/, come: 'slide', open: { front: 0.9 }, time: 0.6 },
    { id: 'soleil', of: /^arrow$/, come: 'grow', site: true, time: 0.4 },
    GARDEN,
  ],
  immobilier: [
    { id: 'terrain', of: /^(lawn|yard|paving|sidewalk|road|line)$/, come: 'spread', time: 0.8 },
    { id: 'murs', of: /^(wall|plinth|trim)$/, come: 'rise', time: 1.2 },
    ...ROOMS,
    { id: 'toit', of: /^(roof|roof-edge|tiles|lucarne|decor-(roof|ridge|gable|gutter|trim))$/, come: 'drop', open: { up: 2.2, over: 0.22 }, time: 1 },
    { id: 'ouvertures', of: /^(window|window-frame|window-lit|door|shutter|auvent|decor-)/, come: 'grow', along: 'x', site: true, time: 0.9 },
    { id: 'garage', of: /^garage/, come: 'slide', time: 0.6 },
    { id: 'annexe', of: /^annexe$/, come: 'rise', time: 0.6 },
    { id: 'exterieur', of: /^(deck|slab|railing)$/, come: 'slide', open: { front: 0.6 }, time: 0.7 },
    { id: 'cloture', of: /^(hedge|masonry|crown|trunk|shrub)$/, come: 'grow', site: true, time: 0.9 },
    { id: 'logement', of: /^highlight$/, come: 'grow', time: 0.5 },
    CARS,
  ],
  joinery: [
    { id: 'maison', of: /^(facade|plinth|interior-(wall|floor)|decor-(stone|paving))$/, come: 'rise', site: true, time: 1 },
    { id: 'maison-toit', of: /^(roof-edge|roof-tiles|decor-)/, come: 'drop', site: true, time: 0.8 },
    { id: 'appuis', of: /^stone-sill$/, come: 'slide', open: { front: 0.3 }, time: 0.5 },
    { id: 'cadres', of: /^(joinery-out|entrance-door)$/, come: 'slide', along: 'x', open: { front: 2.1 } },
    { id: 'vitrage', of: /^glass$/, come: 'slide', along: 'x', open: { front: 1.35 }, tint: '#8cc4d6' },
    { id: 'interieur', of: /^(joinery-in|handle-steel)$/, come: 'slide', along: 'x', open: { front: 0.6 } },
    { id: 'volets', of: /^(shutter|shutter-slat|solar-cell)$/, come: 'drop', along: 'x', open: { front: 2.9 }, time: 0.9 },
    GARDEN,
  ],
  kitchen: [
    { id: 'piece', of: /^(kitchen-floor|floor-joint)$/, come: 'lay', along: 'x', site: true, time: 0.9 },
    { id: 'murs', of: /^(room-wall|window-frame|glass)$/, come: 'rise', site: true, time: 0.8 },
    // Wall units leave with their doors: the splashback shows.
    { id: 'meubles', of: named(/^carcass$/, hung), come: 'slide', along: 'x', open: { up: 0.72 }, time: 1.4 },
    { id: 'meubles', of: /^carcass$/, come: 'slide', along: 'x', time: 1.4 },
    { id: 'plan', of: /^worktop$/, come: 'drop', along: 'x', open: { up: 0.22, into: 0.12 }, time: 0.9 },
    { id: 'evier', of: /^sink-/, come: 'drop', open: { up: 0.5, into: 0.12 }, time: 0.5 },
    { id: 'credence', of: /^splashback$/, come: 'slide', open: { up: 0.12 }, time: 0.5 },
    { id: 'electromenager', of: named(/^(hob|hob-ring|black-glass|appliance-white|hood|oven)/, small), come: 'drop', open: { up: 0.5, into: 0.12 }, time: 0.7 },
    { id: 'facades', of: named(/^(front|bar-handle)$/, high), come: 'slide', along: 'x', open: { up: 0.72, into: 0.3 }, time: 1.2 },
    { id: 'facades', of: /^(front|bar-handle)$/, come: 'slide', along: 'x', open: { into: 0.85 }, time: 1.4 },
    { id: 'deco', of: /^(plant-|stool-)/, come: 'whole', site: true, time: 0.4 },
  ],
  bathroom: [
    { id: 'piece', of: /^(bath-floor|floor-joint)$/, come: 'lay', along: 'x', site: true, time: 0.9 },
    { id: 'murs', of: /^(bath-wall|wall-joint|wall-cut|window-frame|frosted|door-leaf|roof-slope)$/, tip: /^bath-wall$/, come: 'rise', site: true, known: true, time: 0.9 },
    { id: 'ancienne', of: /^ghost$/, come: 'grow', time: 0.5 },
    { id: 'receveur', of: /^(receveur|wet-tile)$/, come: 'drop', open: { up: 0.3 }, time: 0.8 },
    { id: 'baignoire', of: /^baignoire$/, tip: /^(ceramic|ghost)$/, come: 'drop', open: { up: 0.3 }, time: 0.8 },
    { id: 'sol', of: /^sol$/, come: 'spread', time: 0.7 },
    { id: 'robinetterie', of: /^chrome$/, come: 'grow', open: { into: 0.25 }, time: 0.7 },
    { id: 'paroi', of: /^shower-glass$/, come: 'slide', open: { into: 0.9 }, time: 0.8 },
    { id: 'securite', of: /^(grab-bar|seat)$/, come: 'slide', open: { into: 0.5 }, time: 0.6 },
    { id: 'meuble', of: /^vasque$/, tip: /^(vanity|ceramic)$/, come: 'slide', open: { into: 0.55 }, time: 0.7 },
    { id: 'sanitaires', of: /^wc$/, come: 'drop', open: { up: 0.3 }, time: 0.8 },
    { id: 'barre', of: /^barre$/, come: 'slide', open: { into: 0.5 }, one: true, time: 0.5 },
    { id: 'seche-serviettes', of: /^seche-serviettes$/, come: 'slide', open: { into: 0.5 }, one: true, time: 0.5 },
    { id: 'deco', of: /^bath-mat$/, come: 'whole', site: true, time: 0.4 },
  ],
  extension: [
    { id: 'maison', of: named(/^(wall|plinth)$/, (p) => p.p[0] < 2.5), come: 'rise', site: true, time: 0.7 },
    { id: 'maison-toit', of: /^(house-roof|house-ridge|decor-(roof|ridge|gable|gutter|trim))$/, come: 'drop', site: true, time: 0.6 },
    { id: 'maison-ouvertures', of: /^(window|window-frame|door|decor-(shutter|door|steel|frame|shrub|stone|paving))$/, come: 'grow', site: true, time: 0.5 },
    { id: 'dalle', of: /^(floor|plinth|dalle)$/, come: 'spread', time: 0.6 },
    { id: 'murs', of: /^(cladding|render|cladding-board|wall)$/, come: 'rise', along: 'x', time: 1.6 },
    ...ROOMS,
    { id: 'toit', of: /^(flat-membrane|coping|new-roof|new-roof-seam|green|new-gable)/, come: 'drop', open: { up: 1.2, over: 0.16 }, time: 1.1 },
    { id: 'baies', of: /^(bay-frame|glass|entrance-door|sectional-door)$/, come: 'slide', open: { out: 0.9 }, time: 0.9 },
    GARDEN,
  ],
  toiture: [
    { id: 'maison', of: /^(wall|plinth|decor-(stone|paving))$/, come: 'rise', site: true, time: 1 },
    ...ROOMS,
    { id: 'maison-ouvertures', of: /^(window|window-frame|door|decor-(shutter|door|steel|frame|shrub|trim))$/, come: 'grow', site: true, time: 0.6 },
    { id: 'charpente', of: /^(rafter|roof-void)$/, come: 'drop', along: 'x', open: { up: 0.5, over: 0.08 }, time: 0.9 },
    { id: 'cheminee', of: /^chimney/, come: 'rise', open: { up: 1.8, over: 0.44 }, time: 0.5 },
    { id: 'isolation', of: /^(sarking-board|insulation)$/, come: 'lay', along: 'x', open: { up: 0.8, over: 0.19 }, time: 0.8 },
    { id: 'ecran', of: /^membrane$/, come: 'lay', along: 'y', strips: 1.5, open: { up: 1.1, over: 0.28 }, time: 0.8 },
    { id: 'liteaux', of: /^batten$/, come: 'lay', along: 'y', open: { up: 1.4, over: 0.35 }, time: 0.9 },
    { id: 'gouttieres', of: /^gutter$/, come: 'slide', open: { out: 0.7 }, time: 0.6 },
    { id: 'fenetres', of: /^(fenetre-de-toit|glass)$/, come: 'drop', open: { up: 2.5, over: 0.48 }, time: 0.6 },
    { id: 'couverture', of: /^(roof-cover|tile-course|flat-membrane|coping)$/, come: 'lay', along: 'y', strips: 0.7, open: { up: 1.8, over: 0.44 }, time: 1.8 },
    { id: 'faitage', of: /^ridge-cap$/, come: 'drop', open: { up: 2.3, over: 0.48 }, time: 0.5 },
    GARDEN,
  ],
};

/** Where to look from once the model is open. */
export const TURNS: Partial<Record<PresetName, Turn>> = {
  joinery: { azimuth: 8, polar: -1 },
  immobilier: { polar: -14 },
  extension: { polar: -12 },
  toiture: { polar: 6 },
  kitchen: { azimuth: 6, polar: -3 },
};

const nameOf = (piece: Piece): string => piece.tag ?? piece.mat;

/** Index of the layer of a piece. What no table knows is a part of the house. */
export function layerOf(layers: readonly Layer[], piece: Piece): number {
  const name = nameOf(piece);
  const at = layers.findIndex(({ of }) => (typeof of === 'function' ? of(name, piece) : of.test(name)));
  return Math.max(0, at);
}

/** Pieces that no layer claims: checked by the tests, for every option of every preset. */
export function strangers(model: Pick<SceneModel, 'parts' | 'polys'>, layers: readonly Layer[]): string[] {
  const out = new Set<string>();
  for (const piece of [...model.parts, ...model.polys]) {
    const name = nameOf(piece);
    if (!layers.some(({ of }) => (typeof of === 'function' ? of(name, piece) : of.test(name)))) out.add(name);
  }
  return [...out].sort();
}
