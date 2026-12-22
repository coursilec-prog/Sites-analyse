/* Synboli, atelier commun des scènes 3D (module, chargé par chaine3d.js, recette3d.js, criblage3d.js, boucle3d.js, union3d.js et flacons3d.js)

   1. Géométrie de manuel des trois chaînes vinyliques (longueurs et angles de liaison usuels, zigzag tout trans)
   2. Modèle boules et bâtons : atomes et liaisons en maillages instanciés, aux teintes --mol-… de la feuille de style
   3. Billes instanciées
   4. Formes d'atelier : pièces tournées aux arêtes adoucies, blocs, tubes, verrerie
   5. Poignée HTML qui suit un point de la scène, compteur, progression au défilement

   Le rendu, la lumière et la vie des toiles sont dans socle3d.js. Aucun texte visible n'est écrit ici */

import { borne } from './socle3d.js';

const RAD = Math.PI / 180;

/* --------------------------------------------------------------------------
   1. Géométrie de manuel
   Unités : ångströms. L'axe de la chaîne est x, le zigzag du squelette est dans le plan xy.
   Motif j : carbone 2j (CH2, en bas) et carbone 2j+1 (carbone substitué, en haut).
   Les deux groupes du carbone substitué occupent les fentes A et B, de part et d'autre du plan du squelette ;
   pour le PMMA et le polystyrène ils alternent d'un motif au suivant (enchaînement syndiotactique).
   -------------------------------------------------------------------------- */
const L = { CC: 1.54, CH: 1.09, CF: 1.35, CAR: 1.51, CCO: 1.52, CO2: 1.21, CO1: 1.34, OC: 1.44, AR: 1.39, ARH: 1.08, VINYLE: 1.34 };
const ANGLE_CHAINE = 112 * RAD;
export const PAS = L.CC * Math.sin(ANGLE_CHAINE / 2);
export const HAUT = L.CC * Math.cos(ANGLE_CHAINE / 2) / 2;
const PHI = 54 * RAD;
const TETRA = [Math.cos(70.5 * RAD), Math.sin(70.5 * RAD)];
const AXE_Y = [0, 1, 0];
const AXE_U = [Math.sin(ANGLE_CHAINE / 2), Math.cos(ANGLE_CHAINE / 2), 0];
export const BOUTS = { gauche: [-AXE_U[0], AXE_U[1], 0], droite: [AXE_U[0], -AXE_U[1], 0] };

const croix = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const oppose = (a) => [-a[0], -a[1], -a[2]];
const dansCadre = (o, f, x, y, z) => [
  o[0] + f.a[0] * x + f.p[0] * y + f.q[0] * (z || 0),
  o[1] + f.a[1] * x + f.p[1] * y + f.q[1] * (z || 0),
  o[2] + f.a[2] * x + f.p[2] * y + f.q[2] * (z || 0)
];
function cadre(e1, e2, phi) {
  const c = Math.cos(phi), s = Math.sin(phi);
  const a = [e1[0] * c + e2[0] * s, e1[1] * c + e2[1] * s, e1[2] * c + e2[2] * s];
  const p = [-e1[0] * s + e2[0] * c, -e1[1] * s + e2[1] * c, -e1[2] * s + e2[2] * c];
  return { a, p, q: croix(a, p) };
}

/* Groupes latéraux, décrits dans le repère (a, p, q) du carbone qui les porte : a pointe vers le groupe, (a, p) est son plan.
   Chaque atome : [suffixe de clé, élément, position, suffixe du parent (null : le carbone du squelette)] */
