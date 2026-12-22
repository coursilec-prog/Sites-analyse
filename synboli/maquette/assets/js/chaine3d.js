/* Synboli, page Technologie : visualiseur 3D de chaîne de polymère et récit au défilement

   1. Géométrie de manuel des trois chaînes vinyliques (longueurs et angles de liaison usuels, zigzag tout trans)
   2. Programmes d'animation : polymérisation maillon après maillon, mue d'une famille à l'autre, retrait
   3. Scène WebGL (three est importé seulement si WebGL répond)
   4. Visualiseur [data-chaine3d] : sélecteur de famille, lecture, replis
   5. Récit au défilement de la page (GSAP et ScrollTrigger, contrat window.SynboliMotion)
   6. Démarrage

   Aucun texte visible n'est écrit ici : les noms sont dans le HTML, le script n'écrit que des chiffres.
   Replis : sans WebGL ou si l'import échoue, le dessin SVG de la page reste affiché et le sélecteur le change ;
   avec ?capture=1 ou prefers-reduced-motion, une seule image de la chaîne complète est rendue, sans boucle. */

const NAVIGATEUR = typeof document !== 'undefined';
const RACINE = NAVIGATEUR ? document.documentElement : null;
const RAD = Math.PI / 180;
const TAU = Math.PI * 2;
const borne = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const melange = (a, b, t) => a + (b - a) * t;
const sortieCube = (t) => 1 - Math.pow(1 - t, 3);
const entreeCube = (t) => t * t * t;
const entreeSortie = (t) => (t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const rebond = (t) => 1 + 2.4 * Math.pow(t - 1, 3) + 1.4 * Math.pow(t - 1, 2);
/* écart d'angle ramené entre un demi tour dans un sens et un demi tour dans l'autre */
const auPlusCourt = (a) => { a %= 2 * Math.PI; return a > Math.PI ? a - 2 * Math.PI : a < -Math.PI ? a + 2 * Math.PI : a; };

/* --------------------------------------------------------------------------
   1. Géométrie de manuel
   Unités : ångströms. L'axe de la chaîne est x, le zigzag du squelette est dans le plan xy.
   Motif j : carbone 2j (CH2, en bas) et carbone 2j+1 (carbone substitué, en haut).
   Les deux groupes du carbone substitué occupent les fentes A et B, de part et d'autre du plan du squelette ;
   pour le PMMA et le polystyrène ils alternent d'un motif au suivant (enchaînement syndiotactique).
   -------------------------------------------------------------------------- */
const L = { CC: 1.54, CH: 1.09, CF: 1.35, CAR: 1.51, CCO: 1.52, CO2: 1.21, CO1: 1.34, OC: 1.44, AR: 1.39, ARH: 1.08, VINYLE: 1.34 };
const ANGLE_CHAINE = 112 * RAD;
const PAS = L.CC * Math.sin(ANGLE_CHAINE / 2);
const HAUT = L.CC * Math.cos(ANGLE_CHAINE / 2) / 2;
const PHI = 54 * RAD;
const TETRA = [Math.cos(70.5 * RAD), Math.sin(70.5 * RAD)];
const AXE_Y = [0, 1, 0];
const AXE_U = [Math.sin(ANGLE_CHAINE / 2), Math.cos(ANGLE_CHAINE / 2), 0];
const BOUTS = { gauche: [-AXE_U[0], AXE_U[1], 0], droite: [AXE_U[0], -AXE_U[1], 0] };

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
const FAMILLES = {
  pmma: { A: 'methyle', B: 'ester', tactique: true, torsion: 0, rayon: 4.5, roulis: 1.1, bascule: .4, lacet: -29 * RAD },
  pvdf: { A: 'fluor', B: 'fluor', tactique: false, torsion: 0, rayon: 1.7, roulis: .62, bascule: .33, lacet: -27 * RAD },
  ps: { A: 'hydrogene', B: 'phenyle', tactique: true, torsion: 0, rayon: 5.65, roulis: 1.45, bascule: .32, lacet: -34 * RAD }
};

/* Construit n motifs. Chaque atome porte sa position dans la chaîne (pos) et dans le monomère libre et plan,
   double liaison C=C comprise, tel qu'il se présente avant l'addition (mono) */
function construire(nom, n) {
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

export const Geometrie = { construire, FAMILLES, BOUTS, PAS, HAUT, L };

/* --------------------------------------------------------------------------
   2. Programmes d'animation
   Un programme connaît ses acteurs (atomes, liaisons, cycles) et sait écrire leur état à l'instant t
   dans les tampons de la scène : evaluer(t, scene). Il tient aussi le compte des motifs en place.
   -------------------------------------------------------------------------- */
const RAYON_LIAISON = .068, RAYON_DOUBLE = .05, ECART_DOUBLE = .105;
const CADENCE = .46, T_APPROCHE = .62, T_REACTION = .5;       /* polymérisation : un monomère toutes les 0,46 s */
const DEPART = [3.3, -1.2, 1.5], ATTENTE = [BOUTS.droite[0] * .95, BOUTS.droite[1] * .95, 0];
const AXE_VRILLE = (() => { const a = [.35, .25, 1], n = Math.hypot(a[0], a[1], a[2]); return [a[0] / n, a[1] / n, a[2] / n]; })();
const ONDE = .1;                                             /* mue : décalage d'un motif au suivant */

function lierActeurs(chaine, index) {
  const liens = chaine.liaisons.map((l) => ({
    a: index.get(l.a), b: index.get(l.b), ref: l.ref ? index.get(l.ref) : -1,
    ordre: l.ordre, vinyle: !!l.vinyle, pont: !!l.pont, unite: l.unite
  }));
  const cycles = chaine.cycles.map((c) => ({
    ipso: index.get(c.parent), c1: index.get(c.parent + '.c1'), c3: index.get(c.parent + '.c3'), c5: index.get(c.parent + '.c5'), unite: c.unite
  }));
  return { liens, cycles };
}

/* écrit les liaisons et les cycles à partir des positions P et des échelles E des acteurs */
function ecrireLiens(scene, P, E, liens, cycles, facteur) {
  for (let i = 0; i < liens.length; i++) {
    const l = liens[i], a = l.a * 3, b = l.b * 3;
    let f = Math.min(E[l.a], E[l.b], 1), k = l.ordre === 2 ? 1 : 0;
    if (facteur) { const r = facteur(l); f *= r.f; if (l.vinyle) k = r.k; }
    if (f <= .002) continue;
    if (k > .02) {
      const r = l.ref * 3;
      let dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2];
      const lg = Math.hypot(dx, dy, dz) || 1; dx /= lg; dy /= lg; dz /= lg;
      let wx = P[r] - P[a], wy = P[r + 1] - P[a + 1], wz = P[r + 2] - P[a + 2];
      const s = wx * dx + wy * dy + wz * dz; wx -= s * dx; wy -= s * dy; wz -= s * dz;
      const lw = Math.hypot(wx, wy, wz) || 1, e = ECART_DOUBLE * k / lw, ray = melange(RAYON_LIAISON, RAYON_DOUBLE, k) * f;
      scene.lien(P[a] + wx * e, P[a + 1] + wy * e, P[a + 2] + wz * e, P[b] + wx * e, P[b + 1] + wy * e, P[b + 2] + wz * e, ray, 0);
      scene.lien(P[a] - wx * e, P[a + 1] - wy * e, P[a + 2] - wz * e, P[b] - wx * e, P[b + 1] - wy * e, P[b + 2] - wz * e, ray, 0);
    } else scene.lien(P[a], P[a + 1], P[a + 2], P[b], P[b + 1], P[b + 2], RAYON_LIAISON * f, 0);
  }
  for (let i = 0; i < cycles.length; i++) {
    const c = cycles[i], o = c.ipso * 3, a = c.c1 * 3, b = c.c5 * 3, p = c.c3 * 3;
    const f = Math.min(E[c.ipso], E[c.c1], E[c.c3], E[c.c5], 1);
    if (f <= .002) continue;
    const ux = P[a] - P[o], uy = P[a + 1] - P[o + 1], uz = P[a + 2] - P[o + 2];
    const vx = P[b] - P[o], vy = P[b + 1] - P[o + 1], vz = P[b + 2] - P[o + 2];
    scene.cycle((P[o] + P[p]) / 2, (P[o + 1] + P[p + 1]) / 2, (P[o + 2] + P[p + 2]) / 2, uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx, f);
  }
}

/* amorce de chaîne : trois tirets de plus en plus clairs, la chaîne continue */
const TIRETS = [[.2, .64, 0], [.78, .95, .42], [1.06, 1.15, .7]];
function ecrireAmorce(scene, P, i, dir, f) {
  if (f <= .002) return;
  const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
  for (const [d0, d1, ton] of TIRETS) {
    const m = (d0 + d1) / 2, demi = (d1 - d0) / 2 * f, a = m - demi, b = m + demi;
    scene.lien(x + dir[0] * a, y + dir[1] * a, z + dir[2] * a, x + dir[0] * b, y + dir[1] * b, z + dir[2] * b, RAYON_LIAISON, ton);
  }
}

/* 2.1 Polymérisation : chaque monomère arrive plan, avec sa double liaison, puis s'additionne au bout de la chaîne.
   La double liaison devient simple, les substituants se rabattent, la liaison avec le motif précédent se forme.
   À t infini le programme écrit la chaîne complète : il sert aussi de pose fixe. */
function programmeCroissance(chaine) {
  const { atomes, n } = chaine, N = atomes.length;
  const index = new Map(atomes.map((a, i) => [a.cle, i]));
  const { liens, cycles } = lierActeurs(chaine, index);
  const P = new Float32Array(3 * N), E = new Float32Array(N);
  const elements = atomes.map((a) => ELEMENTS[a.el]);
  const s = new Float32Array(n), e1 = new Float32Array(n), e2 = new Float32Array(n);
  const cs = new Float32Array(n), sn = new Float32Array(n);
  const ic1 = [], ic2 = [];
  for (let j = 0; j < n; j++) { ic1.push(index.get(j + '.C1')); ic2.push(index.get(j + '.C2')); }
  const etat = { f: 1, k: 0 };
  const facteur = (l) => {
    etat.f = l.pont ? e2[l.unite] : 1;
    etat.k = l.vinyle ? 1 - e2[l.unite] : 0;
    return etat;
  };
  return {
    duree: (n - 1) * CADENCE + T_APPROCHE + T_REACTION + .15,
    compte: 0, presents: 0, n,
    evaluer(t, scene) {
      let compte = 0, presents = 0;
      for (let j = 0; j < n; j++) {
        const tau = t - j * CADENCE;
        s[j] = tau <= 0 ? 0 : rebond(borne(tau / (T_APPROCHE * .62)));
        e1[j] = tau <= 0 ? 0 : sortieCube(borne(tau / T_APPROCHE));
        e2[j] = tau <= 0 ? 0 : entreeSortie(borne((tau - T_APPROCHE) / T_REACTION));
        const angle = (1 - e1[j]) * (j % 2 ? -1.05 : 1.05);
        cs[j] = Math.cos(angle); sn[j] = Math.sin(angle);
        if (e2[j] > .5) compte++;
        presents += e1[j];
      }
      /* le cadrage garde un peu d'avance sur la chaîne tant qu'un monomère arrive encore */
      this.compte = compte; this.presents = presents + .7 * (1 - e2[n - 1]);
      for (let i = 0; i < N; i++) {
        const a = atomes[i], j = a.unite, el = elements[i], k = i * 3;
        if (s[j] <= 0) { E[i] = 0; P[k] = a.mono[0]; P[k + 1] = a.mono[1]; P[k + 2] = a.mono[2]; continue; }
        let x = a.pos[0], y = a.pos[1], z = a.pos[2];
        if (e2[j] < 1) {
          /* pose du monomère : vrille autour de son centre, puis approche, puis attente au contact */
          const cx = (2 * j + .5) * PAS, c = cs[j], si = sn[j], u = AXE_VRILLE;
          const vx = a.mono[0] - cx, vy = a.mono[1], vz = a.mono[2];
          const d = (u[0] * vx + u[1] * vy + u[2] * vz) * (1 - c);
          const reste = 1 - e1[j], sz = j % 2 ? -1 : 1;
          const mx = cx + vx * c + (u[1] * vz - u[2] * vy) * si + u[0] * d + ATTENTE[0] + DEPART[0] * reste;
          const my = vy * c + (u[2] * vx - u[0] * vz) * si + u[1] * d + ATTENTE[1] + DEPART[1] * reste;
          const mz = vz * c + (u[0] * vy - u[1] * vx) * si + u[2] * d + DEPART[2] * reste * sz;
          x = melange(mx, x, e2[j]); y = melange(my, y, e2[j]); z = melange(mz, z, e2[j]);
        }
        P[k] = x; P[k + 1] = y; P[k + 2] = z; E[i] = s[j];
        scene.atome(x, y, z, el.rayon * s[j], el.couleur);
      }
      ecrireLiens(scene, P, E, liens, cycles, facteur);
      ecrireAmorce(scene, P, ic1[0], BOUTS.gauche, e2[0]);
      for (let j = 0; j < n; j++) ecrireAmorce(scene, P, ic2[j], BOUTS.droite, e2[j] * (1 - (j + 1 < n ? e2[j + 1] : 0)));
    }
  };
}

/* 2.2 Mue : même squelette, groupes latéraux différents. Les atomes communs glissent et changent de teinte,
   les anciens groupes se replient vers le carbone qui les porte, les nouveaux en sortent, motif après motif. */
function programmeMue(X, Y) {
  const n = Y.n;
  const mx = new Map(X.atomes.map((a) => [a.cle, a])), my = new Map(Y.atomes.map((a) => [a.cle, a]));
  const remonte = (cle, carte, autre) => {
    let a = carte.get(cle), prof = 0;
    while (a && !autre.has(a.cle)) { a = carte.get(a.parent); prof++; }
    return { atome: a ? autre.get(a.cle) : null, prof };
  };
  const cles = Array.from(new Set([...mx.keys(), ...my.keys()]));
  let profMax = 1;
  const acteurs = cles.map((cle) => {
    const x = mx.get(cle), y = my.get(cle);
    if (x && y) return { p0: x.pos, p1: y.pos, e0: ELEMENTS[x.el], e1: ELEMENTS[y.el], sorte: 0, unite: x.unite, prof: 0 };
    if (x) {
      const r = remonte(cle, mx, my);
      profMax = Math.max(profMax, r.prof);
      return { p0: x.pos, p1: r.atome.pos, e0: ELEMENTS[x.el], e1: ELEMENTS[x.el], sorte: -1, unite: x.unite, prof: r.prof };
    }
    const r = remonte(cle, my, mx);
    return { p0: r.atome.pos, p1: y.pos, e0: ELEMENTS[y.el], e1: ELEMENTS[y.el], sorte: 1, unite: y.unite, prof: r.prof };
  });
  const index = new Map(cles.map((c, i) => [c, i]));
  const unis = new Map();
  for (const ch of [X, Y]) for (const l of ch.liaisons) unis.set(l.a + '|' + l.b, l);
  const liens = lierActeurs({ liaisons: Array.from(unis.values()), cycles: [] }, index).liens;
  const cycles = lierActeurs({ liaisons: [], cycles: X.cycles.concat(Y.cycles) }, index).cycles;
  const N = acteurs.length, P = new Float32Array(3 * N), E = new Float32Array(N), teinte = [0, 0, 0];
  const iGauche = index.get('0.C1'), iDroite = index.get((n - 1) + '.C2');
  let profArrivee = 1;
  acteurs.forEach((a) => { if (a.sorte === 1) profArrivee = Math.max(profArrivee, a.prof); });
  return {
    duree: (n - 1) * ONDE + .3 + profArrivee * .06 + .52, compte: 0, presents: n, n,
    evaluer(t, scene) {
      let compte = 0;
      for (let j = 0; j < n; j++) if (t >= j * ONDE + .5) compte++;
      this.compte = compte;
      for (let i = 0; i < N; i++) {
        const a = acteurs[i], t0 = a.unite * ONDE, k = i * 3;
        let e, ech, ray, c = a.e0.couleur;
        if (a.sorte === 0) {
          e = entreeSortie(borne((t - t0 - .08) / .52)); ech = 1;
          ray = melange(a.e0.rayon, a.e1.rayon, e);
          if (a.e0 !== a.e1) {
            teinte[0] = melange(a.e0.couleur[0], a.e1.couleur[0], e); teinte[1] = melange(a.e0.couleur[1], a.e1.couleur[1], e);
            teinte[2] = melange(a.e0.couleur[2], a.e1.couleur[2], e); c = teinte;
          }
        } else if (a.sorte < 0) {
          e = entreeCube(borne((t - t0 - (profMax - a.prof) * .03) / .34)); ech = 1 - e; ray = a.e0.rayon * ech;
        } else {
          const u = borne((t - t0 - .26 - a.prof * .06) / .5);
          e = sortieCube(u); ech = u <= 0 ? 0 : rebond(u); ray = a.e0.rayon * ech;
        }
        const x = melange(a.p0[0], a.p1[0], e), y = melange(a.p0[1], a.p1[1], e), z = melange(a.p0[2], a.p1[2], e);
        P[k] = x; P[k + 1] = y; P[k + 2] = z; E[i] = ech;
        if (ech > .002) scene.atome(x, y, z, ray, c);
      }
      ecrireLiens(scene, P, E, liens, cycles, null);
      ecrireAmorce(scene, P, iGauche, BOUTS.gauche, 1);
      ecrireAmorce(scene, P, iDroite, BOUTS.droite, 1);
    }
  };
}

/* 2.3 Retrait : la chaîne se défait du bout vers l'origine, avant une nouvelle polymérisation */
function programmeRetrait(chaine, jusque) {
  const { atomes } = chaine, N = atomes.length, n = Math.min(chaine.n, Math.max(1, jusque || chaine.n));
  const index = new Map(atomes.map((a, i) => [a.cle, i]));
  const { liens, cycles } = lierActeurs(chaine, index);
  const P = new Float32Array(3 * N), E = new Float32Array(N), f = new Float32Array(chaine.n);
  atomes.forEach((a, i) => { P[i * 3] = a.pos[0]; P[i * 3 + 1] = a.pos[1]; P[i * 3 + 2] = a.pos[2]; });
  const i0 = index.get('0.C1'), iFin = index.get((n - 1) + '.C2');
  return {
    duree: (n - 1) * .035 + .3, compte: n, presents: n, n: chaine.n,
    evaluer(t, scene) {
      let compte = 0;
      for (let j = 0; j < chaine.n; j++) {
        f[j] = j >= n ? 0 : 1 - entreeCube(borne((t - (n - 1 - j) * .035) / .28));
        if (f[j] > .5) compte++;
      }
      this.compte = compte; this.presents = Math.max(1.6, n * (1 - borne(t / this.duree) * .4));
      for (let i = 0; i < N; i++) {
        const a = atomes[i], el = ELEMENTS[a.el];
        E[i] = f[a.unite];
        if (E[i] > .002) scene.atome(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], el.rayon * E[i], el.couleur);
      }
      ecrireLiens(scene, P, E, liens, cycles, null);
      ecrireAmorce(scene, P, i0, BOUTS.gauche, f[0]);
      ecrireAmorce(scene, P, iFin, BOUTS.droite, f[n - 1]);
    }
  };
}

