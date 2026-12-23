/* Synboli, tirer une chaîne de billes hors de la galaxie

   On prend la bille sous le doigt et on tire : la file s'allonge par la queue, chaque voisine quitte son rang et s'y accroche.
   La file est une corde de masses (retard, poids, flexion). Lâchée, elle se tend puis s'enroule en hélice devant l'objectif

     const t = tirage3D({ b, n, V, rayons, familles, rendre(i), accrochee() });
     t.saisir(x, y), t.tirer(x, y), t.lacher(), t.dissoudre()   x, y en pixels de la toile
     t.montrer(x, y)            la même chose toute seule, depuis ce point
     t.poser(dt)                à chaque image, une fois les billes posées à leur rang
     t.phase                    'repos', 'tire', 'forme'
     t.sol                      hauteur où la chaîne se pose quand elle pend, en pixels de la toile
     t.cadre                    { x, y, l, h } : où se tient la chaîne finie, en pixels de la toile
     t.pris[i]                  vrai tant que la bille i n'est pas revenue à son rang

   Repère de la caméra partout ; V = { f, cx, cy } est la projection (pixels) */
import { borne, melange, lisse, vers } from './socle3d.js';

export const MAXI = 24;
const MINI = 5, LIEN = 1.4, OUVERT = 1.62, DEVANT = 6.4, TOUR = 5.6, doux = (x) => { x = borne(x); return x * x * x * (x * (x * 6 - 15) + 10); };

