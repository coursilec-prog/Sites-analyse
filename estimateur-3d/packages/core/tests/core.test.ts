import { describe, expect, it } from 'vitest';
import {
  GridKeyError,
  RAL_COLORS,
  RAL_NOTICE,
  TAXE_AMENAGEMENT_2026,
  assessUrbanism,
  centralValue,
  computeRange,
  computeTaxeAmenagement,
  conditionFields,
  createGridReader,
  createJourneyState,
  departmentFromPostcode,
  evaluateCondition,
  findRalColor,
  formatArea,
  formatDateFr,
  formatEuro,
  formatPercent,
  fr,
  getDefaults,
  goToNextStep,
  goToPreviousStep,
  isDepartmentCode,
  isFieldVisible,
  isIleDeFrance,
  isValidISODate,
  journeyProgress,
  mergeGrid,
  normalizeInput,
  ralHex,
  resolveFieldOptions,
  resolveRegion,
  resolveToday,
  resolveVat,
  roundCents,
  roundToHundred,
  setFieldValue,
  typo,
  validateContact,
  validateField,
  validateJourney,
  validateStep,
  valueAt,
  visibleFields,
  visibleSteps,
} from '../src/index';
import type { Condition, PriceGrid } from '../src/index';
import { calibrated, fixture, plain } from './helpers';

const pergola = fixture('pergola');
const cloture = fixture('cloture');

describe('conditions', () => {
  const values = { type: 'bois', cotes: 2, options: ['led', 'capteurs'], actif: true };
  const check = (condition: Condition) => evaluateCondition(condition, values);

  it('évalue eq, neq, in, gt, gte, lt, lte', () => {
    expect(check({ field: 'type', op: 'eq', value: 'bois' })).toBe(true);
    expect(check({ field: 'type', op: 'eq', value: 'alu' })).toBe(false);
    expect(check({ field: 'options', op: 'eq', value: ['led', 'capteurs'] })).toBe(true);
    expect(check({ field: 'type', op: 'neq', value: 'alu' })).toBe(true);
    expect(check({ field: 'absent', op: 'neq', value: 'alu' })).toBe(true);
    expect(check({ field: 'absent', op: 'eq', value: undefined })).toBe(false);
    expect(check({ field: 'type', op: 'in', value: ['alu', 'bois'] })).toBe(true);
    expect(check({ field: 'options', op: 'in', value: ['led'] })).toBe(true);
    expect(check({ field: 'options', op: 'in', value: ['chauffage'] })).toBe(false);
    expect(check({ field: 'type', op: 'in', value: 'bois' })).toBe(false);
    expect(check({ field: 'cotes', op: 'gt', value: 1 })).toBe(true);
    expect(check({ field: 'cotes', op: 'gt', value: 2 })).toBe(false);
    expect(check({ field: 'cotes', op: 'gte', value: 2 })).toBe(true);
    expect(check({ field: 'cotes', op: 'lt', value: 3 })).toBe(true);
    expect(check({ field: 'cotes', op: 'lte', value: 2 })).toBe(true);
    expect(check({ field: 'cotes', op: 'lte', value: 1 })).toBe(false);
    expect(check({ field: 'type', op: 'gt', value: 1 })).toBe(false);
    expect(check({ field: 'absent', op: 'lt', value: 1 })).toBe(false);
    expect(check({ field: 'type', op: 'contient' as 'eq', value: 'bois' })).toBe(false);
  });

  it('combine all et any', () => {
    const yes: Condition = { field: 'actif', op: 'eq', value: true };
    const no: Condition = { field: 'cotes', op: 'gt', value: 5 };
    expect(check({ all: [yes, yes] })).toBe(true);
    expect(check({ all: [yes, no] })).toBe(false);
    expect(check({ all: [] })).toBe(true);
    expect(check({ any: [no, yes] })).toBe(true);
    expect(check({ any: [no, no] })).toBe(false);
    expect(check({ any: [] })).toBe(false);
    expect(check({ all: [yes, { any: [no, { all: [yes] }] }] })).toBe(true);
    expect(conditionFields({ all: [yes, { any: [no, yes] }] }).sort()).toEqual(['actif', 'cotes']);
  });
});

