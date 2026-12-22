/* ==========================================================================
   Synboli, scènes en relief des pages société, de l'appel final et de la fenêtre de maquette (relief3d.js, module ES)
   --------------------------------------------------------------------------
   Une boîte par scène : <div data-relief="nom">contenu de secours</div>, montée par socle3d.js à l'approche de l'écran

     symbole    société, ouverture : le symbole sculpté, une chaîne de polymère passe dans ses deux canaux ; se tourne, revient de face
     jalons     société, chronologie : sept jalons enfilés sur une chaîne, la caméra la parcourt au défilement, au glisser, aux boutons
     rencontre  carrières : une boucle où les billes de la chimie deviennent les cubes de la donnée, puis redeviennent billes
     lieu       contact et société : le plan schématique existant, en plateau de matière que l'on incline
     rompue     404 : le nombre est écrit en billes, il manque une unité à l'anneau ; on la remet, la chaîne se referme et ramène à l'accueil
     relance    appel final (pied) : une chaîne suspendue que l'on pousse, que l'on tire, et qui revient
     ambiance   fenêtre de maquette : le symbole sous la lampe, la lumière suit le choix clair ou sombre

   Aucun texte visible n'est écrit ici : dates, repères et boutons sont dans le HTML, placés par les scènes quand il le faut
   Sans WebGL : le contenu de secours reste, les listes et les liens fonctionnent sans la scène
   ========================================================================== */
import { monter3D, borne, melange, lisse, vers, alea, calme, webgl } from './socle3d.js';

const doc = document, racine = doc.documentElement;
const TAU = Math.PI * 2;
const tous = (s, r) => Array.from((r || doc).querySelectorAll(s));
const petit = () => innerWidth < 700;

/* --- Outils de matière ---------------------------------------------------- */

/* Chapelet : n billes en une seule géométrie instanciée ; poser(i, x, y, z, rayon), teindre(i, couleur), envoyer() */
function chapelet(c, n, o = {}) {
  const { T } = c, g = o.geometrie || new T.SphereGeometry(1, o.l || 30, o.h || 20), m = o.matiere || c.matiere(0xffffff, o.rendu);
  const mesh = new T.InstancedMesh(g, m, n), M = new T.Matrix4(), blanc = new T.Color(1, 1, 1);
  mesh.castShadow = mesh.receiveShadow = !!o.ombres; mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  for (let i = 0; i < n; i++) { mesh.setMatrixAt(i, M.makeScale(0, 0, 0)); mesh.setColorAt(i, blanc); }
  if (o.ombres) doublure(c, mesh, o.ombre || new T.SphereGeometry(1, 8, 5), o.profondeur);
  return {
    mesh, n,
    poser(i, x, y, z, r) { const e = mesh.instanceMatrix.array, k = i * 16; e[k] = e[k + 5] = e[k + 10] = r; e[k + 1] = e[k + 2] = e[k + 4] = e[k + 6] = e[k + 8] = e[k + 9] = 0; e[k + 12] = x; e[k + 13] = y; e[k + 14] = z; e[k + 15] = 1; },
    matrice(i, mat) { mesh.setMatrixAt(i, mat); },
    teindre(i, couleur) { mesh.setColorAt(i, couleur); mesh.instanceColor.needsUpdate = true; },
    envoyer() { mesh.instanceMatrix.needsUpdate = true; }
  };
}

/* Doublure d'ombre : la forme fine n'est dessinée qu'à l'image, une forme grossière ne l'est que dans la carte d'ombre ; deux fois moins de triangles */
function doublure(c, mesh, geometrie, profondeur) {
  const { T } = c, m = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), d = mesh.isInstancedMesh ? new T.InstancedMesh(geometrie, m, mesh.count) : new T.Mesh(geometrie, m);
  if (mesh.isInstancedMesh) d.instanceMatrix = mesh.instanceMatrix;
  if (profondeur) d.customDepthMaterial = profondeur;
  const cacher = (o) => { if (o.isInstancedMesh) { o.userData.n = o.count; o.count = 0; } else o.geometry.setDrawRange(0, 0); }, rendre = (o) => { if (o.isInstancedMesh) o.count = o.userData.n; else o.geometry.setDrawRange(0, Infinity); };
  mesh.onBeforeShadow = () => cacher(mesh); mesh.onAfterShadow = () => rendre(mesh); d.onBeforeRender = () => cacher(d); d.onAfterRender = () => rendre(d);
  mesh.castShadow = false; d.castShadow = true; d.frustumCulled = false; d.renderOrder = -2; mesh.add(d); return d;
}

/* Sol qui ne montre que l'ombre portée */
function sol(c, y, force = .16, cote = 40) {
  const { T } = c, m = new T.ShadowMaterial({ opacity: force }), s = new T.Mesh(new T.PlaneGeometry(cote, cote), m);
  s.rotation.x = -Math.PI / 2; s.position.y = y; s.receiveShadow = true; s.renderOrder = -1; c.scene.add(s); return s;
}

/* Le symbole : un disque et deux canaux coudés, tenus par une distance signée, puis gonflés comme un galet
   Repère du dessin officiel (756 unités) ramené à un rayon de 1, y vers le haut */
const U = (x, y) => [(x - 378) / 378, (378 - y) / 378];
const CANAL = [U(232, 445), U(388.6, 178.6), U(735, -21.4)], CANAL2 = CANAL.map(([x, y]) => [-x, -y]), DEMI = 37.5 / 378;
function versTrait(px, py, l) {
  let d = 9;
  for (let i = 0; i < l.length - 1; i++) {
    const [ax, ay] = l[i], [bx, by] = l[i + 1], vx = bx - ax, vy = by - ay, t = borne(((px - ax) * vx + (py - ay) * vy) / (vx * vx + vy * vy));
    d = Math.min(d, Math.hypot(px - ax - vx * t, py - ay - vy * t));
  }
  return d;
}
const distSymbole = (x, y) => Math.min(1 - Math.hypot(x, y), versTrait(x, y, CANAL) - DEMI, versTrait(x, y, CANAL2) - DEMI);

function symbole(T, pas = 72, epais = .27, bord = .13) {
  const haut = (x, y) => { const d = distSymbole(x, y); if (d <= 0) return 0; const t = Math.min(d / bord, 1), r = Math.min(1, x * x + y * y); return epais * Math.sqrt(1 - (1 - t) * (1 - t)) * (.66 + .34 * Math.sqrt(1 - r * .92)); };
  const pos = [], nor = [], e = .004, n = pas, p = 2.04 / n, o = -1.02;
  const sommet = (x, y, limite) => {
    const d = distSymbole(x, y), z = limite ? 0 : haut(x, y);
    let nx, ny, nz;
    if (limite || d < .006) { nx = distSymbole(x - e, y) - distSymbole(x + e, y); ny = distSymbole(x, y - e) - distSymbole(x, y + e); nz = 0.0001; }
    else { nx = (haut(x - e, y) - haut(x + e, y)) / (2 * e); ny = (haut(x, y - e) - haut(x, y + e)) / (2 * e); nz = 1; }
    const l = Math.hypot(nx, ny, nz) || 1; return [x, y, z, nx / l, ny / l, nz / l];
  };
  /* point du contour sur une arête de la grille, affiné par bissection */
  const coupe = (a, b) => { let [x0, y0] = a, [x1, y1] = b, s0 = distSymbole(x0, y0) > 0; for (let k = 0; k < 9; k++) { const mx = (x0 + x1) / 2, my = (y0 + y1) / 2; if (distSymbole(mx, my) > 0 === s0) { x0 = mx; y0 = my; } else { x1 = mx; y1 = my; } } return sommet((x0 + x1) / 2, (y0 + y1) / 2, true); };
  const tri = (a, b, c2) => {
    [a, b, c2].forEach((v) => { pos.push(v[0], v[1], v[2]); nor.push(v[3], v[4], v[5]); });
    [a, c2, b].forEach((v) => { pos.push(v[0], v[1], -v[2]); nor.push(v[3], v[4], -v[5]); });
  };
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const q = [[o + i * p, o + j * p], [o + (i + 1) * p, o + j * p], [o + (i + 1) * p, o + (j + 1) * p], [o + i * p, o + (j + 1) * p]], dedans = q.map(([x, y]) => distSymbole(x, y) > 0);
    if (!dedans.some(Boolean)) continue;
    const poly = [];
    for (let k = 0; k < 4; k++) { const s = (k + 1) % 4; if (dedans[k]) poly.push(sommet(q[k][0], q[k][1])); if (dedans[k] !== dedans[s]) poly.push(coupe(q[k], q[s])); }
    for (let k = 1; k < poly.length - 1; k++) tri(poly[0], poly[k], poly[k + 1]);
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); return g;
}

