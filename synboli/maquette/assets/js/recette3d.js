/* Synboli, page Technologie : partir des propriétés, obtenir la recette (module)

   Le visiteur choisit ses propriétés cibles et un candidat ; la chaîne se recompose sous ses yeux :
   une onde la parcourt, chaque groupe latéral qui change se détache et le nouveau vient se clipser sur le squelette
   Une couleur par propriété, la même sur les boutons, dans la chaîne et dans la recette

   HTML : [data-recette] contient [data-rc-boite] (la scène), les boutons [data-rc-propriete="0|1|2"] et [data-rc-candidat="0…3"]
   (aria-pressed), et les parts [data-rc-part="base|0|1|2"] de la recette
   Notes et parts sont inventées pour l'exemple : la légende dit « illustration » */

import { monter3D, borne, melange, lisse, vers, alea, calme } from './socle3d.js';
import { billes, tiges, epingler } from './atelier3d.js';

const N = 34, TONS = ['acier', 'nuit', 'cuivre', 'vert'];
/* note prévue de chaque candidat pour chaque propriété, et sa façon de ranger les motifs */
const NOTES = [[.91, .86, .87], [.92, .8, .41], [.38, .62, .65], [.55, .22, .25]], DOSES = [.6, .46, .4, .24], RANGS = ['alterne', 'blocs', 'hasard', 'gradient'];

function composer(props, cand) {
  const actives = props.map((v, i) => (v ? i + 1 : 0)).filter(Boolean), n = Math.round(N * DOSES[cand] * (actives.length ? .5 + actives.length / 6 : 0)), suite = new Array(N).fill(0); if (!actives.length) return suite;
  /* les parts suivent les notes du candidat */
  const poids = actives.map((a) => NOTES[cand][a - 1]), somme = poids.reduce((a, b) => a + b, 0), sac = []; actives.forEach((a, k) => { const q = Math.max(1, Math.round(n * poids[k] / somme)); for (let i = 0; i < q; i++) sac.push(a); });
  const r = alea(7 + cand * 13), style = RANGS[cand];
  if (style === 'alterne') { const melee = []; const restes = actives.map((a) => sac.filter((x) => x === a).length); while (melee.length < sac.length) actives.forEach((a, k) => { if (restes[k]-- > 0) melee.push(a); }); melee.forEach((a, i) => { suite[Math.min(N - 1, Math.round((i + .5) * N / melee.length - .5))] = a; }); }
  else if (style === 'blocs') { let i = 3; actives.forEach((a) => { sac.filter((x) => x === a).forEach(() => { suite[i++ % N] = a; }); i += Math.max(1, Math.floor((N - sac.length - 3) / actives.length)); }); }
  else if (style === 'hasard') sac.forEach((a) => { let i; do i = Math.floor(r() * N); while (suite[i]); suite[i] = a; });
  else { let i = 0; sac.forEach((a, k) => { i += 1 + Math.floor(k * k / sac.length * .32); suite[(N - 1 - (i % N) + N) % N] = a; }); }
  return suite;
}

