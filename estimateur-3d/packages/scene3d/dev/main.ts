/**
 * Test bench of @e3d/scene3d: every parameter of every preset, plus hooks
 * for the Playwright scripts (`window.__bench`).
 *
 * URL: ?preset=pergola&p={"width":5}&view=top&low=1&rm=1&bare=1&svg=1
 */
import {
  canUseWebGL,
  describeScene,
  loadScene,
  renderFallbackSvg,
  sceneNotice,
} from '../src/index';
import type {
  BathroomParams,
  CarportParams,
  ExtensionParams,
  FenceParams,
  FloorplanParams,
  FloorplanRoom,
  HexColor,
  HouseEnergyParams,
  JoineryItem,
  JoineryParams,
  KitchenParams,
  PergolaParams,
  PoolParams,
  PresetName,
  RoofParams,
  RoofingParams,
  PropertyParams,
  SceneHandle,
  SceneParams,
  ScenePreset,
  SceneStats,
  SceneView,
  TerraceParams,
  VerandaParams,
} from '../src/index';

type Value = string | number | boolean;
type State = Record<string, Value>;

type Field =
  | { key: string; label: string; type: 'range'; min: number; max: number; step: number }
  | { key: string; label: string; type: 'select'; options: Array<[string, string]> }
  | { key: string; label: string; type: 'checkbox' }
  | { key: string; label: string; type: 'color' };

const range = (key: string, label: string, min: number, max: number, step = 0.1): Field => ({
  key, label, type: 'range', min, max, step,
});
const select = (key: string, label: string, options: Array<[string, string]>): Field => ({
  key, label, type: 'select', options,
});
const checkbox = (key: string, label: string): Field => ({ key, label, type: 'checkbox' });
const color = (key: string, label: string): Field => ({ key, label, type: 'color' });

const CLOSURES: Array<[string, string]> = [
  ['none', 'Aucune'],
  ['zip-screen', 'Store zip'],
  ['glass', 'Panneau vitré'],
  ['slats', 'Claustra'],
];
const HOUR = range('timeOfDay', 'Heure (ombre)', 6, 20, 0.5);

