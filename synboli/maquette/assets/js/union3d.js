/* Synboli, accueil, « Deux innovations réunies » : la chimie et le modèle s'emboîtent (module)

   À droite un réseau de noeuds, creusé d'une gorge vide ; à gauche une chaîne de billes qui a la forme exacte de cette gorge
   Au défilement la chaîne entre dans le réseau, bille après bille, les noeuds s'écartent à son passage ;
   une fois en place, des liaisons se tendent entre les deux : il n'y a plus qu'un objet, qu'on fait tourner à la main

   HTML : [data-union] contient [data-union-boite] (la scène), [data-union-tirer] (poignée au bout de la chaîne),
   [data-union-bouton] (assembler ou séparer) et les noms [data-union-nom="chimie|modele"]
   Avec ?capture=1 ou prefers-reduced-motion : l'objet assemblé, fixe ; le bouton reste utilisable */

import { monter3D, borne, melange, lisse, vers, alea, calme } from './socle3d.js';
import { billes, tiges, epingler } from './atelier3d.js';

const NB = 41, PAS = .245, NT = 700, SOL = -2.75;
const SUITE = ['carmin', 'cuivre', 'sable', 'cuivre', 'carmin', 'sable', 'cuivre'];

function fabrique(c, vue) {
  const T = c.T, t = c.teintes, hasard = alea(12), corps = new T.Group(), axe = new T.Group(); c.scene.add(corps); corps.add(axe);
  const sol = new T.Mesh(new T.PlaneGeometry(60, 60), new T.ShadowMaterial({ opacity: .15 })); sol.rotation.x = -Math.PI / 2; sol.position.y = SOL; sol.receiveShadow = true; c.scene.add(sol);
  const nuit = c.matiere(t.nuit), lien = c.matiere(t.cuivre);

  /* tracé : une houle, libre à gauche, qui devient une gorge sur la face avant du réseau */
  const pts = []; for (let i = 0; i <= 44; i++) { const x = melange(-8.6, 3.5, i / 44), dans = lisse(-3.3, -1.9, x) * (1 - lisse(2, 3.1, x)); pts.push(new T.Vector3(x, Math.sin(x * 2.35 + .6) * melange(.56, .92, dans), melange(Math.sin(x * 1.1) * .3 + .35, 1.02 - x * x * .06, dans))); }
  const courbe = new T.CatmullRomCurve3(pts), lg = courbe.getLength(), table = courbe.getSpacedPoints(NT), canal = table.filter((p) => p.x > -2.5);
  const en = (d, v) => { const x = borne(d / lg, 0, .9999) * NT, i = Math.floor(x); return v.copy(table[i]).lerp(table[i + 1], x - i); };
  const fin = lg - .25, debut = lg * table.findIndex((p) => p.x > -2.35) / NT;

  /* réseau : mailles tassées dans un ellipsoïde, celles qui touchent la gorge ou la masquent sont retirées */
  const devant = (x, y, z) => canal.some((p) => z > p.z - .25 && (p.x - x) ** 2 + (p.y - y) ** 2 < .27);
  const noeuds = [], loin = (x, y, z) => { let m = 9; for (let i = 0; i < canal.length; i += 3) { const p = canal[i], d = (p.x - x) ** 2 + (p.y - y) ** 2 + (p.z - z) ** 2; if (d < m) m = d; } return Math.sqrt(m); };
  const M = c.tactile ? .9 : .82; for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) for (let k = -4; k <= 4; k++) {
    const x = (i + (j & 1) * .5 + (k & 1) * .5) * M + (hasard() - .5) * .22, y = j * M * .84 + (hasard() - .5) * .22, z = k * M * .84 + (hasard() - .5) * .22;
    if ((x / 2.3) ** 2 + (y / 2.05) ** 2 + (z / 1.85) ** 2 < 1 && loin(x, y, z) > .5 && !devant(x, y, z)) noeuds.push({ x, y, z, px: x, py: y, pz: z, dx: 0, dy: 0, dz: 0, r: .14 + hasard() * .07, d: Math.hypot(x, y, z), e: 0, v: 0, ton: hasard() < .26 ? 'nuit' : 'acier' });
  }
  const aretes = []; noeuds.forEach((a, i) => noeuds.forEach((b, j) => { if (j > i && Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) < M * 1.24 && loin((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2) > .32 && !devant((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2 - .1)) aretes.push([a, b]); }));
  const reseau = billes(c, axe, noeuds.length, { segments: 22, ombre: true }), fils = tiges(c, axe, aretes.length, { matiere: nuit, cotes: 8, ombre: true });
  const chaine = billes(c, axe, NB, { segments: c.tactile ? 20 : 26, ombre: true }), pos = Array.from({ length: NB }, () => new T.Vector3()), rayon = (i) => (i & 1 ? .125 : .212);
  /* liaisons finales : chaque grosse bille vers son noeud le plus proche */
  const liaisons = [], w = new T.Vector3(); for (let i = 2; i < NB; i += 2) { en(fin - i * PAS, w); let m = 1.25, q = -1; noeuds.forEach((n, j) => { const d = Math.hypot(n.x - w.x, n.y - w.y, n.z - w.z); if (d < m) { m = d; q = j; } }); if (q >= 0 && w.x > -2.5 && w.x < 2.5) liaisons.push({ i, q, k: 0, v: 0, rang: liaisons.length }); }
  const attaches = tiges(c, axe, liaisons.length, { matiere: lien, cotes: 10, ombre: true });
  const proches = new Set(liaisons.map((l) => l.q));

  let p = vue.voulu(), onde = 9, joint = false, posee = 0;
  function etat(dt, fige) {
    const d0 = melange(debut - .1, fin, p); for (let i = 0; i < NB; i++) { en(d0 - i * PAS, pos[i]); chaine.poser(i, pos[i].x, pos[i].y, pos[i].z, rayon(i)); }
    if (p > .985 && !joint) { joint = true; onde = 0; } else if (p < .955) joint = false; onde += dt; posee = fige ? (joint ? 1 : 0) : vers(posee, joint ? 1 : 0, 5, dt);
    noeuds.forEach((n, i) => {
      /* écart au passage de la tête, puis onde de choc quand tout se verrouille */
      const h = pos[0], ex = n.x - h.x, ey = n.y - h.y, ez = n.z - h.z, l = Math.hypot(ex, ey, ez) || 1, force = joint ? 0 : .2 * Math.exp(-l * l * 1.3);
      const u = onde * 6.5 - n.d; const choc = fige ? 0 : Math.exp(-u * u * 1.6) * .1; const bx = ex / l * force + n.x / (n.d || 1) * choc, by = ey / l * force + n.y / (n.d || 1) * choc, bz = ez / l * force + n.z / (n.d || 1) * choc;
      const k = fige ? 1 : 1 - Math.exp(-14 * dt); n.dx += (bx - n.dx) * k; n.dy += (by - n.dy) * k; n.dz += (bz - n.dz) * k; n.px = n.x + n.dx; n.py = n.y + n.dy; n.pz = n.z + n.dz; n.e = fige ? 0 : vers(n.e, Math.min(1, force * 7 + choc * 6), 9, dt);
      reseau.poser(i, n.px, n.py, n.pz, n.r * (1 + n.e * .3)); reseau.melanger(i, t[n.ton], t.cuivre, Math.max(n.e * .8, proches.has(i) ? posee * .92 : 0));
    });
    aretes.forEach(([a, b], i) => fils.poser(i, a.px, a.py, a.pz, b.px, b.py, b.pz, .026));
    liaisons.forEach((q, i) => { const but = joint && onde > .12 + q.rang * .028 ? 1 : 0; if (fige) q.k = joint ? 1 : 0; else { q.v += ((but - q.k) * 320 - q.v * 17) * dt; q.k = Math.max(0, q.k + q.v * dt); } const a = pos[q.i], n = noeuds[q.q], f = Math.min(1.04, q.k); attaches.poser(i, a.x, a.y, a.z, melange(a.x, n.px, f), melange(a.y, n.py, f), melange(a.z, n.pz, f), .052 * Math.min(1, q.k * 2) + .0001); });
    reseau.envoyer(); chaine.envoyer(false); fils.envoyer(); attaches.envoyer(); vue.dire(joint);
  }

  const v = new T.Vector3();
  function cadrer(tps) {
    const etroit = c.largeur / c.hauteur < 1.15; corps.rotation.z = etroit ? -Math.PI / 2 : 0; const glisse = melange(2.75, 0, lisse(0, 1, p)); corps.position.set(etroit ? 0 : glisse, etroit ? -glisse * .8 : 0, 0);
    axe.rotation.set(0, 0, 0); if (etroit) axe.rotation.x = c.tour.x + Math.sin(tps * .3) * .07; else axe.rotation.y = c.tour.x * p + Math.sin(tps * .3) * .07; if (!etroit) axe.rotation.x = c.tour.y * p;
    const d = etroit ? melange(23.5, 16.5, lisse(.35, 1, p)) : Math.max(melange(12.4, 9.4, lisse(.4, 1, p)), 9.2 / (Math.tan(Math.PI / 12) * c.largeur / c.hauteur) * .82); c.camera.position.set(c.pointeur.x * .25, 1.7, d); c.camera.lookAt(0, etroit ? .05 : -.12, 0); c.camera.updateMatrixWorld(); corps.updateMatrixWorld(true);
    const noms = 1 - lisse(.25, .6, p); if (vue.noms.chimie) { vue.noms.chimie.style.opacity = noms; epingler(c, vue.noms.chimie, axe.localToWorld(v.set(-5.1, etroit ? 1.9 : 1.02, 0))); } if (vue.noms.modele) { vue.noms.modele.style.opacity = noms; epingler(c, vue.noms.modele, axe.localToWorld(v.set(etroit ? 2.9 : 0, etroit ? 0 : 2.12, 0))); }
    if (vue.poignee) epingler(c, vue.poignee, axe.localToWorld(v.copy(pos[NB - 1])));
  }
  function peindre() { nuit.color.copy(t.nuit); lien.color.copy(t.cuivre); sol.material.opacity = c.sombre ? .34 : .15; for (let i = 0; i < NB; i++) chaine.teinter(i, i & 1 ? t.nuit : t[SUITE[(i >> 1) % SUITE.length]]); chaine.envoyer(); }
  peindre();
  vue.redessiner = () => { if (c.calme) { p = vue.voulu(); joint = p > .985; etat(0, true); cadrer(0); c.dessiner(); } };
  return {
    theme() { peindre(); if (c.calme) etat(0, true); },
    fixe() { p = vue.voulu(); joint = p > .985; etat(0, true); cadrer(0); },
    image(dt, tps) { p = vers(p, vue.voulu(), vue.tenue ? 16 : 5.5, dt); if (Math.abs(p - vue.voulu()) < .002) p = vue.voulu(); etat(dt, false); cadrer(tps); }
  };
}

