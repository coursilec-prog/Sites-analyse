import type { TradeId } from '@e3d/core';

/** What the company sells, as written in an email (« un estimateur de … »). */
export const TRADE_LABELS: Readonly<Record<TradeId, string>> = {
  pergola: 'pergolas',
  carport: 'carports',
  veranda: 'vérandas',
  cloture: 'clôtures et portails',
  terrasse: 'terrasses',
  piscine: 'piscines',
  extension: 'extensions de maison',
  toiture: 'travaux de toiture',
  menuiseries: 'menuiseries extérieures',
  cuisine: 'cuisines',
  'salle-de-bain': 'salles de bain',
  pac: 'pompes à chaleur',
  climatisation: 'climatisation',
  photovoltaique: 'installations photovoltaïques',
  immobilier: 'estimation immobilière',
};

const ACRONYMS = new Set(['SARL', 'SAS', 'SASU', 'EURL', 'SA', 'SCI', 'SNC', 'EI', 'EIRL', 'RGE', 'PVC', 'BTP']);
const SMALL = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'et', 'en', 'au', 'aux', 'sur', 'sous']);

/** Registry names are in capitals: « ALU FICTIF LYONNAIS » becomes « Alu Fictif Lyonnais ». */
export function displayName(name: string): string {
  const trimmed = name.trim().replace(/\s+/g, ' ');
  if (trimmed !== trimmed.toUpperCase()) return trimmed;
  return trimmed
    .split(' ')
    .map((word, index) => {
      if (ACRONYMS.has(word)) return word;
      const lower = word.toLowerCase();
      if (index > 0 && SMALL.has(lower)) return lower;
      return lower.replace(/(^|[-'’])(\p{L})/gu, (_, sep: string, letter: string) => sep + letter.toUpperCase()).replace(/^([dl])['’](\p{L})/iu, (_, a: string, b: string) => `${a.toLowerCase()}’${b.toUpperCase()}`);
    })
    .join(' ');
}
