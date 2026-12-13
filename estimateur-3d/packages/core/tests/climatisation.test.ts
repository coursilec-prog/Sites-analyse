import { describe, expect, it } from 'vitest';
import {
  climatisationModule,
  climOutdoorGroups,
  computeEstimate,
  climRoomPowerKw,
  climRooms,
  climUnitSize,
  decodeShareState,
  encodeShareState,
  getField,
  validateField,
} from '../src/index';
import type { AidEstimate, AidTable, ClientConfig, Estimate, EstimatorInput } from '../src/index';
import { fixture, lineOf, noticeOf, plain } from './helpers';

const clim = fixture('climatisation');

/** Maison à Lyon (H1c) de plus de 2 ans, unités murales standard, unité extérieure au sol à 5 m. */
const BASE: EstimatorInput = {
  besoin: 'reversible',
  logement: 'maison',
  logementPlus2Ans: true,
  pieces: [{ name: 'Séjour', area: 25 }],
  typeUnite: 'mural',
  gamme: 'standard',
  emplacementExterieur: 'sol',
  distanceLiaisons: 5,
  finition: 'goulotte',
  cp: '69003',
  delai: '3-6-mois',
};

const TRIO = [
  { name: 'Séjour', area: 30 },
  { name: 'Chambre 1', area: 12 },
  { name: 'Chambre 2', area: 11 },
];

function estimate(patch: EstimatorInput = {}, client?: (config: ClientConfig) => ClientConfig): Estimate {
  return clim.estimate({ ...BASE, ...patch }, client);
}

function cee(result: Estimate): AidEstimate {
  const found = result.energy?.aids.find((candidate) => candidate.id === 'cee-bar-th-129');
  if (!found) throw new Error('prime CEE absente');
  return found;
}

const rooms = (...areas: number[]) => areas.map((area, index) => ({ name: `Pièce ${index + 1}`, area }));

describe('climatisation : module', () => {
  it('est enregistré avec ses règles de TVA et ses clés de grille', () => {
    expect(climatisationModule.requiredVatRules).toEqual(['clim-materiel', 'clim-pose']);
    for (const key of climatisationModule.requiredGridKeys) expect(clim.template.defaultGrid[key], key).toBeDefined();
  });
});

describe('climatisation : dimensionnement', () => {
  it('suit le repère surface × 2,5 m × 45 W par m³ (exemple de la source : 40 m², 4 500 W)', () => {
    expect(climRoomPowerKw(40)).toBeCloseTo(4.5, 10);
    expect(climRoomPowerKw(25)).toBeCloseTo(2.8125, 10);
  });

  it("arrondit à la taille d'unité supérieure, 7 kW au plus", () => {
    expect([1.2, 2, 2.01, 2.5, 2.8125, 3.6, 5.01, 6.75, 9].map(climUnitSize)).toEqual([2, 2, 2.5, 2.5, 3.5, 5, 7, 7, 7]);
  });

  it('répartit les unités intérieures par unité extérieure de 4 postes au plus, au plus juste', () => {
    expect([0, 1, 2, 4, 5, 6, 7, 8, 9].map(climOutdoorGroups)).toEqual([[], [1], [2], [4], [3, 2], [3, 3], [4, 3], [4, 4], [3, 3, 3]]);
  });

  it('nettoie les pièces saisies : surface bornée, nom par défaut, lignes invalides ignorées', () => {
    const cleaned = climRooms([{ name: '  Grand   séjour ', area: 70 }, { name: '', area: 'x' }, null, { area: 3 }]);
    expect(cleaned.map(({ name, area, unitKw }) => ({ name, area, unitKw }))).toEqual([
      { name: 'Grand séjour', area: 60, unitKw: 7 },
      { name: 'Pièce 2', area: 5, unitKw: 2 },
      { name: 'Pièce 4', area: 5, unitKw: 2 },
    ]);
    expect(climRooms('salon')).toEqual([]);
  });

  it('donne la puissance totale à ±15 %, pièce par pièce, comme un ordre de grandeur à confirmer', () => {
    const sizing = estimate({ pieces: TRIO }).energy!.sizing!;
    // 30, 12 et 11 m² : 3,375 + 1,35 + 1,2375 = 5,9625 kW.
    expect(sizing).toMatchObject({ value: 6, low: 5, high: 7, unit: 'kW' });
    const text = plain(sizing.assumptions.join(' '));
    expect(text).toContain('Séjour, 30 m² : environ 3,4 kW, unité de 3,5 kW.');
    expect(text).toContain('Chambre 2, 11 m² : environ 1,2 kW, unité de 2 kW.');
    expect(text).toContain('Ordre de grandeur');
  });
});