/* --------------------------------------------------------------------------
   3. Scène WebGL
   Rendu mat et graphique : aplats, ombrage doux, filet de contour d'épaisseur constante à l'écran,
   liseré de la couleur du fond autour de chaque objet (ce qui passe derrière est interrompu, comme sur une planche),
   brume légère vers le fond. Trois maillages instanciés (atomes, liaisons, cycles), six appels de dessin.
   -------------------------------------------------------------------------- */
const ELEMENTS = {
  C: { rayon: .37, couleur: [.082, .098, .11] },
  H: { rayon: .225, couleur: [1, 1, 1] },
  O: { rayon: .34, couleur: [.612, .141, .204] },
  F: { rayon: .325, couleur: [.459, .604, .671] }
};
const MAX_ATOMES = 340, MAX_LIENS = 460, MAX_CYCLES = 24;
const CHAMP = 24, LACET = -29 * RAD, ELEVATION = 11 * RAD;
/* la chaîne ne fait pas de tour complet : vue par la tranche, elle devient illisible. Elle se balance lentement
   autour de son axe, de part et d'autre de sa vue de repos (amplitude par famille), et reste ainsi toujours lisible */
const VITESSE_BASCULE = .39;

const GLSL_COMMUN = `
uniform float uCoque; uniform float uPixel;
varying vec3 vN; varying vec3 vV; varying float vProf;`;
const GLSL_ATOME = GLSL_COMMUN + `
attribute vec3 iPos; attribute float iRad; attribute vec3 iCol;
varying vec3 vCol;
void main() {
  vec4 centre = modelViewMatrix * vec4(iPos, 1.0);
  float r = iRad > 0.0005 ? iRad + uCoque * uPixel * -centre.z : 0.0;
  vec3 n = normalize(normalMatrix * normal);
  vec4 mv = centre + vec4(n * r, 0.0);
  vN = n; vV = -mv.xyz; vCol = iCol; vProf = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const GLSL_LIEN = GLSL_COMMUN + `