/* Chaîne qui traverse le symbole : elle entre par le canal du haut, passe derrière la barre, ressort par le canal du bas */
function filSymbole(T, ampleur = 1) {
  const a = ([x, y], z) => new T.Vector3(x, y, z);
  const [e1, c1] = CANAL, [e2, c2] = CANAL2, v = (p, q, t) => [melange(p[0], q[0], t), melange(p[1], q[1], t)];
  return new T.CatmullRomCurve3([
    new T.Vector3(3.6 * ampleur, .5, -2.6), new T.Vector3(2.5, 1.35, -1.5), new T.Vector3(1.35, 1.2, -.35), a(v(c1, CANAL[2], .5), .06), a(v(c1, CANAL[2], .16), .12), a(v(c1, e1, .3), .13), a(v(c1, e1, .74), .05),
    new T.Vector3(e1[0] + .1, e1[1] - .02, -.42), new T.Vector3(0, 0, -.5), new T.Vector3(e2[0] - .1, e2[1] + .02, -.42),
    a(v(c2, e2, .74), -.02), a(v(c2, e2, .3), .1), a(v(c2, CANAL2[2], .16), .16), a(v(c2, CANAL2[2], .5), .3),
    new T.Vector3(-1.5, -1.12, .8), new T.Vector3(-2.35, -.72, 1.5), new T.Vector3(-3.4 * ampleur, -.75, 1.9)
  ], false, 'centripetal');
}
const SUITE = ['nuit', 'sable', 'nuit', 'cuivre', 'nuit', 'blanc', 'nuit', 'carmin', 'nuit', 'sable', 'nuit', 'vert', 'nuit', 'blanc'];

/* --- 1. Le symbole -------------------------------------------------------- */

function sceneSymbole(c, o = {}) {
  const { T, scene, camera } = c, g = new T.Group(), leger = c.tactile || petit();
  const corps = new T.Mesh(symbole(T, o.pas || (leger ? 58 : 88)), c.matiere(c.teintes.acier)); corps.receiveShadow = true; doublure(c, corps, symbole(T, 30));
  const fil = filSymbole(T, o.ampleur || 1); fil.arcLengthDivisions = 400;
  const L = fil.getLength(), P = new T.Vector3(), N = 2 * Math.round(L / .272), billes = chapelet(c, N, { ombres: true, l: leger ? 16 : 22, h: leger ? 11 : 15 });
  g.add(corps, billes.mesh); scene.add(g);
  const plan = sol(c, -1.42, c.sombre ? .5 : .15);
  let avance = 0, elan = 0, entree = c.calme ? 1 : 0;
  const teindre = () => { for (let i = 0; i < N; i++) billes.teindre(i, c.teintes[SUITE[i % SUITE.length]]); corps.material.color.copy(c.teintes.acier); plan.material.opacity = c.sombre ? .5 : .15; };
  /* billes de deux tailles qui se touchent : petites entre deux grosses, à l'étroit dans les canaux */
  const rayon = (i) => (i % 2 ? .078 : .05), PAS = L / N;
  function enfiler() {
    for (let i = 0; i < N; i++) {
      const s = (((i + avance) % N) + N) % N, u = s / N; fil.getPointAt(borne(u), P);
      const bout = lisse(0, .06, u) * lisse(1, .93, u) * lisse(0, 1, entree * 2.4 - u * 1.4), ample = 1 + .9 * lisse(.72, .95, u) + .7 * lisse(.2, .04, u);
      billes.poser(i, P.x, P.y, P.z, rayon(i) * ample * bout * (PAS / .13));
    }
    billes.envoyer();
  }
  teindre(); enfiler();
  return {
    g, corps, billes,
    image(dt, t) {
      entree = Math.min(1, entree + dt * .8);
      const q = c.tour;
      if (!q.saisi) { const face = Math.round(q.x / TAU) * TAU; q.vx += (face - q.x) * 2.6 * dt; }
      elan = vers(elan, borne(Math.abs(q.vx), 0, 6), 3, dt); avance = (avance + dt * (.55 + elan * 1.1)) % (N * SUITE.length);
      const e = 1 - Math.pow(1 - entree, 4);
      g.rotation.y = q.x + Math.sin(t * .42) * .2 - .32 + c.pointeur.x * .16 - (1 - e) * 1.5; g.rotation.x = q.y - c.pointeur.y * .1 + .06; g.position.y = Math.sin(t * .7) * .025;
      enfiler();
    },
    fixe() { entree = 1; g.rotation.set(.06, -.38, 0); enfiler(); },
    theme: teindre,
    taille(l, h) {
      const k = l / h; camera.position.z = k > 1 ? (o.recul || 6.4) : 6.4 / Math.max(.62, k); camera.position.y = .55; camera.lookAt(0, -.06, 0);
      if (o.decale && l >= 900) camera.setViewOffset(l, h, -l * o.decale, l < 1200 ? -h * .05 : 0, l, h); else camera.clearViewOffset();
    }
  };
}

/* --- 2. Les jalons -------------------------------------------------------- */

/* Profils tournés : fiole, liquide, demi bille */
function tour(T, points, n = 40) { return new T.LatheGeometry(points.map(([x, y]) => new T.Vector2(x, y)), n); }
const FIOLE = [[0, -.62], [.46, -.62], [.53, -.58], [.545, -.5], [.52, -.42], [.17, .22], [.15, .3], [.15, .6], [.19, .64], [.19, .67], [.15, .67]];
const FOND = [[0, -.59], [.44, -.59], [.505, -.55], [.515, -.5], [.49, -.42], [.345, -.12], [.33, -.1], [0, -.1]];
function fiole(c, liquide, n = 40) {
  const { T } = c, g = new T.Group(), v = new T.Mesh(tour(T, FIOLE, n), c.matiere(c.teintes.acier, { verre: true, opacite: .3 })), l = new T.Mesh(tour(T, FOND, n), c.matiere(liquide));
  v.renderOrder = 2; l.castShadow = true; g.add(l, v); return Object.assign(g, { verre: v, liquide: l });
}
/* amas compact : les n points d'un empilement hexagonal les plus proches du centre, au rayon de bille donné */
function amas(n, r) {
  const l = []; for (let k = -4; k <= 4; k++) for (let j = -5; j <= 5; j++) for (let i = -5; i <= 5; i++) {
    const x = (i + (j & 1 ? .5 : 0) + (k & 1 ? .5 : 0) - .18) * 2 * r, z = (j + (k & 1 ? 1 / 3 : 0) - .1) * Math.sqrt(3) * r, y = k * Math.sqrt(8 / 3) * r; l.push([x, y, z, x * x + y * y + z * z]); }
  return l.sort((a, b) => a[3] - b[3]).slice(0, n);
}

/* Le dessin dit le fait de chaque jalon : le symbole pour la création, une bille parmi trente cinq défis, deux moitiés pour deux fonds, une fiole
   pour le laboratoire, une bille parmi cent, cinq échantillons, soixante cinq billes dont une douzaine déjà là */
