import { describe, expect, it } from 'vitest';
import {
  aidAmount,
  aidExpenseHT,
  bracketCategory,
  classifiedDepartments,
  climateOf,
  computeEstimate,
  configAidsScheduleDate,
  cumulate,
  departmentFromPostcode,
  heatingPowerKw,
  incomeCategory,
  incomeCeiling,
  pacHeatingPower,
  pacModule,
  scheduleDateOf,
  shareableFieldIds,
  summarizeEstimate,
  surfaceBand,
  tableState,
} from '../src/index';
import type { AidEstimate, AidTable, ClientConfig, Estimate, EstimatorInput } from '../src/index';
import { calibrated, fixture, lineOf, noticeOf, plain, TODAY } from './helpers';

const pac = fixture('pac');
const ceilings = pac.template.defaultAids!.find((table) => table.id === 'anah-plafonds-ressources-2026')!;
const mprTable = pac.template.defaultAids!.find((table) => table.id === 'mpr-pac-air-eau-2026')!;

/** Maison au gaz de 100 m² à Nantes (H2b), isolation moyenne, foyer de 2 personnes. */
const BASE: EstimatorInput = {
  chauffageActuel: 'gaz',
  logement: 'maison',
  surface: 100,
  isolation: 'moyenne',
  emetteurs: 'radiateurs-fonte-acier',
  ecs: false,
  typePac: 'a-definir',
  cp: '44000',
  altitude: 'moins-400',
  residencePrincipale: true,
  logementPlus2Ans: true,
  foyer: 2,
  rfr: 'rfr-25000-30000',
  factureChauffage: 1800,
  delai: '3-6-mois',
};

function estimate(patch: EstimatorInput = {}, client?: (config: ClientConfig) => ClientConfig): Estimate {
  return pac.estimate({ ...BASE, ...patch }, client);
}

function aid(result: Estimate, id: string): AidEstimate | undefined {
  return result.energy?.aids.find((candidate) => candidate.id === id);
}

/** Formulations interdites autour des aides (le contrôle complet vit dans @e3d/legal, testé côté interface). */
function assertNoForbiddenWording(text: string): void {
  const flat = plain(text);
  if (/(?<![\d.,\s])\s?0(?:[.,]0+)?\s?€|zéro\s?€/u.test(flat) || /reste à charge (?:zéro|nul|de 0)/iu.test(flat)) throw new Error(text);
  if (/\b(?:acquise?s?|garantie?s?|assurée?s?|gratuite?s?|offerte?s?)\b/iu.test(flat)) throw new Error(text);
}

/** Tous les textes que le bloc énergie peut afficher. */
function energyTexts(result: Estimate): string[] {
  const energy = result.energy!;
  return [
    ...(energy.sizing?.assumptions ?? []),
    energy.sizingNote ?? '',
    ...energy.aids.flatMap((entry) => [entry.label, entry.text, ...entry.conditions]),
    ...energy.aidNotes,
    energy.netCostNote ?? '',
    ...(energy.savings?.assumptions ?? []),
    energy.savingsNote ?? '',
  ].filter(Boolean);
}

describe('zones climatiques', () => {
  it('classe les 96 départements métropolitains une seule fois, Corse comprise', () => {
    const departments = classifiedDepartments();
    expect(departments).toHaveLength(96);
    expect(new Set(departments).size).toBe(96);
    const count = (zone: string) => departments.filter((code) => (climateOf(code) as { zone: string }).zone === zone).length;
    expect([count('H1'), count('H2'), count('H3')]).toEqual([51, 36, 9]);
    for (const code of ['2A', '2B']) expect(climateOf(code)).toMatchObject({ kind: 'metropole', zone: 'H3', subZone: 'H3' });
    expect(departments).not.toContain('20');
  });

  it('lit la Corse et les départements d’outre-mer depuis le code postal', () => {
    expect(climateOf(departmentFromPostcode('20000'))).toMatchObject({ department: '2A', zone: 'H3' });
    expect(climateOf(departmentFromPostcode('20600'))).toMatchObject({ department: '2B', zone: 'H3' });
    for (const postcode of ['97100', '97200', '97300', '97400', '97500', '97600']) {
      expect(climateOf(departmentFromPostcode(postcode)).kind).toBe('outre-mer');
    }
    expect(climateOf('67')).toMatchObject({ zone: 'H1', subZone: 'H1b' });
    expect(climateOf('06')).toMatchObject({ zone: 'H3' });
    expect(climateOf('44')).toMatchObject({ zone: 'H2', subZone: 'H2b' });
    expect(climateOf(null).kind).toBe('unknown');
  });
});

