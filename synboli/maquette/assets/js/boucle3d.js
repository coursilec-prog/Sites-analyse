/* Synboli, la boucle de découverte en maquette d'atelier (accueil et page Technologie), module

   Quatre stations posées sur la page, reliées par une rigole où circulent des billes :
     1 la base de données, des colonnes de billes qui se remplissent    2 le modèle d'IA, un réseau tenu entre trois plaques de verre
     3 le laboratoire, une fiole d'où sort une chaîne, et ses flacons   4 le passage à l'échelle, une cuve et ses fûts
   Le flux va de 1 à 2 puis à 3 ; de 3 il revient vers 1 par la rigole droite, et le polymère retenu part vers 4

   La maquette tourne sur elle même au défilement et présente la station lue ; on peut la faire tourner à la main, elle revient ensuite
   Cliquer une station, ou son étiquette, mène à son texte

   HTML : [data-boucle3d] contient [data-b3-boite] (la scène, avec un bouton [data-b3-station="1…4"] par station) et les blocs [data-b3-etape="1…4"]
   Le script pose est-actif sur l'étape lue. Avec ?capture=1 ou prefers-reduced-motion : vue d'ensemble fixe */

import { monter3D, borne, melange, lisse, vers, alea, calme } from './socle3d.js';
import { billes, tiges, tournee, socle, bloc, flacon, FLACON, erlenmeyer, fondre, deplacer, epingler, lecture } from './atelier3d.js';

const CAPTURE = document.documentElement.classList.contains('capture');
const R = 4.3, PLINTHE = 1.62, HP = .2, RB = .125, TAU = Math.PI * 2;
/* angle de chaque station sur l'anneau ; la station active vient devant, un peu de trois quarts */
const ANGLE = [0, -TAU / 4, -TAU / 2, -TAU * 3 / 4], BIAIS = .2;