const PRESETS: Record<PresetName, { preset: ScenePreset; label: string; fields: Field[]; defaults: State }> = {
  pergola: {
    preset: { family: 'frame', preset: 'pergola' },
    label: 'Pergola',
    fields: [
      range('width', 'Largeur (m)', 2, 7),
      range('depth', 'Avancée (m)', 2, 6),
      range('height', 'Hauteur (m)', 2.2, 3.2),
      select('roof', 'Toit', [
        ['louvers', 'Lames orientables'],
        ['fixed', 'Toit fixe'],
        ['canvas', 'Toile rétractable'],
        ['wood', 'Bois'],
      ]),
      range('louverAngle', 'Angle des lames (°)', 0, 135, 1),
      range('canvasDeployed', 'Toile déployée', 0, 1, 0.05),
      select('mount', 'Implantation', [['wall', 'Adossée'], ['freestanding', 'Autoportée']]),
      color('color', 'Couleur'),
      select('left', 'Côté gauche', CLOSURES),
      select('right', 'Côté droit', CLOSURES),
      select('front', 'Face avant', CLOSURES),
      select('back', 'Face arrière', CLOSURES),
      checkbox('led', 'LED'),
      checkbox('heater', 'Chauffage'),
      HOUR,
    ],
    defaults: {
      width: 4, depth: 3, height: 2.5, roof: 'louvers', louverAngle: 45, canvasDeployed: 1, mount: 'wall',
      color: '#383e42', left: 'none', right: 'none', front: 'none', back: 'none', led: false, heater: false,
      timeOfDay: 15,
    },
  },
  carport: {
    preset: { family: 'frame', preset: 'carport' },
    label: 'Carport',
    fields: [
      range('width', 'Largeur (m)', 2.5, 8),
      range('depth', 'Profondeur (m)', 4.5, 7.5),
      range('height', 'Hauteur (m)', 2.1, 2.8),
      select('material', 'Matériau', [['aluminium', 'Aluminium'], ['wood', 'Bois'], ['steel', 'Acier']]),
      select('roof', 'Toit', [
        ['polycarbonate', 'Polycarbonate'],
        ['steel-deck', 'Bac acier'],
        ['solar', 'Panneaux solaires'],
      ]),
      select('mount', 'Implantation', [
        ['freestanding', 'Autoporté'],
        ['wall', 'Adossé'],
        ['between-walls', 'Entre deux murs'],
      ]),
      range('vehicles', 'Véhicules', 0, 3, 1),
      select('vehicleKind', 'Type de véhicule', [['car', 'Voiture'], ['van', 'Fourgon']]),
      color('color', 'Couleur'),
      checkbox('wallLeft', 'Paroi gauche'),
      checkbox('wallRight', 'Paroi droite'),
      checkbox('wallBack', 'Paroi du fond'),
      checkbox('noCenterPost', 'Sans poteau central'),
      HOUR,
    ],
    defaults: {
      width: 6, depth: 5, height: 2.3, material: 'aluminium', roof: 'polycarbonate', mount: 'freestanding',
      vehicles: 2, vehicleKind: 'car', color: '#383e42', wallLeft: false, wallRight: false, wallBack: false,
      noCenterPost: false, timeOfDay: 15,
    },
  },
  veranda: {
    preset: { family: 'glazed', preset: 'veranda' },
    label: 'Véranda',
    fields: [
      range('width', 'Largeur (m)', 2, 8),
      range('depth', 'Avancée (m)', 2, 5),
      range('eaveHeight', 'Hauteur sablière (m)', 2, 2.6),
      select('shape', 'Forme', [['rectangle', 'Rectangulaire'], ['l-shape', 'En L'], ['cut-corner', 'Pan coupé']]),
      select('roof', 'Toit', [
        ['glass', 'Verre'],
        ['polycarbonate', 'Polycarbonate'],
        ['insulated', 'Plein isolé'],
        ['mixed', 'Mixte'],
      ]),
      range('roofPitch', 'Pente du toit (°)', 5, 30, 1),
      select('structure', 'Structure', [['aluminium', 'Aluminium'], ['pvc', 'PVC'], ['wood', 'Bois'], ['steel', 'Acier']]),
      color('color', 'Couleur'),
      range('leaves', 'Vantaux', 1, 8, 1),
      select('opening', 'Ouverture', [['sliding', 'Coulissant'], ['pocket', 'Galandage'], ['hinged', 'Frappe']]),
      range('openAmount', 'Ouverture (0–1)', 0, 1, 0.05),
      HOUR,
    ],
    defaults: {
      width: 5, depth: 3.5, eaveHeight: 2.2, shape: 'rectangle', roof: 'glass', roofPitch: 12,
      structure: 'aluminium', color: '#383e42', leaves: 3, opening: 'sliding', openAmount: 0, timeOfDay: 15,
    },
  },
  cloture: {
    preset: { family: 'fence', preset: 'cloture' },
    label: 'Clôture',
    fields: [
      range('length', 'Longueur (m)', 0, 200, 1),
      range('height', 'Hauteur (m)', 1, 2),
      select('type', 'Type', [
        ['mesh-panel', 'Grillage rigide'],
        ['aluminium-slats', 'Lames alu'],
        ['wood', 'Bois'],
        ['composite', 'Composite'],
        ['wall-railing', 'Muret + grille'],
      ]),
      color('color', 'Couleur'),
      checkbox('gate', 'Portail'),
      select('gateKind', 'Ouverture', [['swing', 'Battant'], ['sliding', 'Coulissant']]),
      range('gateWidth', 'Largeur portail (m)', 2.5, 6),
      select('gateStyle', 'Style', [['solid', 'Plein'], ['open', 'Ajouré'], ['semi-open', 'Semi-ajouré']]),
      range('gateOpen', 'Portail ouvert (0–1)', 0, 1, 0.05),
      checkbox('pedestrianGate', 'Portillon'),
      checkbox('pillars', 'Piliers maçonnés'),
      HOUR,
    ],
    defaults: {
      length: 20, height: 1.5, type: 'mesh-panel', color: '#2f5d3a', gate: true, gateKind: 'swing',
      gateWidth: 3.5, gateStyle: 'semi-open', gateOpen: 0, pedestrianGate: false, pillars: true, timeOfDay: 15,
    },
  },
  'house-energy': {
    preset: { family: 'energy', preset: 'house-energy' },
    label: 'PAC air/eau',
    fields: [
      range('floorArea', 'Surface (m²)', 40, 300, 5),
      select('housing', 'Logement', [['house', 'Maison'], ['apartment', 'Appartement']]),
      select('emitters', 'Émetteurs', [['radiators', 'Radiateurs'], ['underfloor', 'Plancher chauffant']]),
      checkbox('hotWaterTank', 'Ballon d\'eau chaude'),
      select('unitType', 'Type', [['split', 'Bi-bloc'], ['monobloc', 'Monobloc']]),
      range('powerKw', 'Puissance (kW)', 2, 30, 0.5),
      select('oldHeating', 'Ancien chauffage', [['none', 'Aucun'], ['boiler', 'Chaudière'], ['boiler-and-tank', 'Chaudière et cuve']]),
      range('neighbourDistance', 'Distance au voisin (m)', 1, 15, 0.5),
      HOUR,
    ],
    defaults: {
      floorArea: 100, housing: 'house', emitters: 'radiators', hotWaterTank: true, unitType: 'split', powerKw: 8,
      oldHeating: 'boiler', neighbourDistance: 4, timeOfDay: 15,
    },
  },
  floorplan: {
    preset: { family: 'energy', preset: 'floorplan' },
    label: 'Climatisation',
    fields: [
      range('roomCount', 'Pièces', 1, 8, 1),
      range('mainArea', 'Surface de la 1re pièce (m²)', 5, 60, 1),
      select('unitKind', 'Unités intérieures', [['wall', 'Murales'], ['console', 'Consoles'], ['cassette', 'Cassettes'], ['ducted', 'Gainable']]),
      select('outdoor', 'Unité extérieure', [['ground', 'Au sol'], ['wall', 'Au mur'], ['balcony', 'Balcon'], ['roof', 'Toit']]),
      checkbox('concealedLines', 'Liaisons encastrées'),
      range('lineLength', 'Liaisons (m)', 1, 30, 1),
      checkbox('darkUnits', 'Unités anthracite'),
      select('housing', 'Logement', [['house', 'Maison'], ['apartment', 'Appartement']]),
      HOUR,
    ],
    defaults: {
      roomCount: 3, mainArea: 28, unitKind: 'wall', outdoor: 'ground', concealedLines: false, lineLength: 5,
      darkUnits: false, housing: 'house', timeOfDay: 15,
    },
  },
  roof: {
    preset: { family: 'energy', preset: 'roof' },
    label: 'Photovoltaïque',
    fields: [
      select('roofShape', 'Toit', [['gable', 'Deux pans'], ['hip', 'Quatre pans'], ['flat', 'Plat'], ['shed', 'Un pan']]),
      range('panArea', 'Pan équipé (m²)', 10, 80, 1),
      range('pitch', 'Inclinaison (°)', 0, 45, 5),
      select('facing', 'Orientation', [['south', 'Sud'], ['south-east', 'Sud-est / sud-ouest'], ['east-west', 'Est / ouest']]),
      checkbox('battery', 'Batterie'),
      HOUR,
    ],
    defaults: { roofShape: 'gable', panArea: 30, pitch: 30, facing: 'south', battery: false, timeOfDay: 13 },
  },
  immobilier: {
    preset: { family: 'building', preset: 'immobilier' },
    label: 'Bien immobilier',
    fields: [
      select('kind', 'Type de bien', [['house', 'Maison'], ['apartment', 'Appartement']]),
      range('area', 'Surface (m²)', 9, 500, 1),
      range('rooms', 'Pièces', 1, 15, 1),
      range('storeys', 'Niveaux (maison)', 1, 3, 1),
      range('plot', 'Terrain (m²)', 0, 10000, 10),
      range('floor', 'Étage (appartement)', 0, 40, 1),
      select('style', 'Époque', [
        ['traditional', 'Avant 1948'],
        ['postwar', '1948–1974'],
        ['suburban', '1975–2012'],
        ['contemporary', 'Après 2012'],
      ]),
      checkbox('balcony', 'Balcon'),
      checkbox('terrace', 'Terrasse'),
      checkbox('garden', 'Jardin'),
      checkbox('parking', 'Garage ou parking'),
      HOUR,
    ],
    defaults: {
      kind: 'house', area: 110, rooms: 5, storeys: 2, plot: 500, floor: 2, style: 'suburban',
      balcony: false, terrace: false, garden: true, parking: false, timeOfDay: 15,
    },
  },
  terrasse: {
    preset: { family: 'ground', preset: 'terrasse' },
    label: 'Terrasse',
    fields: [
      checkbox('terrace', 'Terrasse'),
      range('length', 'Longueur (m)', 1, 15),
      range('width', 'Avancée (m)', 1, 10),
      select('shape', 'Forme', [['rectangle', 'Rectangulaire'], ['l-shape', 'En L']]),
      select('material', 'Revêtement', [
        ['pine', 'Pin traité'],
        ['exotic', 'Bois exotique'],
        ['composite', 'Composite'],
        ['porcelain', 'Grès cérame'],
        ['stone', 'Pierre naturelle'],
        ['concrete', 'Béton désactivé'],
      ]),
      checkbox('raised', 'Surélevée'),
      range('railing', 'Garde-corps (m)', 0, 60, 0.5),
      range('steps', 'Marches', 0, 10, 1),
      range('lights', 'Spots', 0, 20, 1),
      checkbox('planter', 'Jardinière'),
      range('lawn', 'Gazon (m²)', 0, 2000, 5),
      select('lawnKind', 'Gazon', [['seeded', 'Semé'], ['turf', 'En rouleaux']]),
      checkbox('path', 'Allée'),
      range('pathLength', 'Longueur de l\'allée (m)', 1, 50, 0.5),
      range('pathWidth', 'Largeur de l\'allée (m)', 0.6, 3),
      select('pathMaterial', 'Allée', [['gravel', 'Gravier'], ['pavers', 'Pavés'], ['slabs', 'Dalles'], ['concrete', 'Béton désactivé']]),
      HOUR,
    ],
    defaults: {
      terrace: true, length: 5, width: 4, shape: 'rectangle', material: 'composite', raised: false, railing: 0,
      steps: 0, lights: 0, planter: false, lawn: 0, lawnKind: 'seeded', path: false, pathLength: 8, pathWidth: 1.2,
      pathMaterial: 'pavers', timeOfDay: 15,
    },
  },
  piscine: {
    preset: { family: 'pool', preset: 'piscine' },
    label: 'Piscine et spa',
    fields: [
      range('length', 'Longueur (m)', 3, 12, 0.5),
      range('width', 'Largeur (m)', 2, 6, 0.5),
      select('shape', 'Forme', [['rectangle', 'Rectangle'], ['rounded', 'Angles arrondis'], ['roman', 'Escalier roman'], ['freeform', 'Libre']]),
      select('bottom', 'Fond', [['flat', 'Plat'], ['slope', 'En pente']]),
      select('finish', 'Revêtement', [
        ['white', 'Coque blanche'],
        ['liner-blue', 'Liner bleu'],
        ['liner-sand', 'Liner sable'],
        ['liner-grey', 'Liner gris'],
        ['liner-black', 'Liner noir'],
        ['membrane', 'Membrane armée'],
        ['tiles', 'Carrelage'],
      ]),
      select('safety', 'Sécurité', [
        ['none', 'Aucune'],
        ['alarm', 'Alarme'],
        ['fence', 'Barrière'],
        ['slatted-cover', 'Volet immergé'],
        ['bar-cover', 'Couverture à barres'],
        ['enclosure', 'Abri bas'],
      ]),
      checkbox('stairs', 'Escalier'),
      checkbox('lights', 'Éclairage'),
      checkbox('heatPump', 'Pompe à chaleur'),
      checkbox('robot', 'Robot'),
      range('deck', 'Plage (m²)', 0, 50, 1),
      select('deckMaterial', 'Plage', [['concrete', 'Béton désactivé'], ['composite', 'Composite'], ['stone', 'Pierre']]),
      checkbox('spa', 'Spa seul'),
      range('spaSeats', 'Places du spa', 2, 8, 1),
      select('spaKind', 'Spa', [['freestanding', 'Rigide'], ['inground', 'Encastrable']]),
      HOUR,
    ],
    defaults: {
      length: 8, width: 4, shape: 'rectangle', bottom: 'flat', finish: 'white', safety: 'alarm', stairs: false,
      lights: false, heatPump: false, robot: false, deck: 20, deckMaterial: 'stone', spa: false, spaSeats: 4,
      spaKind: 'freestanding', timeOfDay: 15,
    },
  },
  joinery: {
    preset: { family: 'interior', preset: 'joinery' },
    label: 'Menuiseries',
    fields: [
      select('kind', 'Produit', [['window', 'Fenêtre'], ['french-window', 'Porte-fenêtre'], ['bay', 'Baie vitrée'], ['entrance-door', "Porte d'entrée"], ['shutter', 'Volet seul']]),
      range('count', 'Nombre', 1, 20, 1),
      range('width', 'Largeur (m)', 0.4, 4, 0.05),
      range('height', 'Hauteur (m)', 0.4, 2.6, 0.05),
      select('opening', 'Ouverture', [['casement', 'Battant'], ['tilt-turn', 'Oscillo-battant'], ['sliding', 'Coulissant'], ['fixed', 'Fixe'], ['pocket', 'Galandage']]),
      checkbox('door', "Porte d'entrée en plus"),
      select('material', 'Matériau', [['pvc', 'PVC'], ['aluminium', 'Aluminium'], ['wood', 'Bois'], ['mixed', 'Mixte']]),
      color('color', 'Couleur extérieure'),
      color('innerColor', 'Couleur intérieure'),
      select('glazing', 'Vitrage', [['double', 'Double'], ['triple', 'Triple'], ['acoustic', 'Phonique'], ['security', 'Retardateur']]),
      select('shutter', 'Volets', [['none', 'Aucun'], ['manual', 'Manuels'], ['electric', 'Électriques'], ['solar', 'Solaires']]),
      select('shutterOnlyDrive', 'Volets seuls', [['manual', 'Manuels'], ['electric', 'Électriques'], ['solar', 'Solaires']]),
      range('openAmount', 'Ouverture des vantaux', 0, 1, 0.05),
      range('shutterClosure', 'Tablier baissé', 0, 1, 0.05),
      HOUR,
    ],
    defaults: {
      kind: 'window', count: 4, width: 1.35, height: 1.2, opening: 'tilt-turn', door: true, material: 'pvc', color: '#f1f0ea',
      innerColor: '#f1f0ea', glazing: 'double', shutter: 'electric', shutterOnlyDrive: 'electric', openAmount: 0.5,
      shutterClosure: 0.3, timeOfDay: 11,
    },
  },
  kitchen: {
    preset: { family: 'interior', preset: 'kitchen' },
    label: 'Cuisine',
    fields: [
      select('layout', 'Implantation', [['straight', 'En I'], ['l-shape', 'En L'], ['u-shape', 'En U'], ['galley', 'Parallèle'], ['island', 'Îlot'], ['peninsula', 'Péninsule']]),
      range('wallA', 'Mur A (m)', 1.8, 6, 0.1),
      range('wallB', 'Mur B (m)', 1.8, 6, 0.1),
      range('wallC', 'Mur C (m)', 1.8, 6, 0.1),
      select('wallUnits', 'Meubles hauts', [['none', 'Aucun'], ['partial', 'Partiels'], ['full', 'Pleine longueur']]),
      range('columns', 'Colonnes', 0, 4, 1),
      select('island', 'Îlot', [['plain', 'Simple'], ['sink', 'Évier'], ['hob', 'Plaque']]),
      select('fronts', 'Façades', [['melamine', 'Mélaminé'], ['laminate', 'Stratifié'], ['lacquer', 'Laqué'], ['solid-wood', 'Bois massif']]),
      color('frontColor', 'Couleur des façades'),
      select('worktop', 'Plan de travail', [['laminate', 'Stratifié'], ['wood', 'Bois'], ['quartz', 'Quartz'], ['granite', 'Granit'], ['ceramic', 'Céramique']]),
      select('appliances', 'Électroménager', [['none', 'Aucun'], ['essential', 'Essentiel'], ['comfort', 'Confort'], ['premium', 'Premium']]),
      checkbox('splashback', 'Crédence'),
      checkbox('newFloor', 'Nouveau sol'),
      HOUR,
    ],
    defaults: {
      layout: 'l-shape', wallA: 3.6, wallB: 2.4, wallC: 2.4, wallUnits: 'partial', columns: 1, island: 'plain', fronts: 'melamine',
      frontColor: '#f1ece1', worktop: 'laminate', appliances: 'comfort', splashback: false, newFloor: false, timeOfDay: 15,
    },
  },
  bathroom: {
    preset: { family: 'interior', preset: 'bathroom' },
    label: 'Salle de bain',
    fields: [
      range('area', 'Surface (m²)', 2, 15, 0.5),
      select('shape', 'Forme', [['rectangle', 'Rectangle'], ['l-shape', 'En L'], ['attic', 'Sous pente']]),
      select('bathing', 'Bain ou douche', [['walk-in', 'Italienne'], ['low-tray', 'Extra-plat'], ['safe-shower', 'Sécurisée'], ['bathtub', 'Baignoire'], ['both', 'Les deux']]),
      checkbox('replacedBathtub', 'Remplace une baignoire'),
      checkbox('doubleBasin', 'Double vasque'),
      select('wc', 'WC', [['wall-hung', 'Suspendu'], ['floor', 'Au sol'], ['none', 'Aucun']]),
      select('walls', 'Murs', [['tiles', 'Carrelage'], ['panels', 'Panneaux'], ['paint', 'Peinture']]),
      select('floor', 'Sol', [['tiles', 'Carrelage'], ['vinyl', 'Vinyle']]),
      select('range', 'Gamme', [['essential', 'Essentiel'], ['comfort', 'Confort'], ['premium', 'Premium']]),
      checkbox('seat', 'Siège'),
      checkbox('grabBars', "Barres d'appui"),
      checkbox('pivotDoor', 'Porte pivotante'),
      checkbox('thermostatic', 'Thermostatique'),
      checkbox('nonSlip', 'Antidérapant'),
      HOUR,
    ],
    defaults: {
      area: 6, shape: 'rectangle', bathing: 'low-tray', replacedBathtub: false, doubleBasin: false, wc: 'floor', walls: 'tiles',
      floor: 'tiles', range: 'comfort', seat: false, grabBars: false, pivotDoor: false, thermostatic: false, nonSlip: false, timeOfDay: 11,
    },
  },
  toiture: {
    preset: { family: 'roof', preset: 'toiture' },
    label: 'Toiture',
    fields: [
      select('shape', 'Forme', [['gable', 'Deux pans'], ['hip', 'Quatre pans'], ['shed', 'Un pan'], ['flat', 'Plat'], ['complex', 'Complexe']]),
      range('groundArea', 'Surface au sol (m²)', 40, 300, 5),
      range('pitch', 'Pente (°)', 15, 50, 1),
      select('covering', 'Couverture', [['clay-tile', 'Tuile terre cuite'], ['concrete-tile', 'Tuile béton'], ['slate', 'Ardoise'], ['metal', 'Zinc / bac acier'], ['shingle', 'Shingle']]),
      range('storeys', 'Niveaux', 1, 3, 1),
      range('roofWindows', 'Fenêtres de toit', 0, 10, 1),
      range('dormers', 'Lucarnes', 0, 6, 1),
      range('chimneys', 'Cheminées', 0, 4, 1),
      checkbox('gutters', 'Gouttières'),
      select('insulation', 'Isolation', [['none', 'Aucune'], ['sarking', 'Sarking'], ['under-rafters', 'Sous rampants']]),
      range('cutaway', 'Écorché des couches', 0, 1, 0.05),
      HOUR,
    ],
    defaults: {
      shape: 'gable', groundArea: 100, pitch: 35, covering: 'clay-tile', storeys: 2, roofWindows: 0, dormers: 0, chimneys: 0,
      gutters: true, insulation: 'under-rafters', cutaway: 1, timeOfDay: 14,
    },
  },
  extension: {
    preset: { family: 'volume', preset: 'extension' },
    label: 'Extension',
    fields: [
      select('kind', 'Projet', [['ground-floor', 'Plain-pied'], ['raised-storey', 'Surélévation'], ['garage', 'Garage'], ['glazed-room', 'Pièce vitrée'], ['timber-house', 'Maison ossature bois']]),
      range('area', 'Surface créée (m²)', 5, 200, 1),
      range('houseArea', 'Maison existante (m²)', 30, 400, 5),
      select('roof', 'Toit', [['flat', 'Plat'], ['shed', 'Un pan'], ['gable', 'Deux pans']]),
      select('cladding', 'Parement', [['timber', 'Bardage bois'], ['render', 'Enduit']]),
      range('bays', 'Baies', 0, 4, 1),
      checkbox('wideBays', 'Grande largeur'),
      HOUR,
    ],
    defaults: { kind: 'ground-floor', area: 25, houseArea: 100, roof: 'flat', cladding: 'timber', bays: 1, wideBays: true, timeOfDay: 15 },
  },
};