describe('dimensionnement', () => {
  it('donne la même puissance au chiffrage et à la scène 3D', () => {
    // Nantes (44, H2b, −6 °C), isolation moyenne (G = 0,95), 100 m² : 0,95 × 100 × 2,5 × 26 / 1 000 = 6,175 kW.
    expect(pacHeatingPower({ surface: 100, insulation: 'moyenne', department: '44', altitude: 'moins-400' })).toMatchObject({ exact: 6.175, kw: 6, g: 0.95, base: -6 });
    expect(pacHeatingPower({ surface: 100, insulation: 'inconnue', department: '44', altitude: '?' })?.kw).toBe(6);
    expect(pacHeatingPower({ surface: 100, insulation: 'moyenne', department: '974', altitude: 'moins-400' })).toBeNull();
    expect(pacHeatingPower({ surface: 100, insulation: 'moyenne', department: null, altitude: 'moins-400' })).toBeNull();
    const result = estimate({});
    expect(result.energy!.sizing!.value).toBe(pacHeatingPower({ surface: 100, insulation: 'moyenne', department: '44', altitude: 'moins-400' })!.kw);
  });

  it('suit P = G × S × 2,5 × (20 − Tbase)', () => {
    expect(heatingPowerKw(100, 0.95, -6)).toBeCloseTo(6.175, 6);
    expect(heatingPowerKw(150, 1.4, -9)).toBeCloseTo(15.225, 6);
    expect(surfaceBand(69)).toBe('moins-70');
    expect(surfaceBand(70)).toBe('70-90');
    expect(surfaceBand(90)).toBe('plus-90');
  });

  it('corrige la température de base avec l’altitude et présente un ordre de grandeur', () => {
    const plain400 = estimate().energy!.sizing!;
    expect(plain400).toMatchObject({ value: 6, low: 5, high: 7.5, unit: 'kW' });
    // 400 à 800 m : −9 °C au lieu de −6 °C, 0,95 × 250 × 29 = 6,9 kW.
    expect(estimate({ altitude: '400-800' }).energy!.sizing!.value).toBe(7);
    // Corse (H3) : −3 °C, 0,95 × 250 × 23 = 5,5 kW.
    expect(estimate({ cp: '20000' }).energy!.sizing!.value).toBe(5.5);
    expect(plain(plain400.assumptions.join(' '))).toContain('−6 °C');
    expect(plain400.assumptions.join(' ')).toContain('note de dimensionnement');
    expect(plain400.sources.map((source) => source.date).every(Boolean)).toBe(true);
  });
});

