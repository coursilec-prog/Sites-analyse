/* ==========================================================================
   Synboli, ouverture de l'accueil en 3D (scene3d.js, module ES)
   --------------------------------------------------------------------------
   Une base de données de polymères vue comme une galaxie : chaque point est un
   polymère, les familles forment des amas le long de bras en spirale, l'ensemble
   tourne lentement. C'est une carte du ciel dessinée à l'encre sur papier clair
   (points nets, taille et opacité selon la profondeur, cercle gradué, étiquettes
   d'amas reliées par un filet), sans lueur. En thème sombre, la même carte devient un
   ciel de nuit : points acier, sable et cuivre qui s'additionnent là où ils sont denses,
   finalistes cerclés de blanc. Le récit tourne en boucle lente de 32 s :
     1. la galaxie au repos, ses amas nommés
     2. l'IA vise une région (mire en tirets), la vue s'en approche doucement ;
        les polymères de la région quittent le disque et se rangent dans un volume
        de propriétés dont les trois axes gradués se tracent autour d'eux
     3. un plan de balayage traverse le volume (le criblage par l'IA) et écarte
        les candidats hors cible, qui s'estompent
     4. les candidats retenus se relient en courtes chaînes de polymère
     5. trois finalistes passent en carmin, avec une étiquette reliée par un filet ;
        la vue recule, la galaxie revient autour de la région criblée, puis tout y retourne
   Au défilement, la région se resserre en une seule longue chaîne qui traverse l'écran.
   Un bouton de la page (texte dans index.html) met le récit en pause : exploration libre,
   on tourne et on zoome, sans jamais retenir le défilement de la page.

   three (assets/vendor/three) n'est importé que si un contexte WebGL 2 a pu être créé.
   Sans WebGL, si l'import échoue ou si le contexte est perdu pour de bon, le champ 2D
   de polymere.js prend la place (window.SynboliOuverture.repli, posé par accueil.js).
   Avec ?capture=1 ou prefers-reduced-motion : une seule image, la galaxie autour de
   la région criblée et de ses trois finalistes.

   Aucun texte rédigé n'est écrit ici : les libellés (amas, axes, étiquettes, fiches,
   bouton) sont dans index.html, ce script ne dessine que des chiffres de graduation.

   Contrat avec accueil.js (window.SynboliOuverture) :
     entree   vrai quand la chorégraphie d'entrée a démarré (évènement ouverture:entree)
     defile   progression 0 à 1 de la sortie de l'ouverture (ScrollTrigger en scrub)
     repli()  monte le champ 2D à la place de la scène
   Les couleurs viennent des variables --galaxie-… (style.css, sombre.css) et sont relues
   à l'évènement synboli:theme (theme.js).
   API publique : window.Scene3D = { etat, mesures, scene }

   Sommaire
     1. Utilitaires                         5. Scène (montage, taille, uniformes)
     2. Galaxie et volume de propriétés     6. Récit, vue, rotation, défilement
     3. Liaisons et chaîne                  7. Calque d'étiquettes, amas et fiches
     4. Shaders                             8. Cycle de vie, exploration, replis, démarrage
   ========================================================================== */

const doc = document;
const racine = doc.documentElement;
const TAU = Math.PI * 2;
const O = window.SynboliOuverture || (window.SynboliOuverture = {});
const API = window.Scene3D = { etat: 'attente', mesures: { images: 0, moyenne: 0, max: 0 }, scene: null };

/* --------------------------------------------------------------------------
   1. Utilitaires
   -------------------------------------------------------------------------- */

/* Aléatoire à graine (mulberry32) : même graine, même nuage */
function alea(graine) {
  let a = (graine >>> 0) || 0x9e3779b9;
  const r = function () {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.entre = (min, max) => min + (max - min) * r();
  r.gauss = () => {
    let u = 0;
    while (u === 0) u = r();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * r());
  };
  return r;
}

const borne = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const melange = (a, b, t) => a + (b - a) * t;
const lisse = (x) => { x = borne(x); return x * x * (3 - 2 * x); };
const plage = (a, b, x) => lisse((x - a) / (b - a));
const doux = (x) => { x = borne(x); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const sortie = (x) => { x = borne(x); return 1 - Math.pow(1 - x, 3); };
const norme = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const croix = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

/* Couleurs lues dans les variables de style.css, en sRGB de 0 à 1 */
function couleur(nom, secours) {
  const v = (getComputedStyle(racine).getPropertyValue(nom) || '').trim() || secours;
  const m = /^#([0-9a-f]{6})$/i.exec(v) || /^#([0-9a-f]{6})$/i.exec(secours);
  const n = parseInt(m[1], 16);
  return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255];
}

const requeteCalme = window.matchMedia('(prefers-reduced-motion: reduce)');
function estFige() {
  const M = window.SynboliMotion;
  return racine.classList.contains('capture') || requeteCalme.matches || !!(M && M.actif === false);
}

/* --------------------------------------------------------------------------
   2. Galaxie et volume de propriétés
   Coordonnées du volume : un cube de côté 1 centré sur l'origine.
   x transition vitreuse, y module en traction, z conductivité ionique (vers l'observateur).
   La tendance générale relie les deux premières et leur oppose la troisième ;
   la cible est à l'écart de cette tendance : rigide et conducteur à la fois.
   -------------------------------------------------------------------------- */

const ZONE = { c: [.10, .19, .15], r: [.215, .148, .165], axe: [1, .42, .22] };
const LACET = -.38, TANGAGE = .2;         /* pose de base : de trois quarts, un peu d'en haut, l'origine au fond à gauche */
const VERS = [[0, -1, 0], [1, 0, 0], [-1, 0, 0]];    /* sens des graduations de chaque axe, vers l'extérieur du volume */
/* départ de chaque axe : les deux axes du sol partent de l'origine, au fond ; l'échelle verticale se dresse au bout
   de la transition vitreuse, sur l'arête du fond à droite, pour que ses chiffres restent hors du nuage */
const BASES = [[-.5, -.5, -.5], [.5, -.5, -.5], [-.5, -.5, -.5]];
const DIST = 3.4;                         /* distance de la caméra, en côtés de cube : la perspective est la même partout */
const DUREE = 32;                         /* durée de la boucle du récit, en secondes */
const INSTANT_FIGE = 26.3;                /* image fixe : la vue a reculé, la galaxie entoure la région criblée et ses finalistes */

/* Galaxie. Coordonnées propres : un disque dans le plan xz, de rayon 1, l'épaisseur selon y.
   Quatre bras en spirale logarithmique ; chaque famille de polymères est un amas posé sur un bras.
   Dans le volume, la galaxie mesure GAL.taille côtés de cube de rayon : elle est placée de sorte que
   la région visée par l'IA entoure le cube des propriétés, et c'est la vue qui s'approche ou recule */
const GAL = {
  taille: 2,                              /* rayon de la galaxie, en côtés de cube */
  penche: .3, roulis: -.09,               /* inclinaison du disque dans le volume (le téléphone la voit plus ouverte) */
  tour: TAU / 230,                        /* rotation d'ensemble : un tour en un peu moins de quatre minutes */
  depart: 2.2, fige: 2.62,                /* angle de rotation au chargement, et pour l'image fixe */
  mire: .25,                              /* rayon de la mire de visée, en rayons de galaxie */
  recul: .46                              /* part du zoom gardée quand la vue recule sur les finalistes (.7 sur téléphone) */
};
const ENROULE = 1.75;
const angleBras = (b, r) => b * TAU / 4 + ENROULE * Math.log(r / .12);
const surBras = (b, r) => { const a = angleBras(b, r); return [r * Math.cos(a), r * Math.sin(a)]; };
/* les amas : bras, rayon, poids. Les premiers portent les étiquettes [data-amas] de index.html, dans le même ordre */
const AMAS = [
  { b: 0, r: .60, w: 1.25 }, { b: 1, r: .66, w: 1.1 }, { b: 2, r: .66, w: 1.15 }, { b: 3, r: .76, w: 1 },
  { b: 0, r: .97, w: .8 }, { b: 3, r: .44, w: .9 }, { b: 2, r: .40, w: .9 },
  { b: 1, r: .36, w: .7 }, { b: 1, r: .95, w: .6 }, { b: 2, r: .92, w: .6 }, { b: 3, r: .98, w: .5 }
].map((a) => Object.assign(a, { c: surBras(a.b, a.r) }));
const REGION = surBras(0, .44);           /* centre de la région visée, sur le premier bras */

/* Teinte des points en thème sombre : 0 acier, 1 sable, 2 cuivre. Le cœur est sable, chaque amas penche vers la teinte de sa famille,
   la région visée reste acier pour que les finalistes ressortent. La partie décimale est le grain du point (éclat, scintillement) */
const TEINTES = [0, 2, 1, 2, 1, 0, 1, 0, 2, 0, 2];
function teinte(r, x, z, famille, vise) {
  const rayon = Math.hypot(x, z), u = r(), v = r(), penche = TEINTES[famille] || 0;
  let t = 0;
  if (u < .92 * Math.exp(-Math.pow(rayon / .2, 2))) t = v < .16 ? 2 : 1;
  else if (vise) t = v < .1 ? 1 : 0;
  else if (penche && u < .78) t = penche;
  else if (v < .1) t = 2;
  else if (v < .22) t = 1;
  return t + r() * .99;
}

/* N points de galaxie (x, y, z, famille). Les Nr premiers sont les polymères de la région visée :
   ce sont eux qui iront se ranger dans le volume de propriétés. Renvoie aussi rayon et type des autres */
function creerGalaxie(N, Nr, graine) {
  const r = alea(graine * 104729 + 3);
  /* petits nœuds le long des bras : le grain d'une carte pointée à la main */
  const noeuds = [];
  for (let k = 0; k < 54; k++) noeuds.push({ c: surBras((r() * 4) | 0, .16 + .86 * r()), s: .012 + .02 * r() });
  const poidsAmas = AMAS.reduce((s, a) => s + a.w, 0);
  const tirer = (p) => {
    const t = r();
    let x, z, y, f = -1;
    if (t < .08) {                                   /* bulbe */
      const rr = Math.abs(r.gauss()) * .07, a = r() * TAU;
      x = rr * Math.cos(a); z = rr * Math.sin(a); y = r.gauss() * .03;
    } else if (t < .52) {                            /* bras : deux grands, deux plus légers */
      const q = r(), b = q < .32 ? 0 : q < .64 ? 2 : q < .82 ? 1 : 3;
      const rr = .13 + .95 * Math.pow(r(), .9), c = surBras(b, rr), larg = .022 + .04 * rr;
      x = c[0] + r.gauss() * larg; z = c[1] + r.gauss() * larg;
    } else if (t < .63) {                            /* nœuds */
      const n = noeuds[(r() * noeuds.length) | 0];
      x = n.c[0] + r.gauss() * n.s; z = n.c[1] + r.gauss() * n.s;
    } else if (t < .86) {                            /* amas des familles, étirés le long de leur bras */
      let q = r() * poidsAmas, k = 0;
      while (k < AMAS.length - 1 && (q -= AMAS[k].w) > 0) k++;
      const a = AMAS[k], c = surBras(a.b, a.r * Math.exp(r.gauss() * .1)), larg = .026 + .018 * a.r;
      x = c[0] + r.gauss() * larg; z = c[1] + r.gauss() * larg; f = k;
    } else if (t < .955) {                           /* disque diffus */
      const rr = Math.min(1.18, -Math.log(1 - r() * .96) * .34), a = r() * TAU;
      x = rr * Math.cos(a); z = rr * Math.sin(a);
    } else {                                         /* halo clairsemé */
      const rr = .45 + .9 * r(), a = r() * TAU;
      x = rr * Math.cos(a); z = rr * Math.sin(a); y = r.gauss() * .06;
    }
    if (y === undefined) y = r.gauss() * (.01 + .022 * Math.exp(-Math.hypot(x, z) / .22));
    p[0] = x; p[1] = y; p[2] = z; p[3] = f;
  };
  const gal = new Float32Array(N * 4), style = new Float32Array(N * 2), p = [0, 0, 0, -1];
  const sr = .2, fenetre = () => Math.exp(-((p[0] - REGION[0]) ** 2 + (p[2] - REGION[1]) ** 2) / (2 * sr * sr));
  for (let i = 0; i < N; i++) {
    let essais = 0;
    if (i < Nr) {
      /* la région visée : la galaxie elle même, vue à travers une fenêtre douce */
      do { tirer(p); } while (r() > fenetre() && ++essais < 120);
      if (essais >= 120) { p[0] = REGION[0] + r.gauss() * sr * .7; p[2] = REGION[1] + r.gauss() * sr * .7; p[1] = r.gauss() * .02; p[3] = -1; }
    } else {
      /* le reste de la base : la région est déjà peuplée, on y dépose moins de points */
      do { tirer(p); } while (r() < .85 * fenetre() && ++essais < 8);
    }
    /* famille : celle de l'amas tiré, sinon l'amas le plus proche s'il est assez près */
    let f = p[3];
    if (f < 0) {
      let dm = .15;
      for (let k = 0; k < AMAS.length; k++) { const d = Math.hypot(p[0] - AMAS[k].c[0], p[2] - AMAS[k].c[1]); if (d < dm) { dm = d; f = k; } }
    }
    gal[4 * i] = p[0]; gal[4 * i + 1] = p[1]; gal[4 * i + 2] = p[2]; gal[4 * i + 3] = f < 0 ? 15 : f;
    /* habillage des points de galaxie : surtout de fins points acier, des points encre, quelques anneaux et gros points */
    const t = r(), type = t < .045 ? 2 : t < .2 ? 1 : 0;
    style[2 * i] = type === 2 ? r.entre(2.3, 3.1) : type === 1 ? r.entre(.85, 1.35) : r() < .014 ? r.entre(2.9, 3.9) : 1 + Math.pow(r(), 2.2) * 1.5;
    style[2 * i + 1] = type;
  }
  return { gal, style };
}

/* Emprise du volume à l'écran en pose de base, en côtés de cube autour de son centre (y vers le bas) :
   elle sert à cadrer la scène dans la place disponible, quelle que soit la fenêtre */
function ecran(x, y, z, lacet, tangage) {
  const cl = Math.cos(lacet), sl = Math.sin(lacet), ct = Math.cos(tangage), st = Math.sin(tangage);
  const xa = x * cl + z * sl, za = -x * sl + z * cl;
  const ya = y * ct - za * st, zb = y * st + za * ct, k = DIST / (DIST - zb);
  return [xa * k, -ya * k];
}
function ecranBase(x, y, z) { return ecran(x, y, z, LACET, TANGAGE); }
/* emprise à l'écran du volume pour une pose donnée (la pose de base par défaut) */
function emprise(lacet = LACET, tangage = TANGAGE) {
  const e = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity };
  for (let c = 0; c < 8; c++) {
    const [x, y] = ecran(c & 1 ? .54 : -.5, c & 2 ? .54 : -.5, c & 4 ? .54 : -.5, lacet, tangage);
    e.x0 = Math.min(e.x0, x); e.x1 = Math.max(e.x1, x);
    e.y0 = Math.min(e.y0, y); e.y1 = Math.max(e.y1, y);
  }
  return e;
}