/** Areas of the rooms after the first one, in the bench (the URL may give `rooms` instead). */
const OTHER_ROOMS = [12, 11, 14, 9, 16, 10, 13];

function toParams(name: PresetName, s: State): SceneParams {
  const n = (key: string): number => Number(s[key]);
  const str = <T extends string>(key: string): T => String(s[key]) as T;
  const b = (key: string): boolean => Boolean(s[key]);
  switch (name) {
    case 'pergola':
      return {
        family: 'frame', preset: 'pergola',
        width: n('width'), depth: n('depth'), height: n('height'),
        roof: str('roof'), louverAngle: n('louverAngle'), canvasDeployed: n('canvasDeployed'),
        mount: str('mount'), color: str<HexColor>('color'),
        sides: { left: str('left'), right: str('right'), front: str('front'), back: str('back') },
        led: b('led'), heater: b('heater'), timeOfDay: n('timeOfDay'),
      } satisfies PergolaParams;
    case 'carport':
      return {
        family: 'frame', preset: 'carport',
        width: n('width'), depth: n('depth'), height: n('height'),
        material: str('material'), roof: str('roof'), mount: str('mount'),
        vehicles: n('vehicles'), vehicleKind: str('vehicleKind'), color: str<HexColor>('color'),
        sideWalls: { left: b('wallLeft'), right: b('wallRight'), back: b('wallBack') },
        noCenterPost: b('noCenterPost'), timeOfDay: n('timeOfDay'),
      } satisfies CarportParams;
    case 'veranda':
      return {
        family: 'glazed', preset: 'veranda',
        width: n('width'), depth: n('depth'), eaveHeight: n('eaveHeight'),
        shape: str('shape'), roof: str('roof'), roofPitch: n('roofPitch'),
        structure: str('structure'), color: str<HexColor>('color'),
        leaves: n('leaves'), opening: str('opening'), openAmount: n('openAmount'), timeOfDay: n('timeOfDay'),
      } satisfies VerandaParams;
    case 'cloture':
      return {
        family: 'fence', preset: 'cloture',
        length: n('length'), height: n('height'), type: str('type'), color: str<HexColor>('color'),
        gate: b('gate')
          ? { kind: str('gateKind'), width: n('gateWidth'), style: str('gateStyle'), open: n('gateOpen') }
          : null,
        pedestrianGate: b('pedestrianGate'), pillars: b('pillars'), timeOfDay: n('timeOfDay'),
      } satisfies FenceParams;
    case 'house-energy':
      return {
        family: 'energy', preset: 'house-energy',
        floorArea: n('floorArea'), housing: str('housing'), emitters: str('emitters'), hotWaterTank: b('hotWaterTank'),
        unitType: str('unitType'), powerKw: n('powerKw'), oldHeating: str('oldHeating'),
        neighbourDistance: n('neighbourDistance'), timeOfDay: n('timeOfDay'),
      } satisfies HouseEnergyParams;
    case 'floorplan': {
      const given = (s as Record<string, unknown>).rooms;
      const rooms: FloorplanRoom[] = Array.isArray(given)
        ? (given as FloorplanRoom[])
        : [n('mainArea'), ...OTHER_ROOMS].slice(0, n('roomCount')).map((area) => ({ area }));
      return {
        family: 'energy', preset: 'floorplan',
        rooms, unitKind: str('unitKind'), outdoor: str('outdoor'), concealedLines: b('concealedLines'),
        lineLength: n('lineLength'), darkUnits: b('darkUnits'), housing: str('housing'), timeOfDay: n('timeOfDay'),
      } satisfies FloorplanParams;
    }
    case 'roof':
      return {
        family: 'energy', preset: 'roof',
        roofShape: str('roofShape'), panArea: n('panArea'), pitch: n('pitch'), facing: str('facing'),
        battery: b('battery'), timeOfDay: n('timeOfDay'),
      } satisfies RoofParams;
    case 'immobilier':
      return {
        family: 'building', preset: 'immobilier',
        kind: str('kind'), area: n('area'), rooms: n('rooms'), storeys: n('storeys'), plot: n('plot'),
        floor: n('floor'), style: str('style'), balcony: b('balcony'), terrace: b('terrace'),
        garden: b('garden'), parking: b('parking'), timeOfDay: n('timeOfDay'),
      } satisfies PropertyParams;
    case 'terrasse':
      return {
        family: 'ground', preset: 'terrasse',
        terrace: b('terrace'), length: n('length'), width: n('width'), shape: str('shape'), material: str('material'),
        raised: b('raised'), railing: n('railing'), steps: n('steps'), lights: n('lights'), planter: b('planter'),
        lawn: n('lawn'), lawnKind: str('lawnKind'),
        path: b('path') ? { length: n('pathLength'), width: n('pathWidth'), material: str('pathMaterial') } : null,
        timeOfDay: n('timeOfDay'),
      } satisfies TerraceParams;
    case 'piscine':
      return {
        family: 'pool', preset: 'piscine',
        length: n('length'), width: n('width'), shape: str('shape'), bottom: str('bottom'), finish: str('finish'),
        safety: str('safety'), stairs: b('stairs'), lights: b('lights'), heatPump: b('heatPump'), robot: b('robot'),
        deck: n('deck'), deckMaterial: str('deckMaterial'),
        spa: b('spa') ? { seats: n('spaSeats'), kind: str('spaKind') } : null,
        timeOfDay: n('timeOfDay'),
      } satisfies PoolParams;
    case 'joinery': {
      const given = (s as Record<string, unknown>).items;
      const items: JoineryItem[] = Array.isArray(given)
        ? (given as JoineryItem[])
        : [
            { kind: str('kind'), count: n('count'), width: n('width'), height: n('height'), opening: str('opening') },
            ...(b('door') && str('kind') !== 'entrance-door' ? [{ kind: 'entrance-door' as const, count: 1 }] : []),
          ];
      return {
        family: 'interior', preset: 'joinery',
        items, material: str('material'), color: str<HexColor>('color'), innerColor: str<HexColor>('innerColor'),
        glazing: str('glazing'), shutter: str('shutter'), shutterOnlyDrive: str('shutterOnlyDrive'),
        openAmount: n('openAmount'), shutterClosure: n('shutterClosure'), timeOfDay: n('timeOfDay'),
      } satisfies JoineryParams;
    }
    case 'kitchen':
      return {
        family: 'interior', preset: 'kitchen',
        layout: str('layout'), wallA: n('wallA'), wallB: n('wallB'), wallC: n('wallC'), wallUnits: str('wallUnits'),
        columns: n('columns'), island: str('island'), fronts: str('fronts'), frontColor: str<HexColor>('frontColor'),
        worktop: str('worktop'), appliances: str('appliances'), splashback: b('splashback'), newFloor: b('newFloor'),
        timeOfDay: n('timeOfDay'),
      } satisfies KitchenParams;
    case 'bathroom':
      return {
        family: 'interior', preset: 'bathroom',
        area: n('area'), shape: str('shape'), bathing: str('bathing'), replacedBathtub: b('replacedBathtub'),
        doubleBasin: b('doubleBasin'), wc: str('wc'), walls: str('walls'), floor: str('floor'), range: str('range'),
        safety: ([['seat', 'seat'], ['grabBars', 'grab-bars'], ['pivotDoor', 'pivot-door'], ['thermostatic', 'thermostatic'], ['nonSlip', 'non-slip']] as const)
          .filter(([key]) => b(key))
          .map(([, item]) => item),
        timeOfDay: n('timeOfDay'),
      } satisfies BathroomParams;
    case 'toiture':
      return {
        family: 'roof', preset: 'toiture',
        shape: str('shape'), groundArea: n('groundArea'), pitch: n('pitch'), covering: str('covering'), storeys: n('storeys'),
        roofWindows: n('roofWindows'), dormers: n('dormers'), chimneys: n('chimneys'), gutters: b('gutters'),
        insulation: str('insulation'), cutaway: n('cutaway'), timeOfDay: n('timeOfDay'),
      } satisfies RoofingParams;
    case 'extension':
      return {
        family: 'volume', preset: 'extension',
        kind: str('kind'), area: n('area'), houseArea: n('houseArea'), roof: str('roof'), cladding: str('cladding'),
        bays: n('bays'), wideBays: b('wideBays'), timeOfDay: n('timeOfDay'),
      } satisfies ExtensionParams;
  }
}