function sceneJalons(c) {
  const { T, scene, camera, boite, teintes: t } = c, section = boite.closest('[data-voyage]'), etroit = () => c.largeur < 760;
  const items = tous('[data-jalon]', section), NB = 7, LIENS = 9, leger = c.tactile || petit();
  const P = (i, v = new T.Vector3()) => v.set(i * 3.7, Math.sin(i * 1.9 + .6) * .28, -i * 1.35);
  const total = LIENS * NB + 4 + 35 + 100 + 65, PRES = LIENS * NB + 39;
  /* les liens et le premier défi passent près de l'œil ; les foules de cent et de soixante cinq se contentent de moins de facettes */
  const proches = chapelet(c, PRES, { ombres: true, l: leger ? 14 : 20, h: leger ? 10 : 14 }), foule = chapelet(c, total - PRES, { ombres: true, l: leger ? 9 : 14, h: leger ? 6 : 10 });
  const billes = { poser(i, x, y, z, r) { if (i < PRES) proches.poser(i, x, y, z, r); else foule.poser(i - PRES, x, y, z, r); }, teindre(i, k) { if (i < PRES) proches.teindre(i, k); else foule.teindre(i - PRES, k); }, envoyer() { proches.envoyer(); foule.envoyer(); } };
  scene.add(proches.mesh, foule.mesh);
  const plan = sol(c, -1.55, .15, 90), cibleCle = c.cle.target; scene.add(cibleCle);

  /* objets pleins */
  const socles = Array.from({ length: NB }, (_, i) => { const g = new T.Group(); P(i, g.position); scene.add(g); return g; });
  const marque = new T.Mesh(symbole(T, leger ? 44 : 60), c.matiere(t.acier)); marque.scale.setScalar(.86); doublure(c, marque, symbole(T, 24)); socles[0].add(marque);
  const demiG = tour(T, [[0, 0], [.74, 0], [.78, .03], ...Array.from({ length: 14 }, (_, k) => { const a = (k + 1) / 14 * Math.PI / 2; return [Math.cos(a) * .79, .04 + Math.sin(a) * .76]; })].map(([x, y]) => [Math.max(0, x), y]), 48);
  const demi = [new T.Mesh(demiG, c.matiere(t.vert)), new T.Mesh(demiG, c.matiere(t.sable))]; demi.forEach((m, k) => { m.castShadow = m.receiveShadow = true; m.rotation.z = k ? Math.PI / 2 : -Math.PI / 2; }); socles[2].add(...demi);
  const labo = fiole(c, t.acier); labo.scale.setScalar(1.28); labo.position.y = -.08; socles[3].add(labo);
  /* cinq échantillons : verre, poudre, bouchon */
  const flacon = tour(T, [[0, -.5], [.17, -.5], [.19, -.47], [.19, .28], [.12, .36], [.12, .42]], 40), poudre = tour(T, [[0, -.47], [.155, -.47], [.165, -.45], [.165, -.02], [0, .02]], 40), bouchon = new T.CylinderGeometry(.135, .135, .16, 24);
  const lots = [new T.InstancedMesh(poudre, c.matiere(0xffffff), 5), new T.InstancedMesh(bouchon, c.matiere(t.nuit), 5), new T.InstancedMesh(flacon, c.matiere(t.acier, { verre: true, opacite: .24 }), 5)];
  lots[2].renderOrder = 2; lots.forEach((m, k) => { m.castShadow = k < 2; m.frustumCulled = false; socles[5].add(m); });
  const bulle = new T.Mesh(new T.SphereGeometry(1.02, 40, 28), c.matiere(t.acier, { verre: true, opacite: .16 })); bulle.renderOrder = 2; socles[6].add(bulle);

  /* billes : liens, puis amas des jalons 1, 4 et 6 */
  const a35 = amas(35, .2), a65 = amas(65, .165), mur = Array.from({ length: 100 }, (_, i) => [(i % 10 - 4.5) * .158, (Math.floor(i / 10) - 4.5) * .158, 0]);
  a35.sort((a, b) => (b[2] + b[1] * .5) - (a[2] + a[1] * .5)); a65.sort((a, b) => a[1] - b[1]);
  const ELU = 43, debut35 = LIENS * NB + 4, debut100 = debut35 + 35, debut65 = debut100 + 100;
  const lien = []; { const A = new T.Vector3(), B = new T.Vector3(), rBout = [.9, .8, .84, .56, .84, .62, 1.02];
    for (let i = 0; i < NB; i++) { P(i, A); P(i + 1, B); const r0 = rBout[i], r1 = i < NB - 1 ? rBout[i + 1] : .4; for (let k = 0; k < (i === NB - 1 ? 0 : LIENS); k++) { const L = B.x - A.x, x0 = A.x + r0 + .12, x1 = B.x - r1 - .12, u = (k + .5) / LIENS, x = melange(x0, x1, u); lien.push([x, melange(A.y, B.y, u) - Math.sin(u * Math.PI) * .52, melange(A.z, B.z, (x - A.x) / L), k % 2 ? .1 : .145]); } }
    P(0, A); for (let k = 0; k < 12; k++) lien.push([A.x - 1.02 - k * .27, A.y - Math.sin(Math.min(1, k / 7) * Math.PI / 2) * .5, A.z + k * .1, k % 2 ? .1 : .145]); }

  function teindre() {
    const alterne = [t.nuit, t.acier, t.nuit, t.sable, t.nuit, t.grisClair];
    lien.forEach((_, i) => billes.teindre(i, alterne[i % 6]));
    for (let i = 0; i < 35; i++) billes.teindre(debut35 + i, i === 2 ? t.cuivre : t.grisClair);
    for (let i = 0; i < 100; i++) billes.teindre(debut100 + i, i === ELU ? t.carmin : t.acier);
    for (let i = 0; i < 65; i++) billes.teindre(debut65 + i, i < 12 ? t.carmin : t.grisClair);
    [t.acier, t.cuivre, t.vert, t.sable, t.carmin].forEach((k, i) => lots[0].setColorAt(i, k)); lots[0].instanceColor.needsUpdate = true;
    marque.material.color.copy(t.acier); demi[0].material.color.copy(t.vert); demi[1].material.color.copy(t.sable); labo.liquide.material.color.copy(t.acier); lots[1].material.color.copy(t.nuit);
    plan.material.opacity = c.sombre ? .5 : .14;
  }
  const V = new T.Vector3(), W = new T.Vector3(), H = new T.Vector3(0, .52, 0), M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), S = new T.Vector3(1, 1, 1);
  const eveil = Array(NB).fill(0);
  function tourner(d, liste, i0, r, angle, inclin, echelle, tri) {
    const ca = Math.cos(angle), sa = Math.sin(angle), ci = Math.cos(inclin), si = Math.sin(inclin);
    liste.forEach(([x, y, z], i) => { const X = x * ca + z * sa, Z = z * ca - x * sa, Y = y * ci - Z * si, Z2 = Z * ci + y * si, g = tri ? tri(i) : 1; billes.poser(i0 + i, d.x + X * echelle * g, d.y + Y * echelle * g, d.z + Z2 * echelle * g, r * echelle); });
  }

  /* où l'on est : au défilement sur grand écran, à la main ailleurs */
  let main = 0, pos = 0, vit = 0, dernierIndex = -1, saisie = null;
  const surDefilement = () => section.classList.contains('voyage--colle');
  const course = () => { const z = section.querySelector('[data-voyage-course]'), r = z.getBoundingClientRect(); return { haut: r.top + scrollY, long: Math.max(1, r.height - innerHeight) }; };
  const cible = () => { if (!surDefilement()) return main; const { haut, long } = course(), x = borne((scrollY - haut) / long) * (NB - 1), f = Math.floor(x); return f + lisse(.14, .86, x - f); };
  function aller(i, sec) {
    i = borne(i, 0, NB - 1);
    if (!surDefilement()) { main = Math.round(i); if (c.calme) { pos = main; c.dessiner(); } return; }
    const { haut, long } = course(), y = haut + long * i / (NB - 1), Mv = window.SynboliMotion;
    if (Mv && Mv.defilerVers) Mv.defilerVers(y, { immediat: sec, duree: 1.1, force: true }); else scrollTo({ top: y, behavior: sec ? 'auto' : 'smooth' });
  }
  /* une bille et une date par jalon, reprises du HTML, le long de la ligne de temps */
  const calque = section.querySelector('[data-voyage-reperes]'), puces = items.map((el, i) => {
    const b = doc.createElement('button'), d = el.querySelector('time').textContent; b.type = 'button'; b.className = 'voyage__puce'; b.textContent = d; b.setAttribute('aria-label', d + ', ' + el.querySelector('h3').textContent);
    b.addEventListener('click', () => aller(i)); calque.appendChild(b); return b; });
  const boutons = tous('[data-soc-sens]', section), surBouton = (e) => { if (!section.classList.contains('est-voyage')) return; e.stopImmediatePropagation(); aller(Math.round(cible()) + Number(e.currentTarget.dataset.socSens)); };
  boutons.forEach((b) => b.addEventListener('click', surBouton, true));
  const barre = section.querySelector('[data-soc-progression]');
  function marquer(i) {
    if (i === dernierIndex) return; dernierIndex = i;
    items.forEach((el, k) => { el.classList.toggle('est-actif', k === i); el.classList.toggle('est-passe', k < i); });
    puces.forEach((b, k) => { b.classList.toggle('est-actif', k === i); b.classList.toggle('est-passe', k < i); if (k === i) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); });
    boutons.forEach((b) => { b.disabled = Number(b.dataset.socSens) < 0 ? i === 0 : i === NB - 1; });
  }
  const pointe = (e) => {
    if (e.type === 'pointerdown') { if (e.button || e.target.closest('button,a')) return; saisie = { x: e.clientX, d: cible(), id: e.pointerId, v: 0, t: e.timeStamp, bouge: false }; return; }
    if (!saisie) return;
    if (e.type === 'pointermove') { const dx = e.clientX - saisie.x; if (!saisie.bouge && Math.abs(dx) < 6) return; if (!saisie.bouge) { saisie.bouge = true; boite.classList.add('est-saisi'); try { boite.setPointerCapture(saisie.id); } catch (x) { /* rien */ } }
      const n = saisie.d - dx / (etroit() ? 210 : 420); saisie.v = n - (saisie.n ?? n); saisie.n = n; if (surDefilement()) aller(n, true); else main = borne(n, -.3, NB - .7); return; }
    if (saisie.bouge) { boite.classList.remove('est-saisi'); const n = saisie.n + borne(saisie.v * 9, -.6, .6), but = e.type === 'pointercancel' ? saisie.d : n; aller(Math.round(but)); }
    saisie = null;
  };
  ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'].forEach((n) => (n === 'pointerdown' || n === 'pointermove' ? boite : window).addEventListener(n, pointe));

  function placer(temps) {
    const s = pos, i = Math.floor(s), f = s - i; P(i, V); P(Math.min(i + 1, NB), W); V.lerp(W, f);
    const e = etroit(), dx = e ? 0 : -1.02 * (c.largeur / c.hauteur) / 1.6, dist = e ? 6.4 / Math.max(.8, Math.min(1.25, c.largeur / c.hauteur)) : 7.1 * Math.max(1, 1.52 / (c.largeur / c.hauteur));
    camera.position.set(V.x + dx - .55 + c.pointeur.x * .22, V.y * .5 + 1.02 + c.pointeur.y * .14, V.z + dist); camera.lookAt(V.x + dx, V.y * .5 + (e ? .05 : -.02), V.z);
    c.cle.position.set(V.x - 3.5, 7, V.z + 5.5); cibleCle.position.set(V.x + .6, 0, V.z - .4);
    lien.forEach(([x, y, z, r], k) => billes.poser(k, x, y + Math.sin(temps * 1.1 + k * .55) * .02, z, r));
    for (let k = lien.length; k < debut35; k++) billes.poser(k, 0, 0, 0, 0);
    for (let k = 0; k < NB; k++) {
      const pres = borne(1 - Math.abs(s - k) * 1.15); eveil[k] = pres * pres * (3 - 2 * pres);
      const h = eveil[k], d = P(k, W), ech = .8 + .24 * h; d.y += Math.sin(temps * .9 + k) * .03; socles[k].position.copy(d); socles[k].scale.setScalar(ech);
      if (k === 1) tourner(d, a35, debut35, .2, temps * .16 + (1 - h) * 1.4, .25, ech, (q) => (q === 2 ? 1 + h * .34 : 1));
      if (k === 4) tourner(d, mur, debut100, .078, -.42 + Math.sin(temps * .3) * .16, .1, ech * 1.06, null);
      if (k === 6) tourner(d, a65, debut65, .165, temps * .12, .2, ech * .98, null);
    }
    const o = eveil[4]; { const [x, y] = mur[ELU], an = -.42 + Math.sin(temps * .3) * .16, d = P(4, W), k = (.8 + .24 * o) * 1.06; billes.poser(debut100 + ELU, d.x + x * Math.cos(an) * k + Math.sin(an) * .42 * o, d.y + Math.sin(temps * .9 + 4) * .03 + y * k, d.z - x * Math.sin(an) * k + Math.cos(an) * .42 * o, .078 * k * (1 + .7 * o)); }
    billes.envoyer();
    marque.rotation.y = Math.sin(temps * .5) * .3 - .3 + (1 - eveil[0]) * 1.2;
    const ecart = .34 - .325 * eveil[2]; demi[0].position.x = ecart; demi[1].position.x = -ecart; socles[2].rotation.set(.25, -.5 + Math.sin(temps * .4) * .15, .16);
    labo.rotation.z = Math.sin(temps * .7) * .05; labo.liquide.rotation.z = -Math.sin(temps * .7) * .03;
    for (let k = 0; k < 5; k++) { const a = (k - 2) * .44, u = eveil[5]; E.set(0, 0, (k - 2) * -.06 * u); M.compose(V.set(a * (.92 + .1 * u), Math.abs(k - 2) * -.03 + u * .06 * Math.sin(temps * 1.3 + k * .9), -Math.abs(k - 2) * .14), Q.setFromEuler(E), S.setScalar(1.12)); lots[0].setMatrixAt(k, M); M.compose(W.copy(V).add(H), Q, S); lots[1].setMatrixAt(k, M); M.compose(V, Q, S); lots[2].setMatrixAt(k, M); }
    lots.forEach((m) => { m.instanceMatrix.needsUpdate = true; });
  }
  const reperer = () => { if (barre) barre.style.transform = `scaleX(${borne(pos / (NB - 1)).toFixed(4)})`; };
  teindre(); pos = cible(); marquer(Math.round(borne(pos, 0, NB - 1))); placer(0);
  return {
    image(dt, tt) { const but = cible(), raide = saisie && saisie.bouge ? 16 : 7.5; vit = 0; pos = vers(pos, but, raide, dt); placer(tt); reperer(); marquer(Math.round(borne(pos, 0, NB - 1))); },
    fixe() { pos = section.classList.contains('voyage--colle') ? pos : main; placer(1.2); reperer(); marquer(Math.round(pos)); },
    theme: teindre,
    detruire() { ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'].forEach((n) => (n === 'pointerdown' || n === 'pointermove' ? boite : window).removeEventListener(n, pointe)); boutons.forEach((b) => b.removeEventListener('click', surBouton, true)); puces.forEach((b) => b.remove()); }
  };
}

