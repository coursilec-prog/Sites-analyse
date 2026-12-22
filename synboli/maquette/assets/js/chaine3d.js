/* Synboli, page Technologie : la chaîne de polymère qu'on fait pousser à la main, et l'entrée des trois piliers

   1. Gabarits : un motif de chaque parité par famille, tirés de la géométrie de manuel d'atelier3d.js
   2. Scène : la chaîne vient du fond et finit au premier plan, là où les monomères s'accrochent
      Chaque monomère arrive plan, avec sa double liaison ; elle s'ouvre, le motif se ferme sur la chaîne d'un coup sec,
      et l'à coup remonte de motif en motif (ressorts couplés). La chaîne avance d'un cran : seuls les derniers motifs sont tracés,
      elle peut donc pousser sans limite
   3. Page : choix de la famille, poignée au bout de la chaîne, bouton qu'on tient, compteur n, description
   4. Ouverture : les trois piliers se posent comme une équation

   Aucun texte visible n'est écrit ici : les noms sont dans le HTML, le script n'écrit que le compteur
   Sans WebGL le dessin SVG de la page reste affiché, et le sélecteur le change ; avec ?capture=1 ou prefers-reduced-motion,
   la chaîne est posée d'un coup, un monomère au contact, et les boutons agissent sans mouvement */

import { monter3D, borne, melange, vers } from './socle3d.js';
import { construire, FAMILLES, BOUTS, PAS, RAYONS, Modele, epingler, tenir } from './atelier3d.js';

const sortieCube = (t) => 1 - Math.pow(1 - t, 3);
const entreeCube = (t) => t * t * t;
const rebond = (t) => 1 + 2.4 * Math.pow(t - 1, 3) + 1.4 * Math.pow(t - 1, 2);
const TOUR = Math.PI * 2;

/* --------------------------------------------------------------------------
   1. Gabarits : positions rapportées au début du motif ; prof compte les liaisons depuis le squelette (0 : commun aux trois familles)
   -------------------------------------------------------------------------- */
const memoire = {};
function gabarits(nom) {
  if (memoire[nom]) return memoire[nom];
  const ch = construire(nom, 4), carte = new Map(ch.atomes.map((a) => [a.cle, a]));
  const prof = (a) => (/\.(C1|C2|H1|H2)$/.test(a.cle) ? 0 : 1 + prof(carte.get(a.parent)));
  return (memoire[nom] = [2, 3].map((j) => {
    const x0 = 2 * j * PAS, at = ch.atomes.filter((a) => a.unite === j), rang = new Map(at.map((a, i) => [a.cle, i])), local = (p) => [p[0] - x0, p[1], p[2]];
    const g = {
      atomes: at.map((a) => ({ el: a.el, r: RAYONS[a.el], pos: local(a.pos), mono: local(a.mono), prof: prof(a) })),
      liens: ch.liaisons.filter((l) => l.unite === j && !l.pont).map((l) => ({ a: rang.get(l.a), b: rang.get(l.b), ref: l.ref ? rang.get(l.ref) : -1, double: l.ordre === 2, vinyle: !!l.vinyle })),
      cycles: ch.cycles.filter((c) => c.unite === j).map((c) => ['', '.c1', '.c3', '.c5'].map((s) => rang.get(c.parent + s))),
      c1: rang.get(j + '.C1'), c2: rang.get(j + '.C2')
    };
    g.profMax = g.atomes.reduce((m, a) => Math.max(m, a.prof), 0);
    return g;
  }));
}

/* --------------------------------------------------------------------------
   2. Scène
   -------------------------------------------------------------------------- */
const T_APPROCHE = .56, T_REACTION = .34, T_PRISE = .24;      /* arrivée, ouverture de la double liaison, instant du déclic dans la réaction */
const DEPART = [6.4, 2.6, 3.4], ATTENTE = [.75, -.25, 0], VRILLE = (() => { const a = [.35, .8, .5], n = Math.hypot(...a); return a.map((v) => v / n); })();
const RT = .15, RD = .085, ED = .17;                          /* liaison simple, liaison double et son écart */
const MEMOIRE = 64, MOTIF = 2 * PAS;
/* taille du modèle par famille : un groupe latéral encombrant laisse moins de place */
const ECHELLE = { pmma: .355, pvdf: .57, ps: .315 };
const ROULIS = { pmma: .95, pvdf: .5, ps: 1.35 };