/* --------------------------------------------------------------- state */

const query = new URLSearchParams(location.search);
const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const canvas = byId<HTMLCanvasElement>('scene');
const fallback = byId<HTMLDivElement>('fallback');

let presetName: PresetName = (query.get('preset') as PresetName | null) ?? 'pergola';
if (!(presetName in PRESETS)) presetName = 'pergola';
let state: State = { ...PRESETS[presetName].defaults, ...(JSON.parse(query.get('p') ?? '{}') as State) };
let lowPower = query.get('low') === '1';
const rm = query.get('rm');
let reducedMotion: boolean | undefined = rm === '1' ? true : rm === '0' ? false : undefined;
const forceSvg = query.get('svg') === '1';
let handle: SceneHandle | null = null;
let mode: 'webgl' | 'svg' | 'none' = 'none';
const errors: string[] = [];
if (query.get('bare') === '1') document.body.classList.add('bare');

window.addEventListener('error', (event) => errors.push(String(event.message)));
window.addEventListener('unhandledrejection', (event) => errors.push(String(event.reason)));

function current(): { preset: ScenePreset; params: SceneParams } {
  return { preset: PRESETS[presetName].preset, params: toParams(presetName, state) };
}

function refreshText(): void {
  const { preset, params } = current();
  const text = describeScene(preset, params);
  byId('description').textContent = text;
  canvas.setAttribute('aria-label', text);
  byId('notice').textContent = sceneNotice(preset, params) ?? '';
  if (mode === 'svg') fallback.innerHTML = renderFallbackSvg(preset, params);
}