function baseZone() {
  const e1 = norme(ZONE.axe), e2 = norme(croix([0, 0, 1], e1)), e3 = croix(e1, e2);
  return [e1, e2, e3];
}

function creerNuage(N, graine) {
  const r = alea(graine * 7919 + 17);
  const dir = norme([.72, .66, -.66]), n1 = norme(croix(dir, [0, 1, 0])), n2 = croix(dir, n1);
  const tendance = (t) => [-.36 + .72 * t, -.34 + .66 * t, .34 - .66 * t];
  const comp = [
    { t: .10, s: [.085, .045, .05], w: 1.0 },
    { t: .31, s: [.125, .055, .06], w: 2.0 },
    { t: .52, s: [.09, .06, .055], w: 1.35 },
    { t: .72, s: [.085, .05, .05], w: 1.4 },
    { t: .92, s: [.07, .04, .045], w: .8 },
    { c: [-.24, .25, -.2], s: [.06, .04, .05], w: .6 },
    { c: [.3, -.2, -.28], s: [.045, .07, .05], w: .55 },
    { c: [-.36, 0, -.18], s: [.03, .05, .04], w: .25 },
    { c: [.33, .03, .31], s: [.05, .045, .05], w: .42 },
    { c: ZONE.c, s: [.095, .062, .072], w: 1.25 },
    { f: [[-.42, -.16, .2], [-.2, .05, .26], [.02, 0, 0]], e: .016, w: .7 },
    { f: [[0, -.38, 0], [.16, -.2, -.2], [.12, .02, -.1]], e: .017, w: .5 },
    { f: [[.06, .22, -.1], [.14, .42, .1], [.4, .4, 0]], e: .015, w: .45 },
    { f: [[-.3, .36, .1], [-.1, .33, .2], [.07, .2, .16]], e: .015, w: .5 },
    { f: [[.4, -.35, .2], [.26, -.1, .28], [.15, .12, .18]], e: .016, w: .45 },
    { u: 1, w: .55 }
  ];
  const total = comp.reduce((s, c) => s + c.w, 0);
  const pos = new Float32Array(N * 3), bruit = new Float32Array(N * 3), anim = new Float32Array(N * 4);
  const vari = new Float32Array(N * 4), score = new Float32Array(N), elu = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    let x = 0, y = 0, z = 0, essais = 0;
    do {
      let t = r() * total, c = comp[0];
      for (const k of comp) { t -= k.w; if (t <= 0) { c = k; break; } }
      if (c.t !== undefined) {
        const o = tendance(c.t), a = r.gauss() * c.s[0], b = r.gauss() * c.s[1], d = r.gauss() * c.s[2];
        x = o[0] + dir[0] * a + n1[0] * b + n2[0] * d;
        y = o[1] + dir[1] * a + n1[1] * b + n2[1] * d;
        z = o[2] + dir[2] * a + n1[2] * b + n2[2] * d;
      } else if (c.c) {
        x = c.c[0] + r.gauss() * c.s[0]; y = c.c[1] + r.gauss() * c.s[1]; z = c.c[2] + r.gauss() * c.s[2];
      } else if (c.f) {
        const [p0, p1, p2] = c.f, t2 = r(), m = 1 - t2;
        x = m * m * p0[0] + 2 * m * t2 * p1[0] + t2 * t2 * p2[0] + r.gauss() * c.e;
        y = m * m * p0[1] + 2 * m * t2 * p1[1] + t2 * t2 * p2[1] + r.gauss() * c.e;
        z = m * m * p0[2] + 2 * m * t2 * p1[2] + t2 * t2 * p2[2] + r.gauss() * c.e;
      } else {
        x = r.entre(-.6, .6); y = r.entre(-.5, .56); z = r.entre(-.6, .6);
      }
    } while ((Math.abs(x) > .62 || y < -.49 || y > .6 || Math.abs(z) > .62) && ++essais < 20);
    pos[3 * i] = borne(x, -.62, .62); pos[3 * i + 1] = borne(y, -.49, .6); pos[3 * i + 2] = borne(z, -.62, .62);
    /* point de départ dans le bruit : uniforme dans un volume plus grand que le cube */
    bruit[3 * i] = r.entre(-.78, .78); bruit[3 * i + 1] = r.entre(-.6, .66); bruit[3 * i + 2] = r.entre(-.78, .78);
    /* la structure se condense le long de la tendance, avec un peu de hasard */
    const le = borne(((x + .36) * .72 + (y + .34) * .66 - (z - .34) * .66) / 1.39);
    anim[4 * i] = r() * TAU; anim[4 * i + 1] = r() * TAU; anim[4 * i + 2] = r() * TAU;
    anim[4 * i + 3] = .58 * (.62 * le + .38 * r());
    const t = r();
    const type = t < .12 ? 2 : t < .23 ? 1 : 0;      /* 2 petit anneau, 1 point encre, 0 point acier */
    vari[4 * i] = type === 1 ? r.entre(.85, 1.2) : type === 2 ? r.entre(1.7, 2.2) : 1.2 + Math.pow(r(), 2) * .95;
    vari[4 * i + 1] = type;
    score[i] = r();
    elu[i] = score[i] > .6 ? 1 : 0;                  /* bien noté par le modèle : peut être retenu */
    vari[4 * i + 2] = elu[i];
    vari[4 * i + 3] = score[i];
  }
  return { N, pos, bruit, anim, vari, score, elu };
}

/* --------------------------------------------------------------------------
   3. Liaisons et chaîne
   -------------------------------------------------------------------------- */

/* Courtes chaînes dans la zone cible : sept nœuds au plus, angles ouverts, sans cycle
   (la même règle que le champ 2D), jugées dans la pose de base pour rester lisibles à l'écran */
function construireLiaisons(nuage, graine, maxNoeuds = 64, ecartMin = .044) {
  const { N, pos, elu, score } = nuage;
  const [e1, e2, e3] = baseZone();
  const cy = Math.cos(LACET), sy = Math.sin(LACET), cx = Math.cos(TANGAGE), sx = Math.sin(TANGAGE);
  const q = new Float32Array(N).fill(9), ex = new Float32Array(N), ey = new Float32Array(N);
  const cands = [];
  for (let i = 0; i < N; i++) {
    const dx = pos[3 * i] - ZONE.c[0], dy = pos[3 * i + 1] - ZONE.c[1], dz = pos[3 * i + 2] - ZONE.c[2];
    const a = (dx * e1[0] + dy * e1[1] + dz * e1[2]) / ZONE.r[0];
    const b = (dx * e2[0] + dy * e2[1] + dz * e2[2]) / ZONE.r[1];
    const c = (dx * e3[0] + dy * e3[1] + dz * e3[2]) / ZONE.r[2];
    q[i] = Math.sqrt(a * a + b * b + c * c);
    /* position à l'écran dans la pose de base (unités du cube) */
    const x1 = pos[3 * i] * cy + pos[3 * i + 2] * sy, z1 = -pos[3 * i] * sy + pos[3 * i + 2] * cy;
    ex[i] = x1; ey[i] = pos[3 * i + 1] * cx - z1 * sx;
    if (elu[i] && q[i] < .92) cands.push(i);
  }
  /* les retenus : les mieux notés de la zone, assez espacés pour que les chaînes se lisent (une soixantaine au plus) */
  cands.sort((a, b) => score[b] - score[a]);
  const retenus = [];
  for (const i of cands) {
    if (retenus.every((j) => Math.hypot(ex[i] - ex[j], ey[i] - ey[j]) > ecartMin)) retenus.push(i);
    if (retenus.length === maxNoeuds) break;
  }
  cands.length = 0;
  Array.prototype.push.apply(cands, retenus);
  const dmax = .13, dmin = ecartMin, paires = [];
  for (let a = 0; a < cands.length; a++) {
    for (let b = a + 1; b < cands.length; b++) {
      const i = cands[a], j = cands[b];
      const d = Math.hypot(pos[3 * i] - pos[3 * j], pos[3 * i + 1] - pos[3 * j + 1], pos[3 * i + 2] - pos[3 * j + 2]);
      const de = Math.hypot(ex[i] - ex[j], ey[i] - ey[j]);
      if (d < dmax && de > dmin) paires.push([d, i, j]);
    }
  }
  paires.sort((a, b) => a[0] - b[0]);
  const deg = new Uint8Array(N), parent = new Int32Array(N), taille = new Uint8Array(N).fill(1), voisin = new Int32Array(2 * N).fill(-1);
  for (let i = 0; i < N; i++) parent[i] = i;
  const racineDe = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  const angleOuvert = (a, b) => {
    if (deg[a] === 0) return true;
    const k = voisin[2 * a];
    const ux = ex[k] - ex[a], uy = ey[k] - ey[a], vx = ex[b] - ex[a], vy = ey[b] - ey[a];
    return (ux * vx + uy * vy) / Math.sqrt((ux * ux + uy * uy) * (vx * vx + vy * vy)) < -.2;
  };
  const liens = [];
  for (const [, i, j] of paires) {
    if (deg[i] > 1 || deg[j] > 1) continue;
    const ri = racineDe(i), rj = racineDe(j);
    if (ri === rj || taille[ri] + taille[rj] > 7) continue;
    if (!angleOuvert(i, j) || !angleOuvert(j, i)) continue;
    parent[ri] = rj; taille[rj] += taille[ri];
    voisin[2 * i + deg[i]] = j; voisin[2 * j + deg[j]] = i;
    deg[i]++; deg[j]++;
    liens.push(i, j);
  }
  /* finalistes : bien notés, reliés, au cœur de la zone, espacés entre eux à l'écran */
  const classes = [];
  for (const i of cands) if (deg[i] > 0) classes.push([score[i] - .4 * q[i], i]);
  classes.sort((a, b) => b[0] - a[0]);
  const finals = [];
  for (const [, i] of classes) {
    if (finals.every((j) => Math.hypot(ex[i] - ex[j], ey[i] - ey[j]) > .1)) finals.push(i);
    if (finals.length === 3) break;
  }
  finals.sort((a, b) => ey[b] - ey[a]);            /* numérotés de haut en bas */
  const r = alea(graine + 101), delais = new Float32Array(liens.length / 2);
  for (let e = 0; e < delais.length; e++) delais[e] = r();
  return { liens, delais, deg, finals, ecranX: ex };
}

/* La longue chaîne du défilement, en unités de liaison : un squelette en zigzag à 120°,
   des groupes latéraux, un seul atome carmin. Chaque nœud reçoit un candidat du nuage ;
   les autres candidats convergent vers la chaîne et s'y fondent. */
function construireChaine(nuage, liaisons, graine) {
  const { N, score, elu } = nuage, r = alea(graine * 31 + 7);
  const K = 104, noeuds = [], liens = [];
  for (let k = 0; k < K; k++) noeuds.push({ u: (k - (K - 1) / 2) * .866, v: k % 2 ? .25 : -.25, g: 1 });
  for (let k = 0; k < K - 1; k++) liens.push([k, k + 1]);
  for (let k = 2; k < K - 2; k++) {
    if (r() > .36) continue;
    const s = k % 2 ? 1 : -1, a = noeuds.length;
    noeuds.push({ u: noeuds[k].u, v: noeuds[k].v + s, g: r() < .45 ? 3 : 2 });
    liens.push([k, a]);
    if (r() < .32) {
      const c = r() < .5 ? 1 : -1;
      noeuds.push({ u: noeuds[k].u + c * .866, v: noeuds[k].v + s * 1.5, g: r() < .5 ? 3 : 2 });
      liens.push([a, a + 1]);
    }
    k++;
  }
  const M = noeuds.length, uMax = (K - 1) / 2 * .866;
  /* candidats qui deviennent des nœuds : d'abord ceux des chaînes courtes, puis les mieux notés */
  const pris = new Uint8Array(N), choisis = [];
  for (let i = 0; i < N && choisis.length < M; i++) if (liaisons.deg[i] > 0) { pris[i] = 1; choisis.push(i); }
  const reste = [];
  for (let i = 0; i < N; i++) if (!pris[i]) reste.push(i);
  reste.sort((a, b) => (elu[b] - elu[a]) || (score[b] - score[a]));
  for (let k = 0; choisis.length < M && k < reste.length; k++) { pris[reste[k]] = 1; choisis.push(reste[k]); }
  /* de gauche à droite à l'écran, pour que les trajets ne se croisent pas trop */
  const X = liaisons.ecranX;
  choisis.sort((a, b) => X[a] - X[b]);
  const ordre = noeuds.map((n, k) => k).sort((a, b) => noeuds[a].u - noeuds[b].u);
  const pointDe = new Int32Array(M).fill(-1);
  ordre.forEach((k, rang) => { pointDe[k] = rang < choisis.length ? choisis[rang] : -1; });
  /* l'atome carmin : un nœud du squelette un peu à droite du centre, porté par le premier finaliste */
  let rouge = 0, ecart = Infinity;
  for (let k = 0; k < K; k++) { const d = Math.abs(noeuds[k].u - uMax * .16); if (d < ecart) { ecart = d; rouge = k; } }
  noeuds[rouge].g = 4;
  const f0 = liaisons.finals[0];
  if (f0 !== undefined) {
    const k0 = pointDe.indexOf(f0);
    if (k0 >= 0 && k0 !== rouge) { const t = pointDe[rouge]; pointDe[rouge] = f0; pointDe[k0] = t; }
  }
  const chaine = new Float32Array(N * 4);
  for (let i = 0; i < N; i++) {
    /* par défaut : absorbé par la chaîne, à une abscisse qui prolonge sa place à l'écran */
    chaine[4 * i] = X[i] / .75 * uMax * (.3 + .7 * r());
    chaine[4 * i + 1] = r.gauss() * .22;
    chaine[4 * i + 2] = 0;
    chaine[4 * i + 3] = r() * .55;
  }
  for (let k = 0; k < M; k++) {
    const i = pointDe[k];
    if (i < 0) continue;
    chaine[4 * i] = noeuds[k].u; chaine[4 * i + 1] = noeuds[k].v; chaine[4 * i + 2] = noeuds[k].g;
    chaine[4 * i + 3] = borne(Math.abs(noeuds[k].u) / (uMax * .62));      /* la chaîne se forme du centre vers les bords */
  }
  const paires = [];
  for (const [a, b] of liens) if (pointDe[a] >= 0 && pointDe[b] >= 0) paires.push(pointDe[a], pointDe[b]);
  return { chaine, paires, uMax };
}

/* --------------------------------------------------------------------------
   4. Shaders
   Tout se joue dans le vertex shader : la formation depuis le bruit, la respiration, le criblage,
   l'appartenance à la zone, les chaînes, la longue chaîne du défilement. Le processeur ne touche
   à aucun point pendant l'animation, seulement à une vingtaine d'uniformes.
   Les traits sont des quadrilatères dressés dans l'espace écran : épaisseur exacte en px, bords lissés.
   -------------------------------------------------------------------------- */