describe('moteur d\'étapes', () => {
  const { template, client } = pergola;

  it('donne les valeurs par défaut et masque les champs conditionnels', () => {
    const defaults = getDefaults(template, client);
    expect(defaults).toMatchObject({ type: 'bioclimatique', largeur: 4, avancee: 3.5, gamme: 'confort', cotesFermes: 0, options: [] });
    expect(defaults).not.toHaveProperty('fermeture');
    expect(defaults).not.toHaveProperty('logementPlus2Ans');
    expect(isFieldVisible(template, 'fermeture', {})).toBe(false);
    expect(isFieldVisible(template, 'fermeture', { cotesFermes: 2 })).toBe(true);
    expect(visibleFields(template, 'equipements', {}).map((field) => field.id)).toEqual(['cotesFermes', 'options', 'sol']);
    expect(visibleFields(template, 'inconnue', {})).toEqual([]);
    expect(visibleSteps(template, {}).map((step) => step.id)).toEqual(['modele', 'dimensions', 'finitions', 'equipements', 'projet', 'coordonnees']);
    // Clôture seule : l'étape « portail » disparaît, et distanceElec dépend d'un champ lui-même masqué.
    expect(visibleSteps(cloture.template, { projet: 'cloture' }).map((step) => step.id)).not.toContain('portail');
    expect(isFieldVisible(cloture.template, 'distanceElec', { projet: 'cloture', motorisation: true })).toBe(false);
    expect(isFieldVisible(cloture.template, 'distanceElec', { projet: 'portail', motorisation: true })).toBe(true);
  });

  it('normalise la saisie : défauts, champs masqués et coordonnées écartés', () => {
    const normalized = normalizeInput(template, { fermeture: 'store-zip', inconnu: 1, contact: { firstName: 'Test' }, largeur: 5 });
    expect(normalized).toMatchObject({ largeur: 5, cotesFermes: 0 });
    expect(normalized).not.toHaveProperty('fermeture');
    expect(normalized).not.toHaveProperty('inconnu');
    expect(normalized).not.toHaveProperty('contact');
  });

  it('valide requis, min, max, pas et ids d\'options', () => {
    const field = (id: string) => template.fields[id]!;
    expect(validateField(field('type'), 'bois')).toBeNull();
    expect(validateField(field('type'), 'yourte')).toBe(fr.validation.unknownOption);
    expect(validateField(field('type'), undefined)).toBe(fr.validation.chooseOption);
    expect(validateField(field('type'), 3)).toBe(fr.validation.chooseOption);
    expect(validateField(field('largeur'), 4.3)).toBeNull();
    expect(plain(validateField(field('largeur'), 1.9) ?? '')).toBe('La valeur minimale est 2 m.');
    expect(plain(validateField(field('largeur'), 7.1) ?? '')).toBe('La valeur maximale est 7 m.');
    expect(plain(validateField(field('largeur'), 4.25) ?? '')).toBe('La valeur doit avancer par pas de 0,1.');
    expect(validateField(field('largeur'), '4')).toBe(fr.validation.number);
    expect(validateField(field('largeur'), Number.NaN)).toBe(fr.validation.number);
    expect(validateField(field('cotesFermes'), 1.5)).not.toBeNull();
    expect(validateField(field('options'), ['led', 'capteurs-pluie-vent'])).toBeNull();
    expect(validateField(field('options'), [])).toBeNull();
    expect(validateField(field('options'), ['led', 'led'])).toBe(fr.validation.duplicateOption);
    expect(validateField(field('options'), ['spa'])).toBe(fr.validation.unknownOption);
    expect(validateField(field('options'), 'led')).toBe(fr.validation.list);
    expect(validateField({ ...field('options'), required: true }, [])).toBe(fr.validation.chooseAtLeastOne);
    expect(validateField(field('logementPlus2Ans'), undefined)).toBe(fr.validation.yesOrNo);
    expect(validateField(field('logementPlus2Ans'), false)).toBeNull();
    expect(validateField(field('logementPlus2Ans'), 'oui')).toBe(fr.validation.yesOrNo);
    expect(validateField({ ...field('logementPlus2Ans'), required: false }, undefined)).toBeNull();
    expect(validateField(field('cp'), '69003')).toBeNull();
    expect(validateField(field('cp'), '6900')).toBe(fr.validation.postcode);
    expect(validateField(field('cp'), '99999')).toBe(fr.validation.postcode);
    expect(validateField(field('cp'), undefined)).toBe(fr.validation.required);
    expect(validateField(field('zoneUrbaine'), undefined)).toBeNull();
    expect(validateField({ ...field('cp'), type: 'address' }, '12 rue du Test')).toBeNull();
    expect(validateField({ ...field('cp'), type: 'address' }, 12)).toBe(fr.validation.text);
    expect(validateField({ ...field('cp'), type: 'address' }, 'x'.repeat(400))).not.toBeNull();
    expect(validateField({ ...field('cp'), type: 'rooms' }, [{}])).toBeNull();
    expect(validateField({ ...field('cp'), type: 'lines' }, 'x')).toBe(fr.validation.list);
  });

  it('valide les coordonnées', () => {
    const field = template.fields['contact']!;
    expect(validateField(field, { firstName: 'Camille', email: 'camille@example.org' })).toBeNull();
    expect(validateField(field, { firstName: 'Camille', phone: '06 12 34 56 78' })).toBeNull();
    expect(validateField(field, { firstName: 'Camille', phone: '+33612345678' })).toBeNull();
    expect(validateField(field, { firstName: '', email: 'camille@example.org' })).toBe(fr.validation.contactFirstName);
    expect(validateField(field, { firstName: 'Camille' })).toBe(fr.validation.contactReach);
    expect(validateField(field, { firstName: 'Camille', email: 'pas-un-email' })).toBe(fr.validation.contactEmail);
    expect(validateField(field, { firstName: 'Camille', phone: '12' })).toBe(fr.validation.contactPhone);
    expect(validateField(field, 'Camille')).toBe(fr.validation.contactShape);
    expect(validateField(field, undefined)).toBe(fr.validation.required);
    expect(validateContact({ firstName: 'x'.repeat(301), email: 'a@example.org', lastName: 'y'.repeat(301), message: 'z'.repeat(2001) })).toHaveProperty('message');
  });

  it('tient compte des options désactivées ou renommées par le client', () => {
    const options = [
      { id: 'options.chauffage-infrarouge', enabled: false },
      { id: 'bois', enabled: false },
      { id: 'led', enabled: true, label: 'Éclairage LED intégré' },
    ];
    expect(resolveFieldOptions(template.fields['options']!, { options }).map((option) => option.id)).toEqual(['led', 'capteurs-pluie-vent', 'motorisation-connectee']);
    expect(resolveFieldOptions(template.fields['options']!, { options })[0]?.label).toBe('Éclairage LED intégré');
    expect(validateField(template.fields['type']!, 'bois', { options })).toBe(fr.validation.unknownOption);
    expect(validateField(template.fields['options']!, ['chauffage-infrarouge'], { options })).toBe(fr.validation.unknownOption);
    expect(getDefaults({ ...template, fields: { ...template.fields, type: { ...template.fields['type']!, default: 'bois' } } }, { options })).not.toHaveProperty('type');
  });

  it('valide par étape et fait avancer un état sérialisable', () => {
    expect(validateStep(template, 'modele', {}).valid).toBe(true);
    const invalid = validateStep(template, 'projet', {});
    expect(invalid.valid).toBe(false);
    expect(Object.keys(invalid.errors).sort()).toEqual(['cp', 'delai', 'logementPlus2Ans']);
    expect(validateStep(template, 'projet', { cp: '69003', logementPlus2Ans: true, delai: 'moins-3-mois' }).valid).toBe(true);
    expect(validateStep(template, 'equipements', { cotesFermes: 2, fermeture: 'rideau' }).errors).toHaveProperty('fermeture');

    const journey = validateJourney(template, {}, client);
    expect(journey.firstInvalidStepId).toBe('projet');
    expect(journey.errors).toHaveProperty('contact');
    const beforeContact = validateJourney(template, { cp: '69003', logementPlus2Ans: true, delai: '3-6-mois' }, client, { skipContact: true });
    expect(beforeContact).toMatchObject({ valid: true, firstInvalidStepId: null });

    let state = createJourneyState(template, client);
    expect(state).toMatchObject({ templateId: 'pergola', stepId: 'modele', completedSteps: [] });
    expect(journeyProgress(template, state)).toMatchObject({ index: 0, total: 6, isFirst: true, isLast: false, cta: 'Choisir les dimensions' });
    for (let step = 0; step < 4; step += 1) state = goToNextStep(template, state, client).state;
    expect(state.stepId).toBe('projet');
    expect(journeyProgress(template, state).cta).toBe('Voir mon prix');
    const blocked = goToNextStep(template, state, client);
    expect(blocked.validation.valid).toBe(false);
    expect(blocked.state).toBe(state);
    state = setFieldValue(setFieldValue(setFieldValue(state, 'cp', '69003'), 'logementPlus2Ans', true), 'delai', '3-6-mois');
    state = goToNextStep(template, state, client).state;
    expect(state.stepId).toBe('coordonnees');
    expect(journeyProgress(template, state).isLast).toBe(true);
    expect(goToPreviousStep(template, state).stepId).toBe('projet');
    expect(goToPreviousStep(template, createJourneyState(template)).stepId).toBe('modele');
    state = setFieldValue(state, 'contact', { firstName: 'Camille', email: 'camille@example.org' });
    const done = goToNextStep(template, state, client);
    expect(done.finished).toBe(true);
    expect(done.state.completedSteps).toHaveLength(6);
    expect(setFieldValue(state, 'cp', undefined).input).not.toHaveProperty('cp');
    expect(JSON.parse(JSON.stringify(done.state))).toEqual(done.state);
  });
});