const GROUPES = {
  hydrogene: () => ({ atomes: [['', 'H', [L.CH, 0, 0], null]], liaisons: [], cycles: [] }),
  fluor: () => ({ atomes: [['', 'F', [L.CF, 0, 0], null]], liaisons: [], cycles: [] }),
  methyle() {
    const d = L.CC - .01, atomes = [['', 'C', [d, 0, 0], null]], liaisons = [];
    for (let k = 0; k < 3; k++) {
      const w = k * 120 * RAD;
      atomes.push(['h' + k, 'H', [d + L.CH * TETRA[0], L.CH * TETRA[1] * Math.cos(w), L.CH * TETRA[1] * Math.sin(w)], '']);
      liaisons.push(['', 'h' + k, 1]);
    }
    return { atomes, liaisons, cycles: [] };
  },
  /* ester méthylique plan : C=O du côté du méthyle porté par le même carbone, O CH3 en conformation Z */
  ester() {
    const dir = (deg) => [Math.cos(deg * RAD), Math.sin(deg * RAD)];
    const c = [L.CCO, 0], d1 = dir(-55), d2 = dir(69), d3 = dir(5);
    const od = [c[0] + L.CO2 * d1[0], c[1] + L.CO2 * d1[1]];
    const oe = [c[0] + L.CO1 * d2[0], c[1] + L.CO1 * d2[1]];
    const cm = [oe[0] + L.OC * d3[0], oe[1] + L.OC * d3[1]];
    const atomes = [['', 'C', [c[0], c[1], 0], null], ['od', 'O', [od[0], od[1], 0], ''], ['oe', 'O', [oe[0], oe[1], 0], ''], ['cm', 'C', [cm[0], cm[1], 0], 'oe']];
    const liaisons = [['', 'od', 2], ['', 'oe', 1], ['oe', 'cm', 1]];
    const mp = [-d3[1], d3[0]], r = L.CH * TETRA[1];
    for (let k = 0; k < 3; k++) {
      const w = k * 120 * RAD;
      atomes.push(['hm' + k, 'H', [cm[0] + L.CH * TETRA[0] * d3[0] + r * Math.cos(w) * mp[0], cm[1] + L.CH * TETRA[0] * d3[1] + r * Math.cos(w) * mp[1], r * Math.sin(w)], 'cm']);
      liaisons.push(['cm', 'hm' + k, 1]);
    }
    return { atomes, liaisons, cycles: [] };
  },
  /* cycle aromatique plan : hexagone régulier, un hydrogène sur chacun des cinq carbones libres */
  phenyle() {
    const atomes = [], liaisons = [], centre = L.CAR + L.AR;
    const parents = [null, '', 'c1', 'c2', 'c5', ''];
    for (let k = 0; k < 6; k++) {
      const w = (180 + 60 * k) * RAD, c = Math.cos(w), s = Math.sin(w), cle = k ? 'c' + k : '';
      atomes.push([cle, 'C', [centre + L.AR * c, L.AR * s, 0], parents[k]]);
      if (k) {
        atomes.push(['h' + k, 'H', [centre + (L.AR + L.ARH) * c, (L.AR + L.ARH) * s, 0], cle]);
        liaisons.push([cle, 'h' + k, 1]);
      }
      liaisons.push([cle, k === 5 ? '' : 'c' + (k + 1), 1]);
    }
    return { atomes, liaisons, cycles: [[centre, 0, 0]] };
  }
};

/* rayon : encombrement autour de l'axe (pour le cadrage) ; roulis et lacet : vue de repos, en radians, choisie pour que
   les groupes latéraux s'ouvrent de part et d'autre du squelette ; bascule : amplitude du balancement autour de cette vue ;
   torsion : rotation du groupe B autour de sa liaison avec le squelette, en degrés (0 : plan perpendiculaire à l'axe) */
export const FAMILLES = {
  pmma: { A: 'methyle', B: 'ester', tactique: true, torsion: 0, rayon: 4.5, roulis: 1.1, bascule: .4, lacet: -29 * RAD },
  pvdf: { A: 'fluor', B: 'fluor', tactique: false, torsion: 0, rayon: 1.7, roulis: .62, bascule: .33, lacet: -27 * RAD },
  ps: { A: 'hydrogene', B: 'phenyle', tactique: true, torsion: 0, rayon: 5.65, roulis: 1.45, bascule: .32, lacet: -34 * RAD }
};

/* Construit n motifs. Chaque atome porte sa position dans la chaîne (pos) et dans le monomère libre et plan,
   double liaison C=C comprise, tel qu'il se présente avant l'addition (mono) */
