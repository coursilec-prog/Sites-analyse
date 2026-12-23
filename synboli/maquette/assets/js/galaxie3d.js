/* Synboli, la base de polymères en galaxie : une bille par polymère, rangée par famille le long de trois bras en spirale
   Aucune donnée réelle, tout est tiré au sort avec une graine fixe : la galaxie est la même à chaque visite et la page le dit
     construire(n, poussiere) rend { n, total, x, y, z, r, famille, proprietes, voisines, grain }
       n billes de la base, puis la poussière lointaine
       x, y, z      le disque est dans le plan xz, rayon RAYON, l'épaisseur selon y
       proprietes   3 par bille, de 0 à 1 : module de traction, transition vitreuse, conductivité ionique */
import { alea, borne } from './socle3d.js';

export const RAYON = 6;
const TAU = Math.PI * 2, BRAS = 3, ENROULE = 2.15, COEUR = .95;

/* les sept familles, dans l'ordre des étiquettes de la page : teinte de la charte, part de la base, propriétés moyennes */
export const FAMILLES = [
  { ton: 'acier', part: .25, moyenne: [.62, .60, .20] },      /* acryliques */
  { ton: 'vert', part: .13, moyenne: [.36, .30, .55] },       /* polymères fluorés */
  { ton: 'nuit', part: .16, moyenne: [.76, .68, .12] },       /* styréniques */
  { ton: 'cuivre', part: .13, moyenne: [.24, .28, .34] },     /* polyuréthanes */
  { ton: 'sable', part: .15, moyenne: [.58, .52, .22] },      /* polyesters */
  { ton: 'grisClair', part: .12, moyenne: [.70, .56, .26] },  /* polyamides */
  { ton: 'carmin', part: .06, moyenne: [.10, .10, .60] }      /* silicones */
];
/* famille dominante le long de chaque bras, du coeur vers le bord */
const LONG = [[0, 4, 0, 3], [2, 5, 1, 2], [4, 0, 6, 1]];

export const angleBras = (b, r) => b * TAU / BRAS + ENROULE * Math.log(Math.max(r, .3) / COEUR);