function fabrique(c, vue) {
  const T = c.T, pivot = new T.Group(), corps = new T.Group(); c.scene.add(pivot); pivot.add(corps);
  const fenetre = c.tactile || c.largeur < 760 ? 10 : 15;
  const m = new Modele(c, corps, { atomes: fenetre * 9 + 40, liens: fenetre * 18 + 60, cycles: fenetre + 6, fin: c.tactile ? .82 : 1 });
  const sol = new T.Mesh(new T.PlaneGeometry(60, 60), new T.ShadowMaterial({ opacity: c.sombre ? .34 : .15 })); sol.rotation.x = -Math.PI / 2; sol.receiveShadow = true; c.scene.add(sol);

  /* état : n motifs accrochés ou en route ; naissance de chacun ; ressorts par motif (décalage x, y, z et roulis) */
  const naissance = new Float32Array(MEMOIRE).fill(-99), pris = new Uint8Array(MEMOIRE).fill(1);
  const q = [0, 1, 2].map(() => new Float32Array(MEMOIRE)), v = [0, 1, 2].map(() => new Float32Array(MEMOIRE)), roul = new Float32Array(MEMOIRE), P = new Float32Array(3 * 40), E = new Float32Array(40);
  const flash = new T.Color(), bout = new T.Vector3(), t3 = new T.Vector3();
  let temps = 0, n = c.calme ? 7 : 2, nVue = n, retrait = 0, derniere = 0, file = 0, attente = 0, tourY = 0, tete = ROULIS[vue.famille], bascule = 0, avantX = 0, echelle = ECHELLE[vue.famille], ancienne = null, tMue = 9, nMue = 0, entre = false, onde = 0;
  let cadre = { x: 2, y: 0, z: 2, lacet: -.6, pas: 0, e: 1 };

  const accroches = () => { let k = n; while (k > 1 && !pris[(k - 1) % MEMOIRE]) k--; return k; };
  function ajouter() {
    if (retrait || n - accroches() > 3) return false;
    const k = n % MEMOIRE; naissance[k] = Math.max(temps, derniere + .1); derniere = naissance[k]; pris[k] = 0; q[0][k] = q[1][k] = q[2][k] = v[0][k] = v[1][k] = v[2][k] = 0; roul[k] = tete; n++; return true;
  }

  /* un motif : mode 0 en place, 1 les nouveaux groupes sortent, -1 les anciens se replient */
  let pcx = 0, pcy = 0, pcz = 0, pcs = 0;
  function motif(g, j, x0, tau, ech, mode, tm) {
    const at = g.atomes, k = j % MEMOIRE, cr = Math.cos(roul[k]), sr = Math.sin(roul[k]), ox = q[0][k], oy = q[1][k], oz = q[2][k];
    const s = ech * (tau >= T_APPROCHE ? 1 : rebond(borne(tau / (T_APPROCHE * .7)))), e1 = sortieCube(borne(tau / T_APPROCHE));
    const u = borne((tau - T_APPROCHE) / T_REACTION), e2 = u >= 1 ? 1 : u * u * (3 - 2 * u), dis = 1 - e2;
    const angle = (1 - e1) * (j % 2 ? -2.6 : 2.6), ca = Math.cos(angle), sa = Math.sin(angle), reste = 1 - e1, cx = .5 * PAS, coup = tau > T_APPROCHE + T_PRISE ? Math.exp(-(tau - T_APPROCHE - T_PRISE) * 5) : 0;
    const C2 = at[g.c2].pos;
    for (let i = 0; i < at.length; i++) {
      const a = at[i], p = a.pos, b = i * 3; let x = p[0], y = p[1], z = p[2], e = 1;
      if (mode && a.prof) {
        if (mode > 0) { const w = borne((tm - .24 - a.prof * .06) / .5), r = sortieCube(w); e = w <= 0 ? 0 : rebond(w); x = melange(C2[0], x, r); y = melange(C2[1], y, r); z = melange(C2[2], z, r); }
        else { const r = entreeCube(borne((tm - (g.profMax - a.prof) * .03) / .32)); e = 1 - r; x = melange(x, C2[0], r); y = melange(y, C2[1], r); z = melange(z, C2[2], r); }
      }
      if (dis > 0) {
        const vx = a.mono[0] - cx, vy = a.mono[1], vz = a.mono[2], w = VRILLE, d = (w[0] * vx + w[1] * vy + w[2] * vz) * (1 - ca);
        const mx = cx + vx * ca + (w[1] * vz - w[2] * vy) * sa + w[0] * d + ATTENTE[0], my = vy * ca + (w[2] * vx - w[0] * vz) * sa + w[1] * d + ATTENTE[1], mz = vz * ca + (w[0] * vy - w[1] * vx) * sa + w[2] * d;
        x = melange(mx, x, e2); y = melange(my, y, e2); z = melange(mz, z, e2);
      }
      const yy = y * cr - z * sr, zz = y * sr + z * cr;
      x += x0 + ox + DEPART[0] * reste * reste; y = yy + oy + DEPART[1] * reste; z = zz + oz + DEPART[2] * reste * (j % 2 ? .4 : 1);
      P[b] = x; P[b + 1] = y; P[b + 2] = z; E[i] = e * s;
      if (mode >= 0 || a.prof) m.atome(x, y, z, a.r * s * e * (a.prof ? 1 : 1 + coup * .1), a.el);
    }
    for (let i = 0; i < g.liens.length; i++) {
      const l = g.liens[i], a = l.a * 3, b = l.b * 3; if (mode < 0 && !at[l.b].prof && !at[l.a].prof) continue;
      const f = Math.min(E[l.a], E[l.b], 1), k2 = l.vinyle ? dis : l.double ? 1 : 0; if (f < .01) continue;
      if (k2 < .03) { m.lien(P[a], P[a + 1], P[a + 2], P[b], P[b + 1], P[b + 2], RT * f); continue; }
      const r = l.ref * 3; let dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2]; const lg = Math.hypot(dx, dy, dz) || 1; dx /= lg; dy /= lg; dz /= lg;
      let wx = P[r] - P[a], wy = P[r + 1] - P[a + 1], wz = P[r + 2] - P[a + 2]; const sc = wx * dx + wy * dy + wz * dz; wx -= sc * dx; wy -= sc * dy; wz -= sc * dz;
      const lw = Math.hypot(wx, wy, wz) || 1, ec = ED * k2 / lw, ray = melange(RT, RD, k2) * f, teinte = l.vinyle ? flash.copy(m.tige).lerp(m.vif, borne(k2 * 1.6)) : null;
      wx *= ec; wy *= ec; wz *= ec;
      m.lien(P[a] + wx, P[a + 1] + wy, P[a + 2] + wz, P[b] + wx, P[b + 1] + wy, P[b + 2] + wz, ray, teinte);
      m.lien(P[a] - wx, P[a + 1] - wy, P[a + 2] - wz, P[b] - wx, P[b + 1] - wy, P[b + 2] - wz, ray, teinte);
    }
    for (let i = 0; i < g.cycles.length; i++) {
      const [o, a1, a3, a5] = g.cycles[i], f = Math.min(E[o], E[a1], E[a3], E[a5], 1), O = o * 3, A = a1 * 3, B = a5 * 3, D = a3 * 3;
      const ux = P[A] - P[O], uy = P[A + 1] - P[O + 1], uz = P[A + 2] - P[O + 2], wx = P[B] - P[O], wy = P[B + 1] - P[O + 1], wz = P[B + 2] - P[O + 2];
      m.cycle((P[O] + P[D]) / 2, (P[O + 1] + P[D + 1]) / 2, (P[O + 2] + P[D + 2]) / 2, uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx, f);
    }
    if (mode < 0) return e2;
    const c1 = g.c1 * 3, c2 = g.c2 * 3;
    /* liaison avec le motif précédent : elle se forme à la fin de la réaction, un peu trop épaisse, et garde un instant la teinte du déclic */
    if (j && pcs) { const f = borne((tau - T_APPROCHE - T_PRISE * .45) / .1); if (f > 0) m.lien(pcx, pcy, pcz, P[c1], P[c1 + 1], P[c1 + 2], RT * f * ech * (1 + coup * .55), coup > .02 ? flash.copy(m.tige).lerp(m.vif, coup) : null); }
    pcx = P[c2]; pcy = P[c2 + 1]; pcz = P[c2 + 2]; pcs = ech;
    return e2;
  }

  function ecrire() {
    const g = gabarits(vue.famille), ga = ancienne ? gabarits(ancienne) : null, fin = retrait ? Math.ceil(retrait) : n, debut = Math.max(0, fin - fenetre);
    const x0 = -(2 * nVue - 1) * PAS; m.debut(); pcs = 0; let encore = false, dx = 0, dy = 0, dz = 0;
    for (let j = debut; j < fin; j++) {
      const k = j % MEMOIRE, tau = pris[k] && temps - naissance[k] > 2 ? 9 : Math.max(0, temps - naissance[k]); if (tau <= 0) continue;
      const ech = retrait ? borne(retrait - j) : 1, tm = ancienne && j < nMue ? tMue - (nMue - 1 - j) * .075 : 9, mue = tm < 1.1;
      if (mue && tm < .5) motif(ga[j % 2], j, x0 + 2 * j * PAS, tau, ech, -1, Math.max(0, tm));
      const e2 = motif(g[j % 2], j, x0 + 2 * j * PAS, tau, ech, mue ? 1 : 0, Math.max(0, tm)); if (mue) encore = true;
      if (j === 0) m.lien(P[0], P[1], P[2], P[0] + BOUTS.gauche[0] * .8, P[1] + BOUTS.gauche[1] * .8, P[2], RT * ech);
      if (e2 > .5 || j === 0) { dx = pcx; dy = pcy; dz = pcz; }
    }
    if (ancienne && !encore && tMue > .2) ancienne = null;
    /* bout libre de la chaîne : une demi liaison, et le point que suit la poignée */
    const r = roul[(Math.max(1, accroches()) - 1) % MEMOIRE], bx = BOUTS.droite[0], by = BOUTS.droite[1];
    bout.set(dx + bx * 1.5, dy + by * Math.cos(r) * 1.5, dz + by * Math.sin(r) * 1.5);
    m.lien(dx, dy, dz, dx + bx * .82, dy + by * Math.cos(r) * .82, dz + by * Math.sin(r) * .82, RT);
    m.fin();
  }

  /* ressorts : chaque motif tient à ses voisins et, plus mollement, à sa place ; la main tire le dernier */
  const D = new T.Vector3();
  function ressorts(dt) {
    const fin = accroches(), debut = Math.max(0, fin - fenetre), pas = Math.min(dt, .034) / 3;
    for (let s = 0; s < 3; s++) for (let a = 0; a < 3; a++) {
      const X = q[a], V = v[a], but = a === 0 ? D.x : a === 1 ? D.y : D.z;
      for (let j = debut; j < fin; j++) {
        const k = j % MEMOIRE, g = j > debut ? X[(j - 1) % MEMOIRE] : 0, d = j < fin - 1 ? X[(j + 1) % MEMOIRE] : X[k];
        V[k] += ((g + d - 2 * X[k]) * (a ? 620 : 1500) - X[k] * (a ? 26 : 70) - V[k] * 11 + (vue.tire && j === fin - 1 ? (but - X[k]) * 900 : 0)) * pas;
      }
      for (let j = debut; j < fin; j++) { const k = j % MEMOIRE; X[k] += V[k] * pas; }
    }
    /* roulis : la main entraîne le bout, le reste de la chaîne suit avec retard, donc se tord un instant */
    roul[(fin - 1) % MEMOIRE] = tete; for (let j = fin; j < n; j++) roul[j % MEMOIRE] = tete;
    for (let j = fin - 2; j >= debut; j--) { const k = j % MEMOIRE; roul[k] = vers(roul[k], roul[(j + 1) % MEMOIRE], 13, dt); }
  }

  function placer() {
    pivot.position.set(cadre.x, cadre.y, cadre.z); pivot.rotation.set(cadre.tangage + c.tour.y * .35, cadre.lacet + c.pointeur.x * .05 + borne(c.tour.vx * .03, -.16, .16), 0, 'YXZ');
    corps.scale.setScalar(echelle * cadre.e); pivot.updateMatrixWorld(true);
    c.camera.updateMatrixWorld(); epingler(c, vue.poignee, t3.copy(bout).applyMatrix4(corps.matrixWorld));
  }

  const scene = {
    ajouter() {
      if (c.calme) { const k = n % MEMOIRE; naissance[k] = -99; pris[k] = 1; q[0][k] = q[1][k] = q[2][k] = 0; n++; vue.compter(n); c.dessiner(); return; }
      if (ajouter()) file = 0;
    },
    rejouer() { if (c.calme) { n = 8; vue.compter(n); c.dessiner(); return; } if (!retrait) { retrait = accroches(); n = retrait; file = 0; } },
    changer(nom, avant) { if (c.calme) { c.dessiner(); return; } ancienne = avant; tMue = 0; nMue = n; tete += ROULIS[nom] - ROULIS[avant]; },
    /* la main : vecteur écran, en pixels, depuis la prise */
    tirer(px, py) { const parPixel = 2 * Math.tan(c.camera.fov * Math.PI / 360) * (c.camera.position.z - cadre.z) / c.hauteur / (echelle * cadre.e), l = Math.hypot(px, py) * parPixel, f = l > .01 ? 3.4 * (1 - Math.exp(-l / 3.4)) / l : 0;
      const cy = Math.cos(cadre.lacet); D.set(px * parPixel * f * cy, -py * parPixel * f, px * parPixel * f * Math.sin(-cadre.lacet) * .3); },
    lacher() { D.set(0, 0, 0); attente = 0; }
  };
  vue.scene = scene;

  function reglage(l, h) {
    const a = l / h, etroit = a < 1.15;
    c.camera.fov = 30; c.camera.position.set(0, .55, 10); c.camera.lookAt(0, .05, 0); c.camera.updateProjectionMatrix();
    cadre = etroit ? { x: a * 1.15, y: .1, z: 2.6, lacet: -1.02, tangage: .2, e: melange(.62, .86, borne((a - .7) / .4)) } : { x: borne(1.38 * a - .55, .9, 2.5), y: .36 + borne((1.9 - a) * .5, 0, .3), z: 2.3, lacet: -.62, tangage: .11, e: borne(.34 + a * .33, .7, 1) };
    sol.position.y = etroit ? -2.1 : -1.5;
  }

  return {
    taille: reglage,
    theme() { m.teindre(); sol.material.opacity = c.sombre ? .34 : .15; },
    fixe() {
      const k = n % MEMOIRE; temps = 10; naissance.fill(-99); pris.fill(1); naissance[k] = temps - T_APPROCHE * .985; pris[k] = 0; nVue = n; echelle = ECHELLE[vue.famille]; tete = ROULIS[vue.famille] + c.tour.x * 1.15; roul.fill(tete); ancienne = null; retrait = 0;
      n++; ecrire(); n--; placer(); vue.compter(n);
    },
    image(dt) {
      temps += dt; tMue += dt; bascule += dt;
      if (!entre) { const r = c.boite.getBoundingClientRect(); if (r.top < innerHeight * .62) { entre = true; file = 6; } }
      /* pousse d'elle même à l'arrivée ; puis la main : plus on tire, plus les monomères se pressent */
      attente -= dt;
      if (file && attente <= 0 && ajouter()) { file--; attente = .36; }
      if (vue.tire) { const f = D.length(); if (f > .55 && attente <= 0 && ajouter()) attente = melange(.62, .15, borne((f - .55) / 2.4)); }
      if (retrait) { retrait = Math.max(1, retrait - dt * (12 + retrait)); n = Math.ceil(retrait); if (retrait <= 1.02) { retrait = 0; n = 1; pris[0] = 1; naissance[0] = -99; file = 7; attente = .2; } }
      let faits = 0;
      for (let j = Math.max(0, n - 8); j < n; j++) { const k = j % MEMOIRE; if (!pris[k] && temps - naissance[k] > T_APPROCHE + T_PRISE) { pris[k] = 1; v[0][k] -= 22; v[1][k] += 5; onde = 1; if (j) v[0][(j - 1) % MEMOIRE] -= 12; vue.declic(); } if (pris[k]) faits = j + 1; }
      nVue = vers(nVue, retrait || accroches(), 5.5, dt); vue.compter(retrait ? n : faits || accroches());
      /* rotation : le glissé latéral fait rouler la chaîne sur son axe, avec élan ; à la souris, le vertical compte aussi */
      const dx = c.tour.x - avantX; avantX = c.tour.x; tete += dx * 1.15;
      if (c.tour.saisi && !c.tactile) tete -= (c.pointeur.brutY - tourY) * 1.6; tourY = c.pointeur.brutY;
      const repos = ROULIS[vue.famille] + Math.sin(bascule * .42) * .3; if (!c.tour.saisi && Math.abs(c.tour.vx) < .25) { let d = (repos - tete) % TOUR; if (d > Math.PI) d -= TOUR; if (d < -Math.PI) d += TOUR; tete += d * (1 - Math.exp(-dt * .8)); }
      echelle = vers(echelle, ECHELLE[vue.famille], 3.2, dt);
      ressorts(dt); ecrire(); placer();
    }
  };
}