describe('climatisation : estimations de contrôle (vérifiées à la main)', () => {
  it('monosplit mural de 25 m² à Lyon : 2 000 à 2 400 €', () => {
    // 25 m² × 2,5 × 45 W = 2,81 kW : unité de 3,5 kW, position puissance (3,5 − 2) / 5 = 0,3 ; gamme standard 0,2.
    // Matériel 750–1 500 € TTC à 20 % = 625–1 250 € HT, position 0,5 × 0,3 + 0,5 × 0,2 = 0,25 : 781,25 € HT.
    // Pose 800–1 500 € TTC à 10 % = 727,27–1 363,64 € HT, position 0,3 : 918,18 € HT.
    // Mise en service 100–200 € TTC à 10 % = 90,91–181,82 € HT, position 0,3 : 118,18 € HT.
    // TTC : 781,25 × 1,2 + 918,18 × 1,1 + 118,18 × 1,1 = 937,50 + 1 010,00 + 130,00 = 2 077,50 €.
    const result = estimate();
    expect(result.status).toBe('priced');
    expect(lineOf(result, 'monosplit')).toMatchObject({ unitPriceHT: 781.25, vatRate: 0.2 });
    expect(lineOf(result, 'pose')).toMatchObject({ unitPriceHT: 918.18, vatRate: 0.1 });
    expect(lineOf(result, 'mise-en-service')).toMatchObject({ unitPriceHT: 118.18, vatRate: 0.1 });
    expect(result.lines.reduce((sum, line) => sum + line.totalTTC, 0)).toBeCloseTo(2077.5, 1);
    // −5 % / +15 %, arrondis à la centaine : 1 973,63 → 2 000 ; 2 077,50 → 2 100 ; 2 389,13 → 2 400.
    expect(result.range).toMatchObject({ lowTTC: 2000, centralTTC: 2100, highTTC: 2400 });
    expect(plain(lineOf(result, 'monosplit').label)).toBe('Climatiseur monosplit mural réversible, unité de 3,5 kW (gamme standard)');
  });

  it('trisplit mural pour 53 m² en trois pièces : 4 900 à 5 900 €', () => {
    // Unités de 3,5, 2 et 2 kW ; une unité extérieure (trisplit), part (3 − 2) / 2 = 0,5.
    // Matériel multisplit 1 500–7 000 € TTC = 1 250–5 833,33 € HT, position 0,5 × 0,5 + 0,5 × 0,2 = 0,35 : 2 854,17 € HT.
    // Pose trisplit 1 300–1 900 € TTC = 1 181,82–1 727,27 € HT, position moyenne des puissances (0,3 + 0 + 0) / 3 = 0,1 : 1 236,37 € HT.
    // Mise en service multisplit 150–500 € TTC = 136,364–454,545 € HT, position 0,5 : 295,45 € HT.
    // TTC : 3 425,00 + 1 360,01 + 325,00 = 5 110,01 € ; −5 % : 4 854,51 → 4 900 ; +15 % : 5 876,51 → 5 900.
    const result = estimate({ pieces: TRIO });
    expect(result.status).toBe('priced');
    expect(lineOf(result, 'multisplit')).toMatchObject({ unitPriceHT: 2854.17, vatRate: 0.2 });
    expect(lineOf(result, 'pose')).toMatchObject({ unitPriceHT: 1236.37, vatRate: 0.1 });
    expect(lineOf(result, 'mise-en-service')).toMatchObject({ unitPriceHT: 295.45, vatRate: 0.1 });
    expect(result.range).toMatchObject({ lowTTC: 4900, centralTTC: 5100, highTTC: 5900 });
    expect(plain(lineOf(result, 'multisplit').label)).toBe(
      'Climatisation trisplit réversible : unité extérieure et 3 unités murales (3,5 kW + 2 kW + 2 kW, gamme standard)',
    );
  });

  it('cinq pièces : un trisplit et un bisplit, chacun avec sa pose et sa mise en service', () => {
    const result = estimate({ pieces: rooms(30, 12, 11, 14, 9) });
    expect(result.lines.map((line) => line.id)).toEqual([
      'multisplit-1',
      'pose-1',
      'mise-en-service-1',
      'multisplit-2',
      'pose-2',
      'mise-en-service-2',
    ]);
    expect(lineOf(result, 'pose-2').gridKeys).toEqual(['multisplit.pose.bisplit']);
    expect(result.derived['unites-exterieures']).toMatchObject({ value: 2 });
  });

  it('gainable : prix selon la surface desservie, faux plafond « sur devis » sans combles accessibles', () => {
    // 85 m² : position (85 − 30) / 170 = 0,3235 ; matériel 833,33–6 666,67 € HT : 2 720,59 € HT.
    const withAttic = estimate({ typeUnite: 'gainable', comblesAccessibles: true, pieces: rooms(45, 25, 15) });
    expect(withAttic.status).toBe('priced');
    expect(lineOf(withAttic, 'gainable').unitPriceHT).toBe(2720.59);
    expect(withAttic.derived.bouches).toMatchObject({ value: 3 });
    const noAttic = estimate({ typeUnite: 'gainable', comblesAccessibles: false, pieces: rooms(45, 25, 15) });
    expect(noAttic.status).toBe('partial');
    expect(lineOf(noAttic, 'faux-plafond').unitPriceHT).toBe(0);
    expect(noticeOf(noAttic, 'clim-faux-plafond')).toBeDefined();
  });
});

