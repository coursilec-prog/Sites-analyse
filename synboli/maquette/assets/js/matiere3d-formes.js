/* ==========================================================================
   Synboli, les objets de la matière (matiere3d-formes.js, module ES)
   --------------------------------------------------------------------------
   Chaque forme est une fonction (s, k, { solides }) : s sème des billes, k fabrique des volumes, elle rend
     { billes, parts, pose, ouvert, repos, vitrine, parties, anime(X, e), libre, poussee }
   pose et ouvert : cadrage fermé et ouvert { x, y, z (inclinaisons), l, h (demi tailles), sol, oy }
   anime(X, e) : place des billes et des volumes à chaque image ; e.o ouverture, e.t temps, e.f usages
   Unités : un objet tient dans une hauteur de 4, y vers le haut, l'angle 0 regarde le lecteur
   ========================================================================== */
import { borne, melange, lisse, alea } from './socle3d.js';
const PI = Math.PI, TAU = PI * 2, sin = Math.sin, cos = Math.cos;

export function outils(c) {
  const T = c.T, mats = [], cache = new Map(), jeter = [];
  let enCours = '';
  const k = {
    T, mats, c,
    /* matière d'un volume : teinte de la charte, suit le thème, pâlit quand une autre partie est en avant */
    mat(t, r = {}, g) {
      const cle = [enCours, t, g, JSON.stringify(r)].join('/'); if (cache.has(cle)) return cache.get(cle);
      const [t1, mel, q] = Array.isArray(t) ? t : [t], m = c.matiere(0xffffff, r);
      if (r.brillant) { m.roughness = .22; m.clearcoat = 1; m.clearcoatRoughness = .08; }
      if (r.grain) { m.bumpMap = grain(T, jeter); m.bumpScale = r.grain; m.map = m.bumpMap2 || null; }
      if (r.double) m.side = T.DoubleSide;
      if (r.ajoute) Object.assign(m, r.ajoute);
      mats.push({ m, t: t1, mel, q, g, f: enCours }); cache.set(cle, m); return m;
    },
    nommer(n) { enCours = n; },
    mesh(g, m, x = 0, y = 0, z = 0) { const o = new T.Mesh(g, m); o.position.set(x, y, z); return o; },
    groupe(...l) { const g = new T.Group(); l.flat().forEach((x) => x && g.add(x)); return g; },
    /* révolution d'un profil [rayon, hauteur, congé] ; fermé : la coque a une épaisseur ; arc : fenêtre découpée, tranches comprises */
    tour(profil, { seg = 72, de = 0, arc = TAU, ferme = false } = {}) {
      const pts = conge(T, profil, ferme); if (ferme) pts.push(pts[0].clone());
      return new T.LatheGeometry(pts, Math.max(3, Math.round(seg * arc / TAU)), de, arc);
    },
    tranche(profil, phi, sens = 1) {
      const pts = conge(T, profil, true), g = new T.ShapeGeometry(new T.Shape(pts)); g.rotateY(phi - PI / 2);
      if (sens < 0) { const i = g.index.array; for (let n = 0; n < i.length; n += 3) { const q = i[n]; i[n] = i[n + 1]; i[n + 1] = q; } const no = g.attributes.normal; for (let n = 0; n < no.array.length; n++) no.array[n] *= -1; }
      return g;
    },
    boite(l, h, p, r = .05, s = 1) {
      const n = s * 2 + 1, g = new T.BoxGeometry(1, 1, 1, n, n, n), a = g.attributes.position, no = g.attributes.normal, d = .5 / n, v = new T.Vector3();
      for (let i = 0; i < a.count; i++) {
        const x = a.getX(i), y = a.getY(i), z = a.getZ(i);
        v.set(x - Math.sign(x) * d, y - Math.sign(y) * d, z - Math.sign(z) * d).normalize();
        a.setXYZ(i, (l / 2 - r) * Math.sign(x) + v.x * r, (h / 2 - r) * Math.sign(y) + v.y * r, (p / 2 - r) * Math.sign(z) + v.z * r); no.setXYZ(i, v.x, v.y, v.z);
      }
      return g;
    },
    /* répétition : une géométrie, des matrices posées par poser(i, objet) */
    serie(g, m, n, poser) { const o = new T.InstancedMesh(g, m, n), f = new T.Object3D(); for (let i = 0; i < n; i++) { f.position.set(0, 0, 0); f.rotation.set(0, 0, 0); f.scale.setScalar(1); poser(i, f); f.updateMatrix(); o.setMatrixAt(i, f.matrix); } o.frustumCulled = false; return o; },
    semis: (e) => new Semis(e)
  };
  return k;
}

/* profil adouci : chaque sommet [r, y, congé] devient un petit arc */
function conge(T, l, ferme) {
  const n = l.length, pts = [];
  l.forEach((p, i) => {
    const a = l[(i - 1 + n) % n], b = l[(i + 1) % n], q = p[2] || 0;
    if (!q || (!ferme && (i === 0 || i === n - 1))) { pts.push(new T.Vector2(p[0], p[1])); return; }
    const u = [a[0] - p[0], a[1] - p[1]], v = [b[0] - p[0], b[1] - p[1]], lu = Math.hypot(...u), lv = Math.hypot(...v), k = Math.min(q, lu * .49, lv * .49), pas = q > .25 ? 10 : q > .1 ? 6 : 3;
    for (let s = 0; s <= pas; s++) {
      const t = s / pas, x0 = p[0] + u[0] / lu * k, y0 = p[1] + u[1] / lu * k, x2 = p[0] + v[0] / lv * k, y2 = p[1] + v[1] / lv * k, w = Math.SQRT1_2, d = (1 - t) * (1 - t) + 2 * w * t * (1 - t) + t * t;
      pts.push(new T.Vector2(((1 - t) * (1 - t) * x0 + 2 * w * t * (1 - t) * p[0] + t * t * x2) / d, ((1 - t) * (1 - t) * y0 + 2 * w * t * (1 - t) * p[1] + t * t * y2) / d));
    }
  });
  return pts;
}

/* grain du béton : pores fins, tirés au sort une fois */
let GRAIN = null;
function grain(T) {
  if (GRAIN) return GRAIN;
  const n = 256, t = document.createElement('canvas'); t.width = t.height = n; const x = t.getContext('2d'), r = alea(5); x.fillStyle = '#9a9a9a'; x.fillRect(0, 0, n, n);
  for (let i = 0; i < 2600; i++) { const v = 120 + r() * 70 | 0; x.fillStyle = `rgba(${v},${v},${v},.5)`; x.beginPath(); x.arc(r() * n, r() * n, r() * 2.4, 0, 7); x.fill(); }
  for (let i = 0; i < 90; i++) { x.fillStyle = 'rgba(30,30,30,.75)'; x.beginPath(); x.arc(r() * n, r() * n, .6 + r() * 2.2, 0, 7); x.fill(); }
  GRAIN = new T.CanvasTexture(t); GRAIN.wrapS = GRAIN.wrapT = T.RepeatWrapping; return GRAIN;
}

/* Semis : positions, normales, rayons, teintes, groupes ; e est l'écart entre deux billes */
class Semis {
  constructor(e) { this.e = e; this.p = []; this.no = []; this.r = []; this.t = []; this.g = []; this.w = []; this.oc = []; this.r01 = alea(77); }
  bille(x, y, z, q = {}) {
    this.p.push(x, y, z); const n = q.n || ZERO; this.no.push(n[0], n[1], n[2]); this.r.push(q.r || this.e * .52); this.t.push(q.t || 'acier'); this.g.push(q.g || ''); this.w.push(q.n ? q.w ?? 1 : 0); this.oc.push(q.oc ?? 1); return this.r.length - 1;
  }
  /* cylindre en quinconce ; sauf(phi, y) retire des billes ; teinte peut dépendre de la place */
  tube(r, y0, y1, q = {}) {
    const e = q.e || this.e, rangs = Math.max(1, Math.round((y1 - y0) / (e * .87))), n = Math.max(3, Math.round(TAU * r / e)), sg = q.dedans ? -1 : 1;
    for (let i = 0; i <= rangs; i++) for (let j = 0; j < n; j++) {
      const f = (j + (i % 2) * .5) / n * TAU, y = melange(y0, y1, i / rangs); if (q.sauf && q.sauf(((f + PI) % TAU) - PI, y)) continue;
      this.bille(sin(f) * r, y, cos(f) * r, { ...q, r: e * .52, t: typeof q.t === 'function' ? q.t(i, j, f, y) : q.t, n: [sin(f) * sg, 0, cos(f) * sg] });
    }
  }
  /* sphère ou ellipsoïde, spirale régulière */
  sphere(x, y, z, a, b, q = {}) {
    const e = q.e || this.e, n = Math.round(4 * PI * Math.pow((Math.pow(a * a, 1.6) + 2 * Math.pow(a * b, 1.6)) / 3, 1 / 1.6) / (e * e * .866));
    for (let i = 0; i < n; i++) { const v = 1 - (i + .5) / n * 2, h = Math.sqrt(1 - v * v), f = i * 2.39996323; const nx = sin(f) * h, nz = cos(f) * h; if (q.sauf && q.sauf(nx, v, nz)) continue; this.bille(x + nx * a, y + v * b, z + nz * a, { ...q, r: e * .54, t: typeof q.t === 'function' ? q.t(nx, v, nz) : q.t, n: [nx, v, nz] }); }
  }
  /* empilement compact dans un volume : dedans(x, y, z) rend faux ou une description de bille */
  volume(x0, x1, y0, y1, z0, z1, dedans, e = this.e, jeu = .12) {
    const dy = e * .8165, dz = e * .866, r = this.r01; let i = 0;
    for (let y = y0 + e / 2; y <= y1; y += dy, i++) { let j = 0; for (let z = z0 + e / 2 + (i % 2) * dz / 3; z <= z1; z += dz, j++) for (let x = x0 + e / 2 + ((i + j) % 2) * e / 2; x <= x1; x += e) {
      const a = x + (r() - .5) * e * jeu, b = y + (r() - .5) * e * jeu, d = z + (r() - .5) * e * jeu, q = dedans(a, b, d); if (q) this.bille(a, b, d, { r: e * .53, ...q }); } }
  }
  /* file de billes le long d'une courbe de three */
  file(courbe, q = {}) { const e = q.e || this.e, n = Math.max(2, Math.round(courbe.getLength() / (e * .96))); for (let i = 0; i <= n; i++) { const p = courbe.getPointAt(i / n); this.bille(p.x, p.y, p.z, { ...q, r: (q.r || e * .52) * (q.fin ? melange(1, q.fin, i / n) : 1), t: typeof q.t === 'function' ? q.t(i) : q.t }); } }
  /* nappe : point(u, v) rend [x, y, z, nx, ny, nz] ou null */
  nappe(nu, nv, point, q = {}) { for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const p = point((i + (j % 2) * .5) / nu, j / nv, i, j); if (p) this.bille(p[0], p[1], p[2], { ...q, n: [p[3], p[4], p[5]], t: typeof q.t === 'function' ? q.t(i, j) : q.t }); } }
  fin() { return { n: this.r.length, P: Float32Array.from(this.p), N: Float32Array.from(this.no), R: Float32Array.from(this.r), W: Float32Array.from(this.w), O: Float32Array.from(this.oc), T: this.t, G: this.g }; }
}
const ZERO = [0, 0, 0];
const deplacer = (X, B, g, dx, dy, dz) => { const { G, P, n } = B; for (let i = 0; i < n; i++) if (G[i] === g) { X[i * 3] = P[i * 3] + dx; X[i * 3 + 1] = P[i * 3 + 1] + dy; X[i * 3 + 2] = P[i * 3 + 2] + dz; } };