function fabrique(c, vue) {
  const T = c.T, plateau = new T.Group(), hasard = alea(31), t = c.teintes; c.scene.add(plateau);
  const sol = new T.Mesh(new T.PlaneGeometry(80, 80), new T.ShadowMaterial({ opacity: .14 })); sol.rotation.x = -Math.PI / 2; sol.receiveShadow = true; c.scene.add(sol);
  const seg = c.tactile ? 8 : 14;

  /* matières, une par rôle ; plinthes et rigoles sont d'un blanc à peine teinté, relevé de nuit */
  const m = { plinthe: c.matiere('#ffffff'), rigole: c.matiere('#ffffff', { mat: true }), nuit: c.matiere(t.nuit), acier: c.matiere(t.acier), cuivre: c.matiere(t.cuivre), carmin: c.matiere(t.carmin), metal: c.matiere('#ffffff', { metal: true }), verre: c.matiere('#ffffff', { verre: true, opacite: .2 }), papier: c.matiere('#ffffff', { mat: true }), trou: new T.MeshBasicMaterial() };
  m.metal.roughness = .32; m.metal.metalness = .82;
  const ajouter = (g, mat, parent, ombre = true) => { const o = new T.Mesh(g, mat); o.castShadow = ombre; o.receiveShadow = true; parent.add(o); return o; };

  const stations = ANGLE.map((a, i) => {
    const g = new T.Group(); g.position.set(R * Math.sin(a), 0, R * Math.cos(a)); g.rotation.y = a; plateau.add(g);
    const leve = new T.Group(); g.add(leve);
    ajouter(socle(T, PLINTHE, HP, .07, 72), m.plinthe, leve);
    const cible = new T.Mesh(new T.CylinderGeometry(PLINTHE, PLINTHE, 2.6, 16), m.papier); cible.position.y = 1.3; cible.visible = false; cible.userData.station = i; leve.add(cible);
    return { g, leve, cible, haut: 0, a, sommet: [2.15, 2.45, 2.75, 3.1][i] };
  });

  /* rigoles : même profil en U, tourné sur l'anneau de 1 à 4, tiré tout droit de 3 à 1 ; posées à la hauteur des plinthes */
  const U = [[-.27, 0], [-.27, HP + .03], [-.19, HP + .03], [-.15, .1], [.15, .1], [.19, HP + .03], [.27, HP + .03], [.27, 0]];
  const large = Math.asin(PLINTHE / 2 / R) * 2 * .97;
  for (let k = 0; k < 3; k++) { const g = new T.LatheGeometry(U.map(([x, y]) => new T.Vector2(R + x, y)).reverse(), 26, ANGLE[k + 1] + large, TAU / 4 - 2 * large); const o = ajouter(g.toNonIndexed(), m.rigole, plateau); o.geometry.computeVertexNormals(); m.rigole.side = T.DoubleSide; }
  { const s = new T.Shape(); U.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); const lg = 2 * (R - PLINTHE) + .1, g = new T.ExtrudeGeometry(s, { depth: lg, bevelEnabled: false }); g.translate(0, 0, -lg / 2); ajouter(g, m.rigole, plateau); }
  /* bouches : là où les billes entrent dans une plinthe et en ressortent */
  const bouches = [], surAnneau = (a) => [R * Math.sin(a), R * Math.cos(a)], retrait = Math.asin((PLINTHE - .34) / 2 / R) * 2;
  for (let k = 0; k < 3; k++) bouches.push(surAnneau(ANGLE[k] - retrait), surAnneau(ANGLE[k + 1] + retrait)); bouches.push([0, -(R - PLINTHE + .34)], [0, R - PLINTHE + .34]);
  { const g = new T.CircleGeometry(.2, 26); g.rotateX(-Math.PI / 2); const o = new T.InstancedMesh(g, m.trou, 8), M = new T.Matrix4(); bouches.forEach(([x, z], i) => o.setMatrixAt(i, M.makeTranslation(x, HP + .004, z))); plateau.add(o); }

  /* flux : trois arcs et une droite */
  const PASF = .36, trajets = [0, 1, 2].map((k) => ({ de: ANGLE[k] - retrait, a: ANGLE[k + 1] + retrait, lg: R * (TAU / 4 - 2 * retrait) }));
  trajets.push({ droit: true, lg: 2 * (R - PLINTHE + .34) });
  let total = 0; trajets.forEach((p) => { p.n = Math.floor(p.lg / PASF); p.i0 = total; total += p.n; });
  const flux = billes(c, plateau, total, { segments: seg, ombre: true });
  const teintesFlux = [['acier', 'sable', 'acier', 'nuit', 'cuivre'], ['carmin', 'acier', 'carmin'], ['cuivre'], ['acier', 'nuit', 'acier']];

  /* 1. Base de données : colonnes de billes sur une tablette, tiges métalliques */
  const G1 = stations[0].leve, NX = 6, NZ = 4, HC = 8, r1 = .108, col = [];
  ajouter(deplacer(bloc(T, 2.05, .12, 1.42, .1, .03), 0, HP, 0), m.nuit, G1);
  const tigesC = tiges(c, G1, NX * NZ, { matiere: m.metal, cotes: 8 });
  const pile = billes(c, G1, NX * NZ * HC, { segments: seg, ombre: true }), gammes = ['acier', 'sable', 'cuivre', 'nuit', 'carmin', 'blanc'];
  for (let i = 0; i < NX * NZ; i++) {
    const x = ((i % NX) - (NX - 1) / 2) * .315, z = (Math.floor(i / NX) - (NZ - 1) / 2) * .32, h = 2 + Math.floor(hasard() * 5.2);
    col.push({ x, z, l: Array.from({ length: HC }, (_, k) => ({ y: k * 2 * r1, v: 0, e: k < h ? 1 : 0 })), n: h, ton: Array.from({ length: HC }, () => gammes[Math.floor(Math.pow(hasard(), 1.5) * gammes.length)]) });
    tigesC.poser(i, x, HP + .12, z, x, HP + .12 + HC * 2 * r1 + .06, z, .016);
  }
  tigesC.envoyer();
  function colonnes(dt) {
    col.forEach((k, i) => k.l.forEach((b, j) => {
      const but = j * 2 * r1; if (j < k.n) { b.e = Math.min(1, b.e + dt * 9); if (b.y > but || b.v) { b.v -= 9 * dt; b.y += b.v * dt; if (b.y <= but) { b.y = but; b.v = b.v < -.7 ? -b.v * .32 : 0; } } } else b.e = Math.max(0, b.e - dt * 5);
      pile.poser(i * HC + j, k.x, HP + .12 + r1 + b.y, k.z, r1 * b.e);
    })); pile.envoyer(false);
  }
  let prochaine = .4;
  const deposer = () => { const libres = col.filter((k) => k.n < HC), k = libres[Math.floor(hasard() * libres.length)]; if (k && libres.length > 6) { const b = k.l[k.n]; b.y = HC * 2 * r1 + .35; b.v = 0; b.e = 0; k.n++; } else col.forEach((x) => { if (x.n > 3) x.n -= Math.floor(hasard() * 3); }); };

  /* 2. Modèle : trois plaques de verre, un réseau de billes, des signaux qui passent d'une couche à l'autre */
  const G2 = stations[1].leve, NC = [9, 9, 4], XC = [-.72, 0, .72], noeuds = [], aretes = [];
  NC.forEach((n, k) => { const d = n === 9 ? 3 : 2; for (let i = 0; i < n; i++) noeuds.push({ k, x: XC[k], y: HP + 1.06 + (Math.floor(i / d) - (d - 1) / 2) * .46, z: ((i % d) - (d - 1) / 2) * .46, a: 0 }); });
  noeuds.forEach((a, i) => noeuds.forEach((b, j) => { if (b.k === a.k + 1 && Math.hypot(a.y - b.y, a.z - b.z) < .56) aretes.push([i, j]); }));
  const vitre = bloc(T, 1.5, .05, 1.5, .12, .02); vitre.rotateZ(Math.PI / 2); vitre.translate(.025, 1.06 + HP, 0);
  XC.forEach((x) => { const o = ajouter(vitre, m.verre, G2, false); o.position.x = x; o.renderOrder = 3; ajouter(deplacer(bloc(T, .2, .16, 1.1, .05, .025), x, HP, 0), m.nuit, G2); });
  const reseau = billes(c, G2, noeuds.length, { segments: seg + 4, ombre: true }), liens = tiges(c, G2, aretes.length, { matiere: m.nuit, cotes: 6, ombre: true }), signal = billes(c, G2, 22, { segments: 10 });
  aretes.forEach(([a, b], i) => liens.poser(i, noeuds[a].x, noeuds[a].y, noeuds[a].z, noeuds[b].x, noeuds[b].y, noeuds[b].z, .017)); liens.envoyer();
  const S = Array.from({ length: 22 }, (_, i) => ({ e: Math.floor(hasard() * aretes.length), t: -hasard() * 2.2 - i * .03 }));
  function penser(dt) {
    S.forEach((s, i) => {
      s.t += dt * 1.5; if (s.t >= 1) { const b = aretes[s.e][1]; noeuds[b].a = 1; const suite = []; aretes.forEach((e, q) => { if (e[0] === b) suite.push(q); }); if (suite.length) { s.e = suite[Math.floor(hasard() * suite.length)]; s.t = 0; } else { do s.e = Math.floor(hasard() * aretes.length); while (noeuds[aretes[s.e][0]].k); s.t = -hasard() * 1.4; } }
      const [a, b] = aretes[s.e].map((q) => noeuds[q]), u = Math.max(0, s.t); if (s.t > 0 && s.t < .05) a.a = 1;
      signal.poser(i, melange(a.x, b.x, u), melange(a.y, b.y, u), melange(a.z, b.z, u), s.t <= 0 ? 0 : .052 * Math.min(1, Math.sin(Math.PI * u) * 4));
    }); signal.envoyer(false);
    noeuds.forEach((n, i) => { n.a = Math.max(0, n.a - dt * 1.7); reseau.poser(i, n.x, n.y, n.z, .118 * (1 + n.a * .34)); reseau.melanger(i, n.k === 2 ? t.cuivre : t.acier, t.carmin, n.a * n.a); }); reseau.envoyer();
  }

  /* 3. Laboratoire : fiole conique, chaîne qui en sort, flacons remplis */
  const G3 = stations[2].leve, E = erlenmeyer(T); [E.verre, E.liquide].forEach((g) => deplacer(g, -.42, HP, -.1, 0, 1.75));
  ajouter(E.liquide, m.carmin, G3); const fiole = ajouter(E.verre, m.verre, G3); fiole.renderOrder = 4;
  const F = flacon(T), ech = .52, places = [[.32, .86, .2], [.92, .46, -.15], [1.02, -.2, .1]], corps = [], bouchons = [], contenus = [];
  places.forEach(([x, z, a]) => { corps.push(deplacer(F.corps.clone(), x, HP, z, a, 1)); bouchons.push(F.bouchon.clone().translate(x / ech, HP / ech, z / ech)); contenus.push(tournee(T, [[0, .06], [FLACON.rayon - .05, .06, .07], [FLACON.rayon - .05, .62, .04], [0, .68]], 30).translate(x / ech, HP / ech, z / ech)); });
  corps.forEach((g, i) => { const [x, z] = places[i]; g.translate(-x, -HP, -z).scale(ech, ech, ech).translate(x, HP, z); });
  bouchons.concat(contenus).forEach((g) => g.scale(ech, ech, ech));
  ajouter(fondre(T, bouchons), m.nuit, G3); ajouter(contenus[0], m.cuivre, G3); ajouter(contenus[1], m.papier, G3); ajouter(contenus[2], m.acier, G3); ajouter(fondre(T, corps), m.verre, G3).renderOrder = 5;
  /* la chaîne : elle monte du liquide, passe le col, s'enroule au dessus de la paillasse */
  const V = (a) => new T.Vector3(...a), courbe = new T.CatmullRomCurve3([[-.5, .55, -.1], [-.38, 1.2, -.12], [-.42, 1.86, -.1], [-.3, 2.32, .1], [.12, 2.5, .3], [.52, 2.22, .1], [.42, 1.86, -.34], [.02, 1.86, -.62], [-.06, 2.2, -.9], [.42, 2.42, -.98], [.86, 2.12, -.62], [1.02, 1.66, -.3]].map(V)), NB = 58, brin = billes(c, G3, NB, { segments: seg, ombre: true }), pts = courbe.getSpacedPoints(400), suite3 = ['nuit', 'acier', 'nuit', 'sable', 'nuit', 'acier', 'nuit', 'cuivre', 'nuit', 'carmin'];
  function chaine(tps) {
    const d = (tps * .55) % 2; for (let i = 0; i < NB; i++) { const u = borne((i + d) / (NB + 1)), p = pts[Math.round(u * 400)], gros = (i & 1), e = lisse(0, .03, u) * (1 - lisse(.965, 1, u)); brin.poser(i, p.x, p.y + Math.sin(tps * 1.1 + i * .16) * .02, p.z, (gros ? .098 : .064) * e); } brin.envoyer(false);
  }

  /* 4. Passage à l'échelle : cuve sur pieds, passerelle, deux fûts, un filet de billes */
  const G4 = stations[3].leve, cuve = [deplacer(tournee(T, [[.09, .5], [.13, .62, .03], [.66, 1.02, .12], [.66, 2.2, .16], [.34, 2.46, .1], [.14, 2.5, .02], [.14, 2.62, .02], [0, 2.62]], 56), -.3, HP, -.2)];
  [1.12, 2.06].forEach((y) => cuve.push(deplacer(tournee(T, [[.66, y - .03], [.695, y - .03, .012], [.695, y + .03, .012], [.66, y + .03]], 56, 3), -.3, HP, -.2)));
  ajouter(fondre(T, cuve), m.metal, G4);
  const pieds = [], cercle = (k) => [-.3 + .56 * Math.cos(k), -.2 + .56 * Math.sin(k)]; for (let k = 0; k < 4; k++) { const [x, z] = cercle(k * TAU / 4 + .6), g = new T.CylinderGeometry(.036, .036, 1.12, 12); pieds.push(g.translate(x, HP + .56, z)); }
  const tube = new T.TubeGeometry(new T.CatmullRomCurve3([[-.3, 2.8, -.2], [-.3, 3.0, -.2], [-.1, 3.06, -.2], [.55, 3.06, -.2], [.76, 2.98, -.2], [.8, 2.75, -.2], [.8, .9, -.2], [.8, HP, -.2]].map(V), false, 'catmullrom', .3), 60, .05, 12); pieds.push(tube.toNonIndexed());
  ajouter(fondre(T, pieds), m.nuit, G4);
  const fut = () => tournee(T, [[0, 0], [.3, 0, .03], [.3, .22, .01], [.316, .24, .01], [.3, .26, .01], [.3, .46, .01], [.316, .48, .01], [.3, .5, .01], [.3, .72, .03], [.27, .72], [.27, .69], [0, .69]], 36, 2);
  ajouter(fondre(T, [deplacer(fut(), .5, HP, .78), deplacer(fut(), -.22, HP, 1.08)]), m.cuivre, G4); ajouter(deplacer(fut(), 1.14, HP, .42), m.acier, G4);
  const bac = ajouter(deplacer(tournee(T, [[0, 0], [.25, 0, .03], [.29, .3, .01], [.25, .3], [.22, .05], [0, .05]], 36, 3), -.3, HP, -.2), m.nuit, G4); bac.castShadow = true;
  const NF = 12, filet = billes(c, G4, NF + 18, { segments: 10, ombre: false });
  for (let i = 0; i < 18; i++) { const a = i * 2.4, r = .05 * Math.sqrt(i); filet.poser(NF + i, -.3 + Math.cos(a) * r, HP + .2 + hasard() * .05, -.2 + Math.sin(a) * r, .06); }
  function verser(tps) { for (let i = 0; i < NF; i++) { const u = (tps * 1.1 + i / NF) % 1; filet.poser(i, -.3 + Math.sin(i * 7) * .02, HP + .5 - .3 * u * u - .02 * u, -.2 + Math.cos(i * 5) * .02, .046); } filet.envoyer(false); }

  function couler(tps) {
    trajets.forEach((p, q) => { for (let i = 0; i < p.n; i++) {
      const d = ((i * PASF + tps * .62) % (p.n * PASF)) / (p.n * PASF), bord = Math.min(d, 1 - d) * p.lg, y = HP + .1 - .34 * (1 - lisse(0, .26, bord)) + (.0) * q; let x, z;
      if (p.droit) { x = 0; z = melange(-p.lg / 2, p.lg / 2, d); } else { const a = melange(p.de, p.a, d); x = R * Math.sin(a); z = R * Math.cos(a); }
      flux.poser(p.i0 + i, x, y - .02, z, RB);
    } }); flux.envoyer(false);
  }

  function peindre() {
    const nuit = c.sombre; m.plinthe.color.copy(t.papier).lerp(nuit ? t.blanc : t.grisClair, nuit ? .13 : .34); m.rigole.color.copy(t.papier).lerp(nuit ? t.blanc : t.grisClair, nuit ? .1 : .5); m.trou.color.copy(nuit ? t.papier : t.nuit).multiplyScalar(nuit ? .4 : .8);
    ['nuit', 'acier', 'cuivre', 'carmin'].forEach((k) => m[k].color.copy(t[k])); m.metal.color.copy(t.blanc).lerp(t.acier, .16); m.verre.color.copy(t.acier).lerp(t.blanc, .55); m.papier.color.copy(t.sable); sol.material.opacity = nuit ? .36 : .15;
    trajets.forEach((p, q) => { for (let i = 0; i < p.n; i++) flux.teinter(p.i0 + i, t[teintesFlux[q][i % teintesFlux[q].length]]); }); flux.envoyer();
    col.forEach((k, i) => k.ton.forEach((n, j) => pile.teinter(i * HC + j, t[n]))); pile.envoyer(); for (let i = 0; i < 22; i++) signal.teinter(i, t.carmin); signal.envoyer();
    for (let i = 0; i < NB; i++) brin.teinter(i, t[suite3[i % suite3.length]]); brin.envoyer(); for (let i = 0; i < NF + 18; i++) filet.teinter(i, t.cuivre); filet.envoyer();
  }

  /* Caméra : fixe devant la maquette, qui tourne ; elle recule entre deux stations et au début, pour montrer l'ensemble */
  const oeil = new T.Vector3(), regard = new T.Vector3(), v = new T.Vector3(); let s = 0, main = 0, avantX = 0, repos = 9, tour = 0, survol = -1, prise = 0;
  function poser(p, large) {
    const f = borne(p - .5, 0, 3), i = Math.min(2, Math.floor(f)), u = f - i, k = lisse(.12, .88, u), ensemble = Math.max(1 - lisse(.06, .5, p), large ? 1 : 0), recul = Math.sin(Math.PI * k);
    plateau.rotation.y = -melange(ANGLE[i], ANGLE[i + 1], k) - BIAIS + main + ensemble * .5;
    const etroit = c.largeur / c.hauteur < 1.2, e = Math.max(ensemble, recul * .34), d = melange(etroit ? 10.8 : 9.1, etroit ? 21 : 17.4, e), h = melange(3.9, 9.4, e), zf = melange(R, -.2, ensemble);
    regard.set(0, melange(.98, .1, e), zf * (1 - recul * .12)); const g = etroit ? 1 : borne(1.75 / (c.largeur / c.hauteur), 1, 1.35); oeil.set(0, regard.y + h * g, regard.z + (d - h * .12) * g);
    c.camera.position.copy(oeil); c.camera.lookAt(regard);
    const dx = vue.decale() * c.largeur * (1 - (large ? 1 : 0) * .0); if (dx) c.camera.setViewOffset(c.largeur, c.hauteur, dx, 0, c.largeur, c.hauteur); else c.camera.clearViewOffset(); c.camera.updateMatrixWorld(); plateau.updateMatrixWorld(true);
    stations.forEach((x, q) => { const b = vue.boutons[q]; if (!b) return; v.set(0, x.sommet + x.haut, 0).applyMatrix4(x.g.matrixWorld); const loin = v.distanceTo(oeil); epingler(c, b, v); const xe = (v.x * .5 + .5); const vu = xe > .01 && xe < vue.bord() && loin > 3; if (vu !== x.vu) { x.vu = vu; b.style.setProperty('--vue', vu ? 1 : 0); b.style.pointerEvents = vu ? '' : 'none'; } });
  }

  peindre(); colonnes(0); penser(0); chaine(1.2); verser(.3); couler(0);
  c.boite.addEventListener('pointerdown', () => { prise = performance.now(); });
  c.boite.addEventListener('click', (e) => { if (e.target.closest('button') || performance.now() - prise > 260) return; const o = c.viser(stations.map((x) => x.cible)); if (o) vue.aller(o.object.userData.station); });
  c.camera.fov = 30;

  return {
    theme: peindre,
    fixe() { poser(.5, true); colonnes(1); penser(0); },
    image(dt, tps) {
      s = vers(s, vue.lire(), 7, dt); vue.activer(borne(Math.floor(vue.lire()), 0, 3));
      const dx = c.tour.x - avantX; avantX = c.tour.x; main += dx * .8; repos = c.tour.saisi || Math.abs(c.tour.vx) > .15 ? 0 : repos + dt; if (repos > .9) main = vers(main, 0, 2.4, dt);
      const o = c.tour.saisi || c.tactile ? null : c.viser(stations.map((x) => x.cible)); const q = o ? o.object.userData.station : -1; if (q !== survol) { survol = q; c.boite.classList.toggle('sur-station', q >= 0); }
      stations.forEach((x, i) => { x.haut = vers(x.haut, i === survol ? .16 : 0, 9, dt); x.leve.position.y = x.haut; });
      prochaine -= dt; if (prochaine < 0) { deposer(); prochaine = .28 + hasard() * .5; }
      colonnes(dt); penser(dt); chaine(tps); verser(tps); couler(tps); poser(s, false);
    }
  };
}