describe('climatisation : TVA', () => {
  it('matériel à 20 % (gros équipement exclu du taux de 10 %), pose à 10 % dans un logement de plus de 2 ans', () => {
    const result = estimate();
    expect(result.lines.filter((line) => line.category === 'supply').every((line) => line.vatRate === 0.2)).toBe(true);
    expect(result.lines.filter((line) => line.category === 'labor').every((line) => line.vatRate === 0.1)).toBe(true);
  });

  it('pose à 20 % dans un logement de moins de 2 ans ; jamais 5,5 % sans les conditions du modèle', () => {
    const result = estimate({ logementPlus2Ans: false });
    expect(result.lines.every((line) => line.vatRate === 0.2)).toBe(true);
    expect([estimate(), estimate({ pieces: TRIO })].flatMap((r) => r.lines).some((line) => line.vatRate === 0.055)).toBe(false);
  });

  it('affiche les conditions du taux de 5,5 %, et son exclusion pour un appareil qui rafraîchit seulement', () => {
    const reversible = plain(noticeOf(estimate(), 'clim-tva')!.text);
    expect(reversible).toContain('5,5 %');
    expect(reversible).toContain('12 kW au plus');
    expect(reversible).toContain('A+ en multisplit ou A++ en monosplit');
    expect(reversible).not.toContain('au-delà de 12 kW');
    expect(plain(noticeOf(estimate({ besoin: 'rafraichir' }), 'clim-tva')!.text)).toContain("n’ouvre pas droit au taux de 5,5 %");
    // 4 × 40 m² sur une unité extérieure : 18 kW.
    expect(plain(noticeOf(estimate({ pieces: rooms(40, 40, 40, 40) }), 'clim-tva')!.text)).toContain('au-delà de 12 kW');
  });
});

describe('climatisation : postes « sur devis »', () => {
  it('cassette : aucun repère de prix, estimation « sur devis »', () => {
    const result = estimate({ typeUnite: 'cassette', pieces: TRIO });
    expect(result.status).toBe('quote-only');
    expect(lineOf(result, 'installation')).toMatchObject({ unitPriceHT: 0, gridKeys: ['cassette'] });
  });

  it('liaisons au-delà de 5 m, encastrement, toiture et consoles en multisplit : chiffrés par l’entreprise', () => {
    const result = estimate({ pieces: TRIO, distanceLiaisons: 12, finition: 'encastrees', emplacementExterieur: 'toit', typeUnite: 'console' });
    expect(result.status).toBe('partial');
    expect(lineOf(result, 'liaisons')).toMatchObject({ quantity: 21, unitPriceHT: 0, unit: 'ml' });
    expect(plain(lineOf(result, 'liaisons').label)).toBe('Liaisons frigorifiques au-delà de 5 m (7 m par unité, 3 unités)');
    expect(lineOf(result, 'encastrement').unitPriceHT).toBe(0);
    expect(lineOf(result, 'toiture')).toMatchObject({ quantity: 1, unitPriceHT: 0 });
    expect(lineOf(result, 'supplement-console')).toMatchObject({ quantity: 3, unitPriceHT: 0 });
    expect(estimate({ distanceLiaisons: 5 }).lines.some((line) => line.id === 'liaisons')).toBe(false);
  });

  it('outre-mer et plus de 8 pièces : prix et puissance à établir par l’entreprise', () => {
    const overseas = estimate({ cp: '97400' });
    expect(overseas.status).toBe('quote-only');
    expect(overseas.energy!.sizing).toBeNull();
    expect(plain(overseas.energy!.sizingNote!)).toContain('outre-mer');
    expect(noticeOf(overseas, 'clim-outre-mer')).toBeDefined();
    const nine = estimate({ pieces: rooms(10, 10, 10, 10, 10, 10, 10, 10, 10) });
    expect(nine.status).toBe('quote-only');
    expect(noticeOf(nine, 'clim-pieces')).toBeDefined();
  });
});