attribute vec3 iA; attribute vec3 iB; attribute float iRad; attribute float iTon;
varying vec3 vCol;
void main() {
  vec3 a = (modelViewMatrix * vec4(iA, 1.0)).xyz, b = (modelViewMatrix * vec4(iB, 1.0)).xyz;
  vec3 axe = b - a; float lg = length(axe);
  vec3 d = lg > 0.00001 ? axe / lg : vec3(0.0, 1.0, 0.0);
  vec3 ref = abs(d.z) < 0.95 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
  vec3 u = normalize(cross(d, ref)), w = cross(u, d);
  vec3 c = mix(a, b, position.y + 0.5);
  float r = iRad > 0.0005 ? iRad + uCoque * uPixel * -c.z : 0.0;
  vec3 p = c + (u * position.x + w * position.z) * r;
  vN = u * normal.x + w * normal.z + d * normal.y; vV = -p; vCol = vec3(iTon); vProf = -p.z;
  gl_Position = projectionMatrix * vec4(p, 1.0);
}`;
const GLSL_CYCLE = GLSL_COMMUN + `
attribute vec3 iPos; attribute vec3 iNor; attribute float iEch;
varying vec3 vCol;
void main() {
  vec3 n = normalize(iNor);
  vec3 ref = abs(n.y) < 0.95 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
  vec3 t1 = normalize(cross(n, ref)), t2 = cross(n, t1);
  vec4 mv = modelViewMatrix * vec4(iPos + (t1 * position.x + t2 * position.y + n * position.z) * iEch, 1.0);
  vN = normalMatrix * (t1 * normal.x + t2 * normal.y + n * normal.z); vV = -mv.xyz; vCol = vec3(0.0); vProf = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const GLSL_BRUME = `
uniform vec3 uFond; uniform vec2 uBrume;
varying vec3 vN; varying vec3 vV; varying vec3 vCol; varying float vProf;
float brume() { return smoothstep(uBrume.x, uBrume.y, vProf) * 0.46; }`;
/* atome : aplat, demi Lambert adouci, côté éclairé relevé sur les teintes sombres, bord un peu plus dense sur les teintes claires */
const GLSL_PLEIN = GLSL_BRUME + `
uniform vec3 uLum;
void main() {
  vec3 n = normalize(vN), v = normalize(vV);
  float l = dot(n, uLum) * 0.5 + 0.5;
  float clair = dot(vCol, vec3(0.299, 0.587, 0.114));
  vec3 c = vCol * mix(0.8, 1.0, smoothstep(0.12, 0.88, l));
  c += (1.0 - clair) * 0.1 * smoothstep(0.42, 1.0, l);
  float bord = 1.0 - max(dot(n, v), 0.0);
  c *= 1.0 - 0.16 * bord * bord * clair;
  gl_FragColor = vec4(mix(c, uFond, brume()), 1.0);
}`;
/* liaison et cycle : encre, éclaircie par iTon (amorces) */
const GLSL_TRAIT = GLSL_BRUME + `
uniform vec3 uEncre;
void main() {
  vec3 c = mix(uEncre, uFond, vCol.x);
  gl_FragColor = vec4(mix(c, uFond, brume()), 1.0);
}`;
/* coque : contour à l'encre ou liseré de la couleur du fond */
const GLSL_COQUE = GLSL_BRUME + `
uniform vec3 uEncre; uniform float uFondu;
void main() {
  gl_FragColor = vec4(mix(mix(uEncre, uFond, brume()), uFond, uFondu), 1.0);
}`;

class Scene {
  constructor(T, hote, fond, encre) {
    this.T = T;
    this.hote = hote;
    const toile = this.toile = document.createElement('canvas');
    toile.className = 'ch3-toile__gl';
    toile.setAttribute('aria-hidden', 'true');
    this.rendu = new T.WebGLRenderer({ canvas: toile, antialias: true, alpha: false, stencil: false, powerPreference: 'default' });
    this.rendu.setClearColor(new T.Color().setRGB(fond[0], fond[1], fond[2], T.SRGBColorSpace), 1);
    this.monde = new T.Scene();
    this.camera = new T.PerspectiveCamera(CHAMP, 2, 1, 200);
    this.pivot = new T.Group();
    this.axe = new T.Group();
    this.corps = new T.Group();
    this.monde.add(this.pivot); this.pivot.add(this.axe); this.axe.add(this.corps);
    this.pivot.rotation.order = 'XYZ';

    const communs = {
      uPixel: { value: .001 }, uFond: { value: new T.Vector3(fond[0], fond[1], fond[2]) }, uBrume: { value: new T.Vector2(30, 60) },
      uEncre: { value: new T.Vector3(encre[0], encre[1], encre[2]) }, uLum: { value: new T.Vector3(-.42, .78, .46).normalize() }
    };
    this.uniformes = communs;
    const matiere = (sommets, fragments, coque, fondu, dos) => new T.ShaderMaterial({
      uniforms: Object.assign({ uCoque: { value: coque }, uFondu: { value: fondu } }, communs),
      vertexShader: sommets, fragmentShader: fragments, side: dos ? T.BackSide : T.FrontSide
    });
    const instancie = (base, attributs) => {
      const g = new T.InstancedBufferGeometry();
      g.index = base.index;
      g.setAttribute('position', base.attributes.position);
      g.setAttribute('normal', base.attributes.normal);
      const tampons = {};
      for (const [nom, taille, max] of attributs) {
        const a = new T.InstancedBufferAttribute(new Float32Array(taille * max), taille);
        a.setUsage(T.DynamicDrawUsage);
        g.setAttribute(nom, a);
        tampons[nom] = a;
      }
      g.instanceCount = 0;
      return { g, tampons };
    };
    const maille = (g, m) => { const o = new T.Mesh(g, m); o.frustumCulled = false; this.corps.add(o); return o; };

    this.contour = 1.15; this.lisere = 3.1;
    const atomes = this.gAtomes = instancie(new T.SphereGeometry(1, 36, 22), [['iPos', 3, MAX_ATOMES], ['iRad', 1, MAX_ATOMES], ['iCol', 3, MAX_ATOMES]]);
    const liens = this.gLiens = instancie(new T.CylinderGeometry(1, 1, 1, 16, 1, false), [['iA', 3, MAX_LIENS], ['iB', 3, MAX_LIENS], ['iRad', 1, MAX_LIENS], ['iTon', 1, MAX_LIENS]]);
    const cycles = this.gCycles = instancie(new T.TorusGeometry(.78, .03, 8, 64), [['iPos', 3, MAX_CYCLES], ['iNor', 3, MAX_CYCLES], ['iEch', 1, MAX_CYCLES]]);
    this.coques = [
      maille(atomes.g, matiere(GLSL_ATOME, GLSL_COQUE, this.lisere, 1, true)),
      maille(atomes.g, matiere(GLSL_ATOME, GLSL_COQUE, this.contour, 0, true)),
      maille(liens.g, matiere(GLSL_LIEN, GLSL_COQUE, this.lisere - .6, 1, true))
    ];
    maille(atomes.g, matiere(GLSL_ATOME, GLSL_PLEIN, 0, 0, false));
    maille(liens.g, matiere(GLSL_LIEN, GLSL_TRAIT, 0, 0, false));
    maille(cycles.g, matiere(GLSL_CYCLE, GLSL_TRAIT, 0, 0, false));

    this.nA = 0; this.nL = 0; this.nC = 0;
    this.lacetRepos = LACET; this.lacet = LACET; this.vLacet = 0; this.roulis = .5; this.vRoulis = 0;
    this.distance = 40; this.centre = 0; this.haut = 0; this.cadrePret = false;
    this.largeur = 1; this.hauteur = 1; this.densite = 1; this.marge = 0;
  }

  teindre(fond, encre) {
    this.rendu.setClearColor(new this.T.Color().setRGB(fond[0], fond[1], fond[2], this.T.SRGBColorSpace), 1);
    this.uniformes.uFond.value.set(fond[0], fond[1], fond[2]);
    this.uniformes.uEncre.value.set(encre[0], encre[1], encre[2]);
  }

  /* écriture des tampons */
  debut() { this.nA = 0; this.nL = 0; this.nC = 0; }
  atome(x, y, z, r, c) {
    if (this.nA >= MAX_ATOMES) return;
    const t = this.gAtomes.tampons, i = this.nA++;
    t.iPos.array[i * 3] = x; t.iPos.array[i * 3 + 1] = y; t.iPos.array[i * 3 + 2] = z;
    t.iRad.array[i] = r;
    t.iCol.array[i * 3] = c[0]; t.iCol.array[i * 3 + 1] = c[1]; t.iCol.array[i * 3 + 2] = c[2];
  }
  lien(ax, ay, az, bx, by, bz, r, ton) {
    if (this.nL >= MAX_LIENS) return;
    const t = this.gLiens.tampons, i = this.nL++;
    t.iA.array[i * 3] = ax; t.iA.array[i * 3 + 1] = ay; t.iA.array[i * 3 + 2] = az;
    t.iB.array[i * 3] = bx; t.iB.array[i * 3 + 1] = by; t.iB.array[i * 3 + 2] = bz;
    t.iRad.array[i] = r; t.iTon.array[i] = ton;
  }
  cycle(x, y, z, nx, ny, nz, ech) {
    if (this.nC >= MAX_CYCLES) return;
    const t = this.gCycles.tampons, i = this.nC++;
    t.iPos.array[i * 3] = x; t.iPos.array[i * 3 + 1] = y; t.iPos.array[i * 3 + 2] = z;
    t.iNor.array[i * 3] = nx; t.iNor.array[i * 3 + 1] = ny; t.iNor.array[i * 3 + 2] = nz;
    t.iEch.array[i] = ech;
  }
  fin() {
    for (const [g, n] of [[this.gAtomes, this.nA], [this.gLiens, this.nL], [this.gCycles, this.nC]]) {
      for (const nom in g.tampons) g.tampons[nom].needsUpdate = true;
      g.g.instanceCount = n;
    }
  }

  tailler(largeur, hauteur, densite, marge) {
    this.largeur = Math.max(1, largeur); this.hauteur = Math.max(1, hauteur); this.densite = densite; this.marge = marge || 0;
    this.rendu.setPixelRatio(densite);
    this.rendu.setSize(this.largeur, this.hauteur, false);
    this.camera.aspect = this.largeur / this.hauteur;
    this.camera.updateProjectionMatrix();
    this.uniformes.uPixel.value = 2 * Math.tan(CHAMP * RAD / 2) / (this.hauteur * densite);
    this.coques[0].material.uniforms.uCoque.value = this.lisere * densite;
    this.coques[1].material.uniforms.uCoque.value = this.contour * densite;
    this.coques[2].material.uniforms.uCoque.value = (this.lisere - .6) * densite;
  }

  /* cadrage : la chaîne fuit vers le fond (lacet) et plonge un peu (élévation), son bout proche paraît donc plus grand
     et plus bas. On cherche la distance, le décalage le long de l'axe et le décalage vertical qui centrent et remplissent
     la scène pour m motifs en place et un encombrement latéral donné, marges comprises */
  viser(m, rayon) {
    const demi = Math.max(1, 2 * m - 1) * PAS / 2 + 1.25, c = Math.cos(this.lacetRepos), s = Math.abs(Math.sin(this.lacetRepos));
    const se = Math.sin(ELEVATION), ce = Math.cos(ELEVATION), R = rayon + .45, lat = rayon * s * .6 + .5;
    const tanV = Math.tan(CHAMP * RAD / 2), tanH = tanV * this.camera.aspect;
    const fy = Math.max(.3, 1 - 2 * this.marge / this.hauteur), fx = Math.max(.5, 1 - 44 / this.largeur);
    let d = 40, glisse = 0, haut = 0;
    for (let i = 0; i < 5; i++) {
      glisse = -(Math.sqrt(d * d + 4 * s * s * demi * demi) - d) / (2 * s || 1);
      const tp = demi + glisse, tl = demi - glisse, zp = d - tp * s * ce, zl = d + tl * s * ce;
      const x = (tp * c + lat) / zp;
      const y1 = (-tp * s * se + R) / zp, y2 = (-tp * s * se - R) / zp, y3 = (tl * s * se + R) / zl, y4 = (tl * s * se - R) / zl;
      const yh = Math.max(y1, y3), yb = Math.min(y2, y4);
      haut = -(yh + yb) / 2;
      d *= Math.max(x / (tanH * fx), (yh - yb) / 2 / (tanV * fy));
    }
    return { d, centre: Math.max(1, 2 * m - 1) * PAS / 2 - glisse, haut: haut * d, portee: demi * s + rayon };
  }
  cadrer(m, rayon, dt) {
    const v = this.viser(m, rayon), k = this.cadrePret && dt > 0 ? 1 - Math.exp(-dt * 2.6) : 1;
    this.distance += (v.d - this.distance) * k;
    this.centre += (v.centre - this.centre) * k;
    this.haut += (v.haut - this.haut) * k;
    this.cadrePret = true;
    this.camera.position.set(0, 0, this.distance);
    this.pivot.position.y = this.haut;
    this.corps.position.x = -this.centre;
    this.uniformes.uBrume.value.set(this.distance - v.portee * .55, this.distance + v.portee * 1.25);
  }
  orienter() {
    this.pivot.rotation.set(ELEVATION, this.lacet, 0);
    this.axe.rotation.x = this.roulis;
  }
  rendre() { this.orienter(); this.rendu.render(this.monde, this.camera); }
}

/* --------------------------------------------------------------------------
   4. Visualiseur
   -------------------------------------------------------------------------- */
const mouvement = () => {
  const m = NAVIGATEUR && window.SynboliMotion;
  if (m && typeof m.actif === 'boolean') return m.actif;
  return !(RACINE.classList.contains('capture') || /[?&]capture=1/.test(location.search) ||
    (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches));
};
const quandPret = (fn) => {
  const m = window.SynboliMotion;
  if (m && typeof m.surPret === 'function') m.surPret(fn); else fn();
};
const deuxChiffres = (n) => (n < 10 ? '0' : '') + n;
function couleurCss(texte, defaut) {
  const m = /rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/.exec(texte || '');
  if (m) return [m[1] / 255, m[2] / 255, m[3] / 255];
  const h = /#([0-9a-f]{6})/i.exec(texte || '');
  if (h) return [parseInt(h[1].slice(0, 2), 16) / 255, parseInt(h[1].slice(2, 4), 16) / 255, parseInt(h[1].slice(4, 6), 16) / 255];
  return defaut;
}
function webglDisponible() {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    if (!gl) return false;
    const perte = gl.getExtension('WEBGL_lose_context');
    if (perte) perte.loseContext();
    return true;
  } catch (e) { return false; }
}