export function construire(nom, n) {
  const fam = FAMILLES[nom];
  const atomes = [], liaisons = [], cycles = [];
  const ajoute = (cle, el, pos, mono, parent, unite) => { atomes.push({ cle, el, pos, mono, parent, unite }); };
  for (let j = 0; j < n; j++) {
    const s = fam.tactique && j % 2 ? -1 : 1;
    const c1 = [2 * j * PAS, -HAUT, 0], c2 = [(2 * j + 1) * PAS, HAUT, 0];
    const mx = (c1[0] + c2[0]) / 2;
    const m1 = [mx - AXE_U[0] * L.VINYLE / 2, -AXE_U[1] * L.VINYLE / 2, 0], m2 = [mx + AXE_U[0] * L.VINYLE / 2, AXE_U[1] * L.VINYLE / 2, 0];
    const k1 = j + '.C1', k2 = j + '.C2';
    ajoute(k1, 'C', c1, m1, j ? (j - 1) + '.C2' : null, j);
    ajoute(k2, 'C', c2, m2, k1, j);
    liaisons.push({ a: k1, b: k2, ordre: 1, vinyle: true, ref: j + '.H1', unite: j });
    if (j) liaisons.push({ a: (j - 1) + '.C2', b: k1, ordre: 1, pont: true, unite: j });
    [1, -1].forEach((sens, i) => {
      const f = cadre(oppose(AXE_Y), [0, 0, sens], PHI), g = cadre(oppose(AXE_U), [0, 0, sens], 60 * RAD);
      const cle = j + '.H' + (i + 1);
      ajoute(cle, 'H', dansCadre(c1, f, L.CH, 0, 0), dansCadre(m1, g, L.CH - .01, 0, 0), k1, j);
      liaisons.push({ a: k1, b: cle, ordre: 1, unite: j });
    });
    [['A', -s], ['B', s]].forEach(([fente, sens]) => {
      const f = cadre(AXE_Y, [0, 0, sens], PHI), g = cadre(AXE_U, [0, 0, sens], 60 * RAD);
      const groupe = GROUPES[fam[fente]]();
      const base = j + '.' + fente, cle = (suf) => (suf === '' ? base : base + '.' + suf);
      /* torsion autour de la liaison qui porte le groupe ; son signe suit le côté, pour que deux motifs voisins restent images l'un de l'autre */
      const w = (fente === 'B' ? fam.torsion || 0 : 0) * sens * RAD, cw = Math.cos(w), sw = Math.sin(w);
      const tourne = (p) => dansCadre(c2, f, p[0], p[1] * cw - p[2] * sw, p[1] * sw + p[2] * cw);
      groupe.atomes.forEach(([suf, el, p, parent]) => {
        ajoute(cle(suf), el, tourne(p), dansCadre(m2, g, p[0], p[1], p[2]), parent === null ? k2 : cle(parent), j);
      });
      liaisons.push({ a: k2, b: base, ordre: 1, unite: j });
      groupe.liaisons.forEach(([a, b, ordre]) => liaisons.push({ a: cle(a), b: cle(b), ordre, ref: ordre === 2 ? k2 : null, unite: j }));
      groupe.cycles.forEach((c) => cycles.push({
        cle: base + '.o', unite: j, parent: base,
        pos: tourne(c), mono: dansCadre(m2, g, c[0], c[1], c[2]),
        normale: [f.q[0] * cw - f.p[0] * sw, f.q[1] * cw - f.p[1] * sw, f.q[2] * cw - f.p[2] * sw], normaleMono: g.q
      }));
    });
  }
  return { nom, n, atomes, liaisons, cycles };
}

/* --------------------------------------------------------------------------
   2. Modèle boules et bâtons
   debut(), puis atome(), lien() et cycle() autant de fois qu'il faut, puis fin()
   L'ombre portée est tracée par un double allégé des atomes, qui partage leurs matrices
   -------------------------------------------------------------------------- */
export const RAYONS = { C: .44, H: .29, O: .42, F: .4 };
const VARIABLES = { C: '--mol-carbone', H: '--mol-hydrogene', O: '--mol-oxygene', F: '--mol-fluor' };

