/**
 * French text alternative of a scene (accessibility, PDF caption) and
 * user-facing notices. Pure functions, part of the light entry.
 */
import { buildingLayout, houseLayout } from './layout/building';
import { houseEnergyLayout } from './layout/energy';
import { floorplanLayout } from './layout/floorplan';
import { ROOF, roofLayout } from './layout/roof';
import { fenceLayout } from './layout/fence';
import { carportFrame, carportRoof, louverLayout, pergolaFrame, rafterPositions, solarLayout, vehicleCapacity } from './layout/frame';
import { verandaLayout } from './layout/glazed';
import { deckTop, lawnLayout, lightSpots, planterLayout, railingLayout, stairsLayout, terraceArea } from './layout/ground';
import { POOL, basinLayout, enclosureModules, poolArea, spaSide, straightSteps } from './layout/pool';
import type { ResolvedCarport, ResolvedFence, ResolvedFloorplan, ResolvedHouseEnergy, ResolvedPergola, ResolvedProperty, ResolvedRoof, ResolvedVeranda } from './params';
import { MAX_DRAWN_FENCE_LENGTH, MAX_DRAWN_PLOT, MAX_FLOORPLAN_ROOMS, assertPresetMatches, presetKit, resolveParams } from './params';
import type { ResolvedPool, ResolvedTerrace } from './params';
import { MAX_DRAWN_LAWN_AREA, MAX_DRAWN_PATH_LENGTH } from './params';
import type { BuildingStyle, FloorplanParams, SceneParams, ScenePreset, SideClosure } from './types';
import type { PathMaterial, TerraceMaterial } from './types';
import type { PoolDeckMaterial, PoolFinish, PoolSafety, PoolShape } from './types';

const NBSP = ' ';

/** 3.5 → "3,5" ; 4 → "4" (French decimal comma, at most two decimals). */
export function formatNumber(value: number, decimals = 2): string {
  const factor = 10 ** decimals;
  return String(Math.round(value * factor) / factor).replace('.', ',');
}

const metres = (value: number): string => `${formatNumber(value)}${NBSP}m`;
const plural = (count: number, singular: string, pluralForm = `${singular}s`): string =>
  `${count}${NBSP}${count > 1 ? pluralForm : singular}`;

/** Indicative names of the usual finishes; anything else is given as its hex code. */
const COLOR_NAMES: Record<string, string> = {
  '#383e42': 'gris anthracite',
  '#f1f0ea': 'blanc',
  '#0e0e10': 'noir',
  '#e6d2b5': 'ivoire clair',
  '#9a6b3f': 'ton bois',
  '#4a4f55': 'gris acier',
  '#2f5d3a': 'vert',
  '#6b5a4c': 'brun',
};

export function colorName(hex: string): string {
  return COLOR_NAMES[hex.toLowerCase()] ?? `couleur ${hex.toLowerCase()}`;
}