function refreshStats(): void {
  const stats = handle?.getStats?.();
  byId('stats').textContent = stats
    ? `${stats.drawCalls} draw calls (max ${stats.peakDrawCalls}) · ${stats.triangles} triangles · ` +
      `${stats.geometries} géométries · ${stats.textures} textures · DPR ${stats.pixelRatio} · ${stats.frames} images`
    : mode === 'svg'
      ? 'Repli SVG (WebGL indisponible)'
      : '';
}
setInterval(refreshStats, 400);

async function mount(): Promise<void> {
  unmount();
  const { preset, params } = current();
  if (forceSvg || !canUseWebGL()) {
    mode = 'svg';
  } else {
    try {
      handle = await loadScene(canvas, preset, params, {
        lowPower,
        look: query.get('look') === 'studio' ? 'studio' : 'plain',
        ...(reducedMotion === undefined ? {} : { reducedMotion }),
      });
      mode = 'webgl';
      const view = query.get('view') as SceneView | null;
      if (view) handle.setView?.(view);
    } catch (error) {
      errors.push(String(error));
      mode = 'svg';
    }
  }
  canvas.style.display = mode === 'webgl' ? 'block' : 'none';
  fallback.style.display = mode === 'svg' ? 'block' : 'none';
  refreshText();
  refreshStats();
}