/* --- Outils communs aux scènes suivantes ----------------------------------- */

/* Unités qui passent de la bille au cube : la forme se calcule dans la matière, une valeur de 0 à 1 par unité */
function metamorphes(c, n) {
  const { T } = c, f = c.tactile || petit() ? 6 : 9, g = new T.BoxGeometry(2, 2, 2, f, f, f), forme = new T.InstancedBufferAttribute(new Float32Array(n), 1), m = c.matiere(0xffffff), d = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }), bas = new T.BoxGeometry(2, 2, 2, 3, 3, 3);
  forme.setUsage(T.DynamicDrawUsage); g.setAttribute('forme', forme); bas.setAttribute('forme', forme);
  const tete = 'attribute float forme;\nvec3 galbe(vec3 p, out vec3 nm) { vec3 d = normalize(p), a = abs(d) + 1e-4; float e = mix(2., 7., forme); vec3 q = pow(a, vec3(e)); float r = pow(q.x + q.y + q.z, -1. / e); nm = normalize(sign(d) * pow(a * r, vec3(e - 1.))); return d * r * mix(1., .84, forme); }\n';
  m.onBeforeCompile = (x) => { x.vertexShader = tete + x.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal; vec3 galbee = galbe(position, objectNormal);').replace('#include <begin_vertex>', 'vec3 transformed = galbee;'); };
  d.onBeforeCompile = (x) => { x.vertexShader = tete + x.vertexShader.replace('#include <begin_vertex>', 'vec3 nm; vec3 transformed = galbe(position, nm);'); };
  const ch = chapelet(c, n, { geometrie: g, matiere: m, ombres: true, ombre: bas, profondeur: d });
  return Object.assign(ch, { former(i, v) { forme.array[i] = v; }, formes() { forme.needsUpdate = true; } });
}

/* Étiquettes HTML tenues par un point de la scène : [data-repere="nom"] dans la figure */
function reperes(c, points) {
  const hote = c.boite.closest('figure, [data-scene]') || c.boite, V = new c.T.Vector3(), l = Object.keys(points).map((k) => ({ el: hote.querySelector(`[data-repere="${k}"]`), p: points[k] })).filter((x) => x.el);
  /* une étiquette ne sort jamais de sa scène : sa demi largeur est mesurée une fois par taille, quand la scène a posé ses styles */
  let mesuree = 0;
  return (groupe) => {
    if (mesuree !== c.largeur) { if (c.boite.dataset.etat3d === 'pret') mesuree = c.largeur; l.forEach((x) => { x.demi = x.el.offsetWidth / 2 + 2; }); }
    c.camera.updateMatrixWorld(); if (groupe) groupe.updateMatrixWorld();
    l.forEach(({ el, p, demi }) => { V.copy(p); if (groupe) V.applyMatrix4(groupe.matrixWorld); V.project(c.camera); el.style.transform = `translate(${borne((V.x * .5 + .5) * c.largeur, demi, c.largeur - demi).toFixed(1)}px, ${((.5 - V.y * .5) * c.hauteur).toFixed(1)}px) translate(-50%, -50%)`; el.style.opacity = 1; });
  };
}