export const FORMES = {};

/* ---------- Énergie : une cellule cylindrique, boîtier entaillé, électrodes et électrolyte emboîtés ---------- */
FORMES.batterie = (s, k, { solides }) => {
  const FE = .3, L = 1.2, f0 = FE - L, f1 = FE + L, dans = (f, a, b) => f > a && f < b;
  s.tube(.85, -1.42, 1.2, { t: 'acier', g: 'cathode', sauf: (f) => dans(f, f0 + .66, f1 + .1) });
  s.tube(.69, -1.42, 1.2, { t: (i, j) => ((i + j) % 5 < 2 ? 'blanc' : 'sable'), g: 'electrolyte', sauf: (f) => dans(f, f0 + 1.22, f1 + .1) });
  s.tube(.53, -1.42, 1.2, { t: 'cuivre', g: 'anode', sauf: (f) => dans(f, f0 + 1.8, f1 + .1) });
  const ions = [], ni = 46; for (let i = 0; i < ni; i++) ions.push(s.bille(0, 0, .77, { r: .062, t: 'carmin', g: 'ions', n: ZERO, w: 0 }));
  const B = s.fin(); if (!solides) return { billes: B };
  k.nommer('batterie');
  const nuit = k.mat('nuit', { brillant: 1 }, 'boitier'), cu = k.mat('cuivre', { brillant: 1 }, 'boitier'), metal = k.mat('grisClair', { metal: 1 }, 'bornes'), noir = k.mat('anthracite', {}, 'bornes');
  const mur = [[1, -1.18], [1, .98], [.93, .98], [.93, -1.18]];
  const arc = { de: f1, arc: TAU - (f1 - f0), ferme: true };
  const corps = k.groupe(
    k.mesh(k.tour([[1, -1.18], [1, .98, .022], [.93, .98, .022], [.93, -1.18]], arc), nuit), k.mesh(k.tranche(mur, f1, 1), cu), k.mesh(k.tranche(mur, f0, -1), cu),
    k.mesh(k.tour([[0, -1.62], [1, -1.62, .1], [1, -1.18, .012], [.93, -1.18, .012], [.93, -1.5, .05], [0, -1.5]]), nuit));
  
  const tete = k.groupe(
    k.mesh(k.tour([[.93, 1.2], [.93, .98, .015], [1, .98, .015], [1, 1.62, .12], [.74, 1.62, .02], [.7, 1.56, .02], [0, 1.56]]), cu),
    k.mesh(k.tour([[.66, 1.54], [.66, 1.6, .03], [.4, 1.6]]), noir),
    k.mesh(k.tour([[.38, 1.56], [.38, 1.86, .07], [0, 1.86]]), metal));
  /* signe plus, cintré sur la bague */
  const blanc = k.mat('blanc', {}, 'boitier'), R = 1.004, barre = (l, h) => k.mesh(new k.T.CylinderGeometry(R, R, h, 10, 1, true, FE - l / 2, l), blanc, 0, 1.29, 0);
  tete.add(barre(.36, .095), barre(.095, .34));
  const ame = k.groupe(k.mesh(k.tour([[0, -1.44], [.2, -1.44, .04], [.2, 1.34, .04], [0, 1.34]], { seg: 32 }), metal));
  const parts = [{ n: corps, de: [0, -1.4, 0], d: .1 }, { n: ame, de: [0, 1, 0], d: 0 }, { n: tete, de: [0, 1.6, 0], d: .26, vrille: 2.4 }];
  return {
    billes: B, parts, repos: 0, vitrine: [0, 1], raideur: 5.4, amorti: .8,
    pose: { x: .1, y: .1, z: -.3, l: 1.65, h: 2.15, sol: -2.04 }, ouvert: { x: .16, z: -.8, l: 3.05, h: 2.95, sol: -2.8, cy: -.36 },
    parties: { electrolytes: ['electrolyte', 'ions'], binders: ['cathode', 'anode'], membranes: ['boitier', 'bornes'], solar: ['cathode'] },
    anime(X, e) {
      const o = e.o, v = [-.72, 0, .72];
      deplacer(X, B, 'cathode', 0, v[0] * o, 0); deplacer(X, B, 'anode', 0, v[2] * o, 0);
      parts[0].o.y = -1.36 * o; parts[1].o.y = 1.06 * o; parts[2].o.y = 1.82 * o; parts[2].t.y = o * 2.2;
      for (let i = 0; i < ni; i++) {
        /* les ions traversent l'électrolyte et avancent le long des chaînes */
        const h = (i * .618034) % 1, f = i * 2.399963 + e.t * (.12 + .1 * h), y = -1.35 + ((h * 7.3 + e.t * (.05 + .05 * h)) % 1) * 2.5, q = .77 + .07 * sin(e.t * 1.7 + i * 1.9), j = ions[i] * 3;
        X[j] = sin(f) * q; X[j + 1] = y; X[j + 2] = cos(f) * q;
      }
    }
  };
};