function fabrique(c, vue) {
  const T = c.T, t = c.teintes, corps = new T.Group(); c.scene.add(corps);
  const sol = new T.Mesh(new T.PlaneGeometry(60, 60), new T.ShadowMaterial({ opacity: .15 })); sol.rotation.x = -Math.PI / 2; sol.position.y = -2.35; sol.receiveShadow = true; c.scene.add(sol);
  const mTige = c.matiere(t.nuit), squelette = billes(c, corps, N * 2, { segments: c.tactile ? 12 : 18, ombre: true }), groupes = billes(c, corps, N, { segments: c.tactile ? 18 : 26, ombre: true }), perdus = billes(c, corps, N, { segments: c.tactile ? 10 : 16 }), fils = tiges(c, corps, N * 3, { matiere: mTige, cotes: 10, ombre: true });
  /* squelette en zigzag le long d'une courbe ample ; un groupe latéral tous les deux atomes, qui tourne autour de l'axe */
  const etroit = () => c.largeur / c.hauteur < 1.1, P = [], G = [], V = () => new T.Vector3(), up = V(), dir = V(), lat = V(), bi = V(), axe = V(), tmp = V();
  for (let i = 0; i < N * 2; i++) P.push(V()); for (let i = 0; i < N; i++) G.push({ p: V(), n: V(), ton: 0, vieux: 0, k: 1, v: 0, sort: 9, retard: 0, neuf: -1 });
  let courbe = null, forme = null;
  function tracer() {
    const e = etroit(); if (forme === e) return; forme = e;
    const q = e ? [[-1.9, 3.1, -.4], [.3, 3.0, .4], [1.7, 1.95, .5], [-.1, 1.0, -.2], [-1.75, .1, .2], [-.1, -.65, .6], [1.6, -1.2, 0], [.9, -1.75, -.6]] : [[-6.1, -.35, -.9], [-4.5, .95, .3], [-2.7, .6, .8], [-1.1, -.75, .1], [.7, -.95, -.6], [2.4, .35, -.2], [4.1, 1.05, .7], [5.9, -.1, .2]];
    courbe = new T.CatmullRomCurve3(q.map((a) => new T.Vector3(...a))); const pts = courbe.getSpacedPoints(N * 2 - 1);
    for (let i = 0; i < N * 2; i++) { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(N * 2 - 1, i + 1)]; dir.subVectors(b, a).normalize(); up.set(0, 0, 1); lat.crossVectors(up, dir).normalize(); bi.crossVectors(dir, lat); const w = Math.floor(i / 2) * 1.92, s = i & 1 ? 1 : -1; axe.copy(lat).multiplyScalar(Math.cos(w)).addScaledVector(bi, Math.sin(w)); P[i].copy(pts[i]).addScaledVector(lat, s * .1); if (!(i & 1)) { G[i >> 1].n.copy(axe); G[i >> 1].p.copy(P[i]); } }
  }
  let suite = composer(vue.props, vue.cand); G.forEach((g, i) => { g.ton = g.vieux = suite[i]; });
  const RAYON = [.235, .3, .3, .3], LONG = [.44, .5, .5, .5];
  vue.recomposer = () => { suite = composer(vue.props, vue.cand); let k = 0; G.forEach((g, i) => { const but = g.neuf >= 0 ? g.neuf : g.ton; if (suite[i] !== but) { g.neuf = suite[i]; g.retard = .04 + i * .019; k++; } }); if (c.calme) c.dessiner(); return k; };
  function etat(dt, tps, fige) {
    tracer();
    for (let i = 0; i < N * 2; i++) { const o = Math.sin(tps * .9 - i * .13) * .045, p = P[i]; squelette.poser(i, p.x, p.y + o, p.z, i & 1 ? .125 : .15); if (i) { const a = P[i - 1], oa = Math.sin(tps * .9 - (i - 1) * .13) * .045; fils.poser(i - 1, a.x, a.y + oa, a.z, p.x, p.y + o, p.z, .065); } }
    fils.poser(N * 2 - 1, 0, -90, 0, 0, -91, 0, .001);
    G.forEach((g, i) => {
      if (g.neuf >= 0) { g.retard -= dt; if (g.retard <= 0 || fige) { g.vieux = g.ton; g.ton = g.neuf; g.neuf = -1; g.sort = fige ? 9 : 0; g.k = fige ? 1 : -1.6; g.v = 0; perdus.teinter(i, t[TONS[g.vieux]]); groupes.teinter(i, t[TONS[g.ton]]); } }
      if (fige) g.k = 1; else { g.v += ((1 - g.k) * 210 - g.v * 15) * dt; g.k += g.v * dt; g.sort += dt; }
      const o = Math.sin(tps * .9 - i * .26) * .045, r = RAYON[g.ton], loin = LONG[g.ton] + Math.max(0, 1 - g.k) * .75, e = borne((g.k + 1.6) / 1.5); tmp.copy(g.p).addScaledVector(g.n, loin); const x = tmp.x, y = tmp.y + o, z = tmp.z; groupes.poser(i, x, y, z, r * e + .0001); fils.poser(N * 2 + i, g.p.x, g.p.y + o, g.p.z, x, y, z, .06 * lisse(.55, .95, g.k) + .0001);
      const s = g.sort, f = 1 - lisse(.1, .75, s); tmp.copy(g.p).addScaledVector(g.n, LONG[g.vieux] + s * 1.9); perdus.poser(i, tmp.x, tmp.y - 2.2 * s * s, tmp.z, f > .001 ? RAYON[g.vieux] * f : 0);
    });
    squelette.envoyer(false); groupes.envoyer(); perdus.envoyer(); fils.envoyer();
  }
  function cadrer(tps) { const e = etroit(); corps.rotation.set(e ? c.tour.y : c.tour.x * 1.1 + Math.sin(tps * .22) * .06, e ? c.tour.x : 0, 0); if (!e) corps.rotation.y = c.pointeur.x * .05 + c.tour.y * .3; const d = Math.max(e ? 15 : 12, (e ? 2.6 : 6.9) / (Math.tan(Math.PI / 12) * c.largeur / c.hauteur)); c.camera.position.set(0, e ? 1.9 : 1.5, d); c.camera.lookAt(0, e ? .45 : -.02, 0); }
  function peindre() { mTige.color.copy(t.nuit); sol.material.opacity = c.sombre ? .34 : .15; for (let i = 0; i < N * 2; i++) squelette.teinter(i, t.grisChaud || t.nuit); G.forEach((g, i) => { groupes.teinter(i, t[TONS[g.ton]]); perdus.teinter(i, t[TONS[g.vieux]]); }); squelette.envoyer(); groupes.envoyer(); perdus.envoyer(); }
  peindre();
  return { theme: peindre, fixe() { etat(0, 0, true); cadrer(0); }, image(dt, tps) { etat(dt, tps, false); cadrer(tps); } };
}