function unmount(): void {
  handle?.dispose();
  handle = null;
  mode = 'none';
}

function apply(): void {
  const { params } = current();
  handle?.update(params);
  refreshText();
}

/* ------------------------------------------------------------------ UI */

function button(label: string, onClick: () => void, pressed?: () => boolean): HTMLButtonElement {
  const el = document.createElement('button');
  el.type = 'button';
  el.textContent = label;
  el.addEventListener('click', () => {
    onClick();
    renderPressed();
  });
  if (pressed) el.dataset.pressed = '1';
  pressedButtons.push([el, pressed ?? (() => false)]);
  return el;
}
const pressedButtons: Array<[HTMLButtonElement, () => boolean]> = [];
function renderPressed(): void {
  for (const [el, fn] of pressedButtons) if (el.dataset.pressed) el.setAttribute('aria-pressed', String(fn()));
}

function renderFields(): void {
  const host = byId('fields');
  host.textContent = '';
  for (const field of PRESETS[presetName].fields) {
    const row = document.createElement('div');
    row.className = 'row';
    const id = `f-${field.key}`;
    const label = document.createElement('label');
    label.htmlFor = id;
    label.textContent = field.label;
    const out = document.createElement('output');
    let input: HTMLInputElement | HTMLSelectElement;
    if (field.type === 'select') {
      input = document.createElement('select');
      for (const [value, text] of field.options) input.add(new Option(text, value));
      input.value = String(state[field.key]);
    } else {
      input = document.createElement('input');
      input.type = field.type;
      if (field.type === 'range') {
        input.min = String(field.min);
        input.max = String(field.max);
        input.step = String(field.step);
      }
      if (field.type === 'checkbox') input.checked = Boolean(state[field.key]);
      else input.value = String(state[field.key]);
    }
    input.id = id;
    const sync = (): void => {
      out.textContent = field.type === 'range' ? String(state[field.key]) : '';
    };
    input.addEventListener('input', () => {
      state[field.key] =
        field.type === 'checkbox'
          ? (input as HTMLInputElement).checked
          : field.type === 'range'
            ? Number(input.value)
            : input.value;
      sync();
      apply();
    });
    sync();
    row.append(label, input, out);
    host.append(row);
  }
}