const GLSL_COMMUN = /* glsl */`
uniform float uTemps, uForme, uZoneE, uLien, uRetour, uDefile, uPx, uProfRef, uProfDemi, uRNoeud, uChainePas, uEntree;
uniform vec3 uZoneC, uGalO;
uniform mat3 uZoneM, uGalM;
uniform vec2 uRes, uChaineO;

float lisse(float x) { x = clamp(x, 0., 1.); return x * x * (3. - 2. * x); }
float sortie(float x) { float y = 1. - clamp(x, 0., 1.); return 1. - y * y * y; }

/* place d'un polymère dans la galaxie, en coordonnées du volume. À l'entrée, la galaxie se dévoile
   du cœur vers le bord et ses bras se déroulent jusqu'à leur place */
float devoile(vec3 g) { return lisse(uEntree * 2.2 - length(g.xz) * .85); }
vec3 galaxie(vec3 g) {
  float e = 1. - devoile(g);
  float a = -.8 * e * e;
  float c = cos(a), s = sin(a);
  g.xz = vec2(c * g.x - s * g.z, s * g.x + c * g.z);
  return uGalO + uGalM * g;
}
/* de la galaxie vers le volume de propriétés : chaque polymère de la région quitte le disque à son tour
   et rejoint sa place entre les axes, en s'enroulant autour de la verticale (anim.w : son tour, 9 s'il reste dans la galaxie) */
vec3 lieu(vec3 pos, vec3 gal, vec4 anim, out float forme) {
  float f = lisse((uForme - anim.w) / .4);
  forme = f;
  vec3 p = mix(galaxie(gal), pos, f);
  float v = f * (1. - f);
  float a = v * 2.4;
  float c = cos(a), s = sin(a);
  p.xz = vec2(c * p.x - s * p.z, s * p.x + c * p.z);
  p.y += v * .34 * sin(anim.x);
  return p;
}
vec3 respiration(vec4 anim) {
  float om = .7 + .35 * fract(anim.x * 1.7);
  return .0046 * vec3(sin(uTemps * om + anim.x), cos(uTemps * om * .83 + anim.y), sin(uTemps * om * .71 + anim.z));
}
float dansZone(vec3 p) { return 1. - smoothstep(.84, 1.02, length(uZoneM * (p - uZoneC)) / uZoneE); }

/* projection : px appareil (origine en bas à gauche) et distance à la caméra */
vec3 ecran(vec3 p) {
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  vec4 c = projectionMatrix * mv;
  return vec3((c.xy / c.w * .5 + .5) * uRes, -mv.z);
}
float echelleProf(float prof) { return pow(uProfRef / prof, 1.7); }
float brumeProf(float prof) { return clamp((prof - uProfRef) / uProfDemi * .5 + .5, 0., 1.); }

/* la longue chaîne : place d'un nœud en px appareil, et son arrivée de 0 à 1 */
float arrivee(vec4 chaine) { return lisse((uDefile - chaine.w * .4) / .5); }
vec2 lieuChaine(vec4 chaine) {
  vec2 c = uChaineO + chaine.xy * uChainePas;
  c.y += uChainePas * .34 * sin(chaine.x * .11 + uTemps * .5);
  return c;
}
float rayonChaine(float g) { return g < 1.5 ? uRNoeud * 1.1 : (g < 2.5 ? uRNoeud * .78 : (g < 3.5 ? uRNoeud * .86 : uRNoeud * 1.22)); }
`;

const VERT_POINTS = /* glsl */`
attribute vec4 aGal, aAnim, aVar, aChaine;
attribute vec2 aLien;
uniform vec3 uAcier, uAcierFonce, uEncre, uCarmin, uPapier, uVif, uSable, uCuivre;
uniform vec4 uLisible;
uniform float uNuit, uBalX, uBalA, uFinale, uTaille, uEstompe, uTailleGal, uGalA, uZoom, uSurvol, uSurvolA;
varying vec3 vCol, vDedans;
varying float vAlpha, vAnneau, vR, vTrait, vTaille, vAdd;
${GLSL_COMMUN}
void main() {
  float forme;
  vec3 p = lieu(position, aGal.xyz, aAnim, forme);
  float m = dansZone(p) * forme;
  float nt = aLien.x * uLien * m;
  p += respiration(aAnim) * forme * (1. - nt);
  vec3 e = ecran(p);
  float ds = echelleProf(e.z), brume = brumeProf(e.z);

  float type = aVar.y;
  vec3 col = type < .5 ? uAcier : (type < 1.5 ? uEncre : uAcierFonce);
  float grain = fract(aVar.w);
  if (uNuit > .5 && type < 1.5) {
    vec3 ciel = aVar.w < 1. ? mix(uAcier, uVif, grain * grain) : (aVar.w < 2. ? uSable : uCuivre);
    col = type < .5 ? ciel : mix(ciel, uEncre, .55);
  }
  float anneau = step(1.5, type);
  float trait = .85;

  /* dans la galaxie : la profondeur est marquée (les points proches sont nets et plus grands, les lointains fins
     et pâles) ; vue de près, ce qui passerait devant le volume s'efface. La famille survolée s'encre */
  float dsg = clamp(pow(uProfRef / e.z, 2.4), .42, mix(2.15, 1.25, uZoom));
  float devant = mix(1., smoothstep(uProfRef - .95, uProfRef - .25, e.z), uZoom * uZoom);
  float famille = (1. - step(.5, abs(aGal.w - uSurvol))) * uSurvolA;
  float region = 1. - step(5., aAnim.w);        /* les polymères de la région visée restent pleins : ce sont eux le sujet */
  float alphaG = (type < .5 ? .88 : (type < 1.5 ? .72 : .92)) * mix(1., .36, brume) * devoile(aGal.xyz) * mix(devant * uGalA, 1., region);
  alphaG = min(1., alphaG * mix(1. - .28 * uSurvolA, 1.15, famille));
  float rG = aVar.x * uTailleGal * dsg;
  vec3 colG = mix(col, uEncre, famille * .5);
  /* ciel de nuit : les lointains restent lisibles, quelques points vifs scintillent doucement */
  alphaG = mix(alphaG, min(1., alphaG * 1.22), uNuit);
  float eclat = uNuit * step(.8, grain) * (1. - step(1.5, type));
  rG *= 1. + eclat * (.24 + .2 * sin(uTemps * (.5 + 1.3 * fract(grain * 37.)) + aAnim.x * 5.));
  /* dans le volume de propriétés */
  float alphaC = (type < .5 ? .94 : (type < 1.5 ? .62 : .9)) * mix(1., .46, brume);
  float rC = aVar.x * uTaille * ds;
  float alpha = mix(alphaG, alphaC, forme);
  float r = mix(rG, rC, forme);
  col = mix(colG, col, forme);

  /* criblage : derrière le plan, ce qui n'est pas dans la cible s'estompe ; dans la cible, les retenus restent
     entiers, les bien notés à moitié, les autres s'effacent presque ; la tranche lue se détache */
  float derriere = clamp((uBalX - p.x) / .05, 0., 1.) * forme;
  float poids = aLien.x > .5 ? 1. : mix(.16, .5, aVar.z);
  float dim = derriere * (1. - m * poids) * uRetour;
  alpha *= 1. - uEstompe * dim;
  r *= 1. - .26 * dim;
  float ecart = (p.x - uBalX) / .02;
  float tranche = exp(-ecart * ecart) * uBalA * forme;
  col = mix(col, uAcierFonce, tranche * .9);
  r *= 1. + .55 * tranche;
  alpha = mix(alpha, 1., tranche * .85);

  /* chaînes courtes : le candidat retenu devient un nœud ouvert */
  float en = sortie(nt);
  r = mix(r, uRNoeud * ds, en);
  anneau = mix(anneau, 1., en);
  col = mix(col, uAcierFonce, en);
  alpha = mix(alpha, 1., en);
  trait = mix(trait, 1.1, en);

  /* finalistes en carmin, cerclés de blanc en thème sombre */
  float fin = step(.5, aLien.y) * uFinale * clamp(m * 1.2, 0., 1.);
  col = mix(col, uCarmin, fin);
  anneau *= 1. - fin;
  r = mix(r, (uRNoeud + .8 + 1.7 * uNuit) * ds * mix(.6, 1., sortie(uFinale)), fin);
  float cercle = fin * uNuit;

  /* longue chaîne du défilement */
  vec2 px = e.xy;
  float tc = 0.;
  if (uDefile > 0.) {
    tc = arrivee(aChaine);
    float arc = sin(tc * 3.14159) * (aAnim.y - 3.14159) * 9. * uPx;
    px = mix(px, lieuChaine(aChaine), tc) + vec2(0., arc);
    float g = aChaine.z;
    if (aAnim.w > 5.) {
      /* le reste de la galaxie se retire : il garde sa forme, glisse à peine vers la chaîne et s'efface */
      px = mix(e.xy, px, .2);
      alpha *= 1. - smoothstep(.05, .6, tc);
    } else if (g < .5) {
      alpha *= 1. - smoothstep(.45, .96, tc);
      r *= 1. - .4 * tc;
    } else {
      alpha = mix(alpha, 1., tc);
      anneau = mix(anneau, (g < 2.5 ? 1. : 0.), tc);
      r = mix(r, rayonChaine(g), tc);
      col = mix(col, (g > 3.5 ? uCarmin : (g > 2.5 ? uAcier : uAcierFonce)), tc);
      trait = mix(trait, 1.15, tc);
    }
    cercle *= 1. - tc;
  }
  col = mix(col, uEncre, cercle);
  anneau = max(anneau, cercle);
  trait = mix(trait, 1.6, cercle);

  /* le texte de l'ouverture reste parfaitement lisible : le nuage s'efface sous lui */
  alpha *= mix(1., mix(uLisible.z, 1., smoothstep(uLisible.x, uLisible.y, px.x)), uLisible.w * (1. - tc));

  vCol = col;
  vDedans = mix(uPapier, uCarmin, cercle);
  /* en thème sombre, les points de la galaxie s'additionnent : la densité fait la lumière */
  vAdd = uNuit * .42 * (1. - anneau) * (1. - fin) * (1. - .7 * forme) * (1. - tc);
  vAlpha = alpha;
  vAnneau = anneau;
  vR = r * uPx;
  vTrait = trait * uPx;
  vTaille = 2. * (vR + 1.5);
  gl_PointSize = vTaille;
  gl_Position = vec4(px / uRes * 2. - 1., 0., 1.);
}
`;

const FRAG_POINTS = /* glsl */`
varying vec3 vCol, vDedans;
varying float vAlpha, vAnneau, vR, vTrait, vTaille, vAdd;
void main() {
  float d = length(gl_PointCoord - .5) * vTaille;
  float couv = clamp(vR + .5 - d, 0., 1.);
  float dedans = clamp(vR - vTrait + .5 - d, 0., 1.) * vAnneau;
  /* couleur prémultipliée : vAdd passe du recouvrement (0) à l'addition (1) */
  float a = couv * vAlpha;
  gl_FragColor = vec4(mix(vCol, vDedans, dedans) * a, a * (1. - vAdd));
}
`;

const VERT_LIAISONS = /* glsl */`
attribute vec3 aPosA, aGalA, aPosB, aGalB;
attribute vec4 aAnimA, aChaineA, aAnimB, aChaineB;
attribute vec2 aLiaison;
uniform float uEpais;
varying float vAlpha, vCote, vDemi;
${GLSL_COMMUN}
void noeud(vec3 pos, vec3 gal, vec4 anim, vec4 chaine, out vec2 px, out float r, out float m, out float tc) {
  float forme;
  vec3 p = lieu(pos, gal, anim, forme);
  m = dansZone(p) * forme;
  p += respiration(anim) * forme * (1. - uLien * m);
  vec3 e = ecran(p);
  px = e.xy;
  r = uRNoeud * echelleProf(e.z);
  tc = 0.;
  if (uDefile > 0.) {
    tc = arrivee(chaine);
    float arc = sin(tc * 3.14159) * (anim.y - 3.14159) * 9. * uPx;
    px = mix(px, lieuChaine(chaine), tc) + vec2(0., arc);
    r = mix(r, rayonChaine(chaine.z), tc);
  }
  r *= uPx;
}
void main() {
  vec2 a, b;
  float ra, rb, ma, mb, ta, tb, pe, alpha;
  noeud(aPosA, aGalA, aAnimA, aChaineA, a, ra, ma, ta);
  noeud(aPosB, aGalB, aAnimB, aChaineB, b, rb, mb, tb);
  if (aLiaison.y < .5) {
    pe = clamp((uLien - aLiaison.x * .45) / .55, 0., 1.);
    alpha = .85 * min(ma, mb) * uRetour * min(1., pe * 2.5) * (1. - smoothstep(0., .22, uDefile));
  } else {
    float t = min(ta, tb);
    pe = smoothstep(.7, 1., t);
    alpha = .9 * smoothstep(.6, .9, t);
  }
  vec2 d = b - a;
  float l = length(d);
  vec2 u = d / max(l, .0001), n = vec2(-u.y, u.x);
  float a0 = ra + 1.4 * uPx, a1 = l - rb - 1.4 * uPx;
  if (a1 <= a0) alpha = 0.;
  float demi = .5 * uEpais * uPx;
  vec2 q = a + u * mix(a0, mix(a0, a1, sortie(pe)), position.x) + n * position.y * (demi + 1.);
  vCote = position.y * (demi + 1.);
  vDemi = demi;
  vAlpha = alpha;
  gl_Position = vec4(q / uRes * 2. - 1., 0., 1.);
}
`;

const FRAG_TRAIT = /* glsl */`
uniform vec3 uCouleur;
varying float vAlpha, vCote, vDemi;
void main() {
  gl_FragColor = vec4(uCouleur, vAlpha * clamp(vDemi + .5 - abs(vCote), 0., 1.));
}
`;

/* Repères : axes, graduations, croix, coins, zone cible, contour du plan (coordonnées du volume) ;
   cercles gradués de la carte et mire de visée (coordonnées de la galaxie, uEnGal à 1).
   aStyle : épaisseur en px, opacité, début et durée du tracé (0 à 1) */
const VERT_REPERES = /* glsl */`
attribute vec3 aA, aB;
attribute vec4 aStyle;
uniform float uTrace, uOpacite, uPx, uProfRef, uProfDemi, uEnGal;
uniform vec2 uRes;
uniform vec3 uGalO;
uniform mat3 uGalM;
uniform vec4 uLisible;
varying float vAlpha, vCote, vDemi;
void main() {
  float g = clamp((uTrace - aStyle.z) / max(aStyle.w, .0001), 0., 1.);
  float visible = step(.0001, g);
  g = 1. - pow(1. - g, 3.);
  vec3 A = aA, B = mix(aA, aB, g);
  if (uEnGal > .5) { A = uGalO + uGalM * A; B = uGalO + uGalM * B; }
  vec4 ma = modelViewMatrix * vec4(A, 1.), mb = modelViewMatrix * vec4(B, 1.);
  vec4 ca = projectionMatrix * ma, cb = projectionMatrix * mb;
  vec2 a = (ca.xy / ca.w * .5 + .5) * uRes, b = (cb.xy / cb.w * .5 + .5) * uRes;
  vec2 d = b - a;
  float l = length(d);
  vec2 u = l > .0001 ? d / l : vec2(1., 0.), n = vec2(-u.y, u.x);
  float demi = .5 * aStyle.x * uPx;
  vec2 q = mix(a, b, position.x) + u * (position.x - .5) * uPx * .6 + n * position.y * (demi + 1.);
  float prof = mix(-ma.z, -mb.z, position.x);
  float brume = clamp((prof - uProfRef) / uProfDemi * .5 + .5, 0., 1.);
  vAlpha = aStyle.y * uOpacite * visible * mix(1., .55, brume)
    * mix(1., mix(uLisible.z, 1., smoothstep(uLisible.x, uLisible.y, q.x)), uLisible.w);
  vCote = position.y * (demi + 1.);
  vDemi = demi;
  gl_Position = vec4(q / uRes * 2. - 1., 0., 1.);
}
`;