describe('grille', () => {
  const grid: PriceGrid = {
    simple: { value: 100, unit: '€', source: { label: 'Test', date: '2026-01-01' }, calibrated: false },
    fourchette: { value: [100, 300], unit: '€/m²', source: { label: 'Test', date: '2026-01-01' }, calibrated: false },
    taux: { value: [10, 20], unit: '%', source: { label: 'Test', date: '2026-01-01' }, calibrated: true },
    zero: { value: 0, unit: '€', source: { label: 'Test', date: '2026-01-01' }, calibrated: false },
  };

  it('fusionne la grille du client clé par clé', () => {
    const merged = mergeGrid(grid, { simple: calibrated(150), nouveau: calibrated(5) });
    expect(centralValue(merged['simple']!)).toBe(150);
    expect(merged['simple']?.calibrated).toBe(true);
    expect(merged['fourchette']).toBe(grid['fourchette']);
    expect(Object.keys(merged)).toHaveLength(5);
    expect(mergeGrid(grid, undefined)).toEqual(grid);
  });

  it('lit la valeur centrale, de façon stricte, et suit les clés utilisées', () => {
    const reader = createGridReader(grid);
    expect(reader.price('simple')).toBe(100);
    expect(reader.price('fourchette')).toBe(200);
    expect(reader.priceAt('fourchette', 0)).toBe(100);
    expect(reader.priceAt('fourchette', 1)).toBe(300);
    expect(reader.priceAt('fourchette', 7)).toBe(300);
    expect(valueAt(grid['simple']!, 0.9)).toBe(100);
    expect(reader.percent('taux')).toBeCloseTo(0.15);
    expect(reader.price('zero')).toBe(0);
    expect(reader.has('absente')).toBe(false);
    expect(() => reader.price('absente')).toThrow(GridKeyError);
    expect(() => reader.price('absente')).toThrow(/absente/);
    expect(() => reader.price('toString')).toThrow(GridKeyError);
    expect(() => reader.price('taux')).toThrow(GridKeyError);
    expect(() => reader.percent('simple')).toThrow(GridKeyError);
    expect(() => createGridReader({ nan: { ...grid['simple']!, value: Number.NaN } }).price('nan')).toThrow(GridKeyError);
    expect(reader.usedKeys()).toEqual(['simple', 'fourchette', 'taux', 'zero']);
    expect(reader.uncalibratedKeys()).toEqual(['simple', 'fourchette', 'zero']);
    expect(reader.zeroValuedKeys()).toEqual(['zero']);
    expect(reader.areCalibrated(['taux'])).toBe(true);
    expect(reader.areCalibrated(['taux', 'simple'])).toBe(false);
  });
});