function buildChrome(): void {
  const presets = byId('presets');
  for (const [name, def] of Object.entries(PRESETS) as Array<[PresetName, (typeof PRESETS)[PresetName]]>) {
    presets.append(
      button(
        def.label,
        () => {
          presetName = name;
          state = { ...def.defaults };
          renderFields();
          void mount();
        },
        () => presetName === name,
      ),
    );
  }
  const views: Array<[SceneView, string]> = [['default', 'Perspective'], ['top', 'Dessus'], ['front', 'Face']];
  for (const [view, label] of views) byId('views').append(button(label, () => handle?.setView?.(view)));
  byId('toggles').append(
    button('Appareil faible', () => { lowPower = !lowPower; void mount(); }, () => lowPower),
    button('Sans animation', () => { reducedMotion = reducedMotion ? undefined : true; void mount(); }, () => reducedMotion === true),
  );
  byId('actions').append(
    button('Capture PNG', async () => {
      if (!handle) return;
      const blob = await handle.snapshot();
      const img = new Image();
      img.alt = 'Capture de la scène';
      img.src = URL.createObjectURL(blob);
      byId('snapshot-out').replaceChildren(img, document.createTextNode(` ${Math.round(blob.size / 1024)} Ko`));
    }),
    button('Démonter / remonter', () => void mount()),
  );
  renderPressed();
}