export class Modele {
  constructor(c, parent, { atomes = 260, liens = 340, cycles = 16, fin = 1 } = {}) {
    const T = c.T; this.c = c; this.max = { atomes, liens, cycles };
    const lourd = new T.SphereGeometry(1, Math.round(26 * fin), Math.round(17 * fin)), leger = new T.SphereGeometry(1, Math.round(16 * fin), Math.round(11 * fin));
    const satin = c.matiere('#ffffff'), tige = c.matiere('#ffffff');
    const maille = (g, m, n, couleurs) => {
      const o = new T.InstancedMesh(g, m, n); o.instanceMatrix.setUsage(T.DynamicDrawUsage); o.frustumCulled = false; o.receiveShadow = true; o.count = 0;
      if (couleurs) { o.instanceColor = new T.InstancedBufferAttribute(new Float32Array(n * 3), 3); o.instanceColor.setUsage(T.DynamicDrawUsage); }
      o.matrixAutoUpdate = false; parent.add(o); return o;
    };
    this.mLourd = maille(lourd, satin, atomes, true); this.mLeger = maille(leger, satin, atomes, true);
    this.mLien = maille(new T.CylinderGeometry(1, 1, 1, 12, 1, true), tige, liens, true);
    this.mCycle = maille(new T.TorusGeometry(.8, .055, 6, 30), tige, cycles, true);
    this.ombres = [this.mLourd, this.mLeger].map((o) => doubleOmbre(c, o, parent));
    this.mLien.castShadow = true;
    this.elements = { C: new T.Color(), H: new T.Color(), O: new T.Color(), F: new T.Color() };
    this.tige = new T.Color(); this.vif = new T.Color(); this.teindre();
  }
  /* teintes du thème en cours */
  teindre() {
    const st = getComputedStyle(document.documentElement);
    for (const e in VARIABLES) this.elements[e].set(st.getPropertyValue(VARIABLES[e]).trim() || '#272836');
    this.tige.copy(this.c.teintes[this.c.sombre ? 'grisClair' : 'acier']).lerp(this.elements.C, this.c.sombre ? .25 : .5);
    this.vif.copy(this.c.teintes.carmin);
  }
  debut() { this.nL = this.nH = this.nT = this.nC = 0; }
  atome(x, y, z, r, el, teinte) {
    const leger = el === 'H', o = leger ? this.mLeger : this.mLourd, i = leger ? this.nH++ : this.nL++;
    if (i >= this.max.atomes || r < .002) { if (leger) this.nH--; else this.nL--; return; }
    const m = o.instanceMatrix.array, k = i * 16, q = o.instanceColor.array, t = teinte || this.elements[el];
    m[k] = m[k + 5] = m[k + 10] = r; m[k + 1] = m[k + 2] = m[k + 3] = m[k + 4] = m[k + 6] = m[k + 7] = m[k + 8] = m[k + 9] = m[k + 11] = 0;
    m[k + 12] = x; m[k + 13] = y; m[k + 14] = z; m[k + 15] = 1;
    q[i * 3] = t.r; q[i * 3 + 1] = t.g; q[i * 3 + 2] = t.b;
  }
  lien(ax, ay, az, bx, by, bz, r, teinte) {
    if (this.nT >= this.max.liens || r < .002) return;
    let dx = bx - ax, dy = by - ay, dz = bz - az; const lg = Math.hypot(dx, dy, dz); if (lg < 1e-4) return;
    ecrireTige(this.mLien.instanceMatrix.array, this.nT * 16, (ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, dx / lg, dy / lg, dz / lg, lg, r);
    const q = this.mLien.instanceColor.array, t = teinte || this.tige, i = this.nT++ * 3; q[i] = t.r; q[i + 1] = t.g; q[i + 2] = t.b;
  }
  /* anneau aromatique : n est la normale du cycle */
  cycle(x, y, z, nx, ny, nz, e) {
    if (this.nC >= this.max.cycles || e < .01) return;
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    let ux = Math.abs(ny) < .95 ? nz : 0, uy = Math.abs(ny) < .95 ? 0 : -nz, uz = Math.abs(ny) < .95 ? -nx : ny; const lu = Math.hypot(ux, uy, uz); ux /= lu; uy /= lu; uz /= lu;
    const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux, m = this.mCycle.instanceMatrix.array, k = this.nC * 16;
    m[k] = ux * e; m[k + 1] = uy * e; m[k + 2] = uz * e; m[k + 3] = 0; m[k + 4] = vx * e; m[k + 5] = vy * e; m[k + 6] = vz * e; m[k + 7] = 0;
    m[k + 8] = nx * e; m[k + 9] = ny * e; m[k + 10] = nz * e; m[k + 11] = 0; m[k + 12] = x; m[k + 13] = y; m[k + 14] = z; m[k + 15] = 1;
    const q = this.mCycle.instanceColor.array, i = this.nC++ * 3; q[i] = this.tige.r; q[i + 1] = this.tige.g; q[i + 2] = this.tige.b;
  }
  fin() {
    [[this.mLourd, this.nL], [this.mLeger, this.nH], [this.mLien, this.nT], [this.mCycle, this.nC]].forEach(([o, n]) => { o.count = n; o.instanceMatrix.needsUpdate = true; o.instanceColor.needsUpdate = true; });
  }
}

/* double allégé d'un maillage instancié, qui partage ses matrices : la lumière le voit pour l'ombre portée, l'oeil jamais */
export function doubleOmbre(c, o, parent) {
  const T = c.T, d = new T.InstancedMesh(new T.IcosahedronGeometry(1, c.tactile ? 0 : 1), new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), o.instanceMatrix.count);
  d.instanceMatrix = o.instanceMatrix; d.castShadow = true; d.frustumCulled = false; d.matrixAutoUpdate = false;
  d.onBeforeShadow = () => { d.count = o.count; }; d.onBeforeRender = () => { d.count = 0; }; parent.add(d); return d;
}

