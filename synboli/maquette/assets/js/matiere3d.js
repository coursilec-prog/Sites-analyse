/* ==========================================================================
   Synboli, une seule matière, six applications (matiere3d.js, module ES)
   --------------------------------------------------------------------------
   Pose la matière (matiere3d-moteur.js, matiere3d-formes.js) dans les pages, sur le socle commun (socle3d.js)

   1. Ouverture d'une page d'application : <figure data-matiere="batterie"> contient [data-matiere-boite] et le bouton [data-matiere-geste]
      Toucher l'objet ou presser le bouton déclenche son geste : ouvrir la cellule, filtrer l'eau, faire germer, réparer le béton…
      Glisser le fait tourner, avec élan ; les flèches du clavier aussi quand la boîte a le focus
   2. Cas d'usage : industries.js annonce le choix (évènement synboli:usage), [data-matiere-usages] montre la partie concernée ou une autre pièce
      Sur téléphone, la scène entre dans la fiche ouverte
   3. Accueil : [data-matiere-liste], la liste des applications commande l'objet, au défilement, au survol et au focus
   4. Bas de page : [data-matiere-suite], l'objet de l'application suivante se forme, celui de la précédente au survol de son lien

   Sans WebGL, avec le mouvement réduit ou en capture : image fixe, ou image de secours de la boîte
   ========================================================================== */
import { monter3D } from './socle3d.js';
import { creerMatiere } from './matiere3d-moteur.js';

const doc = document, racine = doc.documentElement;
const tous = (s, r = doc) => Array.from(r.querySelectorAll(s));
const large = matchMedia('(min-width: 900px)');