function list(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} et ${items[items.length - 1]}`;
}

const CLOSURE_TEXT: Record<Exclude<SideClosure, 'none'>, string> = {
  'zip-screen': 'un store zip',
  glass: 'des panneaux vitrés',
  slats: 'un claustra',
};

export function describePergola(p: ResolvedPergola): string {
  const frame = pergolaFrame(p);
  const kind = { louvers: 'bioclimatique', fixed: 'à toit fixe', canvas: 'à toile rétractable', wood: 'en bois' }[p.roof];
  const mount = p.mount === 'wall' ? 'adossée à la façade' : 'autoportée';
  const sentences = [
    `Pergola ${kind} ${mount}, ${metres(p.width)} de large sur ${metres(p.depth)} d'avancée, ` +
      `hauteur ${metres(p.height)}, structure ${colorName(p.color)}, ${plural(frame.posts.length, 'poteau', 'poteaux')}.`,
  ];
  if (p.roof === 'louvers') {
    const count = louverLayout(frame.innerDepth, frame.section).count * frame.bays;
    const state = p.louverAngle < 1 ? 'fermées' : `ouvertes à ${formatNumber(p.louverAngle, 0)}°`;
    sentences.push(`Toit à ${count}${NBSP}lames orientables, ${state}.`);
  } else if (p.roof === 'fixed') {
    sentences.push('Toit fixe en panneaux pleins.');
  } else if (p.roof === 'canvas') {
    sentences.push(`Toile déployée à ${formatNumber(p.canvasDeployed * 100, 0)}${NBSP}%.`);
  } else {
    sentences.push(`Toit ajouré à ${rafterPositions(p.width).length}${NBSP}chevrons.`);
  }
  const sideNames = { left: 'côté gauche', right: 'côté droit', front: 'face avant', back: 'face arrière' } as const;
  const closed = (Object.keys(sideNames) as Array<keyof typeof sideNames>)
    .filter((side) => p.sides[side] !== 'none')
    .map((side) => `${sideNames[side]} fermé${side === 'left' || side === 'right' ? '' : 'e'} par ${CLOSURE_TEXT[p.sides[side] as Exclude<SideClosure, 'none'>]}`);
  if (closed.length) sentences.push(`${capitalize(list(closed))}.`);
  const options = [p.led ? 'éclairage LED' : '', p.heater ? 'chauffage infrarouge' : '', p.sensors ? 'capteurs de pluie et de vent' : ''].filter(Boolean);
  if (options.length) sentences.push(`${capitalize(list(options))}.`);
  if (p.base !== 'terrace') sentences.push(p.base === 'pads' ? 'Un plot de béton sous chaque poteau.' : 'Dalle de béton sous la pergola.');
  return sentences.join(' ');
}

export function describeCarport(p: ResolvedCarport): string {
  const frame = carportFrame(p);
  const material = { aluminium: 'en aluminium', wood: 'en bois', steel: 'en acier' }[p.material];
  const mount = { freestanding: 'autoporté', wall: 'adossé à un mur', 'between-walls': 'entre deux murs' }[p.mount];
  const posts = frame.posts.length ? plural(frame.posts.length, 'poteau', 'poteaux') : 'sans poteau';
  const sentences = [
    `Carport ${material} ${mount}, ${metres(p.width)} de large sur ${metres(p.depth)} de profondeur, ` +
      `hauteur de passage ${metres(p.height)}, structure ${colorName(p.color)}, ${posts}.`,
  ];
  if (p.roof === 'solar') {
    const roof = carportRoof(p);
    const modules = solarLayout(roof.width, roof.length).count;
    sentences.push(`Toit en pente de ${frame.pitch}° couvert de ${plural(modules, 'module photovoltaïque', 'modules photovoltaïques')}.`);
  } else {
    const covering = { polycarbonate: 'polycarbonate', 'steel-deck': 'bac acier', insulated: 'panneaux isolés' }[p.roof];
    sentences.push(`Toit en ${covering}, en pente de ${frame.pitch}°.`);
  }
  if (p.floor !== 'gravel') sentences.push(`Sol ${{ yard: 'existant', concrete: 'en dalle de béton', pavers: 'en pavés' }[p.floor]}.`);
  const fitted = [p.gutter ? "gouttière et descente à l'arrière" : '', p.led ? 'deux réglettes LED et leur détecteur' : ''].filter(Boolean);
  if (fitted.length) sentences.push(`${capitalize(list(fitted))}.`);
  const walls = [
    p.sideWalls.left ? 'côté gauche' : '',
    p.sideWalls.right ? 'côté droit' : '',
    p.sideWalls.back ? 'fond' : '',
  ].filter(Boolean);
  if (walls.length) sentences.push(`Parois${NBSP}: ${list(walls)}.`);
  if (frame.vehicles > 0) {
    const noun = p.vehicleKind === 'van' ? plural(frame.vehicles, 'fourgon') : plural(frame.vehicles, 'voiture');
    sentences.push(`${noun} à l'échelle sous l'abri.`);
  }
  return sentences.join(' ');
}