/* matrice d'un cylindre unité tendu le long de d, de longueur lg et de rayon r, écrite dans le tampon m à partir de k */
export function ecrireTige(m, k, x, y, z, dx, dy, dz, lg, r) {
  let ux, uy, uz; if (Math.abs(dz) < .95) { ux = dy; uy = -dx; uz = 0; } else { ux = 0; uy = dz; uz = -dy; }
  const l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l;
  const wx = uy * dz - uz * dy, wy = uz * dx - ux * dz, wz = ux * dy - uy * dx;
  m[k] = ux * r; m[k + 1] = uy * r; m[k + 2] = uz * r; m[k + 3] = 0; m[k + 4] = dx * lg; m[k + 5] = dy * lg; m[k + 6] = dz * lg; m[k + 7] = 0;
  m[k + 8] = wx * r; m[k + 9] = wy * r; m[k + 10] = wz * r; m[k + 11] = 0; m[k + 12] = x; m[k + 13] = y; m[k + 14] = z; m[k + 15] = 1;
}

/* --------------------------------------------------------------------------
   3. Billes instanciées : poser(i, x, y, z, r), teinter(i, couleur), puis envoyer()
   -------------------------------------------------------------------------- */
export function billes(c, parent, n, { segments = 20, ombre = false, recoit = true, geometrie = null, matiere = null } = {}) {
  const T = c.T, o = new T.InstancedMesh(geometrie || new T.SphereGeometry(1, segments, Math.round(segments * .68)), matiere || c.matiere('#ffffff'), n);
  o.instanceMatrix.setUsage(T.DynamicDrawUsage); o.instanceColor = new T.InstancedBufferAttribute(new Float32Array(n * 3).fill(1), 3); o.instanceColor.setUsage(T.DynamicDrawUsage);
  o.frustumCulled = false; o.receiveShadow = recoit; parent.add(o); if (ombre) doubleOmbre(c, o, parent);
  const m = o.instanceMatrix.array, q = o.instanceColor.array;
  for (let i = 0; i < n; i++) m[i * 16 + 15] = 1;
  return {
    maille: o, n,
    poser(i, x, y, z, r) { const k = i * 16; m[k] = m[k + 5] = m[k + 10] = r; m[k + 12] = x; m[k + 13] = y; m[k + 14] = z; },
    teinter(i, t) { q[i * 3] = t.r; q[i * 3 + 1] = t.g; q[i * 3 + 2] = t.b; },
    melanger(i, a, b, k) { q[i * 3] = a.r + (b.r - a.r) * k; q[i * 3 + 1] = a.g + (b.g - a.g) * k; q[i * 3 + 2] = a.b + (b.b - a.b) * k; },
    envoyer(couleurs) { o.instanceMatrix.needsUpdate = true; if (couleurs !== false) o.instanceColor.needsUpdate = true; }
  };
}