/* l'objet de chaque application ; une application ajoutée depuis le tableau de bord garde la chaîne nouée */
const OBJETS = { energy: 'batterie', water: 'membrane', agriculture: 'pousse', construction: 'mur', pharma: 'gelule', cosmetics: 'rouge' };
const objetDe = (href) => { const n = String(href || '').split(/[?#]/)[0].split('/').pop().replace(/\.html$/, ''); return OBJETS[n] || 'noeud'; };

/* chaque cas d'usage : une partie de l'objet mise en avant, ou une autre pièce ; [forme, ouverture, partie] */
const USAGES = {
  energy: { electrolytes: ['batterie', 1, 'electrolytes'], binders: ['batterie', 1, 'binders'], membranes: ['batterie', .5, 'membranes'], solar: ['film', 0] },
  water: { membranes: ['membrane', .7, 'membranes'], flocculants: ['floc', 0], resins: ['resine', 0], fluorine_free: ['deperlant', 0] },
  agriculture: { fertiliser: ['granule', 0], seed: ['pousse', .16, 'seed'], mulch: ['paillage', 0], agrochemicals: ['pousse', 1, 'agrochemicals'] },
  construction: { cement: ['mur', 0, 'cement'], coatings: ['mur', 0, 'coatings'], insulation: ['mur', 0, 'insulation'], flooring: ['mur', 0, 'flooring'] },
  pharma: { patches: ['patch', 0], nanoparticles: ['nano', 0], hydrogels: ['seringue', 0], oral: ['gelule', 1], implants: ['implant', 0] },
  cosmetics: { sunscreen: ['spray', 0], lipstick: ['rouge', 1], hairspray: ['aerosol', 0], serum: ['serum', 0] }
};

const REGLAGES = { ombres: 4.6, tournable: true, clavier: true, champ: 26, distance: 12 };

/* une scène garde son état : si le socle la libère loin de l'écran, elle renaît dans la même pose */
function scene(boite, etat, options = {}) {
  const s = { m: null, etat, vue: false };
  monter3D(boite, (c) => {
    const m = creerMatiere(c, { forme: etat.forme, ouverture: etat.ouverture, billes: c.tactile || c.largeur < 520 ? options.billesTel || 1350 : options.billes, zoom: options.zoom, entree: !s.vue && options.entree !== false });
    if (etat.partie) m.montrer(etat.partie);
    s.m = m; s.vue = true;
    const partir = () => m.entrer(), M = window.SynboliMotion; if (M && M.surPret) M.surPret(() => setTimeout(partir, 120)); else partir();
    if (options.pret) options.pret(m);
    m.detruire = () => { if (s.m === m) s.m = null; };
    return m;
  }, { ...REGLAGES, ...options.socle });
  s.montrer = (forme, ouverture, partie) => {
    const change = etat.forme !== forme; Object.assign(etat, { forme, ouverture, partie }); if (!s.m) return;
    if (change) s.m.changer(forme, { ouverture }); else s.m.ouvrir(ouverture);
    s.m.montrer(partie || null);
  };
  return s;
}

/* les autres formes se construisent aux temps morts, une à la fois : le passage de l'une à l'autre part sans attendre */
const pause = window.requestIdleCallback ? (f) => window.requestIdleCallback(f, { timeout: 4000 }) : (f) => setTimeout(f, 300);
function prevoir(m, formes) {
  if (m.c.calme) return; const l = formes.filter((f, i) => f !== m.forme && formes.indexOf(f) === i);
  const une = () => { const f = l.shift(); if (!f || !m.c.boite.querySelector('canvas')) return; pause(() => { m.preparer(f); setTimeout(une, 500); }); }; setTimeout(une, 2600);
}

/* toucher sans glisser : ni un tour, ni un défilement */
function surToucher(boite, fn) {
  let x = 0, y = 0, t = 0;
  boite.addEventListener('pointerdown', (e) => { x = e.clientX; y = e.clientY; t = e.button || e.target.closest('a, button') ? 0 : performance.now(); });
  boite.addEventListener('pointerup', (e) => { if (t && performance.now() - t < 380 && Math.hypot(e.clientX - x, e.clientY - y) < 7) fn(); t = 0; });
}

/* 1. Ouverture */
tous('[data-matiere]').forEach((figure) => {
  const boite = figure.querySelector('[data-matiere-boite]'), geste = figure.querySelector('[data-matiere-geste]'); if (!boite) return;
  const etat = { forme: figure.dataset.matiere, ouverture: undefined, partie: null }; let ouvert = false;
  const s = scene(boite, etat, { pret(m) { figure.classList.add('est-prete'); if (racine.classList.contains('capture') && m.detail.fige !== undefined) m.ouvrir(m.detail.fige); } });
  function dire() { if (!geste) return; tous('[data-matiere-etat]', geste).forEach((x) => { x.hidden = (x.dataset.matiereEtat === '1') !== ouvert; }); }
  function basculer() { if (!s.m) return; ouvert = !ouvert; etat.ouverture = ouvert ? 1 : s.m.detail.repos || 0; s.m.ouvrir(etat.ouverture); dire(); }
  if (geste) geste.addEventListener('click', basculer);
  surToucher(boite, basculer);
  /* un objet qui se visse change d'état quand on le tourne : le bouton suit */
  if (geste) setInterval(() => { if (!s.m || !s.m.detail.visse || doc.hidden) return; const o = s.m.but > .66; if (o !== ouvert) { ouvert = o; dire(); } }, 400);
  dire();
});

/* 2. Cas d'usage */
const usages = doc.querySelector('[data-matiere-usages]');
if (usages) {
  const bloc = usages.parentNode, boite = usages.querySelector('[data-matiere-boite]'), page = usages.dataset.matiereUsages;
  const reglage = (id) => { const nom = String(id || '').replace(/^app-/, ''), u = (USAGES[page] || {})[nom]; if (u) return u; const n = parseInt(nom, 10); return ['noeud', n % 2 ? 0 : 1, n ? String((n - 1) % 3) : null]; };
  const ouvert = () => { const p = doc.querySelector('.ind-app__panneau.est-ouvert'); return p ? p.id : ''; };
  let s = null;
  const placer = (id) => {
    const p = id && doc.getElementById(id);
    if (large.matches || !p) { const zone = doc.querySelector('[data-ind-apps]') || bloc; if (usages.parentNode !== zone) zone.appendChild(usages); usages.hidden = !large.matches && !p; return; }
    usages.hidden = false; const repere = p.querySelector('.ind-panneau__besoin'); if (repere && repere.nextElementSibling !== usages) repere.after(usages);
  };
  const suivre = (id) => { placer(id); if (!id) return; const u = reglage(id); if (!s) s = scene(boite, { forme: u[0], ouverture: u[1], partie: u[2] }, { billes: 1900, billesTel: 1300, zoom: 1, pret(m) { prevoir(m, Object.values(USAGES[page] || {}).map((x) => x[0])); } }); else s.montrer(...u); };
  doc.addEventListener('synboli:usage', (e) => suivre(e.detail));
  large.addEventListener('change', () => placer(ouvert()));
  const depart = ouvert(); if (depart) suivre(depart); else if (large.matches) suivre('app-1');
}

/* 3. Accueil */
const liste = doc.querySelector('[data-matiere-liste]');
if (liste) {
  const boite = liste.querySelector('[data-matiere-boite]');
  let s = null, active = null, survol = 0, demo = 0;
  const lignes = () => tous('a[data-industrie]', liste).filter((a) => a.offsetParent);
  function choisir(a, sans) {
    if (!a || a === active) return; active = a;
    lignes().forEach((l) => l.classList.toggle('est-active', l === a));
    const forme = objetDe(a.getAttribute('href')); clearTimeout(demo);
    if (!s) { s = scene(boite, { forme, ouverture: 0 }, { zoom: .9, pret(m) { reposer(m); prevoir(m, lignes().map((l) => objetDe(l.getAttribute('href')))); } }); return; }
    s.montrer(forme, 0); if (s.m) reposer(s.m); if (sans) clearTimeout(demo);
  }
  /* l'objet se reconnaît d'abord, puis fait son geste : la cellule s'ouvre, l'eau se filtre, la graine germe */
  function reposer(m) {
    const d = m.detail; if (racine.classList.contains('capture') || m.c.calme) { m.ouvrir(d.fige ?? d.vitrine[0]); return; }
    m.ouvrir(s ? (s.etat.ouverture = d.vitrine[0]) : d.vitrine[0]); demo = setTimeout(() => { if (s && s.m === m && m.detail === d) m.ouvrir(s.etat.ouverture = d.vitrine[1]); }, 2300);
  }
  const milieu = () => (large.matches ? '-50% 0px -50% 0px' : '-70% 0px -30% 0px');
  let guet = null;
  function guetter() {
    if (guet) guet.disconnect();
    guet = new IntersectionObserver((l) => { const v = l.filter((x) => x.isIntersecting).pop(); if (v && performance.now() - survol > 500) choisir(v.target); }, { rootMargin: milieu() });
    lignes().forEach((a) => guet.observe(a));
  }
  guetter(); large.addEventListener('change', guetter); doc.addEventListener('synboli:contenu', guetter);
  liste.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse' || !(e.movementX || e.movementY)) return; const a = e.target.closest('a[data-industrie]'); if (a) { survol = performance.now(); choisir(a); } });
  liste.addEventListener('focusin', (e) => { const a = e.target.closest('a[data-industrie]'); if (a) { survol = performance.now() + 600; choisir(a); } });
  choisir(lignes()[0]);
}

/* 4. Bas de page */
const suite = doc.querySelector('[data-matiere-suite]');
if (suite) {
  const liens = tous('a.suite__lien', suite.parentNode), boite = suite.querySelector('[data-matiere-boite]');
  if (liens.length === 2 && boite) {
    const vers = (a) => { const f = objetDe(a.getAttribute('href')); return [f, { pousse: 1, rouge: 1, membrane: .6 }[f] || 0]; };
    const d = vers(liens[1]), s = scene(boite, { forme: d[0], ouverture: d[1] }, { billes: 1500, billesTel: 1100, socle: { marge: .3 } });
    liens.forEach((a, i) => { const aller = () => s.montrer(...vers(a)), retour = () => { if (!i) s.montrer(...vers(liens[1])); }; a.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') aller(); }); a.addEventListener('pointerleave', retour); a.addEventListener('focus', aller); a.addEventListener('blur', retour); });
  }
}