export function describeVeranda(p: ResolvedVeranda): string {
  const layout = verandaLayout(p);
  const shape = { rectangle: 'rectangulaire adossée', 'l-shape': 'en L, en retour sur le pignon', 'cut-corner': 'à pans coupés' }[p.shape];
  const structure = { aluminium: 'aluminium', pvc: 'PVC', wood: 'bois', steel: 'acier' }[p.structure];
  const roof = { glass: 'en verre', polycarbonate: 'en polycarbonate', insulated: 'plein isolé', mixed: 'mixte (panneaux pleins et vitrages)' }[p.roof];
  const opening = { sliding: 'coulissant', pocket: 'à galandage', hinged: 'à frappe' }[p.opening];
  const openingPlural = { sliding: 'coulissants', pocket: 'à galandage', hinged: 'à frappe' }[p.opening];
  const comfort = [
    p.floor === 'slab' ? 'dalle de béton neuve' : '',
    p.tiles ? 'carrelage au sol' : '',
    p.glazing === 'solar' ? 'vitrages à contrôle solaire' : p.glazing === 'triple' ? 'triple vitrage' : '',
    p.blinds && p.roof !== 'insulated' ? 'stores de toiture' : '',
    p.shutters ? 'volets roulants' : '',
    p.radiators > 0 ? plural(p.radiators, 'radiateur') : '',
    p.spots ? 'spots sous les chevrons' : '',
  ].filter(Boolean);
  return [
    `Véranda ${shape}, ${metres(p.width)} de large sur ${metres(p.depth)} d'avancée ` +
      `(environ ${formatNumber(layout.area, 1)}${NBSP}m²), structure en ${structure} ${colorName(p.color)}.`,
    `Toit ${roof} en pente de ${formatNumber(p.roofPitch, 0)}°, de ${metres(layout.ridgeHeight)} contre la façade ` +
      `à ${metres(p.eaveHeight)} en bas de pente.`,
    `Face avant à ${p.leaves}${NBSP}${p.leaves > 1 ? `vantaux ${openingPlural}` : `vantail ${opening}`}` +
      (p.openAmount > 0.01 ? `, ouverts à ${formatNumber(p.openAmount * 100, 0)}${NBSP}%.` : '.'),
    ...(comfort.length ? [`${capitalize(list(comfort))}.`] : []),
  ].join(' ');
}

export function describeFence(p: ResolvedFence): string {
  const layout = fenceLayout(p);
  const type = {
    'mesh-panel': 'en grillage rigide',
    'aluminium-slats': 'à lames aluminium',
    wood: 'en bois',
    composite: 'en composite',
    'wall-railing': 'sur muret avec grille',
  }[p.type];
  const sentences: string[] = [];
  if (p.length > 0) {
    sentences.push(
      `Clôture ${type} de ${metres(p.length)}, hauteur ${metres(p.height)}, ${colorName(p.color)}` +
        `${NBSP}: ${plural(layout.panelCount, 'panneau', 'panneaux')} et ${plural(layout.postCount, 'poteau', 'poteaux')} représentés.`,
    );
  }
  if (p.gate) {
    const style = { solid: 'plein', open: 'ajouré', 'semi-open': 'semi-ajouré' }[p.gate.style];
    const state = p.gate.open < 0.01 ? 'fermé' : `ouvert à ${formatNumber(p.gate.open * 100, 0)}${NBSP}%`;
    sentences.push(`Portail ${p.gate.kind === 'swing' ? 'battant' : 'coulissant'} ${style} de ${metres(p.gate.width)}${p.gate.motor ? ', motorisé' : ''}, ${state}.`);
  }
  if (p.pedestrianGate) sentences.push('Portillon piéton.');
  if (p.gate || p.pedestrianGate) sentences.push(p.pillars ? 'Piliers maçonnés.' : 'Poteaux métalliques.');
  if (p.basePlates) sentences.push(`Plaques de béton de 25${NBSP}cm sous les panneaux.`);
  if (p.slope) sentences.push('Terrain en pente, panneaux posés en paliers.');
  const notice = fenceNotice(p);
  if (notice) sentences.push(notice);
  return sentences.join(' ');
}

export function fenceNotice(p: ResolvedFence): string | null {
  if (!p.truncated) return null;
  return `Clôture de ${metres(p.length)}${NBSP}: seuls ${metres(MAX_DRAWN_FENCE_LENGTH)} sont représentés, le reste se prolonge à l'identique.`;
}

