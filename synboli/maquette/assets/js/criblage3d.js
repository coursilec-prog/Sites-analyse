/* Synboli, page Technologie : le criblage en volume (module)

   Un plateau, trois propriétés pour axes, une bille par structure candidate, et la cible en volume de verre
     étape 1  l'espace virtuel : les familles de structures flottent en amas
     étape 2  la prédiction : chaque bille prend place selon ses propriétés, une plaque balaie le volume,
              les billes hors cible tombent sur le plateau, celles de la cible restent en l'air et passent au rouge
     étape 3  la synthèse : les meilleures montent et descendent chacune dans un flacon, qui se remplit
     étape 4  le retour : le modèle mis à jour propose une nouvelle génération, plus proche de la cible
   Les billes ont une vraie dynamique (pesanteur, rebond, rappel) : le défilement et les curseurs changent leur but, jamais leur place

   HTML : [data-criblage] contient [data-cr-boite], les blocs [data-espace-etape], les curseurs [data-cr-min="0|1|2"], le compteur
   [data-cr-n], le total [data-cr-total], la poignée [data-cr-coin] et les noms d'axes [data-cr-axe="x|y|z"]
   Les données sont tirées au hasard, avec une graine fixe : c'est une illustration, la légende le dit */

import { monter3D, borne, melange, lisse, vers, alea, calme } from './socle3d.js';
import { billes, tiges, bloc, flacon, doubleOmbre, epingler, lecture } from './atelier3d.js';

const CAPTURE = document.documentElement.classList.contains('capture');
const COTE = 4, D = COTE / 2, SOL = .14, FAMILLES = ['acier', 'sable', 'cuivre', 'nuit', 'grisClair'], K = 6, GRAINS = 26, HB = .1;

/* Candidats : cinq familles, un compromis entre les trois propriétés (peu de structures sont bonnes partout), puis la génération suivante */
function tirer(n) {
  const r = alea(2026), g = () => (r() + r() + r() + r() - 2) * .9, liste = [];
  const coeurs = [[.36, .66, .5], [.7, .34, .52], [.55, .56, .26], [.3, .36, .72], [.62, .52, .6]];
  while (liste.length < n) {
    const f = liste.length % 5, c = coeurs[f], p = c.map((v) => v + g() * .24); if (p.some((v) => v < .03 || v > .97)) continue;
    const exces = Math.hypot(...p) - 1.27; if (exces > 0 && r() < exces * 7) continue;
    /* amas de l'étape 1 : une bulle par famille, disposées en couronne */
    const a = f / 5 * Math.PI * 2 + .5, d = Math.cbrt(r()) * .82, u = r() * 2 - 1, w = r() * Math.PI * 2, q = Math.sqrt(1 - u * u);
    const but = [.8, .78, .77], s = .16 + r() * .46;
    liste.push({ f, p, amas: [Math.cos(a) * 1.5 + q * Math.cos(w) * d, 2.1 + Math.sin(a * 2) * .6 + u * d, Math.sin(a) * 1.35 + q * Math.sin(w) * d], p2: p.map((v, i) => borne(melange(v, but[i] + g() * .17, s), .03, .985)), h: r() });
  }
  return liste;
}
const monde = (p, i) => (i === 1 ? SOL + .12 + p * (COTE - .12) : (p - .5) * COTE);

/* les douze arêtes de la cible : deux coins, chacun par ses indices de face */
const BX = new Float32Array(2), BY = new Float32Array(2), BZ = new Float32Array(2), ARETES = [[0, 0, 0, 1, 0, 0], [0, 0, 1, 1, 0, 1], [0, 1, 0, 1, 1, 0], [0, 1, 1, 1, 1, 1], [0, 0, 0, 0, 0, 1], [1, 0, 0, 1, 0, 1], [0, 1, 0, 0, 1, 1], [1, 1, 0, 1, 1, 1], [0, 0, 0, 0, 1, 0], [1, 0, 0, 1, 1, 0], [0, 0, 1, 0, 1, 1], [1, 0, 1, 1, 1, 1]];

