/**
 * French text alternative of a scene (accessibility, PDF caption) and
 * user-facing notices. Pure functions, part of the light entry.
 */
import { buildingLayout, houseLayout } from './layout/building';
import { fenceLayout } from './layout/fence';
import { carportFrame, carportRoof, louverLayout, pergolaFrame, rafterPositions, solarLayout, vehicleCapacity } from './layout/frame';
import { verandaLayout } from './layout/glazed';
import type { ResolvedCarport, ResolvedFence, ResolvedPergola, ResolvedProperty, ResolvedVeranda } from './params';
import { MAX_DRAWN_FENCE_LENGTH, MAX_DRAWN_PLOT, assertPresetMatches, resolveParams } from './params';
import type { BuildingStyle, SceneParams, ScenePreset, SideClosure } from './types';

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

function describePergola(p: ResolvedPergola): string {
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
  const options = [p.led ? 'éclairage LED' : '', p.heater ? 'chauffage infrarouge' : ''].filter(Boolean);
  if (options.length) sentences.push(`${capitalize(list(options))}.`);
  return sentences.join(' ');
}

function describeCarport(p: ResolvedCarport): string {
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
    sentences.push(`Toit en ${p.roof === 'polycarbonate' ? 'polycarbonate' : 'bac acier'}, en pente de ${frame.pitch}°.`);
  }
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

function describeVeranda(p: ResolvedVeranda): string {
  const layout = verandaLayout(p);
  const shape = { rectangle: 'rectangulaire adossée', 'l-shape': 'en L, en retour sur le pignon', 'cut-corner': 'à pans coupés' }[p.shape];
  const structure = { aluminium: 'aluminium', pvc: 'PVC', wood: 'bois', steel: 'acier' }[p.structure];
  const roof = { glass: 'en verre', polycarbonate: 'en polycarbonate', insulated: 'plein isolé', mixed: 'mixte (panneaux pleins et vitrages)' }[p.roof];
  const opening = { sliding: 'coulissant', pocket: 'à galandage', hinged: 'à frappe' }[p.opening];
  const openingPlural = { sliding: 'coulissants', pocket: 'à galandage', hinged: 'à frappe' }[p.opening];
  return [
    `Véranda ${shape}, ${metres(p.width)} de large sur ${metres(p.depth)} d'avancée ` +
      `(environ ${formatNumber(layout.area, 1)}${NBSP}m²), structure en ${structure} ${colorName(p.color)}.`,
    `Toit ${roof} en pente de ${formatNumber(p.roofPitch, 0)}°, de ${metres(layout.ridgeHeight)} contre la façade ` +
      `à ${metres(p.eaveHeight)} en bas de pente.`,
    `Face avant à ${p.leaves}${NBSP}${p.leaves > 1 ? `vantaux ${openingPlural}` : `vantail ${opening}`}` +
      (p.openAmount > 0.01 ? `, ouverts à ${formatNumber(p.openAmount * 100, 0)}${NBSP}%.` : '.'),
  ].join(' ');
}

function describeFence(p: ResolvedFence): string {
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
    sentences.push(`Portail ${p.gate.kind === 'swing' ? 'battant' : 'coulissant'} ${style} de ${metres(p.gate.width)}, ${state}.`);
  }
  if (p.pedestrianGate) sentences.push('Portillon piéton.');
  if (p.gate || p.pedestrianGate) sentences.push(p.pillars ? 'Piliers maçonnés.' : 'Poteaux métalliques.');
  const notice = fenceNotice(p);
  if (notice) sentences.push(notice);
  return sentences.join(' ');
}

function fenceNotice(p: ResolvedFence): string | null {
  if (!p.truncated) return null;
  return `Clôture de ${metres(p.length)}${NBSP}: seuls ${metres(MAX_DRAWN_FENCE_LENGTH)} sont représentés, le reste se prolonge à l'identique.`;
}

const AREA_FORMAT = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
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

function describeProperty(p: ResolvedProperty): string {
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
      layout.terrace ? 'terrasse devant la maison' : '',
      layout.balcony ? "balcon à l'étage" : '',
    ].filter(Boolean);
    if (extras.length) sentences.push(`${capitalize(list(extras))}.`);
  } else {
    const layout = buildingLayout(p);
    sentences.push(
      `Appartement d'environ ${squareMetres(p.area)}, ${plural(p.rooms, 'pièce')}, ${floorText(p.floor)} ` +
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
    const extras = [outdoor, garden, layout.parking ? "place de stationnement à côté de l'immeuble" : ''].filter(Boolean);
    if (extras.length) sentences.push(`${capitalize(list(extras))}.`);
  }
  const notice = propertyNotice(p);
  if (notice) sentences.push(notice);
  return sentences.join(' ');
}

function propertyNotice(p: ResolvedProperty): string | null {
  if (p.kind !== 'house' || !p.plotTruncated) return null;
  return `Terrain de ${squareMetres(p.plot)}${NBSP}: seuls ${squareMetres(MAX_DRAWN_PLOT)} autour de la maison sont représentés.`;
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** French text alternative of the scene (accessibility). */
export function describeScene(preset: ScenePreset, params: SceneParams): string {
  assertPresetMatches(preset, params);
  const p = resolveParams(params);
  switch (p.preset) {
    case 'pergola':
      return describePergola(p);
    case 'carport':
      return describeCarport(p);
    case 'veranda':
      return describeVeranda(p);
    case 'cloture':
      return describeFence(p);
    case 'immobilier':
      return describeProperty(p);
  }
}

/**
 * Message to show next to the scene when the drawing departs from the
 * request (truncated fence, vehicles that do not fit), or `null`.
 */
export function sceneNotice(preset: ScenePreset, params: SceneParams): string | null {
  assertPresetMatches(preset, params);
  const p = resolveParams(params);
  if (p.preset === 'cloture') return fenceNotice(p);
  if (p.preset === 'immobilier') return propertyNotice(p);
  if (p.preset === 'carport') {
    const capacity = vehicleCapacity(p.width, p.vehicleKind);
    if (p.vehicles > capacity) {
      return `${plural(p.vehicles, 'véhicule')} demandés${NBSP}: ${capacity} seulement ${capacity > 1 ? 'tiennent' : 'tient'} dans ${metres(p.width)} de large.`;
    }
  }
  return null;
}
