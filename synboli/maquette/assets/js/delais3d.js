/* Synboli, comparaison des délais en volume (delais3d.js, module ES), dans la frise de l'accueil
   Une bille par mois, posées à la même cadence sur les trois lignes : la voie classique en écarte, en remplace et continue
   au delà de la rupture, celles de Synboli s'arrêtent à leur dernier mois. Grosse bille : durée la plus courte, petite : jusqu'à la plus longue
   Les durées sont lues dans la page (--de et --a de chaque ligne), les barres restent dessous pour les appareils sans WebGL
*/
import { monter3D, borne, lisse, vers, alea } from './socle3d.js';
import { billes3D } from './billes3d.js';

const boite = document.querySelector('[data-delais3d]'), frise = boite && boite.closest('.frise');
if (boite) monter3D(boite, fabriquer, { marge: .7, densite: 1.75 });

const CADENCE = .27, VOL = .62, D = 10;

function fabriquer(c) {
  const T = c.T, lignes = Array.from(frise.querySelectorAll('.frise__ligne')).map((e) => ({ piste: e.querySelector('.frise__piste'), rupture: e.querySelector('.frise__piste .frise__rupture'), de: +e.style.getPropertyValue('--de') || 0, a: +e.style.getPropertyValue('--a') || 0, classique: e.classList.contains('frise__ligne--classique') }));
  /* billes : ligne, mois, genre (0 grosse, 1 petite, 2 maillon, 3 essai écarté), instant d'arrivée */
  const h = alea(9), rangees = [];
  lignes.forEach((l, n) => {
    const fin = l.classique ? 21 : l.a;
    for (let m = 1; m <= fin; m++) {
      const perdu = l.classique && (m % 3 === 2 || m === 7);
      if (perdu) rangees.push({ n, m, genre: 3, t: m * CADENCE, h: h() });
      const t = m * CADENCE + (perdu ? .5 : 0);
      rangees.push({ n, m, genre: l.classique || m <= l.de ? 0 : 1, t, h: h() });
      if (m < fin) rangees.push({ n, m: m + .5, genre: 2, t: t + CADENCE * .5, h: h() });
    }
  });
  const N = rangees.length, b = billes3D(c, N, { nappe: 256 }), ex = new Float32Array(N), ey = new Float32Array(N), ux = new Float32Array(N), uy = new Float32Array(N), S = new T.Matrix4();
  let lieux = [], F = 1, temps = -1, sale = true, derive = 0;
  const pt = { x: -1e4, y: 0, force: 0, la: false };
  const bouger = (e) => { if (e.pointerType !== 'mouse') return; const r = boite.getBoundingClientRect(); pt.x = e.clientX - r.left; pt.y = e.clientY - r.top; pt.la = true; }, quitter = () => { pt.la = false; };
  frise.addEventListener('pointermove', bouger, { passive: true }); frise.addEventListener('pointerleave', quitter, { passive: true });

  function teinter() {
    rangees.forEach((q, i) => { const k = c.teintes[q.genre === 2 ? 'nuit' : q.genre === 3 ? 'cuivre' : lignes[q.n].classique ? 'grisClair' : q.n === 1 ? 'acier' : 'carmin']; b.ton[i * 4] = k.r; b.ton[i * 4 + 1] = k.g; b.ton[i * 4 + 2] = k.b; b.ton[i * 4 + 3] = 1; });
    b.theme(); sale = true;
  }
  function mesurer() {
    const r0 = boite.getBoundingClientRect();
    lieux = lignes.map((l) => { const p = l.piste.getBoundingClientRect(), z = parseFloat(getComputedStyle(frise).getPropertyValue('--zone')) / 100 * p.width, u = l.rupture ? l.rupture.getBoundingClientRect() : null;
      return { x: p.left - r0.left, y: p.top - r0.top + p.height / 2, mois: z / 12, apres: u ? u.right - r0.left + 4 : 0, fin: p.right - r0.left }; });
    F = c.hauteur * 2.6;
  }
  const largeurDe = (q, l) => (q.genre === 2 ? .135 : q.genre === 1 ? .3 : .46) * l.mois;
  const zigzag = (q, l) => (q.genre === 2 ? 0 : q.m % 2 ? .2 : -.2) * l.mois;   /* les billes alternent, comme les atomes d'une chaîne */

  function image(dt) {
    if (!lieux.length) mesurer();
    const calme = c.calme, L = c.largeur, H = c.hauteur; derive += dt;
    if (temps < 0 && (calme || frise.classList.contains('est-visible'))) temps = 0;
    if (temps >= 0) temps = calme ? 1e3 : temps + dt;
    pt.force = calme ? 0 : vers(pt.force, pt.la ? 1 : 0, 8, dt);
    const n = .05, z1 = 60, P = c.camera.projectionMatrix;
    P.set(2 * F / L, 0, 0, 0, 0, 2 * F / H, 0, 0, 0, 0, -(z1 + n) / (z1 - n), -2 * z1 * n / (z1 - n), 0, 0, -1, 0); c.camera.projectionMatrixInverse.copy(P).invert();
    c.camera.position.set(0, 0, 0); c.camera.rotation.set(0, 0, 0); c.camera.updateMatrixWorld(true);
    for (let i = 0; i < N; i++) {
      const q = rangees[i], l = lieux[q.n], j = i * 4, u = temps < 0 ? 0 : borne((temps - q.t) / VOL), classique = lignes[q.n].classique;
      let r = largeurDe(q, l), x = l.x + (q.m - .5) * l.mois, y = l.y + zigzag(q, l), fuite = 1;
      if (classique && q.m > 12) { const k = q.m - 12.5; x = l.apres + (k + .5) * l.mois * .94; fuite = 1 - lisse(l.fin - l.mois * 3.4, l.fin, x); r *= fuite; }
      if (u <= 0 || r < .3) { b.pos[j + 3] = 0; continue; }
      /* la bille arrive de devant et de droite, dépasse un peu, se pose */
      const o = 1 - Math.pow(1 - u, 3), rebond = Math.sin(u * Math.PI) * (1 - u); let profond = (1 - o) * (q.genre === 2 ? .8 : 3.4), px = x + (1 - o) * (40 + q.h * 70), py = y - (1 - o) * (70 + q.h * 60) + rebond * 5;
      if (q.genre === 3) { const w = temps - q.t - VOL * .8; if (w > 0) { py += 560 * w * w; px -= 26 * w * (q.h - .3) * 2; profond += w * 1.2; r *= 1 - lisse(.35, .8, w); } if (calme) r = 0; }
      if (!calme) py += Math.sin(derive * .9 + q.m * .55 + q.n * 2) * 1.6 * o;
      if (dt > 0 && !calme) { /* le curseur les écarte, le ressort les rappelle */
        const dx = px - pt.x, dy = py - pt.y, d = Math.hypot(dx, dy) + .01, w = pt.force * Math.max(0, 1 - d / 74), tx = dx / d * w * w * 26, ty = dy / d * w * w * 30;
        ux[i] += ((tx - ex[i]) * 90 - ux[i] * 9) * dt; uy[i] += ((ty - ey[i]) * 90 - uy[i] * 9) * dt; ex[i] += ux[i] * dt; ey[i] += uy[i] * dt;
      }
      const d = D - profond; b.pos[j] = (px + ex[i] - L / 2) / F * d; b.pos[j + 1] = -(py + ey[i] - H / 2) / F * d; b.pos[j + 2] = -d; b.pos[j + 3] = r / F * D * lisse(0, .25, u);
    }
    const o = b.oeil; o.focale = F; o.net = D; o.ouverture = 6; o.brume[2] = 0;
    /* l'ombre tombe sur la page, juste derrière */
    const mur = D + 22 / F * D; S.set(1, 0, 0, 0, 0, 0, 1, mur, 0, -1, 0, 0, 0, 0, 0, 1); b.recevoir(S, L / 2 / F * mur * 1.05, H / 2 / F * mur * 1.05); b.fuite.set(.42, .75, .42); b.force = c.sombre ? .5 : .34;
    if (sale) { b.tonsChanges(); sale = false; }
    b.dessiner();
  }
  /* voisines : la bille d'avant et celle d'après sur la même ligne */
  rangees.forEach((q, i) => { const l = []; rangees.forEach((s, j) => { if (j !== i && s.n === q.n && s.genre !== 3 && q.genre !== 3 && Math.abs(s.m - q.m) <= 1) l.push(j); }); b.voisines(i, l); });
  b.voisinesChangees(); teinter();
  return { image, fixe() { image(0); }, taille() { mesurer(); }, theme: teinter,
    detruire() { frise.removeEventListener('pointermove', bouger); frise.removeEventListener('pointerleave', quitter); b.detruire(); } };
}