describe('TVA et régions', () => {
  it('résout une règle avec condition, sinon et surcharge', () => {
    const { template } = pergola;
    expect(resolveVat(template, {}, 'pergola-avancee-de-toit', { logementPlus2Ans: true })).toMatchObject({ rate: 0.1, conditionMet: true, overridden: false });
    expect(resolveVat(template, {}, 'pergola-avancee-de-toit', { logementPlus2Ans: false })).toMatchObject({ rate: 0.2, conditionMet: false, missingFields: [] });
    expect(resolveVat(template, {}, 'pergola-avancee-de-toit', {})).toMatchObject({ rate: 0.2, missingFields: ['logementPlus2Ans'] });
    expect(() => resolveVat(template, {}, 'inconnue', {})).toThrow(/inconnue/);
    const noCondition = { ...template, vatRules: [{ id: 'fixe', label: 'Taux fixe', rate: 0.2 as const, source: { label: 'Test', date: '2026-01-01' } }] };
    expect(resolveVat(noCondition, { vatOverrides: [{ ruleId: 'fixe', rate: 0.055, note: 'Test' }] }, 'fixe', {})).toMatchObject({ rate: 0.055, conditionMet: null, overridden: true, overrideNote: 'Test' });
    const noOtherwise = { ...template, vatRules: [{ ...template.vatRules[0]!, otherwise: undefined }] };
    expect(resolveVat(noOtherwise, {}, 'pergola-avancee-de-toit', { logementPlus2Ans: false }).rate).toBe(0.2);
  });

  it('tire le département du code postal (Corse, outre-mer)', () => {
    expect(departmentFromPostcode('69003')).toBe('69');
    expect(departmentFromPostcode('01000')).toBe('01');
    expect(departmentFromPostcode('20000')).toBe('2A');
    expect(departmentFromPostcode('20137')).toBe('2A');
    expect(departmentFromPostcode('20200')).toBe('2B');
    expect(departmentFromPostcode('20600')).toBe('2B');
    expect(departmentFromPostcode('20900')).toBeNull();
    expect(departmentFromPostcode('97110')).toBe('971');
    expect(departmentFromPostcode('97600')).toBe('976');
    expect(departmentFromPostcode('97700')).toBeNull();
    expect(departmentFromPostcode('98000')).toBeNull();
    expect(departmentFromPostcode('00100')).toBeNull();
    expect(departmentFromPostcode('6900')).toBeNull();
    expect(departmentFromPostcode(69003)).toBeNull();
    expect(departmentFromPostcode('<b>690')).toBeNull();
    expect(['01', '95', '2A', '2B', '974'].every(isDepartmentCode)).toBe(true);
    expect(['20', '96', '00', '1', '977', 'AB'].some(isDepartmentCode)).toBe(false);
    expect(isIleDeFrance('92')).toBe(true);
    expect(isIleDeFrance('69')).toBe(false);
    expect(isIleDeFrance(null)).toBe(false);
  });

  it('résout coefficient, taux horaire et zone desservie', () => {
    const regions = { mode: 'department' as const, coefficients: { '75': 1.24 }, serviceArea: ['75', '92'], outOfArea: 'flag-lead' as const };
    expect(resolveRegion(regions, '75011')).toMatchObject({ department: '75', coefficient: 1.24, hourlyRate: null, inServiceArea: true, usesDefault: false });
    expect(resolveRegion(regions, '69003')).toMatchObject({ coefficient: 1, inServiceArea: false, usesDefault: true });
    expect(resolveRegion(regions, undefined)).toMatchObject({ postcode: null, department: null, inServiceArea: null, coefficient: 1 });
    expect(resolveRegion({ ...regions, serviceArea: [] }, '69003').inServiceArea).toBe(true);
    expect(resolveRegion({ ...regions, mode: 'hourly-rate', coefficients: { '75': 56 } }, '75011')).toMatchObject({ coefficient: 1, hourlyRate: 56 });
    expect(resolveRegion({ ...regions, coefficients: { '75': 0 } }, '75011').coefficient).toBe(1);
  });
});