const mesures = { images: 0, moyenne: 0, max: 0 };

class Visualiseur {
  constructor(el) {
    this.el = el;
    this.hote = el.querySelector('[data-ch3-toile]');
    this.choix = Array.from(el.querySelectorAll('[data-ch3-choix]'));
    this.nombre = el.querySelector('[data-ch3-n]');
    this.description = el.querySelector('[data-ch3-description]');
    this.rejouer = el.querySelector('[data-ch3-rejouer]');
    this.famille = el.getAttribute('data-ch3-famille') || 'pmma';
    this.anime = mouvement();
    this.scene = null; this.chaine = null; this.file = []; this.programme = null; this.temps = 0;
    this.visible = false; this.proche = false; this.entre = false; this.trame = 0; this.avant = 0;
    this.saisie = null; this.repos = 0; this.compte = -1; this.rayon = FAMILLES[this.famille].rayon;
    this.bascule = 0; this.ecart = 0;
    this.n = 8;
    this.choix.forEach((b) => b.addEventListener('click', () => this.choisir(b.getAttribute('data-ch3-choix'))));
    if (this.rejouer) this.rejouer.addEventListener('click', () => this.repolymeriser());
    this.afficher(this.famille);
    if (!this.hote || !webglDisponible()) { this.etat('repli'); return; }
    this.etat(this.anime ? 'attente' : 'provisoire');
    this.observer();
  }