describe('climatisation : prime CEE et aides', () => {
  const table: AidTable = {
    id: 'cee-bar-th-129',
    label: 'Prime CEE de test',
    authority: 'Fournisseur de test',
    amounts: { H1: 600, H2: 500, H3: 400 },
    conditions: ['Barème de test.'],
    validFrom: '2026-01-01',
    validUntil: '2026-12-31',
    source: { label: 'Barème de test', date: '2026-11-02' },
  };
  const withTable = (config: ClientConfig): ClientConfig => ({ ...config, aids: [table] });

  it("sans barème de l'entreprise : non chiffrée, avec le repère daté de la source", () => {
    const aid = cee(estimate());
    expect(aid).toMatchObject({ status: 'not-computed', amount: null, scheduleDate: null });
    expect(plain(aid.text)).toContain('Repère Selectra du 23/07/2026 : de 300 à 900 € environ, à confirmer.');
    expect(aid.source?.date).toBe('2026-07-23');
    expect(estimate().energy!.aidsTotal).toBeNull();
    expect(estimate().energy!.netCost).toBeNull();
  });

  it("avec le barème de l'entreprise : montant de la zone climatique, daté", () => {
    const result = estimate({}, withTable);
    expect(cee(result)).toMatchObject({ status: 'estimated', amount: 600, scheduleDate: '2026-11-02' });
    expect(result.energy!.aidsScheduleDate).toBe('2026-11-02');
    expect(result.energy!.netCost!.low).toBe(result.range.lowTTC - 600);
    expect(cee(estimate({ cp: '13001' }, withTable)).amount).toBe(400);
    const expired = (config: ClientConfig): ClientConfig => ({ ...config, aids: [{ ...table, validUntil: '2026-12-01' }] });
    expect(cee(estimate({}, expired)).status).toBe('not-computed');
  });

  it('non éligible pour un appareil qui rafraîchit seulement ou un logement récent ; non chiffrée au-delà de 12 kW', () => {
    expect(cee(estimate({ besoin: 'rafraichir' }, withTable)).status).toBe('not-eligible');
    expect(cee(estimate({ logementPlus2Ans: false }, withTable)).status).toBe('not-eligible');
    const high = cee(estimate({ pieces: rooms(40, 40, 40, 40) }, withTable));
    expect(high).toMatchObject({ status: 'not-computed', amount: null });
    expect(plain(high.text)).toContain('12 kW');
    // 8 pièces de 40 m² : deux quadrisplits de 18 kW chacun.
    expect(cee(estimate({ pieces: rooms(40, 40, 40, 40, 40, 40, 40, 40) }, withTable)).status).toBe('not-computed');
    expect(cee(estimate({ cp: '97400' }, withTable)).status).toBe('not-computed');
  });

  it("sans prix de l'installation (cassette, aucune pièce), la prime n'est pas chiffrée : jamais « 0 € »", () => {
    for (const patch of [{ typeUnite: 'cassette' }, { pieces: [] }, { pieces: rooms(10, 10, 10, 10, 10, 10, 10, 10, 10) }]) {
      const result = estimate(patch, withTable);
      expect(result.status).toBe('quote-only');
      expect(cee(result)).toMatchObject({ status: 'not-computed', amount: null });
      expect(result.energy!.aidsTotal).toBeNull();
    }
    expect(plain(cee(estimate({ typeUnite: 'cassette' }, withTable)).text)).toContain("prix de l'installation");
  });

  it("rappelle que MaPrimeRénov' ne finance pas la climatisation", () => {
    expect(plain(estimate().energy!.aidNotes.join(' '))).toContain('MaPrimeRénov’ ne finance ni la climatisation ni les pompes à chaleur air/air.');
  });
});

