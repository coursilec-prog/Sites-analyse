/* Synboli, ouverture de l'accueil : la base de polymères en galaxie, une bille par polymère, une teinte par famille
   La toile reste collée à l'écran derrière l'ouverture et le contexte ([data-plongee]), le défilement est une caméra.
   Dans l'ouverture, on tire une chaîne de billes hors de la galaxie (tirage3d.js) : elle devient un polymère, avec sa fiche.
   En défilant on plonge dedans, une centaine de billes s'enfilent et tiennent les trois besoins ([data-chaine-besoin]).
   « Explorer la base » ([data-base3d]) : la même galaxie en plein écran, trois propriétés cibles et sept familles
   Lumière et toile : socle3d.js. Billes : billes3d.js. Données tirées au sort : galaxie3d.js. Textes : index.html
   Avec accueil.js, window.SynboliOuverture : entree (vrai une fois l'entrée lancée, évènement ouverture:entree) et defile (0 à 1)
   window.Scene3D = { etat(), avancer(secondes), mesurer(images) } sert aux essais */
import { monter3D, borne, melange, lisse, vers, alea } from './socle3d.js';
import { billes3D, batonnets3D } from './billes3d.js';
import { construire, FAMILLES, RAYON } from './galaxie3d.js';
import { tirage3D, MAXI } from './tirage3d.js';

const doc = document, racine = doc.documentElement, O = window.SynboliOuverture || (window.SynboliOuverture = {});
const plongee = doc.querySelector('[data-plongee]'), boite = plongee && plongee.querySelector('[data-scene3d]');
const un = (s, r = plongee) => r.querySelector(s), tous = (s, r = plongee) => Array.from(r.querySelectorAll(s));
const RAD = Math.PI / 180, D0 = 9.4, ANGLE = 1.4, ZF = 6.4, PROCHE = [.4, 1];
const FR = /^fr/i.test(racine.lang), nombre = (n) => n.toLocaleString(FR ? 'fr-FR' : 'en-GB');
/* valeurs affichées, inventées : la page le dit */
const VALEURS = [(v) => Math.round(v * 80) * 50, (v) => 150 + Math.round(v * 35) * 10, (v) => Math.round(v * 100) * 10], UNITES = ['MPa', 'K', 'µS/cm'];
const amorti = (x) => 1 - Math.pow(1 - borne(x), 3), doux = (x) => { x = borne(x); return x * x * x * (x * (x * 6 - 15) + 10); };

/* Explorateur : l'interface vit sans la scène, la scène lit base */
const base = { ouverte: false, cibles: [0, 0, 0], familles: FAMILLES.map(() => true), change: 0 };
let scene = null, dejaVue = false;

if (boite) {
  naviguer();
  const vue = monter3D(boite, fabriquer, { tournable: true, marge: 1, densite: 1.75 });
  /* le préchargeur du moteur de mouvement, s'il tourne, attend la première image (il a son propre plafond) ; sans 3D, les commandes de la galaxie se taisent */
  const M = window.SynboliMotion; let montee = () => {}; if (M && M.attendre) M.attendre(new Promise((fait) => { montee = fait; }));
  new MutationObserver(() => { const e = boite.dataset.etat3d; if (e !== 'attente') montee(); if (e === 'repli' && base.ouverte) un('[data-base-fermer]').click(); }).observe(boite, { attributes: true, attributeFilter: ['data-etat3d'] });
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
    if (defi) versDefi(defi, base.cibles);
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
    if (scene) { scene.rendre(); scene.mesurer(); }
    if (oui) { titre.focus({ preventScroll: true }); poser([0, 0, 0]); cases.forEach((e) => { e.checked = true; });
      /* la première cible se règle seule, une fois : on voit tout de suite à quoi servent les curseurs */
      const d = calme() ? 0 : 1100; clearTimeout(basculer.minuterie); basculer.minuterie = setTimeout(() => { if (base.ouverte && !base.touche) glisser([44, 40, 24]); }, d); }
    else { base.touche = false; clearTimeout(basculer.minuterie); poser([0, 0, 0]); cases.forEach((e) => { e.checked = true; }); montrer(); ouvrir.focus({ preventScroll: true }); }
  };
  const glisser = (v) => { const t0 = performance.now(), d = calme() ? 1 : 900; const pas = (t) => { if (!base.ouverte || base.touche) return; const k = doux((t - t0) / d); poser(v.map((x) => Math.round(x * k))); if (k < 1) requestAnimationFrame(pas); }; requestAnimationFrame(pas); };
  reglages.concat(cases).forEach((e) => { e.addEventListener('pointerdown', () => { base.touche = true; }); e.addEventListener('keydown', () => { base.touche = true; }); e.addEventListener('input', () => { base.touche = true; montrer(); }); });
  un('[data-base-zero]').addEventListener('click', () => { base.touche = true; cases.forEach((e) => { e.checked = true; }); poser([0, 0, 0]); });
  ouvrir.addEventListener('click', () => basculer(true)); fermer.addEventListener('click', () => basculer(false));
  doc.addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; if (base.ouverte) { e.preventDefault(); basculer(false); } else if (scene) scene.rendre(true); });
}
/* des cibles de 0 à 1 deviennent la note du constructeur de défi */
function versDefi(lien, cibles) {
  const notes = tous('[data-base-cible]').map((e, k) => { const l = e.closest('label'); return cibles[k] ? un('.reglage3d__nom', l).textContent.trim() + (FR ? '\u00a0: ' : ': ') + un('[data-base-valeur]', l).dataset.modele.replace('{valeur}', nombre(VALEURS[k](cibles[k]))) : ''; }).filter(Boolean);
  lien.setAttribute('href', lien.getAttribute('href').split('#')[0] + (notes.length ? '#e=1&t=' + encodeURIComponent(notes.join('\n')) : ''));
}
function calme() { return racine.classList.contains('capture') || matchMedia('(prefers-reduced-motion: reduce)').matches; }

