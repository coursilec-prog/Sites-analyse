/* Synboli, page Technologie : les cinq échantillons de 50 g (module)

   Cinq flacons de verre, chacun à l'aplomb de son étiquette HTML ; les grains sont de vraies billes qui pèsent, se poussent et coulent
   On attrape un flacon et on le penche, il se redresse quand on le lâche ; le curseur [data-fl-pente] les penche tous
   Une fois les grains au repos, le calcul s'arrête

   HTML : [data-flacons] contient [data-fl-boite] (la scène) et [data-fl-pente] (curseur, en degrés) */

import { monter3D, borne, vers, alea, calme } from './socle3d.js';
import { billes, tournee, flacon, FLACON, fondre } from './atelier3d.js';

const NF = 5, TONS = ['sable', 'acier', 'cuivre', 'blanc', 'vert'], R = .077, CREUX = FLACON.rayon - .035 - R, PLAFOND_G = 1.2, SOL = 0;

/* Un flacon : grains en repère local, la pesanteur tourne avec lui ; positions de Verlet, quelques passes de contact par pas */
class Vrac {
  constructor(n, graine) {
    this.n = n; this.p = new Float32Array(n * 3); this.q = new Float32Array(n * 3); this.repos = 0; this.a = 0; const r = alea(graine);
    for (let i = 0; i < n; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * CREUX; this.p[i * 3] = Math.cos(a) * d; this.p[i * 3 + 1] = .1 + i / n * 1.05; this.p[i * 3 + 2] = Math.sin(a) * d; } this.q.set(this.p); for (let k = 0; k < 90; k++) this.pas(0, 1 / 60);
  }
  pas(a, dt) {
    const { n, p, q } = this, gx = -Math.sin(a) * 9 * dt * dt, gy = -Math.cos(a) * 9 * dt * dt; let bouge = 0;
    for (let i = 0; i < n * 3; i += 3) { for (let k = 0; k < 3; k++) { const v = (p[i + k] - q[i + k]) * .965; q[i + k] = p[i + k]; p[i + k] += borne(v, -.06, .06) + (k === 0 ? gx : k === 1 ? gy : 0); } }
    for (let t = 0; t < 3; t++) {
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const y = p[j * 3 + 1] - p[i * 3 + 1]; if (y > 2 * R || y < -2 * R) continue; const x = p[j * 3] - p[i * 3], z = p[j * 3 + 2] - p[i * 3 + 2], d2 = x * x + y * y + z * z; if (d2 >= 4 * R * R || d2 < 1e-8) continue; const d = Math.sqrt(d2), e = (2 * R - d) / d * .5 * .92; p[i * 3] -= x * e; p[i * 3 + 1] -= y * e; p[i * 3 + 2] -= z * e; p[j * 3] += x * e; p[j * 3 + 1] += y * e; p[j * 3 + 2] += z * e; }
      for (let i = 0; i < n * 3; i += 3) { if (p[i + 1] < .06 + R) { p[i + 1] = .06 + R; q[i] += (p[i] - q[i]) * .4; q[i + 2] += (p[i + 2] - q[i + 2]) * .4; } if (p[i + 1] > PLAFOND_G) p[i + 1] = PLAFOND_G; const m = p[i + 1] < .86 ? CREUX : CREUX - (p[i + 1] - .86) * .62, d = Math.hypot(p[i], p[i + 2]); if (d > m) { p[i] *= m / d; p[i + 2] *= m / d; } }
    }
    for (let i = 0; i < n * 3; i++) bouge = Math.max(bouge, Math.abs(p[i] - q[i])); this.repos = bouge < .0012 ? this.repos + 1 : 0;
  }
}