describe('climatisation : saisie des pièces et avis', () => {
  const field = getField(clim.template, 'pieces');

  it('valide les surfaces de 5 à 60 m² et 8 pièces au plus', () => {
    expect(field).toMatchObject({ type: 'rooms', min: 5, max: 60, maxItems: 8 });
    expect(validateField(field, rooms(25, 12))).toBeNull();
    expect(plain(validateField(field, rooms(25, 61)) ?? '')).toBe('Indiquez pour chaque pièce une surface de 5 à 60 m².');
    expect(validateField(field, [{ name: 'Cellier', area: 4 }])).not.toBeNull();
    expect(validateField(field, [{ name: 'Sans surface' }])).not.toBeNull();
    expect(plain(validateField(field, rooms(9, 9, 9, 9, 9, 9, 9, 9, 9)) ?? '')).toBe('Indiquez au plus 8 pièces.');
    expect(validateField(field, [])).not.toBeNull();
  });

  it('délai saisonnier : pic de demande de mai à juillet', () => {
    expect(clim.template.outputs).toContain('lead-time');
    expect(plain(estimate().leadTime!.text)).toContain('Prévoir la pose avant le printemps');
    const june = computeEstimate(clim.template, clim.client, { ...BASE }, { today: '2026-06-15' });
    expect(plain(june.leadTime!.text)).toContain('de mai à juillet, période de forte demande, les délais');
  });

  it('copropriété, attestation de capacité, bruit, supports et entretien', () => {
    const result = estimate({ logement: 'appartement', emplacementExterieur: 'balcon' });
    for (const code of ['clim-copropriete', 'clim-urbanisme', 'clim-fluides', 'clim-bruit', 'clim-options', 'clim-entretien']) {
      expect(noticeOf(result, code), code).toBeDefined();
    }
    expect(noticeOf(estimate(), 'clim-copropriete')).toBeUndefined();
  });

  it('affiche puissance, unités intérieures et extérieures sur la vue', () => {
    const result = estimate({ pieces: TRIO });
    expect(Object.keys(result.derived).slice(0, 3)).toEqual(['puissance', 'unites-interieures', 'unites-exterieures']);
  });
});

describe('climatisation : lien de partage', () => {
  const forge = (state: Record<string, unknown>) =>
    Buffer.from(JSON.stringify({ v: 1, t: 'climatisation', s: state })).toString('base64url');
  const reason = (state: Record<string, unknown>) => {
    const decoded = decodeShareState(clim.template, forge(state), clim.client);
    return decoded.ok ? 'ok' : decoded.reason;
  };

  it('garde la surface des pièces, jamais leur nom : le destinataire retrouve le même prix', () => {
    const input = { ...BASE, pieces: [{ name: 'Chambre de Test', area: 30 }, { name: 'Bureau', area: 12 }] };
    const encoded = encodeShareState(clim.template, input, clim.client);
    const json = Buffer.from(encoded, 'base64url').toString('utf8');
    expect(json).toContain('"pieces":[{"area":30},{"area":12}]');
    for (const name of ['Chambre de Test', 'Bureau', 'name']) expect(json).not.toContain(name);
    const decoded = decodeShareState(clim.template, encoded, clim.client);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(decoded.input['pieces']).toEqual([{ area: 30 }, { area: 12 }]);
    const shared = computeEstimate(clim.template, clim.client, decoded.input, { today: '2026-12-10' });
    expect(shared.totals).toEqual(estimate({ pieces: input.pieces }).totals);
    expect(shared.range).toEqual(estimate({ pieces: input.pieces }).range);
  });

  it('rejette un nom, une clé de trop, une surface hors bornes ou plus de 8 pièces', () => {
    expect(reason({ pieces: [{ area: 20 }] })).toBe('ok');
    expect(reason({ pieces: [{ name: 'Salon', area: 20 }] })).toBe('invalid-value');
    expect(reason({ pieces: [{ area: 20, note: 'x' }] })).toBe('invalid-value');
    expect(reason({ pieces: [{ area: '20' }] })).toBe('invalid-value');
    expect(reason({ pieces: [{ area: 80 }] })).toBe('invalid-value');
    expect(reason({ pieces: Array.from({ length: 9 }, () => ({ area: 10 })) })).toBe('invalid-value');
    expect(reason({ pieces: 'Salon' })).toBe('invalid-value');
  });

  it("ne partage pas une liste de pièces sans nombre maximal de lignes", () => {
    const field = getField(clim.template, 'pieces');
    const { maxItems: _unbounded, ...open } = field;
    const template = { ...clim.template, fields: { ...clim.template.fields, pieces: open } };
    const json = Buffer.from(encodeShareState(template, BASE, clim.client), 'base64url').toString('utf8');
    expect(json).not.toContain('pieces');
  });
});