/* Point visé sur un plan horizontal ou de face, sans allocation */
function viseur(c) {
  const { T } = c, r = new T.Raycaster(), v = new T.Vector2(), o = new T.Vector3();
  return (axe, valeur) => { r.setFromCamera(v.set(c.pointeur.brutX, c.pointeur.brutY), c.camera); const k = (valeur - r.ray.origin[axe]) / r.ray.direction[axe]; return o.copy(r.ray.direction).multiplyScalar(k).add(r.ray.origin); };
}

/* Rappel de face : le tour lancé à la main s'éteint, l'objet se représente de lui même */
function rappel(q, dt, force = 2.6) { if (!q.saisi) q.vx += (Math.round(q.x / TAU) * TAU - q.x) * force * dt; }

/* --- 3. La rencontre : chimie et IA dans la même boucle -------------------- */

function sceneRencontre(c) {
  const { T, scene, camera, teintes: t } = c, g = new T.Group(), leger = c.tactile || petit(); scene.add(g);
  const R = 3.3, trace = (a, v) => v.set(R * Math.cos(a), .3 * Math.sin(a), 1.42 * Math.sin(2 * a)), V = new T.Vector3(), W = new T.Vector3();
  /* table des longueurs : les unités gardent leur écart dans les virages */
  const M = 720, table = new Float32Array(M + 1); { trace(0, V); for (let i = 1; i <= M; i++) { trace(i / M * TAU, W); table[i] = table[i - 1] + W.distanceTo(V); V.copy(W); } }
  const L = table[M], N = 2 * Math.round(L / .66), RES = 27, unites = metamorphes(c, N + RES);
  const angle = (s) => { s = ((s % L) + L) % L; let a = 0, b = M; while (b - a > 1) { const m = (a + b) >> 1; if (table[m] <= s) a = m; else b = m; } return (a + (s - table[a]) / (table[b] - table[a])) / M * TAU; };
  g.add(unites.mesh);
  const verre = fiole(c, t.cuivre, leger ? 32 : 48); verre.scale.setScalar(1.24); verre.position.set(-2.12, .02, 0); g.add(verre);
  const plan = sol(c, -.9, .15), vise = viseur(c), cadre = reperes(c, { chimie: new T.Vector3(-2.3, -.86, 1.62), ia: new T.Vector3(2.3, -.86, 1.62) });
  const suite = ['cuivre', 'acier', 'sable', 'carmin', 'acier', 'vert', 'blanc', 'acier'];
  const ox = new Float32Array(N), oz = new Float32Array(N), oy = new Float32Array(N), vx = new Float32Array(N), vz = new Float32Array(N), vy = new Float32Array(N), choix = new Float32Array(RES);
  let avance = 0, entree = c.calme ? 1 : 0, elue = 13, attente = 0, allure = .5;
  const Q = new T.Quaternion(), H = new T.Vector3(0, 1, 0), S = new T.Vector3(), P = new T.Vector3(), Mt = new T.Matrix4(), K = new T.Color(), inv = new T.Matrix4();
  function teindre() { for (let i = 0; i < N; i++) unites.teindre(i, i % 2 ? t.nuit : t[suite[(i / 2) % suite.length | 0]]); plan.material.opacity = c.sombre ? .5 : .14; }
  function poser(dt, temps) {
    let px = 99, pz = 99; if (c.pointeur.dedans && dt) { g.updateMatrixWorld(); const h = vise('y', 0); inv.copy(g.matrixWorld).invert(); h.applyMatrix4(inv); px = h.x; pz = h.z; }
    let proche = 9, teinteFiole = 0;
    for (let i = 0; i < N; i++) {
      const a = angle(i * L / N + avance); trace(a, V); trace(a + .01, W);
      if (dt) { const dx = V.x + ox[i] - px, dz = V.z + oz[i] - pz, d2 = dx * dx + dz * dz; if (d2 < .8) { const f = (1 - d2 / .8) * 26 * dt / (Math.sqrt(d2) + .15); vx[i] += dx * f; vz[i] += dz * f; vy[i] += f * .5; }
        vx[i] += (-ox[i] * 70 - vx[i] * 9) * dt; vz[i] += (-oz[i] * 70 - vz[i] * 9) * dt; vy[i] += (-oy[i] * 70 - vy[i] * 9) * dt; ox[i] += vx[i] * dt; oz[i] += vz[i] * dt; oy[i] += vy[i] * dt; }
      const f = lisse(-.5, .5, V.x), nait = lisse(0, 1, entree * 2 - i / N), r = (i % 2 ? .125 : .215) * (1 - .08 * f) * nait;
      Q.setFromAxisAngle(H, Math.atan2(-(W.z - V.z), W.x - V.x) * f); Mt.compose(P.set(V.x + ox[i], V.y + oy[i], V.z + oz[i]), Q, S.setScalar(r)); unites.matrice(i, Mt); unites.former(i, f);
      if (!(i % 2) && suite[(i / 2) % suite.length | 0] !== 'blanc') { const e = Math.abs(a - Math.PI); if (e < proche) { proche = e; teinteFiole = i; } }
    }
    verre.liquide.material.color.lerp(t[suite[(teinteFiole / 2) % suite.length | 0]], c.calme ? 1 : 1 - Math.exp(-1.6 * dt));
    /* le modèle : un réseau de cubes, une case retenue après l'autre */
    attente -= dt; if (attente <= 0) { attente = 1.5; elue = (elue * 7 + 5) % RES; }
    for (let i = 0; i < RES; i++) {
      choix[i] = c.calme ? (i === elue ? 1 : 0) : vers(choix[i], i === elue ? 1 : 0, 5, dt); const x = i % 3 - 1, y = (i / 3 | 0) % 3 - 1, z = (i / 9 | 0) - 1, k = .375 + .02 * Math.sin(temps * 1.2), e = 1 + choix[i] * .55 * (x || y || z ? 1 : 0);
      Q.setFromAxisAngle(H, .5 + temps * .22); P.set(x * k * e, y * k * e, z * k * e).applyQuaternion(Q); P.x += 2.12; P.y += .02; Mt.compose(P, Q, S.setScalar((.165 + .045 * choix[i]) * lisse(.2, 1, entree))); unites.matrice(N + i, Mt); unites.former(N + i, 1);
      unites.teindre(N + i, K.copy((x + y + z) % 2 ? t.acier : t.grisClair).lerp(t.carmin, choix[i]));
    }
    unites.envoyer(); unites.formes();
  }
  teindre(); poser(0, 0);
  return {
    image(dt, tt) {
      entree = Math.min(1, entree + dt * .7); const q = c.tour; rappel(q, dt); allure = vers(allure, .5 + Math.min(3, Math.abs(q.vx) * .8), 3, dt); avance = (avance + allure * dt) % (L * 8);
      g.rotation.y = q.x + Math.sin(tt * .3) * .1 + c.pointeur.x * .1; g.rotation.x = q.y * .5; verre.rotation.y = tt * .2; verre.position.y = .02 + Math.sin(tt * .9) * .03; poser(dt, tt); cadre(g);
    },
    fixe() { entree = 1; g.rotation.set(0, 0, 0); poser(0, 0); cadre(g); },
    theme: teindre,
    taille(l, h) { const k = l / h, d = 6.9 * Math.max(1, 2.1 / k); camera.position.set(0, d * .42, d * .9); camera.lookAt(0, -.06, 0); }
  };
}

/* --- 4. Le lieu : le plan schématique, en plateau de matière --------------- */