const AREA_FORMAT = /* @__PURE__ */ new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
/** 1500 → "1 500 m²" (narrow no-break space between thousands, as `Intl` writes it). */
export const squareMetres = (value: number): string => `${AREA_FORMAT.format(value)}${NBSP}m²`;

/** 0 → "au rez-de-chaussée", 1 → "au 1er étage", 3 → "au 3e étage". */
export function floorText(floor: number): string {
  if (floor === 0) return 'au rez-de-chaussée';
  return `au ${floor}${floor === 1 ? 'er' : 'e'}${NBSP}étage`;
}

const HOUSE_STYLE: Record<BuildingStyle, string> = {
  traditional: 'de style ancien',
  postwar: "de style d'après-guerre",
  suburban: 'de style pavillonnaire',
  contemporary: 'de style contemporain',
};

const BUILDING_STYLE: Record<BuildingStyle, string> = {
  traditional: 'ancien à toit mansardé',
  postwar: "d'après-guerre à toit plat",
  suburban: 'de résidence à toit de tuiles',
  contemporary: 'contemporain à toit plat',
};

export function describeProperty(p: ResolvedProperty): string {
  const sentences: string[] = [];
  if (p.kind === 'house') {
    const layout = houseLayout(p);
    const storeys = p.storeys === 1 ? 'de plain-pied' : p.storeys === 2 ? 'à un étage' : `à ${p.storeys - 1}${NBSP}étages`;
    const roof = layout.pitch > 0 ? 'toit de tuiles à deux pentes' : 'toit plat';
    sentences.push(
      `Maison ${storeys} ${HOUSE_STYLE[p.style]} d'environ ${squareMetres(p.area)} habitables, ${plural(p.rooms, 'pièce')}, ${roof}.`,
    );
    sentences.push(
      p.plot > 0
        ? `Terrain d'environ ${squareMetres(p.plot)}, ${p.garden ? 'avec jardin et arbres' : 'sans jardin'}.`
        : 'Maison sans terrain, en bord de rue.',
    );
    const extras = [
      layout.garage ? 'garage attenant' : '',
      layout.space ? 'place de stationnement à côté de la maison' : '',
      layout.shed ? 'dépendance au fond du jardin' : '',
      layout.terrace ? 'terrasse devant la maison' : '',
      layout.balcony ? "balcon à l'étage" : '',
    ].filter(Boolean);
    if (extras.length) sentences.push(`${capitalize(list(extras))}.`);
  } else {
    const layout = buildingLayout(p);
    sentences.push(
      `Appartement d'environ ${squareMetres(p.area)}, ${plural(p.rooms, 'pièce')}, ${p.topFloor ? 'au dernier étage' : floorText(p.floor)} ` +
        `d'un immeuble ${BUILDING_STYLE[p.style]} de ${layout.storeys}${NBSP}niveaux.`,
    );
    sentences.push("L'appartement est signalé par ses fenêtres éclairées et un cadre orange sur les façades.");
    const outdoor =
      layout.outdoor && layout.backBalcony
        ? 'terrasse côté rue et balcon côté cour'
        : layout.outdoor?.kind === 'terrace'
          ? 'terrasse'
          : layout.outdoor
            ? 'balcon'
            : '';
    const garden = layout.garden ? (layout.garden.kind === 'private' ? 'jardin privatif' : "espace vert devant l'immeuble") : '';
    const extras = [outdoor, garden, layout.box ? "garage fermé à côté de l'immeuble" : '', layout.parking ? "place de stationnement à côté de l'immeuble" : ''].filter(Boolean);
    if (extras.length) sentences.push(`${capitalize(list(extras))}.`);
  }
  const notice = propertyNotice(p);
  if (notice) sentences.push(notice);
  return sentences.join(' ');
}

export function propertyNotice(p: ResolvedProperty): string | null {
  if (p.kind !== 'house' || !p.plotTruncated) return null;
  return `Terrain de ${squareMetres(p.plot)}${NBSP}: seuls ${squareMetres(MAX_DRAWN_PLOT)} autour de la maison sont représentés.`;
}