/* tiges instanciées : poser(i, ax, ay, az, bx, by, bz, r) */
export function tiges(c, parent, n, { cotes = 10, matiere = null, ombre = false } = {}) {
  const T = c.T, o = new T.InstancedMesh(new T.CylinderGeometry(1, 1, 1, cotes, 1, true), matiere || c.matiere('#ffffff'), n), m = o.instanceMatrix.array;
  o.instanceMatrix.setUsage(T.DynamicDrawUsage); o.frustumCulled = false; o.castShadow = ombre; o.receiveShadow = true; parent.add(o);
  return {
    maille: o, n,
    poser(i, ax, ay, az, bx, by, bz, r) { const dx = bx - ax, dy = by - ay, dz = bz - az, lg = Math.hypot(dx, dy, dz) || 1e-4; ecrireTige(m, i * 16, (ax + bx) / 2, (ay + by) / 2, (az + bz) / 2, dx / lg, dy / lg, dz / lg, lg, r); },
    envoyer() { o.instanceMatrix.needsUpdate = true; }
  };
}

/* --------------------------------------------------------------------------
   4. Formes d'atelier
   -------------------------------------------------------------------------- */
/* téléphone : des tours moins fins, l'oeil n'y voit rien à cette taille */
const ECO = matchMedia('(pointer: coarse)').matches;
/* pièce tournée : points [rayon, hauteur, arrondi facultatif], les angles arrondis sont échantillonnés pour prendre la lumière */
export function tournee(T, points, tours = 48, pas = 5) {
  const p = []; if (ECO) { tours = Math.round(tours * .62); pas = Math.min(pas, 2); }
  points.forEach(([x, y, r], i) => {
    const a = points[i - 1], b = points[i + 1];
    if (!r || !a || !b) { p.push(new T.Vector2(Math.max(0, x), y)); return; }
    const la = Math.hypot(a[0] - x, a[1] - y), lb = Math.hypot(b[0] - x, b[1] - y), ra = Math.min(r, la * .5), rb = Math.min(r, lb * .5);
    const ax = x + (a[0] - x) / la * ra, ay = y + (a[1] - y) / la * ra, bx = x + (b[0] - x) / lb * rb, by = y + (b[1] - y) / lb * rb;
    for (let k = 0; k <= pas; k++) { const t = k / pas, u = 1 - t; p.push(new T.Vector2(Math.max(0, u * u * ax + 2 * u * t * x + t * t * bx), u * u * ay + 2 * u * t * y + t * t * by)); }
  });
  return new T.LatheGeometry(p, tours);
}
/* disque épais posé sur y = 0 */
export const socle = (T, r, h, a = .06, tours = 64) => tournee(T, [[0, 0], [r, 0, a], [r, h, a], [0, h]], tours);
/* bloc aux coins et aux arêtes adoucis, posé sur y = 0 */
export function bloc(T, l, h, p, r = .08, b = .03) {
  const x = l / 2 - b, y = p / 2 - b, s = new T.Shape(), k = Math.min(r, x, y);
  s.moveTo(-x + k, -y); s.lineTo(x - k, -y); s.quadraticCurveTo(x, -y, x, -y + k); s.lineTo(x, y - k); s.quadraticCurveTo(x, y, x - k, y); s.lineTo(-x + k, y); s.quadraticCurveTo(-x, y, -x, y - k); s.lineTo(-x, -y + k); s.quadraticCurveTo(-x, -y, -x + k, -y);
  const g = new T.ExtrudeGeometry(s, { depth: h - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 3, curveSegments: 6 });
  g.rotateX(-Math.PI / 2); g.translate(0, b, 0); return g;
}
/* flacon à vis, posé sur y = 0 : corps en verre (paroi extérieure), bouchon strié, étiquette enroulée */
export const FLACON = { rayon: .5, haut: 1.32, col: .3, total: 1.72 };
export function flacon(T) {
  const R = FLACON.rayon;
  const corps = tournee(T, [[0, .02], [R - .02, .02, .09], [R, 1.02, .22], [FLACON.col, 1.3, .08], [FLACON.col, 1.46]], 44);
  const bouchon = tournee(T, [[0, 1.38], [.36, 1.38, .02], [.36, 1.72, .05], [0, 1.72]], 36);
  /* stries du bouchon : le rayon ondule le long du tour */
  const a = bouchon.attributes.position; if (!ECO) for (let i = 0; i < a.count; i++) { const x = a.getX(i), z = a.getZ(i), d = Math.hypot(x, z); if (d > .33) { const w = Math.atan2(z, x), k = 1 + .018 * Math.cos(w * 36); a.setX(i, x * k); a.setZ(i, z * k); } }
  bouchon.computeVertexNormals();
  return { corps, bouchon };
}
/* fiole conique, posée sur y = 0, haute de 1 à l'échelle 1 ; le contenu suit la même pente */
export const erlenmeyer = (T) => ({
  verre: tournee(T, [[0, .01], [.4, .01, .07], [.13, .7, .1], [.13, .96, .02], [.165, 1, .02]], 44),
  liquide: tournee(T, [[0, .03], [.375, .03, .06], [.255, .335], [0, .335]], 40)
});
/* fusionne des géométries indexées ou non (position et normale seulement) : une seule passe de dessin par matière */
export function fondre(T, liste) {
  const p = [], n = [];
  liste.forEach((g0) => { const g = g0.index ? g0.toNonIndexed() : g0; p.push(g.attributes.position.array); n.push(g.attributes.normal.array); });
  const coller = (l) => { const t = new Float32Array(l.reduce((s, a) => s + a.length, 0)); let k = 0; l.forEach((a) => { t.set(a, k); k += a.length; }); return t; };
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(coller(p), 3)); g.setAttribute('normal', new T.BufferAttribute(coller(n), 3)); return g;
}
export const deplacer = (g, x, y, z, ry = 0, e = 1) => { if (e !== 1) g.scale(e, e, e); if (ry) g.rotateY(ry); g.translate(x, y, z); return g; };

