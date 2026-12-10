// banned-claims: ignore-file
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadPatterns, normalize, scanText } from './banned-claims.mjs';

const patterns = loadPatterns(readFileSync(fileURLToPath(new URL('./banned-claims.txt', import.meta.url)), 'utf8'));
const labels = (text) => scanText(text, patterns).map((h) => h.label);

describe('banned-claims', () => {
  it('normalise espaces insécables, apostrophes et entités', () => {
    expect(normalize('9 700 € d’aides&nbsp;moyennes')).toBe("9 700 € d'aides moyennes");
  });

  it('repère la fausse preuve sociale et les allégations', () => {
    expect(labels('<b>217 installateurs actifs</b>')).toContain('217 installateurs actifs');
    expect(labels('Noté 4,9/5 sur 200+ avis')).not.toHaveLength(0);
    expect(labels('serveurs certifiés ISO 27001')).toContain('ISO 27001');
    expect(labels('Conçu par DIGIFLOWX')).toContain('Digiflowx');
    expect(labels('9 700 € d’aides moyennes')).not.toHaveLength(0);
    expect(labels('financement à 5,9 %')).not.toHaveLength(0);
  });

  it('repère les anciennes grilles de prix', () => {
    for (const s of ['970 €', '97 €/mois', 'dès 49 €', '49 €/mois', '590 €', '1 490 €', '1 490 €']) {
      expect(labels(`Offre à ${s}`), s).not.toHaveLength(0);
    }
  });

  it('laisse passer le prix en vigueur et les montants voisins', () => {
    for (const s of ['945 € HT, paiement unique', '1 970 € TTC', '2 590 €', 'TVA à 5,5 %', '15,9 %', 'Next Configurator 499 €/mois', '4 970 €']) {
      expect(labels(s), s).toHaveLength(0);
    }
  });

  it('donne le numéro de ligne', () => {
    expect(scanText('ok\nok\nPremier mois offert', patterns)[0]?.line).toBe(3);
  });

  it('respecte le pragma ignore-file', () => {
    expect(scanText('// banned-claims: ignore-file\nPremier mois offert', patterns)).toHaveLength(0);
  });
});