/* ---------- Eau : une cartouche de verre, une membrane poreuse, l'eau claire dessous ---------- */
FORMES.membrane = (s, k, { solides }) => {
  /* la membrane est coupée au premier plan : on voit les pores de profil et l'eau qui les traverse */
  const ZC = .34, pores = []; [[ZC, 5, .46], [ZC - .42, 4, .5], [ZC - .84, 3, .5], [ZC - 1.22, 2, .5]].forEach(([z, n, d]) => { for (let i = 0; i < n; i++) pores.push([(i - (n - 1) / 2) * d, z]); });
  const RP = .155, H = .42;
  s.volume(-1.25, 1.25, -H, H, -1.25, ZC + s.e * .3, (x, y, z) => {
    const d = Math.hypot(x, z); if (d > 1.2) return null;
    let m = 9, nx = 0, nz = 0; for (const p of pores) { const u = Math.hypot(x - p[0], z - p[1]); if (u < m) { m = u; nx = x - p[0]; nz = z - p[1]; } }
    if (m < RP) return null;
    const haut = Math.abs(y) > H - s.e, bord = d > 1.2 - s.e, av = z > ZC - s.e * 1.1, tour = m < RP + s.e * .95, creux = m < RP + s.e * .5; if (!haut && !bord && !av && !(tour && z > ZC - .4)) return null;
    const n = haut ? [0, Math.sign(y), 0] : tour ? [-nx / m, 0, -nz / m + (av ? .6 : 0)] : av ? [0, 0, 1] : [x / d, 0, z / d];
    return { t: creux || (tour && !av && !haut) ? 'acier' : 'blanc', g: 'membrane', n, w: .85 };
  });
  const sales = [], r = alea(9), ns = 44;
  for (let i = 0; i < ns; i++) { const q = .085 + r() * .09, a = (i * .754877) % 1, b = (i * .569840) % 1, x = (a * 2 - 1) * .98, z = melange(-Math.sqrt(1.02 - x * x), ZC - .08, b); sales.push({ i: s.bille(x, H + q, z, { r: q, t: ['nuit', 'cuivre', 'carmin', 'grisChaud', 'nuit'][i % 5], g: 'impuretes', n: [0, 1, 0], w: .5 }), x, z, r: q, y: .3 + r() * .82, a: r() * 6 }); }
  const B = s.fin(); if (!solides) return { billes: B, plein: true };
  k.nommer('membrane');
  const nuit = k.mat('nuit', { brillant: 1 }, 'cuve'), verre = k.mat(['blanc', 'acier', .3], { verre: 1, opacite: .1 }, 'cuve'), T = k.T;
  const eau = k.mat('acier', { verre: 1, opacite: .62, ajoute: { side: 0 } }, 'eau'), trouble = k.mat(['cuivre', 'grisChaud', .3], { verre: 1, opacite: .5, ajoute: { side: 0 } }, 'impuretes'), goutte = k.mat('acier', { brillant: 1 }, 'eau');
  const cuve = k.mesh(k.tour([[0, -2.02], [1.36, -2.02, .16], [1.36, 1.95, .03], [1.28, 1.95, .03], [1.28, -1.9, .12], [0, -1.9]], { seg: 80 }), verre); cuve.renderOrder = 6;
  const bague = (y) => k.mesh(k.tour([[1.27, y - .1], [1.44, y - .1, .05], [1.44, y + .1, .05], [1.27, y + .1]], { seg: 80 }), nuit);
  const socle = k.mesh(k.tour([[0, -2.2], [1.5, -2.2, .06], [1.5, -2.0, .06], [0, -2.0]], { seg: 80 }), nuit), bord = k.mesh(k.tour([[1.26, 1.86], [1.42, 1.86, .04], [1.42, 1.98, .04], [1.26, 1.98]], { seg: 80 }), nuit);
  socle.add(k.mesh(new T.CircleGeometry(1.27, 64).rotateX(-PI / 2), k.mat('blanc', {}, 'cuve'), 0, -1.895, 0)); const cyl = (m, ordre) => { const g = new T.CylinderGeometry(1.265, 1.265, 1, 64, 1); g.translate(0, .5, 0); const x = k.mesh(g, m); x.renderOrder = ordre; return x; };
  const basse = cyl(eau, 3), haute = cyl(trouble, 4); basse.scale.y = haute.scale.y = 1;
  const gg = k.tour([[0, -.17], [.08, -.16, .04], [.14, -.07, .07], [.13, .05, .08], [.06, .19, .08], [0, .33]], { seg: 18 }); const ng = 18, gouttes = new T.InstancedMesh(gg, goutte, ng); gouttes.frustumCulled = false; gouttes.castShadow = true; const M = new T.Matrix4(); let ph = null;
  const parts = [{ n: k.groupe(bague(-.52), bague(.52)), d: .12 }, { n: k.groupe(socle), de: [0, -1, 0], d: .1 }, { n: k.groupe(cuve, bord), de: [0, 1.6, 0], d: .22 }, { n: k.groupe(basse), d: .34 }, { n: k.groupe(haute), d: .4 }, { n: k.groupe(gouttes), d: .4 }];
  return {
    billes: B, parts, repos: .2, vitrine: [.1, 1], fige: .6, raideur: 1.5, amorti: 1, poussee: .4,
    pose: { x: .16, y: .22, z: 0, l: 1.75, h: 2.62, sol: -2.2, pose: 1, oy: .17 },
    parties: { membranes: ['membrane'], flocculants: ['impuretes'], resins: ['membrane', 'eau'], fluorine_free: ['eau'] },
    anime(X, e) {
      const o = borne(e.o), nb = melange(.35, 1.3, o), nh = melange(1.2, .16, o);
      basse.position.y = -1.89; basse.scale.y = nb + sin(e.t * 1.6) * .006; haute.position.y = H + .01; haute.scale.y = nh; haute.visible = nh > .02;
      for (const q of sales) { const j = q.i * 3, y = Math.min(q.y, nh - .02) * (1 - lisse(.1, .85, o)), a = Math.max(0, y); X[j] = q.x + sin(e.t * .5 + q.a) * .05 * a; X[j + 1] = H + q.r + a + sin(e.t * .9 + q.a) * .03 * Math.min(1, a * 3); X[j + 2] = q.z + cos(e.t * .4 + q.a) * .05 * a; }
      const y1 = -1.89 + nb, coule = .16 + Math.min(.5, Math.abs(e.vo) * 1.6);
      if (!ph) ph = Float32Array.from({ length: ng }, (_, i) => (i * .618) % 1);
      for (let i = 0; i < ng; i++) {
        /* une goutte passe le pore, se forme dessous, puis tombe */
        let q = ph[i] += e.dt * coule * (.8 + (i % 3) * .2); if (q > 1) q = ph[i] = 0;
        const p = pores[i % 9], passe = borne(q / .5), pend = borne((q - .5) / .2), ch = borne((q - .7) / .3), y = melange(H + .1, -H - .16, passe) - ch * ch * Math.max(0, -H - .16 - y1), g = melange(.62, 1, pend) * lisse(0, .08, q) * (1 - lisse(.95, 1, q));
        M.makeScale(g, g * (1 + ch * .2), g); M.setPosition(p[0], y, p[1] + (i % 9 < 5 ? .04 : 0)); gouttes.setMatrixAt(i, M);
      }
      gouttes.instanceMatrix.needsUpdate = true;
    }
  };
};

/* ---------- Agriculture : une graine enrobée dans une motte coupée, la pousse, l'enrobage rendu à la terre ---------- */
FORMES.pousse = (s, k, { solides }) => {
  const T = k.T, r = alea(23), v = (x, y, z) => new T.Vector3(x, y, z), GY = -1.3, coupe = .5, RM = 1.42;
  /* motte : dessus bombé, face avant coupée net */
  const eT = s.e * 1.36, dessus = (x, z) => -.86 + .2 * (1 - (x * x + z * z) / 2) + .035 * sin(x * 5) * cos(z * 4);
  s.volume(-1.6, 1.6, -2.1, -.4, -1.45, coupe + eT * .4, (x, y, z) => {
    const h = dessus(x, z), bas = -2.02 + .32 * Math.pow(Math.hypot(x, z) / RM, 5), d = Math.hypot(x, z); if (d > RM || y > h || y < bas) return null;
    if (Math.hypot(x, y - GY, z - coupe) < .47) return null;
    const av = z > coupe - eT * 1.8, ht = y > h - eT * 1.5, bd = d > RM - eT * 1.1; if (!av && !ht && !bd) return null;
    const n = ht && y > h - eT ? [0, 1, 0] : av ? [0, 0, 1] : [x / d, 0, z / d], q = r();
    return { t: q < .5 ? 'grisChaud' : q < .8 ? 'anthracite' : q < .95 ? 'nuit' : 'cuivre', g: 'terre', n, w: .8, r: eT * (.46 + r() * .16) };
  }, eT, .34);
  /* enrobage : une coque de billes autour de la graine, coupée comme la motte */
  const enr = s.r.length; s.sphere(0, GY, coupe - .02, .43, .45, { e: s.e * .9, t: (a, b) => (b > .5 ? 'cuivre' : 'acier'), g: 'enrobage', sauf: (a, b, c2) => c2 > .3 }); const enrF = s.r.length;
  const libre = []; for (let i = enr; i < enrF; i++) { const f = r() * TAU, d = .5 + r() * .7; let x = sin(f) * d; libre.push([x, melange(-1.85, dessus(x, 0) - .12, r()), coupe + .07 + r() * .05, r()]); }
  /* racines */
  const rac = [], RAC = [[[0, 0], [.04, -.16], [-.03, -.32], [.03, -.4]], [[.05, 0], [.3, -.1], [.52, -.26], [.66, -.36]], [[-.05, 0], [-.3, -.08], [-.56, -.2], [-.76, -.32]], [[.02, -.08], [.2, -.24], [.27, -.38]], [[-.02, -.1], [-.2, -.26], [-.33, -.38]]];
  RAC.forEach((l) => { const a = s.r.length; s.file(new T.CatmullRomCurve3(l.map((p) => v(p[0], GY - .28 + p[1], coupe + .13))), { e: s.e * .82, t: 'sable', g: 'racines', fin: .5 }); rac.push([a, s.r.length]); });
  /* feuilles : deux cotylédons bombés, puis deux feuilles jeunes ; [longueur, demi largeur, côté, retard, montée, roulis] */
  const feuilles = [], eF = s.e * .84;
  [[1.62, .6, 1, 0, .42, .95], [1.5, .56, -1, .05, .5, .9], [.86, .27, 1, .3, 1.12, 1.15], [.78, .25, -1, .36, 1.2, 1.1]].forEach(([L, W, cote, g, monte, roulis]) => {
    const a = s.r.length, nv = Math.ceil(W / (eF * .84)), nu = Math.ceil(L / eF), pts = [];
    for (let j = -nv; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = (i + Math.abs(j % 2) * .5) / nu, z = j * eF * .84, w = W * Math.pow(sin(PI * Math.pow(borne(u * .98 + .01), .8)), .7); if (u > 1 || Math.abs(z) > w) continue; pts.push([u, z, z / Math.max(w, .2)]); s.bille(0, 0, 0, { r: eF * .56, t: j === 0 && u < .86 && L > 1 ? 'acier' : 'vert', g: 'feuilles', n: [-cote * .35, .5, .8], w: .6 }); }
    feuilles.push({ a, pts, L, cote, g, monte, roulis });
  });
  const B = s.fin(), R0 = Float32Array.from(B.R); if (!solides) return { billes: B, plein: true };
  k.nommer('pousse');
  const tigeC = new T.CatmullRomCurve3([v(0, GY + .1, coupe - .06), v(.04, GY + .5, coupe - .1), v(-.09, -.42, coupe - .22), v(-.1, .1, coupe - .26), v(.03, .62, coupe - .22)]);
  const vert = k.mat(['vert', 'acier', .22], {}, 'tige'), graineM = k.mat('cuivre', { brillant: 1 }, 'graine'), ombreM = k.mat('nuit', { mat: 1 }, 'terre');
  const tg = new T.TubeGeometry(tigeC, 60, .075, 12), tige = k.mesh(tg, vert), bout = k.mesh(new T.SphereGeometry(.085, 16, 12), vert);
  const graine = k.mesh(new T.SphereGeometry(1, 40, 28), graineM, 0, GY - .01, coupe - .05); graine.scale.set(.3, .335, .27);
  /* coeur sombre de la motte, derrière les billes */
  const sh = new T.Shape(), am = Math.acos((coupe - .5) / (RM - .16)); sh.absarc(0, 0, RM - .16, PI / 2 + am, PI / 2 - am + TAU, false); const cg = new T.ExtrudeGeometry(sh, { depth: .98, bevelEnabled: false, curveSegments: 40 }); cg.rotateX(-PI / 2); cg.scale(1, 1, -1); cg.index || cg.computeVertexNormals();
  const coeur = k.mesh(cg, k.mat('nuit', { mat: 1, double: 1 }, 'terre'), 0, -1.98, 0);
  const parts = [{ n: k.groupe(graine), d: 0 }, { n: k.groupe(tige, bout), de: [0, -.8, 0], d: .2 }, { n: k.groupe(coeur), d: .15 }];
  const p = v(0, 0, 0), BI = 60, parAnneau = tg.index.count / BI; B.dynR = true;
  return {
    billes: B, parts, repos: .42, vitrine: [.3, 1], fige: 1, raideur: 1.7, amorti: 1, poussee: .5,
    pose: { x: .13, y: -.1, z: 0, l: 1.35, h: 1.12, sol: -.7, pose: 1, oy: 1.48 }, ouvert: { l: 1.95, h: 2.15, sol: -2.16, oy: .02 },
    parties: { fertiliser: ['enrobage'], seed: ['enrobage', 'graine'], mulch: ['terre'], agrochemicals: ['feuilles', 'tige'] },
    anime(X, e) {
      const g = borne(e.o, 0, 1.06), P = B.P, u = Math.max(.02, lisse(.03, .6, g));
      tg.setDrawRange(0, Math.floor(u * BI) * parAnneau); tigeC.getPoint(Math.floor(u * BI) / BI, p); bout.position.copy(p); tige.visible = bout.visible = g > .02;
      /* l'enrobage se défait et rejoint la terre */
      const f = lisse(.4, .98, g); for (let i = enr; i < enrF; i++) { const q = libre[i - enr], h = lisse(q[3] * .5, .5 + q[3] * .5, f), j = i * 3; X[j] = melange(P[j], q[0], h); X[j + 1] = melange(P[j + 1], q[1], h); X[j + 2] = melange(P[j + 2], q[2], h); B.R[i] = R0[i] * melange(1, .55, h); }
      for (let z = 0; z < rac.length; z++) { const a = rac[z][0], b = rac[z][1], h = lisse(.02 + z * .05, .5 + z * .07, g) * (b - a); for (let i = a; i < b; i++) B.R[i] = R0[i] * borne(h - (i - a)); }
      for (const F of feuilles) {
        const h = lisse(.24 + F.g, .8 + F.g * .55, g), jeune = 1 - lisse(.2, 1, h), L = F.L * h, m0 = F.monte + jeune * (1.5 - F.monte) + sin(e.t * .9 + F.cote) * .025, ro = F.roulis * (1 - jeune * .4), cr = cos(ro), sr = sin(ro);
        for (let i = 0; i < F.pts.length; i++) {
          /* axe de la feuille qui s'arque, largeur tournée vers le lecteur, bords relevés */
          const q = F.pts[i], j = (F.a + i) * 3, an = m0 - q[0] * .42, x = q[0] * L * cos(an) + .02, y = q[0] * L * sin(an), w = q[1] * h * (1 - jeune * .75), c1 = q[2] * q[2] * .16 * h * (1 - q[0] * .5), nx = -sin(an) * cr, ny = cos(an) * cr;
          X[j] = p.x + (x + sin(an) * w * sr + nx * c1) * F.cote; X[j + 1] = p.y + y - cos(an) * w * sr + ny * c1; X[j + 2] = p.z + w * cr + sr * c1 + q[0] * h * .22;
          B.R[F.a + i] = R0[F.a + i] * borne(h * 1.5);
        }
      }
    }
  };
};