  etat(nom) { this.el.setAttribute('data-ch3-etat', nom); }

  /* textes et dessins de la famille choisie : tout est déjà dans la page, on ne fait que montrer */
  afficher(nom) {
    this.el.setAttribute('data-ch3-famille', nom);
    this.choix.forEach((b) => {
      const oui = b.getAttribute('data-ch3-choix') === nom;
      b.setAttribute('aria-pressed', oui ? 'true' : 'false');
      if (oui && this.description && b.getAttribute('data-texte')) this.description.textContent = b.getAttribute('data-texte');
    });
    /* toggleAttribute : la propriété hidden n'existe pas sur les éléments SVG */
    this.el.querySelectorAll('[data-ch3-pour]').forEach((e) => e.toggleAttribute('hidden', e.getAttribute('data-ch3-pour') !== nom));
    const presents = new Set(Geometrie.construire(nom, 1).atomes.map((a) => a.el));
    this.el.querySelectorAll('[data-ch3-atome]').forEach((e) => e.classList.toggle('est-absent', !presents.has(e.getAttribute('data-ch3-atome'))));
  }
  compter(n) {
    if (n === this.compte || !this.nombre) return;
    this.compte = n;
    this.nombre.textContent = deuxChiffres(n);
  }

  choisir(nom) {
    if (!FAMILLES[nom] || nom === this.famille) return;
    const avant = this.chaine;
    /* la vue de repos change avec la famille : l'écart est repris pour que la chaîne ne saute pas */
    const tangage = Math.sin(this.bascule);
    this.ecart += FAMILLES[this.famille].roulis + FAMILLES[this.famille].bascule * tangage - FAMILLES[nom].roulis - FAMILLES[nom].bascule * tangage;
    this.famille = nom;
    this.afficher(nom);
    if (!this.scene) return;
    this.chaine = construire(nom, this.n);
    this.scene.lacetRepos = FAMILLES[nom].lacet;
    if (!this.saisie) this.repos = 3;
    if (!this.anime) { this.poser(true); return; }
    if (!this.entre) { this.entrer(); return; }
    const enCroissance = this.programme && this.programme.sorte === 'croissance';
    if (enCroissance || !avant || avant.n !== this.n) {
      this.jouer([Object.assign(programmeRetrait(avant || this.chaine, this.programme ? this.programme.compte + 1 : 0), { sorte: 'retrait', rayon: this.rayon }), this.croissance()]);
    } else {
      this.jouer([Object.assign(programmeMue(avant, this.chaine), { sorte: 'mue', rayon: FAMILLES[nom].rayon })]);
    }
  }
  croissance() { return Object.assign(programmeCroissance(this.chaine), { sorte: 'croissance', rayon: FAMILLES[this.famille].rayon }); }
  repolymeriser() {
    if (!this.scene || !this.anime || !this.chaine) return;
    const fait = this.programme ? this.programme.compte + 1 : this.n;
    this.jouer([Object.assign(programmeRetrait(this.chaine, fait), { sorte: 'retrait', rayon: this.rayon }), this.croissance()]);
  }
  jouer(file) {
    this.file = file;
    this.programme = this.file.shift();
    this.temps = 0;
    this.relancer();
  }

  /* pose de la chaîne complète ; fige : vue de repos, cadrage immédiat et rendu d'une seule image */
  poser(fige) {
    const s = this.scene;
    this.file = []; this.programme = null;
    s.debut();
    programmeCroissance(this.chaine).evaluer(Infinity, s);
    s.fin();
    this.compter(this.n);
    if (!fige) return;
    this.rayon = FAMILLES[this.famille].rayon;
    if (!this.anime) { s.roulis = FAMILLES[this.famille].roulis; s.lacet = s.lacetRepos; }
    s.cadrer(this.n, this.rayon, 0);
    s.rendre();
  }