describe('barèmes et catégories de revenus', () => {
  it('lit les plafonds 2026, personnes supplémentaires comprises', () => {
    expect(incomeCeiling(ceilings, 'hors-idf', 'bleu', 1)).toBe(17363);
    expect(incomeCeiling(ceilings, 'idf', 'violet', 5)).toBe(96817);
    // 7 personnes hors Île-de-France, catégorie Jaune : 52 348 + 2 × 6 598.
    expect(incomeCeiling(ceilings, 'hors-idf', 'jaune', 7)).toBe(65544);
    expect(incomeCategory(ceilings, 'hors-idf', 1, 17363)).toBe('bleu');
    expect(incomeCategory(ceilings, 'hors-idf', 1, 17364)).toBe('jaune');
    expect(incomeCategory(ceilings, 'idf', 1, 29253)).toBe('jaune');
    expect(incomeCategory(ceilings, 'hors-idf', 1, 31186)).toBe('rose');
    expect(incomeCategory({ ...ceilings, ceilings: {} }, 'hors-idf', 1, 1000)).toBeNull();
  });

  it('retient la catégorie la moins favorable quand une tranche chevauche un plafond', () => {
    expect(bracketCategory(ceilings, 'hors-idf', 2, { min: 25000, max: 30000 })).toEqual({ best: 'bleu', retained: 'jaune' });
    expect(bracketCategory(ceilings, 'hors-idf', 1, { min: 0, max: 15000 })).toEqual({ best: 'bleu', retained: 'bleu' });
    expect(bracketCategory(ceilings, 'hors-idf', 4, { min: 85000, max: null })).toEqual({ best: 'rose', retained: 'rose' });
  });

  it('ne chiffre rien hors des dates du barème, et plafonne à la dépense', () => {
    expect(tableState(mprTable, '2025-12-31')).toBe('not-yet-valid');
    expect(tableState(mprTable, '2026-12-31')).toBe('valid');
    expect(tableState(mprTable, '2027-01-01')).toBe('expired');
    expect(aidAmount({ table: mprTable, key: 'jaune', today: TODAY, expense: 9000 })).toEqual({ kind: 'amount', amount: 4000, capped: false });
    expect(aidAmount({ table: mprTable, key: 'jaune', today: TODAY, expense: 2500 })).toEqual({ kind: 'amount', amount: 2500, capped: true });
    expect(aidAmount({ table: mprTable, key: 'rose', today: TODAY, expense: 9000 })).toEqual({ kind: 'no-amount' });
    expect(aidAmount({ table: mprTable, key: 'bleu', today: '2027-01-01', expense: 9000 })).toEqual({ kind: 'expired' });
    expect(aidAmount({ table: mprTable, key: 'bleu', today: '2025-06-01', expense: 9000 })).toEqual({ kind: 'not-yet-valid' });
  });

  it("ne plafonne pas une aide sur les seuls postes secondaires : sans prix de l'équipement principal, pas de dépense", () => {
    const main = { quantity: 1, unitPriceHT: 9000, main: true };
    const extra = { quantity: 2, unitPriceHT: 250 };
    expect(aidExpenseHT([main, extra])).toBe(9500);
    expect(aidExpenseHT([{ ...main, unitPriceHT: 0 }, extra])).toBeNull();
    expect(aidExpenseHT([extra])).toBeNull();
    expect(aidExpenseHT([main, { ...main, unitPriceHT: 0 }])).toBeNull();
  });

  it("n'additionne jamais deux aides incompatibles", () => {
    const base = { label: 'x', authority: 'x', text: 'x', conditions: [], validUntil: null, source: null };
    const a: AidEstimate = { ...base, id: 'a', status: 'estimated', amount: 1000, scheduleDate: '2026-12-10', excludes: ['b'] };
    const b: AidEstimate = { ...base, id: 'b', status: 'estimated', amount: 3000, scheduleDate: '2026-11-01', excludes: [] };
    const c: AidEstimate = { ...base, id: 'c', status: 'estimated', amount: 500, scheduleDate: '2026-10-01', excludes: [] };
    const d: AidEstimate = { ...base, id: 'd', status: 'not-computed', amount: null, scheduleDate: null, excludes: [] };
    const result = cumulate([a, b, c, d]);
    expect(result.kept.map((entry) => entry.id)).toEqual(['a', 'c']);
    expect(result.dropped.map((entry) => entry.id)).toEqual(['b']);
    expect(result.total).toBe(1500);
    expect(cumulate([d]).total).toBeNull();
    expect(scheduleDateOf(result.kept)).toBe('2026-10-01');
    expect(scheduleDateOf([d])).toBeNull();
  });

  it('donne la date de barème à annoncer pour une config, ou rien après expiration', () => {
    expect(configAidsScheduleDate(pac.template, pac.client, TODAY)).toBe('2026-12-10');
    expect(configAidsScheduleDate(pac.template, pac.client, '2027-01-02')).toBeNull();
  });
});