const VERT_PLAN = /* glsl */`
uniform vec2 uRes;
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}
`;
const FRAG_PLAN = /* glsl */`
uniform vec3 uCouleur;
uniform float uOpacite;
varying vec2 vUv;
void main() {
  /* un voile très léger, un peu plus présent vers le sol */
  gl_FragColor = vec4(uCouleur, uOpacite * mix(1., .45, vUv.y));
}
`;

/* --------------------------------------------------------------------------
   5. Scène
   -------------------------------------------------------------------------- */

class Scene {
  constructor(T, hote, toile, gl) {
    this.T = T;
    this.hote = hote;
    this.toile = toile;
    this.section = hote.closest('section') || hote;
    this.prise = hote.querySelector('.scene3d__prise');
    this.fige = estFige();
    this.l = 0; this.h = 0; this.px = 1;
    this.visible = true;
    this.perdu = false;
    this.lance = this.fige;
    this.entree = this.fige ? 1 : 0;
    this.t = this.fige ? INSTANT_FIGE : 0;
    this.horloge = 0;
    this.defile = 0;
    this.pointeur = { x: 0, y: 0, lx: 0, ly: 0 };
    this.saisie = { actif: false, id: -1, x: 0, y: 0, lacet: 0, tangage: 0, vl: 0, vt: 0, repos: 9 };
    this.echelle = 1;
    this.k = 1;                                    /* échelle de la vue : k0 quand toute la galaxie est là, 1 au plus près du volume */
    this.k0 = .45;
    this.spin = this.fige ? GAL.fige : GAL.depart; /* rotation d'ensemble de la galaxie */
    this.explore = false;                          /* exploration libre : le récit est en pause */
    this.libre = 0;
    this.zl = 1; this.zlCible = 1;
    this.souris = null;                            /* pointeur dans la scène, en px */
    this.survol = -1; this.survolA = 0;
    this.ouvert = -1;
    this.decodes = [];
    this.cache = {};

    const r = this.rendu = new T.WebGLRenderer({ canvas: toile, context: gl, antialias: false, alpha: true, premultipliedAlpha: true });
    r.setClearColor(0x000000, 0);
    r.sortObjects = true;
    this.scene = new T.Scene();
    this.camera = new T.PerspectiveCamera(30, 1, .1, 60);
    this.volume = new T.Group();
    this.scene.add(this.volume);
    this.mvp = new T.Matrix4();
    this.m4 = new T.Matrix4();
    this.euler = new T.Euler(0, 0, 0, 'ZXY');
    this.v3 = new T.Vector3();

    this.palette = this.lirePalette();
    const [e1, e2, e3] = baseZone(), zr = ZONE.r;
    this.communs = {
      uTemps: { value: 0 }, uForme: { value: this.fige ? 1 : 0 }, uZoneE: { value: 1 }, uLien: { value: 0 }, uRetour: { value: 1 },
      uDefile: { value: 0 }, uPx: { value: 1 }, uProfRef: { value: 4 }, uProfDemi: { value: .9 }, uRNoeud: { value: 3 },
      uEntree: { value: this.fige ? 1 : 0 }, uGalO: { value: new T.Vector3() }, uGalM: { value: new T.Matrix3() },
      uChainePas: { value: 20 }, uZoneC: { value: new T.Vector3(...ZONE.c) },
      uZoneM: { value: new T.Matrix3().set(e1[0] / zr[0], e1[1] / zr[0], e1[2] / zr[0], e2[0] / zr[1], e2[1] / zr[1], e2[2] / zr[1], e3[0] / zr[2], e3[1] / zr[2], e3[2] / zr[2]) },
      uRes: { value: new T.Vector2(1, 1) }, uChaineO: { value: new T.Vector2(0, 0) },
      uLisible: { value: new T.Vector4(0, 1, 1, 0) }
    };
    this.construire();
    this.lireCalque();
    this.ecouter();
    this.taille();
  }

  /* Le nombre de polymères suit la place que la galaxie occupe à l'écran, pour garder partout le même grain :
     [toute la galaxie, dont la région visée]. Téléphone 6400 dont 1900, ordinateur 16000 dont 3300, grand écran 20000 dont 3800 */
  compter() {
    this.cadrer(this.hote.clientWidth || 1200, this.hote.clientHeight || 800);
    const N = Math.round(borne(.165 * this.rayon * this.rayon * (this.compact ? 1.8 : 1), 6400, this.compact ? 14000 : 20000) / 200) * 200;
    return [N, Math.round(borne(.021 * this.U * this.U, 1900, 3800) / 100) * 100];
  }

  /* Les couleurs de la scène, propres à chaque thème : sur papier, encre et acier ; sur la nuit, acier clair, sable et cuivre */
  lirePalette() {
    return {
      nuit: racine.getAttribute('data-theme') === 'sombre' ? 1 : 0,
      papier: couleur('--papier', '#ffffff'), encre: couleur('--galaxie-encre', '#272836'), acier: couleur('--galaxie-acier', '#759aab'),
      vif: couleur('--galaxie-vif', '#a9c3cf'), sable: couleur('--galaxie-sable', '#e4d7c5'), cuivre: couleur('--galaxie-cuivre', '#d49c6a'),
      noeud: couleur('--galaxie-noeud', '#4a6d7d'), retenu: couleur('--galaxie-retenu', '#9f2436'), repere: couleur('--galaxie-repere', '#272836'),
      limbe: couleur('--galaxie-limbe', '#272836'), mire: couleur('--galaxie-mire', '#4a6d7d'), voile: couleur('--galaxie-voile', '#a9c3cf')
    };
  }

  /* Changement de thème : on relit la palette, on la pose dans les uniformes, et une image est rendue tout de suite
     (la transition de theme.js photographie la page juste après) */
  repeindre() {
    const P = this.palette = this.lirePalette(), u = this.uPoints;
    u.uNuit.value = P.nuit;
    [[u.uAcier, P.acier], [u.uAcierFonce, P.noeud], [u.uEncre, P.encre], [u.uCarmin, P.retenu], [u.uPapier, P.papier], [u.uVif, P.vif],
      [u.uSable, P.sable], [u.uCuivre, P.cuivre], [this.uLiaisons.uCouleur, P.noeud], [this.uReperes.uCouleur, P.repere], [this.uZone.uCouleur, P.noeud],
      [this.uVoile.uCouleur, P.voile], [this.uCadre.uCouleur, P.mire], [this.uCarte.uCouleur, P.limbe], [this.uMire.uCouleur, P.mire]
    ].forEach(([cible, c]) => cible.value.set(c[0], c[1], c[2]));
    this.image();
  }

  matiere(vert, frag, uniformes, options) {
    return new this.T.ShaderMaterial(Object.assign({
      vertexShader: vert, fragmentShader: frag, uniforms: Object.assign({}, this.communs, uniformes),
      transparent: true, depthTest: false, depthWrite: false
    }, options));
  }