export function tirage3D({ b, n, V, rayons, familles, rendre, accrochee }) {
  const pos = b.pos, pris = new Uint8Array(b.n), qui = new Int16Array(MAXI), F = () => new Float32Array(MAXI);
  const x = F(), y = F(), z = F(), vx = F(), vy = F(), vz = F(), ax = F(), ay = F(), az = F(), k = F(), gros = F(), sx = F(), sy = F(), sz = F();
  /* billes sur le chemin du retour */
  const R = MAXI * 3, ri = new Int16Array(R).fill(-1), rk = new Float32Array(R), rx = new Float32Array(R), ry = new Float32Array(R), rz = new Float32Array(R), rr = new Float32Array(R);
  const t = { phase: 'repos', nb: 0, qui, pris, retours: 0, x: 0, y: 0, age: 0, tour: 0, seule: null, cadre: { x: 0, y: 0, l: 300, h: 200 }, rayonPx: 15, pas: 24, sol: 1e4, calme: false, k };
  let chemin = 0, ancreX = 0, ancreY = 0, rayon = 15, avantX = 0, avantY = 0, epaisse = 1;

  /* la voisine la plus proche d'un point de l'écran, de préférence grosse, devant, et d'une autre famille que la précédente */
  function chercher(px, py, famille) {
    let m = -1, mieux = 1e9;
    for (let i = 0; i < n; i++) {
      const j = i * 4, d = -pos[j + 2]; if (pris[i] || d < .6 || pos[j + 3] < .02 || b.ton[j + 3] < .9) continue;
      const u = V.f / d, e = Math.hypot(V.cx + pos[j] * u - px, V.cy - pos[j + 1] * u - py) - Math.min(rayons[i] * 260, 60) + d * 4 + (familles[i] === famille ? 26 : 0);
      if (e < mieux) { mieux = e; m = i; }
    }
    return m;
  }
  function accrocher(px, py) {
    const a = t.nb, i = chercher(px, py, a ? familles[qui[a - 1]] : -1); if (i < 0 || a >= MAXI) return false;
    const j = i * 4, d = -pos[j + 2], u = V.f / d; ancreX = V.cx + pos[j] * u; ancreY = V.cy - pos[j + 1] * u;
    qui[a] = i; pris[i] = 1; k[a] = 0; gros[a] = .78 + .5 * borne((rayons[i] - .06) / .2); vx[a] = vy[a] = vz[a] = 0;
    if (a) { /* elle s'accroche derrière la queue, du côté d'où elle vient */
      const ux = (ancreX - V.cx) / V.f * DEVANT - x[a - 1], uy = -(ancreY - V.cy) / V.f * DEVANT - y[a - 1], l = Math.hypot(ux, uy, .3) || 1, e = maillon(a);
      x[a] = x[a - 1] + ux / l * e; y[a] = y[a - 1] + uy / l * e; z[a] = z[a - 1] - .3 / l * e;
    } else { x[0] = (ancreX - V.cx) / V.f * DEVANT; y[0] = -(ancreY - V.cy) / V.f * DEVANT; z[0] = -DEVANT; }
    t.nb++; lier(); b.regler(i, 0, 1); accrochee(t.nb); return true;
  }
  const unite = () => DEVANT / V.f, maillon = (a) => (gros[a] + gros[a - 1]) * rayon * unite() * LIEN;
  function lier() { for (let a = 0; a < t.nb; a++) b.voisines(qui[a], [-1, 1, -2, 2, -6, 6].map((e) => (a + e >= 0 && a + e < t.nb ? qui[a + e] : -1))); b.voisinesChangees(); }

  /* une image de la corde : poids, frottement, puis les maillons reprennent leur longueur */
  function corde(dt) {
    const u = unite(), poids = 620 * u, f = Math.exp(-3.4 * dt), m = t.nb, tx = (t.x - V.cx) * u, ty = -(t.y - V.cy) * u, bas = -(t.sol - V.cy) * u;
    for (let a = 0; a < m; a++) {
      ax[a] = x[a]; ay[a] = y[a]; az[a] = z[a];
      vx[a] *= f; vy[a] = vy[a] * f - poids * dt; vz[a] *= f;
      if (a === m - 1 && m > 1 && m < MAXI) { vx[a] += ((ancreX - V.cx) * u - x[a]) * 30 * dt; vy[a] += (-(ancreY - V.cy) * u - y[a]) * 30 * dt; }
      vz[a] += (-DEVANT - .35 * Math.sin(a * .55) * lisse(0, 6, a) - z[a]) * 26 * dt;
      x[a] += vx[a] * dt; y[a] += vy[a] * dt; z[a] += vz[a] * dt;
    }
    x[0] = vers(ax[0], tx, 26, dt); y[0] = vers(ay[0], ty, 26, dt); z[0] = vers(az[0], -DEVANT + .25, 12, dt);
    for (let tour = 0; tour < 10; tour++) {
      for (let a = 1; a < m; a++) tenir(a - 1, a, maillon(a), a === 1 ? 0 : .5, .92, false);
      for (let a = 2; a < m; a++) tenir(a - 2, a, (maillon(a) + maillon(a - 1)) * .8, a === 2 ? 0 : .5, .5, true);
      if (tour % 3 === 0) for (let a = 3; a < m; a++) for (let c = 0; c < a - 2; c++) tenir(c, a, (gros[a] + gros[c]) * rayon * u, c ? .5 : 0, .6, true);
      for (let a = 1; a < m; a++) y[a] = Math.max(y[a], bas + gros[a] * rayon * u);
    }
    for (let a = 1; a < m; a++) { vx[a] = (x[a] - ax[a]) / dt; vy[a] = (y[a] - ay[a]) / dt; vz[a] = (z[a] - az[a]) / dt; }
  }
  function tenir(p, q, l, partage, force, loin) {
    let dx = x[q] - x[p], dy = y[q] - y[p], dz = z[q] - z[p]; const d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-4; if (loin && d >= l) return;
    const e = (d - l) / d * force; dx *= e; dy *= e; dz *= e; const w = 1 - partage;
    x[p] += dx * partage; y[p] += dy * partage; z[p] += dz * partage; x[q] -= dx * w; y[q] -= dy * w; z[q] -= dz * w;
  }

  /* la forme finale : une hélice sur un axe légèrement cintré, à la longueur exacte des maillons */
  function former() {
    const m = t.nb, moyen = 2 * OUVERT, montee = moyen * 1.45, r = Math.sqrt(Math.max(moyen * moyen - (montee / TOUR) ** 2, .1)) / (2 * Math.sin(Math.PI / TOUR));
    let s = 0, g = 0, h = 0, l = 0, e = 0;
    for (let a = 0; a < m; a++) { if (a) s += (gros[a] + gros[a - 1]) / 2; const o = s / TOUR * Math.PI * 2; sx[a] = s / TOUR * montee; sy[a] = Math.sin(o) * r; sz[a] = Math.cos(o) * r; }
    const milieu = sx[m - 1] / 2; for (let a = 0; a < m; a++) { sx[a] -= milieu; sy[a] -= sx[a] * sx[a] * .035; g += sx[a]; h += sy[a]; l += sz[a]; }
    for (let a = 0; a < m; a++) { sx[a] -= g / m; sy[a] -= h / m; sz[a] -= l / m; e = Math.max(e, Math.hypot(sx[a], sz[a]) + 1.2); h = Math.max(a ? h : 0, Math.abs(sy[a]) + 1.2); }
    epaisse = Math.min(t.cadre.l / 2 / (e * 1.12), t.cadre.h / 2 / (h * 1.12 + e * .3), t.rayonPx * 2.1);
  }
  function tenue(dt) {
    const u = unite(), m = t.nb, q = t.cadre, X = (q.x - V.cx) * u, Y = -(q.y - V.cy) * u, vol = doux((t.age - .16) / .95), droit = lisse(.45, 0, t.age);
    rayon = melange(t.rayonPx, epaisse, doux((t.age - .1) / .9));
    const an = (t.calme ? .4 : .2 + Math.sin(t.age * .5) * .75) + t.tour, ca = Math.cos(an), sa = Math.sin(an), pi = -.32, cp = Math.cos(pi), sp = Math.sin(pi), long = Math.min(q.l * .8, m * 2 * LIEN * rayon), e = rayon * u, raide = t.calme ? 400 : 95, frein = t.calme ? 40 : 12.5;
    for (let a = 0; a < m; a++) {
      const hx = sx[a] * ca + sz[a] * sa, hz = sz[a] * ca - sx[a] * sa, hy = sy[a], px = hx * cp - hy * sp, py = hx * sp + hy * cp;
      const lx = (a / Math.max(m - 1, 1) - .5) * -long * u, tx = X + melange(lx, px * e, vol), ty = Y + melange(lx * .16, py * e, vol), tz = -DEVANT + melange(0, hz * e, vol) + .5 * vol, f = raide * lisse(0, .3, t.age - a * .012) * (1 + droit);
      vx[a] += ((tx - x[a]) * f - vx[a] * frein) * dt; vy[a] += ((ty - y[a]) * f - vy[a] * frein) * dt; vz[a] += ((tz - z[a]) * f - vz[a] * frein) * dt;
      x[a] += vx[a] * dt; y[a] += vy[a] * dt; z[a] += vz[a] * dt;
    }
    for (let tour = 0; tour < 3; tour++) for (let a = 1; a < m; a++) for (let c = 0; c < a; c++) tenir(c, a, (gros[a] + gros[c]) * e * 1.02, .5, .6, true);
  }

  Object.assign(t, {
    saisir(px, py) { if (t.nb) t.dissoudre(); t.phase = 'tire'; t.x = avantX = px; t.y = avantY = py; t.age = 0; t.tour = 0; chemin = 0; rayon = t.rayonPx; accrocher(px, py); return t.nb > 0; },
    tirer(px, py) {
      if (t.phase !== 'tire') return; t.x = px; t.y = py; chemin += Math.hypot(px - avantX, py - avantY); avantX = px; avantY = py;
    },
    /* rend le nombre de billes de la chaîne, 0 si le geste était trop court */
    lacher() {
      if (t.phase !== 'tire') return 0; if (t.nb < 3) { t.dissoudre(); return 0; }
      while (t.nb < MINI && accrocher(ancreX, ancreY)); t.phase = 'forme'; t.age = 0; t.seule = null; former(); return t.nb;
    },
    dissoudre() {
      for (let a = 0; a < t.nb; a++) { let q = ri.indexOf(-1); if (q < 0) { q = a; pris[ri[q]] = 0; } const i = qui[a]; ri[q] = i; rk[q] = k[a] + a * .03; rx[q] = x[a]; ry[q] = y[a]; rz[q] = z[a]; rr[q] = gros[a] * rayon * unite(); rendre(i); }
      if (t.nb) b.voisinesChangees(); t.nb = 0; t.phase = 'repos'; t.seule = null;
    },
    montrer(px, py, largeur, hauteur, fini) { t.saisir(px, py); t.seule = { t: 0, x: px, y: py, l: largeur, h: hauteur, fini }; },
    former,
    poser(dt) {
      const u = unite();
      if (t.seule) { /* un doigt imaginaire : il sort du coeur, passe par dessus, s'arrête un instant et lâche */
        const s = t.seule; s.t = t.calme ? 2 : s.t + dt / 2.7; const e = doux(borne(s.t)), o = 3.7 - e * 4.1, r = lisse(0, .5, e);
        t.tirer(s.x + Math.cos(o) * r * s.l, s.y - Math.sin(o) * r * s.h);
        if (s.t >= 1.16 || t.calme) { const fini = s.fini; if (t.calme) while (t.nb < 14 && accrocher(ancreX, ancreY)); const nb = t.lacher(); if (fini) fini(nb); }
      }
      if (t.phase === 'tire') {
        t.age += dt; let vu = 0; const max = t.seule ? 14 : MAXI; while (t.nb < max && chemin > t.nb * t.pas * (t.seule ? 1.25 : 1) && vu++ < 2) if (!accrocher(ancreX, ancreY)) break;
        if (t.calme || dt > 0) { const e = t.calme ? 1 / 60 : Math.min(dt, .05) / 3; for (let a = t.calme ? 12 : 3; a; a--) corde(e); }
      } else if (t.phase === 'forme') {
        t.age += dt; if (t.calme) { t.age = 9; for (let a = 0; a < 80; a++) tenue(1 / 60); } else if (dt > 0) { const e = Math.min(dt, .05) / 2; tenue(e); tenue(e); }
      }
      for (let a = 0; a < t.nb; a++) {
        k[a] = t.calme ? 1 : Math.min(1, k[a] + dt / .5); const j = qui[a] * 4, e = doux(k[a]), arc = Math.sin(e * Math.PI) * .7;
        pos[j] = melange(pos[j], x[a], e); pos[j + 1] = melange(pos[j + 1], y[a], e); pos[j + 2] = melange(pos[j + 2], z[a], e) + arc; pos[j + 3] = melange(pos[j + 3], gros[a] * rayon * u, e);
      }
      t.retours = 0;
      for (let a = 0; a < R; a++) { const i = ri[a]; if (i < 0) continue;
        rk[a] = t.calme ? 0 : rk[a] - dt / 1.05; if (rk[a] <= 0) { ri[a] = -1; pris[i] = 0; b.regler(i, 1, 0); b.voisinesChangees(); continue; }
        t.retours++; const j = i * 4, e = doux(Math.min(rk[a], 1)); ry[a] -= dt * (1 - e) * .8;
        pos[j] = melange(pos[j], rx[a], e); pos[j + 1] = melange(pos[j + 1], ry[a], e); pos[j + 2] = melange(pos[j + 2], rz[a], e); pos[j + 3] = melange(pos[j + 3], rr[a], e); }
    },
    /* la page défile : la chaîne finie suit sa place, sans que le ressort ne traîne */
    suivre(dy) { const e = dy * unite(); for (let a = 0; a < t.nb; a++) y[a] += e; for (let a = 0; a < R; a++) ry[a] += e; },
    /* bâtonnets entre les billes accrochées */
    maillons(sticks) { for (let a = 1; a < t.nb; a++) { const e = lisse(.6, 1, Math.min(k[a], k[a - 1])); if (e > 0) sticks.poser(pos, qui[a - 1], qui[a], rayon * unite() * .3, e); } },
    /* la chaîne est elle sous ce point ? */
    touche(px, py, marge) { for (let a = 0; a < t.nb; a++) { const e = V.f / -z[a]; if (Math.hypot(V.cx + x[a] * e - px, V.cy - y[a] * e - py) < gros[a] * rayon + marge) return true; } return false; }
  });
  return t;
}