describe('urbanisme', () => {
  const badge = (input: Parameters<typeof assessUrbanism>[0]) => assessUrbanism(input).badge;

  it('applique les seuils de 5, 20 et 40 m²', () => {
    expect(badge({ footprint: 5 })).toBe('aucune-formalite');
    expect(badge({ footprint: 5.01 })).toBe('dp');
    expect(badge({ footprint: 20 })).toBe('dp');
    expect(badge({ footprint: 20.01 })).toBe('pc');
    expect(badge({ footprint: 40, zoneU: true, attached: true })).toBe('dp');
    expect(badge({ footprint: 40.01, zoneU: true, attached: true })).toBe('pc');
  });

  it('tient compte de la zone U, du secteur protégé et du seuil architecte', () => {
    expect(badge({ footprint: 30, zoneU: true, attached: true })).toBe('dp');
    expect(badge({ footprint: 30, zoneU: true, attached: false })).toBe('pc');
    expect(badge({ footprint: 30, zoneU: false, attached: true })).toBe('pc');
    expect(badge({ footprint: 30, zoneU: null, attached: true })).toBe('pc');
    expect(plain(assessUrbanism({ footprint: 30, zoneU: null, attached: true }).text)).toContain('Une déclaration préalable peut suffire');
    expect(badge({ footprint: 3, protectedSector: true })).toBe('dp');
    expect(badge({ footprint: 30, zoneU: true, attached: true, totalFloorAreaAfter: 150 })).toBe('dp');
    expect(badge({ footprint: 30, zoneU: true, attached: true, totalFloorAreaAfter: 151 })).toBe('architecte');
    expect(badge({ footprint: 45, totalFloorAreaAfter: 200 })).toBe('architecte');
    // Une DP ne déclenche pas l'architecte, même au-delà de 150 m² au total.
    expect(assessUrbanism({ footprint: 15, totalFloorAreaAfter: 200 })).toMatchObject({ formality: 'dp', architectRequired: false });
    for (const footprint of [3, 15, 30, 45]) {
      const result = assessUrbanism({ footprint, totalFloorAreaAfter: 200 });
      expect(plain(result.title)).toMatch(/, à confirmer auprès de votre mairie \(PLU\)$/);
      expect(plain(result.text)).toContain('à confirmer auprès de votre mairie (PLU)');
    }
  });
});