  observer() {
    const charger = () => { if (!this.charge) { this.charge = true; this.importer(); } };
    if (!('IntersectionObserver' in window) || !this.anime) { this.proche = true; charger(); }
    if (!('IntersectionObserver' in window)) { this.visible = true; return; }
    new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) charger(); }, { rootMargin: '900px 0px' }).observe(this.hote);
    new IntersectionObserver((e) => {
      const x = e[e.length - 1];
      this.visible = x.isIntersecting;
      if (x.isIntersecting && x.intersectionRatio >= .3) this.entrer();
      this.relancer();
    }, { threshold: [0, .3] }).observe(this.hote);
    document.addEventListener('visibilitychange', () => this.relancer());
    document.addEventListener('synboli:theme', () => this.repeindre());
  }

  async importer() {
    let T;
    try { T = await import('../vendor/three/three.module.min.js'); } catch (e) { this.etat('repli'); return; }
    try { this.monter(T); } catch (e) { this.demonter(); this.etat('repli'); }
  }

  /* couleurs du thème en cours : fond de la figure, trait des liaisons et des contours, teinte de chaque atome (--mol-… de style.css) */
  couleurs() {
    const style = getComputedStyle(this.hote), lire = (nom, defaut) => couleurCss(style.getPropertyValue(nom), defaut);
    for (const [e, nom] of [['C', '--mol-carbone'], ['H', '--mol-hydrogene'], ['O', '--mol-oxygene'], ['F', '--mol-fluor']]) {
      ELEMENTS[e].couleur = lire(nom, ELEMENTS[e].couleur);
    }
    return { fond: lire('--ch3-fond', [.953, .965, .969]), trait: lire('--mol-trait', [.153, .157, .212]) };
  }
  /* changement de thème : mêmes atomes, mêmes places, nouvelles teintes, et une image rendue tout de suite */
  repeindre() {
    const s = this.scene;
    if (!s || this.perdu) return;
    const avant = Object.values(ELEMENTS).map((e) => e.couleur.map(Math.fround));
    const { fond, trait } = this.couleurs(), apres = Object.values(ELEMENTS).map((e) => e.couleur);
    s.teindre(fond, trait);
    const c = s.gAtomes.tampons.iCol;
    for (let i = 0; i < s.nA; i++) {
      const k = avant.findIndex((a) => a[0] === c.array[i * 3] && a[1] === c.array[i * 3 + 1] && a[2] === c.array[i * 3 + 2]);
      if (k >= 0) c.array.set(apres[k], i * 3);
    }
    c.needsUpdate = true;
    if (this.chaine) s.rendre();
  }

  /* scène neuve : couleurs lues dans la feuille de style, toile ajoutée à la page, écoute de la perte de contexte */
  creer(T) {
    const { fond, trait } = this.couleurs();
    const s = this.scene = new Scene(T, this.hote, fond, trait);
    this.hote.appendChild(s.toile);
    s.toile.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.perdu = true; this.saisie = null;
      this.el.classList.remove('est-saisi');
      this.arreter();
      this.etat('repli');
    });
    s.toile.addEventListener('webglcontextrestored', () => this.restaurer());
    s.roulis = FAMILLES[this.famille].roulis;
    s.lacetRepos = s.lacet = FAMILLES[this.famille].lacet;
    if (this.anime) this.gestes();
    this.mesurer(true);
    return s;
  }

  monter(T) {
    const s = this.creer(T);
    if ('ResizeObserver' in window) new ResizeObserver(() => this.mesurer()).observe(this.hote);
    else window.addEventListener('resize', () => this.mesurer());
    this.chaine = construire(this.famille, this.n);
    if (this.anime) {
      s.debut(); s.fin();
      s.cadrer(1.6, this.rayon, 0);
      s.rendre();
      this.etat('pret');
      if (this.entreeDue) this.entrer();
    } else {
      this.poser(true);
      this.etat('fige');
    }
  }

  /* contexte rendu par le navigateur : plutôt que de réparer l'ancienne scène, on en reconstruit une neuve
     (nouvelle toile, mêmes réglages de vue) et on y repose la chaîne complète */
  restaurer() {
    const ancienne = this.scene;
    if (!ancienne) return;
    const T = ancienne.T, lacet = ancienne.lacet;
    this.arreter();
    try { ancienne.rendu.dispose(); } catch (e) { /* rien */ }
    ancienne.toile.remove();
    this.scene = null; this.perdu = false; this.file = []; this.programme = null;
    try {
      const s = this.creer(T);
      this.chaine = construire(this.famille, this.n);
      this.rayon = FAMILLES[this.famille].rayon;
      if (this.anime) s.lacet = lacet;
      if (this.entre || !this.anime) this.poser(true);
      else { s.debut(); s.fin(); s.cadrer(1.6, this.rayon, 0); s.rendre(); }
      this.etat(this.anime ? 'pret' : 'fige');
      if (this.entreeDue && !this.entre) this.entrer();
      this.relancer();
    } catch (e) { this.demonter(); this.etat('repli'); }
  }
  demonter() {
    this.arreter();
    if (this.scene) { try { this.scene.rendu.dispose(); } catch (e) { /* rien */ } this.scene.toile.remove(); this.scene = null; }
  }

  mesurer(force) {
    const s = this.scene;
    if (!s) return;
    const l = this.hote.clientWidth, h = this.hote.clientHeight;
    if (!l || !h || (!force && l === s.largeur && h === s.hauteur)) return;
    const telephone = window.matchMedia('(max-width: 640px)').matches || (window.matchMedia('(pointer: coarse)').matches && l < 820);
    const densite = Math.min(window.devicePixelRatio || 1, telephone ? 1.5 : 2);
    const marge = parseFloat(getComputedStyle(this.hote).getPropertyValue('--ch3-marge')) || 0;
    s.tailler(l, h, densite, marge);
    const a = l / h, n = a > 1.72 ? 8 : a > 1.42 ? 6 : a > 1.16 ? 5 : 4;
    if (n !== this.n) {
      this.n = n;
      if (this.chaine) { this.chaine = construire(this.famille, n); if (this.entre || !this.anime) this.poser(!this.trame); }
    } else if (!this.anime && this.chaine) { s.cadrer(this.n, this.rayon, 0); s.rendre(); }
    else if (!this.trame && this.chaine) { s.cadrer(this.programme ? this.programme.presents : this.entre ? this.n : 1.6, this.rayon, 0); s.rendre(); }
  }

  /* première entrée dans l'écran : la chaîne se polymérise */
  entrer() {
    if (this.entre || !this.anime) return;
    if (!this.scene || this.perdu) { this.entreeDue = true; return; }
    this.entre = true;
    quandPret(() => this.jouer([this.croissance()]));
  }

  /* glisser pour tourner : lacet à l'horizontale (souris, stylet, doigt), roulis à la verticale (souris et stylet seulement,
     le doigt garde le défilement vertical de la page) ; aucun écouteur de molette */
  gestes() {
    const t = this.scene.toile, s = this.scene;
    const fin = (e) => {
      if (!this.saisie || (e && e.pointerId !== this.saisie.id)) return;
      this.saisie = null;
      this.el.classList.remove('est-saisi');
    };
    t.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      this.saisie = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), doigt: e.pointerType === 'touch' };
      s.vLacet = 0;
      if (!this.saisie.doigt) { s.vRoulis = 0; e.preventDefault(); }
      try { t.setPointerCapture(e.pointerId); } catch (err) { /* rien */ }
      this.el.classList.add('est-saisi', 'est-tourne');
      this.relancer();
    });
    t.addEventListener('pointermove', (e) => {
      const g = this.saisie;
      if (!g || e.pointerId !== g.id) return;
      const maintenant = performance.now(), dt = Math.max(.008, (maintenant - g.t) / 1000), k = 3.6 / Math.max(320, s.largeur);
      const dx = (e.clientX - g.x) * k, dy = (e.clientY - g.y) * k;
      s.lacet += dx; s.vLacet = melange(s.vLacet, dx / dt, .5);
      if (!g.doigt) { this.ecart += dy; s.vRoulis = melange(s.vRoulis, dy / dt, .5); }
      g.x = e.clientX; g.y = e.clientY; g.t = maintenant;
      this.repos = 0;
    });
    t.addEventListener('pointerup', fin);
    t.addEventListener('pointercancel', fin);
    t.addEventListener('lostpointercapture', fin);
  }

  relancer() {
    const actif = this.anime && this.scene && !this.perdu && this.visible && !document.hidden;
    if (actif && !this.trame) { this.avant = performance.now(); this.trame = requestAnimationFrame((t) => this.image(t)); }
    else if (!actif) this.arreter();
  }
  arreter() { if (this.trame) { cancelAnimationFrame(this.trame); this.trame = 0; } }

  image(maintenant) {
    this.trame = 0;
    const s = this.scene;
    if (!s || this.perdu) return;
    const t0 = performance.now();
    const dt = Math.min(.05, Math.max(0, (maintenant - this.avant) / 1000));
    this.avant = maintenant;
    let m = this.entre ? this.n : 1.6;
    if (this.programme) {
      this.temps += dt;
      const p = this.programme;
      s.debut(); p.evaluer(this.temps, s); s.fin();
      this.compter(p.compte);
      m = Math.max(1.6, p.presents);
      this.rayon += (p.rayon - this.rayon) * (1 - Math.exp(-dt * 3));
      if (this.temps >= p.duree) {
        this.programme = this.file.shift() || null;
        this.temps = 0;
        if (!this.programme) this.poser(false);
      }
    }
    /* inertie : le lacet s'amortit puis revient vers la vue de repos, le roulis retrouve sa rotation lente */
    if (this.saisie) {
      if (performance.now() - this.saisie.t > 90) { s.vLacet *= Math.exp(-dt * 14); s.vRoulis *= Math.exp(-dt * 14); }
    } else {
      this.repos += dt;
      s.lacet += s.vLacet * dt; s.vLacet *= Math.exp(-dt * 2.6);
      this.ecart += s.vRoulis * dt; s.vRoulis *= Math.exp(-dt * 2.6);
      this.bascule += dt * VITESSE_BASCULE;
      if (this.repos > 2.4) {
        const retour = 1 - Math.exp(-dt * 1.3);
        s.lacet += auPlusCourt(s.lacetRepos - s.lacet) * retour;
        this.ecart = auPlusCourt(this.ecart) * (1 - retour);
      }
    }
    /* roulis : balancement lent, plus ce que la main a ajouté (qui s'efface après un temps de repos) */
    s.roulis = FAMILLES[this.famille].roulis + FAMILLES[this.famille].bascule * Math.sin(this.bascule) + this.ecart;
    s.cadrer(m, this.rayon, dt);
    s.rendre();
    const ms = performance.now() - t0;
    mesures.images++; mesures.moyenne += (ms - mesures.moyenne) / Math.min(mesures.images, 120);
    if (mesures.images > 20 && ms > mesures.max) mesures.max = ms;
    this.relancer();
  }
}