/* ---------- Construction : un mur en coupe, béton, isolant de billes, briques, sol coulé ---------- */
FORMES.mur = (s, k, { solides }) => {
  const LX = 1.6, HB = 1.7, r = alea(31), e = s.e * 1.18;
  /* isolant : de vraies billes de polymère, en escalier */
  s.volume(-LX + .02, .78, -1.62, .98, -.16, .4, (x, y, z) => { const av = z > .4 - e * 1.05, ht = y > .98 - e, dr = x > .78 - e, g = x < -LX + .02 + e; if (!av && !ht && !dr && !g) return null; const q = r(); return { t: q < .72 ? 'blanc' : 'sable', g: 'isolant', n: ht ? [0, 1, 0] : av ? [0, 0, 1] : [dr ? 1 : -1, 0, 0], r: e * .52 }; }, e, .06);
  /* fissure : une ligne brisée dans le béton, comblée par le polymère */
  const L = [[-1.62, 1.18], [-1.1, 1.32], [-.72, .98], [-.2, 1.2], [.22, .72], [.7, .86], [1.02, .4], [1.62, .52]], fis = s.r.length, FL = [];
  const surL = (q) => { let n = 0; const tot = L.length - 1, i = Math.min(tot - 1, Math.floor(q * tot)); n = q * tot - i; return [melange(L[i][0], L[i + 1][0], n), melange(L[i][1], L[i + 1][1], n)]; };
  const ef = s.e * .92, nf = Math.round(4.1 / ef); for (let c2 = 0; c2 < 6; c2++) for (let i = 0; i <= nf; i++) { const q = (i + (c2 % 2) * .5) / nf; if (q > 1) continue; const [x, y] = surL(q), z = -.7 + c2 / 5 * .54; FL.push([x, y, z, r(), r(), r()]); s.bille(x, y + (r() - .5) * .02, z, { r: ef * .56, t: r() < .2 ? 'carmin' : 'cuivre', g: 'polymere', n: [0, 0, 1], w: .5 }); }
  /* joint d'étanchéité au pied du mur */
  for (let i = 0; i <= Math.round(3.2 / s.e); i++) { const x = -1.6 + i * s.e; if (x > .42) s.bille(Math.min(1.58, x), -1.6, .02 + (x < .8 ? .42 : -.1), { r: s.e * .7, t: 'acier', g: 'joint' }); }
  const B = s.fin(); if (!solides) return { billes: B, plein: true };
  k.nommer('mur');
  const T = k.T, beton = k.mat('grisClair', { mat: 1, grain: 2.2 }, 'beton'), brique = k.mat(['carmin', 'cuivre', .5], { mat: 1 }, 'briques'), joint = k.mat('grisClair', { mat: 1 }, 'briques'), sol = k.mat('nuit', { brillant: 1 }, 'sol'), chape = k.mat(['grisChaud', 'grisClair', .5], { mat: 1 }, 'sol');
  /* béton en éclats : la même ligne partage le panneau, les éclats du haut bougent */
  const panneau = (pts) => { const sh = new T.Shape(pts.map((p) => new T.Vector2(p[0], p[1]))), g = new T.ExtrudeGeometry(sh, { depth: .5, bevelEnabled: true, bevelThickness: .022, bevelSize: .022, bevelOffset: -.022, bevelSegments: 1 }); return k.mesh(g, beton, 0, 0, -.7); };
  const bas = panneau([[-LX, -HB], [LX, -HB], [LX, .52], ...L.slice(1, -1).reverse(), [-LX, 1.18]].map((p) => [p[0], p[1] - (p[1] > 0 ? .028 : 0)]));
  const up = L.map((p) => [p[0], p[1] + .028]);
  const e1 = panneau([[-LX, HB + .3], [-LX, 1.2], up[1], up[2], [-.52, HB + .3]]), e2 = panneau([[-.52, HB + .3], up[2], up[3], up[4], [.6, HB + .3]].map((p) => [p[0] + .012, p[1]])), e3 = panneau([[.6, HB + .3], up[4], up[5], up[6], [LX, .55], [LX, HB + .3]].map((p) => [p[0] + (p[0] < LX ? .024 : 0), p[1]]));
  const fers = k.groupe([-1.15, -.4, .35, 1.1].map((x) => k.mesh(new T.CylinderGeometry(.045, .045, 1.9, 12), k.mat('cuivre', { brillant: 1, ajoute: { metalness: .4 } }, 'beton'), x, 1.35, -.45)));
  /* briques : appareil en quinconce, bord en escalier */
  const lb = .56, hb = .235, pb = .3, jb = .035, places = []; const rangs = [[0, 3], [0, 3], [0, 3], [0, 2], [0, 2], [0, 1]];
  rangs.forEach(([, n], j) => { for (let i = 0; i < n; i++) places.push([-LX + .02 + lb / 2 + i * (lb + jb) + (j % 2 ? lb / 2 : 0), -1.6 + hb / 2 + j * (hb + jb), i, j]); if (j % 2) places.push([-LX + .02 + lb / 4 - jb / 2, -1.6 + hb / 2 + j * (hb + jb), -1, j]); });
  const murB = k.serie(k.boite(lb, hb, pb, .025, 1), brique, places.length, (i, f) => { const p = places[i]; f.position.set(p[0], p[1], .57 + (alea(i + 3)() - .5) * .012); f.scale.x = p[2] < 0 ? .47 : 1; });
  const mortier = k.groupe(rangs.map(([, n], j) => k.mesh(new T.BoxGeometry(n * (lb + jb) - jb + (j % 2 ? lb / 2 : 0) - .03, hb + jb, pb - .05), joint, -LX + .03 + (n * (lb + jb) - jb + (j % 2 ? lb / 2 : 0)) / 2, -1.6 + hb / 2 + j * (hb + jb), .565)));
  const dalle = k.mesh(k.boite(3.9, .2, 2.7, .04, 2), chape, .1, -1.9, .35), resine = k.mesh(k.boite(3.9, .07, 2.7, .03, 2), sol, .1, -1.765, .35);
  const parts = [{ n: k.groupe(dalle), de: [0, -1, 0], d: 0 }, { n: k.groupe(resine), de: [0, -.6, 0], d: .06 }, { n: k.groupe(bas), de: [0, -1.4, 0], d: .1 }, { n: e1, de: [-1, 1.4, 0], d: .24 }, { n: e2, de: [0, 1.6, 0], d: .3 }, { n: e3, de: [1, 1.4, 0], d: .36 }, { n: k.groupe(mortier, murB), de: [0, -.8, .8], d: .3 }, { n: fers, de: [0, 1.6, 0], d: .5 }];
  return {
    billes: B, parts, repos: 0, vitrine: [0, 0], raideur: 7, amorti: .55, poussee: .42,
    pose: { x: .22, y: -.58, z: 0, l: 2.5, h: 2.85, sol: -2.02, pose: 1, tache: 3.4, oy: .22 }, ouvert: { h: 3, l: 2.65, oy: .04 },
    parties: { cement: ['beton', 'polymere'], coatings: ['joint', 'polymere', 'briques'], insulation: ['isolant'], flooring: ['sol'] },
    anime(X, e) {
      const o = e.o, c1 = borne(o, 0, 1.3), P = B.P;
      parts[3].o.set(-.16 * o, .2 * o, .06 * o); parts[3].t.z = .1 * o; parts[4].o.set(.0, .42 * o, .16 * o); parts[4].t.set(.1 * o, 0, -.05 * o); parts[5].o.set(.2 * o, .22 * o, -.02 * o); parts[5].t.z = -.13 * o; 
      parts[2].t.z = 0;
      for (let i = 0; i < FL.length; i++) { const q = FL[i], j = (fis + i) * 3, f = q[3] * TAU + e.t * (.25 + q[4] * .2), d = .1 + q[5] * .34; X[j] = P[j] + sin(f) * d * c1; X[j + 1] = P[j + 1] + (.16 + cos(f) * d * .9) * c1; X[j + 2] = P[j + 2] + (.3 + q[4] * .8) * c1; }
    }
  };
};