function fabriquer(c) {
  const T = c.T, grand = matchMedia('(min-width: 900px)').matches && !c.tactile, N = grand ? 2300 : 1150, POUSSIERE = grand ? 900 : 260;
  /* premier plan : de grosses billes nettes, hors du disque, qui glissent plus vite que lui [x et y en rayons, distance, rayon, famille] */
  const PREMIER = grand
    ? [[.69, .52, 4.1, .4, 2], [.36, .66, 4.9, .17, 6], [.8, -.36, 4.8, .2, 4], [-.5, .5, 5.6, .13, 0], [.55, .24, 5.8, .1, 3], [-.2, -.6, 6.2, .1, 1], [.05, .78, 4.4, .25, 5], [-.72, .16, 6.4, .08, 6]]
    : [[.52, .5, 4.1, .4, 2], [-.44, .62, 4.6, .25, 5], [.44, -.44, 5, .17, 4], [.1, .66, 5.2, .13, 6], [-.5, -.1, 5.6, .11, 3], [.3, .3, 6.2, .08, 1]];
  const SATELLITES = PREMIER.length;
  const g = construire(N, SATELLITES + POUSSIERE), total = g.total, POUDRE = N + SATELLITES, h = alea(77);
  const b = billes3D(c, total, { reflets: 1 }), sticks = batonnets3D(c, MAXI, c.teintes.grisClair), pos = b.pos, ton = b.ton;
  /* écart au rang (repère de la caméra) et sa vitesse, chute dans l'explorateur, taille */
  const ex = new Float32Array(total), ey = new Float32Array(total), ez = new Float32Array(total), ux = new Float32Array(total), uy = new Float32Array(total), uz = new Float32Array(total);
  const chute = new Float32Array(total), vchute = new Float32Array(total), lx = new Float32Array(total), lz = new Float32Array(total), attente = new Float32Array(total), etat = new Uint8Array(total);
  const presence = new Float32Array(total).fill(1), part = new Float32Array(total), teinteBase = new Float32Array(total * 3);
  let tonsSales = true, temps = 0, depuisEntree = O.entree ? 0 : -1, plein = 0, defile = 0, figee = c.calme, garnie = false;

  for (let i = 0; i < N; i++) { b.voisines(i, g.voisines.subarray(i * 6, i * 6 + 6)); part[i] = borne(Math.hypot(g.x[i], g.z[i]) / RAYON, 0, 1.1); }
  for (let i = N; i < total; i++) part[i] = borne(Math.hypot(g.x[i], g.z[i]) / RAYON, 0, 1.2);
  const voisinesDeRang = (i) => { if (i < N) b.voisines(i, g.voisines.subarray(i * 6, i * 6 + 6)); else b.voisines(i, null); };

  PREMIER.forEach((s, k) => { g.r[N + k] = s[3]; g.famille[N + k] = s[4]; b.regler(N + k, 0, false); });

  function teinter() {
    for (let i = 0; i < total; i++) { const k = c.teintes[FAMILLES[g.famille[i]].ton]; teinteBase[i * 3] = k.r; teinteBase[i * 3 + 1] = k.g; teinteBase[i * 3 + 2] = k.b; ton[i * 4] = k.r; ton[i * 4 + 1] = k.g; ton[i * 4 + 2] = k.b; ton[i * 4 + 3] = presence[i]; }
    sticks.matiere.color.copy(c.teintes.grisClair); b.theme(); tonsSales = true;
  }

  /* Places lues dans la page, en pixels depuis le haut du document */
  const lieux = { haut: 0, bas: 1, galaxie: null, textes: [], passage: null, besoins: [], base: null, retenus: [], noms: [] };
  const rect = (e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top + scrollY, l: r.width, h: r.height }; };
  const union = (l) => { const r = l.filter(Boolean).map(rect).filter((q) => q.h); if (!r.length) return null; return [Math.min(...r.map((q) => q.x)), Math.min(...r.map((q) => q.y)), Math.max(...r.map((q) => q.x + q.l)), Math.max(...r.map((q) => q.y + q.h))]; };
  function mesurer() {
    const v = rect(plongee); lieux.haut = v.y; lieux.bas = v.y + v.h;
    lieux.galaxie = rect(un('[data-galaxie]')); lieux.passage = rect(un('[data-chaine-passage]'));
    lieux.besoins = tous('[data-chaine-besoin]').map(rect);
    /* les billes laissent le texte tranquille */
    const large = innerWidth >= 900, titre = union(tous('.ouverture__titre .ligne > span')), suite = union(tous('.ouverture__chapo, .ouverture__boutons')), bas = union(tous(large ? '.ouverture__invite, .ouverture__action' : '.ouverture__invite')), fin = rect(un('[data-ouverture]'));
    lieux.suite = suite[1]; lieux.textes = large ? [...tous('.ouverture__titre .ligne > span').map(rect).map((q) => [-400, q.y - 10, q.x + q.l, q.y + q.h]), [-400, suite[1] - 20, suite[2] + 16, suite[3] + 24], [-400, -400, innerWidth + 400, lieux.haut + doc.querySelector('[data-entete]').offsetHeight - 20]] : [[-400, 0, innerWidth + 400, titre[3] - 4], [-400, suite[1] - 6, innerWidth + 400, fin.y + fin.h]];
    if (bas) lieux.textes.push([bas[0] - 10, bas[1] - 6, bas[2] + 10, bas[3] + 6]);
    /* la chaîne finie se tient au dessus de sa fiche */
    const cachee = fiche2.hidden; fiche2.hidden = false; const q = rect(fiche2); fiche2.hidden = cachee;
    const v0 = lieux.galaxie, haut = large ? lieux.haut + 96 : v0.y - 6, k = tirage.cadre; k.l = large ? innerWidth - v0.x - 20 : innerWidth - 20; k.x = large ? v0.x + k.l / 2 : innerWidth / 2; k.h = q.y - haut - 12; lieux.chaine = haut + k.h / 2; if (!large && q.x > innerWidth * .3) { k.l = q.x - 24; k.x = q.x / 2 + 4; k.h = q.h - 24; lieux.chaine = q.y + q.h / 2; } /* téléphone couché : la chaîne à gauche, sa fiche à droite */
    lieux.sol = (large ? fin.y + fin.h : rect(commandes).y) - 14; k.y = lieux.chaine - hautBoite();
    tirage.rayonPx = large ? borne(innerWidth * .015, 15, 25) : 17; tirage.pas = large ? 30 : 22; if (tirage.phase === 'forme') tirage.former();
    if (base.ouverte) { const s = un('[data-base-scene]').getBoundingClientRect(); lieux.base = { x: s.left, y: s.top, l: s.width, h: s.height };
      lieux.noms = tous('[data-base-retenus] > li:not([hidden]) p').map(rect).map((q) => [q.x, q.y, q.x + q.l, q.y + q.h]);
      lieux.retenus = tous('.base3d__bille').map((e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, r: r.width / 2 }; }); }
    garnir();
  }
  const hautBoite = () => (base.ouverte ? scrollY : figee ? lieux.haut : borne(scrollY, lieux.haut, Math.max(lieux.haut, lieux.bas - c.hauteur)));

  /* La chaîne du défilement : un tracé dans la page, des billes enfilées dessus */
  const grosses = [], petites = [];
  { const ordre = Array.from({ length: N }, (_, i) => i).sort((p, q) => g.r[q] - g.r[p]); ordre.forEach((i, k) => { if (k < N * .16) grosses.push(i); else if (g.famille[i] === 2) petites.push(i); }); melanger(grosses); melanger(petites); }
  function melanger(l) { for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(h() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; } }
  const V = { f: 900, cx: 0, cy: 0 };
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

  /* Explorateur : qui reste, qui monte */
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

  /* Pointeur, en pixels de la toile */
  const pt = { x: 0, y: 0, vx: 0, vy: 0, la: false, vite: 0, force: 0, avantX: 0, avantY: 0 };
  let survol = -1, gonfle = 0, geste = null, zoom = 0, zk = 0, vol = -1, ecart = 0;
  const doigts = new Map(), vise = new T.Vector3();
  const lire = (e) => { const r = boite.getBoundingClientRect(); pt.x = e.clientX - r.left; pt.y = e.clientY - r.top; };
  const immobiliser = () => { c.tour.saisi = false; c.tour.vx = c.tour.vy = 0; boite.classList.remove('est-saisi'); };
  const vibrer = (ms) => { if (geste && !geste.souris && navigator.vibrate) navigator.vibrate(ms); };

  /* On tire dès que la souris glisse ; au doigt, un départ horizontal ou un appui maintenu. Un départ vertical reste au défilement */
  function acquerir() {
    if (!geste || geste.acquis) return; clearTimeout(geste.minuterie); geste.acquis = true; immobiliser(); fermerFiche(); demo.fini = true; demo.en = false;
    tirage.saisir(geste.x, geste.y); boite.classList.add('est-tire'); invite.classList.add('est-suivie');
  }
  function appuyer(e) {
    lire(e); doigts.set(e.pointerId, [e.clientX, e.clientY]); if (e.button) return;
    if (base.ouverte) { if (doigts.size === 2) { immobiliser(); ecart = distance(); geste = null; } else geste = { id: e.pointerId, x: pt.x, y: pt.y, base: true }; return; }
    if (geste || defile > .12 || relais > .4 || depuisEntree < 1.4) return;
    const souris = e.pointerType === 'mouse', chaine = tirage.phase === 'forme' && tirage.touche(pt.x, pt.y, 30), pres = !chaine && viser(souris ? 34 : 44) >= 0;
    if (pres) immobiliser();
    geste = { id: e.pointerId, x: pt.x, y: pt.y, souris, pres, chaine, minuterie: pres && !souris ? setTimeout(acquerir, 170) : 0 };
  }
  const distance = () => { const [p, q] = [...doigts.values()]; return Math.hypot(p[0] - q[0], p[1] - q[1]) || 1; };
  function bouger(e) {
    lire(e); const dans = e.target.closest && e.target.closest('[data-plongee]');
    pt.la = !!dans && (e.pointerType === 'mouse' || c.tour.saisi) && !e.target.closest('a, button, label, .base3d__volet, .polymere3d');
    if (doigts.has(e.pointerId)) doigts.set(e.pointerId, [e.clientX, e.clientY]);
    if (base.ouverte && doigts.size === 2) { const d = distance(); approcher(Math.log2(d / ecart) * .8); ecart = d; immobiliser(); return; }
    if (!geste || e.pointerId !== geste.id) return;
    const dx = Math.abs(pt.x - geste.x), dy = Math.abs(pt.y - geste.y);
    if (!geste.acquis && geste.pres) { if (geste.souris ? dx + dy > 4 : dx > 7 && dx > dy * 1.1) acquerir(); else if (!geste.souris && dy > 9) { quitter(); return; } }
    if (dx + dy > 9) geste.loin = true;
    if (geste.acquis) { tirage.tirer(pt.x, pt.y); if (figee) c.dessiner(); }
  }
  function quitter() { if (geste) clearTimeout(geste.minuterie); geste = null; boite.classList.remove('est-tire'); }
  function relever(e) {
    doigts.delete(e.pointerId); if (!geste || e.pointerId !== geste.id) return; const q = geste;
    if (q.base) { if (!q.loin && e.type === 'pointerup') { vol = viser(c.tactile ? 16 : 6); if (vol >= 0 && !dansLaBase[vol]) vol = -1; zoom = vol >= 0 ? 1 : 0; c.dessiner(); } }
    else if (q.acquis) { vibrer(18); finir(tirage.lacher()); }
    else if (!q.loin && e.type === 'pointerup' && !q.chaine) { if (tirage.phase === 'forme') rendre(); else if (q.pres) creer(q.x, q.y); }
    quitter();
  }
  /* explorateur : molette ou pincement ; sans bille choisie, on approche de la plus proche du pointeur */
  function approcher(d) { zoom = borne(zoom + d); if (zoom > .02 && vol < 0) { vol = viser(90); if (vol >= 0 && !dansLaBase[vol]) vol = -1; } c.dessiner(); }
  const ecoutes = [
    [window, 'pointermove', bouger], [doc, 'pointerleave', () => { pt.la = false; }], [boite, 'pointerdown', appuyer], [window, 'pointerup', relever], [window, 'pointercancel', relever],
    [boite, 'touchmove', (e) => { if (geste && geste.acquis && e.cancelable) e.preventDefault(); }, true],
    [boite, 'wheel', (e) => { if (!base.ouverte) return; e.preventDefault(); approcher(-e.deltaY * (e.ctrlKey ? .01 : .0014)); }, true],
    [doc, 'keydown', (e) => { if (base.ouverte && (e.key === '+' || e.key === '=' || e.key === '-') && !e.ctrlKey && !e.metaKey) approcher(e.key === '-' ? -.25 : .25); }],
    [window, 'resize', () => mesurer()], [window, 'load', () => mesurer()]
  ];
  ecoutes.forEach(([n, t, f, actif]) => n.addEventListener(t, f, { passive: !actif }));

  /* la bille la plus proche de l'oeil sous le pointeur, à quelques pixels près */
  function viser(tolerance) {
    let m = -1, mz = 1e9; const { f, cx, cy } = V;
    for (let i = 0; i < N; i++) { const j = i * 4, z = -pos[j + 2]; if (z < .5 || z > mz || presence[i] < .5) continue; const x = cx + pos[j] / z * f - pt.x, y = cy - pos[j + 1] / z * f - pt.y, r = Math.max(pos[j + 3] / z * f, 3) + tolerance; if (x * x + y * y < r * r) { m = i; mz = z; } }
    return m;
  }

  /* Le polymère : fait à la main, par le bouton ou d'un appui sur une bille */
  const fiche2 = un('[data-polymere3d]'), invite = un('[data-invite3d]'), boutonCreer = un('[data-polymere-creer]'), commandes = un('[data-commandes3d]'), annonce2 = un('[data-polymere-annonce]'), doigt = un('[data-doigt3d]'), defi2 = un('[data-polymere-defi]');
  const tirage = tirage3D({ b, n: N, V, rayons: g.r, familles: g.famille, rendre: (i) => { voisinesDeRang(i); remettre(i); }, accrochee: () => vibrer(7) });
  tirage.calme = figee;
  const demo = { fini: figee, en: false, attente: 0 }, poly = { signe: false, attend: false, glisse: 0, cibles: [0, 0, 0] };
  const nomGrain = (f) => (FAMILLES[f].ton === 'grisClair' ? 'gris' : FAMILLES[f].ton);
  function finir(nb) { if (nb) { poly.attend = true; ecrirePolymere(); mesurer(); c.dessiner(); } else fermerFiche(); }
  function creer(px, py) {
    fermerFiche(); demo.fini = true; demo.en = false; invite.classList.add('est-suivie'); const l = c.largeur, serre = l < 900, x = px === undefined ? V.cx - (serre ? l * .12 : 60) : px, y = py === undefined ? V.cy + (serre ? 10 : 20) : py;
    if (serre) cadrer(); tirage.montrer(borne(x, l * (serre ? .3 : .55), l * .72), y, serre ? l * .33 : 230, serre ? 118 : 190, finir); c.dessiner();
  }
  /* petit écran ou téléphone couché : la page vient se placer pour montrer la chaîne et sa fiche ensemble */
  function cadrer() {
    const bas = rect(commandes), y = Math.min(lieux.chaine - 24, Math.max(lieux.haut, bas.y + bas.h - c.hauteur)); if (scrollY < lieux.chaine - 24 && scrollY >= y - 40) return;
    poly.glisse = temps + 1.6; window.scrollTo({ top: y, behavior: figee ? 'auto' : 'smooth' });
  }
  /* les valeurs sont les moyennes des billes réellement tirées */
  function ecrirePolymere() {
    const n = tirage.nb, m = [0, 0, 0], parts = FAMILLES.map((_, f) => ({ f, n: 0 })), mot = un('[data-polymere-mot]'), liste = un('[data-polymere-familles]');
    for (let a = 0; a < n; a++) { const i = tirage.qui[a]; parts[g.famille[i]].n++; for (let k = 0; k < 3; k++) m[k] += g.proprietes[i * 3 + k] / n; }
    un('[data-polymere-nombre]').textContent = nombre(n); mot.textContent = n === 1 ? mot.dataset.un : mot.dataset.plusieurs;
    liste.replaceChildren(...parts.filter((q) => q.n).sort((p, q) => q.n - p.n).map((q) => { const li = doc.createElement('li'), s = doc.createElement('span'); s.className = 'grain grain--' + nomGrain(q.f); s.setAttribute('aria-hidden', 'true'); const nom = doc.createElement('span'); nom.className = 'polymere3d__famille'; nom.textContent = noms[q.f]; li.append(s, nom, ' ' + q.n); return li; }));
    tous('[data-polymere-valeur]').forEach((e, k) => { e.textContent = nombre(VALEURS[k](m[k])) + '\u00a0' + UNITES[k]; });
    versDefi(defi2, m); poly.cibles = m;
  }
  function ouvrirFiche() {
    poly.attend = false; poly.signe = true; const clavier = doc.activeElement === boutonCreer; fiche2.hidden = false; commandes.classList.add('est-retiree'); if (clavier) defi2.focus({ preventScroll: true });
    annonce2.textContent = [un('.polymere3d__titre').textContent.trim(), ...tous('li', fiche2).map((e) => e.textContent.trim()), ...tous('dl > div', fiche2).map((e) => e.children[0].textContent + ' ' + e.children[1].textContent)].join(', ');
  }
  function fermerFiche() { poly.attend = false; if (!poly.signe) return; poly.signe = false; const dedans = fiche2.contains(doc.activeElement); fiche2.hidden = true; commandes.classList.remove('est-retiree'); annonce2.textContent = ''; if (dedans) boutonCreer.focus({ preventScroll: true }); }
  /* tout revient à son rang */
  function rendre() { tirage.dissoudre(); fermerFiche(); c.dessiner(); }
  boutonCreer.onclick = () => creer(); un('[data-polymere-refaire]').onclick = rendre;
  /* au repos, la galaxie montre le geste elle même, jusqu'à ce que le visiteur l'ait fait */
  function demontrer(p, dt) {
    if (demo.fini || p > .02 || hautBoite() - lieux.haut > c.hauteur * .3 || base.ouverte || depuisEntree < 3.4 || doc.querySelector('dialog[open]')) { if (demo.en && tirage.nb && !geste) { tirage.dissoudre(); } demo.en = false; return; }
    if (demo.en) { if (tirage.phase === 'forme' && tirage.age > 4.2) { tirage.dissoudre(); demo.en = false; demo.attente = -5; } return; }
    demo.attente = survol >= 0 ? 0 : demo.attente + (pt.la && pt.vite > 60 ? 0 : dt); if (demo.attente < 1.6 || geste || c.tour.saisi) return;
    const l = c.largeur, serre = l < 900; demo.en = true; tirage.montrer(V.cx - (serre ? l * .12 : 60), V.cy + 14, serre ? l * .33 : 230, serre ? 118 : 190);
  }

  /* Fiche d'une bille survolée ou visée */
  const fiche = un('[data-fiche3d]'), carte = un('[data-fiche-carte]'), ficheNom = un('[data-fiche-nom]'), fichePuce = un('.grain', fiche), ficheVal = tous('[data-fiche-valeur]'), ficheJauges = tous('.jauge3d i');
  const F = { cle: -1, x: 0, y: 0, l: 0, h: 0 };
  function ecrireFiche(i) {
    if (F.cle === i) return; F.cle = i; fiche.hidden = i < 0; if (i < 0) return;
    ficheNom.textContent = nomDe(i); fichePuce.className = 'grain grain--' + nomGrain(g.famille[i]);
    for (let k = 0; k < 3; k++) { const v = g.proprietes[i * 3 + k]; ficheVal[k].textContent = nombre(VALEURS[k](v)) + '\u00a0' + UNITES[k]; ficheJauges[k].style.setProperty('--v', v.toFixed(3)); }
    F.l = carte.offsetWidth; F.h = carte.offsetHeight; F.neuve = true; fiche.classList.remove('est-la'); void fiche.offsetWidth; fiche.classList.add('est-la');
  }
  /* à côté de la bille ; dans l'explorateur au téléphone, à la place des trois retenues */
  function placerFiche(px, py, r, dt) {
    const serre = c.largeur < 900, aGauche = px + r + 28 + F.l > c.largeur - 20, y = serre ? 64 : borne(py - F.h * .42, 84, c.hauteur - F.h - 16), x = serre ? (c.largeur - F.l) / 2 : aGauche ? Math.max(12, px - r - 28 - F.l) : px + r + 28;
    if (F.neuve || figee) { F.x = x; F.y = y; F.neuve = false; } else { F.x = vers(F.x, x, 12, dt); F.y = vers(F.y, y, 12, dt); }
    carte.style.transform = `translate(${F.x.toFixed(1)}px,${F.y.toFixed(1)}px)`;
  }

  /* Vue : une composition en pixels (centre, focale), une distance, une hauteur */
  const A = new T.Matrix4(), R1 = new T.Matrix4(), R2 = new T.Matrix4(), W = new T.Matrix4(), W2 = new T.Matrix4(), S = new T.Matrix4(), cible = new T.Vector3(), tmp = new T.Vector3();
  function composer(l) { /* la galaxie remplit son cadre et déborde : à droite et en bas sur ordinateur, d'un bord à l'autre sur téléphone */
    const p = lieux.galaxie, L = c.largeur;
    if (L < 900) {
      l.cx = L * .53; l.cy = p.y + p.h * .44; l.R = Math.max(L * .74, Math.min(p.h * .6, L * .92)); l.e = 46; l.roulis = -26;
      if (relais) { l.cx = melange(l.cx, L * .52, relais); l.cy = melange(l.cy, lieux.passage.y + c.hauteur * .42, relais); l.R = melange(l.R, L * .66, relais); l.e = melange(46, 34, relais); }
    }
    else { l.cx = p.x + (L - p.x) * .5; l.cy = lieux.haut + c.hauteur * .5; l.R = Math.min(L * .42, c.hauteur * .7); l.e = 36; l.roulis = -18; }
  }
  let relais = 0;   /* téléphone : la galaxie descend derrière le texte, de l'ouverture au passage où l'on plonge */
  const comp = { cx: 0, cy: 0, R: 1, e: 0, roulis: 0 };

  /* tout ce qui sert à chaque image est créé une fois pour toutes */
  const RIEN = []; let pas = 0, recul = 0, avantOy = 0, pres3 = 3.3;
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
    const oy = hautBoite(), L = c.largeur, H = c.hauteur, serre = L < 900; relais = serre && !base.ouverte && !figee ? doux((oy - lieux.suite + H * .72) / (lieux.passage.y - lieux.suite + H * .4)) : 0;
    defile = va(defile, figee || base.ouverte ? 0 : serre ? borne((oy - lieux.passage.y) / H / .52 + .54) : borne(O.defile || 0), 11); const p = defile * (1 - plein);
    /* pendant le geste la galaxie recule un peu, puis tout à fait quand la chaîne prend forme */
    const kF = doux(recul = va(recul, tirage.phase === 'forme' ? 1 : tirage.phase === 'tire' ? .5 : 0, 2.6));
    const loin = serre && oy > lieux.chaine && temps > poly.glisse; if ((p > .14 || loin) && tirage.nb && !geste) rendre();
    zk = va(zk, base.ouverte ? zoom : 0, 3.6); if (zk < .002 && !zoom) { zk = 0; vol = -1; }

    /* composition */
    composer(comp);
    let cx = comp.cx, cy = comp.cy - oy, R = comp.R, e = comp.e, roulis = comp.roulis;
    if (plein && lieux.base) { const k = doux(plein), q = lieux.base; cx = melange(cx, q.x + q.l * .5, k); cy = melange(cy, q.y + q.h * .54, k); R = melange(R, L < 900 ? Math.min(q.l * .64, q.h * .84) : Math.min(q.l * .46, q.h * .66), k); e = melange(e, 30, k); roulis = melange(roulis, -9, k); }
    if (vol >= 0) pres3 = va(pres3, borne(g.r[vol] * V.f / (serre ? 46 : 84), 1.5, 3.4), 4);
    const plonge = doux(p / .94), a = lisse(0, .5, p), f0 = R * D0 / RAYON, D = melange(melange(D0, -9.5, plonge) + (depuisEntree < 3.2 ? (1 - amorti(depuisEntree / 3)) * 3.2 : 0) + kF * 3.4, pres3, doux(zk));
    V.f = melange(f0, Math.max(L, H) * 1.35, lisse(.62, .98, p)); V.cx = melange(cx, L / 2, a); V.cy = melange(cy, H / 2, a);
    e = melange(e, 9, a) + c.tour.y / RAD * .5 - c.pointeur.y * 2.2 * (1 - a); const az = (c.pointeur.x * .07 + (figee ? 0 : Math.sin(temps * .23) * .05)) * (1 - a);
    const tourne = ANGLE + (figee ? 0 : temps * .02) + c.tour.x + plonge * .5;
    A.makeRotationZ(roulis * RAD * (1 - a * .6)).multiply(R1.makeRotationX(5 * RAD)).multiply(R2.makeRotationY(tourne));
    cible.set(0, 0, 0); if (vol >= 0) { tmp.set(g.x[vol], g.y[vol], g.z[vol]); if (zk < .05) vise.copy(tmp); else vise.lerp(tmp, figee ? 1 : 1 - Math.exp(-4 * dt)); }
    if (zk > 0) cible.copy(vise).applyMatrix4(A).multiplyScalar(doux(zk));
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
    const petit = va(b.poudre === undefined ? 1 : b.poudre, base.ouverte ? 0 : 1, 5); b.poudre = petit;
    const entre = depuisEntree < 3.4, ouvre = p > .05 || zk > .1, ccx = (tirage.cadre.x - V.cx) / V.f, ccy = -(tirage.cadre.y - V.cy) / V.f, fin = Math.min(total, b.limite), secoue = dt > 0 && !figee, raide = 74, frein = 9.5;

    for (let i = 0; i < fin; i++) {
      const j = i * 4; let x = g.x[i], y = g.y[i], z = g.z[i], r = g.r[i] * (i < POUDRE ? 1 : petit);
      if (i >= N && i < POUDRE) { /* premier plan, attaché à l'image et non au disque */
        const s = PREMIER[i - N], d = s[2] - plonge * 13 + kF * 5 + (entre ? (1 - amorti((depuisEntree - .9) / 1.6)) * -4 : 0), pr = D0 / s[2] - 1;
        x = (cx + s[0] * R * (1 + kF) - V.cx) / V.f * s[2]; y = -(cy + s[1] * R * (1 + kF * .7) - oy * pr * .3 * (1 - relais) * (1 - a) - V.cy) / V.f * s[2]; z = -d; r *= (1 - plein) * R / V.f * D0 / RAYON;
        x += (-c.pointeur.x * .09 + (figee ? 0 : Math.sin(temps * .31 + i * 1.7) * .035)) * pr; y += (-c.pointeur.y * .07 + (figee ? 0 : Math.cos(temps * .27 + i * 2.1) * .03)) * pr;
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
        if (kF > .01) { /* la galaxie s'écarte derrière la chaîne */
          const dx = x + ccx * z, dy = y + ccy * z, e = 1 + kF * .5 * Math.exp((dx * dx + dy * dy) * -.05); x = e * dx - ccx * z; y = e * dy - ccy * z; }
        if (ouvre && z > -2.8 && z < 0 && i !== vol) { /* on plonge : les billes s'ouvrent devant l'objectif au lieu de le toucher */
          const o = Math.hypot(x, y) + .001, k = 1 + lisse(2.8, .5, -z) * (r * 1.3 + .5) * Math.exp(-o * .7) / o; x *= k; y *= k; }
      }
      pos[j] = x; pos[j + 1] = y; pos[j + 2] = z; pos[j + 3] = z > -.05 ? 0 : r;
    }

    if (p < .5) { tirage.cadre.y = lieux.chaine - oy; tirage.sol = lieux.sol - oy; tirage.tour = c.tour.x * 1.2; demontrer(p, dt); if (oy !== avantOy) tirage.suivre(oy - avantOy); if (tirage.nb || tirage.retours) tirage.poser(dt); }
    avantOy = oy; b.ombrer(tirage.qui, tirage.nb);
    if (poly.attend && tirage.phase === 'forme' && tirage.age > .85) ouvrirFiche();
    if (p > .16) enfiler(p, oy, dt, W2.elements); else if (garnie) { fil.forEach((q) => { voisinesDeRang(q.i); remettre(q.i); }); b.voisinesChangees(); garnie = false; }
    if (plein > .01 || partants.length) monterRetenus(dt);

    /* ressorts : chaque bille garde son rang, le pointeur l'en écarte */
    if (secoue) {
      const tenue = survol;
      for (let i = 0; i < fin; i++) {
        const j = i * 4, r = pos[j + 3]; if (r <= 0 || i < N && tirage.pris[i]) continue; let tx = 0, ty = 0, tz = 0; const z = -pos[j + 2];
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
    sticks.debut(); tirage.maillons(sticks); sticks.fin();

    survoler(p, dt); if (plein > 0 || base.ouverte) compter(dt);

    /* optique : la netteté est sur la galaxie, puis sur la chaîne ; le lointain se perd dans la page */
    const o = b.oeil, k1 = lisse(.7, 1, p); o.focale = V.f; o.net = melange(melange(melange(Math.max(D - 1, 2.5), D, zk), ZF, kF), 10, k1); o.ouverture = melange(melange(3.6 + zk * 3, 13, kF), 5, k1) * (L < 900 ? .7 : 1); o.avant = melange(.3, 1, Math.max(k1, zk));
    const k2 = lisse(.3, .62, p); o.brume[0] = melange(Math.max(D, 3) - 1 - kF * 3.5, 14, k2); o.brume[1] = o.brume[0] + melange(8.5, 3.6, kF); o.brume[2] = melange(.8, .84, kF) * (1 - k2); o.proche = PROCHE;
    const libre = (serre ? 1 - lisse(.5, .7, p) : 1 - lisse(.16, .32, p)) * (1 - plein);
    if (libre > .001 && lieux.textes.length) b.reserve(lieux.textes, L < 900 ? 26 : 34, libre, oy); else if (plein > .5 && base.ouverte) b.reserve(lieux.noms, 10, plein, oy); else b.reserve(RIEN);
    if (p < .6) { S.makeTranslation(0, -sol, 0).multiply(c.camera.matrixWorld); b.recevoir(S, 9.5, 9.5); b.fuite.set(.3, -.35, .34); b.force = (c.sombre ? .34 : .2) * (1 - lisse(.08, .4, p)) * (1 - kF * .6) * borne(depuisEntree / 1.6); }
    else { const d = 11.1; S.set(1, 0, 0, -(L / 2 - V.cx) / V.f * d, 0, 0, 1, d, 0, -1, 0, -(H / 2 - V.cy) / V.f * d, 0, 0, 0, 1); b.recevoir(S, L / 2 / V.f * d * 1.2, H / 2 / V.f * d * 1.2); b.fuite.set(.26, .55, .3); b.force = (c.sombre ? .4 : .26) * lisse(.8, 1, p); }
    if (tonsSales) { b.tonsChanges(); tonsSales = false; }
    b.dessiner();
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

  /* la bille sous le pointeur sort du rang avec sa fiche ; dans l'explorateur, celle qu'on a rejointe garde la sienne */
  let fixee = 0, tournable = true;
  function survoler(p, dt) {
    const posee = base.ouverte && vol >= 0 && zoom > .5, peut = !posee && tirage.phase === 'repos' && !geste && p < .1 && pt.la && !c.tour.saisi && depuisEntree > 2.6;
    if (survol >= 0 && survol !== vol) { const j = survol * 4, z = -pos[j + 2], d = Math.hypot(V.cx + pos[j] / z * V.f - pt.x, V.cy - pos[j + 1] / z * V.f - pt.y); if (!peut || d > Math.max(pos[j + 3] / z * V.f * 1.25, 12) + 6 || monte[survol] || tirage.pris[survol]) { survol = -1; gonfle = 0; fixee = 0; } }
    else if (survol >= 0 && !posee) { survol = -1; gonfle = 0; }
    if (posee && survol !== vol && (zk > .7 || figee)) { survol = vol; gonfle = .01; }
    if (peut && survol < 0 && pt.vite < 420) { fixee += dt; if (fixee > .07) { const i = viser(2); if (i >= 0 && !monte[i] && dansLaBase[i] && !tirage.pris[i]) { survol = i; gonfle = .01; } } } else if (survol < 0) fixee = 0;
    if (survol >= 0) gonfle = vers(gonfle, posee ? 0 : 1, 10, dt);
    ecrireFiche(survol);
    const proche = survol >= 0 || peut && viser(24) >= 0; if (boite.classList.contains('sur-bille') !== proche) boite.classList.toggle('sur-bille', proche);
    if (p < .3 !== tournable) { tournable = !tournable; boite.classList.toggle('est-tournable', tournable); }
    if (survol >= 0) { const j = survol * 4, z = -pos[j + 2]; placerFiche(V.cx + pos[j] / z * V.f, V.cy - pos[j + 1] / z * V.f, pos[j + 3] / z * V.f, dt); }
    /* le doigt imaginaire de la démonstration */
    const d = tirage.seule && !figee ? borne(tirage.seule.t * 8) * lisse(1.16, 1.06, tirage.seule.t) : 0;
    if (d !== doigtVu) { doigtVu = d; doigt.style.opacity = d.toFixed(2); } if (d) doigt.style.transform = `translate(${tirage.x.toFixed(1)}px,${tirage.y.toFixed(1)}px)`;
  }
  let doigtVu = 0;

  teinter(); b.voisinesChangees();
  doc.addEventListener('ouverture:entree', () => { if (depuisEntree < 0) depuisEntree = 0; dejaVue = true; }, { once: true });
  const guet = new ResizeObserver(() => mesurer()); guet.observe(plongee);
  /* la toile a pu être rendue pendant qu'on était loin : elle revient sans rejouer l'entrée */
  if (dejaVue) { depuisEntree = 99; defile = borne(O.defile || 0); }
  scene = {
    mesurer, reveiller() { c.dessiner(); }, rendre(tout) { if (tirage.phase === 'forme' || !tout) rendre(); zoom = 0; },
    etat: () => ({ depuisEntree, plein, defile, compte, survol, zoom: zk, vol, phase: tirage.phase, chaine: tirage.nb, retours: tirage.retours, tour: c.tour.x, billes: total, fil: fil.length, vue: { ...V }, infos: { ...c.rendu.info.render } }),
    avancer(s) { for (let t = 0; t < s; t += 1 / 30) image(1 / 30); },
    mesurerImage(n = 60) { const t = performance.now(); for (let k = 0; k < n; k++) image(1 / 60); return (performance.now() - t) / n; }
  };
  return {
    image(dt) { image(dt); },
    fixe() { figee = tirage.calme = c.calme; image(0); image(0); },
    taille() { mesurer(); },
    theme() { teinter(); },
    allege(k) { b.limite = POUDRE + Math.round(POUSSIERE * (k === 1 ? .35 : 0)); },
    detruire() { ecoutes.forEach(([n, t, f]) => n.removeEventListener(t, f)); quitter(); boutonCreer.onclick = null; guet.disconnect(); ecrireFiche(-1); fermerFiche(); b.detruire(); scene = null; }
  };
}