  /* géométrie d'un lot de traits : un quadrilatère par instance */
  lot(attributs, n) {
    const T = this.T, g = new T.InstancedBufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(new Float32Array([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0]), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    for (const nom in attributs) g.setAttribute(nom, new T.InstancedBufferAttribute(attributs[nom][0], attributs[nom][1]));
    g.instanceCount = n;
    return g;
  }

  construire() {
    const T = this.T, P = this.palette;
    const [N, Nr] = this.compter();
    this.N = N; this.Nr = Nr;
    /* les Nr premiers points sont les polymères de la région visée : ils ont une place dans la galaxie
       et une place dans le volume de propriétés. Les autres ne quittent pas la galaxie */
    const nuage = this.nuage = creerNuage(Nr, 7);
    const L = this.liaisons = construireLiaisons(nuage, 7, Nr < 2400 ? 40 : 64, Nr < 2400 ? .058 : .044);
    const C = construireChaine(nuage, L, 7);
    this.uMax = C.uMax;
    const G = creerGalaxie(N, Nr, 7), gal = this.gal = G.gal;

    /* 5.1 polymères */
    const pos = new Float32Array(N * 3), anim = new Float32Array(N * 4), vari = new Float32Array(N * 4);
    const lien = new Float32Array(N * 2), chaine = new Float32Array(N * 4);
    pos.set(nuage.pos); anim.set(nuage.anim); vari.set(nuage.vari); chaine.set(C.chaine);
    for (let i = 0; i < Nr; i++) lien[2 * i] = L.deg[i] > 0 ? 1 : 0;
    L.finals.forEach((i, k) => { lien[2 * i + 1] = k + 1; });
    const ra = alea(977), rt = alea(5501);
    for (let i = 0; i < N; i++) vari[4 * i + 3] = teinte(rt, gal[4 * i], gal[4 * i + 2], gal[4 * i + 3], i < Nr);
    for (let i = Nr; i < N; i++) {
      anim[4 * i] = ra() * TAU; anim[4 * i + 1] = ra() * TAU; anim[4 * i + 2] = ra() * TAU; anim[4 * i + 3] = 9;
      vari[4 * i] = G.style[2 * i]; vari[4 * i + 1] = G.style[2 * i + 1];
      /* au défilement : une place le long de la chaîne, vers laquelle le point glisse en s'effaçant */
      chaine[4 * i] = ra.entre(-1, 1) * C.uMax; chaine[4 * i + 1] = ra.gauss() * .3; chaine[4 * i + 3] = ra() * .5;
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    g.setAttribute('aGal', new T.BufferAttribute(gal, 4));
    g.setAttribute('aAnim', new T.BufferAttribute(anim, 4));
    g.setAttribute('aVar', new T.BufferAttribute(vari, 4));
    g.setAttribute('aLien', new T.BufferAttribute(lien, 2));
    g.setAttribute('aChaine', new T.BufferAttribute(chaine, 4));
    this.uPoints = {
      uAcier: { value: new T.Vector3(...P.acier) }, uAcierFonce: { value: new T.Vector3(...P.noeud) }, uEncre: { value: new T.Vector3(...P.encre) },
      uCarmin: { value: new T.Vector3(...P.retenu) }, uPapier: { value: new T.Vector3(...P.papier) }, uVif: { value: new T.Vector3(...P.vif) },
      uSable: { value: new T.Vector3(...P.sable) }, uCuivre: { value: new T.Vector3(...P.cuivre) }, uNuit: { value: P.nuit },
      uBalX: { value: -.7 }, uBalA: { value: 0 }, uFinale: { value: 0 }, uTaille: { value: 1 }, uEstompe: { value: .56 },
      uTailleGal: { value: .56 }, uGalA: { value: 1 }, uZoom: { value: 0 }, uSurvol: { value: -1 }, uSurvolA: { value: 0 }
    };
    const points = this.points = new T.Points(g, this.matiere(VERT_POINTS, FRAG_POINTS, this.uPoints,
      { blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcAlphaFactor }));
    points.frustumCulled = false;
    points.renderOrder = 6;
    this.volume.add(points);

    /* 5.2 liaisons : chaînes courtes de la zone (genre 0), longue chaîne du défilement (genre 1) */
    const paires = [];
    for (let e = 0; e < L.delais.length; e++) paires.push([L.liens[2 * e], L.liens[2 * e + 1], L.delais[e], 0]);
    for (let e = 0; e < C.paires.length; e += 2) paires.push([C.paires[e], C.paires[e + 1], 0, 1]);
    const nl = paires.length, A = {};
    for (const [nom, t] of [['aPosA', 3], ['aGalA', 3], ['aAnimA', 4], ['aChaineA', 4], ['aPosB', 3], ['aGalB', 3], ['aAnimB', 4], ['aChaineB', 4], ['aLiaison', 2]]) {
      A[nom] = [new Float32Array(nl * t), t];
    }
    const copier = (cible, e, source, i, t, pas = t) => { for (let k = 0; k < t; k++) cible[e * t + k] = source[i * pas + k]; };
    paires.forEach(([i, j, delai, genre], e) => {
      copier(A.aPosA[0], e, nuage.pos, i, 3); copier(A.aGalA[0], e, gal, i, 3, 4);
      copier(A.aAnimA[0], e, nuage.anim, i, 4); copier(A.aChaineA[0], e, C.chaine, i, 4);
      copier(A.aPosB[0], e, nuage.pos, j, 3); copier(A.aGalB[0], e, gal, j, 3, 4);
      copier(A.aAnimB[0], e, nuage.anim, j, 4); copier(A.aChaineB[0], e, C.chaine, j, 4);
      A.aLiaison[0][2 * e] = delai; A.aLiaison[0][2 * e + 1] = genre;
    });
    this.uLiaisons = { uCouleur: { value: new T.Vector3(...P.noeud) }, uEpais: { value: 1.25 } };
    const liaisons = this.maillesLiaisons = new T.Mesh(this.lot(A, nl), this.matiere(VERT_LIAISONS, FRAG_TRAIT, this.uLiaisons));
    liaisons.frustumCulled = false;
    liaisons.renderOrder = 5;
    this.volume.add(liaisons);

    /* 5.3 repères : axes, graduations, croix du sol et des murs, coins du cube */
    const segs = [];
    const trait = (a, b, ep, alpha, debut, duree) => segs.push([a, b, ep, alpha, debut, duree]);
    const o = -.5, r = alea(4242);
    const axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
    const vers = VERS;                                        /* sens des graduations, vers l'extérieur du cube */
    const departs = [.04, .34, .08];                          /* les axes du sol se tracent depuis l'origine, la verticale ensuite */
    this.axes3d = [];
    axes.forEach((d, k) => {
      const b = BASES[k], fin = [b[0] + d[0] * 1.04, b[1] + d[1] * 1.04, b[2] + d[2] * 1.04];
      trait(b, fin, 1, .5, departs[k], .42);
      this.axes3d.push({ base: b, bout: fin, dir: d, depart: departs[k] });
      for (let i = 0; i <= 25; i++) {
        const maj = i % 5 === 0, lg = maj ? .024 : .011, s = i / 25;
        const a = [b[0] + d[0] * s, b[1] + d[1] * s, b[2] + d[2] * s], v = vers[k];
        trait(a, [a[0] + v[0] * lg, a[1] + v[1] * lg, a[2] + v[2] * lg], 1, maj ? .46 : .3, departs[k] + .02 + s * .38, .1);
      }
    });
    /* la verticale de l'origine : un filet, sans graduation */
    trait([o, o, o], [o, .5, o], 1, .3, .16, .42);
    /* croix du sol (elles débordent largement du cube et s'effacent avec la distance) puis des deux murs du fond */
    const bras = .013;
    for (let i = -3; i <= 8; i++) {
      for (let j = -3; j <= 9; j++) {
        const x = o + i / 5, z = o + j / 5;
        const dehors = Math.max(0, Math.max(-i, i - 5, -j, j - 5)) / 4;
        const alpha = dehors > 0 ? .2 * Math.pow(1 - dehors * .8, 2) : .28;
        if (alpha < .012 || (i === 0 && j >= 0 && j <= 5) || (j === 0 && i >= 0 && i <= 5)) continue;
        const d0 = .4 + .45 * r() + dehors * .1;
        trait([x - bras, o, z], [x + bras, o, z], 1, alpha, d0, .12);
        trait([x, o, z - bras], [x, o, z + bras], 1, alpha, d0, .12);
      }
    }
    for (let i = 1; i <= 5; i++) {
      for (let j = 1; j <= 5; j++) {
        const s = o + i / 5, y = o + j / 5, d0 = .45 + .4 * r();
        trait([s - bras, y, o], [s + bras, y, o], 1, .2, d0, .12);
        trait([s, y - bras, o], [s, y + bras, o], 1, .2, d0, .12);
        trait([o, y, s - bras], [o, y, s + bras], 1, .2, d0, .12);
        trait([o, y - bras, s], [o, y + bras, s], 1, .2, d0, .12);
      }
    }
    /* les autres arêtes du cube, en filets très légers : elles donnent le volume sans l'enfermer */
    for (let k = 0; k < 3; k++) {
      for (let c = 1; c < 4; c++) {
        if (k === 1 && c === 2) continue;                     /* cette arête porte l'échelle verticale */
        const a = [o, o, o], k1 = (k + 1) % 3, k2 = (k + 2) % 3;
        if (c & 1) a[k1] = .5;
        if (c & 2) a[k2] = .5;
        const b = a.slice();
        b[k] = .5;
        trait(a, b, 1, .15, .5 + .1 * c + .05 * k, .4);
      }
    }
    this.uReperes = { uTrace: { value: this.fige ? 1 : 0 }, uOpacite: { value: 1 }, uEnGal: { value: 0 }, uCouleur: { value: new T.Vector3(...P.repere) } };
    const reperes = new T.Mesh(this.lotTraits(segs), this.matiere(VERT_REPERES, FRAG_TRAIT, this.uReperes));
    reperes.frustumCulled = false;
    reperes.renderOrder = 1;
    this.volume.add(reperes);

    /* 5.4 zone cible : trois ellipses en tirets, une par plan principal de l'ellipsoïde */
    const tirets = [], n = 96;
    for (let plan = 0; plan < 3; plan++) {
      for (let i = 0; i < n; i += 2) {
        const a0 = i / n * TAU, a1 = (i + 1.05) / n * TAU;
        const pt = (a) => plan === 0 ? [Math.cos(a), Math.sin(a), 0] : plan === 1 ? [Math.cos(a), 0, Math.sin(a)] : [0, Math.cos(a), Math.sin(a)];
        tirets.push([pt(a0), pt(a1), 1, plan === 0 ? .95 : .5, 0, 0]);
      }
    }
    this.uZone = { uTrace: { value: 1 }, uOpacite: { value: 0 }, uEnGal: { value: 0 }, uCouleur: { value: new T.Vector3(...P.noeud) } };
    const zone = this.zone = new T.Mesh(this.lotTraits(tirets), this.matiere(VERT_REPERES, FRAG_TRAIT, this.uZone));
    zone.frustumCulled = false;
    zone.renderOrder = 3;
    zone.matrixAutoUpdate = false;
    const [z1, z2, z3] = baseZone();
    this.zoneBase = new T.Matrix4().makeBasis(new T.Vector3(...z1), new T.Vector3(...z2), new T.Vector3(...z3)).setPosition(...ZONE.c);
    this.zoneEchelle = new T.Matrix4();
    this.volume.add(zone);

    /* 5.5 plan de balayage : un voile et son contour, posés sur l'axe de la transition vitreuse */
    const d = .56;
    const gp = new T.BufferGeometry();
    gp.setAttribute('position', new T.BufferAttribute(new Float32Array([0, -.5, -d, 0, -.5, d, 0, d + .02, d, 0, d + .02, -d]), 3));
    gp.setAttribute('uv', new T.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
    gp.setIndex([0, 1, 2, 0, 2, 3]);
    this.uVoile = { uCouleur: { value: new T.Vector3(...P.voile) }, uOpacite: { value: 0 } };
    const voile = new T.Mesh(gp, new T.ShaderMaterial({ vertexShader: VERT_PLAN, fragmentShader: FRAG_PLAN, uniforms: this.uVoile,
      transparent: true, depthTest: false, depthWrite: false, side: T.DoubleSide }));
    voile.frustumCulled = false;
    voile.renderOrder = 0;
    const cadre = [
      [[0, -.5, -d], [0, -.5, d], 1.25, 1, 0, 0], [[0, -.5, d], [0, d + .02, d], 1, .8, 0, 0],
      [[0, d + .02, d], [0, d + .02, -d], 1, .8, 0, 0], [[0, d + .02, -d], [0, -.5, -d], 1, .8, 0, 0],
      [[0, -.5, -.5], [0, -.5 - .05, -.5], 1.5, 1, 0, 0]
    ];
    this.uCadre = { uTrace: { value: 1 }, uOpacite: { value: 0 }, uEnGal: { value: 0 }, uCouleur: { value: new T.Vector3(...P.mire) } };
    const contour = new T.Mesh(this.lotTraits(cadre), this.matiere(VERT_REPERES, FRAG_TRAIT, this.uCadre));
    contour.frustumCulled = false;
    contour.renderOrder = 4;
    const plan = this.plan = new T.Group();
    plan.add(voile, contour);
    this.volume.add(plan);

    /* 5.6 carte de la galaxie, dans son plan : un cercle gradué comme le limbe d'un planisphère, un cercle
       intérieur en tirets, une croix au cœur. Tout se trace à l'entrée et tourne avec la galaxie */
    const carte = [], cercle = (rayon, a) => [rayon * Math.cos(a), 0, rayon * Math.sin(a)];
    const limbe = 1.13, pasA = TAU / 180;
    for (let i = 0; i < 180; i++) carte.push([cercle(limbe, i * pasA), cercle(limbe, (i + 1) * pasA), 1, .34, .2 + .5 * i / 180, .06]);
    for (let i = 0; i < 72; i++) {
      const a = i * TAU / 72, maj = i % 6 === 0;
      carte.push([cercle(limbe, a), cercle(limbe + (maj ? .05 : .022), a), 1, maj ? .5 : .3, .25 + .5 * i / 72, .08]);
    }
    for (let i = 0; i < 120; i += 2) carte.push([cercle(.62, i * TAU / 120), cercle(.62, (i + .9) * TAU / 120), 1, .22, .1 + .4 * i / 120, .05]);
    carte.push([[-.05, 0, 0], [.05, 0, 0], 1, .5, .02, .1], [[0, 0, -.05], [0, 0, .05], 1, .5, .02, .1]);
    this.uCarte = { uTrace: { value: this.fige ? 1 : 0 }, uOpacite: { value: 1 }, uEnGal: { value: 1 }, uCouleur: { value: new T.Vector3(...P.limbe) } };
    const carteM = new T.Mesh(this.lotTraits(carte), this.matiere(VERT_REPERES, FRAG_TRAIT, this.uCarte));
    carteM.frustumCulled = false;
    carteM.renderOrder = 0;
    this.volume.add(carteM);

    /* 5.7 mire de visée : un cercle en tirets autour de la région, quatre traits vers l'extérieur */
    const mire = [], cm = REGION, rm = GAL.mire, pm = (rayon, a) => [cm[0] + rayon * Math.cos(a), 0, cm[1] + rayon * Math.sin(a)];
    for (let i = 0; i < 64; i += 2) mire.push([pm(rm, i * TAU / 64), pm(rm, (i + 1.1) * TAU / 64), 1.25, .95, i / 64 * .7, .12]);
    for (let i = 0; i < 4; i++) mire.push([pm(rm * 1.06, i * TAU / 4), pm(rm * 1.3, i * TAU / 4), 1.25, .95, .7 + i * .05, .15]);
    this.uMire = { uTrace: { value: 0 }, uOpacite: { value: 0 }, uEnGal: { value: 1 }, uCouleur: { value: new T.Vector3(...P.mire) } };
    const mireM = this.mire = new T.Mesh(this.lotTraits(mire), this.matiere(VERT_REPERES, FRAG_TRAIT, this.uMire));
    mireM.frustumCulled = false;
    mireM.renderOrder = 2;
    this.volume.add(mireM);
  }

  lotTraits(segs) {
    const n = segs.length, A = new Float32Array(n * 3), B = new Float32Array(n * 3), S = new Float32Array(n * 4);
    segs.forEach((s, i) => {
      A.set(s[0], i * 3); B.set(s[1], i * 3);
      S[4 * i] = s[2]; S[4 * i + 1] = s[3]; S[4 * i + 2] = s[4]; S[4 * i + 3] = s[5];
    });
    return this.lot({ aA: [A, 3], aB: [B, 3], aStyle: [S, 4] }, n);
  }

  /* Taille : densité de pixels plafonnée, cadrage du volume dans la place libre, échelles en px */
  taille() {
    const l = this.hote.clientWidth, h = this.hote.clientHeight;
    if (!l || !h) return false;
    const compact = this.compact = l < 900;
    /* densité : 2 au plus, 1,5 sur téléphone, et jamais plus de 7 millions de pixels à remplir (très grands écrans) */
    const px = Math.max(1, Math.min(window.devicePixelRatio || 1, compact ? 1.5 : 2, Math.sqrt(7e6 / (l * h))));
    if (l === this.l && h === this.h && px === this.px) return false;
    this.l = l; this.h = h; this.px = px;
    this.rendu.setPixelRatio(px);
    this.rendu.setSize(l, h, false);
    const zone = this.cadrer(l, h), E = this.emprise, U = this.U;
    /* la prise couvre la place libre : c'est là, et seulement là, que l'on glisse pour tourner */
    if (this.prise) {
      const ps = this.prise.style, x0 = compact ? 0 : zone.x0, x1 = compact ? l : Math.min(l, zone.x1 + 60);
      ps.left = Math.round(x0) + 'px'; ps.top = Math.round(zone.y0 - 20) + 'px';
      ps.width = Math.round(x1 - x0) + 'px'; ps.height = Math.round(zone.y1 - zone.y0 + 30) + 'px';
    }
    const cam = this.camera;
    cam.aspect = l / h;
    cam.fov = 2 * Math.atan(h / (2 * U * DIST)) * 180 / Math.PI;
    this.D = DIST;
    cam.position.set(0, 0, this.D);
    cam.setViewOffset(l, h, -(this.cx - l / 2), -(this.cy - h / 2), l, h);
    cam.updateMatrixWorld(true);
    const c = this.communs;
    c.uPx.value = px;
    c.uRes.value.set(l * px, h * px);
    c.uProfRef.value = this.D;
    c.uRNoeud.value = compact ? 3 : 3.8;
    c.uChainePas.value = Math.max(compact ? 17 : 19, l / 66) * px;
    this.uPoints.uTaille.value = compact ? .88 : 1;
    /* les points de la galaxie suivent un peu sa taille à l'écran : fins sur une petite galaxie, plus pleins sur une grande */
    this.tailleGal = (compact ? .5 : .56) * borne(Math.sqrt(this.rayon / 310), .82, 1.12);
    /* derrière le bloc de texte (ordinateur) : le nuage est presque effacé, et ne revient qu'à droite de la ligne la plus longue */
    c.uLisible.value.set((this.texteDroit + 4) * px, (this.texteDroit + 104) * px, .05, compact ? 0 : 1);
    this.hote.classList.toggle('est-compact', compact);
    this.mesurer();
    /* côté des étiquettes des finalistes, choisi une fois pour la taille en cours : à droite de la zone
       s'il reste la place avant l'échelle verticale, à gauche sinon (téléphone, fenêtres étroites) */
    const zc = ecranBase(ZONE.c[0], ZONE.c[1], ZONE.c[2]), arete = ecranBase(.5, ZONE.c[1], -.5);
    const large = Math.max(80, ...this.finalistes.map((f) => (f.el && f.el._w) || 0));
    const debut = this.cx + zc[0] * U + U * ZONE.r[0] * 1.12 + 28 + 7;
    this.cote = !compact && debut + large + 22 < this.cx + arete[0] * U ? 1 : -1;
    return true;
  }

  /* Cadrage : le volume en pose de base tient dans la place libre. Ordinateur : à droite du texte, entre
     l'en-tête et la légende, avec un léger débord dans la marge. Téléphone : toute la largeur de la figure */
  cadrer(l, h) {
    const compact = this.compact = l < 900;
    const E = this.emprise || (this.emprise = emprise());
    const conteneur = Math.min(l, 1440), bord = (l - conteneur) / 2;
    let zone;
    /* les places sont lues dans la page, sans tenir compte des transformations en cours */
    const section = this.section;
    const place = (el) => {
      const r = { x: 0, y: 0, l: el.offsetWidth, h: el.offsetHeight };
      while (el && el !== section) { r.x += el.offsetLeft; r.y += el.offsetTop; el = el.offsetParent; }
      return r;
    };
    const lire = (sel) => { const el = section.querySelector(sel); return el && el.offsetParent ? place(el) : null; };
    if (compact) {
      zone = { x0: Math.max(20, l * .05), x1: l - Math.max(44, l * .1), y0: 36 + 40, y1: h - 36 - 34 };
      this.yLibre = h - 36;
      /* bas du témoin de phase, posé en haut de la figure : les repères de la scène restent dessous */
      const phases = lire('.ouverture__phases'), ici = place(this.hote);
      this.sousPhases = phases ? phases.y + phases.h - ici.y : 64;
      this.texteDroit = -400;
    } else {
      /* la place libre : à droite du chapo, sous l'en-tête, au dessus de la légende et du témoin de phase */
      const chapo = lire('.ouverture__chapo'), legende = lire('.ouverture__figure .legende'), phases = lire('.ouverture__phases');
      const entete = parseFloat(getComputedStyle(racine).getPropertyValue('--entete-h')) || 76;
      this.yLibre = Math.min(legende ? legende.y : h - 110, phases ? phases.y : h);
      zone = { x0: Math.max(l * .458, chapo ? chapo.x + chapo.l + 26 : 0), x1: Math.min(l - 84, l - bord + 84), y0: entete + 42, y1: this.yLibre - 22 };
      /* bord droit réel du bloc de texte (la ligne la plus longue du titre et du chapo) : la galaxie s'efface avant lui */
      let droit = 0;
      if (doc.createRange) {
        const x0 = this.hote.getBoundingClientRect().left, champ = doc.createRange();
        section.querySelectorAll('.ouverture__titre, .ouverture__chapo').forEach((el) => {
          if (!el.offsetParent) return;
          /* les nœuds de texte seulement : les boîtes des lignes du titre occupent toute la colonne */
          const marche = doc.createTreeWalker(el, NodeFilter.SHOW_TEXT);
          for (let n = marche.nextNode(); n; n = marche.nextNode()) {
            if (!n.nodeValue.trim()) continue;
            champ.selectNodeContents(n);
            const lignes = champ.getClientRects();
            for (let i = 0; i < lignes.length; i++) droit = Math.max(droit, lignes[i].right - x0);
          }
        });
      }
      if (!(droit > l * .2 && droit < l * .6)) droit = chapo ? chapo.x + chapo.l - 24 : l * .42;
      this.texteDroit = droit;
    }
    this.cadre = zone;
    const U = this.U = Math.min((zone.x1 - zone.x0) / (E.x1 - E.x0), (zone.y1 - zone.y0) / (E.y1 - E.y0));
    this.cx = (zone.x0 + zone.x1) / 2 - (E.x0 + E.x1) / 2 * U;
    this.cy = (zone.y0 + zone.y1) / 2 - (E.y0 + E.y1) / 2 * U;
    /* la galaxie au repos tient dans la même place libre : son grand axe sur la largeur, son petit axe sur la hauteur.
       k0 est l'échelle de la vue qui la montre entière ; à 1, le volume de propriétés remplit la place */
    this.penche = compact ? .6 : GAL.penche;
    this.recul = compact ? .7 : GAL.recul;
    const rayon = this.rayon = Math.min((zone.x1 - zone.x0) * (compact ? .45 : .455), (zone.y1 - zone.y0) * .74);
    this.k0 = borne(rayon / (GAL.taille * U), .22, .8);
    this.gx = (zone.x0 + zone.x1) / 2; this.gy = (zone.y0 + zone.y1) / 2 - (compact ? 0 : 6);
    this.haut = compact ? 0 : zone.y0 - 42;
    return zone;
  }

  /* ------------------------------------------------------------------------
     6. Récit, rotation, défilement
     ------------------------------------------------------------------------ */

  /* Enveloppes du récit pour l'instant u de la boucle, en secondes.
     0 à 5 la galaxie ; 5 à 12,6 visée, approche, le volume se forme ; 12,6 à 18 criblage ; 18,4 à 21 chaînes ;
     21 à 27 finalistes, la vue recule ; 27 à 32 retour à la galaxie */
  recit(u) {
    const approche = doux((u - 6.2) / 3.4), recul = doux((u - 23.6) / 3.4), retrait = doux((u - 27.4) / 3.4);
    return {
      amas: 1 - plage(5.4, 6.4, u) + plage(29.6, 30.8, u),
      vise: plage(5.0, 5.8, u) * (1 - plage(8.4, 9.4, u)),
      viseT: plage(5.0, 6.6, u),
      zoom: approche * (1 - (1 - this.recul) * recul) * (1 - retrait),
      trace: doux((u - 7.8) / 3.0),
      volA: 1 - plage(27.4, 28.8, u),
      forme: borne((u - 8.0) / 3.6) * (1 - borne((u - 27.6) / 3.0)),
      zoneA: plage(11.2, 12.4, u) * (1 - plage(27.2, 28.2, u)),
      zoneE: melange(1.5, 1, doux((u - 17.4) / 2.4)),
      balX: melange(-.64, .64, doux((u - 12.6) / 5.0)),
      balA: plage(12.6, 13.2, u) * (1 - plage(17.2, 17.9, u)),
      lien: doux((u - 18.4) / 2.4) * (1 - plage(27.2, 28.0, u)),
      finale: plage(21.0, 21.9, u) * (1 - plage(27.0, 27.8, u)),
      note: sortie((u - 21.4) / 1.2) * (1 - plage(27.0, 27.7, u)),
      retour: 1 - plage(27.2, 28.6, u),
      phase: u < 5.0 || u >= 29.8 ? 1 : u < 12.6 ? 2 : u < 18.4 ? 3 : u < 21.0 ? 4 : 5
    };
  }

  avancer(dt) {
    const c = this.communs, fige = this.fige;
    this.horloge += dt;
    /* exploration libre : le récit s'efface vers la galaxie au repos, puis attend là */
    this.libre += ((this.explore ? 1 : 0) - this.libre) * (1 - Math.exp(-dt * 3.4));
    if (this.explore && this.libre > .985) { this.libre = 1; this.t = 1.6; }
    else if (!this.explore && this.libre < .004) this.libre = 0;
    if (this.lance && !fige) {
      this.entree = Math.min(1, this.entree + dt / 3);
      if (this.ouvert < 0 && !this.explore) this.t += dt;
    }
    const u = this.t % DUREE, R = this.recit(u), L = this.libre;
    if (L > 0) {
      const m = 1 - L;
      R.zoom *= m; R.forme *= m; R.trace *= m; R.volA *= m; R.zoneA *= m; R.balA *= m; R.lien *= m; R.finale *= m; R.note *= m; R.vise *= m;
      R.amas = melange(R.amas, 1, L);
      if (L > .5) R.phase = 6;
    }
    this.R = R;

    /* défilement : progression lissée, la chaîne est formée aux deux cinquièmes de la course */
    const cible = fige ? 0 : borne(O.defile || 0);
    this.defile += (cible - this.defile) * (fige ? 1 : 1 - Math.exp(-dt * 12));
    if (Math.abs(cible - this.defile) < .0004) this.defile = cible;
    const p = this.defile, pc = borne(p / .42), efface = 1 - plage(0, .16, p);
    this.efface = efface;
    /* la page défile : l'exploration libre se termine d'elle même */
    if (this.explore && p > .1) this.explorer(false);

    /* la vue : k0 quand toute la galaxie est là, 1 au plus près du volume ; en exploration, le zoom libre s'y ajoute */
    const a = this.zoom = R.zoom;
    this.zl += (this.zlCible - this.zl) * (fige ? 1 : 1 - Math.exp(-dt * 6));
    const zl = 1 + (this.zl - 1) * L;
    this.k = Math.pow(this.k0, 1 - a) * zl;
    /* la galaxie tourne lentement sur elle même, plus lentement encore quand la vue est sur la région */
    if (this.lance && !fige) this.spin += dt * GAL.tour * (1 - .7 * a);
    this.euler.set(this.penche, this.spin, GAL.roulis, 'ZXY');
    const ge = c.uGalM.value.setFromMatrix4(this.m4.makeRotationFromEuler(this.euler)).multiplyScalar(GAL.taille).elements;
    /* elle est posée de sorte que la région visée entoure l'origine du volume */
    c.uGalO.value.set(-(ge[0] * REGION[0] + ge[6] * REGION[1]), -(ge[1] * REGION[0] + ge[7] * REGION[1]), -(ge[2] * REGION[0] + ge[8] * REGION[1]));

    c.uTemps.value = fige ? 0 : this.horloge;
    c.uEntree.value = fige ? 1 : this.entree;
    c.uForme.value = R.forme;
    c.uZoneE.value = R.zoneE;
    c.uLien.value = R.lien;
    c.uRetour.value = R.retour;
    c.uDefile.value = pc;
    const up = this.uPoints;
    up.uBalX.value = R.balX;
    up.uBalA.value = R.balA;
    up.uFinale.value = R.finale;
    up.uZoom.value = a;
    up.uGalA.value = melange(1, .42, a * a * R.trace);
    up.uTailleGal.value = this.tailleGal * melange(1, 1.12, a) * (1 + (zl - 1) * .3);
    this.survolA += ((this.survol >= 0 ? 1 : 0) - this.survolA) * (fige ? 1 : 1 - Math.exp(-dt * 9));
    up.uSurvolA.value = this.survolA < .004 ? 0 : this.survolA;
    this.uReperes.uTrace.value = R.trace;
    this.uReperes.uOpacite.value = efface * R.volA;
    this.uCarte.uTrace.value = fige ? 1 : this.entree;
    this.uCarte.uOpacite.value = efface * melange(1, .5, a);
    this.uMire.uTrace.value = R.viseT;
    this.uMire.uOpacite.value = R.vise * efface;
    this.mire.visible = R.vise > .003;
    this.uZone.uOpacite.value = R.zoneA * efface * .9;
    this.uVoile.uOpacite.value = R.balA * efface * .2;
    this.uCadre.uOpacite.value = R.balA * efface * .85;
    this.plan.position.x = R.balX;
    this.plan.visible = R.balA > .003;
    this.zone.visible = R.zoneA > .003;
    c.uLisible.value.w = this.compact ? 0 : 1;

    /* la ligne de la chaîne : elle part du cœur du nuage et descend vers le bas de l'ouverture */
    const yBas = this.yLibre - 76;
    const yLigne = melange(this.cy, yBas, lisse(p / .44));
    c.uChaineO.value.set(this.l * .5 * this.px, (this.h - yLigne) * this.px);

    this.tourner(dt, p);
    const z = R.zoneE, zr = ZONE.r;
    this.zone.matrix.copy(this.zoneBase).multiply(this.zoneEchelle.makeScale(zr[0] * z, zr[1] * z, zr[2] * z));
    this.zone.matrixWorldNeedsUpdate = true;
    this.volume.updateMatrixWorld(true);
    this.mvp.multiplyMatrices(this.camera.projectionMatrix, this.camera.matrixWorldInverse).multiply(this.volume.matrixWorld);
    this.calque(R, dt);
    this.rendu.render(this.scene, this.camera);
  }

  /* Vue et rotation : pose de base, lent balancement, inclinaison au pointeur avec inertie, glissement avec élan.
     Au repos le centre de la galaxie occupe le milieu de la place libre ; au plus près, c'est la région visée */
  tourner(dt, p) {
    const s = this.saisie, q = this.pointeur, vivant = this.fige ? 0 : 1, libre = this.explore, a = this.zoom;
    const k = 1 - Math.exp(-dt * 2.4);
    q.lx += (q.x - q.lx) * k;
    q.ly += (q.y - q.ly) * k;
    if (!s.actif) {
      s.lacet += s.vl * dt;
      s.tangage = borne(s.tangage + s.vt * dt, -.34, libre ? 1 : .5);
      const frein = Math.exp(-dt * 3.2);
      s.vl *= frein; s.vt *= frein;
      s.repos += dt;
      if (s.repos > 2.4 && !libre) {
        /* retour doux à la pose de base, par le plus court chemin (en exploration libre, la vue reste où on l'a laissée) */
        s.lacet = Math.atan2(Math.sin(s.lacet), Math.cos(s.lacet));
        const r = Math.exp(-dt * 1.3);
        s.lacet *= r; s.tangage *= r;
      }
    }
    const t = this.horloge * vivant;
    const lacet = LACET + .13 * Math.sin(t * TAU / 46) - q.lx * .11 + s.lacet + lisse(p / .6) * .7;
    const tangage = TANGAGE + .028 * Math.sin(t * TAU / 31 + 1) + q.ly * .07 + s.tangage;
    this.volume.rotation.set(tangage, lacet, 0, 'XYZ');
    /* cadrage vivant : tourné à la main, le volume recule juste assez pour rester dans sa place libre
       (ses noms d'axes ne passent ni sous l'en-tête ni sur la légende), puis revient avec la pose de base */
    const ecart = Math.abs(Math.atan2(Math.sin(s.lacet), Math.cos(s.lacet))) + Math.abs(s.tangage) * 1.5;
    const tour = lisse((ecart - .1) / .35) * (1 - borne(p / .2)) * plage(.55, .95, a);
    let e = 1;
    if (tour > 0 && this.cadre) {
      const E = emprise(lacet, tangage), U = this.U, z = this.cadre, bas = this.compact ? 8 : 26;
      e = Math.min(1, (z.x1 - this.cx) / (E.x1 * U), (this.cx - z.x0) / (-E.x0 * U), (z.y1 - bas - this.cy) / (E.y1 * U), (this.cy - z.y0) / (-E.y0 * U));
      e = melange(1, Math.max(.6, e), tour);
    }
    this.echelle += (e - this.echelle) * (this.fige ? 1 : 1 - Math.exp(-dt * 7));
    const ech = this.k * this.echelle, loin = 1 - a;
    this.Uk = this.U * ech;
    this.volume.scale.setScalar(ech);
    const v = this.v3.copy(this.communs.uGalO.value).applyEuler(this.volume.rotation).multiplyScalar(-ech * loin);
    this.volume.position.set(v.x + loin * (this.gx - this.cx) / this.U + q.lx * .018, v.y - loin * (this.gy - this.cy) / this.U - q.ly * .012, v.z);
  }

  projeter(x, y, z, sortieP) {
    const e = this.mvp.elements;
    const w = e[3] * x + e[7] * y + e[11] * z + e[15];
    sortieP.x = ((e[0] * x + e[4] * y + e[8] * z + e[12]) / w * .5 + .5) * this.l;
    sortieP.y = (1 - ((e[1] * x + e[5] * y + e[9] * z + e[13]) / w * .5 + .5)) * this.h;
    return sortieP;
  }

  /* ------------------------------------------------------------------------
     7. Calque d'étiquettes : noms des axes, chiffres de graduation, repères du plan et de la zone,
        finalistes (mire, filet, étiquette, fiche). Les textes viennent de index.html.
     ------------------------------------------------------------------------ */

  lireCalque() {
    const h = this.hote, tous = (s) => Array.prototype.slice.call(h.querySelectorAll(s));
    const calque = this.calqueEl = h.querySelector('.scene3d__calque');
    this.axesEl = ['x', 'y', 'z'].map((n) => h.querySelector('[data-axe="' + n + '"]'));
    this.repPlan = h.querySelector('[data-repere3d="plan"]');
    this.repZone = h.querySelector('[data-repere3d="zone"]');
    this.repVise = h.querySelector('[data-repere3d="vise"]');
    /* chiffres de graduation : 20 à 100 sur chaque axe, un seul zéro à l'origine */
    this.chiffres = [];
    if (calque) {
      const o = -.5, vers = VERS, dirs = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
      this.etiquettes = [];
      const ajouter = (texte, p, v) => {
        const el = doc.createElement('span');
        el.className = 'scene3d__chiffre';
        el.textContent = texte;
        calque.appendChild(el);
        this.chiffres.push({ el, p, v });
      };
      dirs.forEach((d, k) => {
        const b = BASES[k];
        for (let i = 1; i <= 5; i++) ajouter(String(i * 20), [b[0] + d[0] * i / 5, b[1] + d[1] * i / 5, b[2] + d[2] * i / 5], vers[k]);
      });
      ajouter('0', [o, o, o], [-.6, -.8, 0]);
    }
    const NS = 'http://www.w3.org/2000/svg';
    const svg = this.traits = h.querySelector('.scene3d__traits');
    /* amas : les étiquettes [data-amas] nomment les premiers amas, dans l'ordre ; chacune reçoit un point d'ancrage et un filet */
    this.amasEl = tous('[data-amas]').map((el, k) => {
      const am = { el, k, c: AMAS[k] ? AMAS[k].c : null, filet: null, point: null };
      if (!am.c) { el.hidden = true; return am; }
      if (svg) {
        am.filet = doc.createElementNS(NS, 'polyline');
        am.filet.setAttribute('class', 'scene3d__filet-amas');
        am.point = doc.createElementNS(NS, 'circle');
        am.point.setAttribute('class', 'scene3d__point-amas');
        am.point.setAttribute('r', '2.5');
        svg.appendChild(am.filet); svg.appendChild(am.point);
      }
      return am;
    }).filter((am) => am.c);
    /* finalistes : une mire sur le point, un filet, une étiquette qui porte la fiche */
    this.finalistes = tous('[data-finaliste]').map((el, k) => {
      const i = this.liaisons.finals[k];
      const f = { el, k, i, mire: null, filet: null, nom: el.querySelector('.scene3d__nom'), x: 0, y: 0, ey: 0, vu: false, decode: false };
      if (i === undefined) { el.hidden = true; return f; }
      f.texte = f.nom ? f.nom.textContent : '';
      f.p = [this.nuage.pos[3 * i], this.nuage.pos[3 * i + 1], this.nuage.pos[3 * i + 2]];
      f.mire = doc.createElement('span');
      f.mire.className = 'scene3d__mire';
      calque.insertBefore(f.mire, el);
      if (svg) {
        f.filet = doc.createElementNS(NS, 'polyline');
        f.filet.setAttribute('pathLength', '1');
        svg.appendChild(f.filet);
      }
      /* jauges de la fiche : la place du candidat sur chaque axe, sans aucun chiffre */
      ['x', 'y', 'z'].forEach((n, a) => {
        const j = el.querySelector('[data-jauge="' + n + '"]');
        if (j) j.style.setProperty('--v', borne(f.p[a] + .5, .04, 1).toFixed(3));
      });
      return f;
    });
    this.P = { x: 0, y: 0 };
    this.P2 = { x: 0, y: 0 };
    this.mesurer();
    /* la police mono arrive après coup : les largeurs sont relues */
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(() => { this.l = 0; this.taille(); if (this.fige || !this.boucle) this.image(); });
  }

  /* tailles des étiquettes, lues une fois (et à chaque changement de taille) : aucune lecture de mise en page par image */
  mesurer() {
    const lire = (el) => { if (el) { el._w = el.offsetWidth; el._h = el.offsetHeight; } };
    (this.axesEl || []).forEach(lire);
    (this.chiffres || []).forEach((c) => lire(c.el));
    lire(this.repPlan); lire(this.repZone); lire(this.repVise);
    (this.amasEl || []).forEach((am) => lire(am.el));
    (this.finalistes || []).forEach((f) => { lire(f.el); lire(f.mire); });
    this.q = window.devicePixelRatio || 1;
    this.cache = {};
  }

  /* pose une étiquette : (x, y) est son ancre, (ax, ay) son alignement en % de sa taille.
     La position finale est calée sur le pixel de l'écran, pour que le texte reste net pendant le mouvement */
  poser(el, cle, x, y, ax, ay) {
    const q = this.q || 1;
    const X = Math.round((x + (el._w || 0) * ax / 100) * q) / q, Y = Math.round((y + (el._h || 0) * ay / 100) * q) / q;
    const v = 'translate3d(' + X + 'px,' + Y + 'px,0)';
    if (this.cache[cle] !== v) { this.cache[cle] = v; el.style.transform = v; }
  }
  /* pour ce qui glisse lentement (les étiquettes d'amas suivent la rotation de la galaxie) : sans calage, le mouvement reste continu */
  glisser(el, cle, x, y, ax, ay) {
    const v = 'translate3d(' + (x + (el._w || 0) * ax / 100).toFixed(2) + 'px,' + (y + (el._h || 0) * ay / 100).toFixed(2) + 'px,0)';
    if (this.cache[cle] !== v) { this.cache[cle] = v; el.style.transform = v; }
  }
  opacite(el, cle, a) {
    const v = a < .004 ? '0' : a > .996 ? '1' : a.toFixed(2);
    if (this.cache[cle] !== v) { this.cache[cle] = v; el.style.opacity = v; }
  }

  calque(R, dt) {
    if (!this.calqueEl) return;
    const P = this.P, Q = this.P2, compact = this.compact, efface = this.efface, e = R.trace, o = -.5;
    const marge = 10;

    /* amas de la galaxie : un point d'ancrage sur l'amas, un filet, l'étiquette vers l'extérieur.
       Le pointeur éclaire l'amas le plus proche */
    const ge = this.communs.uGalM.value.elements, go = this.communs.uGalO.value;
    const surCarte = (x, z, S) => this.projeter(go.x + ge[0] * x + ge[6] * z, go.y + ge[1] * x + ge[7] * z, go.z + ge[2] * x + ge[8] * z, S);
    surCarte(0, 0, Q);
    const gx = Q.x, gy = Q.y, rayonAmas = .075 * GAL.taille * this.Uk;
    const visA = R.amas * efface * plage(.62, 1, this.entree), souris = this.souris;
    let proche = -1, dProche = Infinity;
    this.amasEl.forEach((am) => {
      const k = am.k, el = am.el;
      surCarte(am.c[0], am.c[1], P);
      let dx = P.x - gx, dy = P.y - gy;
      const d = Math.hypot(dx, dy) || 1;
      dx /= d; dy /= d;
      /* sous le texte, sous l'en-tête et hors de la scène, l'étiquette s'efface ; le téléphone n'en garde que quatre */
      let a = visA * (compact ? (k < 4 ? 1 : 0) : plage(this.l * .43, this.l * .5, P.x)) * plage(this.haut + 12, this.haut + 34, P.y + Math.min(0, dy * 26)) * (1 - plage(this.yLibre - 34, this.yLibre - 12, P.y));
      let cote = borne(dx * 3.2, -1, 1);
      const l1 = (compact ? 15 : 22) + rayonAmas * .5, larg = el._w || 90, x1 = P.x + dx * l1, y1 = P.y + dy * l1 * .8;
      const bordG = compact ? 8 : this.cadre.x0 - 14, bordD = this.l - 8;
      let x2 = x1 + cote * (compact ? 9 : 14), xe = x2 + cote * 6, gauche = xe + larg * (-50 + 50 * cote) / 100;
      if (gauche < bordG || gauche + larg > bordD) {
        /* pas la place sur le côté : l'étiquette se pose au bout du filet, centrée, ramenée dans la scène */
        cote = 0; x2 = x1;
        xe = borne(x1, bordG + larg / 2, bordD - larg / 2);
        if (Math.abs(xe - x1) > larg * .5) a = 0;
      }
      /* l'étiquette de l'amas survolé s'écarte de la pastille du curseur (posée en bas à droite du pointeur) : elle reste lisible */
      let ecart = 0;
      if (souris && k === this.survol) {
        const g0 = xe + larg * (-50 + 50 * cote) / 100, yc = y1 + (dy > 0 ? 1 : -1) * (1 - Math.abs(cote)) * 9;
        if (g0 < souris.x + 144 && g0 + larg > souris.x + 6 && yc + 9 > souris.y + 6 && yc - 9 < souris.y + 46) {
          const dessus = souris.y - 6 - yc, dessous = souris.y + 58 - yc;
          ecart = Math.abs(dessus) <= Math.abs(dessous) ? dessus : dessous;
        }
      }
      am.dy = (am.dy || 0) + (ecart - (am.dy || 0)) * Math.min(1, dt * 12);
      if (Math.abs(am.dy) < .05) am.dy = 0;
      const yl = y1 + am.dy;
      this.glisser(el, 'me' + k, xe, yl + (dy > 0 ? 1 : -1) * (1 - Math.abs(cote)) * 9, -50 + 50 * cote, -50);
      this.opacite(el, 'meo' + k, a);
      if (am.filet) {
        const pts = (P.x + dx * 5).toFixed(1) + ',' + (P.y + dy * 5).toFixed(1) + ' ' + x1.toFixed(1) + ',' + yl.toFixed(1) + ' ' + x2.toFixed(1) + ',' + yl.toFixed(1);
        if (this.cache['mf' + k] !== pts) { this.cache['mf' + k] = pts; am.filet.setAttribute('points', pts); }
        const c0 = 'translate(' + P.x.toFixed(1) + 'px,' + P.y.toFixed(1) + 'px)';
        if (this.cache['mc' + k] !== c0) { this.cache['mc' + k] = c0; am.point.style.transform = c0; }
        this.opacite(am.filet, 'mfo' + k, a);
        this.opacite(am.point, 'mco' + k, a);
      }
      if (souris && a > .5) {
        const ds = Math.hypot(souris.x - P.x, souris.y - P.y);
        if (ds < Math.max(38, rayonAmas * 1.5) && ds < dProche) { dProche = ds; proche = k; }
      }
    });
    if (proche !== this.survol) {
      this.amasEl.forEach((am) => {
        const oui = am.k === proche;
        am.el.classList.toggle('est-survole', oui);
        if (am.filet) { am.filet.classList.toggle('est-survole', oui); am.point.classList.toggle('est-survole', oui); }
      });
      this.hote.classList.toggle('a-survol', proche >= 0);
      this.survol = proche;
      if (proche >= 0) this.uPoints.uSurvol.value = proche;
    }

    /* repère de la mire de visée : au dessus du cercle en tirets */
    if (this.repVise) {
      this.projeter(0, 0, 0, P);
      this.poser(this.repVise, 'rv', P.x, P.y - GAL.mire * GAL.taille * this.Uk * .7 - 12, -50, -100);
      this.opacite(this.repVise, 'rvo', R.vise * plage(.5, 1, R.viseT) * efface);
    }

    /* noms des axes : au bout de chaque axe, alignés vers l'extérieur du volume */
    this.axes3d.forEach((a, k) => {
      const el = this.axesEl[k];
      if (!el) return;
      this.projeter(a.bout[0], a.bout[1], a.bout[2], P);
      this.projeter(a.base[0], a.base[1], a.base[2], Q);
      const dx = P.x - Q.x, dy = P.y - Q.y, d = Math.hypot(dx, dy) || 1;
      /* l'axe de la transition vitreuse porte ses chiffres en dessous : son nom passe sous eux */
      const ux = dx / d, uy = dy / d, ecart = (compact ? 10 : 14) + (k === 0 ? (compact ? 18 : 24) : 0);
      /* sous le bout des axes du sol, au dessus du bout de l'axe vertical ; le texte revient vers le volume */
      let x = P.x, y = P.y + (uy > 0 ? ecart : -ecart);
      const ax = -50 - 50 * borne(ux * 1.8, -1, 1), ay = uy > 0 ? 0 : -100;
      const larg = el._w || 120;
      /* jamais hors de la scène */
      const gauche = x + larg * ax / 100;
      if (gauche < marge) x += marge - gauche;
      if (gauche + larg > this.l - marge) x -= gauche + larg - (this.l - marge);
      /* quand la vue recule, les noms des deux axes du sol se rapprochent : le second garde une ligne d'écart avec le premier */
      const g = x + larg * ax / 100, haut = y + 12 * ay / 100;
      if (k === 0) { this.nomX = g; this.nomXl = larg; this.nomXy = haut; }
      else if (k === 2 && g < this.nomX + this.nomXl + 8 && g + larg > this.nomX - 8 && Math.abs(haut - this.nomXy) < 19) y += (haut >= this.nomXy ? 19 : -19) - (haut - this.nomXy);
      this.poser(el, 'a' + k, x, y, Math.round(ax), Math.round(ay));
      this.opacite(el, 'ao' + k, plage(a.depart + .36, a.depart + .62, e) * efface * R.volA);
    });

    /* chiffres de graduation, au bout des grandes graduations */
    this.chiffres.forEach((c, k) => {
      this.projeter(c.p[0], c.p[1], c.p[2], P);
      this.projeter(c.p[0] + c.v[0] * .03, c.p[1] + c.v[1] * .03, c.p[2] + c.v[2] * .03, Q);
      const dx = Q.x - P.x, dy = Q.y - P.y, d = Math.hypot(dx, dy) || 1, ecart = compact ? 11 : 14;
      this.poser(c.el, 'c' + k, Q.x + dx / d * ecart, Q.y + dy / d * ecart, -50, -50);
      this.opacite(c.el, 'co' + k, plage(.5, .95, e) * efface * R.volA * plage(.62, .8, this.k) * (compact && k % 5 % 2 === 0 && k < 15 ? 0 : 1));
    });

    /* repère du plan de balayage : accroché à son coin haut, côté observateur */
    if (this.repPlan) {
      this.projeter(R.balX, .58, .56, P);
      /* sur téléphone il s'aligne à droite du coin, pour ne pas recouvrir le nom de l'axe vertical ; jamais hors de la scène */
      const lp = this.repPlan._w || 110, ap = compact ? -100 : -50;
      const xp = borne(P.x, marge - lp * ap / 100, this.l - marge - lp * (1 + ap / 100));
      /* sur les formats étroits, il reste sous le témoin de phase posé en haut de la figure */
      this.poser(this.repPlan, 'rp', xp, compact ? Math.max(P.y - 8, this.sousPhases + 30) : P.y - 8, ap, -100);
      this.opacite(this.repPlan, 'rpo', R.balA * plage(-.62, -.5, R.balX) * (1 - plage(.3, .46, R.balX)) * efface);
    }
    /* repère de la zone cible : au dessus de l'ellipsoïde, tant que les chaînes ne sont pas tracées */
    const zc = ZONE.c;
    this.projeter(zc[0], zc[1], zc[2], Q);
    const rz = this.Uk * ZONE.r[0] * R.zoneE;
    if (this.repZone) {
      this.poser(this.repZone, 'rz', Q.x, Q.y - rz * .78 - 10, -50, -100);
      this.opacite(this.repZone, 'rzo', R.zoneA * (1 - plage(.1, .6, R.lien)) * (1 - R.balA * .0) * efface);
    }

    /* finalistes */
    const cote = this.cote || 1;
    const colX = Q.x + cote * (this.Uk * ZONE.r[0] * 1.12 + (compact ? 14 : 28));
    const pasY = compact ? 18 : 22;
    let yPrec = -Infinity;
    const visibles = R.finale * efface;
    const liste = this.finalistes.filter((f) => f.i !== undefined);
    liste.forEach((f) => { this.projeter(f.p[0], f.p[1], f.p[2], P); f.x = P.x; f.y = P.y; });
    liste.slice().sort((a, b) => a.y - b.y).forEach((f) => { f.ey = Math.max(f.y - (compact ? 9 : 13), yPrec + pasY); yPrec = f.ey; });
    liste.forEach((f) => {
      const k = f.k, a = visibles;
      const d1 = (compact ? 9 : 11) + 4;
      const sx = f.x + cote * (d1 + 2), sy = f.y;
      const mx = sx + cote * Math.min(Math.abs(f.ey - sy), Math.max(0, Math.abs(colX - cote * 8 - sx))), my = f.ey;
      this.poser(f.mire, 'fm' + k, f.x, f.y, -50, -50);
      this.opacite(f.mire, 'fmo' + k, a);
      const serre = sortie(R.finale).toFixed(2);
      if (this.cache['fs' + k] !== serre) { this.cache['fs' + k] = serre; f.mire.style.setProperty('--f', serre); }
      if (f.filet) {
        /* le palier du filet est calé sur le pixel : un trait net d'un pixel */
        const q = this.q || 1, yp = (Math.round(f.ey * q) + .5) / q;
        const pts = sx.toFixed(1) + ',' + sy.toFixed(1) + ' ' + mx.toFixed(1) + ',' + yp + ' ' + colX.toFixed(1) + ',' + yp;
        if (this.cache['fp' + k] !== pts) { this.cache['fp' + k] = pts; f.filet.setAttribute('points', pts); }
        const dash = (1 - R.note).toFixed(3);
        if (this.cache['fd' + k] !== dash) { this.cache['fd' + k] = dash; f.filet.style.strokeDashoffset = dash; }
        this.opacite(f.filet, 'fo' + k, a * (R.note > .01 ? 1 : 0));
      }
      const montre = plage(.82, 1, R.note) * efface;
      this.poser(f.el, 'fe' + k, colX + cote * 7, f.ey, cote > 0 ? 0 : -100, -50);
      this.opacite(f.el, 'feo' + k, montre);
      const vu = montre > .5;
      if (vu !== f.vu) {
        f.vu = vu;
        f.el.classList.toggle('est-visible', vu);
        f.mire.classList.toggle('est-visible', vu);
        f.el.classList.toggle('est-a-gauche', cote < 0);
        if (vu && !this.fige && f.nom) this.decodes.push({ el: f.nom, texte: f.texte, t: 0, duree: .7 + k * .12 });
        if (!vu && this.ouvert === k) this.fermer();
      }
    });

    /* décodage des étiquettes : les lettres se fixent de gauche à droite */
    if (this.decodes.length) {
      const jeu = 'ABCDEFGHKLMNPRSTUVXYZ0123456789';
      this.decodes = this.decodes.filter((d) => {
        d.t += dt;
        const n = d.texte.length, fixe = Math.floor(borne(d.t / d.duree) * n);
        let s = d.texte.slice(0, fixe);
        for (let i = fixe; i < n; i++) s += d.texte[i] === ' ' ? ' ' : jeu[(Math.random() * jeu.length) | 0];
        d.el.textContent = s;
        return fixe < n;
      });
    }

    /* phase du récit, lue par la feuille de style */
    const phase = String(this.defile > .12 ? 0 : R.phase);
    if (this.cache.phase !== phase) { this.cache.phase = phase; this.section.setAttribute('data-phase', phase); }
  }

  ouvrir(k) {
    if (this.ouvert === k) return;
    this.fermer();
    const f = this.finalistes[k];
    if (!f || !f.vu) return;
    this.ouvert = k;
    f.el.classList.add('est-ouvert');
    f.mire.classList.add('est-ouvert');
    this.hote.classList.add('a-fiche');
    /* la fiche ne sort jamais de la scène */
    const fiche = f.el.querySelector('.scene3d__fiche');
    if (fiche) {
      fiche.style.setProperty('--dx', '0px');
      const r = fiche.getBoundingClientRect(), s = this.hote.getBoundingClientRect();
      const dx = r.right > s.right - 12 ? s.right - 12 - r.right : r.left < s.left + 12 ? s.left + 12 - r.left : 0;
      fiche.style.setProperty('--dx', dx.toFixed(0) + 'px');
    }
    if (this.fige) this.image();
  }
  fermer() {
    if (this.ouvert < 0) return;
    const f = this.finalistes[this.ouvert];
    this.ouvert = -1;
    if (f) { f.el.classList.remove('est-ouvert'); f.mire.classList.remove('est-ouvert'); }
    this.hote.classList.remove('a-fiche');
  }

  /* ------------------------------------------------------------------------
     8. Cycle de vie : écoutes, boucle, pause, perte de contexte
     ------------------------------------------------------------------------ */

  ecouter() {
    const s = this.saisie, toile = this.toile, section = this.section, prise = this.prise || toile;
    this.surTaille = () => { if (this.taille()) { if (this.fige || !this.boucle) this.image(); } };
    if ('ResizeObserver' in window) { this.obsTaille = new ResizeObserver(this.surTaille); this.obsTaille.observe(this.hote); }
    window.addEventListener('resize', this.surTaille);
    if ('IntersectionObserver' in window) {
      this.obsVue = new IntersectionObserver((es) => { this.visible = es[es.length - 1].isIntersecting; this.relancer(); }, { threshold: 0 });
      this.obsVue.observe(this.hote);
    }
    this.surVisibilite = () => this.relancer();
    doc.addEventListener('visibilitychange', this.surVisibilite);
    this.surTheme = () => this.repeindre();
    doc.addEventListener('synboli:theme', this.surTheme);

    /* perte du contexte WebGL : on attend son retour, sinon le champ 2D prend la place */
    toile.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.perdu = true;
      this.relancer();
      this.delaiPerte = setTimeout(() => { if (this.perdu) repli('contexte', this); }, 4000);
    });
    toile.addEventListener('webglcontextrestored', () => {
      clearTimeout(this.delaiPerte);
      this.perdu = false;
      this.l = 0;
      this.taille();
      if (this.fige) this.image(); else this.relancer();
    });

    /* fiches des finalistes : survol, ou toucher sur un écran tactile */
    this.finalistes.forEach((f, k) => {
      if (f.i === undefined) return;
      [f.el, f.mire].forEach((el) => {
        el.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') { clearTimeout(this.delaiFiche); this.ouvrir(k); } });
        el.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') this.delaiFiche = setTimeout(() => this.fermer(), 140); });
        el.addEventListener('click', () => { if (this.ouvert === k) this.fermer(); else this.ouvrir(k); });
      });
    });
    this.surDehors = (e) => { if (this.ouvert >= 0 && !(e.target.closest && e.target.closest('[data-finaliste], .scene3d__mire'))) this.fermer(); };
    doc.addEventListener('pointerdown', this.surDehors, { passive: true });

    if (this.fige) return;

    /* inclinaison au pointeur (souris ou stylet), écoutée sur toute l'ouverture */
    this.surMouvement = (e) => {
      if (e.pointerType === 'touch') return;
      const r = section.getBoundingClientRect();
      this.pointeur.x = borne((e.clientX - r.left) / r.width * 2 - 1, -1, 1);
      this.pointeur.y = borne((e.clientY - r.top) / r.height * 2 - 1, -1, 1);
      /* place du pointeur dans la scène, pour éclairer l'amas survolé */
      const rs = this.hote.getBoundingClientRect();
      (this.souris || (this.souris = { x: 0, y: 0 })).x = e.clientX - rs.left;
      this.souris.y = e.clientY - rs.top;
    };
    this.surSortie = () => { this.pointeur.x = 0; this.pointeur.y = 0; this.souris = null; };
    section.addEventListener('pointermove', this.surMouvement, { passive: true });
    section.addEventListener('pointerleave', this.surSortie);

    /* glisser pour tourner. Au doigt : seulement à l'horizontale (touch-action: pan-y laisse le défilement vertical au navigateur) */
    const fin = (e) => {
      if (!s.actif || (e && e.pointerId !== s.id)) return;
      s.actif = false;
      s.repos = 0;
      this.hote.classList.remove('est-saisie');
      try { prise.releasePointerCapture(s.id); } catch (err) { /* capture déjà rendue */ }
      /* le geste est appris : l'étiquette du curseur ne revient plus */
      if (s.parcouru > 24) prise.removeAttribute('data-curseur');
    };
    prise.addEventListener('pointerdown', (e) => {
      if (e.button > 0 || s.actif) return;
      s.actif = true; s.id = e.pointerId; s.x = e.clientX; s.y = e.clientY; s.vl = 0; s.vt = 0; s.tm = performance.now();
      s.tactile = e.pointerType === 'touch';
      s.parcouru = 0;
      this.hote.classList.add('est-saisie');
      try { prise.setPointerCapture(e.pointerId); } catch (err) { /* pas de capture : le glissement reste suivi sur la prise */ }
    });
    prise.addEventListener('pointermove', (e) => {
      if (!s.actif || e.pointerId !== s.id) return;
      const maintenant = performance.now(), dt = Math.max(.008, (maintenant - s.tm) / 1000);
      const dl = (e.clientX - s.x) * .0062, dtg = s.tactile ? 0 : (e.clientY - s.y) * .0042;
      s.parcouru += Math.abs(e.clientX - s.x);
      s.x = e.clientX; s.y = e.clientY; s.tm = maintenant;
      s.lacet += dl;
      s.tangage = borne(s.tangage + dtg, -.34, this.explore ? 1 : .5);
      s.vl = melange(s.vl, borne(dl / dt, -5, 5), .5);
      s.vt = melange(s.vt, borne(dtg / dt, -3, 3), .5);
    });
    prise.addEventListener('pointerup', fin);
    prise.addEventListener('pointercancel', fin);
    prise.addEventListener('lostpointercapture', fin);

    /* exploration libre : le bouton de la page (aria-pressed) met le récit en pause ; on tourne sans retour à la pose
       de base et on zoome avec les deux boutons, les touches plus et moins, ou le pincement du pavé tactile.
       La molette seule n'est jamais retenue : la page défile toujours */
    const boite = this.boite = section.querySelector('[data-explorer]');
    const bouton = this.bouton = boite && boite.querySelector('[data-explorer-bouton]');
    if (!bouton) return;
    this.zoomEl = boite.querySelector('[data-explorer-zoom]');
    section.classList.add('est-explorable');
    this.surBoite = (e) => {
      const cible = e.target.closest ? e.target.closest('button') : null;
      if (!cible) return;
      if (cible === bouton) this.explorer(!this.explore);
      else if (cible.hasAttribute('data-zoom')) this.zoomer(cible.getAttribute('data-zoom') === 'plus' ? 1.45 : 1 / 1.45);
    };
    this.surTouche = (e) => {
      if (!this.explore || e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.key;
      if (t === 'ArrowLeft' || t === 'ArrowRight') { s.vl = t === 'ArrowLeft' ? -1.5 : 1.5; s.repos = 0; }
      else if (t === '+' || t === '=') this.zoomer(1.3);
      else if (t === '-' || t === '_') this.zoomer(1 / 1.3);
      else if (t === 'Escape') this.explorer(false);
      else return;
      e.preventDefault();
    };
    this.surMolette = (e) => {
      if (!this.explore || !e.ctrlKey) return;
      e.preventDefault();
      this.zoomer(Math.exp(-borne(e.deltaY, -60, 60) * .012));
    };
    boite.addEventListener('click', this.surBoite);
    boite.addEventListener('keydown', this.surTouche);
    prise.addEventListener('wheel', this.surMolette, { passive: false });
  }

  explorer(actif) {
    actif = !!actif && !this.fige;
    if (actif === this.explore) return;
    this.explore = actif;
    this.fermer();
    if (this.bouton) this.bouton.setAttribute('aria-pressed', actif ? 'true' : 'false');
    if (this.zoomEl) this.zoomEl.hidden = !actif;
    this.section.classList.toggle('est-libre', actif);
    if (!actif) { this.zlCible = 1; this.saisie.repos = 9; }
  }

  zoomer(facteur) {
    if (this.explore) this.zlCible = borne(this.zlCible * facteur, 1, 2.9);
  }

  /* une image, sans boucle (image fixe, redimensionnement à l'arrêt) */
  image() {
    if (this.perdu || !this.l) return;
    this.avancer(0);
  }

  lancer() {
    if (this.lance && !this.fige) return;
    this.lance = true;
    this.hote.classList.add('est-active');
    if (this.fige) this.image(); else this.relancer();
  }

  relancer() {
    const actif = this.lance && !this.fige && this.visible && !doc.hidden && !this.perdu && this.l > 0;
    if (actif && !this.boucle) {
      this.avant = performance.now();
      const tic = (maintenant) => {
        const dt = Math.min(.05, Math.max(0, (maintenant - this.avant) / 1000));
        this.avant = maintenant;
        const t0 = performance.now();
        this.avancer(dt);
        const ms = performance.now() - t0, m = API.mesures;
        m.images++;
        m.moyenne += (ms - m.moyenne) / Math.min(m.images, 120);
        if (m.images > 30 && ms > m.max) m.max = ms;
        this.boucle = requestAnimationFrame(tic);
      };
      this.boucle = requestAnimationFrame(tic);
    } else if (!actif && this.boucle) {
      cancelAnimationFrame(this.boucle);
      this.boucle = 0;
    }
  }

  detruire() {
    if (this.boucle) cancelAnimationFrame(this.boucle);
    this.boucle = 0;
    clearTimeout(this.delaiPerte);
    clearTimeout(this.delaiFiche);
    if (this.obsTaille) this.obsTaille.disconnect();
    if (this.obsVue) this.obsVue.disconnect();
    window.removeEventListener('resize', this.surTaille);
    doc.removeEventListener('visibilitychange', this.surVisibilite);
    doc.removeEventListener('synboli:theme', this.surTheme);
    doc.removeEventListener('pointerdown', this.surDehors);
    if (this.surMouvement) {
      this.section.removeEventListener('pointermove', this.surMouvement);
      this.section.removeEventListener('pointerleave', this.surSortie);
    }
    if (this.bouton) {
      this.explorer(false);
      this.boite.removeEventListener('click', this.surBoite);
      this.boite.removeEventListener('keydown', this.surTouche);
      this.section.classList.remove('est-explorable', 'est-libre');
    }
    this.scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); });
    this.rendu.dispose();
    this.toile.remove();
  }
}