/* ---------- Pharmaceutique : une gélule, une coque opaque, une coque de verre, des microgranules ---------- */
FORMES.gelule = (s, k, { solides }) => {
  const R = .86, L = 1.1, r = alea(3), e = s.e * 1.42, seaux = ['blanc', 'carmin', 'sable', 'blanc', 'acier', 'blanc'];
  s.volume(-R, R, -L - R, L + R, -R, R, (x, y, z) => { const a = Math.max(0, Math.abs(y) - L), d = Math.hypot(x, a, z); if (d > R - e * .42 || y > .9) return null; if (d < R - e * 2.3 && y < .2) return null; const n = [x / (d || 1), a * Math.sign(y) / (d || 1), z / (d || 1)]; return { t: seaux[Math.floor(r() * seaux.length)], g: 'granules', n, w: d > R - e * 1.5 ? .75 : 0, oc: d > R - e * 1.5 ? 1 : .5, r: e * (.47 + r() * .08) }; }, e, .22);
  const B = s.fin(), al = Float32Array.from({ length: B.n * 3 }, () => r()); if (!solides) return { billes: B, plein: true };
  k.nommer('gelule');
  const carmin = k.mat('carmin', { brillant: 1 }, 'coque'), verre = k.mat('blanc', { verre: 1, opacite: .16 }, 'coque'), dedans = k.mat('carmin', { ajoute: { side: 1 } }, 'coque');
  const RC = .955, H = L + .02; const dome2 = (R2, y0, y1, n = 14) => { const p = [[0, y1 + R2]]; for (let i = 1; i <= n; i++) { const a = i / n * PI / 2; p.push([sin(a) * R2, y1 + cos(a) * R2]); } p.push([R2, y0]); return p.reverse(); };
  const T = k.T, lat = (p) => new T.LatheGeometry(p.map((q) => new T.Vector2(q[0], q[1])), 72);
  const levre = (R1, R2, y) => k.tour([[R1, y], [R2, y, .015], [R2, y + .03], [R1, y + .03]], { seg: 72 });
  const tete = k.groupe(k.mesh(lat(dome2(RC, -.12, H)), carmin), k.mesh(lat(dome2(RC - .045, -.12, H)), dedans), k.mesh(k.tour([[RC - .045, -.12], [RC - .02, -.15, .01], [RC, -.12]], { seg: 72 }), carmin));
  const bas = k.mesh(lat(dome2(.91, -.55, H)), verre); bas.rotation.x = PI; bas.renderOrder = 6; const bord = k.mesh(k.tour([[.885, .55], [.92, .55, .01], [.92, .575, .01], [.885, .575]], { seg: 72 }), k.mat('blanc', { verre: 1, opacite: .5 }, 'coque')); bord.renderOrder = 7;
  const parts = [{ n: k.groupe(bas, bord), de: [0, -1.6, 0], d: .1 }, { n: tete, de: [0, 1.8, 0], d: .24, vrille: 1.5 }];
  return {
    billes: B, parts, repos: 0, vitrine: [0, 1], raideur: 4.4, amorti: .8, poussee: .55,
    pose: { x: .1, y: 0, z: -.72, l: 2.0, h: 2.15, sol: -2.0 }, ouvert: { z: -.86, l: 3.0, h: 2.75, sol: -2.5 },
    parties: { patches: ['granules'], nanoparticles: ['granules'], hydrogels: ['granules'], oral: ['granules', 'coque'], implants: ['granules'] },
    anime(X, e) {
      const o = e.o, P = B.P; parts[0].o.y = -.95 * o; parts[1].o.y = 1.25 * o; parts[1].t.y = 1.6 * o;
      if (Math.abs(o) < .002) { X.set(P); return; }
      for (let i = 0; i < B.n; i++) {
        /* le haut s'échappe et se disperse, le bas reste en réserve dans la coque */
        const j = i * 3, a = al[j], b = al[j + 1], c2 = al[j + 2], y = P[j + 1], part = lisse(-1.5, .5, y + (a - .5) * 1.4), q = part * o, f = b * TAU + e.t * (.1 + .16 * c2);
        const d = .18 + 1.05 * Math.sqrt(a) * (.45 + .55 * c2);
        X[j] = melange(P[j], sin(f) * d, q); X[j + 1] = melange(y - .95 * o, .15 + (b - .42) * 1.7 + sin(e.t * .6 + a * 9) * .05, q) - 0; X[j + 2] = melange(P[j + 2], cos(f) * d, q);
      }
    }
  };
};

/* ---------- Cosmétique : un rouge à lèvres, sa cloche, une touche de couleur ---------- */
FORMES.rouge = (s, k, { solides }) => {
  const R = .5, HT = 1.7, e = s.e * 1.02, r = alea(12), haut = (x, z) => HT - .42 + (z * -.0 + x * .88) * 1.05;
  /* raisin : paroi, puis biseau */
  const nR = Math.round(TAU * R / e), rangs = Math.round(HT * 1.25 / (e * .87));
  for (let i = 0; i <= rangs; i++) for (let j = 0; j < nR; j++) { const f = (j + (i % 2) * .5) / nR * TAU, x = sin(f) * R, z = cos(f) * R, y = i * e * .87; if (y > haut(x, z) - e * .3) continue; s.bille(x, y, z, { r: e * .54, t: 'carmin', g: 'raisin', n: [sin(f), 0, cos(f)], w: .8 }); }
  for (let i = -9; i <= 9; i++) for (let j = -9; j <= 9; j++) { const u = (i + (j % 2) * .5) * e, z = j * e * .87, x = u * .7; if (Math.hypot(x, z) > R - e * .1) continue; s.bille(x, haut(x, z), z, { r: e * .54, t: 'carmin', g: 'raisin', n: [-.69, .72, 0], w: .8 }); }
  const nr = s.r.length;
  /* touche de couleur posée devant : la matière du raisin, étalée */
  const te = s.e * .9; let nt = 0; for (let i = 0; i < 60; i++) for (let j = -7; j <= 7; j++) { const x = -1.72 + (i + (j % 2) * .5) * te, q = (x + 1.72) / 3.1, w = .3 * Math.sqrt(borne(q * 7)) * (1 - .25 * q) + .03 * sin(i * 1.7), z = j * te * .87; if (q < 0 || q > 1 || Math.abs(z) > w || (q > .74 && r() < (q - .74) * 3.2)) continue; const f = .22 * sin(q * 3.2); s.bille(x, -2.05 + te * .2 + (1 - Math.abs(z) / .4) * .05, 1.02 + z + f, { r: te * (.5 + r() * .08), t: 'carmin', g: 'trait', n: [0, 1, 0], w: .8 }); nt++; }
  const B = s.fin(); if (!solides) return { billes: B, plein: true };
  k.nommer('rouge');
  const nuit = k.mat('nuit', { brillant: 1 }, 'etui'), or = k.mat('cuivre', { brillant: 1, ajoute: { metalness: .18 } }, 'etui'), or2 = k.mat('cuivre', { brillant: 1 }, 'etui');
  const base = k.mesh(k.tour([[0, -2.08], [.8, -2.08, .05], [.8, -.98, .04], [.7, -.98, .02], [.7, -1.2], [0, -1.2]], { seg: 80 }), nuit), filet = k.mesh(k.tour([[.79, -1.16], [.815, -1.16, .01], [.815, -1.08, .01], [.79, -1.08]], { seg: 80 }), or2);
  const tube = k.mesh(k.tour([[0, -1.1], [.66, -1.1], [.66, -.12, .03], [.575, -.12, .03], [.575, -.9], [0, -.9]], { seg: 80 }), or), anneau = k.mesh(k.tour([[.655, -.34], [.675, -.34, .01], [.675, -.3, .01], [.655, -.3]], { seg: 80 }), or2);
  const ame = k.mesh(k.tour([[0, -.2], [R - e * .35, -.2, .02], [R - e * .35, .1]], { seg: 40 }), k.mat('carmin', {}, 'raisin'));
  /* coeur plein sous les billes : pas de jour entre elles */
  const coeurG = new k.T.CylinderGeometry(R - e * .3, R - e * .3, 1, 40, 12), pa = coeurG.attributes.position; for (let i = 0; i < pa.count; i++) { const x = pa.getX(i), y = pa.getY(i) + .5, z = pa.getZ(i); pa.setY(i, y * (haut(x, z) - e * .85)); } coeurG.computeVertexNormals(); const coeur = k.mesh(coeurG, k.mat('carmin', {}, 'raisin'));
  const cloche = k.mesh(k.tour([[.7, -2.08], [.8, -2.08, .03], [.8, -.05, .08], [0, -.05]], { seg: 80 }), nuit), jonc = k.mesh(k.tour([[.79, -1.98], [.815, -1.98, .01], [.815, -1.9, .01], [.79, -1.9]], { seg: 80 }), or2);
  const parts = [{ n: k.groupe(base, filet), de: [0, -1, 0], d: .05 }, { n: k.groupe(tube, anneau), de: [0, -.6, 0], d: .16 }, { n: coeur, d: .2 }, { n: k.groupe(cloche, jonc), de: [1.4, .6, -1], d: .34 }];
  parts[3].n.position.set(1.5, 0, -1.05);
  return {
    billes: B, parts, repos: .3, vitrine: [.3, 1], fige: 1, raideur: 5.2, amorti: .85, poussee: .45, visse: .16,
    pose: { x: .2, y: .22, z: 0, l: 1.42, h: 1.47, sol: -1.15, pose: 1, tache: 3.1, oy: 1.23 }, ouvert: { l: 2.2, h: 2.3, sol: -2.08, oy: .3 },
    parties: { sunscreen: ['etui'], lipstick: ['raisin', 'trait'], hairspray: ['etui'], serum: ['trait'] },
    anime(X, e2) {
      const P = B.P, y0 = melange(-1.62, .0, e2.o) - .12; for (let i = 0; i < nr; i++) X[i * 3 + 1] = P[i * 3 + 1] + y0; parts[2].o.y = y0;
      const a = 1.05 + (e2.o - 1) * 8.976; for (let i = 0; i < nr; i++) { const x = P[i * 3], z = P[i * 3 + 2]; X[i * 3] = x * cos(a) + z * sin(a); X[i * 3 + 2] = z * cos(a) - x * sin(a); } parts[2].t.y = a;
    }
  };
};