/* --------------------------------------------------------------------------
   Page : étapes, boutons, défilement
   -------------------------------------------------------------------------- */
class Boucle {
  constructor(el) {
    this.el = el; this.boite = el.querySelector('[data-b3-boite]'); this.etapes = Array.from(el.querySelectorAll('[data-b3-etape]')); if (!this.boite || !this.etapes.length) return;
    this.boutons = [1, 2, 3, 4].map((n) => el.querySelector(`[data-b3-station="${n}"]`)); this.actif = -1; this.large = matchMedia('(min-width: 900px)');
    this.boutons.forEach((b, i) => { if (b) b.addEventListener('click', () => this.aller(i)); });
    this.activer(0);
    if (!calme()) { const suivre = () => { if (this.boite.dataset.etat3d !== 'pret') this.activer(borne(Math.floor(this.lire()), 0, 3)); }; addEventListener('scroll', suivre, { passive: true }); }
    monter3D(this.boite, (c) => fabrique(c, this), { champ: 30, distance: 10, ombres: 7.5, tournable: true, clavier: true });
  }
  /* téléphone : la scène occupe le haut de l'écran, le texte lu est plus bas */
  lire() { return lecture(this.etapes, this.large.matches ? .52 : .74); }
  decale() { return this.large.matches && !CAPTURE ? .155 : 0; }
  bord() { return this.large.matches && !CAPTURE ? .56 : 1.02; }
  activer(i) { if (i === this.actif) return; this.actif = i; this.etapes.forEach((e, k) => e.classList.toggle('est-actif', k === i)); this.boutons.forEach((b, k) => { if (b) { if (k === i) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current'); } }); }
  aller(i) {
    const e = this.etapes[i]; if (!e) return; const r = e.getBoundingClientRect(), y = scrollY + r.top + r.height / 2 - innerHeight * (this.large.matches ? .52 : .74), M = window.SynboliMotion;
    if (calme()) { this.activer(i); e.scrollIntoView({ block: 'center' }); } else if (M && M.lenis) M.lenis.scrollTo(y, { duration: 1.3 }); else scrollTo({ top: y, behavior: 'smooth' });
  }
}
document.querySelectorAll('[data-boucle3d]').forEach((el) => new Boucle(el));