/* --------------------------------------------------------------------------
   3. Page
   -------------------------------------------------------------------------- */
class Chimie {
  constructor(el) {
    const un = (s) => el.querySelector(s);
    this.el = el; this.boite = un('[data-ch3-scene]'); this.poignee = un('[data-ch3-tirer]'); this.nombre = un('[data-ch3-n]'); this.description = un('[data-ch3-description]');
    this.choix = Array.from(el.querySelectorAll('[data-ch3-choix]')); this.famille = el.getAttribute('data-ch3-famille') || 'pmma'; this.compte = -1; this.tire = false; this.scene = null;
    this.choix.forEach((b) => b.addEventListener('click', () => this.choisir(b.getAttribute('data-ch3-choix'))));
    const ajout = un('[data-ch3-ajouter]'), rejouer = un('[data-ch3-rejouer]');
    if (ajout) tenir(ajout, () => { if (this.scene) this.scene.ajouter(); });
    if (rejouer) rejouer.addEventListener('click', () => { if (this.scene) this.scene.rejouer(); });
    if (this.poignee) this.prise();
    this.afficher();
    this.montage = monter3D(this.boite, (c) => fabrique(c, this), { champ: 30, distance: 10, ombres: 7, tournable: true, clavier: true });
  }
  choisir(nom) {
    if (!FAMILLES[nom] || nom === this.famille) return;
    const avant = this.famille; this.famille = nom; this.afficher(); if (this.scene) this.scene.changer(nom, avant);
  }
  /* noms, dessins et légende de la famille choisie : tout est déjà dans la page, on ne fait que montrer */
  afficher() {
    const nom = this.famille; this.el.setAttribute('data-ch3-famille', nom);
    this.choix.forEach((b) => { const oui = b.getAttribute('data-ch3-choix') === nom; b.setAttribute('aria-pressed', oui ? 'true' : 'false'); if (oui && this.description && b.getAttribute('data-texte')) this.description.textContent = b.getAttribute('data-texte'); });
    this.el.querySelectorAll('[data-ch3-pour]').forEach((e) => e.toggleAttribute('hidden', e.getAttribute('data-ch3-pour') !== nom));
    const presents = new Set(construire(nom, 1).atomes.map((a) => a.el));
    this.el.querySelectorAll('[data-ch3-atome]').forEach((e) => e.classList.toggle('est-absent', !presents.has(e.getAttribute('data-ch3-atome'))));
  }
  compter(n) { if (n !== this.compte && this.nombre) { this.compte = n; this.nombre.textContent = String(n); } }
  declic() {
    const p = this.poignee; if (!p) return; p.classList.remove('est-pris'); void p.offsetWidth; p.classList.add('est-pris');
    if (this.tire && navigator.vibrate) { try { navigator.vibrate(7); } catch (e) { /* appareil muet */ } }
  }
  /* poignée : elle suit la main, la chaîne s'étire vers elle ; un simple appui, ou Entrée, ajoute un monomère */
  prise() {
    const p = this.poignee; let x = 0, y = 0, bouge = false;
    p.addEventListener('pointerdown', (e) => { if (e.button || !this.scene) return; this.tire = true; bouge = false; x = e.clientX; y = e.clientY; try { p.setPointerCapture(e.pointerId); } catch (err) { /* pointeur déjà parti */ } p.classList.add('est-tenue'); this.el.classList.add('est-tire'); });
    p.addEventListener('pointermove', (e) => { if (!this.tire) return; const dx = e.clientX - x, dy = e.clientY - y; if (Math.hypot(dx, dy) > 5) bouge = true; if (bouge) this.scene.tirer(dx, dy); });
    const fin = () => { if (!this.tire) return; this.tire = false; p.classList.remove('est-tenue'); this.scene.lacher(); };
    p.addEventListener('pointerup', fin); p.addEventListener('pointercancel', fin); p.addEventListener('lostpointercapture', fin);
    p.addEventListener('click', (e) => { if (this.scene && (!bouge || e.detail === 0)) this.scene.ajouter(); bouge = false; });
  }
}