/* ---------- Forme libre : une chaîne de polymère nouée, pour les applications ajoutées ---------- */
FORMES.noeud = (s, k) => {
  const tons = ['acier', 'acier', 'nuit', 'sable', 'cuivre', 'acier', 'blanc', 'vert', 'nuit', 'carmin'], n = 118, RT = .3, m = [];
  const e = s.e * 1.12; let seg = -1;
  const long = 118, parBille = Math.max(8, Math.round(4 * PI * RT * RT / (e * e * .866) * 1.02));
  const N1 = 46; for (let i = 0; i < N1; i++) { const R = i % 3 ? RT : RT * 1.16, nb = Math.max(10, Math.round(4 * PI * R * R / (e * e * .866))); const t = tons[(i * 7) % tons.length]; for (let j = 0; j < nb; j++) { const v = 1 - (j + .5) / nb * 2, h = Math.sqrt(1 - v * v), f = j * 2.39996323; m.push([i, sin(f) * h, v, cos(f) * h, R]); s.bille(0, 0, 0, { r: e * .54, t, g: 'maillon' + (i % 3), n: [sin(f) * h, v, cos(f) * h] }); } }
  const B = s.fin(), C = new Float32Array(N1 * 3); B.P.set(B.P);
  const place = (o, t) => { for (let i = 0; i < N1; i++) { const q = i / N1 * TAU, a = 2 * q, b = 3 * q, w = 1.28 + .52 * cos(b), x1 = w * cos(a), y1 = w * sin(a), z1 = -.62 * sin(b), x2 = 2.0 * cos(q), y2 = 1.55 * sin(q) + .16 * sin(q * 4 + t * .8), z2 = .5 * sin(q * 3 + t * .5); C[i * 3] = melange(x1, x2, o); C[i * 3 + 1] = melange(y1, y2, o); C[i * 3 + 2] = melange(z1, z2, o); } };
  place(0, 0); for (let i = 0; i < B.n; i++) { const q = m[i], j = i * 3; B.P[j] = C[q[0] * 3] + q[1] * q[4]; B.P[j + 1] = C[q[0] * 3 + 1] + q[2] * q[4]; B.P[j + 2] = C[q[0] * 3 + 2] + q[3] * q[4]; }
  return {
    billes: B, parts: [], repos: 0, vitrine: [0, 0], raideur: 3.4, amorti: .75, pose: { x: .1, y: .2, z: .12, l: 2.4, h: 2.35, sol: -2.18 }, parties: { 0: ['maillon0'], 1: ['maillon1'], 2: ['maillon2'] },
    anime(X, e2) { place(e2.o, e2.t); for (let i = 0; i < B.n; i++) { const q = m[i], j = i * 3, z = q[0] * 3; X[j] = C[z] + q[1] * q[4]; X[j + 1] = C[z + 1] + q[2] * q[4]; X[j + 2] = C[z + 2] + q[3] * q[4]; } }
  };
};

/* ==========================================================================
   Formes des cas d'usage : la même matière, une autre pièce du même métier
   ========================================================================== */

/* cellule solaire souple : une feuille qui ondule, cellules sombres et collecteurs de cuivre */
FORMES.film = (s) => {
  const e = Math.max(s.e, .1), nu = Math.round(3.7 / e), nv = Math.round(2.5 / (e * .87)), m = [];
  for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const x = -1.85 + (i + (j % 2) * .5) * e, y = -1.25 + j * e * .87; if (x > 1.85) continue; const cx = ((x + 1.85) / .925) % 1, cy = ((y + 1.25) / .834) % 1, bord = Math.min(cx, 1 - cx) * .925 < .075 || Math.min(cy, 1 - cy) * .834 < .075, col = !bord && Math.abs(cx - .5) < .055; m.push([x, y]); s.bille(x, y, 0, { r: e * .53, t: bord ? 'grisClair' : col ? 'cuivre' : 'nuit', g: bord ? 'support' : 'cellules', n: [0, 0, 1], w: .5 }); }
  const B = s.fin();
  return { billes: B, parts: [], plein: true, pose: { x: -.75, y: .35, z: -.12, l: 2.1, h: 1.75, sol: -1.6 }, anime(X, e2) { for (let i = 0; i < m.length; i++) { const [x, y] = m[i], a = .42 + e2.o * .3; X[i * 3] = x; X[i * 3 + 1] = y; X[i * 3 + 2] = sin(x * 1.25 + e2.t * .9) * a - .1 * x; } } };
};

/* sphère à coeur chargé, ouverte d'un quartier ; chevelu : des chaînes de polymère partent de la surface */
const coeurCoque = (s, q) => {
  const R = q.R || 1.35, e = Math.max(s.e, .1) * 1.12, ouvert = (x, y, z) => x > -.12 && y > -.12 && z > .0, r = alea(6);
  s.volume(-R, R, -R, R, -R, R, (x, y, z) => { const d = Math.hypot(x, y, z); if (d > R) return null; const cut = ouvert(x, y, z); if (cut) return null; const dehors = d > R - e * 1.05, face = ouvert(x + e, y, z) || ouvert(x, y + e, z) || ouvert(x, y, z + e) || ouvert(x + e, y + e, z + e); if (!dehors && !face) return null;
    const c1 = d > R * .72, n = dehors ? [x / d, y / d, z / d] : ouvert(x, y, z + e) ? [0, 0, 1] : ouvert(x + e, y, z) ? [1, 0, 0] : [0, 1, 0]; return { t: c1 ? q.coque : r() < .55 ? q.charge : q.coeur, g: c1 ? 'coque' : 'coeur', n, w: .8, r: e * .55 }; }, e, .1);
  const nf = s.r.length, libres = []; for (let i = 0; i < 46; i++) { const a = r() * TAU, b = r(); libres.push([s.bille(0, 0, 0, { r: .062, t: q.charge, g: 'coeur' }), a, b, r()]); }
  if (q.chaines) for (let i = 0; i < 62; i++) { const v = 1 - (i + .5) / 62 * 2, h = Math.sqrt(1 - v * v), f = i * 2.39996, n = [sin(f) * h, v, cos(f) * h]; if (ouvert(n[0] * R, n[1] * R, n[2] * R)) continue; for (let j = 0; j < 7; j++) { const d = R + .05 + j * .085; s.bille(n[0] * d + sin(j * 1.4 + i) * .05, n[1] * d + cos(j * 1.2 + i) * .05, n[2] * d, { r: .052 * (1 - j * .05), t: q.chaines, g: 'chaines' }); } }
  const B = s.fin();
  return { billes: B, parts: [], pose: { x: .32, y: -.55, z: 0, l: 2.0, h: 2.0, sol: -2.05 }, anime(X, e2) { for (const [i, a, b, c1] of libres) { const q2 = (b + e2.t * (.05 + .05 * c1)) % 1, d = .35 + q2 * 2.0, j = i * 3; X[j] = (.25 + .62 * sin(a) * .5) * d + .1; X[j + 1] = (.35 + .5 * cos(a) * .7) * d + .1; X[j + 2] = .7 * d; B.R[i] = .064 * lisse(0, .15, q2) * (1 - lisse(.75, 1, q2)); } }, dyn: B.dynR = true };
};
FORMES.granule = (s) => coeurCoque(s, { coque: 'vert', coeur: 'blanc', charge: 'cuivre' });
FORMES.nano = (s) => coeurCoque(s, { R: 1.12, coque: 'acier', coeur: 'sable', charge: 'carmin', chaines: 'blanc' });

/* résine échangeuse d'ions : des grains ambrés, les ions s'y fixent et d'autres repartent */
FORMES.resine = (s) => {
  const c = [], r = alea(14), R = .5, e = Math.max(s.e, .1); [[0, -1.2, 0], [1, -1.15, .1], [-1, -1.2, .05], [.5, -1.2, .88], [-.5, -1.18, .9], [.45, -1.2, -.9], [-.55, -1.2, -.85], [.1, -.4, .45], [.75, -.4, -.35], [-.72, -.42, .3], [-.1, -.42, -.55], [.18, .42, 0]].forEach((p) => c.push(p));
  c.forEach((p) => s.sphere(p[0], p[1], p[2], R, R, { e, t: 'cuivre', g: 'grains' })); const ions = []; for (let i = 0; i < 90; i++) { const p = c[i % c.length], a = r() * TAU, v = r() * 1.6 - .6, h = Math.sqrt(Math.max(0, 1 - v * v)); ions.push([s.bille(0, 0, 0, { r: .075, t: i % 2 ? 'carmin' : 'acier', g: 'ions' }), p, sin(a) * h, v, cos(a) * h, r(), i % 2]); }
  const B = s.fin(); return { billes: B, parts: [], pose: { x: .2, y: .3, z: 0, l: 2.0, h: 1.95, sol: -1.7, pose: 1, oy: .3 }, anime(X, e2) { for (const [i, p, x, y, z, q, sens] of ions) { let u = (q + e2.t * .07) % 1; u = sens ? 1 - lisse(0, .7, u) : lisse(.3, 1, u); const d = R + .05 + u * 1.3, j = i * 3; X[j] = p[0] + x * d; X[j + 1] = p[1] + Math.abs(y) * d + u * .4; X[j + 2] = p[2] + z * d; } } };
};