/* --------------------------------------------------------------------------
   5. Entre la scène et la page
   -------------------------------------------------------------------------- */
/* pose un élément HTML sur un point du monde ; renvoie vrai si le point est devant la caméra */
export function epingler(c, el, v, dx = 0, dy = 0) {
  v.project(c.camera); const vu = v.z < 1; el.style.transform = `translate3d(${((v.x * .5 + .5) * c.largeur + dx).toFixed(1)}px,${((.5 - v.y * .5) * c.hauteur + dy).toFixed(1)}px,0)`; return vu;
}
/* bouton qu'on tient : une fois tout de suite, puis de plus en plus vite ; clavier et lecteurs d'écran passent par le clic */
export function tenir(bouton, agir) {
  let minuterie = 0, tenu = false, attente = 340;
  const cadence = () => { agir(); attente = Math.max(130, attente * .84); minuterie = setTimeout(cadence, attente); };
  const lacher = () => { clearTimeout(minuterie); if (tenu) { tenu = false; bouton.classList.remove('est-tenu'); } };
  bouton.addEventListener('pointerdown', (e) => { if (e.button) return; tenu = true; attente = 340; bouton.classList.add('est-tenu'); agir(); minuterie = setTimeout(cadence, 420); });
  ['pointerup', 'pointerleave', 'pointercancel', 'blur'].forEach((n) => bouton.addEventListener(n, lacher));
  bouton.addEventListener('contextmenu', (e) => { if (tenu) e.preventDefault(); });
  bouton.addEventListener('click', (e) => { if (e.detail === 0) agir(); });
}
/* position de lecture dans une suite de blocs : 0 au milieu du premier moins une demi étape, k + .5 au milieu du bloc k */
export function lecture(blocs, repere = .5) {
  const h = innerHeight * repere; let s = 0;
  for (let i = 0; i < blocs.length; i++) { const r = blocs[i].getBoundingClientRect(); if (h >= r.bottom) s = i + 1; else { if (h > r.top) s = i + (h - r.top) / Math.max(1, r.height); break; } }
  return borne(s, 0, blocs.length);
}