class Union {
  constructor(el) {
    this.el = el; const un = (q) => el.querySelector(q); this.boite = un('[data-union-boite]'); this.poignee = un('[data-union-tirer]'); this.bouton = un('[data-union-bouton]'); this.noms = { chimie: un('[data-union-nom="chimie"]'), modele: un('[data-union-nom="modele"]') }; this.main = calme() ? 1 : null; this.tenue = false; this.joint = null;
    if (this.bouton) this.bouton.addEventListener('click', () => { this.main = this.el.classList.contains('est-uni') ? 0 : 1; this.dire(this.main === 1); if (this.redessiner) this.redessiner(); });
    if (this.poignee) this.prendre(this.poignee);
    monter3D(this.boite, (c) => fabrique(c, this), { champ: 30, distance: 13, ombres: 6.5, tournable: true, clavier: true });
  }
  /* 0 séparés, 1 assemblés : la hauteur de la figure à l'écran, tant que le visiteur n'a pas pris la main */
  voulu() { if (this.main !== null) return this.main; const r = this.boite.getBoundingClientRect(), y = (r.top + r.height / 2) / innerHeight; return borne((.74 - y) / .3); }
  dire(joint) { if (joint === this.joint) return; this.joint = joint; this.el.classList.toggle('est-uni', joint); }
  prendre(b) {
    let x0 = 0, p0 = 0; const etroit = () => this.boite.clientWidth / this.boite.clientHeight < 1.15, ou = (e) => (etroit() ? e.clientY : e.clientX);
    b.addEventListener('pointerdown', (e) => { if (e.button) return; this.tenue = true; x0 = ou(e); p0 = this.voulu(); try { b.setPointerCapture(e.pointerId); } catch (x) { /* pointeur déjà parti */ } b.classList.add('est-tenue'); e.preventDefault(); e.stopPropagation(); });
    b.addEventListener('pointermove', (e) => { if (this.tenue) this.main = borne(p0 + (ou(e) - x0) / (etroit() ? this.boite.clientHeight : this.boite.clientWidth) * 1.9); });
    const lacher = () => { if (!this.tenue) return; this.tenue = false; b.classList.remove('est-tenue'); if (this.main !== null) this.main = this.main > .5 ? 1 : 0; }; ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((n) => b.addEventListener(n, lacher));
    b.addEventListener('keydown', (e) => { const d = { ArrowRight: .12, ArrowDown: .12, ArrowLeft: -.12, ArrowUp: -.12 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); this.main = borne(this.voulu() + d); } });
  }
}
document.querySelectorAll('[data-union]').forEach((el) => new Union(el));