describe("taxe d'aménagement 2026", () => {
  const rates = { communalRate: 0.05, departmentalRate: 0.025 };

  it('calcule surface × valeur × (taux communal + départemental)', () => {
    expect(computeTaxeAmenagement({ surface: 20, kind: 'construction', ileDeFrance: false, ...rates }).amount).toBe(1338);
    expect(computeTaxeAmenagement({ surface: 20, kind: 'construction', ileDeFrance: true, ...rates })).toMatchObject({ amount: 1517, unitValue: 1011 });
    expect(computeTaxeAmenagement({ surface: 32, kind: 'piscine', ileDeFrance: true, ...rates })).toMatchObject({ amount: 602, unitValue: 251, abatedSurface: 0 });
    expect(TAXE_AMENAGEMENT_2026).toMatchObject({ valueOutsideIdf: 892, valueIdf: 1011, poolValue: 251 });
  });

  it("applique l'abattement de 50 % sur les 100 premiers m² d'une résidence principale", () => {
    const full = computeTaxeAmenagement({ surface: 20, kind: 'construction', ileDeFrance: false, ...rates, primaryResidence: true });
    expect(full).toMatchObject({ amount: 669, abatedSurface: 20 });
    // 90 m² existants : seuls 10 m² restent sous le plafond de 100 m².
    const partial = computeTaxeAmenagement({ surface: 20, kind: 'construction', ileDeFrance: false, ...rates, primaryResidence: true, existingSurface: 90 });
    expect(partial).toMatchObject({ abatedSurface: 10, amount: Math.round(15 * 892 * 0.075) });
    const none = computeTaxeAmenagement({ surface: 20, kind: 'construction', ileDeFrance: false, ...rates, primaryResidence: true, existingSurface: 120, ratesAreDefaults: true });
    expect(none).toMatchObject({ abatedSurface: 0, amount: 1338 });
    expect(none.assumptions.some((text) => plain(text).includes('Taux par défaut, à confirmer'))).toBe(true);
    expect(computeTaxeAmenagement({ surface: 10, kind: 'construction', ileDeFrance: false, ...rates, values: { outsideIdf: 900, year: 2027 } })).toMatchObject({ amount: 675, year: 2027 });
  });
});