function barre(T, l, h, p, r) {
  const s = new T.Shape(), x = l / 2 - r, y = p / 2 - r; s.absarc(x, y, r, 0, Math.PI / 2); s.absarc(-x, y, r, Math.PI / 2, Math.PI); s.absarc(-x, -y, r, Math.PI, Math.PI * 1.5); s.absarc(x, -y, r, Math.PI * 1.5, TAU);
  const b = Math.min(.05, h * .3), g = new T.ExtrudeGeometry(s, { depth: h - 2 * b, bevelSize: b, bevelThickness: b, bevelSegments: 5, curveSegments: 14 }); g.rotateX(-Math.PI / 2); g.translate(0, b - h, 0); return g;
}
function sceneLieu(c) {
  const { T, scene, camera, teintes: t } = c, rose = c.boite.dataset.vue === 'rose', g = new T.Group(), P = (x, y, h = 0) => new T.Vector3((x - 320) / 100, h, (y - 240) / 100); scene.add(g);
  const mats = {}, m = (k, r) => mats[k] || (mats[k] = c.matiere(t[k], r)), piece = (geo, k, x = 0, y = 0, z = 0) => { const o = new T.Mesh(geo, m(k)); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const signe = new T.Mesh(symbole(T, 44), m('acier')); doublure(c, signe, symbole(T, 20)); g.add(signe);
  const site = rose ? new T.Vector3(0, 0, 0) : P(226, 238), leves = [], cibles = {}; let billes, trace;
  if (rose) {
    /* rose des distances : trois terrasses, trente six graduations, le cap vers Bordeaux */
    piece(tour(T, [[0, -.26], [2.44, -.26], [2.5, -.2], [2.5, -.06], [2.44, 0], [0, 0]], 96), 'blanc');
    piece(tour(T, [[0, 0], [1.7, 0], [1.7, .05], [1.66, .09], [0, .09]], 96), 'grisClair'); piece(tour(T, [[0, .09], [.92, .09], [.92, .14], [.88, .18], [0, .18]], 72), 'blanc');
    const G = new T.BoxGeometry(1, 1, 1), grad = new T.InstancedMesh(G, m('nuit'), 36), M = new T.Matrix4(), Q = new T.Quaternion(), H = new T.Vector3(0, 1, 0), S = new T.Vector3(), V = new T.Vector3();
    for (let i = 0; i < 36; i++) { const a = i / 36 * TAU, fort = i % 9 === 0, l = fort ? .34 : i % 3 === 0 ? .22 : .12; Q.setFromAxisAngle(H, -a); M.compose(V.set(Math.cos(a) * (2.38 - l / 2), .012, Math.sin(a) * (2.38 - l / 2)), Q, S.set(l, .03, fort ? .05 : .03)); grad.setMatrixAt(i, M); } grad.castShadow = true; g.add(grad);
    trace = new T.CatmullRomCurve3([new T.Vector3(.36, .24, 0), new T.Vector3(.9, .24, 0), new T.Vector3(1.3, .14, 0), new T.Vector3(1.72, .12, 0), new T.Vector3(2.2, .06, 0)]);
    leves.push(piece(new T.SphereGeometry(.15, 32, 20), 'nuit', 2.3, .15, 0)); site.y = .18;
    Object.assign(cibles, { nord: new T.Vector3(0, .05, -2.86), bordeaux: new T.Vector3(2.3, .72, 0), synboli: new T.Vector3(0, 2.14, 0) });
  } else {
    piece(barre(T, 6.3, .3, 3.7, .26), 'sable');
    const eau = [[599, 414], [588, 388], [586, 350], [594, 310], [590, 265], [572, 236], [557, 200], [558, 160], [576, 118], [592, 82], [599, 66]].map(([x, y]) => P(x, y)), fl = piece(new T.TubeGeometry(new T.CatmullRomCurve3(eau), 90, .17, 14), 'acier'); fl.scale.y = .3; [eau[0], eau[eau.length - 1]].forEach((q) => { const b = piece(new T.SphereGeometry(.17, 24, 16), 'acier', q.x, 0, q.z); b.scale.y = .3; });
    const dome = (r, h) => tour(T, [[0, 0], [r, 0], [r, h - .05], [r - .05, h], [0, h]], 64);
    let p = P(498, 236); leves.push(piece(dome(.72, .2), 'blanc', p.x, 0, p.z), piece(new T.SphereGeometry(.2, 32, 20), 'nuit', p.x, .37, p.z));
    p = P(304, 262); leves.push(piece(dome(.42, .13), 'blanc', p.x, 0, p.z), piece(new T.SphereGeometry(.13, 28, 18), 'nuit', p.x, .24, p.z));
    p = P(132, 196); [[1.24, -24], [.92, 48]].forEach(([l, a], i) => { const b = piece(barre(T, l, .09, .15, .07), 'nuit', p.x, .09 + i * .012, p.z); b.rotation.y = -a / 180 * Math.PI; leves.push(b); });
    trace = new T.CatmullRomCurve3([P(168, 228, .05), P(222, 240, .05), P(262, 254, .06), P(300, 262, .19), P(360, 264, .07), P(420, 253, .08), P(462, 243, .27)]);
    Object.assign(cibles, { synboli: P(226, 238, 1.98), bordeaux: P(476, 338, .05), merignac: P(304, 326, .05), aeroport: P(104, 286, .05), garonne: P(520, 400, .05), nord: P(320, 34, .05) });
  }
  const NB = rose ? 11 : 21; billes = chapelet(c, NB, { ombres: true, l: 16, h: 12 }); g.add(billes.mesh);
  const pied = piece(tour(T, [[0, 0], [.16, 0], [.18, .03], [.16, .06], [.045, .08], [.04, .42], [0, .42]], 32), 'carmin', site.x, site.y, site.z);
  const plan = sol(c, rose ? -.55 : -.6, .15), cadre = reperes(c, cibles), V = new T.Vector3(); let entree = c.calme ? 1 : 0;
  const teindre = () => { Object.keys(mats).forEach((k) => mats[k].color.copy(t[k])); if (c.sombre) { if (mats.sable) mats.sable.color.copy(t.acier).multiplyScalar(.3); mats.blanc.color.copy(t.acier).multiplyScalar(rose ? .42 : .62); if (mats.grisClair) mats.grisClair.color.copy(t.acier).multiplyScalar(.72); } for (let i = 0; i < NB; i++) billes.teindre(i, i % 2 ? t.nuit : t.acier); plan.material.opacity = c.sombre ? .5 : .15; };
  function poser(tt) {
    leves.forEach((o, i) => { o.scale.setScalar(Math.max(.001, lisse(0, 1, entree * 2 - i * .12))); });
    const s = lisse(0, 1, entree * 1.6), saut = .06 * Math.abs(Math.sin(tt * 1.1)); signe.scale.setScalar(.56 * s + .001); signe.position.set(site.x, site.y + 1.02 + saut, site.z); signe.rotation.y = Math.sin(tt * .6) * .5 - .1; pied.scale.setScalar(s + .001);
    for (let i = 0; i < NB; i++) { const u = (i + .5) / NB; trace.getPointAt(u, V); const onde = Math.max(0, 1 - Math.abs(((tt * .35) % 1.5) - u) * 9); billes.poser(i, V.x, V.y + onde * .09, V.z, (i % 2 ? .045 : .07) * lisse(0, 1, entree * 2.4 - u)); } billes.envoyer();
  }
  teindre(); poser(0);
  return {
    image(dt, tt) { entree = Math.min(1, entree + dt * .8); const q = c.tour; rappel(q, dt, 3); g.rotation.y = q.x + (rose ? .5 : 0) + c.pointeur.x * .12 + Math.sin(tt * .25) * .05; g.rotation.x = q.y * .6 - c.pointeur.y * .05; poser(tt); cadre(g); },
    fixe() { entree = 1; g.rotation.set(0, rose ? .5 : -.08, 0); poser(.4); cadre(g); },
    theme: teindre,
    taille(l, h) { const k = l / h, d = (rose ? 10.4 : 9.1) * Math.max(1, (rose ? 1 : 1.6) / k); camera.position.set(0, d * .64, d * .77); camera.lookAt(0, rose ? .2 : .25, rose ? .02 : .1); }
  };
}

/* --- 5. Rompue : 404 en billes, il manque une unité à l'anneau -------------- */

function sceneRompue(c) {
  const { T, scene, camera, boite, teintes: t } = c, hote = boite.closest('[data-scene]') || boite, prise = hote.querySelector('[data-bille]'), SOL = -1.72, PAS = .322;
  const pts = [], suit = (l, x0) => { for (let i = 0; i < l.length - 1; i++) { const [ax, ay] = l[i], [bx, by] = l[i + 1], n = Math.round(Math.hypot(bx - ax, by - ay) / PAS); for (let s = i ? 1 : 0; s <= n; s++) { const x = x0 + ax + (bx - ax) * s / n, y = ay + (by - ay) * s / n; if (!pts.some((q) => Math.hypot(q.x - x, q.y - y) < PAS * .7)) pts.push({ x, y }); } } };
  const quatre = [[.42, 1.42], [-.96, -.42], [.94, -.42]], barreDe = [[.42, 1.42], [.42, -1.46]];
  [-2.62, 2.5].forEach((x) => { suit(quatre, x); suit(barreDe, x); });
  const Z = 24, rx = 1, ry = 1.42, trou = 5; { const T0 = 400, l = [0]; for (let i = 1; i <= T0; i++) l.push(l[i - 1] + Math.hypot(rx * (Math.cos(i / T0 * TAU) - Math.cos((i - 1) / T0 * TAU)), ry * (Math.sin(i / T0 * TAU) - Math.sin((i - 1) / T0 * TAU)))); for (let k = 0; k < Z; k++) { const s = l[T0] * k / Z; let i = 0; while (l[i + 1] < s) i++; const a = i / T0 * TAU; pts.push({ x: rx * Math.cos(a), y: ry * Math.sin(a), anneau: k }); } }
  const N = pts.length, ix = pts.findIndex((p) => p.anneau === trou), place = pts[ix], billes = chapelet(c, N, { ombres: true, l: 22, h: 15 }), g = new T.Group(); g.add(billes.mesh); scene.add(g);
  const plan = sol(c, SOL, .15), vise = viseur(c), V = new T.Vector3(), rnd = alea(7);
  const e = pts.map((p, i) => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: i === ix ? .235 : p.anneau !== undefined ? (p.anneau % 2 ? .19 : .125) : (i % 2 ? .125 : .19), d: rnd() }));
  /* aux croisements des traits, la bille la plus récente cède la place */
  for (let i = 0; i < N; i++) for (let j = 0; j < i; j++) if (i !== ix && j !== ix) { const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y); if (d < e[i].r + e[j].r - .012) e[i].r = Math.max(.1, d - e[j].r); }
  const libre = { x: 1.55, y: SOL + .235, z: 1.15, vx: 0, vy: 0, vz: 0, tenue: false, prise: false, u: 0 }, repos = { x: 1.55, z: 1.15 };
  let onde = -1, entree = c.calme ? 1 : 0, depart = null;
  const suite = ['nuit', 'sable', 'nuit', 'acier', 'nuit', 'cuivre', 'nuit', 'blanc', 'nuit', 'vert', 'nuit', 'acier'];
  const teindre = () => { pts.forEach((p, i) => billes.teindre(i, i === ix ? t.carmin : e[i].r < .15 ? t.nuit : t[suite[(i * 2 + 1) % 12]])); plan.material.opacity = c.sombre ? .5 : .15; };
  function raccorder() {
    if (libre.prise) return; libre.prise = true; libre.tenue = false; onde = 0; hote.dataset.reliee = 'oui'; { const mot = hote.querySelector('[data-rompue-message]'); if (mot) mot.hidden = false; } if (prise) prise.classList.remove('est-saisie');
    const lien = hote.dataset.retour; if (lien) setTimeout(() => { const a = doc.createElement('a'); a.href = lien; doc.body.appendChild(a); a.click(); a.remove(); }, c.calme ? 700 : 1900);
    if (c.calme) c.dessiner();
  }
  const ev = [];
  if (prise) {
    const ecoute = (n, f) => { prise.addEventListener(n, f); ev.push([prise, n, f]); }; let bouge = false;
    const situer = (x) => { const r = boite.getBoundingClientRect(); c.pointeur.brutX = (x.clientX - r.left) / r.width * 2 - 1; c.pointeur.brutY = 1 - (x.clientY - r.top) / r.height * 2; };
    ecoute('pointerdown', (x) => { if (libre.prise || x.button) return; situer(x); c.pointeur.dedans = true; libre.tenue = true; bouge = false; depart = [x.clientX, x.clientY]; prise.classList.add('est-saisie'); prise.setPointerCapture(x.pointerId); });
    ecoute('pointermove', (x) => { if (!libre.tenue) return; situer(x); if (Math.hypot(x.clientX - depart[0], x.clientY - depart[1]) > 8) bouge = true; });
    ecoute('pointerup', () => { if (!libre.tenue) return; libre.tenue = false; prise.classList.remove('est-saisie'); if (Math.hypot(libre.x - place.x, libre.y - place.y) < .75) raccorder(); });
    ecoute('pointercancel', () => { libre.tenue = false; prise.classList.remove('est-saisie'); });
    ecoute('click', (x) => { if (bouge) { x.preventDefault(); bouge = false; return; } raccorder(); });
  }
  function poser(dt, tt) {
    const A = libre;
    if (dt) {
      /* pas fixes : le ressort de la main est raide, il doit rester stable quand les images sont rares */
      for (let k = Math.ceil(dt * 90), pas = dt / k; k > 0; k--) {
        if (A.prise) { A.vx += ((place.x - A.x) * 120 - A.vx * 15) * pas; A.vy += ((place.y - A.y) * 120 - A.vy * 15) * pas; A.vz += (-A.z * 120 - A.vz * 15) * pas; }
        else if (A.tenue) { const h = vise('z', .35); const bx = h.x, by = Math.max(SOL + .235, h.y), pres = lisse(.8, .2, Math.hypot(bx - place.x, by - place.y)); A.vx += ((melange(bx, place.x, pres) - A.x) * 420 - A.vx * 34) * pas; A.vy += ((melange(by, place.y, pres) - A.y) * 420 - A.vy * 34) * pas; A.vz += ((.35 * (1 - pres) - A.z) * 200 - A.vz * 24) * pas; if (pres > .97) raccorder(); }
        else { A.vy -= 14 * pas; if (A.y <= SOL + .235 && A.vy < 0) { A.y = SOL + .235; A.vy *= -.45; if (Math.abs(A.vy) < .5) A.vy = 0; } A.vx += ((repos.x - A.x) * 6 - A.vx * 2.4) * pas; A.vz += ((repos.z - A.z) * 6 - A.vz * 2.4) * pas; }
        A.x += A.vx * pas; A.y += A.vy * pas; A.z += A.vz * pas;
      }
      if (onde >= 0) onde += dt;
    } else if (A.prise) { A.x = place.x; A.y = place.y; A.z = 0; }
    const main = c.pointeur.dedans && !A.tenue && dt ? vise('z', 0) : null, hx = main ? main.x : 99, hy = main ? main.y : 99;
    for (let i = 0; i < N; i++) {
      if (i === ix) { billes.poser(i, A.x, A.y, A.z, e[i].r * lisse(.5, 1, entree)); continue; }
      const p = pts[i], q = e[i];
      if (dt) {
        const dx = p.x + q.x - hx, dy = p.y + q.y - hy, d2 = dx * dx + dy * dy; if (d2 < .5) { const f = (1 - d2 / .5) * 30 * dt; q.vx += dx * f * 1.5; q.vy += dy * f * 1.5; q.vz -= f; }
        if (onde >= 0) { const d = Math.hypot(p.x - place.x, p.y - place.y), k = onde * 5.2 - d; if (k > 0 && k < .5) { q.vz += 34 * dt; q.vy += 12 * dt; } }
        /* tant que l'anneau est ouvert, ses deux bouts cherchent l'unité qui manque */
        if (p.anneau !== undefined && !A.prise) { const w = Math.abs(p.anneau - trou), h = w === 1 ? 1 : w === 2 ? .5 : 0; if (h) { q.vx += (Math.sin(tt * 1.7 + w * p.anneau) * .5 + (A.x - p.x) * .16) * h * dt * 9; q.vy += (Math.cos(tt * 1.3 + p.anneau) * .5 + (A.y - p.y) * .1) * h * dt * 9; } }
        q.vx += (-q.x * 62 - q.vx * 7.5) * dt; q.vy += (-q.y * 62 - q.vy * 7.5) * dt; q.vz += (-q.z * 62 - q.vz * 7.5) * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
      }
      const n = lisse(0, 1, entree * 2.2 - q.d), chute = (1 - n) * 2.2; billes.poser(i, p.x + q.x, p.y + q.y + chute, q.z, q.r * n);
    }
    billes.envoyer();
    if (prise) { g.updateMatrixWorld(); camera.updateMatrixWorld(); V.set(A.x, A.y, A.z).applyMatrix4(g.matrixWorld).project(camera); prise.style.transform = `translate(${((V.x * .5 + .5) * c.largeur).toFixed(1)}px, ${((.5 - V.y * .5) * c.hauteur).toFixed(1)}px) translate(-50%, -50%)`; }
  }
  teindre(); poser(0, 0);
  return {
    image(dt, tt) { entree = Math.min(1, entree + dt * .75); g.rotation.y = libre.tenue ? vers(g.rotation.y, 0, 8, dt) : vers(g.rotation.y, c.pointeur.x * .2 + Math.sin(tt * .4) * .05, 3, dt); poser(dt, tt); },
    fixe() { entree = 1; g.rotation.y = 0; poser(0, 0); },
    theme: teindre,
    taille(l, h) { const k = l / h, d = 9.4 * Math.max(1, 1.56 / k); camera.position.set(0, .7, d); camera.lookAt(0, -.16, 0); },
    detruire() { ev.forEach(([n, x, f]) => n.removeEventListener(x, f)); }
  };
}