const TERRACE_COVERING: Record<TerraceMaterial, string> = {
  pine: 'en lames de pin traité',
  exotic: 'en lames de bois exotique',
  composite: 'en lames composites',
  porcelain: 'en carrelage grès cérame',
  stone: 'en dalles de pierre naturelle',
  concrete: 'en béton désactivé',
};

const TERRACE_PATTERN: Record<TerraceMaterial, string> = {
  pine: 'Lames posées parallèlement à la façade, joints décalés.',
  exotic: 'Lames posées parallèlement à la façade, joints décalés.',
  composite: 'Lames posées parallèlement à la façade, joints décalés.',
  porcelain: `Carreaux de 60${NBSP}×${NBSP}60${NBSP}cm posés à joints alignés.`,
  stone: 'Dalles de longueurs variées posées en rangs.',
  concrete: `Joints de fractionnement tous les 2,5${NBSP}m environ.`,
};

const PATH_TEXT: Record<PathMaterial, string> = {
  gravel: 'en gravier',
  pavers: 'en pavés',
  slabs: 'en dalles',
  concrete: 'en béton désactivé',
};

/** 2000 → "2 000" (non-breaking space between thousands). */
const grouped = (value: number): string => String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
const surfaceText = (value: number): string => `${value >= 1000 ? grouped(value) : formatNumber(value, 1)}${NBSP}m²`;

export function describeTerrace(p: ResolvedTerrace): string {
  const sentences: string[] = [];
  if (p.terrace) {
    const shape = p.shape === 'l-shape' ? 'en L' : 'rectangulaire';
    const level = p.raised ? `surélevée à ${metres(deckTop(p))} du jardin` : 'de plain-pied';
    sentences.push(
      `Terrasse ${shape} ${TERRACE_COVERING[p.material]}, ${metres(p.length)} le long de la façade sur ` +
        `${metres(p.width)} d'avancée (${surfaceText(terraceArea(p))}), ${level}.`,
      TERRACE_PATTERN[p.material],
    );
    const stairs = stairsLayout(p);
    const railing = railingLayout(p);
    const spots = lightSpots(p).length;
    const extras = [
      stairs ? `escalier de ${plural(stairs.count, 'marche')}` : '',
      railing.drawn > 0 ? `garde-corps sur ${metres(railing.drawn)}` : '',
      spots > 0 ? plural(spots, 'spot encastré', 'spots encastrés') : '',
      planterLayout(p) ? 'jardinière' : '',
      p.drain ? 'caniveau au pied de la façade' : '',
      p.slab && !p.raised ? 'pose sur dalle de béton' : '',
    ].filter(Boolean);
    if (extras.length) sentences.push(`${capitalize(list(extras))}.`);
  }
  if (lawnLayout(p)) {
    const where = p.terrace ? 'devant la terrasse' : 'devant la maison';
    sentences.push(`Gazon ${p.lawnKind === 'turf' ? 'en rouleaux' : 'semé'} de ${surfaceText(p.lawn)} ${where}.`);
  }
  if (p.path) sentences.push(`Allée ${PATH_TEXT[p.path.material]} de ${metres(p.path.length)} sur ${metres(p.path.width)} de large.`);
  if (!sentences.length) sentences.push('Façade de la maison et jardin, sans aménagement représenté.');
  const notice = terraceNotice(p);
  if (notice) sentences.push(notice);
  return sentences.join(' ');
}

export function terraceNotice(p: ResolvedTerrace): string | null {
  const notes: string[] = [];
  if (p.lawn > MAX_DRAWN_LAWN_AREA) {
    notes.push(`Gazon de ${surfaceText(p.lawn)}${NBSP}: seuls ${surfaceText(MAX_DRAWN_LAWN_AREA)} sont représentés.`);
  }
  if (p.path?.truncated) {
    notes.push(
      `Allée de ${metres(p.path.length)}${NBSP}: seuls ${metres(MAX_DRAWN_PATH_LENGTH)} sont représentés, le reste se prolonge à l'identique.`,
    );
  }
  if (p.terrace) {
    const drawn = railingLayout(p).drawn;
    if (p.railing - drawn > 0.05) {
      notes.push(`Garde-corps de ${metres(p.railing)}${NBSP}: ${metres(drawn)} seulement tiennent sur les bords libres de la terrasse.`);
    }
    if (p.planter && !planterLayout(p)) notes.push('Jardinière non représentée, faute de place sur la terrasse.');
  }
  return notes.length ? notes.join(' ') : null;
}