/* --------------------------------------------------------------------------
   5. Récit au défilement de la page (GSAP et ScrollTrigger, chargés par le pied de page)
   Rien ne tourne en capture ni en mouvement réduit : la page garde alors sa mise en page statique.
   5.1 Ouverture : les trois piliers se posent comme une équation (01 plus 02 égale 03)
   5.2 Démarche inversée (#ai) : la figure se construit au fil du défilement, des cibles à la recette
   5.3 Méthode (#loop) : grand écran, la grille est épinglée, les quatre étapes se relaient au même endroit
       pendant que la particule parcourt la boucle ; écran étroit, la figure reste collée et les étapes défilent
   -------------------------------------------------------------------------- */

function recitOuverture(gsap) {
  const liste = document.querySelector('.tec-piliers');
  if (!liste) return null;
  const piliers = Array.from(liste.querySelectorAll('.tec-pilier'));
  const contenus = piliers.map((p) => Array.from(p.querySelectorAll('.tec-pilier__num, .tec-pilier__nom, .tec-pilier__texte')));
  const fleches = piliers.map((p) => p.querySelector('.tec-pilier__fleche'));
  const resultat = liste.querySelector('.tec-pilier--egal .tec-pilier__lien');
  liste.classList.add('ch3-entree');
  gsap.set(piliers, { '--ch3-signe': 0 });
  gsap.set(contenus.flat(), { opacity: 0, y: 14 });
  gsap.set(fleches.filter(Boolean), { opacity: 0 });
  if (resultat) gsap.set(resultat, { clipPath: 'inset(0% 100% 0% 0%)' });
  /* le moteur de mouvement fait entrer les trois lignes après le titre et le chapo : le contenu se pose juste derrière */
  const moteur = !!(window.SynboliMotion && window.SynboliMotion.actif);
  quandPret(() => {
    const tl = gsap.timeline({ delay: moteur ? .58 : .3, defaults: { ease: 'power3.out' } });
    piliers.forEach((p, i) => {
      const t = i * .26;
      if (i) tl.to(p, { '--ch3-signe': 1, duration: .7, ease: 'back.out(2.2)' }, t - .08);
      if (resultat && p.contains(resultat)) tl.to(resultat, { clipPath: 'inset(0% 0% 0% 0%)', duration: .9, ease: 'power3.inOut' }, t - .04);
      tl.to(contenus[i], { opacity: 1, y: 0, duration: .8, stagger: .07 }, t + .08);
      if (fleches[i]) tl.to(fleches[i], { opacity: 1, duration: .6 }, t + .34);
    });
    /* état final net : plus aucun style en ligne, la feuille de style reprend la main */
    tl.add(() => {
      gsap.set([...contenus.flat(), ...fleches.filter(Boolean), resultat].filter(Boolean), { clearProps: 'opacity,transform,clipPath' });
      piliers.forEach((p) => p.style.removeProperty('--ch3-signe'));
      liste.classList.remove('ch3-entree');
    });
  });
}

function recitInverse(gsap) {
  const figure = document.querySelector('.tec-inverse');
  if (!figure) return null;
  const q = (sel, racine) => Array.from((racine || figure).querySelectorAll(sel));
  const panneaux = q('.tec-inverse__panneau'), liaisons = q('.tec-inverse__liaison');
  if (panneaux.length !== 3 || liaisons.length !== 2) return null;
  figure.classList.add('ch3-pilote');
  const monte = (tl, cibles, t, pas) => tl.fromTo(cibles, { opacity: 0, y: 14 }, { opacity: 1, y: 0, duration: .34, stagger: pas || .1 }, t);
  const lien = (tl, l, t) => {
    tl.fromTo(q('.tec-inverse__ligne', l), { scale: 0 }, { scale: 1, duration: .42, ease: 'power2.inOut' }, t);
    tl.fromTo(q('.tec-inverse__mot', l), { opacity: 0 }, { opacity: 1, duration: .3 }, t + .1);
  };
  /* 01 les cibles, 03 la recette : la fiche se remplit ligne à ligne */
  const fiche = (tl, panneau, t) => {
    tl.fromTo(q('.tec-inverse__fiche', panneau), { opacity: 0 }, { opacity: 1, duration: .16 }, t);
    monte(tl, q('.tec-inverse__tete, .tec-inverse__fiche > div', panneau), t);
  };
  /* 02 les modèles conçoivent et classent : les barres poussent jusqu'à leur score, puis le candidat retenu est marqué */
  const modeles = (tl, t) => {
    monte(tl, q('.tec-inverse__tete, .tec-inverse__picto, .tec-inverse__operations li, .tec-inverse__sous-titre', panneaux[1]), t, .08);
    q('.tec-inverse__candidat', panneaux[1]).forEach((c, i) => {
      const u = t + .44 + i * .09, barre = c.querySelector('.tec-inverse__barre span');
      const f = parseFloat(getComputedStyle(c).getPropertyValue('--f')) || 1;
      tl.fromTo(c, { opacity: 0 }, { opacity: 1, duration: .2 }, u);
      if (barre) tl.fromTo(barre, { scaleX: 0 }, { scaleX: f, duration: .5, ease: 'power3.out' }, u + .04);
    });
    const retenu = panneaux[1].querySelector('.tec-inverse__candidat--retenu');
    if (retenu) tl.fromTo(retenu, { '--ch3-marque': 0 }, { '--ch3-marque': 1, duration: .2 }, t + 1);
  };
  const ligne = (declencheur, debut, fin) => gsap.timeline({
    defaults: { ease: 'power2.out' },
    scrollTrigger: { trigger: declencheur, start: debut, end: fin, scrub: .5 }
  });
  const mm = gsap.matchMedia();
  /* trois panneaux côte à côte : une seule séquence, de gauche à droite */
  mm.add('(min-width: 960px)', () => {
    const tl = ligne(figure, 'top 80%', 'bottom 70%');
    fiche(tl, panneaux[0], 0);
    lien(tl, liaisons[0], .62);
    modeles(tl, .9);
    lien(tl, liaisons[1], 1.96);
    fiche(tl, panneaux[2], 2.22);
  });
  /* panneaux empilés : chacun se construit quand il arrive à l'écran */
  mm.add('(max-width: 959px)', () => {
    fiche(ligne(panneaux[0], 'top 86%', 'top 42%'), panneaux[0], 0);
    lien(ligne(liaisons[0], 'top 88%', 'top 64%'), liaisons[0], 0);
    modeles(ligne(panneaux[1], 'top 86%', 'top 34%'), 0);
    lien(ligne(liaisons[1], 'top 88%', 'top 64%'), liaisons[1], 0);
    fiche(ligne(panneaux[2], 'top 86%', 'top 42%'), panneaux[2], 0);
  });
  return () => { mm.revert(); figure.classList.remove('ch3-pilote'); };
}