/* --- 6. La relance : une chaîne suspendue sous l'appel final ---------------- */

function sceneRelance(c) {
  const { T, scene, camera, boite, teintes: t } = c, leger = c.tactile || petit(), MAX = 71; let N = MAX; const billes = chapelet(c, MAX, { ombres: true, l: leger ? 16 : 22, h: leger ? 11 : 15 }); scene.add(billes.mesh);
  const suite = ['sable', 'acier', 'cuivre', 'blanc', 'carmin', 'acier', 'vert', 'sable', 'blanc'], tailles = [.36, .27, .42, .3, .34, .46, .28, .38, .31];
  const [x, y, z, ax, ay, az, r] = Array.from({ length: 7 }, () => new Float32Array(MAX)), HAUT = 1.5, FLECHE = 2.5;
  for (let i = 0; i < MAX; i++) r[i] = i % 2 ? .19 : tailles[(i / 2) % 9 | 0];
  let L = 0, demi = 0, tenue = -1, poids = 0; const vise = viseur(c);
  const plan = sol(c, -2.25, .13, 60);
  /* longueur juste assez grande pour la flèche voulue, puis départ en chaînette entre deux attaches hors cadre */
  function tendre() {
    const but = 2 * demi * (1 + 8 / 3 * (FLECHE / 2 / demi) ** 2); L = 0; N = 1; while (N < MAX && (L < but || !(N % 2))) { L += r[N] + r[N - 1]; N++; }
    let s = 0; for (let i = 0; i < N; i++) { if (i) s += r[i] + r[i - 1]; const u = s / L * 2 - 1; x[i] = ax[i] = u * demi; y[i] = ay[i] = HAUT - (1 - u * u) * FLECHE; z[i] = az[i] = 0; }
  }
  const pas = 1 / 90; let reste = 0;
  function avancer(tt) {
    const h = c.pointeur.dedans ? vise('z', 0) : null, hx = h ? h.x : 99, hy = h ? h.y : 99, pousse = c.pointeur.dedans ? Math.min(3, Math.hypot(c.pointeur.vx, c.pointeur.vy)) : 0;
    for (let i = 1; i < N - 1; i++) {
      const vx = (x[i] - ax[i]) * .992, vy = (y[i] - ay[i]) * .992, vz = (z[i] - az[i]) * .985; ax[i] = x[i]; ay[i] = y[i]; az[i] = z[i];
      x[i] += vx + Math.sin(tt * .55 + i * .13) * .000028; y[i] += vy - 7.5 * pas * pas; z[i] += vz - z[i] * .0011 + Math.sin(tt * .8 + i * .22) * .00005;
      if (tenue < 0 && pousse > .05) { const dx = x[i] - hx, dy = y[i] - hy, d2 = dx * dx + dy * dy; if (d2 < 1) { const f = (1 - d2) * pousse * .0042; x[i] += dx * f; y[i] += dy * f * 1.4; z[i] -= f * .9; } }
    }
    if (tenue >= 0 && h) { poids = Math.min(1, poids + .06); x[tenue] = melange(x[tenue], hx, .3 * poids); y[tenue] = melange(y[tenue], Math.max(-2, hy), .3 * poids); }
    for (let k = 0; k < 14; k++) for (let i = 1; i < N; i++) {
      const l = r[i] + r[i - 1], dx = x[i] - x[i - 1], dy = y[i] - y[i - 1], dz = z[i] - z[i - 1], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-4, e = (d - l) / d, a = i - 1 === 0 || i - 1 === tenue ? 0 : 1, b = i === N - 1 || i === tenue ? 0 : 1, s = a + b || 1;
      x[i - 1] += dx * e * a / s; y[i - 1] += dy * e * a / s; z[i - 1] += dz * e * a / s; x[i] -= dx * e * b / s; y[i] -= dy * e * b / s; z[i] -= dz * e * b / s;
    }
    for (let i = 1; i < N - 1; i++) if (y[i] < -2.25 + r[i]) y[i] = -2.25 + r[i];
  }
  const dessiner = () => { for (let i = 0; i < MAX; i++) billes.poser(i, x[i], y[i], z[i], i < N ? r[i] : 0); billes.envoyer(); };
  const teindre = () => { for (let i = 0; i < MAX; i++) billes.teindre(i, i % 2 ? t.nuit : t[suite[(i / 2) % 9 | 0]]); plan.material.opacity = c.sombre ? .45 : .13; };
  const prendre = (e) => { if (e.button || e.target.closest('a,button')) return; const h = vise('z', 0); let m = .75, k = -1; for (let i = 1; i < N - 1; i++) { const d = Math.hypot(x[i] - h.x, y[i] - h.y) - r[i]; if (d < m) { m = d; k = i; } } if (k < 0) return; tenue = k; poids = 0; boite.classList.add('est-saisi'); },
    lacher = () => { tenue = -1; boite.classList.remove('est-saisi'); };
  boite.addEventListener('pointerdown', prendre); addEventListener('pointerup', lacher); addEventListener('pointercancel', lacher);
  teindre();
  return {
    image(dt, tt) { reste = Math.min(.05, reste + dt); while (reste >= pas) { reste -= pas; avancer(tt); } camera.position.x = c.pointeur.x * .8; camera.lookAt(0, -.35, 0); dessiner(); },
    fixe() { dessiner(); },
    theme: teindre,
    taille(l, h) { const k = l / h; camera.position.set(0, 1.2, 22); camera.lookAt(0, -.35, 0); const large = Math.tan(camera.fov * Math.PI / 360) * 22 * k; const d = Math.min(large + .8, 13); if (Math.abs(d - demi) > .02) { demi = d; tendre(); for (let i = 0; i < 160; i++) avancer(0); for (let i = 0; i < N; i++) { ax[i] = x[i]; ay[i] = y[i]; az[i] = z[i]; } } dessiner(); },
    detruire() { boite.removeEventListener('pointerdown', prendre); removeEventListener('pointerup', lacher); removeEventListener('pointercancel', lacher); }
  };
}