describe('PAC air/eau : estimations de contrôle', () => {
  it('contrôle 1 — maison au gaz de 100 m² en H2, type à définir : 8 300 à 10 000 € TTC', () => {
    const result = estimate();
    // P = 0,95 × 100 × 2,5 × 26 = 6,2 kW, affiché 6 kW ; position dans la fourchette (6 − 4) / 12 = 1/6.
    // Matériel HT : moyenne monobloc (4 166,67 → 5 833,33) et bi-bloc (6 666,67 → 8 333,33) à 1/6 = 5 694,45.
    expect(lineOf(result, 'pac').unitPriceHT).toBeCloseTo(5694.45, 1);
    // Pose HT : 1 421,80 + 1/6 × 2 369,67 = 1 816,75 ; désembouage 800 / 1,055 = 758,29.
    expect(lineOf(result, 'pose').unitPriceHT).toBeCloseTo(1816.75, 1);
    expect(lineOf(result, 'desembouage').unitPriceHT).toBeCloseTo(758.29, 1);
    expect(lineOf(result, 'depose-chaudiere').unitPriceHT).toBe(0);
    // Total TTC à 5,5 % : 8 269,49 × 1,055 = 8 724,31 ; repère Selectra pour 100 m² posée : 8 000 à 11 500 €.
    expect(result.totals.ttc).toBeCloseTo(8724.31, 0);
    expect(result.lines.every((line) => line.vatRate === 0.055)).toBe(true);
    expect(result.range).toMatchObject({ lowTTC: 8300, highTTC: 10000 });
    expect(result.status).toBe('partial');

    const energy = result.energy!;
    // Foyer de 2 personnes hors Île-de-France, tranche 25 000–30 000 € : Bleu à 25 000 €, Jaune à 30 000 € ; Jaune retenu.
    expect(aid(result, 'mpr-pac-air-eau-2026')).toMatchObject({ status: 'estimated', amount: 4000, scheduleDate: '2026-12-10' });
    expect(plain(aid(result, 'mpr-pac-air-eau-2026')!.text)).toContain('pourriez relever de la catégorie Bleu');
    expect(energy.aidsTotal).toBe(4000);
    expect(energy.aidsScheduleDate).toBe('2026-12-10');
    expect(energy.netCost).toEqual({ low: 4300, high: 6000 });
    // Économies : 1 800 − 1 800 × 0,92 × 0,2001 / (0,169 × 2,9) = 1 123,88 € par an, ±15 % arrondis à la dizaine.
    expect(energy.savings).toMatchObject({ low: 960, high: 1290 });
    expect(energy.savings!.assumptions.map(plain)).toContain('Électricité à 0,2001 € le kWh (tarif réglementé en option Base au 1er août 2026).');
    expect(energy.payback).toEqual({ low: 3, high: 7 });
    // Dépose de la chaudière « sur devis » : estimation partielle, le retour sur investissement le dit.
    expect(energy.paybackBasis).toEqual({ kind: 'net-cost', low: 4300, high: 6000, partial: true });
    expect(energy.aidNotes.map(plain)).toContain('Nouveau dispositif au 01/01/2027, montants à confirmer.');
    expect(result.legalFlags).toEqual(expect.arrayContaining(['france-renov', 'demarchage-interdit', 'aides-datees', 'rge']));
  });

  it('contrôle 2 — maison au fioul de 150 m² en H1, mal isolée, bi-bloc avec eau chaude', () => {
    const result = estimate({
      chauffageActuel: 'fioul',
      surface: 150,
      isolation: 'faible',
      typePac: 'bi-bloc',
      ecs: true,
      cp: '67000',
      foyer: 1,
      rfr: 'rfr-moins-15000',
      factureChauffage: 3000,
    });
    // P = 1,4 × 150 × 2,5 × 29 = 15,2 kW, affiché 15 kW ; position 11/12.
    expect(result.energy!.sizing!.value).toBe(15);
    // Bi-bloc HT : 6 666,67 + 11/12 × 1 666,67 = 8 194,45 ; eau chaude (2 083,33 → 2 500) au centre : 2 291,67.
    expect(lineOf(result, 'pac').unitPriceHT).toBeCloseTo(8194.45, 1);
    expect(lineOf(result, 'ecs').unitPriceHT).toBeCloseTo(2291.67, 1);
    // Pose HT : 1 421,80 + 11/12 × 2 369,67 = 3 594,00.
    expect(lineOf(result, 'pose').unitPriceHT).toBeCloseTo(3594.0, 0);
    expect(lineOf(result, 'depose-cuve').unitPriceHT).toBe(0);
    // 14 838,41 € HT, soit 15 654,52 € TTC (repères Selectra : 150 m² 10 500 à 15 000 €, 200 m² 11 500 à 17 000 €,
    // hors eau chaude intégrée, +2 500 à 3 000 €).
    expect(result.totals.ttc).toBeCloseTo(15654.52, 0);
    expect(aid(result, 'mpr-pac-air-eau-2026')).toMatchObject({ status: 'estimated', amount: 5000 });
    // Ménage très modeste, maison au fioul en résidence principale : l'offre intégrée est signalée, jamais chiffrée.
    expect(aid(result, 'offre-integree-pac')).toMatchObject({ status: 'not-computed', amount: null });
    expect(result.energy!.aidsTotal).toBe(5000);
    expect(result.energy!.savings).toBeNull();
    expect(plain(result.energy!.savingsNote!)).toContain('fioul');
    expect(result.energy!.payback).toBeNull();
    expect(pacModule.score!({ chauffageActuel: 'fioul' })).toEqual([{ label: 'Chauffage actuel au fioul', points: 30 }]);
    expect(pacModule.score!({ chauffageActuel: 'gaz' })[0]!.points).toBe(20);
    expect(pacModule.score!({ chauffageActuel: 'bois' })).toEqual([]);
  });
});