/* --------------------------------------------------- Playwright hooks */

interface Bench {
  ready: Promise<void>;
  errors: string[];
  mode(): string;
  stats(): SceneStats | null;
  set(patch: State): void;
  select(name: PresetName, patch?: State): Promise<void>;
  view(view: SceneView): void;
  snapshotSize(): Promise<{ size: number; type: string; signature: string }>;
  /** Mean of the three channels over the whole picture, 0 to 255. */
  brightness(): Promise<number>;
  mount(): Promise<void>;
  unmount(): void;
}

declare global {
  interface Window { __bench: Bench }
}

buildChrome();
renderFields();

window.__bench = {
  ready: mount(),
  errors,
  mode: () => mode,
  stats: () => handle?.getStats?.() ?? null,
  set(patch) {
    Object.assign(state, patch);
    renderFields();
    apply();
  },
  async select(name, patch = {}) {
    presetName = name;
    state = { ...PRESETS[name].defaults, ...patch };
    renderFields();
    renderPressed();
    await mount();
  },
  view: (view) => handle?.setView?.(view),
  async snapshotSize() {
    if (!handle) throw new Error('no scene');
    const blob = await handle.snapshot();
    const head = new Uint8Array(await blob.slice(0, 8).arrayBuffer());
    return { size: blob.size, type: blob.type, signature: Array.from(head).join(',') };
  },
  async brightness() {
    if (!handle) throw new Error('no scene');
    const image = await createImageBitmap(await handle.snapshot());
    const small = new OffscreenCanvas(64, 40).getContext('2d');
    if (!small) throw new Error('no canvas');
    small.drawImage(image, 0, 0, 64, 40);
    const { data } = small.getImageData(0, 0, 64, 40);
    return data.reduce((sum, v, i) => (i % 4 === 3 ? sum : sum + v), 0) / (64 * 40 * 3);
  },
  mount,
  unmount,
};