/* places au sol sans chevauchement : quelques passes de répulsion sur une grille */
function ranger(liste, r) {
  const P = liste.map((c) => [monde(c.p[0], 0), monde(c.p[2], 2)]), d = r * 2.02, max = D + .28;
  for (let t = 0; t < 26; t++) {
    const grille = new Map(); P.forEach((p, i) => { const k = Math.floor(p[0] / d) * 997 + Math.floor(p[1] / d); (grille.get(k) || grille.set(k, []).get(k)).push(i); });
    P.forEach((p, i) => { const gx = Math.floor(p[0] / d), gz = Math.floor(p[1] / d); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) (grille.get((gx + a) * 997 + gz + b) || []).forEach((j) => { if (j <= i) return; const q = P[j]; let x = q[0] - p[0], z = q[1] - p[1], l = Math.hypot(x, z); if (l >= d) return; if (l < 1e-4) { x = .01; z = .003 * (i % 5); l = .01; } const e = (d - l) / 2 / l; p[0] -= x * e; p[1] -= z * e; q[0] += x * e; q[1] += z * e; }); p[0] = borne(p[0], -max, max); p[1] = borne(p[1], -max, max); });
  }
  return P;
}

function fabrique(c, vue) {
  const T = c.T, t = c.teintes, N = c.tactile || c.largeur < 700 ? 420 : 900, r0 = N < 600 ? .066 : .055, liste = tirer(N), sols = ranger(liste, r0), monte = new T.Group(); c.scene.add(monte);
  const m = { plateau: c.matiere('#ffffff'), nuit: c.matiere(t.nuit), verre: c.matiere('#ffffff', { verre: true, opacite: .15 }), plaque: c.matiere('#ffffff', { verre: true, opacite: .34 }), flacon: c.matiere('#ffffff', { verre: true, opacite: .22 }), satin: c.matiere('#ffffff'), trait: c.matiere('#ffffff', { mat: true }) };
  const sol = new T.Mesh(new T.PlaneGeometry(60, 60), new T.ShadowMaterial({ opacity: .15 })); sol.rotation.x = -Math.PI / 2; sol.receiveShadow = true; monte.add(sol);
  const plateau = new T.Mesh(bloc(T, COTE + .9, SOL, COTE + .9, .16, .04), m.plateau); plateau.castShadow = plateau.receiveShadow = true; monte.add(plateau);

  /* graduations gravées sur le plateau, mât de la propriété verticale */
  const grad = tiges(c, monte, 14, { matiere: m.trait, cotes: 4 }), mat = tiges(c, monte, 7, { matiere: m.nuit, cotes: 10, ombre: true });
  for (let i = 0; i < 5; i++) { const x = (i / 4 - .5) * COTE; grad.poser(i, x, SOL, -D, x, SOL, D, .008); grad.poser(5 + i, -D, SOL, x, D, SOL, x, .008); } for (let i = 10; i < 14; i++) grad.poser(i, 0, -9, 0, 0, -9.1, 0, .001); grad.envoyer();
  const dresser = (k) => { const h = COTE * k; mat.poser(0, -D - .2, SOL, -D - .2, -D - .2, SOL + .01 + h, -D - .2, .026); for (let i = 0; i < 6; i++) { const y = SOL + i / 5 * COTE, v = y <= SOL + h + .01 ? 1 : 0; mat.poser(1 + i, -D - .2, y, -D - .2, -D - .2 + .16 * v + .001, y, -D - .2, .016 * v + .0001); } mat.envoyer(); mat.maille.visible = k > .01; };

  /* billes : fines pour la foule, plus lisses pour celles qu'on regarde de près */
  const fines = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), m.satin, N + 8), lisses = new T.InstancedMesh(new T.SphereGeometry(1, c.tactile ? 12 : 16, c.tactile ? 8 : 10), m.satin, 240 + K * GRAINS);
  [fines, lisses].forEach((o) => { o.instanceMatrix.setUsage(T.DynamicDrawUsage); o.instanceColor = new T.InstancedBufferAttribute(new Float32Array(o.instanceMatrix.count * 3), 3); o.instanceColor.setUsage(T.DynamicDrawUsage); o.frustumCulled = false; o.count = 0; monte.add(o); for (let i = 0; i < o.instanceMatrix.count; i++) o.instanceMatrix.array[i * 16 + 15] = 1; });
  lisses.receiveShadow = true; doubleOmbre(c, lisses, monte);
  /* taches d'ombre sous les billes fines : elles s'assombrissent quand la bille touche le plateau (produit des lumières, la transparence de la toile ne bouge pas) */
  const k2 = document.createElement('canvas'); k2.width = k2.height = 64; { const x = k2.getContext('2d'), d = x.createRadialGradient(32, 32, 0, 32, 32, 32); d.addColorStop(0, '#fff'); d.addColorStop(.42, '#8a8a8a'); d.addColorStop(1, '#000'); x.fillStyle = d; x.fillRect(0, 0, 64, 64); }
  const tache = new T.CanvasTexture(k2), gTache = new T.PlaneGeometry(1, 1); gTache.rotateX(-Math.PI / 2);
  const taches = new T.InstancedMesh(gTache, new T.MeshBasicMaterial({ map: tache, transparent: true, depthWrite: false, toneMapped: false, blending: T.CustomBlending, blendEquation: T.AddEquation, blendSrc: T.ZeroFactor, blendDst: T.OneMinusSrcColorFactor, blendEquationAlpha: T.AddEquation, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor }), N);
  taches.instanceMatrix.setUsage(T.DynamicDrawUsage); taches.instanceColor = new T.InstancedBufferAttribute(new Float32Array(N * 3), 3); taches.instanceColor.setUsage(T.DynamicDrawUsage); taches.frustumCulled = false; taches.renderOrder = 1; monte.add(taches);

  /* cible : volume de verre et ses douze arêtes ; plaque de balayage et son cadre */
  const boite = new T.Mesh(new T.BoxGeometry(1, 1, 1), m.verre), cadre = tiges(c, monte, 12, { matiere: m.nuit, cotes: 8, ombre: true }); boite.renderOrder = 6; monte.add(boite);
  const plaque = new T.Mesh(bloc(T, COTE + .3, .05, COTE + .2, .12, .02), m.plaque); plaque.geometry.rotateZ(Math.PI / 2); plaque.renderOrder = 7; monte.add(plaque);

  /* flacons de l'étape 3, en rang sur un portoir qui sort de sous le plateau */
  const portoir = new T.Mesh(bloc(T, K * .84 + .24, HB, 1, .14, .035), m.plateau); portoir.castShadow = portoir.receiveShadow = true; monte.add(portoir);
  const F = flacon(T), EF = .62, rang = Array.from({ length: K }, (_, i) => ({ x: (i - (K - 1) / 2) * .84, z: D + 1.12, plein: 0, ouvre: 0 }));
  const vCorps = new T.InstancedMesh(F.corps, m.flacon, K), vBouchon = new T.InstancedMesh(F.bouchon, m.nuit, K); [vCorps, vBouchon].forEach((o) => { o.frustumCulled = false; monte.add(o); }); vCorps.renderOrder = 8; vBouchon.castShadow = true;
  const grains = []; for (let e = 0; grains.length < GRAINS; e++) { const n = [1, 6][e % 2] === 1 ? [0] : [0, 1, 2, 3, 4, 5]; n.forEach((q) => { if (grains.length < GRAINS) { const a = q / 6 * Math.PI * 2 + e * .5; grains.push([n.length === 1 ? 0 : Math.cos(a) * .185, .07 + e * .075, n.length === 1 ? 0 : Math.sin(a) * .185]); } }); }

  /* état : place et vitesse de chaque bille, seuils de la cible, meilleurs candidats */
  const X = new Float32Array(N), Y = new Float32Array(N), Z = new Float32Array(N), VY = new Float32Array(N), rouge = new Float32Array(N), garde = new Uint8Array(N), garde2 = new Uint8Array(N), place = new Int8Array(N).fill(-1), phase = new Uint8Array(N);
  const seuil = vue.seuils.slice(), bords = new Float32Array(3), M = new T.Matrix4(), vec = new T.Vector3(), p1 = new T.Vector3(), teinte = new T.Color(); let n1 = 0, n2 = 0, s = 0, prets = false;
  const but = liste.map((q) => ({ b: q.p.map(monde), g: q.p2.map(monde) }));
  liste.forEach((q, i) => { X[i] = q.amas[0]; Y[i] = q.amas[1]; Z[i] = q.amas[2]; });

  function trier() {
    n1 = n2 = 0; const bons = [];
    liste.forEach((q, i) => { garde[i] = q.p.every((v, a) => v >= seuil[a]) ? 1 : 0; garde2[i] = q.p2.every((v, a) => v >= seuil[a]) ? 1 : 0; n1 += garde[i]; n2 += garde2[i]; if (garde[i]) bons.push([i, q.p.reduce((x, v, a) => x + (v - seuil[a]) * (v - seuil[a]), 0)]); });
    if (s < 2.02 || !prets) { place.fill(-1); bons.sort((a, b) => b[1] - a[1]).slice(0, K).forEach(([i], k) => { place[i] = k; }); prets = true; }
  }

  function ecrire(i, x, y, z, r, coul) {
    const gros = (r > r0 * 1.12 || i < 0) && lisses.count < lisses.instanceMatrix.count, o = gros ? lisses : fines, j = o.count++, a = o.instanceMatrix.array, k = j * 16, q = o.instanceColor.array;
    a[k] = a[k + 5] = a[k + 10] = r; a[k + 12] = x; a[k + 13] = y; a[k + 14] = z; q[j * 3] = coul.r; q[j * 3 + 1] = coul.g; q[j * 3 + 2] = coul.b;
  }

  function avancer(dt, fige) {
    const balai = melange(-D - .35, D + .35, borne((s - 1.02) / .34)), passe = s > 1.02 && s < 3.3, A = taches.instanceMatrix.array, B = taches.instanceColor.array, nuit = c.sombre;
    fines.count = lisses.count = 0;
    for (let i = 0; i < N; i++) {
      const q = liste[i], h = q.h, nouveau = s > 3.04 + h * .34, propriete = s > .6 + h * .34, vu = passe && balai > but[i].b[0], ret = nouveau ? garde2[i] : garde[i];
      let bx, by, bz, tombe = false, k = 4.2 + h * 2.6, r = r0, versFlacon = !nouveau && place[i] >= 0 && s > 2.05 + place[i] * .05;
      if (nouveau) { [bx, by, bz] = but[i].g; phase[i] = 0; } else if (versFlacon) {
        const f = rang[place[i]]; if (!phase[i]) phase[i] = 1; bx = f.x; bz = f.z; by = phase[i] === 1 ? 2.3 : HB + .16; k = 5; if (phase[i] === 1 && Math.abs(X[i] - bx) + Math.abs(Y[i] - by) + Math.abs(Z[i] - bz) < .2) { phase[i] = 2; VY[i] = 0; } if (phase[i] === 2) { tombe = true; if (Y[i] < HB + .3) f.ouvre = 1; }
      } else if (vu && !ret) { bx = sols[i][0]; bz = sols[i][1]; by = SOL + r0; tombe = true; phase[i] = 0; } else if (propriete) { [bx, by, bz] = but[i].b; phase[i] = 0; } else { [bx, by, bz] = q.amas; by += Math.sin(s * 6 + i) * .02; phase[i] = 0; }
      if (fige) { X[i] = bx; Y[i] = by; Z[i] = bz; VY[i] = 0; } else {
        const e = 1 - Math.exp(-k * dt); X[i] += (bx - X[i]) * e; Z[i] += (bz - Z[i]) * e;
        if (tombe) { if (Y[i] > by + .001 || VY[i] > .02) { VY[i] -= 13 * dt; Y[i] += VY[i] * dt; if (Y[i] < by) { Y[i] = by; VY[i] = VY[i] < -.8 ? -VY[i] * (.26 + h * .2) : 0; } } else { Y[i] = by; VY[i] = 0; } } else { VY[i] = 0; Y[i] += (by - Y[i]) * e; }
      }
      const cible = (vu || nouveau) && ret ? 1 : 0; rouge[i] = fige ? cible : vers(rouge[i], cible, 7, dt); r = r0 * (1 + rouge[i] * .75); if (versFlacon && phase[i] === 2 && Y[i] < HB + .3) r *= .9;
      teinte.copy(t[FAMILLES[q.f]]).lerp(t.carmin, rouge[i]); ecrire(i, X[i], Y[i], Z[i], r, teinte);
      const haut = Math.max(0, Y[i] - SOL - r), force = (nuit ? .15 : .085) * Math.exp(-haut * .7), w = r * (3.4 + haut * 1.5), j = i * 16, dedans = Math.abs(X[i]) < D + .4 && Math.abs(Z[i]) < D + .4;
      A[j] = A[j + 10] = w; A[j + 5] = 1; A[j + 15] = 1; A[j + 12] = X[i] + haut * .22; A[j + 13] = SOL + .006; A[j + 14] = Z[i] - haut * .16; B[i * 3] = B[i * 3 + 1] = B[i * 3 + 2] = dedans && Math.abs(A[j + 12]) < D + .3 && Math.abs(A[j + 14]) < D + .3 ? force : 0;
    }
    /* flacons : ils sortent du plateau, se remplissent quand leur bille arrive, puis se ferment */
    rang.forEach((f, k) => {
      const la = lisse(2 + k * .02, 2.16 + k * .02, s) * (1 - lisse(3.02 + k * .015, 3.16 + k * .015, s)); if (s < 2.0 || s > 3.25) f.ouvre = 0; f.plein = fige ? (f.ouvre ? 1 : 0) : f.ouvre ? Math.min(1, f.plein + dt * .85) : 0;
      const e = EF * Math.max(.0001, la), ferme = lisse(.8, 1, f.plein); M.makeScale(e, e, e); M.setPosition(f.x, HB, f.z); vCorps.setMatrixAt(k, M); M.makeScale(e * ferme + .0001, e * ferme + .0001, e * ferme + .0001); M.setPosition(f.x, HB + (1 - ferme) * .5 + 1.38 * EF * (1 - ferme), f.z); vBouchon.setMatrixAt(k, M);
      for (let g = 0; g < GRAINS; g++) { const u = borne(f.plein * 1.5 * GRAINS / 10 - g * .13); if (u <= 0) continue; const chute = (1 - u) * (1 - u) * .7; ecrire(-1, f.x + grains[g][0], HB + grains[g][1] + chute, f.z + grains[g][2], .068 * Math.min(1, u * 5) * la + .0001, t.carmin); }
    });
    const sort = lisse(1.92, 2.08, s) * (1 - lisse(3.12, 3.28, s)); portoir.position.z = melange(D - .3, D + 1.12, sort); portoir.visible = vCorps.visible = vBouchon.visible = sort > .01;
    vCorps.instanceMatrix.needsUpdate = vBouchon.instanceMatrix.needsUpdate = true;
    [fines, lisses, taches].forEach((o) => { o.instanceMatrix.needsUpdate = o.instanceColor.needsUpdate = true; });
    /* cible et plaque */
    const la = lisse(.86, 1.08, s) * (1 - .0 * s); boite.visible = la > .01; for (let a = 0; a < 3; a++) bords[a] = fige ? monde(seuil[a], a) : vers(bords[a] || monde(seuil[a], a), monde(vue.seuils[a], a), 14, dt);
    const x0 = bords[0], y0 = bords[1], z0 = bords[2], x1 = D, y1 = SOL + COTE, z1 = D, e = .02 * la + .0001; boite.scale.set(Math.max(.01, x1 - x0), Math.max(.01, (y1 - y0) * la), Math.max(.01, z1 - z0)); boite.position.set((x0 + x1) / 2, y1 - (y1 - y0) * la / 2, (z0 + z1) / 2); const yb = y1 - (y1 - y0) * la;
    BX[0] = x0; BX[1] = x1; BY[0] = yb; BY[1] = y1; BZ[0] = z0; BZ[1] = z1; for (let i = 0; i < 12; i++) { const q = ARETES[i]; cadre.poser(i, BX[q[0]], BY[q[1]], BZ[q[2]], BX[q[3]], BY[q[4]], BZ[q[5]], e); } cadre.envoyer(); cadre.maille.visible = la > .01;
    const lp = lisse(.97, 1.03, s) * (1 - lisse(1.36, 1.42, s)); plaque.visible = lp > .01; plaque.scale.set(1, lp, 1); plaque.position.set(balai, SOL + (COTE + .3) / 2 * lp, 0);
    dresser(lisse(.62, 1, s));
  }

  /* caméra : elle tourne autour du volume et s'approche des flacons */
  const CLES = [[0, -.95, 13.8, .3, 1.75], [.5, -.72, 12.9, .3, 1.75], [1.02, -.5, 13.2, .34, 1.85], [1.5, .46, 12.9, .3, 1.9], [2.1, .26, 14.6, .28, 1.62], [2.5, .16, 14.2, .27, 1.56], [3.1, .5, 12.8, .34, 1.85], [3.5, .86, 12.9, .36, 1.85], [4, 1.1, 13.4, .4, 1.85]];
  const AXES = [vue.axes.x, vue.axes.y, vue.axes.z]; let tourne = 0, avantX = 0, repos = 9;
  function cadrer(dt) {
    let i = 0; while (i < CLES.length - 2 && s > CLES[i + 1][0]) i++; const a = CLES[i], b = CLES[i + 1], u = lisse(0, 1, (s - a[0]) / (b[0] - a[0])), v = (k) => melange(a[k], b[k], u);
    const dx = c.tour.x - avantX; avantX = c.tour.x; tourne -= dx * .8; repos = c.tour.saisi || Math.abs(c.tour.vx) > .1 ? 0 : repos + dt; if (repos > 1.6) tourne = vers(tourne, 0, 1.6, dt || 0);
    const az = v(1) + tourne, el = v(3) - c.tour.y * .4, etroit = c.largeur / c.hauteur < 1.2, d = v(2) * (etroit ? 1.2 : borne(1.8 / c.camera.aspect, 1, 1.35)), h = v(4) + (etroit ? .42 : 0); c.camera.position.set(Math.sin(az) * Math.cos(el) * d, h + Math.sin(el) * d, Math.cos(az) * Math.cos(el) * d); c.camera.lookAt(0, h, 0);
    const off = vue.decale() * c.largeur; if (off) c.camera.setViewOffset(c.largeur, c.hauteur, off, 0, c.largeur, c.hauteur); else c.camera.clearViewOffset(); c.camera.updateMatrixWorld();
    const la = lisse(.8, 1, s) * (1 - lisse(1.9, 2, s) * (1 - lisse(3.2, 3.35, s))); for (let i = 0; i < 3; i++) {
      const e = AXES[i]; if (!e) continue; if (i === 0) vec.set(0, SOL, D + .62); else if (i === 1) vec.set(-D - .2, SOL + COTE + .16, -D - .2); else vec.set(az > 0 ? D + .62 : -D - .62, SOL, 0); epingler(c, e, vec);
      /* jamais sur le compteur, en haut à gauche */
      e.style.opacity = i === 1 && (vec.x * .5 + .5) * c.largeur < 250 && (.5 - vec.y * .5) * c.hauteur < 140 ? 0 : la;
    }
    if (vue.coin) { epingler(c, vue.coin, vec.set(bords[0], bords[1], D)); const on = s > 1.12 && s < 1.98; vue.coin.classList.toggle('est-la', on); vue.coin.tabIndex = -1; }
  }

  function peindre() {
    const nuit = c.sombre; m.plateau.color.copy(t.papier).lerp(nuit ? t.blanc : t.grisClair, nuit ? .13 : .3); m.trait.color.copy(nuit ? t.blanc : t.grisClair).lerp(t.papier, nuit ? .72 : .1); m.nuit.color.copy(t.nuit); m.verre.color.copy(t.acier).lerp(t.blanc, nuit ? .2 : .1); m.plaque.color.copy(t.acier).lerp(t.blanc, .3); m.flacon.color.copy(t.acier).lerp(t.blanc, .6); sol.material.opacity = nuit ? .36 : .15;
  }
  /* la poignée du coin déplace la cible dans le plan de face : conductivité et résistance à la fois */
  vue.saisir = () => { const o = c.plan(D); vue.fixer(0, borne(o.x / COTE + .5, .2, .9)); vue.fixer(1, borne((o.y - SOL - .12) / (COTE - .12), .2, .9)); };
  vue.recalculer = () => { for (let a = 0; a < 3; a++) seuil[a] = vue.seuils[a]; trier(); vue.compter(s > 3.2 ? n2 : n1, N, s); if (c.calme) c.dessiner(); };
  peindre(); trier(); for (let a = 0; a < 3; a++) bords[a] = monde(seuil[a], a);
  return {
    theme: peindre,
    fixe() { s = 1.5; avancer(0, true); cadrer(0); vue.compter(n1, N, s); },
    image(dt) { s = vers(s, vue.lire(), 6, dt); vue.activer(); avancer(dt, false); cadrer(dt); vue.compter(s > 3.2 ? n2 : n1, N, s); }
  };
}