const POOL_SHAPE: Record<PoolShape, string> = {
  rectangle: 'rectangulaire',
  rounded: 'aux angles arrondis',
  roman: 'avec escalier roman',
  freeform: 'de forme libre',
};

const POOL_FINISH: Record<PoolFinish, string> = {
  white: 'Parois et fond blancs.',
  'liner-blue': 'Revêtement intérieur en liner bleu.',
  'liner-sand': 'Revêtement intérieur en liner sable.',
  'liner-grey': 'Revêtement intérieur en liner gris.',
  'liner-black': 'Revêtement intérieur en liner noir.',
  membrane: 'Revêtement intérieur en membrane armée.',
  tiles: 'Revêtement intérieur en carrelage.',
};

const POOL_DECK: Record<PoolDeckMaterial, string> = {
  concrete: 'en béton désactivé',
  composite: 'en lames composites',
  stone: 'en dalles de pierre naturelle',
};

const POOL_SAFETY: Record<Exclude<PoolSafety, 'none' | 'enclosure'>, string> = {
  alarm: 'Alarme de piscine posée sur la margelle.',
  fence: 'Barrière vitrée autour de la plage, portillon côté maison.',
  'slatted-cover': 'Volet immergé à lames, représenté à moitié déroulé, son caillebotis au bout du bassin.',
  'bar-cover': 'Couverture à barres, représentée en partie déroulée.',
};