describe('PAC air/eau : règles des aides', () => {
  it('catégorie Rose : non éligible, jamais un montant à zéro', () => {
    const result = estimate({ rfr: 'rfr-plus-85000' });
    expect(aid(result, 'mpr-pac-air-eau-2026')).toMatchObject({ status: 'not-eligible', amount: null });
    expect(result.energy!.aidsTotal).toBeNull();
    expect(result.energy!.netCost).toBeNull();
    for (const text of energyTexts(result)) expect(() => assertNoForbiddenWording(text)).not.toThrow();
  });

  it('sans revenu indiqué, aucune aide de l’Anah n’est calculée et le texte le dit', () => {
    for (const rfr of ['non-communique', undefined]) {
      const result = estimate({ rfr });
      expect(aid(result, 'mpr-pac-air-eau-2026')).toMatchObject({ status: 'not-computed' });
      expect(plain(aid(result, 'mpr-pac-air-eau-2026')!.text)).toContain('revenu fiscal');
      expect(result.energy!.aidsScheduleDate).toBeNull();
      // Aucune aide chiffrée : pas de reste à charge, le retour sur investissement porte sur l'estimation entière.
      // 8 300 ÷ 1 290 = 6,4 → 6 ans ; 10 000 ÷ 960 = 10,4 → 11 ans.
      expect(result.energy!.netCost).toBeNull();
      expect(result.energy!.payback).toEqual({ low: 6, high: 11 });
      expect(result.energy!.paybackBasis).toEqual({ kind: 'price', low: 8300, high: 10000, partial: true });
    }
  });

  it('résidence secondaire ou logement récent : non éligible, et TVA à 20 % sur un logement récent', () => {
    expect(aid(estimate({ residencePrincipale: false }), 'mpr-pac-air-eau-2026')!.status).toBe('not-eligible');
    const recent = estimate({ logementPlus2Ans: false });
    expect(aid(recent, 'mpr-pac-air-eau-2026')!.status).toBe('not-eligible');
    expect(recent.lines.every((line) => line.vatRate === 0.2)).toBe(true);
  });

  it('Île-de-France : plafonds propres', () => {
    // 2 personnes, 30 000 à 40 000 € : hors IDF Jaune puis Violet (3 000 €) ; en IDF Bleu puis Jaune (4 000 €).
    expect(aid(estimate({ rfr: 'rfr-30000-40000' }), 'mpr-pac-air-eau-2026')!.amount).toBe(3000);
    expect(aid(estimate({ rfr: 'rfr-30000-40000', cp: '75011' }), 'mpr-pac-air-eau-2026')!.amount).toBe(4000);
  });

  it('barème expiré : le bloc disparaît et l’entreprise est prévenue ; barème pas encore en vigueur : non calculé', () => {
    const expired = computeEstimate(pac.template, pac.client, BASE, { today: '2027-01-04' });
    expect(aid(expired, 'mpr-pac-air-eau-2026')).toBeUndefined();
    expect(expired.energy!.aidsTotal).toBeNull();
    expect(expired.internal.warnings.join(' ')).toContain('mpr-pac-air-eau-2026');
    expect(expired.energy!.aidNotes.map(plain)).toContain('Nouveau dispositif au 01/01/2027, montants à confirmer.');
    const early = computeEstimate(pac.template, pac.client, BASE, { today: '2025-12-15' });
    expect(aid(early, 'mpr-pac-air-eau-2026')!.status).toBe('not-computed');
  });

  it('plafonds de ressources expirés seuls : aide non calculée et avertissement interne', () => {
    const client = (config: ClientConfig): ClientConfig => ({ ...config, aids: [{ ...ceilings, validFrom: '2025-01-01', validUntil: '2026-12-01' }] });
    const result = estimate({}, client);
    expect(aid(result, 'mpr-pac-air-eau-2026')!.status).toBe('not-computed');
    expect(result.internal.warnings.join(' ')).toContain('anah-plafonds-ressources-2026');
  });

  it('aide plafonnée à la dépense prise en compte', () => {
    const cheap = (config: ClientConfig): ClientConfig => ({
      ...config,
      grid: { ...config.grid, 'materiel.monobloc': calibrated(1000, '€/u'), 'materiel.bi-bloc': calibrated(1000, '€/u'), pose: calibrated(500), desembouage: calibrated(500) },
    });
    const result = estimate({ rfr: 'rfr-moins-15000' }, cheap);
    expect(aid(result, 'mpr-pac-air-eau-2026')).toMatchObject({ status: 'estimated', amount: 2000 });
    expect(plain(aid(result, 'mpr-pac-air-eau-2026')!.text)).toContain('12 000 €');
  });

  it('Coup de pouce : chiffré seulement avec le barème de l’entreprise, pour un chauffage fossile', () => {
    expect(aid(estimate(), 'coup-de-pouce-pac-air-eau')).toMatchObject({ status: 'not-computed', amount: null });
    expect(aid(estimate({ chauffageActuel: 'electrique' }), 'coup-de-pouce-pac-air-eau')!.status).toBe('not-eligible');
    const table: AidTable = {
      id: 'coup-de-pouce-pac-air-eau',
      label: 'Coup de pouce Chauffage, barème de l’entreprise',
      authority: 'Entreprise Démo',
      amounts: { 'H2.plus-90': 2500, 'H2.70-90': 2000 },
      conditions: [],
      excludes: ['offre-integree-pac'],
      validFrom: '2026-09-01',
      validUntil: '2026-12-31',
      source: { label: 'Barème de test', date: '2026-11-15' },
    };
    const withTable = (config: ClientConfig): ClientConfig => ({ ...config, aids: [table] });
    const result = estimate({}, withTable);
    expect(aid(result, 'coup-de-pouce-pac-air-eau')).toMatchObject({ status: 'estimated', amount: 2500 });
    expect(result.energy!.aidsTotal).toBe(6500);
    // La mention porte la date de barème la plus ancienne des aides chiffrées.
    expect(result.energy!.aidsScheduleDate).toBe('2026-11-15');
    expect(aid(estimate({ surface: 60 }, withTable), 'coup-de-pouce-pac-air-eau')!.status).toBe('not-computed');
    expect(aid(estimate({ cp: '97400' }, withTable), 'coup-de-pouce-pac-air-eau')!.status).toBe('not-computed');
  });

  it('offre intégrée : seulement pour une maison en résidence principale chauffée au fioul, au gaz ou au charbon', () => {
    const modest = { rfr: 'rfr-moins-15000', foyer: 1 };
    expect(aid(estimate(modest), 'offre-integree-pac')).toBeDefined();
    expect(aid(estimate({ ...modest, logement: 'appartement' }), 'offre-integree-pac')).toBeUndefined();
    expect(aid(estimate({ ...modest, chauffageActuel: 'bois' }), 'offre-integree-pac')).toBeUndefined();
    expect(aid(estimate({ rfr: 'rfr-plus-85000' }), 'offre-integree-pac')).toBeUndefined();
    // Tranche à cheval sur le plafond des ménages modestes : signalée au conditionnel.
    expect(plain(aid(estimate({ rfr: 'rfr-30000-40000', foyer: 2 }), 'offre-integree-pac')!.text)).toContain('Selon votre revenu exact');
    expect(aid(computeEstimate(pac.template, pac.client, { ...BASE, ...modest }, { today: '2026-11-10' }), 'offre-integree-pac')).toBeUndefined();
  });

  it('aucun texte du bloc énergie ne contient une formulation interdite', () => {
    for (const patch of [{}, { rfr: 'rfr-moins-15000', foyer: 1, chauffageActuel: 'fioul' }, { cp: '97100' }, { chauffageActuel: 'electrique' }]) {
      for (const text of energyTexts(estimate(patch))) expect(() => assertNoForbiddenWording(text), text).not.toThrow();
    }
  });
});

