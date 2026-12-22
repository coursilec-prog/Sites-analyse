/* ==========================================================================
   Synboli, ouverture de l'accueil : la base de polymères en galaxie (scene3d.js, module ES)
   --------------------------------------------------------------------------
   Une bille satinée par polymère, une teinte de la charte par famille. La lumière, la toile et le glisser viennent de
   socle3d.js, les billes de billes3d.js, les données tirées au sort de galaxie3d.js

   La toile reste collée à l'écran derrière l'ouverture et le contexte ([data-plongee]) : le défilement est une caméra.
     1. la galaxie, à la place du cadre [data-galaxie] : elle s'écarte du curseur, tourne quand on la glisse, montre la fiche
        de la bille survolée, et assemble en chaîne la famille choisie
     2. on plonge dedans ; une centaine de billes s'en détachent, passent devant l'écran et s'enfilent
     3. la chaîne prend sa place dans la page : [data-chaine-passage], la marge du texte, puis les trois [data-chaine-besoin]
   « Explorer la base » ([data-base3d]) : la même galaxie en plein écran, trois propriétés cibles et sept familles ;
   les billes hors cible tombent, les trois meilleures montent

   Tous les textes sont dans index.html, ce script n'écrit que des nombres
   Contrat avec accueil.js (window.SynboliOuverture) : entree (vrai quand l'entrée a démarré, évènement ouverture:entree),
   defile (0 à 1, du haut de la page jusqu'à la chaîne posée)
   window.Scene3D = { etat(), avancer(secondes), mesurer(images) } : avance la scène sans attendre, durée d'une image en ms, pour les essais
   ========================================================================== */
import { monter3D, borne, melange, lisse, vers, alea } from './socle3d.js';
import { billes3D, batonnets3D } from './billes3d.js';
import { construire, chaine, FAMILLES, RAYON } from './galaxie3d.js';

const doc = document, racine = doc.documentElement, O = window.SynboliOuverture || (window.SynboliOuverture = {});
const plongee = doc.querySelector('[data-plongee]'), boite = plongee && plongee.querySelector('[data-scene3d]');
const un = (s, r = plongee) => r.querySelector(s), tous = (s, r = plongee) => Array.from(r.querySelectorAll(s));
const RAD = Math.PI / 180, D0 = 11, ANGLE = 1.4, SATELLITES = 6;
const FR = /^fr/i.test(racine.lang), nombre = (n) => n.toLocaleString(FR ? 'fr-FR' : 'en-GB');
/* valeurs affichées, inventées : la page les signale comme une illustration */
const VALEURS = [(v) => Math.round(v * 80) * 50, (v) => 150 + Math.round(v * 35) * 10, (v) => Math.round(v * 100) * 10], UNITES = ['MPa', 'K', 'µS/cm'];
const amorti = (x) => 1 - Math.pow(1 - borne(x), 3), doux = (x) => { x = borne(x); return x * x * x * (x * (x * 6 - 15) + 10); };

/* --------------------------------------------------------------------------
   Explorateur : l'interface vit sans la scène, la scène lit base.*
   -------------------------------------------------------------------------- */
const base = { ouverte: false, cibles: [0, 0, 0], familles: FAMILLES.map(() => true), change: 0 };
let scene = null, dejaVue = false;
const INVITE = boite ? boite.getAttribute('data-curseur') || '' : '';

if (boite) {
  naviguer();
  const vue = monter3D(boite, fabriquer, { tournable: true, marge: 1, densite: 1.75 });
  /* le préchargeur du moteur de mouvement, s'il tourne, attend la première image (il a son propre plafond) ; sans 3D, l'explorateur et les familles se taisent */
  const M = window.SynboliMotion; let montee = () => {}; if (M && M.attendre) M.attendre(new Promise((fait) => { montee = fait; }));
  new MutationObserver(() => { const e = boite.dataset.etat3d; if (e !== 'attente') montee(); if (e === 'repli' && base.ouverte) un('[data-base-fermer]').click(); tous('[data-famille3d]').forEach((b) => { b.disabled = e === 'repli'; }); }).observe(boite, { attributes: true, attributeFilter: ['data-etat3d'] });
  window.Scene3D = { etat: () => scene && scene.etat(), avancer: (s) => scene && scene.avancer(s), mesurer: (n) => scene && scene.mesurerImage(n), vue };
}

function naviguer() {
  const volet = un('[data-base3d]'), ouvrir = un('[data-base-ouvrir]'), fermer = un('[data-base-fermer]'), titre = un('#base3d-titre');
  const reglages = tous('[data-base-cible]'), cases = tous('[data-base-famille]'), defi = un('[data-base-defi]');
  let caches = [];
  const montrer = () => {
    reglages.forEach((e, k) => { const s = e.closest('label').querySelector('[data-base-valeur]'), v = e.value / 100; base.cibles[k] = v; e.style.setProperty('--v', v);
      s.textContent = v ? s.dataset.modele.replace('{valeur}', nombre(VALEURS[k](v))) : s.dataset.libelle; e.setAttribute('aria-valuetext', s.textContent); });
    cases.forEach((e, k) => { base.familles[k] = e.checked; });
    /* la cible suit le visiteur : elle devient la note du défi */
    const notes = reglages.map((e, k) => (base.cibles[k] ? e.closest('label').querySelector('.reglage3d__nom').textContent.trim() + (FR ? '\u00a0: ' : ': ') + e.getAttribute('aria-valuetext') : '')).filter(Boolean);
    if (defi) defi.setAttribute('href', defi.getAttribute('href').split('#')[0] + (notes.length ? '#e=1&t=' + encodeURIComponent(notes.join('\n')) : ''));
    base.change++; if (scene) scene.reveiller();
  };
  const poser = (v) => { reglages.forEach((e, k) => { e.value = v[k]; }); montrer(); };
  const isoler = (oui) => {
    caches.forEach((e) => { e.inert = false; }); caches = []; if (!oui) return;
    for (let e = volet; e && e !== doc.body; e = e.parentElement) Array.from(e.parentElement.children).forEach((x) => { if (x !== e && x !== boite && !x.inert && !/^(SCRIPT|STYLE|TEMPLATE)$/.test(x.tagName)) { x.inert = true; caches.push(x); } });
  };
  const basculer = (oui) => {
    if (base.ouverte === oui) return; base.ouverte = oui;
    const L = window.SynboliMotion && window.SynboliMotion.lenis; if (L) { if (oui) L.stop(); else L.start(); }
    racine.classList.toggle('base3d-ouverte', oui); volet.hidden = !oui; isoler(oui);
    if (scene) { scene.choisir(-1); scene.mesurer(); }
    if (oui) { titre.focus({ preventScroll: true }); poser([0, 0, 0]); cases.forEach((e) => { e.checked = true; });
      /* la première cible se règle seule, une fois : on voit tout de suite à quoi servent les curseurs */
      const d = calme() ? 0 : 1100; clearTimeout(basculer.minuterie); basculer.minuterie = setTimeout(() => { if (base.ouverte && !base.touche) glisser([44, 40, 24]); }, d); }
    else { base.touche = false; clearTimeout(basculer.minuterie); poser([0, 0, 0]); cases.forEach((e) => { e.checked = true; }); montrer(); ouvrir.focus({ preventScroll: true }); }
  };
  const glisser = (v) => { const t0 = performance.now(), d = calme() ? 1 : 900; const pas = (t) => { if (!base.ouverte || base.touche) return; const k = doux((t - t0) / d); poser(v.map((x) => Math.round(x * k))); if (k < 1) requestAnimationFrame(pas); }; requestAnimationFrame(pas); };
  reglages.concat(cases).forEach((e) => { e.addEventListener('pointerdown', () => { base.touche = true; }); e.addEventListener('keydown', () => { base.touche = true; }); e.addEventListener('input', () => { base.touche = true; montrer(); }); });
  un('[data-base-zero]').addEventListener('click', () => { base.touche = true; cases.forEach((e) => { e.checked = true; }); poser([0, 0, 0]); });
  ouvrir.addEventListener('click', () => basculer(true)); fermer.addEventListener('click', () => basculer(false));
  doc.addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; if (base.ouverte) { e.preventDefault(); basculer(false); } else if (scene) scene.choisir(-1); });
}
function calme() { return racine.classList.contains('capture') || matchMedia('(prefers-reduced-motion: reduce)').matches; }