/* --------------------------------------------------------------------------
   Replis et démarrage
   -------------------------------------------------------------------------- */

function annoncer(etat, raison) {
  API.etat = etat;
  O.scene = etat;
  doc.dispatchEvent(new CustomEvent('ouverture:scene3d', { detail: { etat, raison: raison || '' } }));
}

/* Le champ 2D reprend la place : sans WebGL, import raté, erreur au montage, contexte perdu pour de bon */
function repli(raison, scene) {
  if (API.etat === '2d') return;
  if (scene) { try { scene.detruire(); } catch (e) { /* la scène était déjà à moitié défaite */ } }
  API.scene = null;
  const hote = doc.querySelector('[data-scene3d]');
  if (hote) { hote.hidden = true; hote.classList.remove('est-active'); }
  annoncer('2d', raison);
  if (typeof O.repli === 'function') O.repli(raison);
}

function creerContexte(toile, fige) {
  const options = { alpha: true, antialias: false, depth: false, stencil: false, premultipliedAlpha: true,
    preserveDrawingBuffer: fige, powerPreference: 'default', failIfMajorPerformanceCaveat: false };
  try { return toile.getContext('webgl2', options); } catch (e) { return null; }
}

async function demarrer() {
  const hote = doc.querySelector('[data-scene3d]');
  if (!hote || API.scene) return;
  /* le préchargeur du moteur de mouvement, s'il tourne, attend que la scène soit montée (il a son propre plafond) */
  let pret = () => {};
  const M = window.SynboliMotion;
  if (M && typeof M.attendre === 'function') M.attendre(new Promise((resoudre) => { pret = resoudre; }));
  try { await monter(hote); } finally { pret(); }
}