class Recette {
  constructor(el) {
    this.el = el; this.boite = el.querySelector('[data-rc-boite]'); this.bProps = Array.from(el.querySelectorAll('[data-rc-propriete]')); this.bCand = Array.from(el.querySelectorAll('[data-rc-candidat]')); this.props = this.bProps.map((b) => b.getAttribute('aria-pressed') === 'true'); this.cand = 0;
    this.bProps.forEach((b, i) => b.addEventListener('click', () => { if (this.props[i] && this.props.filter(Boolean).length === 1) { b.classList.remove('refuse'); void b.offsetWidth; b.classList.add('refuse'); return; } this.props[i] = !this.props[i]; this.noter(true); }));
    this.bCand.forEach((b, i) => b.addEventListener('click', () => { this.cand = i; this.noter(false); }));
    this.noter(false);
    if (this.boite) monter3D(this.boite, (c) => fabrique(c, this), { champ: 30, distance: 12, ombres: 7, tournable: true, clavier: true });
  }
  /* notes des candidats, le premier au classement est proposé quand les cibles changent */
  noter(classer) {
    const n = NOTES.map((x) => { const l = x.filter((v, i) => this.props[i]); return l.reduce((a, b) => a + b, 0) / l.length; }), tete = n.indexOf(Math.max(...n)); if (classer) this.cand = tete;
    this.bProps.forEach((b, i) => b.setAttribute('aria-pressed', String(this.props[i]))); this.bCand.forEach((b, i) => { b.style.setProperty('--f', n[i].toFixed(3)); b.setAttribute('aria-pressed', String(i === this.cand)); b.classList.toggle('est-tete', i === tete); });
    const s = composer(this.props, this.cand), parts = [0, 0, 0, 0]; s.forEach((k) => { parts[k]++; }); const pc = parts.map((v) => Math.round(v / N * 100)); pc[0] = 100 - pc[1] - pc[2] - pc[3];
    ['base', '0', '1', '2'].forEach((k, i) => { const p = this.el.querySelector(`[data-rc-part="${k}"]`); if (!p) return; p.style.setProperty('--w', pc[i]); p.classList.toggle('est-vide', !pc[i]); const o = p.querySelector('[data-rc-pc]'); if (o) o.textContent = String(pc[i]); });
    const nom = this.el.querySelector('[data-rc-nom]'); if (nom) nom.textContent = 'ABCD'[this.cand]; if (this.recomposer) this.recomposer();
  }
}
document.querySelectorAll('[data-recette]').forEach((el) => new Recette(el));