function recitBoucle(gsap, ST) {
  const grille = document.querySelector('[data-tec-boucle]');
  if (!grille) return;
  const figure = grille.querySelector('.tec-boucle__figure'), liste = grille.querySelector('.tec-boucle__etapes');
  const etapes = Array.from(grille.querySelectorAll('[data-tec-etape]'));
  const visuel = grille.querySelector('[data-polymere="boucle"]');
  if (!figure || !liste || etapes.length !== 4) return null;

  /* la boucle de polymere.js tourne seule ; ici le défilement la conduit. On prend la main sur son instance
     (sans modifier son fichier) en vérifiant d'abord que tout ce dont on se sert existe bien */
  let boucle = null;
  const prendre = () => {
    if (boucle) return boucle;
    const v = window.Polymere && visuel && typeof window.Polymere.monter === 'function' ? window.Polymere.monter(visuel) : null;
    if (!v || typeof v.dessiner !== 'function' || typeof v.relancer !== 'function' || typeof v.activer !== 'function' ||
      !('phase' in v) || !('sortieT' in v) || !v.noeuds) return null;
    boucle = v;
    v.anime = false; v.attente = 0;
    v.relancer();
    return v;
  };
  const rendre = () => {
    if (parcours) { parcours.forEach((o) => o.p.remove()); parcours = null; }
    if (!boucle) return;
    boucle.anime = true; boucle.sortieT = -1;
    boucle.relancer();
    boucle = null;
  };

  /* chemin déjà parcouru : trois tracés clairs posés sur ceux de la boucle (01 vers 02, 02 vers 03, 03 vers 04),
     remplis jusqu'à la particule. Leur dessin est recopié de la boucle, qui le recalcule à chaque changement de taille */
  let parcours = null;
  const tracer = (v) => {
    if (parcours || !v.gTrace || !v.arcs || v.arcs.length < 2 || !v.ligneSortie) return;
    parcours = [v.arcs[0], v.arcs[1], v.ligneSortie].map((source) => {
      const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      p.setAttribute('class', 'ch3-parcours');
      p.setAttribute('pathLength', '1');
      v.gTrace.appendChild(p);
      return { source, p, d: '' };
    });
  };
  const remplir = (v, k, trajet) => {
    if (!parcours) return;
    const G = v.geo || {}, tiers = Math.PI * 2 / 3, gap = G.gap || 0;
    /* même loi que la particule de polymere.js : accélération douce sur chaque tiers de tour */
    const e = melange(trajet, entreeSortie(trajet), .7);
    const arc = borne((e * tiers - gap) / Math.max(1e-4, tiers - 2 * gap));
    let sortie = 0;
    if (k === 2 && G.p && G.p[3]) {
      const x3 = G.p[2][0], x4 = G.p[3][0], r = G.r || 0, debut = x3 + r + 11, fin = x4 - r - 11;
      sortie = borne((melange(x3 + r * .4, x4, entreeSortie(borne(trajet * .9))) - debut) / Math.max(1e-4, fin - debut));
    }
    const parts = [k > 0 ? 1 : arc, k > 1 ? 1 : k === 1 ? arc : 0, k > 2 ? 1 : sortie];
    parcours.forEach((o, i) => {
      const d = o.source.getAttribute('d') || '';
      if (d !== o.d) { o.d = d; o.p.setAttribute('d', d); }
      o.p.style.strokeDashoffset = (1 - parts[i]).toFixed(4);
      o.p.style.opacity = parts[i] > .002 ? '' : '0';
    });
  };

  /* s parcourt l'histoire de 0 à 4 : étape k active sur [k - 1, k[. Chaque tronçon commence par un temps de lecture,
     puis la particule part vers le nœud suivant. Au troisième, elle revient vers 01 par l'arc de retour pendant
     qu'un résultat part vers 04 */
  let courante = 0, rail = null;
  const poser = (s, pile) => {
    s = borne(s, 0, 4);
    const k = Math.min(3, Math.floor(s)), trajet = borne((s - k - .42) / .58), active = k + 1;
    /* le défilement fait foi : un survol (societe.js) ne garde pas la main sur l'étape allumée */
    etapes.forEach((e, i) => { if (e.classList.contains('est-actif') !== (i === k)) e.classList.toggle('est-actif', i === k); });
    if (active !== courante) {
      courante = active;
      if (rail) rail.crans.forEach((c, i) => { c.classList.toggle('est-actif', i === k); c.classList.toggle('est-passe', i < k); });
    }
    const v = prendre();
    if (v) {
      tracer(v);
      v.activer(active);
      v.phase = k < 3 ? (k + trajet * .9999) % 3 : 0;
      v.sortieT = k === 2 ? trajet * .9 : k === 3 ? .9 : -1;
      v.decalage = -s * 34;
      v.dessiner();
      remplir(v, k, trajet);
    }
    if (rail) rail.plein.style.transform = 'scaleY(' + borne(s / 3).toFixed(4) + ')';
    if (!pile) return;
    etapes.forEach((e, i) => {
      const entree = i === 0 ? 1 : sortieCube(borne((s - i) / .16)), sortie = i === 3 ? 0 : entreeCube(borne((s - (i + .84)) / .16));
      const o = entree * (1 - sortie);
      e.style.opacity = o.toFixed(3);
      e.style.transform = 'translate3d(0,' + ((1 - entree) * 30 - sortie * 30).toFixed(1) + 'px,0)';
      e.style.pointerEvents = o > .5 ? '' : 'none';
    });
  };
  const nettoyer = () => {
    etapes.forEach((e, i) => { e.style.opacity = ''; e.style.transform = ''; e.style.pointerEvents = ''; e.classList.toggle('est-actif', i === 0); });
    courante = 0;
    rendre();
  };
  const barres = () => {
    const sommaire = document.querySelector('.tec-sommaire'), entete = document.querySelector('[data-entete]');
    const colle = sommaire && getComputedStyle(sommaire).position === 'sticky';
    return (entete ? entete.offsetHeight : 0) + (colle ? sommaire.offsetHeight : 0);
  };

  const mm = gsap.matchMedia();
  /* grand écran : la grille est épinglée au centre de la zone libre, sous l'en tête et le sommaire */
  mm.add('(min-width: 1180px) and (min-height: 700px)', () => {
    grille.classList.add('ch3-epingle');
    const el = document.createElement('div');
    el.className = 'ch3-rail';
    el.setAttribute('aria-hidden', 'true');
    const trait = document.createElement('span'), plein = document.createElement('span');
    trait.className = 'ch3-rail__trait';
    trait.appendChild(plein);
    el.appendChild(trait);
    const crans = [0, 1, 2, 3].map((i) => {
      const c = document.createElement('span');
      c.className = 'ch3-rail__cran';
      c.style.setProperty('--p', (i / 3).toFixed(4));
      c.textContent = '0' + (i + 1);
      el.appendChild(c);
      return c;
    });
    grille.insertBefore(el, liste);
    rail = { el, plein, crans };
    const etat = { s: 0 };
    gsap.to(etat, {
      s: 4, ease: 'none', onUpdate: () => poser(etat.s, true),
      scrollTrigger: {
        trigger: grille, pin: true, scrub: .6, anticipatePin: 1, invalidateOnRefresh: true,
        start: () => 'center ' + Math.round((window.innerHeight + barres()) / 2) + 'px',
        end: () => '+=' + Math.round(window.innerHeight * 2.5)
      }
    });
    poser(0, true);
    return () => {
      grille.classList.remove('ch3-epingle');
      el.remove();
      rail = null;
      nettoyer();
    };
  });
  /* écran étroit ou bas : pas d'épinglage. La figure reste collée en haut (CSS), les étapes défilent dessous
     et la particule suit l'étape lue */
  mm.add('(max-width: 1179px), (max-height: 699px)', () => {
    grille.classList.add('ch3-suivi');
    let bornes = [0, .25, .5, .75, 1];
    const mesurer = () => {
      const h = liste.offsetHeight || 1, haut = liste.getBoundingClientRect().top;
      bornes = etapes.map((e) => (e.getBoundingClientRect().top - haut) / h).concat(1);
    };
    const histoire = (p) => {
      let k = 0;
      while (k < 3 && p >= bornes[k + 1]) k++;
      return k + borne((p - bornes[k]) / Math.max(1e-4, bornes[k + 1] - bornes[k]));
    };
    const etat = { p: 0 };
    gsap.to(etat, {
      p: 1, ease: 'none', onUpdate: () => poser(histoire(etat.p), false),
      scrollTrigger: {
        trigger: liste, scrub: .4, invalidateOnRefresh: true, onRefresh: mesurer,
        /* une étape s'allume quand elle arrive au milieu de la zone de lecture : sous la figure collée sur
           téléphone, à mi hauteur d'écran quand la figure est à côté */
        start: () => 'top ' + (window.matchMedia('(min-width: 900px)').matches ? 50 : 70) + '%',
        end: () => 'bottom ' + (window.matchMedia('(min-width: 900px)').matches ? 50 : 70) + '%'
      }
    });
    mesurer();
    poser(0, false);
    return () => {
      grille.classList.remove('ch3-suivi');
      nettoyer();
    };
  });
  return () => mm.revert();
}

function recit() {
  const gsap = window.gsap, ST = window.ScrollTrigger;
  if (!gsap || !ST || !mouvement()) return;
  gsap.registerPlugin(ST);
  const defaire = [];
  const essayer = (fn) => {
    try { const d = fn(gsap, ST); if (typeof d === 'function') defaire.push(d); }
    catch (e) { /* une séquence en moins ne doit jamais casser la page */ }
  };
  essayer(recitOuverture);
  essayer(recitInverse);
  essayer(recitBoucle);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => ST.refresh(), () => {});
  /* à l'impression, la page retrouve sa mise en page statique, complète */
  window.addEventListener('beforeprint', () => {
    defaire.splice(0).forEach((d) => { try { d(); } catch (e) { /* état du HTML et du CSS */ } });
  }, { once: true });
}

/* --------------------------------------------------------------------------
   6. Démarrage
   -------------------------------------------------------------------------- */
if (NAVIGATEUR) {
  const demarrer = () => {
    const visualiseurs = Array.from(document.querySelectorAll('[data-chaine3d]')).map((el) => new Visualiseur(el));
    window.Chaine3D = { visualiseurs, mesures, Geometrie };
    recit();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer, { once: true });
  else demarrer();
}