async function monter(hote) {
  const toile = doc.createElement('canvas');
  toile.className = 'scene3d__toile';
  toile.setAttribute('aria-hidden', 'true');
  const gl = window.WebGL2RenderingContext ? creerContexte(toile, estFige()) : null;
  if (!gl) { repli('webgl'); return; }
  let T;
  /* chemin relatif à ce module, quelle que soit la page qui le charge (accueil, version française dans un sous-dossier) */
  try { T = await import(new URL('../vendor/three/three.module.min.js', import.meta.url).href); }
  catch (e) { repli('import'); return; }
  if (API.etat === '2d' || O.scene === '2d') return;       /* le délai de secours d'accueil.js a déjà monté le champ 2D : il reste */
  let scene;
  try {
    hote.hidden = false;
    hote.insertBefore(toile, hote.firstChild);
    scene = new Scene(T, hote, toile, gl);
  } catch (e) {
    if (toile.parentNode) toile.remove();
    repli('montage');
    return;
  }
  API.scene = scene;
  annoncer('3d');
  /* la scène entre avec la chorégraphie de l'ouverture (accueil.js), ou tout de suite si elle a déjà commencé */
  if (scene.fige || O.entree) scene.lancer();
  else doc.addEventListener('ouverture:entree', () => scene.lancer(), { once: true });
}

demarrer();