/* floculation : une chaîne longue attrape les particules et les rassemble */
FORMES.floc = (s, k) => {
  const T = k.T, r = alea(18), pts = []; for (let i = 0; i < 30; i++) { const a = i * 2.4, v = 1 - (i + .5) / 30 * 2, h = Math.sqrt(1 - v * v), d = .55 + .75 * r(); pts.push(new T.Vector3(sin(a) * h * d, v * d, cos(a) * h * d)); }
  s.file(new T.CatmullRomCurve3(pts), { e: Math.max(s.e, .1), t: (i) => (i % 9 ? 'blanc' : 'acier'), g: 'chaine' }); const sale = [], n = 150;
  for (let i = 0; i < n; i++) { const p = pts[i % 30], a = r() * TAU, v = r() * 2 - 1, h = Math.sqrt(1 - v * v), q = .1 + r() * .11, d = .1 + q; const x = p.x + sin(a) * h * d, y = p.y + v * d, z = p.z + cos(a) * h * d, l = Math.hypot(x, y, z); sale.push([s.bille(x, y, z, { r: q, t: ['nuit', 'cuivre', 'grisChaud', 'nuit', 'carmin'][i % 5], g: 'particules', n: [x / l, y / l, z / l], w: .5 }), x / l, y / l, z / l, r()]); }
  const B = s.fin(); return { billes: B, parts: [], plein: true, pose: { x: .1, y: 0, z: 0, l: 2.3, h: 2.3, sol: -2.2 }, anime(X, e2) { for (const [i, x, y, z, q] of sale) { const u = (q + e2.t * .035) % 1, d = q < .4 ? 1.1 * (1 - lisse(0, .6, u)) + 1.1 * lisse(.9, 1, u) : 0, j = i * 3; X[j] = B.P[j] + x * d; X[j + 1] = B.P[j + 1] + y * d; X[j + 2] = B.P[j + 2] + z * d; } } };
};

/* surface déperlante : l'eau perle, sans composé fluoré */
FORMES.deperlant = (s, k, { solides }) => {
  const e = Math.max(s.e, .1); s.volume(-1.9, 1.9, -.95, -.55, -1.45, 1.45, (x, y, z) => { const ht = y > -.55 - e, av = z > 1.45 - e * 1.05, dr = Math.abs(x) > 1.9 - e * 1.1; if (!ht && !av && !dr) return null; return { t: ht ? 'blanc' : y > -.75 ? 'acier' : 'sable', g: ht ? 'revetement' : 'support', n: ht ? [0, 1, 0] : av ? [0, 0, 1] : [Math.sign(x), 0, 0], w: .8 }; }, e, .05);
  const B = s.fin(); if (!solides) return { billes: B, plein: true }; k.nommer('deperlant'); const eau = k.mat('acier', { verre: 1, opacite: .62, ajoute: { side: 0 } }, 'eau'), g = new k.T.SphereGeometry(1, 48, 32);
  const parts = [[-.55, 0, .1, .66], [.95, 0, .45, .4], [.75, 0, -.85, .24], [1.55, 0, -.45, .17], [-1.5, 0, -.8, .2], [-1.45, 0, .95, .15], [.15, 0, 1.1, .13]].map(([x, , z, q], i) => { const m = k.mesh(g, eau, 0, 0, 0); m.scale.y = .88; const n = k.groupe(m); n.position.set(x, -.55 + q * .84, z); n.scale.setScalar(q); return { n, de: [0, 2, 0], d: i * .07 }; });
  return { billes: B, parts, plein: true, pose: { x: .3, y: -.35, z: 0, l: 2.5, h: 1.6, sol: -.98, pose: 1, tache: 3.4, oy: .3 }, anime(X, e2) { parts.forEach((p, i) => { p.o.x = sin(e2.t * .5 + i) * .05; }); } };
};

/* film de paillage : un rang de culture, le film tendu dessus, les jeunes plants qui le traversent */
FORMES.paillage = (s) => {
  const e = Math.max(s.e, .1) * 1.1, r = alea(4), h = (x) => .34 * Math.exp(-x * x * 1.5) - .62, trous = [-1.15, 0, 1.15];
  s.volume(-1.6, 1.6, -1.35, -.2, -1.75, 1.75, (x, y, z) => { const y1 = h(x); if (y > y1) return null; const av = z > 1.75 - e * 1.05, dr = Math.abs(x) > 1.6 - e * 1.05, ht = y > y1 - e && (Math.abs(x) > 1.0 || trous.some((t) => Math.hypot(x, z - t) < .3)); if (!av && !dr && !ht) return null; const q = r(); return { t: q < .5 ? 'grisChaud' : q < .85 ? 'anthracite' : 'cuivre', g: 'terre', n: ht ? [0, 1, 0] : av ? [0, 0, 1] : [Math.sign(x), 0, 0], w: .8 }; }, e, .25);
  const f = e * .92; for (let i = -13; i <= 13; i++) for (let j = -22; j <= 22; j++) { const z = j * f * .87, u = (i + Math.abs(j % 2) * .5) * f, x = u * .94; if (Math.abs(x) > 1.08 || Math.abs(z) > 1.78 || trous.some((t) => Math.hypot(x, z - t) < .2)) continue; const p = 1.02 * x * Math.exp(-x * x * 1.5); s.bille(x, h(x) + .07, z, { r: f * .55, t: 'acier', g: 'film', n: [p, 1, 0], w: .6 }); }
  trous.forEach((t, i) => { const a = i * 1.1 + .6; for (let j = 0; j < 9; j++) s.bille(sin(j * .3) * .03, h(0) + .02 + j * .075, t, { r: .055, t: 'vert', g: 'plants' }); [0, PI].forEach((b) => { for (let u = 0; u < 9; u++) for (let v = -2; v <= 2; v++) { const w = sin(PI * (u + .8) / 10) * .19, q = v / 2 * w; if (Math.abs(v) > 1 && w < .12) continue; const d = .05 + u * .062, x = cos(a + b) * d - sin(a + b) * q, z = sin(a + b) * d + cos(a + b) * q; s.bille(x, h(0) + .64 + d * .55 - d * d * .35 + Math.abs(q) * .3, t + z, { r: .048, t: 'vert', g: 'plants', n: [0, 1, 0], w: .5 }); } }); });
  return { billes: s.fin(), parts: [], pose: { x: .34, y: .62, z: 0, l: 2.5, h: 1.85, sol: -1.38, pose: 1, tache: 3.4, oy: .42 } };
};

/* patch transdermique : un support souple, un coin qui se décolle, le réservoir au centre */
FORMES.patch = (s) => {
  const e = Math.max(s.e, .09), L = 1.5, m = [], coin = .5, n = Math.round(L * 2 / e), dansCarre = (x, y, l, q) => { const a = Math.max(0, Math.abs(x) - l + q), b = Math.max(0, Math.abs(y) - l + q); return Math.hypot(a, b) < q; };
  for (let j = 0; j <= Math.round(L * 2 / (e * .87)); j++) for (let i = 0; i <= n; i++) { const x = -L + (i + (j % 2) * .5) * e, y = -L + j * e * .87; if (!dansCarre(x, y, L, coin)) continue; m.push([x, y, 0]); s.bille(x, y, 0, { r: e * .54, t: 'sable', g: 'support', n: [0, 0, 1], w: .6 }); }
  for (let c = 1; c <= 2; c++) for (let j = -9; j <= 9; j++) for (let i = -9; i <= 9; i++) { const x = (i + (Math.abs(j + c) % 2) * .5) * e, y = j * e * .87; if (!dansCarre(x, y, .78 - c * .05, .26)) continue; m.push([x, y, c * e * .8]); s.bille(x, y, 0, { r: e * .54, t: (i * 3 + j * 5 + 90) % 4 ? 'carmin' : 'blanc', g: 'reservoir', n: [0, 0, 1], w: .6 }); }
  const B = s.fin(); return { billes: B, parts: [], plein: true, pose: { x: -.62, y: .3, z: .1, l: 1.95, h: 1.75, sol: -1.55 }, anime(X, e2) { const leve = 1 + .12 * sin(e2.t * .8); for (let i = 0; i < m.length; i++) { const [x, y, z] = m[i], d = Math.max(0, (x + y) * .7071 - .72), a = d * 1.75 * leve, R = 1 / (1.75 * leve), q = d ? (sin(a) * (R - z)) - d : 0, h = d ? R - cos(a) * (R - z) : z; X[i * 3] = x + q * .7071; X[i * 3 + 1] = y + q * .7071; X[i * 3 + 2] = h + .1 * x * x; } } };
};