class Criblage {
  constructor(el) {
    this.el = el; const un = (q) => el.querySelector(q); this.boite = un('[data-cr-boite]'); this.etapes = Array.from(el.querySelectorAll('[data-espace-etape]')); this.nombre = un('[data-cr-n]'); this.total = un('[data-cr-total]'); this.coin = un('[data-cr-coin]'); this.large = matchMedia('(min-width: 900px)');
    this.axes = {}; ['x', 'y', 'z'].forEach((k) => { this.axes[k] = un(`[data-cr-axe="${k}"]`); }); this.curseurs = [0, 1, 2].map((i) => un(`[data-cr-min="${i}"]`)); this.seuils = this.curseurs.map((i) => (i ? +i.value : 60) / 100); this.actif = -1; this.vuN = -1;
    this.curseurs.forEach((i, a) => { if (!i) return; const suivre = () => { this.fixer(a, +i.value / 100, true); }; i.addEventListener('input', suivre); this.ecrire(a); });
    this.activer(); if (!calme()) addEventListener('scroll', () => { if (this.boite.dataset.etat3d !== 'pret') this.activer(); }, { passive: true });
    monter3D(this.boite, (c) => { const o = fabrique(c, this); if (this.coin) this.prise(c); return o; }, { champ: 30, distance: 11, ombres: 5.5, tournable: true, clavier: true });
  }
  prise() {
    const p = this.coin; if (this.pris) return; this.pris = true; let tenu = false;
    p.addEventListener('pointerdown', (e) => { if (e.button) return; tenu = true; try { p.setPointerCapture(e.pointerId); } catch (x) { /* pointeur déjà parti */ } p.classList.add('est-tenue'); e.preventDefault(); });
    p.addEventListener('pointermove', () => { if (tenu && this.saisir) requestAnimationFrame(() => this.saisir()); }); const fin = () => { tenu = false; p.classList.remove('est-tenue'); }; p.addEventListener('pointerup', fin); p.addEventListener('pointercancel', fin); p.addEventListener('lostpointercapture', fin);
  }
  fixer(a, v, duCurseur) { v = Math.round(v * 100) / 100; if (v === this.seuils[a]) return; this.seuils[a] = v; if (!duCurseur && this.curseurs[a]) this.curseurs[a].value = Math.round(v * 100); this.ecrire(a); if (this.recalculer) this.recalculer(); }
  ecrire(a) { const i = this.curseurs[a]; if (!i) return; i.style.setProperty('--p', ((+i.value - +i.min) / (+i.max - +i.min) * 100).toFixed(1) + '%'); const s = i.parentNode.querySelector('output'); if (s) s.textContent = i.value; }
  compter(n, total, s) { const debut = s < 1.1; if (debut) n = total; if (n !== this.vuN && this.nombre) { this.vuN = n; this.nombre.textContent = String(n); if (this.total) this.total.textContent = String(total); } this.el.classList.toggle('cr-avant', debut); }
  lire() { return lecture(this.etapes, this.large.matches ? .52 : .72); }
  decale() { return this.large.matches && !CAPTURE ? .185 : 0; }
  activer() { const i = calme() ? -1 : borne(Math.floor(this.lire()), 0, this.etapes.length - 1); if (i === this.actif) return; this.actif = i; this.etapes.forEach((e, k) => e.classList.toggle('est-actif', k === i)); }
}
document.querySelectorAll('[data-criblage]').forEach((el) => new Criblage(el));
