/**
 * Teintes RAL : équivalents hexadécimaux approximatifs, pour le rendu à l'écran uniquement.
 * Un écran ne restitue pas une teinte RAL : afficher toujours `RAL_NOTICE` près d'un nuancier.
 */
import { fr } from './i18n/fr';

export interface RalColor {
  /** Id d'option du champ `ral` (ex. `ral-7016`, `imitation-bois`). */
  id: string;
  /** Code RAL à 4 chiffres, ou null pour une finition (imitation bois, autre RAL). */
  code: string | null;
  label: string;
  /** Hexadécimal approximatif #RRGGBB. */
  hex: string;
}

/** « Rendu indicatif des couleurs ». */
export const RAL_NOTICE: string = fr.ral.notice;

function ral(code: string, label: string, hex: string): RalColor {
  return { id: `ral-${code}`, code, label, hex };
}

const COLORS: RalColor[] = [
  // Teintes citées par le brief.
  ral('7016', 'Gris anthracite', '#383E42'),
  ral('9016', 'Blanc signalisation', '#F1F0EA'),
  ral('9005', 'Noir foncé', '#0E0E10'),
  ral('1015', 'Ivoire clair', '#E6D2B5'),
  // Quelques RAL courants en menuiserie et serrurerie.
  ral('1013', 'Blanc perlé', '#E3D9C6'),
  ral('3004', 'Rouge pourpre', '#6B1C23'),
  ral('5003', 'Bleu saphir', '#2A3756'),
  ral('6005', 'Vert mousse', '#114232'),
  ral('6009', 'Vert sapin', '#27352A'),
  ral('7021', 'Gris noir', '#2F3234'),
  ral('7022', 'Gris terre d\'ombre', '#4C4A44'),
  ral('7035', 'Gris clair', '#C5C7C4'),
  ral('7037', 'Gris poussière', '#7A7B7A'),
  ral('7039', 'Gris quartz', '#6B665E'),
  ral('8014', 'Brun sépia', '#4A3526'),
  ral('8019', 'Brun gris', '#3D3635'),
  ral('9006', 'Aluminium blanc', '#A1A1A0'),
  ral('9007', 'Aluminium gris', '#878581'),
  ral('9010', 'Blanc pur', '#F1ECE1'),
  // Finitions hors nuancier RAL.
  { id: 'imitation-bois', code: null, label: fr.ral.woodFinish, hex: '#9A6B3F' },
  { id: 'autre-ral', code: null, label: fr.ral.custom, hex: '#8A8D8F' },
];

/** Table indexée par id d'option. */
export const RAL_COLORS: Readonly<Record<string, RalColor>> = Object.fromEntries(COLORS.map((color) => [color.id, color]));

/** Couleur d'un id d'option (`ral-7016`) ou d'un code (`7016`, `RAL 7016`) ; null si inconnue. */
export function findRalColor(idOrCode: string): RalColor | null {
  const direct = RAL_COLORS[idOrCode];
  if (direct) return direct;
  const digits = /(\d{4})/.exec(idOrCode)?.[1];
  return digits ? (RAL_COLORS[`ral-${digits}`] ?? null) : null;
}

/** Hexadécimal approximatif, ou `fallback` si la teinte est inconnue. */
export function ralHex(idOrCode: string, fallback = '#8A8D8F'): string {
  return findRalColor(idOrCode)?.hex ?? fallback;
}