/* --------------------------------------------------------------------------
   Scène
   -------------------------------------------------------------------------- */
function fabriquer(c) {
  const T = c.T, grand = matchMedia('(min-width: 900px)').matches && !c.tactile, N = grand ? 2300 : 1150, POUSSIERE = grand ? 900 : 260;
  const g = construire(N, SATELLITES + POUSSIERE), total = g.total, POUDRE = N + SATELLITES, h = alea(77);
  const b = billes3D(c, total), sticks = batonnets3D(c, 100, c.teintes.grisClair), pos = b.pos, ton = b.ton;
  /* écart au rang (repère de la caméra) et sa vitesse, chute dans l'explorateur, taille */
  const ex = new Float32Array(total), ey = new Float32Array(total), ez = new Float32Array(total), ux = new Float32Array(total), uy = new Float32Array(total), uz = new Float32Array(total);
  const chute = new Float32Array(total), vchute = new Float32Array(total), lx = new Float32Array(total), lz = new Float32Array(total), attente = new Float32Array(total), etat = new Uint8Array(total);
  const presence = new Float32Array(total).fill(1), part = new Float32Array(total), taille = FAMILLES.map(() => 1), teinteBase = new Float32Array(total * 3);
  let tonsSales = true, temps = 0, depuisEntree = O.entree ? 0 : -1, plein = 0, defile = 0, figee = c.calme, garnie = false;

  for (let i = 0; i < N; i++) { b.voisines(i, g.voisines.subarray(i * 6, i * 6 + 6)); part[i] = borne(Math.hypot(g.x[i], g.z[i]) / RAYON, 0, 1.1); }
  for (let i = N; i < total; i++) part[i] = borne(Math.hypot(g.x[i], g.z[i]) / RAYON, 0, 1.2);
  const voisinesDeRang = (i) => { if (i < N) b.voisines(i, g.voisines.subarray(i * 6, i * 6 + 6)); else b.voisines(i, null); };

  /* premier plan : quelques grosses billes proches de l'objectif, hors du disque [x et y en rayons, distance, rayon, famille, flou assumé] */
  const PREMIER = grand
    ? [[.7, .47, 4.4, .42, 2], [.47, .6, 5.2, .15, 6], [.66, -.5, 5, .2, 4], [-.6, .3, 6, .12, 6], [.5, .3, 6.2, .09, 3], [-.3, -.62, 6.6, .1, 1]]
    : [[.64, .42, 4.6, .34, 2], [.4, .56, 5.4, .13, 6], [.6, -.44, 5.4, .17, 4], [-.86, .3, 6, .11, 6], [.3, .3, 6.4, .08, 3], [-.4, -.5, 7, .08, 1]];
  PREMIER.forEach((s, k) => { g.r[N + k] = s[3]; g.famille[N + k] = s[4]; });

  function teinter() {
    for (let i = 0; i < total; i++) { const k = c.teintes[FAMILLES[g.famille[i]].ton]; teinteBase[i * 3] = k.r; teinteBase[i * 3 + 1] = k.g; teinteBase[i * 3 + 2] = k.b; ton[i * 4] = k.r; ton[i * 4 + 1] = k.g; ton[i * 4 + 2] = k.b; ton[i * 4 + 3] = presence[i]; }
    sticks.matiere.color.copy(c.teintes.grisClair); b.theme(); tonsSales = true;
  }

  /* ---- Places lues dans la page, en pixels depuis le haut du document ---- */
  const lieux = { haut: 0, bas: 1, galaxie: null, textes: [], passage: null, besoins: [], base: null, retenus: [] };
  const rect = (e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top + scrollY, l: r.width, h: r.height }; };
  const union = (l) => { const r = l.filter(Boolean).map(rect).filter((q) => q.h); if (!r.length) return null; return [Math.min(...r.map((q) => q.x)), Math.min(...r.map((q) => q.y)), Math.max(...r.map((q) => q.x + q.l)), Math.max(...r.map((q) => q.y + q.h))]; };
  function mesurer() {
    const v = rect(plongee); lieux.haut = v.y; lieux.bas = v.y + v.h;
    lieux.galaxie = rect(un('[data-galaxie]')); lieux.passage = rect(un('[data-chaine-passage]'));
    lieux.besoins = tous('[data-chaine-besoin]').map(rect);
    const tete = tous('.ouverture__etiquette, .ouverture__titre .ligne > span'), suite = tous('.ouverture__chapo, .ouverture__boutons'), bas = tous('.ouverture__commandes, .ouverture__figure .legende');
    /* les billes laissent le texte tranquille : colonne de gauche et bandeau du bas sur ordinateur, dessus et dessous sur téléphone */
    const t1 = innerWidth >= 900 ? union(tete.concat(suite)) : union(tete), t2 = innerWidth >= 900 ? union(bas) : union(suite), fin = rect(un('[data-ouverture]'));
    lieux.textes = innerWidth >= 900 ? [[-400, t1[1] - 60, t1[2] + 40, fin.y + fin.h], [t2[0] - 60, t2[1] - 6, innerWidth + 400, fin.y + fin.h]] : [[-400, 0, innerWidth + 400, t1[3] + 2], [-400, t2[1] + 6, innerWidth + 400, fin.y + fin.h]];
    if (base.ouverte) { const s = un('[data-base-scene]').getBoundingClientRect(); lieux.base = { x: s.left, y: s.top, l: s.width, h: s.height };
      lieux.retenus = tous('.base3d__bille').map((e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 }; }); }
    garnir();
  }
  const hautBoite = () => (base.ouverte ? scrollY : figee ? lieux.haut : borne(scrollY, lieux.haut, Math.max(lieux.haut, lieux.bas - c.hauteur)));

  /* ---- La chaîne du défilement : un tracé dans la page, des billes enfilées dessus ---- */
  const grosses = [], petites = [];
  { const ordre = Array.from({ length: N }, (_, i) => i).sort((p, q) => g.r[q] - g.r[p]); ordre.forEach((i, k) => { if (k < N * .16) grosses.push(i); else if (g.famille[i] === 2) petites.push(i); }); melanger(grosses); melanger(petites); }
  function melanger(l) { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(h() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } }
  let fil = [];
  function garnir() {
    const P = lieux.passage, B = lieux.besoins, L = c.largeur; if (!P || !B.length || figee) return;
    const etroit = L < 900, x = (k) => k * L, y0 = P.y, H = P.h, pts = [];
    const centre = (q) => [q.x + q.l / 2, q.y + q.h / 2];
    /* la grande guirlande entre par la droite, puis longe la marge et passe par les trois besoins */
    if (!etroit) {
      const u = centre(B[0]), v = centre(B[1]), w = centre(B[2]), m = u[0] * .42;
      pts.push([x(1.12), y0 + H * .12], [x(.9), y0 + H * .4], [x(.72), y0 + H * .66], [x(.53), y0 + H * .47], [x(.35), y0 + H * .36], [x(.19), y0 + H * .62], [m * .55, y0 + H * .98],
        [m * .82, melange(y0 + H, u[1], .34)], [m * .5, melange(y0 + H, u[1], .68)], [m * 1.02, u[1] - 14], [melange(m, u[0], .62), u[1] + 40], [u[0], u[1]], [melange(u[0], v[0], .5), u[1] - 46], [v[0], v[1]],
        [melange(v[0], w[0], .5), v[1] + 42], [w[0], w[1]], [melange(w[0], x(1), .55), w[1] - 40], [x(1.1), w[1] + 30]);
    } else {
      const a = centre(B[0]), z = centre(B[B.length - 1]);
      pts.push([x(1.2), y0 + H * .28], [x(.86), y0 + H * .52], [x(.52), y0 + H * .76], [x(.2), y0 + H * .64], [x(-.22), y0 + H * .9], [x(-.42), melange(y0 + H, a[1], .5)], [x(-.26), a[1] - 78], [a[0] - 16, a[1] - 56]);
      B.forEach((q, k) => { const o = centre(q); pts.push([o[0], o[1]]); if (k < B.length - 1) { const s = centre(B[k + 1]); pts.push([o[0] + (k % 2 ? -9 : 11), (o[1] + s[1]) / 2]); } });
      pts.push([z[0] - 10, z[1] + 70], [x(-.2), z[1] + 170]);
    }
    const courbe = new T.CatmullRomCurve3(pts.map((q) => new T.Vector3(q[0], q[1], 0)), false, 'centripetal'), longueur = courbe.getLength(), q = new T.Vector3();
    courbe.arcLengthDivisions = 600; courbe.updateArcLengths();
    /* abscisses des trois besoins, pour y tenir une grosse bille exactement */
    const arrets = B.map((r) => { const o = centre(r); let m = 1e9, s = 0; for (let k = 0; k <= 600; k++) { courbe.getPointAt(k / 600, q); const d = Math.hypot(q.x - o[0], q.y - o[1]); if (d < m) { m = d; s = k / 600 * longueur; } } return { s, r: r.l / 2 }; });
    /* entre deux besoins, un motif régulier (une bille, un maillon) mis à l'échelle pour tomber juste */
    const al = alea(5), avant = fil, gros = etroit ? 17 : 25, mini = etroit ? 7.5 : 11; let nG = 0, nP = 0, s0 = 0, r0 = 0; fil = [];
    const ajouter = (r, lien, besoin, s) => { courbe.getPointAt(borne(s / longueur), q); fil.push({ i: lien ? petites[nP++ % petites.length] : grosses[nG++ % grosses.length], x: q.x, y: q.y, r, s, lien, besoin, fond: (al() - .5) * .05 + (lien ? .012 : 0), retard: al(), gonfle: 1 }); };
    arrets.concat({ s: longueur, r: 0 }).forEach((B, a) => {
      const libre = B.s - s0 - (B.r + r0) * .86, suite = []; let t = 0, lien = a > 0;
      while (t < libre || (B.r && !suite[suite.length - 1].lien)) { const r = lien ? mini * (.86 + al() * .3) : gros * (.7 + al() * .78) * (a || etroit ? 1 : 1.32 - .32 * lisse(.3, .5, t / libre)); suite.push({ r, lien }); t += r * (lien ? 1.6 : 1.72); lien = !lien; }
      let s = s0 + r0 * .86; const k = libre / t; suite.forEach((m) => { const d = m.r * k * (m.lien ? .8 : .86); s += d; ajouter(m.r * k, m.lien, -1, s); s += d; });
      if (B.r) ajouter(B.r, false, a, B.s); s0 = B.s; r0 = B.r;
    });
    if (garnie) { avant.forEach((m) => { voisinesDeRang(m.i); remettre(m.i); }); garnie = false; }
  }
  const remettre = (i) => { ton[i * 4] = teinteBase[i * 3]; ton[i * 4 + 1] = teinteBase[i * 3 + 1]; ton[i * 4 + 2] = teinteBase[i * 3 + 2]; tonsSales = true; };

  /* ---- Une famille s'assemble en chaîne ---- */
  let famille = -1, montage = null, avancee = 0, repos = 0;
  function choisir(f) {
    if (f === famille) f = -1; famille = f; repos = 0;
    tous('[data-famille3d]').forEach((e) => e.setAttribute('aria-pressed', String(+e.dataset.famille3d === f)));
    if (f >= 0) {
      if (montage) demonter();
      const m = chaine(f, c.largeur < 900 ? 20 : 32), l = []; for (let i = 0; i < N; i++) if (g.famille[i] === f) l.push(i); l.sort((p, q) => g.r[q] - g.r[p]);
      const rangs = Array.from(m.r.keys()).sort((p, q) => m.r[q] - m.r[p]), membres = []; rangs.forEach((a, k) => { membres[a] = l[k % l.length]; });
      const moyenne = [0, 1, 2].map((k) => { let s = 0; l.forEach((i) => { s += g.proprietes[i * 3 + k]; }); return s / l.length; }), centre = [0, 0, 0]; l.forEach((i) => { centre[0] += g.x[i] / l.length; centre[1] += g.y[i] / l.length; centre[2] += g.z[i] / l.length; });
      montage = { f, m, membres, moyenne, centre, k: new Float32Array(membres.length), retard: Array.from(m.x, (x) => (x / m.longueur + .5) * .9 + h() * .12) }; avancee = figee ? 9 : 0;
      const pres = membres.map(() => []); m.liens.forEach(([p, q]) => { pres[p].push(membres[q]); pres[q].push(membres[p]); }); membres.forEach((i, a) => b.voisines(i, pres[a])); b.voisinesChangees();
    }
    c.dessiner();
  }
  function demonter() { montage.membres.forEach((i) => { voisinesDeRang(i); remettre(i); }); b.voisinesChangees(); montage = null; }

  /* ---- Explorateur : qui reste, qui monte ---- */
  const retenus = [0, 1, 2].map(() => ({ i: -1, k: 0 })), partants = [], dansLaBase = new Uint8Array(N).fill(1), monte = new Uint8Array(total);
  let vuChange = -1, compte = N, affiche = N, annonce = 0;
  const voletRetenus = tous('[data-base-retenus] > li'), noms = tous('[data-base-famille-nom]').map((e) => e.textContent.trim());
  const nomDe = (i) => noms[g.famille[i]] + ' ' + String(101 + (i * 7) % 899);
  const mieux = (x, y) => y.s - x.s;
  function filtrer() {
    vuChange = base.change; compte = 0; const t = base.cibles, tops = FAMILLES.map(() => []);
    for (let i = 0; i < N; i++) {
      const p = g.proprietes, a = p[i * 3], d = p[i * 3 + 1], e = p[i * 3 + 2], ok = !base.ouverte || (base.familles[g.famille[i]] && a >= t[0] && d >= t[1] && e >= t[2]);
      if (ok) { compte++; if (base.ouverte && t[0] + t[1] + t[2] > 0) { const s = (a - t[0]) * (t[0] ? 1 : .2) + (d - t[1]) * (t[1] ? 1 : .2) + (e - t[2]) * (t[2] ? 1 : .2); const l = tops[g.famille[i]]; if (l.length < 3 || s > l[2].s) { l.push({ i, s }); l.sort(mieux); if (l.length > 3) l.pop(); } } }
      if (+ok !== dansLaBase[i]) { dansLaBase[i] = +ok; attente[i] = g.grain[i] * (ok ? .5 : .55); etat[i] = ok ? 3 : 1; if (!ok) { vchute[i] = -1.2 * g.grain[i]; } }
    }
    /* la meilleure de trois familles différentes, puis les suivantes s'il en manque */
    const tete = tops.map((l) => l.shift()).filter(Boolean).sort(mieux).slice(0, 3); if (tete.length < 3) tete.push(...tops.flat().sort(mieux).slice(0, 3 - tete.length));
    retenus.forEach((r, k) => {
      const n = tete[k] ? tete[k].i : -1; if (n === r.i) return;
      if (r.i >= 0) partants.push({ i: r.i, k: r.k, p: k });
      const j = partants.findIndex((q) => q.i === n); r.i = n; r.k = 0; if (j >= 0) { r.k = partants[j].k * .6; partants.splice(j, 1); }
      const li = voletRetenus[k]; if (!li) return; li.hidden = n < 0;
      if (n >= 0) { un('[data-retenu-nom]', li).textContent = nomDe(n); tous('[data-retenu-valeur]', li).forEach((e, q) => { e.textContent = nombre(VALEURS[q](g.proprietes[n * 3 + q])) + '\u00a0' + UNITES[q]; }); li.classList.remove('est-monte'); void li.offsetWidth; li.classList.add('est-monte'); }
    });
    monte.fill(0); retenus.forEach((r) => { if (r.i >= 0) monte[r.i] = 1; });
    if (base.ouverte) mesurer();
    annonce = .7;
  }
  const nombreVu = un('[data-base-nombre]'), mot = un('[data-base-mot]'), dire = un('[data-base-annonce]');
  function compter(dt) {
    affiche = figee || Math.abs(affiche - compte) < .6 ? compte : vers(affiche, compte, 5.5, dt); const n = Math.round(affiche), texte = nombre(n);
    if (nombreVu.textContent !== texte) { nombreVu.textContent = texte; nombreVu.hidden = !n; mot.textContent = n ? n === 1 ? mot.dataset.un : mot.dataset.plusieurs : mot.dataset.sansFamille; }
    if (annonce > 0 && (annonce -= figee ? 1 : dt) <= 0 && base.ouverte) dire.textContent = compte ? nombre(compte) + ' ' + (compte === 1 ? mot.dataset.un : mot.dataset.plusieurs) : mot.dataset.sansFamille;
  }

  /* ---- Pointeur, en pixels de la toile ---- */
  const pt = { x: 0, y: 0, vx: 0, vy: 0, la: false, vite: 0, force: 0, avantX: 0, avantY: 0 };
  let survol = -1, gonfle = 0, vedette = -1, appui = null;
  const ecoutes = [
    [window, 'pointermove', (e) => { const r = boite.getBoundingClientRect(); pt.x = e.clientX - r.left; pt.y = e.clientY - r.top; const dans = e.target.closest && e.target.closest('[data-plongee]');
      pt.la = !!dans && (e.pointerType === 'mouse' || c.tour.saisi) && !e.target.closest('a, button, label, .base3d__volet, .fiche3d__carte'); if (appui && Math.hypot(e.clientX - appui.x, e.clientY - appui.y) > 7) appui = null; }],
    [doc, 'pointerleave', () => { pt.la = false; }],
    [boite, 'pointerdown', (e) => { const r = boite.getBoundingClientRect(); pt.x = e.clientX - r.left; pt.y = e.clientY - r.top; appui = e.button ? null : { x: e.clientX, y: e.clientY }; }],
    [boite, 'pointerup', () => { if (!appui || defile > .2) return; appui = null; if (base.ouverte) return; const i = viser(c.tactile ? 16 : 4); if (i >= 0) choisir(g.famille[i]); else choisir(-1); }],
    [window, 'resize', () => mesurer()], [window, 'load', () => mesurer()]
  ];
  ecoutes.forEach(([n, t, f]) => n.addEventListener(t, f, { passive: true }));
  const legendes = tous('[data-famille3d]');
  /* téléphone : les noms sont sous le texte, on remonte à la galaxie pour voir la famille s'assembler */
  function ramener() { const y = Math.max(0, lieux.galaxie.y - c.hauteur * .2), l = window.SynboliMotion && window.SynboliMotion.lenis; if (l) l.scrollTo(y); else scrollTo({ top: y, behavior: figee ? 'auto' : 'smooth' }); }
  legendes.forEach((e) => { const f = +e.dataset.famille3d; e.onclick = () => { choisir(f); if (famille >= 0 && c.largeur < 900) ramener(); }; e.onpointerenter = (v) => { if (v.pointerType === 'mouse') vedette = f; }; e.onpointerleave = () => { vedette = -1; }; e.onfocus = () => { if (e.matches(':focus-visible')) vedette = f; }; e.onblur = () => { vedette = -1; }; });
  /* la bille la plus proche de l'oeil sous le pointeur, à quelques pixels près */
  function viser(tolerance) {
    let m = -1, mz = 1e9; const { f, cx, cy } = V;
    for (let i = 0; i < N; i++) { const j = i * 4, z = -pos[j + 2]; if (z < .5 || z > mz || presence[i] < .5) continue; const x = cx + pos[j] / z * f - pt.x, y = cy - pos[j + 1] / z * f - pt.y, r = Math.max(pos[j + 3] / z * f, 3) + tolerance; if (x * x + y * y < r * r) { m = i; mz = z; } }
    return m;
  }

  /* ---- Fiche ---- */
  const fiche = un('[data-fiche3d]'), carte = un('[data-fiche-carte]'), filFiche = un('[data-fiche-fil]'), ficheNom = un('[data-fiche-nom]'), fichePuce = un('.grain', fiche), ficheVal = tous('[data-fiche-valeur]'), ficheJauges = tous('.jauge3d i');
  const F = { cle: '', x: 0, y: 0, l: 0, h: 0 };
  function ecrireFiche(cle, f, nom, valeurs) {
    if (F.cle === cle) return; F.cle = cle; fiche.hidden = !cle; if (!cle) return;
    ficheNom.textContent = nom; fichePuce.className = 'grain grain--' + (FAMILLES[f].ton === 'grisClair' ? 'gris' : FAMILLES[f].ton);
    valeurs.forEach((v, k) => { ficheVal[k].textContent = nombre(VALEURS[k](v)) + '\u00a0' + UNITES[k]; ficheJauges[k].style.setProperty('--v', v.toFixed(3)); });
    F.l = carte.offsetWidth; F.h = carte.offsetHeight; F.neuve = true; fiche.classList.remove('est-la'); void fiche.offsetWidth; fiche.classList.add('est-la');
  }
  function placerFiche(px, py, r, dt) {
    const aGauche = px + r + 64 + F.l > c.largeur - 20, y = borne(py - F.h * .42, 84, c.hauteur - F.h - 16), x = aGauche ? Math.max(12, px - r - 64 - F.l) : px + r + 64;
    if (F.neuve || figee) { F.x = x; F.y = y; F.neuve = false; } else { F.x = vers(F.x, x, 12, dt); F.y = vers(F.y, y, 12, dt); }
    carte.style.transform = `translate(${F.x.toFixed(1)}px,${F.y.toFixed(1)}px)`;
    const bx = aGauche ? F.x + F.l : F.x, by = F.y + 26, a = Math.atan2(by - py, bx - px), d = Math.hypot(bx - px, by - py) - r - 3;
    filFiche.style.transform = `translate(${(px + Math.cos(a) * (r + 3)).toFixed(1)}px,${(py + Math.sin(a) * (r + 3)).toFixed(1)}px) rotate(${a.toFixed(3)}rad) scaleX(${Math.max(d, 0).toFixed(1)})`;
  }

  /* ---- Vue : une composition en pixels (centre, focale), une distance, une hauteur ---- */
  const V = { f: 900, cx: 0, cy: 0 }, A = new T.Matrix4(), R1 = new T.Matrix4(), R2 = new T.Matrix4(), W = new T.Matrix4(), W2 = new T.Matrix4(), S = new T.Matrix4(), cible = new T.Vector3(), tmp = new T.Vector3();
  function composer(l) { /* place de la galaxie dans l'ouverture */
    const p = lieux.galaxie, etroit = c.largeur < 900;
    if (etroit && relais) { l.cx = c.largeur * .52; l.cy = lieux.passage.y + c.hauteur * .42; l.R = c.largeur * .62; l.e = 34; l.roulis = -24; }
    else if (etroit) { l.cx = p.x + p.l * .58; l.cy = p.y + p.h * .5; l.R = Math.min(p.l * .66, p.h * .74); l.e = 40; l.roulis = -24; }
    else { l.cx = p.x + p.l * .585; l.cy = p.y + p.h * .47; l.R = Math.min(p.l * .7, p.h * .71); l.e = 37; l.roulis = -18; }
  }
  let relais = false;   /* téléphone : le texte défile sur la galaxie, elle sort donc avec lui et revient dans le passage, où l'on plonge */
  const comp = { cx: 0, cy: 0, R: 1, e: 0, roulis: 0 };

  /* tout ce qui sert à chaque image est créé une fois pour toutes */
  const RIEN = []; let pas = 0;
  const va = (v, x, k) => (figee ? x : vers(v, x, k, pas));
  function situer(d, er, az, hausse, m) {
    c.camera.rotation.set(-er, az, 0, 'YXZ'); c.camera.position.set(Math.sin(az) * Math.cos(er) * d, Math.sin(er) * d + hausse, Math.cos(az) * Math.cos(er) * d).add(cible);
    c.camera.updateMatrixWorld(true); m.multiplyMatrices(c.camera.matrixWorldInverse, A);
  }

  function image(dt) {
    pas = dt; temps += dt; if (!lieux.galaxie) mesurer();
    if (depuisEntree >= 0) { if (depuisEntree > .05 || !doc.querySelector('dialog[open]')) depuisEntree += dt; }   /* une fenêtre ouverte devant : la galaxie attend pour se dérouler */
    else if (O.entree || figee) { depuisEntree = figee ? 99 : 0; dejaVue = true; }
    if (figee) depuisEntree = 99;
    if (vuChange !== base.change) filtrer();
    plein = va(plein, base.ouverte ? 1 : 0, 3.4); if (plein < .0005) plein = 0; if (plein > .9995) plein = 1;
    const oy = hautBoite(), L = c.largeur, H = c.hauteur, serre = L < 900; relais = serre && !base.ouverte && !figee && oy > lieux.textes[1][1] - 16;
    defile = va(defile, figee || base.ouverte ? 0 : serre ? borne((oy - lieux.passage.y) / H / .52 + .54) : borne(O.defile || 0), 11); const p = defile * (1 - plein);
    avancee = figee ? (famille >= 0 ? 9 : 0) : borne(avancee + (famille >= 0 && p < .12 ? dt : -dt * 1.7), 0, 2.4); if (famille >= 0 && p >= .12) choisir(-1);
    const kF = doux(avancee / 1.1); if (montage && avancee <= 0) demonter();
    if (famille >= 0 && !figee) { repos = c.tour.saisi || Math.abs(c.tour.vx) > .1 || pt.la && pt.vite > 30 ? 0 : repos + dt; if (repos > 9) choisir(-1); }

    /* composition */
    composer(comp);
    let cx = comp.cx, cy = comp.cy - oy, R = comp.R, e = comp.e, roulis = comp.roulis;
    if (plein && lieux.base) { const k = doux(plein), q = lieux.base; cx = melange(cx, q.x + q.l * .5, k); cy = melange(cy, q.y + q.h * .54, k); R = melange(R, L < 900 ? Math.min(q.l * .64, q.h * .84) : Math.min(q.l * .46, q.h * .66), k); e = melange(e, 30, k); roulis = melange(roulis, -9, k); }
    const plonge = doux(p / .94), a = lisse(0, .5, p), f0 = R * D0 / RAYON, D = melange(D0, -9.5, plonge) + (depuisEntree < 3.2 ? (1 - amorti(depuisEntree / 3)) * 3.2 : 0) + kF * 3.2;
    V.f = melange(f0, Math.max(L, H) * 1.35, lisse(.62, .98, p)); V.cx = melange(cx, L / 2, a); V.cy = melange(cy, H / 2, a);
    e = melange(e, 9, a) + c.tour.y / RAD * .5 - c.pointeur.y * 2.2 * (1 - a); const az = c.pointeur.x * .045 * (1 - a);
    const tourne = ANGLE + (figee ? 0 : temps * .02) + c.tour.x + plonge * .5;
    A.makeRotationZ(roulis * RAD * (1 - a * .6)).multiply(R1.makeRotationX(5 * RAD)).multiply(R2.makeRotationY(tourne));
    cible.set(0, 0, 0); if (montage) { tmp.fromArray(montage.centre).applyMatrix4(A); cible.addScaledVector(tmp, kF * .5); }
    const er = e * RAD, hausse = Math.sin(borne(p / .9) * Math.PI) * .85;
    if (p > .001) situer(Math.max(D, 3.4), er, az, hausse, W2);
    situer(D, er, az, hausse, W); if (p <= .001) W2.copy(W);
    const n = .05, z1 = 60, P = c.camera.projectionMatrix;
    P.set(2 * V.f / L, 0, 1 - 2 * V.cx / L, 0, 0, 2 * V.f / H, 2 * V.cy / H - 1, 0, 0, 0, -(z1 + n) / (z1 - n), -2 * z1 * n / (z1 - n), 0, 0, -1, 0); c.camera.projectionMatrixInverse.copy(P).invert();
    const cw = c.camera.matrixWorldInverse.elements, hx = cw[4], hy = cw[5], hz = cw[6], m = W.elements, am = A.elements, sol = -3.5;

    /* pointeur : vite, il écarte large ; posé, il tient un petit vide */
    if (dt > 0) { pt.vx = vers(pt.vx, (pt.x - pt.avantX) / dt, 14, dt); pt.vy = vers(pt.vy, (pt.y - pt.avantY) / dt, 14, dt); pt.avantX = pt.x; pt.avantY = pt.y; }
    pt.vite = Math.hypot(pt.vx, pt.vy); pt.force = va(pt.force, pt.la && depuisEntree > 1.6 ? borne(.42 + pt.vite / 900, 0, 1.25) : 0, 7);
    const portee = Math.min(130, L * .2) * (p > .6 ? .8 : 1), pousse = pt.force > .01, amp = Math.min(54, L * .09) * pt.force, qx = (pt.x - V.cx) / V.f, qy = -(pt.y - V.cy) / V.f;
    for (let k = 0; k < 7; k++) taille[k] = va(taille[k], vedette < 0 || base.ouverte ? 1 : vedette === k ? 1.16 : .62, 7);
    const petit = va(b.poudre === undefined ? 1 : b.poudre, base.ouverte ? 0 : 1, 5); b.poudre = petit;
    const entre = depuisEntree < 3.4, fin = Math.min(total, b.limite), secoue = dt > 0 && !figee, raide = 74, frein = 9.5;

    for (let i = 0; i < fin; i++) {
      const j = i * 4; let x = g.x[i], y = g.y[i], z = g.z[i], r = g.r[i] * (i < N ? taille[g.famille[i]] : i < POUDRE ? 1 : petit);
      if (i >= N && i < POUDRE) { /* premier plan, attaché à l'image et non au disque */
        const s = PREMIER[i - N], d = s[2] - plonge * 13 - kF * -3 + (entre ? (1 - amorti((depuisEntree - .9) / 1.6)) * -4 : 0), q = 1 + Math.sin(temps * .5 + i) * .012;
        x = (cx + s[0] * R - V.cx) / V.f * s[2]; y = -(cy + s[1] * R * q - V.cy) / V.f * s[2]; z = -d; r *= (1 - plein) * R / 450 * (450 * D0 / RAYON) / V.f * melange(1, .6, kF);
        x += -c.pointeur.x * .05; y += -c.pointeur.y * .04;
      } else {
        if (entre) { /* la galaxie se déroule du coeur vers le bord */
          const t = (depuisEntree - .1 - part[i] * .95 - g.grain[i] * .3) / 1.5; if (t <= 0) { pos[j + 3] = 0; continue; }
          const o = amorti(t), an = (1 - o) * -(2.6 - part[i]), ca = Math.cos(an), sa = Math.sin(an), s = o * (1 + .06 * Math.sin(o * Math.PI)), tx = (x * ca - z * sa) * s; z = (x * sa + z * ca) * s; x = tx; y = y * s + (1 - o) * (g.grain[i] - .5) * 1.6; r *= lisse(0, .35, t);
        }
        if (etat[i]) {
          if (attente[i] > 0) attente[i] -= dt;
          else if (etat[i] === 1) { /* chute, rebond, puis la bille s'efface là où elle s'est posée */
            const wy = am[1] * x + am[5] * y + am[9] * z; vchute[i] += 15 * dt; chute[i] += vchute[i] * dt;
            if (wy - chute[i] - r < sol) { chute[i] = wy - r - sol; if (vchute[i] > 1.1) { vchute[i] *= -.4; const w = g.grain[i] * 40; ux[i] += Math.cos(w) * .5; lx[i] += Math.cos(w) * .12; lz[i] += Math.sin(w) * .12; } else { vchute[i] = 0; etat[i] = 2; attente[i] = .25 + g.grain[i] * .5; } }
          } else if (etat[i] === 2) { if (presence[i] > 0) { presence[i] = Math.max(0, presence[i] - dt * 2.4); ton[j + 3] = presence[i]; tonsSales = true; } }
          else { chute[i] = vers(chute[i], 0, 3.2 + g.grain[i] * 2, dt); lx[i] = vers(lx[i], 0, 4, dt); lz[i] = vers(lz[i], 0, 4, dt); vchute[i] = 0; if (presence[i] < 1) { presence[i] = Math.min(1, presence[i] + dt * 3); ton[j + 3] = presence[i]; tonsSales = true; } if (chute[i] < .003 && presence[i] >= 1) { etat[i] = 0; chute[i] = lx[i] = lz[i] = 0; } }
          if (figee) { presence[i] = ton[j + 3] = dansLaBase[i]; chute[i] = 0; etat[i] = 0; tonsSales = true; }
          r *= etat[i] === 2 ? .3 + .7 * presence[i] : 1;
        }
        const vx = m[0] * x + m[4] * y + m[8] * z + m[12], vy = m[1] * x + m[5] * y + m[9] * z + m[13], vz = m[2] * x + m[6] * y + m[10] * z + m[14];
        x = vx - hx * chute[i]; y = vy - hy * chute[i]; z = vz - hz * chute[i]; if (lx[i]) { x += lx[i] * 1.4; z += lz[i]; }
        if (p > .05 && z > -2.8 && z < 0) { /* on plonge : les billes s'ouvrent devant l'objectif au lieu de le toucher */
          const o = Math.hypot(x, y) + .001, k = 1 + lisse(2.8, .5, -z) * (r * 1.3 + .5) * Math.exp(-o * .7) / o; x *= k; y *= k; }
      }
      pos[j] = x; pos[j + 1] = y; pos[j + 2] = z; pos[j + 3] = z > -.05 ? 0 : r;
    }

    if (montage) assembler(kF, dt);
    if (p > .16) enfiler(p, oy, dt, W2.elements); else if (garnie) { fil.forEach((q) => { voisinesDeRang(q.i); remettre(q.i); }); b.voisinesChangees(); garnie = false; }
    if (plein > .01 || partants.length) monterRetenus(dt);

    /* ressorts : chaque bille garde son rang, le pointeur l'en écarte */
    if (secoue) {
      const tenue = survol;
      for (let i = 0; i < fin; i++) {
        const j = i * 4, r = pos[j + 3]; if (r <= 0) continue; let tx = 0, ty = 0, tz = 0; const z = -pos[j + 2];
        if (pousse && z > .3) { const dx = pos[j] - qx * z, dy = pos[j + 1] - qy * z, px = V.f / z, d = Math.hypot(dx, dy) * px;
          if (d < portee && i !== tenue) { const w = 1 - d / portee, k = w * w * amp / px / Math.max(d / px, .02) / (.72 + r * 1.4); tx = dx * k; ty = dy * k; tz = -w * w * .35 * pt.force; } }
        if (i === tenue) { tz = Math.min(1.5, z * .16) * gonfle; }
        if (!tx && !ty && !tz && !ux[i] && !uy[i] && !uz[i] && !ex[i] && !ey[i] && !ez[i]) continue;
        ux[i] += ((tx - ex[i]) * raide - ux[i] * frein) * dt; uy[i] += ((ty - ey[i]) * raide - uy[i] * frein) * dt; uz[i] += ((tz - ez[i]) * raide - uz[i] * frein) * dt;
        ex[i] += ux[i] * dt; ey[i] += uy[i] * dt; ez[i] += uz[i] * dt;
        if (Math.abs(ex[i]) + Math.abs(ey[i]) + Math.abs(ez[i]) + Math.abs(ux[i]) + Math.abs(uy[i]) + Math.abs(uz[i]) < 1e-4) ex[i] = ey[i] = ez[i] = ux[i] = uy[i] = uz[i] = 0;
        pos[j] += ex[i]; pos[j + 1] += ey[i]; pos[j + 2] += ez[i]; if (i === tenue) pos[j + 3] *= 1 + .3 * gonfle;
      }
    }

    /* bâtonnets, une fois les billes à leur place */
    sticks.debut(); if (montage && kF > .5) { const q = montage, l = q.m.liens; for (let a = 0; a < l.length; a++) { const u = l[a][0], v = l[a][1], k = lisse(.86, 1, Math.min(q.k[u], q.k[v])); if (k > 0) sticks.poser(pos, q.membres[u], q.membres[v], .062 * q.echelle, k); } } sticks.fin();

    survoler(p, dt); if (plein > 0 || base.ouverte) compter(dt);

    /* optique : la netteté est sur la galaxie, puis sur la chaîne ; le lointain se perd dans la page */
    const o = b.oeil, k1 = lisse(.7, 1, p); o.focale = V.f; o.net = melange(melange(Math.max(D - 1, 2.5), ZF, kF), 10, k1); o.ouverture = melange(melange(3.4, 11, kF), 5, k1) * (L < 900 ? .7 : 1);
    const k2 = lisse(.3, .62, p); o.brume[0] = melange(Math.max(D, 3) + (kF ? -4 * kF : -1), 14, k2); o.brume[1] = o.brume[0] + melange(8.5, 3.6, kF); o.brume[2] = melange(.8, .84, kF) * (1 - k2); o.proche = PROCHE;
    if (montage) { o.brume[0] = melange(D - 1, ZF + 1.1, kF); }
    const libre = (serre ? 1 - lisse(.5, .7, p) : 1 - lisse(.16, .32, p)) * (1 - plein);
    if (libre > .001 && lieux.textes.length) b.reserve(lieux.textes, L < 900 ? 26 : 34, libre, oy); else b.reserve(RIEN);
    if (p < .6) { S.makeTranslation(0, -sol, 0).multiply(c.camera.matrixWorld); b.recevoir(S, 9.5, 9.5); b.fuite.set(.3, -.35, .34); b.force = (c.sombre ? .34 : .2) * (1 - lisse(.08, .4, p)) * (1 - kF * .6) * borne(depuisEntree / 1.6); }
    else { const d = 11.1; S.set(1, 0, 0, -(L / 2 - V.cx) / V.f * d, 0, 0, 1, d, 0, -1, 0, -(H / 2 - V.cy) / V.f * d, 0, 0, 0, 1); b.recevoir(S, L / 2 / V.f * d * 1.2, H / 2 / V.f * d * 1.2); b.fuite.set(.26, .55, .3); b.force = (c.sombre ? .4 : .26) * lisse(.8, 1, p); }
    if (tonsSales) { b.tonsChanges(); tonsSales = false; }
    b.dessiner();
  }
  const ZF = 6.4, PROCHE = [.4, 1];

  /* la famille choisie : ses billes viennent devant l'objectif, prennent leur place dans le motif, la chaîne vrille doucement */
  function assembler(kF, dt) {
    const q = montage, M = q.m, etroit = c.largeur < 900, bord0 = etroit ? 26 : lieux.textes[0][2] + 74, bord1 = c.largeur - (etroit ? 26 : 34), large = Math.min(bord1 - bord0, 860), s = Math.min(large / (M.longueur + .6), lieux.galaxie.h * .27) * ZF / V.f; q.echelle = s;
    const x0 = ((bord0 + bord1) / 2 - V.cx) / V.f * ZF, y0 = -(comp.cy - hautBoite() - V.cy) / V.f * ZF, vr = (figee ? .5 : temps * .32) + c.tour.x * 1.4, cr = Math.cos(vr), sr = Math.sin(vr);
    for (let a = 0; a < q.membres.length; a++) {
      const i = q.membres[a], j = i * 4, k = doux((avancee - q.retard[a]) / 1.05); q.k[a] = k; if (k <= 0) continue;
      const x = M.x[a], yy = M.y[a], zz = M.z[a], tw = x * .16, ct = Math.cos(tw), st = Math.sin(tw), y1 = yy * ct - zz * st, z2 = yy * st + zz * ct;
      const y = y1 * cr - z2 * sr + Math.sin(x * .62 + .4) * .5, z = y1 * sr + z2 * cr + Math.cos(x * .5) * .35, arc = Math.sin(k * Math.PI) * .6;
      pos[j] = melange(pos[j], x0 + x * s, k); pos[j + 1] = melange(pos[j + 1], y0 + y * s, k) + arc * (q.retard[a] - .5) * .8; pos[j + 2] = melange(pos[j + 2], -ZF + z * s, k) + arc; pos[j + 3] = melange(pos[j + 3], M.r[a] * s * 1.12, k);
      const t = M.tons[a]; if (t !== 'famille') { const u = c.teintes[t]; ton[j] = melange(teinteBase[i * 3], u.r, k); ton[j + 1] = melange(teinteBase[i * 3 + 1], u.g, k); ton[j + 2] = melange(teinteBase[i * 3 + 2], u.b, k); tonsSales = true; }
    }
  }

  /* la chaîne du défilement : détachées de la galaxie, les billes passent devant l'écran puis se posent sur le tracé */
  function enfiler(p, oy, dt, w) {
    if (!fil.length) return;
    if (!garnie) { garnie = true; fil.forEach((q, k) => { b.voisines(q.i, [k > 0 ? fil[k - 1].i : -1, k < fil.length - 1 ? fil[k + 1].i : -1, k > 1 ? fil[k - 2].i : -1, k < fil.length - 2 ? fil[k + 2].i : -1]); }); b.voisinesChangees(); }
    const n = fil.length, d0 = 10, tn = figee ? 0 : temps;
    for (let a = 0; a < n; a++) {
      const q = fil[a], i = q.i, j = i * 4, k = doux((p - .2 - a / n * .3 - q.retard * .05) / .44); if (k <= 0) continue;
      const gx = g.x[i], gy = g.y[i], gz = g.z[i], x = w[0] * gx + w[4] * gy + w[8] * gz + w[12], y = w[1] * gx + w[5] * gy + w[9] * gz + w[13], z = Math.min(w[2] * gx + w[6] * gy + w[10] * gz + w[14], -1.2);
      const d = d0 * (1 + q.fond) * (1 - .6 * Math.sin(k * Math.PI)), o = Math.sin(tn * .7 + q.s * .008) * 5, o2 = Math.cos(tn * .55 + q.s * .006) * 4, fixe = q.besoin >= 0 ? .25 : 1;
      const X = (q.x + o2 * fixe - V.cx) / V.f * d, Y = -(q.y - oy + o * fixe - V.cy) / V.f * d;
      pos[j] = melange(x, X, k); pos[j + 1] = melange(y, Y, k); pos[j + 2] = melange(z, -d, k); pos[j + 3] = melange(g.r[i], q.r / V.f * d0 * q.gonfle, k);
      if (q.besoin >= 0) { const u = c.teintes[['carmin', 'vert', 'acier'][q.besoin]]; ton[j] = melange(teinteBase[i * 3], u.r, k); ton[j + 1] = melange(teinteBase[i * 3 + 1], u.g, k); ton[j + 2] = melange(teinteBase[i * 3 + 2], u.b, k); tonsSales = true; q.gonfle = figee ? 1 : vers(q.gonfle, besoinVu === q.besoin ? 1.22 : 1, 8, dt); }
    }
  }
  let besoinVu = -1;
  tous('.besoin').forEach((e, k) => { e.onpointerenter = () => { besoinVu = k; }; e.onpointerleave = () => { besoinVu = -1; }; });

  /* explorateur : les trois meilleures quittent leur rang et se présentent, grossies, à la place prévue dans la page */
  function presenter(i, k, lieu, a) {
    if (i < 0 || !lieu || k <= 0) return; const j = i * 4, d = b.oeil.net, e = doux(k), y = lieu.y + (figee ? 0 : Math.sin(temps * 1.1 + a * 2) * 3), arc = Math.sin(e * Math.PI) * 1.1;
    pos[j] = melange(pos[j], (lieu.x - V.cx) / V.f * d, e); pos[j + 1] = melange(pos[j + 1], -(y - V.cy) / V.f * d, e); pos[j + 2] = melange(pos[j + 2], -d, e) + arc; pos[j + 3] = melange(pos[j + 3], lieu.r / V.f * d, e);
  }
  function monterRetenus(dt) {
    for (let a = 0; a < 3; a++) { const r = retenus[a]; if (r.i < 0) continue; r.k = figee ? 1 : Math.min(1, r.k + dt / 1.25); presenter(r.i, r.k, lieux.retenus[a], a); }
    for (let a = partants.length - 1; a >= 0; a--) { const q = partants[a]; q.k -= figee ? 1 : dt / .8; if (q.k <= 0) partants.splice(a, 1); else presenter(q.i, q.k, lieux.retenus[q.p], q.p); }
  }

  /* la bille sous le pointeur sort du rang avec sa fiche ; une famille assemblée montre la sienne */
  let fixee = 0, tournable = true, etiquete = null;
  function survoler(p, dt) {
    let f = -1, cle = '';
    if (montage && avancee > 1.3) { f = montage.f; cle = 'f' + f; if (F.cle !== cle) ecrireFiche(cle, f, noms[f], montage.moyenne); }
    const peut = !montage && p < .1 && pt.la && !c.tour.saisi && depuisEntree > 2.6;
    if (survol >= 0) { const j = survol * 4, z = -pos[j + 2], d = Math.hypot(V.cx + pos[j] / z * V.f - pt.x, V.cy - pos[j + 1] / z * V.f - pt.y); if (!peut || d > Math.max(pos[j + 3] / z * V.f * 1.25, 12) + 6 || monte[survol]) { survol = -1; gonfle = 0; fixee = 0; } }
    if (peut && survol < 0 && pt.vite < 420) { fixee += dt; if (fixee > .07) { const i = viser(2); if (i >= 0 && !monte[i] && dansLaBase[i]) { survol = i; gonfle = .01; } } } else if (survol < 0) fixee = 0;
    if (survol >= 0) { gonfle = vers(gonfle, 1, 10, dt); cle = 'b' + survol; if (F.cle !== cle) ecrireFiche(cle, g.famille[survol], nomDe(survol), [0, 1, 2].map((k) => g.proprietes[survol * 3 + k])); }
    if (!cle && F.cle) ecrireFiche('');
    if (boite.classList.contains('sur-bille') !== survol >= 0) boite.classList.toggle('sur-bille', survol >= 0);
    /* l'étiquette du curseur ne se montre que près de la galaxie, et s'efface devant une fiche */
    const montrer = p < .2 && survol < 0 && !montage && pt.la && Math.hypot(pt.x - V.cx, pt.y - V.cy) < comp.R * 1.1;
    if (montrer !== etiquete) { etiquete = montrer; boite.setAttribute('data-curseur', montrer ? INVITE : ''); if (boite.matches(':hover')) boite.dispatchEvent(new PointerEvent('pointerover', { bubbles: true, pointerType: 'mouse' })); }
    if (p < .3 !== tournable) { tournable = !tournable; boite.classList.toggle('est-tournable', tournable); }
    if (survol >= 0) { const j = survol * 4, z = -pos[j + 2]; placerFiche(V.cx + pos[j] / z * V.f, V.cy - pos[j + 1] / z * V.f, pos[j + 3] / z * V.f, dt); }
    else if (cle) { const q = montage, etroit = c.largeur < 900; if (q.ancre === undefined) q.ancre = ancrer(q, etroit);
      const j = q.ancre * 4, z = -pos[j + 2]; placerFamille(V.cx + pos[j] / z * V.f, V.cy - pos[j + 1] / z * V.f, pos[j + 3] / z * V.f, etroit); }
  }
  /* l'atome qui tient la fiche : le plus haut du milieu de la chaîne, le plus bas sur téléphone */
  function ancrer(q, etroit) {
    let m = q.membres[0], my = 1e9;
    q.membres.forEach((i, a) => { const j = i * 4, y = (V.cy + pos[j + 1] / pos[j + 2] * V.f) * (etroit ? -1 : 1); if (q.m.tons[a] === 'famille' && y < my - 2 && Math.abs(q.m.x[a]) < q.m.longueur * .3) { my = y; m = i; } });
    return m;
  }
  /* fiche d'une famille : au dessus de la chaîne sur ordinateur, dessous sur téléphone, tenue par un filet vertical */
  function placerFamille(px, py, r, etroit) {
    const x = etroit ? (c.largeur - F.l) / 2 : borne(px - F.l * .5, 12, c.largeur - F.l - 16), y = etroit ? borne(lieux.galaxie.y + lieux.galaxie.h - hautBoite() - 16, py + r + 30, c.hauteur - F.h - 8) : Math.max(84, py - r - 54 - F.h); F.neuve = false;
    if (F.pose !== F.cle || figee) { F.x = x; F.y = y; F.pose = F.cle; } else { F.x += (x - F.x) * .06; F.y += (y - F.y) * .06; }
    carte.style.transform = `translate(${F.x.toFixed(1)}px,${F.y.toFixed(1)}px)`;
    const bx = borne(px, F.x + 20, F.x + F.l - 20), by = etroit ? F.y : F.y + F.h, a = Math.atan2(by - py, bx - px), d = Math.hypot(bx - px, by - py) - r - 2;
    filFiche.style.transform = `translate(${(px + Math.cos(a) * (r + 2)).toFixed(1)}px,${(py + Math.sin(a) * (r + 2)).toFixed(1)}px) rotate(${a.toFixed(3)}rad) scaleX(${Math.max(d, 0).toFixed(1)})`;
  }

  teinter(); b.voisinesChangees();
  doc.addEventListener('ouverture:entree', () => { if (depuisEntree < 0) depuisEntree = 0; dejaVue = true; }, { once: true });
  const guet = new ResizeObserver(() => mesurer()); guet.observe(plongee);
  /* la toile a pu être rendue pendant qu'on était loin : elle revient sans rejouer l'entrée */
  if (dejaVue) { depuisEntree = 99; defile = borne(O.defile || 0); }
  scene = {
    choisir, mesurer, reveiller() { c.dessiner(); },
    etat: () => ({ depuisEntree, plein, defile, famille, compte, survol, montage: !!montage, billes: total, fil: fil.length, infos: { ...c.rendu.info.render } }),
    avancer(s) { for (let t = 0; t < s; t += 1 / 30) image(1 / 30); },
    mesurerImage(n = 60) { const t = performance.now(); for (let k = 0; k < n; k++) image(1 / 60); return (performance.now() - t) / n; }
  };
  return {
    image(dt) { image(dt); },
    fixe() { figee = c.calme; image(0); },
    taille() { mesurer(); },
    theme() { teinter(); if (garnie || montage) { /* les teintes mêlées se recalculent à l'image suivante */ } },
    allege(k) { b.limite = POUDRE + Math.round(POUSSIERE * (k === 1 ? .35 : 0)); },
    detruire() { ecoutes.forEach(([n, t, f]) => n.removeEventListener(t, f)); legendes.forEach((e) => { e.onclick = e.onpointerenter = e.onpointerleave = e.onfocus = e.onblur = null; }); guet.disconnect(); ecrireFiche(''); b.detruire(); scene = null; }
  };
}