export function describePool(p: ResolvedPool): string {
  if (p.spa) {
    const seats = plural(p.spa.seats, 'place');
    const side = metres(spaSide(p.spa.seats));
    return p.spa.kind === 'inground'
      ? `Spa encastrable de ${seats}, ${side} de côté, intégré dans une plage en lames composites devant la maison.`
      : `Spa rigide de ${seats}, ${side} de côté et ${metres(POOL.spaHeight)} de haut, posé sur une dalle devant la maison.`;
  }
  const area = poolArea(p);
  const depth =
    p.bottom === 'slope'
      ? `fond en pente de ${metres(POOL.shallow)} à ${metres(POOL.deep)} de profondeur`
      : `fond plat à ${metres(POOL.depth)} de profondeur`;
  const sentences = [
    `Piscine ${POOL_SHAPE[p.shape]} de ${metres(p.length)} sur ${metres(p.width)} (${surfaceText(area)}), ${depth}, ` +
      `soit ${formatNumber(area * POOL.depth, 1)}${NBSP}m³ d'eau environ.`,
    POOL_FINISH[p.finish],
  ];
  const basin = basinLayout(p);
  sentences.push(
    basin?.deck
      ? `Margelles de 30${NBSP}cm et plage ${POOL_DECK[p.deckMaterial]} de ${surfaceText(p.deck)} tout autour du bassin.`
      : `Margelles de 30${NBSP}cm, pelouse autour du bassin.`,
  );
  if (p.safety === 'enclosure' && basin) {
    const modules = enclosureModules(p, basin);
    const height = Math.max(...modules.map((m) => m.height));
    sentences.push(`Abri bas télescopique en ${modules.length} modules, ${metres(Math.round(height * 10) / 10)} de haut environ.`);
  } else if (p.safety !== 'none' && p.safety !== 'enclosure') {
    sentences.push(POOL_SAFETY[p.safety]);
  }
  const steps = basin ? straightSteps(p, basin).length : 0;
  const extras = [
    steps ? `escalier intérieur de ${plural(steps, 'marche')}` : '',
    p.lights ? 'éclairage immergé' : '',
    p.heatPump ? 'pompe à chaleur' : '',
    p.robot ? 'robot nettoyeur' : '',
  ].filter(Boolean);
  if (extras.length) sentences.push(`${capitalize(list(extras))}.`);
  sentences.push('Local technique de filtration à côté du bassin.');
  return sentences.join(' ');
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function describeHouseEnergy(p: ResolvedHouseEnergy): string {
  const layout = houseEnergyLayout(p);
  const apartment = p.housing === 'apartment';
  const parts = [
    `${apartment ? 'Appartement' : 'Maison'} de ${formatNumber(p.floorArea, 0)}${NBSP}m² vu${apartment ? '' : 'e'} en coupe${layout.storeys === 2 ? ' (rez-de-chaussée représenté)' : ''}, chauffé${apartment ? '' : 'e'} par une pompe à chaleur air/eau ${p.unitType === 'split' ? 'bi-bloc' : 'monobloc'}`,
    apartment
      ? `unité extérieure à ${plural(layout.unit.fans, 'ventilateur', 'ventilateurs')} sur le balcon`
      : `unité extérieure à ${plural(layout.unit.fans, 'ventilateur', 'ventilateurs')} contre le mur de droite, à ${metres(p.neighbourDistance)} de la haie en limite de propriété`,
  ];
  const corner = [p.hotWaterTank ? "ballon d'eau chaude" : null, p.bufferTank ? 'ballon tampon' : null, p.unitType === 'split' ? 'module intérieur' : null].filter(Boolean);
  if (corner.length > 0) parts.push(`${list(corner as string[])} dans le coin technique`);
  parts.push(p.emitters === 'underfloor' ? 'plancher chauffant' : plural(layout.radiators.length, 'radiateur', 'radiateurs'));
  if (p.oldHeating !== 'none') parts.push(`${{ boiler: 'ancienne chaudière', tank: 'ancienne cuve à fioul', 'boiler-and-tank': 'ancienne chaudière et cuve à fioul' }[p.oldHeating]} en gris, à déposer`);
  return `${parts.join(`${NBSP}; `)}.`;
}

/** "30, 12 et 11" */
function listFr(values: string[]): string {
  if (values.length <= 1) return values.join('');
  return `${values.slice(0, -1).join(', ')} et ${values[values.length - 1]}`;
}

const OUTDOOR_PLACES: Record<ResolvedFloorplan['outdoor'], string> = {
  ground: 'au sol, à droite du logement',
  wall: 'fixée au mur de droite',
  balcony: 'sur un balcon, à droite',
  roof: 'sur le toit',
};

export function describeFloorplan(p: ResolvedFloorplan): string {
  const layout = floorplanLayout(p);
  const count = p.rooms.length;
  const total = p.rooms.reduce((sum, room) => sum + room.area, 0);
  const areas = listFr(p.rooms.map((room) => formatNumber(room.area, 1)));
  const parts = [
    `Plan de ${plural(count, 'pièce')} (${areas}${NBSP}m²${count > 1 ? `, ${formatNumber(total, 1)}${NBSP}m² au total` : ''})${layout.rows.length > 1 ? ' sur deux rangées' : ''}, en maquette coupée à hauteur d'appui`,
  ];
  const dark = p.darkUnits ? ' anthracite' : '';
  if (p.unitKind === 'wall') parts.push(`${plural(count, 'unité murale', 'unités murales')}${dark} en haut du mur du fond de chaque pièce`);
  else if (p.unitKind === 'console') parts.push(`${plural(count, 'console', 'consoles')}${dark} au pied du mur du fond de chaque pièce`);
  else if (p.unitKind === 'cassette') parts.push(`${plural(count, 'cassette', 'cassettes')}${dark} au plafond, au centre de chaque pièce`);
  else parts.push(`une unité gainable dans les combles, ${plural(count, 'bouche de soufflage', 'bouches de soufflage')} (une par pièce)`);
  const outdoor = layout.outdoor.length;
  parts.push(`${outdoor > 1 ? `${outdoor}${NBSP}unités extérieures, une par rangée,` : 'unité extérieure'} ${OUTDOOR_PLACES[p.outdoor]}`);
  parts.push(`liaisons frigorifiques d'environ ${metres(p.lineLength)} ${p.concealedLines ? 'encastrées dans les murs' : 'en goulotte le long des murs'}`);
  return `${parts.join(`${NBSP}; `)}.`;
}

const ROOF_SHAPES: Record<ResolvedRoof['roofShape'], string> = {
  gable: 'toit à deux pans',
  hip: 'toit à quatre pans',
  flat: 'toit plat',
  shed: 'toit à un seul pan',
};
const FACINGS: Record<ResolvedRoof['facing'], string> = { south: 'au sud', 'south-east': 'au sud-est', 'east-west': "à l'est" };
const TOWARDS: Record<ResolvedRoof['facing'], string> = { south: 'le sud', 'south-east': 'le sud-est', 'east-west': "l'est" };

export function describeRoof(p: ResolvedRoof): string {
  const layout = roofLayout(p);
  const { panels } = layout;
  const area = `${formatNumber(p.panArea, 0)}${NBSP}m²`;
  const head =
    p.roofShape === 'flat'
      ? `Maison au toit plat de ${area}`
      : `Maison au ${ROOF_SHAPES[p.roofShape]} incliné à ${formatNumber(p.pitch, 0)}°, pan équipé de ${area} orienté ${FACINGS[p.facing]}`;
  const parts = [head];
  if (panels.count === 0) {
    parts.push('aucun panneau ne tient sur le pan avec les marges retenues');
  } else {
    const modules = `${plural(panels.count, 'panneau', 'panneaux')} de 425${NBSP}Wc (${formatNumber(layout.kWc, 2)}${NBSP}kWc)`;
    const rows = plural(panels.rows, 'rangée');
    parts.push(
      p.roofShape === 'flat'
        ? `${modules} sur supports inclinés à ${ROOF.flatTilt}° vers ${TOWARDS[p.facing]}, en ${rows} espacées, à ${metres(ROOF.flatMargin)} des bords`
        : `${modules} en ${rows}, à ${formatNumber(ROOF.margin * 100, 0)}${NBSP}cm des bords${p.roofShape === 'hip' ? ', sous les arêtiers' : ''}`,
    );
  }
  if (p.battery) parts.push('batterie de stockage contre le mur de droite');
  if (p.birdGuard && p.roofShape !== 'flat') parts.push('grille autour des panneaux contre les oiseaux');
  if (p.scaffold) parts.push('échafaudage devant la façade');
  parts.push('flèche rouge au sol vers le sud');
  return `${parts.join(`${NBSP}; `)}.`;
}

export function carportNotice(p: ResolvedCarport): string | null {
  const capacity = vehicleCapacity(p.width, p.vehicleKind);
  if (p.vehicles <= capacity) return null;
  return `${plural(p.vehicles, 'véhicule')} demandés${NBSP}: ${capacity} seulement ${capacity > 1 ? 'tiennent' : 'tient'} dans ${metres(p.width)} de large.`;
}

export function floorplanNotice(_p: ResolvedFloorplan, params: FloorplanParams): string | null {
  if (!Array.isArray(params.rooms) || params.rooms.length <= MAX_FLOORPLAN_ROOMS) return null;
  return `${plural(params.rooms.length, 'pièce')} demandées${NBSP}: seules les ${MAX_FLOORPLAN_ROOMS} premières sont représentées.`;
}

export function roofNotice(p: ResolvedRoof): string | null {
  if (p.facing === 'south') return null;
  if (p.roofShape === 'flat') {
    return p.facing === 'south-east'
      ? `Panneaux orientés au sud-est ou au sud-ouest${NBSP}: ils sont représentés au sud-est.`
      : `Panneaux orientés à l'est ou à l'ouest${NBSP}: ils sont représentés à l'est.`;
  }
  return p.facing === 'south-east'
    ? `Pan orienté au sud-est ou au sud-ouest${NBSP}: il est représenté au sud-est.`
    : `Pan orienté à l'est ou à l'ouest${NBSP}: il est représenté à l'est.`;
}

/** French text alternative of the scene (accessibility). */
export function describeScene(preset: ScenePreset, params: SceneParams): string {
  assertPresetMatches(preset, params);
  return presetKit(params.preset).describe(resolveParams(params));
}

/**
 * Message to show next to the scene when the drawing departs from the
 * request (truncated fence, vehicles that do not fit), or `null`.
 */
export function sceneNotice(preset: ScenePreset, params: SceneParams): string | null {
  assertPresetMatches(preset, params);
  return presetKit(params.preset).notice(resolveParams(params), params);
}