function fabrique(c, vue) {
  const T = c.T, t = c.teintes, n = c.tactile || c.largeur < 600 ? 66 : 112, F = flacon(T);
  const sol = new T.Mesh(new T.PlaneGeometry(60, 60), new T.ShadowMaterial({ opacity: .16 })); sol.rotation.x = -Math.PI / 2; sol.receiveShadow = true; c.scene.add(sol);
  const verre = c.matiere('#ffffff', { verre: true, opacite: .2 }), noir = c.matiere(t.nuit);
  const col = tournee(T, [[FLACON.col + .012, 1.3], [FLACON.col + .03, 1.33, .01], [FLACON.col + .03, 1.36, .01], [FLACON.col, 1.38]], 36, 3);
  const vrac = billes(c, c.scene, NF * n, { segments: c.tactile ? 9 : 12, ombre: true }), M = new T.Matrix4();
  const pieces = Array.from({ length: NF }, (_, i) => {
    const g = new T.Group(), v = new T.Mesh(fondre(T, [F.corps, col]), verre), b = new T.Mesh(F.bouchon, noir), s = new T.Mesh(new T.CylinderGeometry(FLACON.rayon + .16, FLACON.rayon + .1, 1.9, 10), noir); s.position.y = .85; s.visible = false; s.userData.i = i; v.renderOrder = 5; b.castShadow = true; g.add(v, b, s); g.rotation.order = 'ZYX'; c.scene.add(g);
    return { g, cible: s, vrac: new Vrac(n, 5 + i * 7), a: 0, v: 0, main: 0, x: 0, tonne: 0 };
  });
  let prise = -1, x0 = 0, a0 = 0, survol = -1, ech = 1;
  const cibles = pieces.map((p) => p.cible);
  const bas = (e) => { if (e.button) return; const o = c.viser(cibles); if (!o) return; prise = o.object.userData.i; x0 = e.clientX; a0 = pieces[prise].a - vue.pente(); c.boite.classList.add('est-saisi'); }, bouge = (e) => { if (prise >= 0) { pieces[prise].main = borne(a0 - (e.clientX - x0) * .011, -1.25, 1.25); vue.redessiner(); } }, haut = () => { if (prise < 0) return; pieces[prise].main = 0; prise = -1; c.boite.classList.remove('est-saisi'); vue.redessiner(); };
  c.boite.addEventListener('pointerdown', bas); addEventListener('pointermove', bouge); addEventListener('pointerup', haut); addEventListener('pointercancel', haut);

  vue.redessiner = () => { if (c.calme) c.dessiner(); };

  function placer() {
    pieces.forEach((p, i) => {
      const s = Math.sin(p.a), k = Math.cos(p.a), leve = Math.abs(s) * (FLACON.rayon - .04) * ech, gx = p.x + s * .8 * ech; p.g.scale.setScalar(ech); p.g.position.set(gx, SOL + leve, 0); p.g.rotation.set(0, 0, p.a);
      for (let j = 0; j < n; j++) { const x = p.vrac.p[j * 3], y = p.vrac.p[j * 3 + 1], z = p.vrac.p[j * 3 + 2]; vrac.poser(i * n + j, gx + (x * k - y * s) * ech, SOL + leve + (x * s + y * k) * ech, z * ech, R * ech * 1.03); }
    }); vrac.envoyer(false);
  }
  function peindre() { noir.color.copy(t.nuit); verre.color.copy(t.acier).lerp(t.blanc, .6); sol.material.opacity = c.sombre ? .36 : .16; for (let i = 0; i < NF; i++) for (let j = 0; j < n; j++) vrac.teinter(i * n + j, t[TONS[i]]); vrac.envoyer(); }
  peindre();
  return {
    theme() { peindre(); if (c.calme) placer(); },
    /* chaque flacon tombe au milieu de sa colonne d'étiquette */
    taille(l, h) { const etroit = l < 560, d = 8.4, fov = 24, demi = d * Math.tan(fov * Math.PI / 360) * l / h; c.camera.fov = fov; c.camera.position.set(0, 1.55, d); c.camera.lookAt(0, etroit ? 1.0 : .98, 0); c.camera.updateProjectionMatrix(); const pas = demi * 2 / NF * vue.part(l); ech = Math.min(1.34, pas / (etroit ? 1.18 : 1.42)); pieces.forEach((p, i) => { p.x = (i - 2) * pas; }); placer(); },
    /* mouvement réduit : l'angle demandé d'un coup, les grains déjà retombés */
    fixe() { pieces.forEach((p) => { p.a = p.main + vue.pente(); if (Math.abs(p.a - p.vrac.a) < .0015) return; p.vrac.a = p.a; for (let k = 0; k < 45; k++) p.vrac.pas(p.a, 1 / 60); }); placer(); },
    image(dt) {
      pieces.forEach((p, i) => {
        const but = p.main + vue.pente(), k = prise === i ? 190 : 62, f = prise === i ? 24 : 7.5; p.v += ((but - p.a) * k - p.v * f) * dt; p.a += p.v * dt; if (Math.abs(p.v) < .002 && Math.abs(but - p.a) < .001) { p.v = 0; p.a = but; }
        if (Math.abs(p.a - p.vrac.a) > .0015) p.vrac.repos = 0; p.vrac.a = p.a; if (p.vrac.repos < 14) p.vrac.pas(p.a, 1 / 60);
      });
      const o = prise < 0 && !c.tactile ? c.viser(cibles) : null, q = o ? o.object.userData.i : -1; if (q !== survol) { survol = q; c.boite.classList.toggle('sur-objet', q >= 0); if (q >= 0) pieces[q].v += .55; }
      placer();
    },
    detruire() { c.boite.removeEventListener('pointerdown', bas); removeEventListener('pointermove', bouge); removeEventListener('pointerup', haut); removeEventListener('pointercancel', haut); }
  };
}

document.querySelectorAll('[data-flacons]').forEach((el) => {
  const curseur = el.querySelector('[data-fl-pente]'), noms = el.querySelector('.fl__noms'), boite = el.querySelector('[data-fl-boite]'), suivre = () => curseur.style.setProperty('--p', ((+curseur.value - +curseur.min) / (+curseur.max - +curseur.min) * 100).toFixed(1) + '%');
  const vue = { redessiner() {}, pente: () => (curseur ? -curseur.value * Math.PI / 180 : 0), part: (l) => (noms ? noms.clientWidth / l : 1) };
  if (curseur) { curseur.addEventListener('input', () => { suivre(); vue.redessiner(); }); suivre(); }
  monter3D(boite, (c) => fabrique(c, vue), { champ: 24, distance: 9, ombres: 5.5 });
});