describe('PAC air/eau : cas particuliers', () => {
  it('outre-mer : puissance et prix à établir par l’entreprise', () => {
    const result = estimate({ cp: '97100' });
    expect(result.status).toBe('quote-only');
    expect(result.energy!.sizing).toBeNull();
    expect(plain(result.energy!.sizingNote!)).toContain('outre-mer');
    expect(noticeOf(result, 'pac-outre-mer')).toBeDefined();
    expect(result.energy!.netCost).toBeNull();
    // Sans prix de la pompe à chaleur, la dépense qui plafonne l'aide est inconnue : pas de montant.
    const mpr = aid(estimate({ cp: '97100', rfr: 'rfr-moins-15000', foyer: 1 }), 'mpr-pac-air-eau-2026')!;
    expect(mpr).toMatchObject({ status: 'not-computed', amount: null, scheduleDate: null });
    expect(plain(mpr.text)).toContain("il dépend du prix de l'installation, que l'entreprise doit établir");
    expect(result.energy!.aidsTotal).toBeNull();
  });

  it('chauffage électrique : circuit à créer sur devis, économies = facture × (1 − 1 / SCOP)', () => {
    const result = estimate({ chauffageActuel: 'electrique' });
    expect(lineOf(result, 'reseau').unitPriceHT).toBe(0);
    expect(result.lines.some((line) => line.id === 'desembouage' || line.id === 'depose-chaudiere')).toBe(false);
    expect(noticeOf(result, 'pac-chauffage-electrique')).toBeDefined();
    // 1 800 × (1 − 1 / 2,9) = 1 179,31 ; ±15 % : 1 002,41 et 1 356,21.
    expect(result.energy!.savings).toMatchObject({ low: 1000, high: 1360 });
  });

  it('appartement, forte puissance, émetteurs : avis dédiés', () => {
    expect(noticeOf(estimate({ logement: 'appartement' }), 'pac-copropriete')).toBeDefined();
    expect(noticeOf(estimate({ surface: 300, isolation: 'faible', cp: '67000', altitude: 'plus-800' }), 'pac-forte-puissance')).toBeDefined();
    expect(noticeOf(estimate({ emetteurs: 'plancher-chauffant' }), 'pac-emetteurs')).toBeUndefined();
    expect(estimate({ typePac: 'monobloc' }).lines[0]!.gridKeys).toEqual(['materiel.monobloc']);
  });

  it('les champs du ménage (revenus, foyer, facture) ne vont jamais dans le lien de partage', () => {
    const shared = shareableFieldIds(pac.template);
    for (const id of ['rfr', 'foyer', 'residencePrincipale', 'factureChauffage']) expect(shared).not.toContain(id);
    for (const id of ['chauffageActuel', 'surface', 'cp', 'logementPlus2Ans']) expect(shared).toContain(id);
  });

  it('le lead reprend la puissance, les aides datées, le reste à charge et les économies', () => {
    const notices = summarizeEstimate(estimate()).notices.map(plain);
    expect(notices[0]).toBe('Puissance de chauffage recommandée : environ 6 kW (de 5 à 7,5 kW).');
    expect(notices[1]).toContain("Aides (barème au 10/12/2026, sous réserve d'éligibilité) : MaPrimeRénov' par geste 4 000 €");
    expect(notices[1]).toContain('non chiffrée');
    expect(notices).toContain('Reste à charge estimé : 4 300 € à 6 000 €.');
    expect(notices).toContain('Économies estimées : 960 € à 1 290 € par an.');
    expect(notices.length).toBeLessThanOrEqual(20);
  });
});