/* --------------------------------------------------------------------------
   4. Ouverture : les trois piliers se posent l'un après l'autre, chimie plus IA égale laboratoire
   -------------------------------------------------------------------------- */
function ouverture() {
  const liste = document.querySelector('.tec-piliers'), gsap = window.gsap, M = window.SynboliMotion; if (!liste || !gsap || !M || !M.actif) return;
  const piliers = Array.from(liste.querySelectorAll('.tec-pilier')), textes = piliers.map((p) => Array.from(p.querySelectorAll('.tec-pilier__nom, .tec-pilier__texte'))), fleches = piliers.map((p) => p.querySelector('.tec-pilier__fleche'));
  const resultat = liste.querySelector('.tec-pilier--egal .tec-pilier__lien');
  liste.classList.add('ch3-entree'); gsap.set(piliers, { '--ch3-signe': 0 }); gsap.set(textes.flat(), { opacity: 0, y: 14 }); gsap.set(fleches, { opacity: 0 }); if (resultat) gsap.set(resultat, { clipPath: 'inset(0% 100% 0% 0%)' });
  M.surPret(() => {
    const tl = gsap.timeline({ delay: .58, defaults: { ease: 'power3.out' } });
    piliers.forEach((p, i) => {
      const t = i * .26; if (i) tl.to(p, { '--ch3-signe': 1, duration: .7, ease: 'back.out(2.2)' }, t - .08);
      if (resultat && p.contains(resultat)) tl.to(resultat, { clipPath: 'inset(0% 0% 0% 0%)', duration: .9, ease: 'power3.inOut' }, t - .04);
      tl.to(textes[i], { opacity: 1, y: 0, duration: .8, stagger: .07 }, t + .08); if (fleches[i]) tl.to(fleches[i], { opacity: 1, duration: .6 }, t + .34);
    });
    tl.add(() => { gsap.set([...textes.flat(), ...fleches, resultat].filter(Boolean), { clearProps: 'opacity,transform,clipPath' }); piliers.forEach((p) => p.style.removeProperty('--ch3-signe')); liste.classList.remove('ch3-entree'); });
  });
}

document.querySelectorAll('[data-chaine3d]').forEach((el) => { el.chimie = new Chimie(el); });
ouverture();