/* --- 7. L'ambiance : la lampe change de côté avec le thème ------------------ */

function sceneAmbiance(c) {
  const s = sceneSymbole(c, { pas: 56, ampleur: 1.7, recul: 5.4 }), image = s.image, theme = s.theme; let angle = c.sombre ? 1 : 0, elan = 0;
  const lampe = () => { const a = melange(-.62, .95, angle); c.cle.position.set(Math.sin(a) * 7.4, melange(6.6, 4.2, angle), Math.cos(a) * 6.4); };
  lampe();
  return { ...s, image(dt, tt) { const but = c.sombre ? 1 : 0; elan += ((but - angle) * 46 - elan * 9) * dt; angle += elan * dt; lampe(); image(dt, tt); }, theme() { theme(); if (c.calme) { angle = c.sombre ? 1 : 0; lampe(); } else c.tour.vx += c.sombre ? 5.4 : -5.4; } };
}

/* --- Montage -------------------------------------------------------------- */

const SCENES = {
  symbole: [(c) => sceneSymbole(c, { ampleur: 1.75, decale: .285, recul: 7.3 }), { champ: 30, distance: 6.4, ombres: 3.2, tournable: true, clavier: true }],
  jalons: [sceneJalons, { champ: 32, distance: 7, ombres: 6.5, marge: 1.2 }],
  rencontre: [sceneRencontre, { champ: 30, distance: 9, ombres: 4.6, tournable: true, clavier: true }],
  lieu: [sceneLieu, { champ: 30, distance: 9, ombres: 4.6, tournable: true, clavier: true }],
  rompue: [sceneRompue, { champ: 30, distance: 9.4, ombres: 5.2 }],
  relance: [sceneRelance, { champ: 12, distance: 22, ombres: 9 }],
  ambiance: [sceneAmbiance, { champ: 30, distance: 5.4, ombres: 3.2, tournable: true }]
};
export { sceneSymbole, chapelet, symbole, SCENES };

/* La chronologie change de mise en page avant tout calcul de défilement : tenue à l'écran sur ordinateur, à la main ailleurs */
const rafraichir = () => { const M = window.SynboliMotion; if (M && M.rafraichir) M.rafraichir(); };
tous('[data-voyage]').forEach((v) => {
  if (!webgl() || racine.classList.contains('edition')) return;
  const large = matchMedia('(min-width: 900px) and (min-height: 560px)'), poser = () => { v.classList.add('est-voyage'); v.classList.toggle('voyage--colle', large.matches && !calme()); rafraichir(); };
  large.addEventListener('change', poser); poser();
});

tous('[data-relief]').forEach((b) => {
  const s = SCENES[b.dataset.relief]; if (!s) return; monter3D(b, s[0], s[1]);
  const v = b.closest('[data-voyage]'); if (v) new MutationObserver(() => { if (b.dataset.etat3d === 'repli') { v.classList.remove('est-voyage', 'voyage--colle'); rafraichir(); } }).observe(b, { attributes: true, attributeFilter: ['data-etat3d'] });
});