describe('arrondis, formats et couleurs', () => {
  it('arrondit au centime et à la centaine', () => {
    expect(roundCents(1.005)).toBe(1.01);
    expect(roundCents(10181.78)).toBe(10181.78);
    expect(roundCents(0.1 + 0.2)).toBe(0.3);
    expect(roundToHundred(11892.96)).toBe(11900);
    expect(roundToHundred(11849.99)).toBe(11800);
    expect(roundToHundred(11850)).toBe(11900);
    expect(computeRange(0)).toMatchObject({ lowTTC: 0, centralTTC: 0, highTTC: 0 });
    expect(computeRange(30)).toMatchObject({ lowTTC: 0, centralTTC: 100, highTTC: 100 });
    expect(computeRange(10000, { low: -0.05, high: 0.15 })).toMatchObject({ lowTTC: 9500, centralTTC: 10000, highTTC: 11500 });
  });

  it('formate en français', () => {
    expect(formatEuro(11900)).toBe('11 900 €');
    expect(formatEuro(1234.5, { decimals: 2 })).toBe('1 234,50 €');
    expect(formatArea(14)).toBe('14 m²');
    expect(formatArea(17.56)).toBe('17,6 m²');
    expect(formatPercent(0.1)).toBe('10 %');
    expect(formatPercent(0.055)).toBe('5,5 %');
    expect(formatDateFr('2026-12-10')).toBe('10/12/2026');
    expect(formatDateFr(new Date(2026, 0, 5))).toBe('05/01/2026');
    expect(formatDateFr('pas une date')).toBe('pas une date');
    expect(isValidISODate('2026-02-30')).toBe(false);
    expect(isValidISODate('2026-12-10')).toBe(true);
    expect(isValidISODate(20261210)).toBe(false);
    expect(resolveToday('2027-01-01')).toBe('2027-01-01');
    expect(resolveToday(new Date(2026, 11, 10))).toBe('2026-12-10');
    expect(resolveToday()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(typo('Prix : 10 € ; « oui » ? Non ! 14 m² et 3 jours')).toBe('Prix : 10 € ; « oui » ? Non ! 14 m² et 3 jours');
  });

  it('ne laisse aucune espace ordinaire avant une ponctuation haute dans les chaînes', () => {
    const offenders: string[] = [];
    const visit = (node: unknown, path: string): void => {
      if (typeof node === 'string') {
        if (/ [;:!?»€%]|« /.test(node)) offenders.push(`${path} = ${node}`);
      } else if (typeof node === 'function') {
        // Arguments génériques : une fonction qui attend d'autres types est vérifiée par les tests de métier.
        let sample: unknown;
        try {
          sample = (node as (...args: unknown[]) => unknown)(3, 'x', 0.1, 4);
        } catch {
          sample = undefined;
        }
        if (typeof sample === 'string') visit(sample, path);
      } else if (node && typeof node === 'object') {
        for (const [key, value] of Object.entries(node)) {
          // Ces fonctions attendent des listes : elles sont vérifiées par les tests de métier.
          if (['unpriced', 'uncalibrated', 'zeroValued', 'closureDetail', 'structureDetail', 'unpricedLine'].includes(key)) continue;
          visit(value, `${path}.${key}`);
        }
      }
    };
    visit(fr, 'fr');
    expect(offenders).toEqual([]);
  });

  it('donne des teintes RAL approximatives avec leur mention', () => {
    expect(RAL_NOTICE).toBe('Rendu indicatif des couleurs');
    for (const id of ['ral-7016', 'ral-9016', 'ral-9005', 'ral-1015', 'imitation-bois', 'autre-ral']) {
      expect(RAL_COLORS[id]?.hex).toMatch(/^#[0-9A-F]{6}$/);
    }
    expect(ralHex('ral-7016')).toBe('#383E42');
    expect(findRalColor('RAL 9005')?.id).toBe('ral-9005');
    expect(findRalColor('1234')).toBeNull();
    expect(findRalColor('fuchsia')).toBeNull();
    expect(ralHex('fuchsia', '#000000')).toBe('#000000');
    // Tous les RAL proposés par les templates ont une teinte.
    for (const option of pergola.template.fields['ral']?.options ?? []) expect(findRalColor(option.id)).not.toBeNull();
  });
});