export function construire(n, poussiere) {
  const h = alea(20260917), total = n + poussiere;
  const gauss = () => { let u = 0; while (!u) u = h(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * h()); };
  const x = new Float32Array(total), y = new Float32Array(total), z = new Float32Array(total), r = new Float32Array(total), grain = new Float32Array(total);
  const famille = new Uint8Array(total), proprietes = new Float32Array(total * 3);

  for (let i = 0; i < total; i++) {
    const loin = i >= n, bras = Math.floor(h() * BRAS), coeur = !loin && h() < .2; let q, a, e, ecart = 0;
    grain[i] = h();
    if (coeur) { q = Math.abs(gauss()) * COEUR * .82; a = h() * TAU; e = gauss() * .5 * Math.exp(-q * .55); ecart = q * .5; }
    else {
      /* le bras : une épine serrée, des bords qui s'éparpillent, un bout qui se défait */
      q = COEUR * .5 + (RAYON * 1.04 - COEUR * .5) * Math.pow(h(), loin ? .7 : 1.02);
      const bout = borne((q / RAYON - .55) / .5), serre = !loin && h() > .36 + .4 * bout;
      ecart = Math.abs(gauss()); const large = loin ? 1.05 : serre ? .2 + .06 * q : .55 + .1 * q;
      a = angleBras(bras, q) + (h() < .5 ? -1 : 1) * ecart * large / Math.max(q, .8);
      e = gauss() * (loin ? .55 : serre ? .16 : .3) * (1.2 - .5 * q / RAYON); ecart = serre ? ecart * .35 : .6 + ecart * .5; ecart += bout * .7;
      if (loin && h() < .3) { a = h() * TAU; q *= 1.12; }
    }
    x[i] = Math.cos(a) * q; z[i] = Math.sin(a) * q; y[i] = e;
    /* beaucoup de petites, quelques grosses ; les grosses tiennent l'épine des bras */
    const u = h();
    r[i] = loin ? .016 + .036 * h() * h() : borne(.064 * Math.pow(1 - u * .99, -.44) * (1.12 - .42 * Math.min(ecart, 1.6)), .032, coeur ? .27 : .4);
    const t = borne((q / RAYON - .06) / .94) * 3.999 + gauss() * .34, f = LONG[bras][borne(Math.floor(t), 0, 3)];
    let g = f; if (coeur || h() < .27) { let s = h(); g = 0; while (g < 6 && (s -= FAMILLES[g].part) > 0) g++; }
    famille[i] = g;
    const m = FAMILLES[g].moyenne, tendance = gauss() * .1;
    proprietes[i * 3] = borne(m[0] + tendance + gauss() * .13); proprietes[i * 3 + 1] = borne(m[1] + tendance + gauss() * .12); proprietes[i * 3 + 2] = borne(m[2] - tendance * .6 + gauss() * .15);
  }

  /* les billes se tassent : chaque paire qui se recouvre s'écarte jusqu'au contact */
  const pas = .82, cle = (a, b, c) => ((a * 73856093) ^ (b * 19349663) ^ (c * 83492791)) & 4095;
  const tete = new Int32Array(4096), suite = new Int32Array(n), cases = [-1, 0, 1];
  const ranger = () => { tete.fill(-1); for (let i = 0; i < n; i++) { const k = cle(Math.floor(x[i] / pas), Math.floor(y[i] / pas), Math.floor(z[i] / pas)); suite[i] = tete[k]; tete[k] = i; } };
  for (let tour = 0; tour < 26; tour++) {
    ranger();
    for (let i = 0; i < n; i++) {
      const cx = Math.floor(x[i] / pas), cy = Math.floor(y[i] / pas), cz = Math.floor(z[i] / pas);
      for (const a of cases) for (const b of cases) for (const c of cases) for (let j = tete[cle(cx + a, cy + b, cz + c)]; j >= 0; j = suite[j]) {
        if (j <= i) continue;
        const dx = x[j] - x[i], dy = y[j] - y[i], dz = z[j] - z[i], d2 = dx * dx + dy * dy + dz * dz, s = (r[i] + r[j]) * 1.015;
        if (d2 >= s * s || d2 < 1e-9) continue;
        const d = Math.sqrt(d2), k = (s - d) / d * .5, mi = r[i] ** 3, mj = r[j] ** 3, pi = 2 * mj / (mi + mj), pj = 2 - pi;
        x[i] -= dx * k * pi; y[i] -= dy * k * pi; z[i] -= dz * k * pi; x[j] += dx * k * pj; y[j] += dy * k * pj; z[j] += dz * k * pj;
      }
    }
    if (tour < 18) for (let i = 0; i < n; i++) y[i] *= .985;
  }

  /* les six voisines qui font le plus d'ombre */
  ranger();
  const voisines = new Int16Array(n * 6).fill(-1), poids = new Float32Array(6);
  for (let i = 0; i < n; i++) {
    poids.fill(0); const cx = Math.floor(x[i] / pas), cy = Math.floor(y[i] / pas), cz = Math.floor(z[i] / pas), vues = new Set();
    for (const a of cases) for (const b of cases) for (const c of cases) { const k = cle(cx + a, cy + b, cz + c); if (vues.has(k)) continue; vues.add(k);
      for (let j = tete[k]; j >= 0; j = suite[j]) {
        if (j === i) continue; const d = Math.max(Math.hypot(x[j] - x[i], y[j] - y[i], z[j] - z[i]) - r[i], .02), p = r[j] * r[j] / (d * d);
        if (p < .02) continue; let m = 0; for (let q = 1; q < 6; q++) if (poids[q] < poids[m]) m = q;
        if (p > poids[m]) { poids[m] = p; voisines[i * 6 + m] = j; }
      } }
  }
  return { n, total, x, y, z, r, famille, proprietes, voisines, grain };
}
