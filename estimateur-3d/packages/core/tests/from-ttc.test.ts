import { describe, expect, it } from 'vitest';
import { fromTTC, SOURCES } from '../scripts/templates/shared';
import { centralValue, entryBounds } from '../src/grid';
import { roundCents } from '../src/money';

/** TTC d'une ligne de quantité 1 telle que le moteur la calcule : HT au centime, puis TVA au centime. */
function lineTTC(ht: number, rate: number): number {
  const totalHT = roundCents(ht);
  return roundCents(totalHT + roundCents(totalHT * rate));
}

describe('fromTTC : prix de marché TTC convertis en HT', () => {
  it('une fourchette TTC ronde ressort ronde en son milieu : 500–1 500 € TTC → 1 000 € TTC, pas 1 000,01 €', () => {
    const entry = fromTTC([500, 1500], 0.2, '€', SOURCES.brief, 'repère');
    // Au centime, les bornes 416,67 et 1 250 auraient pour milieu 833,335, lu 833,34 € HT, soit 1 000,01 € TTC.
    expect(entry.value).toEqual([416.667, 1250]);
    expect(roundCents(centralValue(entry))).toBe(833.33);
    expect(lineTTC(centralValue(entry), 0.2)).toBe(1000);
    // Chaque borne garde son centime et son montant TTC d'origine.
    expect(entryBounds(entry).map((bound) => lineTTC(bound, 0.2))).toEqual([500, 1500]);
    // Même chose ramené au m² : 1 500–3 000 € TTC pour 32 m², milieu 58,59 € HT/m² (et non 58,60).
    const perM2 = fromTTC([1500, 3000], 0.2, '€/m²', SOURCES.brief, 'repère', 32);
    expect(perM2.value).toEqual([39.063, 78.125]);
    expect(roundCents(centralValue(perM2))).toBe(58.59);
  });

  it('les autres entrées restent au centime, inchangées', () => {
    expect(fromTTC([400, 800], 0.2, '€', SOURCES.brief, 'repère').value).toEqual([333.33, 666.67]);
    expect(fromTTC([1500, 4500], 0.2, '€', SOURCES.brief, 'repère').value).toEqual([1250, 3750]);
    expect(fromTTC(650, 0.1, '€', SOURCES.brief, 'repère').value).toBe(590.91);
  });
});