/* seringue : un corps de verre, un piston, l'hydrogel qui sort en chaîne */
FORMES.seringue = (s, k, { solides }) => {
  const T = k.T, e = Math.max(s.e, .1); for (let y = -.95; y < .55; y += e * .87) { s.tube(.36, y, y + .001, { e, t: (i, j) => (j % 7 ? 'acier' : 'blanc'), g: 'gel' }); }
  const na = s.r.length; for (let i = na - 1; i >= 0; i--) if (s.p[i * 3 + 1] > .56) s.r[i] = 0;
  const jet = new T.CatmullRomCurve3([[0, -1.98, 0], [.02, -2.2, 0], [.3, -2.42, .1], [.05, -2.52, .42], [-.38, -2.46, .12], [-.2, -2.4, -.38], [.32, -2.38, -.3], [.62, -2.44, .12], [.3, -2.48, .6]].map((p) => new T.Vector3(...p))); s.file(jet, { e, t: (i) => (i % 5 ? 'acier' : 'blanc'), g: 'gel', r: e * .62 });
  const B = s.fin(); if (!solides) return { billes: B, plein: true }; k.nommer('seringue');
  const verre = k.mat(['blanc', 'acier', .25], { verre: 1, opacite: .16 }, 'corps'), nuit = k.mat('nuit', { brillant: 1 }, 'corps'), metal = k.mat('grisClair', { metal: 1 }, 'corps'), car = k.mat('carmin', { brillant: 1 }, 'corps');
  const corps = k.mesh(k.tour([[.1, -1.32], [.13, -1.12, .04], [.46, -1.04, .1], [.46, 1.32], [.72, 1.32, .03], [.72, 1.42, .03], [.42, 1.42], [.42, -.98]], { seg: 56 }), verre); corps.renderOrder = 6;
  const piston = k.groupe(k.mesh(k.tour([[0, .56], [.405, .56, .04], [.405, .8, .04], [0, .8]], { seg: 48 }), car), k.mesh(k.tour([[0, .8], [.14, .8], [.14, 2.1], [.5, 2.1, .03], [.5, 2.22, .03], [0, 2.22]], { seg: 40 }), nuit));
  const aiguille = k.groupe(k.mesh(k.tour([[0, -1.46], [.16, -1.46, .03], [.16, -1.2, .03], [.1, -1.16]], { seg: 32 }), nuit), k.mesh(new T.CylinderGeometry(.028, .028, .56, 12), metal, 0, -1.72, 0));
  const parts = [{ n: k.groupe(corps), d: .1 }, { n: piston, de: [0, 1.4, 0], d: .2 }, { n: aiguille, de: [0, -1, 0], d: .15 }];
  return { billes: B, parts, plein: true, pose: { x: .08, y: .2, z: -.3, l: 1.6, h: 2.55, sol: -2.62, oy: .1 }, anime(X, e2) { const q = sin(e2.t * .7) * .04; parts[1].o.y = q; } };
};

/* implants : de petits bâtonnets qui diffusent lentement leur charge */
FORMES.implant = (s) => {
  const e = Math.max(s.e, .09), r = alea(8), L = [[0, .62, .1, .12], [.1, -.12, .5, -.1], [-.1, -.72, -.1, .06]], lib = [];
  L.forEach(([dx, y, z, a]) => { const n = Math.round(3 / (e * .87)), R = .3; for (let i = 0; i <= n; i++) { const x = -1.5 + i / n * 3, bout = Math.min(1, (1.5 - Math.abs(x)) / .24), q = R * Math.sqrt(Math.max(.02, 1 - (1 - bout) * (1 - bout))), m = Math.max(1, Math.round(TAU * q / e)); for (let j = 0; j < m; j++) { const f = (j + (i % 2) * .5) / m * TAU; s.bille(dx + x * cos(a), y + x * sin(a) + sin(f) * q, z + cos(f) * q, { r: e * .54, t: r() < .16 ? 'carmin' : r() < .5 ? 'blanc' : 'sable', g: 'matrice', n: [0, sin(f), cos(f)], w: .8 }); } }
    for (let i = 0; i < 22; i++) lib.push([s.bille(0, 0, 0, { r: .055, t: 'carmin', g: 'charge' }), dx + (r() * 2 - 1) * 1.4, y, z, r() * TAU, r()]); });
  const B = s.fin(); B.dynR = true; return { billes: B, parts: [], pose: { x: .2, y: .35, z: .18, l: 1.95, h: 1.6, sol: -1.55 }, anime(X, e2) { for (const [i, x, y, z, f, q] of lib) { const u = (q + e2.t * .06) % 1, d = .3 + u * .75, j = i * 3; X[j] = x; X[j + 1] = y + sin(f) * d; X[j + 2] = z + cos(f) * d; B.R[i] = .056 * lisse(0, .2, u) * (1 - lisse(.7, 1, u)); } } };
};

/* flacons : compte gouttes, vaporisateur, aérosol ; même verre, même matière dedans */
const flacon = (s, k, solides, q) => {
  const R = q.R, e = Math.max(s.e, .1) * 1.15, r = alea(q.g || 2), y0 = -1.92, y1 = q.plein;
  s.volume(-R, R, y0, y1, -R, R, (x, y, z) => { const d = Math.hypot(x, z), l = R - .1 - (y < y0 + .15 ? (y0 + .15 - y) : 0); if (d > l) return null; if (d < l - e * 1.9 && y < y1 - e * 1.2) return null; const a = r(); return { t: q.tons[Math.floor(a * q.tons.length)], g: 'formule', n: y > y1 - e ? [0, 1, 0] : [x / (d || 1), 0, z / (d || 1)], w: .7, r: e * .54 }; }, e, .15);
  const jet = [], nj = q.brume || 0; for (let i = 0; i < nj; i++) jet.push([s.bille(0, 0, 0, { r: .03, t: q.tons[i % q.tons.length], g: 'brume' }), r(), r(), r()]);
  const B = s.fin(); if (nj) B.dynR = true; if (!solides) return { billes: B, plein: true }; k.nommer(q.nom);
  const verre = k.mat(q.opaque || ['blanc', 'acier', .2], q.opaque ? { brillant: 1 } : { verre: 1, opacite: .13 }, 'flacon'), nuit = k.mat('nuit', { brillant: 1 }, 'tete'), cu = k.mat('cuivre', { brillant: 1 }, 'tete');
  const h = q.epaule, col = q.col, corps = k.mesh(k.tour([[0, -2.06], [R, -2.06, .14], [R, h, q.rond], [col, h + q.rond * .5, .08], [col, h + q.rond * .5 + .22], [col - .05, h + q.rond * .5 + .22], [col - .05, h + q.rond * .5 - .02, .08], [R - .07, h - .04, q.rond], [R - .07, -1.96, .1], [0, -1.96]], { seg: 72 }), verre); if (!q.opaque) corps.renderOrder = 6;
  const t0 = h + q.rond * .5 + .04, tete = q.tete(k, t0, col, nuit, cu), parts = [{ n: k.groupe(corps), de: [0, -.8, 0], d: .1 }, { n: tete, de: [0, 1.6, 0], d: .24, vrille: 3 }];
  return { billes: B, parts, plein: true, repos: .0, pose: q.pose, anime(X, e2) { parts[1].t.y = e2.o * 3; parts[1].o.y = e2.o * .5; for (const [i, a, b, c] of jet) { const u = (a + e2.t * .32) % 1, l = q.buse, d = u * 2.1, w = .1 + d * .3, j = i * 3, f = b * TAU, m = Math.sqrt(c) * w; X[j] = l[0] - d; X[j + 1] = t0 + l[1] + sin(f) * m - d * d * .05; X[j + 2] = cos(f) * m; B.R[i] = (.022 + .03 * u) * lisse(0, .08, u) * (1 - lisse(.55, 1, u)); } } };
};
FORMES.serum = (s, k, { solides }) => flacon(s, k, solides, { nom: 'serum', R: 1.02, plein: .1, epaule: .25, rond: .55, col: .42, tons: ['acier', 'acier', 'blanc', 'sable'], pose: { x: .16, y: .2, z: 0, l: 1.75, h: 2.35, sol: -2.06, pose: 1, oy: .02 },
  tete: (k, y, c, nuit, cu) => { const cor = k.mat('carmin', {}, 'tete'), v = k.mat('blanc', { verre: 1, opacite: .3 }, 'tete'); return k.groupe(k.mesh(k.tour([[c - .02, y], [c + .1, y, .03], [c + .1, y + .46, .04], [.24, y + .46]], { seg: 56 }), nuit), k.mesh(k.tour([[c + .09, y + .06], [c + .12, y + .06, .01], [c + .12, y + .12, .01], [c + .09, y + .12]], { seg: 56 }), cu), k.mesh(k.tour([[.27, y + .44], [.27, y + .72, .1], [.24, y + 1.0, .14], [.12, y + 1.14, .08], [0, y + 1.15]], { seg: 40 }), cor), k.mesh(k.tour([[0, y - 1.55], [.05, y - 1.5, .02], [.09, y - 1.2, .04], [.09, y]], { seg: 24 }), v)); } });
const buse = (k, y, c, nuit, cu, haut) => k.groupe(k.mesh(k.tour([[c - .02, y], [c + .08, y, .03], [c + .08, y + .3, .03], [.12, y + .3]], { seg: 56 }), cu), k.mesh(new k.T.CylinderGeometry(.09, .09, .3, 20), nuit, 0, y + .4, 0), k.mesh(k.boite(.86, .3, .44, .09, 2), nuit, -.12, y + haut, 0), k.mesh(new k.T.CylinderGeometry(.05, .05, .08, 16).rotateZ(PI / 2), cu, -.57, y + haut, 0));
FORMES.spray = (s, k, { solides }) => flacon(s, k, solides, { nom: 'spray', R: .84, plein: .3, epaule: .58, rond: .34, col: .4, tons: ['cuivre', 'cuivre', 'sable', 'blanc'], brume: 320, buse: [-.62, .66], pose: { x: .14, y: .15, z: 0, l: 2.4, h: 2.3, sol: -2.06, pose: 1, oy: .05 }, tete: (k, y, c, nuit, cu) => buse(k, y, c, nuit, cu, .66) });
FORMES.aerosol = (s, k, { solides }) => flacon(s, k, solides, { nom: 'aerosol', R: .7, plein: -1.7, epaule: .78, rond: .3, col: .46, opaque: 'carmin', tons: ['blanc', 'sable', 'acier'], brume: 900, buse: [-.3, .42], pose: { x: .14, y: .15, z: 0, l: 2.4, h: 2.3, sol: -2.06, pose: 1, oy: .12 }, tete: (k, y, c, nuit, cu) => k.groupe(k.mesh(k.tour([[c - .02, y - .06], [c + .07, y - .06, .03], [c + .07, y + .14, .04], [.16, y + .2]], { seg: 56 }), cu), k.mesh(k.tour([[0, y + .16], [.27, y + .16], [.27, y + .56, .08], [0, y + .62]], { seg: 40 }), nuit), k.mesh(new k.T.CylinderGeometry(.045, .045, .06, 14).rotateZ(PI / 2), cu, -.27, y + .42, 0)) });
