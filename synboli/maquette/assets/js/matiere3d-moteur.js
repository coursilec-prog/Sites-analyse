/* ==========================================================================
   Synboli, une seule matière (matiere3d-moteur.js, module ES)
   --------------------------------------------------------------------------
   Quelques milliers de billes de polymère qui s'assemblent en objets, et passent de l'un à l'autre
   en se réorganisant : décrochage, vol, ressort, prise

     monter3D(boite, async (c) => { const m = creerMatiere(c, { forme: 'batterie' }); return m; });

   m.changer(nom)     la matière quitte l'objet en cours et prend la forme demandée
   m.ouvrir(v)        geste propre à l'objet, de 0 à 1 (ouvrir la cellule, faire couler l'eau, faire germer)
   m.montrer(partie)  met une partie en avant, le reste pâlit ; null pour tout rendre
   m.ouverture, m.forme, m.triangles

   Une bille est un dôme de 24 triangles tourné vers la caméra ; l'ombrage lisse, le creux entre deux billes
   et l'ombre portée se calculent dans le shader, à partir de la matière commune du socle
   ========================================================================== */
import { borne, melange, lisse, vers, alea } from './socle3d.js';
import { FORMES, outils } from './matiere3d-formes.js';

const VERTEX_TETE = `
attribute vec4 aPos; attribute vec4 aNorm; attribute vec4 aTeinte;
varying vec2 vCoin; varying vec4 vTeinte; varying vec4 vCreux; uniform vec3 uCle; float gRayon;
`;
const VERTEX_PLACE = `
gRayon = aPos.w * length(modelMatrix[0].xyz);
vec4 mvPosition = modelViewMatrix * vec4(aPos.xyz, 1.0);
mvPosition.xyz += position * gRayon;
vCoin = position.xy; vTeinte = aTeinte; vCreux = vec4(normalMatrix * aNorm.xyz, aNorm.w);
gl_Position = projectionMatrix * mvPosition;
`;

export function creerMatiere(c, o = {}) {
  const T = c.T, r = alea(41);
  const MAX = o.billes || (c.tactile || c.largeur < 520 ? 1500 : 2600);
  let N = MAX;
  const F = {}, objet = new T.Group(), bascule = new T.Group(); c.scene.add(bascule); bascule.add(objet);

  /* billes */
  const P = new Float32Array(MAX * 4), V = new Float32Array(MAX * 3), A = new Float32Array(MAX * 3), Q = new Float32Array(MAX * 4), C = new Float32Array(MAX * 4);
  const RC = new Float32Array(MAX), D = new Float32Array(MAX), J = new Uint16Array(MAX), U = new Uint8Array(MAX), H = new Float32Array(MAX * 2);
  for (let i = 0; i < MAX; i++) { H[i * 2] = r(); H[i * 2 + 1] = r(); }
  const X = new Float32Array(MAX * 3);

  const geo = new T.InstancedBufferGeometry(), quad = new T.InstancedBufferGeometry();
  dome(T, geo, c.tactile ? 6 : 7);
  quad.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
  const aPos = new T.InstancedBufferAttribute(P, 4), aNorm = new T.InstancedBufferAttribute(Q, 4), aTeinte = new T.InstancedBufferAttribute(C, 4);
  [aPos, aNorm, aTeinte].forEach((a) => a.setUsage(T.DynamicDrawUsage));
  [geo, quad].forEach((g) => { g.setAttribute('aPos', aPos); g.setAttribute('aNorm', aNorm); g.setAttribute('aTeinte', aTeinte); g.instanceCount = MAX; });
  const cle = { value: new T.Vector3().copy(c.cle.position).normalize() };

  const satin = c.matiere(0xffffff);
  satin.onBeforeCompile = (s) => {
    s.uniforms.uCle = cle;
    s.vertexShader = VERTEX_TETE + s.vertexShader
      .replace('#include <begin_vertex>', 'vec3 transformed = aPos.xyz;')
      .replace('#include <project_vertex>', VERTEX_PLACE)
      .replace('#include <worldpos_vertex>', `#include <worldpos_vertex>
        #ifdef USE_SHADOWMAP
        worldPosition.xyz += uCle * gRayon * 1.7 + (inverse(viewMatrix) * vec4(position.xy * gRayon * .8, 0.0, 0.0)).xyz;
        #endif`);
    s.fragmentShader = 'varying vec2 vCoin; varying vec4 vTeinte; varying vec4 vCreux;\n' + s.fragmentShader
      .replace('#include <color_fragment>', 'diffuseColor.rgb *= vTeinte.rgb;')
      .replace('#include <normal_fragment_begin>', `float faceDirection = 1.0;
        vec3 normal = normalize(vec3(vCoin, sqrt(max(0.0, 1.0 - dot(vCoin, vCoin))))); vec3 nonPerturbedNormal = normal;`)
      .replace('#include <lights_fragment_begin>', T.ShaderChunk.lights_fragment_begin.replaceAll('&& receiveShadow', ''))
      .replace('#include <aomap_fragment>', `
        float creux = mix(1.0, mix(.2, 1.0, smoothstep(-.35, .8, dot(normal, normalize(vCreux.xyz + 1e-4)))), vCreux.w) * vTeinte.a;
        reflectedLight.indirectDiffuse *= creux; reflectedLight.directDiffuse *= mix(1.0, creux, .75);
        reflectedLight.indirectSpecular *= creux * creux; clearcoatSpecularIndirect *= creux * creux;`);
  };
  satin.customProgramCacheKey = () => 'synboli-bille';
  const billes = new T.Mesh(geo, satin); billes.frustumCulled = false; objet.add(billes);

  /* ombre portée des billes : un simple carré par bille dans la carte d'ombres */
  const profondeur = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking });
  profondeur.onBeforeCompile = (s) => {
    s.vertexShader = 'attribute vec4 aPos; varying vec2 vCoin;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = aPos.xyz;')
      .replace('#include <project_vertex>', 'vec4 mvPosition = modelViewMatrix * vec4(aPos.xyz, 1.0); mvPosition.xy += position.xy * aPos.w * length(modelMatrix[0].xyz); vCoin = position.xy; gl_Position = projectionMatrix * mvPosition;');
    s.fragmentShader = 'varying vec2 vCoin;\n' + s.fragmentShader.replace('#include <map_fragment>', 'if (dot(vCoin, vCoin) > 1.0) discard;');
  };
  const muet = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  muet.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <project_vertex>', 'vec4 mvPosition = vec4(0.0); gl_Position = vec4(2.0, 2.0, 2.0, 1.0);'); };
  const portees = new T.Mesh(quad, muet); portees.customDepthMaterial = profondeur; portees.castShadow = true; portees.frustumCulled = false; objet.add(portees);

  /* page sous l'objet : ombre réelle, plus une ombre de contact très douce */
  const sol = new T.Mesh(new T.PlaneGeometry(40, 40), new T.ShadowMaterial({ opacity: .16 })); const bord = { value: new T.Vector3(4, 4, 2) };
  const eteindre = (s) => { /* l'ombre s'éteint avant le bord de la toile */
    s.uniforms.uBord = bord; s.vertexShader = 'varying vec2 vPlan;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPlan = (modelMatrix * vec4(position, 1.0)).xz;');
    s.fragmentShader = 'varying vec2 vPlan; uniform vec3 uBord;\n' + s.fragmentShader.replace('#include <tonemapping_fragment>', 'gl_FragColor.a *= 1.0 - smoothstep(.45, .98, length(vPlan / uBord.xy));\ngl_FragColor.a *= 1.0 - smoothstep(.4 * uBord.z, .96 * uBord.z, vPlan.y);\n#include <tonemapping_fragment>');
  };
  sol.material.onBeforeCompile = eteindre; sol.rotation.x = -Math.PI / 2; sol.receiveShadow = true; c.scene.add(sol);
  const tache = c.ombre(1, 1, .2); tache.material.color.set(0); tache.material.onBeforeCompile = eteindre; c.scene.add(tache);

  /* formes : construites à la demande, gardées en mémoire */
  const boite = outils(c);
  function forme(nom) {
    if (F[nom]) return F[nom];
    let e = .115, f = null;
    for (let k = 0; k < 7; k++) {
      f = (FORMES[nom] || FORMES.noeud)(boite.semis(e), boite, { solides: false });
      if (f.billes.n <= N && f.billes.n > N * .9) break;
      const q = f.billes.n / (N * .96); e *= Math.pow(q, q > 1 ? .5 : .42); if (e < .085) { e = .085; break; }
    }
    while (f.billes.n > N) { e *= 1.03; f = (FORMES[nom] || FORMES.noeud)(boite.semis(e), boite, { solides: false }); }
    f = (FORMES[nom] || FORMES.noeud)(boite.semis(e), boite, { solides: true });
    f.nom = nom; if (!f.vitrine) f.vitrine = [0, 0]; f.groupe = new T.Group(); f.groupe.visible = false; objet.add(f.groupe);
    (f.parts || []).forEach((p) => { f.groupe.add(p.n); p.k = 0; p.v = 0; p.x = p.n.position.clone(); p.q = p.n.rotation.clone(); p.o = new T.Vector3(); p.t = new T.Vector3(); p.e = p.n.scale.x;
      p.n.traverse((m) => { if (m.isMesh && !m.material.transparent) m.castShadow = m.receiveShadow = true; }); });
    f.ordre = trier(f.billes.n, (i) => f.billes.P[i * 3 + 1] + (H[i * 2] - .5) * .5);
    f.X = Float32Array.from(f.billes.P);
    return (F[nom] = f);
  }
  function trier(n, cle2) { const v = new Float32Array(n), l = new Uint16Array(n); for (let i = 0; i < n; i++) { v[i] = cle2(i); l[i] = i; } return l.sort((a, b) => v[a] - v[b]); }

  let actuelle = null, temps = 0, naissance = -9, vif = 0, ouv = 0, vouv = 0, cible = 0, focale = null, focalise = 0, tourX = 0, retenue = !!o.entree;
  const pose = { x: 0, y: 0, z: 0, l: 2, h: 2, sol: -2, oy: 0, cy: 0, s: 1 }, POSES = [['x', 0], ['y', 0], ['z', 0], ['l', 2], ['h', 2], ['sol', -2], ['oy', 0], ['cy', 0]];
  const e = { t: 0, dt: 0, o: 0, f: {}, tour: c.tour, vo: 0, m: null };

  function teindre(f, i, k) {
    const B = f.billes, t = B.T[k], g = B.G[k], q = c.teintes[t] || c.teintes.acier, w = 1 + (H[i * 2 + 1] - .5) * .16;
    const fond = c.teintes.papier, p = focale && !focale.has(g) ? (c.sombre ? .74 : .8) : 0;
    return [melange(q.r * w, fond.r * (c.sombre ? 1.6 : .94), p), melange(q.g * w, fond.g * (c.sombre ? 1.6 : .94), p), melange(q.b * w, fond.b * (c.sombre ? 1.6 : .95), p)];
  }

  function changer(nom, opt = {}) {
    const f = forme(nom), avant = actuelle; if (f === avant && !opt.saut) return;
    if (avant && avant !== f) (avant.parts || []).forEach((p) => { p.cible = 0; });
    actuelle = f; f.groupe.visible = true; focale = null; e.f = {};
    if (opt.ouverture !== undefined) cible = opt.ouverture; else cible = f.repos || 0;
    ouv = cible; vouv = 0;
    const n = f.billes.n, saut = opt.saut || !avant || c.calme;
    if (saut && avant && avant !== f) { (avant.parts || RIEN).forEach((p) => { p.k = p.v = 0; }); avant.groupe.visible = false; }
    naissance = saut ? -9 : temps;
    /* chaque bille reçoit la place du même étage : la matière glisse au lieu de se croiser en tous sens */
    const rang = avant && !saut ? trier(N, (i) => P[i * 4 + 1] + (H[i * 2 + 1] - .5) * .7) : null;
    let dernier = -1;
    for (let k = 0; k < N; k++) { const i = rang ? rang[k] : k, t = Math.floor(k * n / N); J[i] = f.ordre[t]; U[i] = t === dernier ? 0 : 1; dernier = t; }
    if (f.anime) { e.o = ouv; e.t = temps; f.anime(f.X, e); }
    for (let i = 0; i < MAX; i++) {
      const j = J[i], i3 = i * 3, i4 = i * 4;
      A[i3] = P[i4]; A[i3 + 1] = P[i4 + 1]; A[i3 + 2] = P[i4 + 2];
      RC[i] = i < N && U[i] ? f.billes.R[j] : 0;
      D[i] = saut ? temps - 9 : temps + H[i * 2] * .28 + lisse(-2, 2, P[i4 + 1]) * .34;
      if (saut) {
        P[i4] = f.X[j * 3]; P[i4 + 1] = f.X[j * 3 + 1]; P[i4 + 2] = f.X[j * 3 + 2]; P[i4 + 3] = RC[i]; V[i3] = V[i3 + 1] = V[i3 + 2] = 0;
        const q = teindre(f, i, j); C[i4] = q[0]; C[i4 + 1] = q[1]; C[i4 + 2] = q[2]; C[i4 + 3] = f.billes.O[j];
        Q[i4] = f.billes.N[j * 3]; Q[i4 + 1] = f.billes.N[j * 3 + 1]; Q[i4 + 2] = f.billes.N[j * 3 + 2]; Q[i4 + 3] = f.billes.W[j];
      }
    }
    (f.parts || []).forEach((p) => { p.cible = 1; p.depart = temps + (saut ? -9 : .62 + (p.d || 0)); if (saut) { p.k = 1; p.v = 0; } else if (avant !== f) p.k = Math.max(0, p.k); });
    vif = 2.4; poserParts(f, 0); aPos.needsUpdate = aNorm.needsUpdate = aTeinte.needsUpdate = true;
    if (saut) cadrer(1);
  }

  /* entrée : les billes arrivent de loin, en nuage, et prennent leur place */
  function disperser() {
    const f = actuelle;
    for (let i = 0; i < MAX; i++) {
      const j = J[i] * 3, a = H[i * 2] * Math.PI * 2, v = H[i * 2 + 1] * 2 - 1, q = Math.sqrt(1 - v * v), d = (.7 + 1.5 * H[(i * 7 + 3) % (MAX * 2)]) * Math.min(1, .5 * pose.l);
      A[i * 3] = P[i * 4] = f.X[j] * .8 + Math.sin(a) * q * d * 1.2; A[i * 3 + 1] = P[i * 4 + 1] = f.X[j + 1] * .5 + v * d; A[i * 3 + 2] = P[i * 4 + 2] = f.X[j + 2] * .8 + Math.cos(a) * q * d;
      P[i * 4 + 3] = 0; Q[i * 4 + 3] = 0; V[i * 3] = V[i * 3 + 1] = V[i * 3 + 2] = 0; D[i] = temps + .12 + H[i * 2] * .55;
    }
    (f.parts || []).forEach((p) => { p.k = p.v = 0; p.depart = temps + .85 + (p.d || 0); }); poserParts(f, 0);
    naissance = temps; vif = 2.8; aPos.needsUpdate = aNorm.needsUpdate = true;
  }

  function poserParts(f, dt) {
    let reste = false;
    const l = f.parts || RIEN;
    for (let i = 0; i < l.length; i++) {
      const p = l[i], but = p.cible && temps < p.depart ? 0 : p.cible || 0, w = but ? 11 : 16, z = but ? .62 : 1;
      for (let s = 0; s < 2 && dt; s++) { p.v += (w * w * (but - p.k) - 2 * z * w * p.v) * dt * .5; p.k += p.v * dt * .5; }
      const k = Math.max(0, p.k); if (k > .004 || but) reste = true;
      p.n.visible = k > .004; if (!p.n.visible) continue;
      const de = p.de || ZERO, m = 1 - k;
      p.n.position.set(p.x.x + p.o.x + de[0] * m, p.x.y + p.o.y + de[1] * m, p.x.z + p.o.z + de[2] * m);
      p.n.rotation.set(p.q.x + p.t.x, p.q.y + p.t.y + m * (p.vrille || 0), p.q.z + p.t.z);
      p.n.scale.setScalar(Math.max(.0001, p.e * k));
    }
    if (!reste && f !== actuelle) f.groupe.visible = false;
  }

  /* cadrage : l'objet remplit sa boîte quelle que soit sa forme, et s'écarte quand il s'ouvre */
  function cadrer(k) {
    const q = actuelle.pose, o2 = actuelle.ouvert || q, m = borne(ouv);
    for (let i = 0; i < POSES.length; i++) { const n = POSES[i][0], a = q[n] ?? POSES[i][1]; pose[n] = melange(pose[n], melange(a, o2[n] ?? a, m), k); }
    const dist = c.camera.position.length(), haut = Math.tan(c.camera.fov * Math.PI / 360) * dist, large = haut * c.camera.aspect;
    pose.s = Math.min(large / pose.l, haut / pose.h) * (o.zoom || .94); bord.value.set(large * 1.02, haut * 1.5, c.camera.position.z - (c.camera.position.y - pose.sol * pose.s) / Math.tan(c.camera.fov * Math.PI / 360 + Math.atan2(c.camera.position.y, c.camera.position.z)));
  }

  const ray = new T.Vector3(), org = new T.Vector3(), inv = new T.Matrix4();
  function image(dt, t) {
    if (retenue && !c.calme) dt = 0;
    temps += dt; const f = actuelle; if (!f) return;
    /* un bouchon, un étui : tourner l'objet, c'est le visser */
    if (f.visse && !c.calme) { const d = c.tour.x - tourX; if (Math.abs(d) > 1e-5 && Math.abs(d) < 1) cible = borne(cible + d * f.visse); }
    tourX = c.tour.x;
    /* ouverture : ressort, léger dépassement */
    for (let s = 0; s < 2 && dt; s++) { const w = f.raideur || 6.5; vouv += (w * w * (cible - ouv) - 2 * (f.amorti || .72) * w * vouv) * dt * .5; ouv += vouv * dt * .5; }
    if (c.calme) { ouv = cible; vouv = 0; }
    e.t = temps; e.dt = dt; e.o = ouv; e.vo = vouv; e.cible = cible; e.age = temps - naissance; e.sombre = c.sombre;
    focalise = vers(focalise, focale ? 1 : 0, 5, dt);
    if (f.anime) f.anime(f.X, e);
    for (const n in F) if (F[n].groupe.visible) poserParts(F[n], dt);
    cadrer(dt ? 1 - Math.exp(-4 * dt) : 1);
    const calmeT = c.calme ? 0 : 1, p = c.pointeur;
    objet.position.y = pose.cy; objet.rotation.set(0, pose.y + Math.sin(t * .42) * .13 * calmeT + (f.libre ? 0 : c.tour.x) + p.x * .1, 0);
    bascule.rotation.set(pose.x + c.tour.y - p.y * .05, 0, pose.z + Math.sin(t * .31 + 1) * .012 * calmeT);
    bascule.scale.setScalar(pose.s); bascule.position.y = pose.oy * pose.s + Math.sin(t * .8) * .025 * calmeT * (f.pose.pose ? 0 : 1);
    sol.position.y = pose.sol * pose.s; tache.position.y = sol.position.y + .01; const la = pose.s * (f.pose.tache || 2.6); tache.scale.set(la * 1.6, la, 1);
    sol.material.opacity = c.sombre ? .42 : .2; tache.material.opacity = (c.sombre ? .5 : .2);

    /* pointeur : un rayon dans l'espace de l'objet, les billes s'en écartent */
    let pousse = 0;
    if (p.dedans && !c.calme) { c.scene.updateMatrixWorld(); inv.copy(objet.matrixWorld).invert(); org.copy(c.camera.position).applyMatrix4(inv); ray.set(p.x, p.y, .5).unproject(c.camera).applyMatrix4(inv).sub(org).normalize(); pousse = c.tour.saisi ? .35 : 1; }
    const R = (f.poussee || .5), R2 = R * R, ox = org.x, oy = org.y, oz = org.z, dx = ray.x, dy = ray.y, dz = ray.z, B = f.X, Bn = f.billes, h = Math.min(dt, .034), actif = vif > 0;
    if (dt) for (let i = 0; i < N; i++) {
      const i3 = i * 3, i4 = i * 4, j = J[i], j3 = j * 3, a = temps - D[i];
      let x = P[i4], y = P[i4 + 1], z = P[i4 + 2], vx = V[i3], vy = V[i3 + 1], vz = V[i3 + 2], k, am, tx, ty, tz;
      if (a < 0) { tx = A[i3]; ty = A[i3 + 1]; tz = A[i3 + 2]; k = 120; am = 16; } else {
        tx = B[j3]; ty = B[j3 + 1]; tz = B[j3 + 2];
        if (a < 1.5) {
          const m = lisse(.1, .95, a); k = 7 + 170 * m * m; am = 2 * melange(.5, .62, m) * Math.sqrt(k);
          if (a < h) { /* décrochage */ const n = 2.2 + H[i * 2] * 2.6; vx += Q[i4] * n + (H[i * 2 + 1] - .5) * 2; vy += Q[i4 + 1] * n + .8 + H[i * 2] * 1.6; vz += Q[i4 + 2] * n + (H[i * 2] - .5) * 2; }
          if (a < .75) { /* vol : un léger tourbillon autour de l'axe */ const g = 9 * (1 - a / .75); vx += -z * g * h; vz += x * g * h; }
        } else { k = 177; am = 16.5; }
      }
      if (pousse) {
        const wx = x - ox, wy = y - oy, wz = z - oz, pr = wx * dx + wy * dy + wz * dz, qx = wx - dx * pr, qy = wy - dy * pr, qz = wz - dz * pr, d2 = qx * qx + qy * qy + qz * qz;
        if (d2 < R2 && d2 > 1e-6) { const d = Math.sqrt(d2), u = 1 - d / R, g = 105 * u * u * pousse * h / d; vx += qx * g; vy += qy * g; vz += qz * g; }
      }
      vx += (k * (tx - x) - am * vx) * h; vy += (k * (ty - y) - am * vy) * h; vz += (k * (tz - z) - am * vz) * h;
      P[i4] = x + vx * h; P[i4 + 1] = y + vy * h; P[i4 + 2] = z + vz * h; V[i3] = vx; V[i3 + 1] = vy; V[i3 + 2] = vz;
      let rc = RC[i]; if (Bn.dynR) rc = U[i] ? Bn.R[j] : 0;
      if (a > .7 && a < 1.5) rc *= 1 + .3 * Math.sin((a - .7) / .8 * Math.PI); /* prise */
      P[i4 + 3] += (rc - P[i4 + 3]) * Math.min(1, (a < .2 ? 3 : 11) * h);
      if (actif) {
        const pr = lisse(.55, 1.1, a), l = 1 - Math.exp(-7 * h);
        if (a > .35) { const u = teindre2(f, i, j); C[i4] += (u.r - C[i4]) * l; C[i4 + 1] += (u.g - C[i4 + 1]) * l; C[i4 + 2] += (u.b - C[i4 + 2]) * l; C[i4 + 3] += (Bn.O[j] - C[i4 + 3]) * l; }
        if (a > .5) { Q[i4] = Bn.N[j3]; Q[i4 + 1] = Bn.N[j3 + 1]; Q[i4 + 2] = Bn.N[j3 + 2]; Q[i4 + 3] = Bn.W[j] * pr; } else if (a > 0) Q[i4 + 3] *= 1 - l;
      }
    } else if (c.calme) for (let i = 0; i < N; i++) { const j = J[i]; P[i * 4] = B[j * 3]; P[i * 4 + 1] = B[j * 3 + 1]; P[i * 4 + 2] = B[j * 3 + 2]; P[i * 4 + 3] = U[i] ? Bn.R[j] : 0; }
    aPos.needsUpdate = true; if (actif) { aNorm.needsUpdate = aTeinte.needsUpdate = true; vif -= dt; }
    for (let i = 0; i < boite.mats.length; i++) { const m = boite.mats[i]; if (m.f !== f.nom && m.f) continue; m.p = vers(m.p || 0, focale && m.g !== undefined && !focale.has(m.g) ? 1 : 0, 5, dt || 9); peindre(m); }
  }
  const tmp = new T.Color(), tmp2 = new T.Color();
  function teindre2(f, i, k) { const q = teindre3(f.billes.T[k]), w = 1 + (H[i * 2 + 1] - .5) * .16; tmp.copy(q).multiplyScalar(w); if (focale && !focale.has(f.billes.G[k])) tmp.lerp(pale(), c.sombre ? .8 : .82); return tmp; }
  function teindre3(t) { return c.teintes[t] || c.teintes.acier; }
  function pale() { return c.sombre ? tmp2.set('#3d4055') : tmp2.set('#eceef0'); }
  function peindre(m) { m.m.color.copy(teindre3(m.t)); if (m.mel) m.m.color.lerp(teindre3(m.mel), m.q); if (m.p > .002) m.m.color.lerp(pale(), m.p * .84);
    /* de nuit, le cuivre et l'acier ne reflètent que du noir : ils gardent un peu de leur couleur propre */
    if (m.m.emissive && (m.t === 'cuivre' || m.m.metalness > .3)) m.m.emissive.copy(m.m.color).multiplyScalar(c.sombre ? .26 : 0); }

  c.camera.position.set(0, 1.5, 12); c.camera.lookAt(0, 0, 0); c.camera.fov = 26; c.camera.updateProjectionMatrix();
  /* même forme, même geste, même partie montrée, sans transition */
  function reprendre() { const nom = actuelle.nom, g = focale, q = e.m; actuelle = null; changer(nom, { saut: true, ouverture: cible }); focale = g; e.m = q; if (g) m.theme(); }
  const m = {
    image,
    fixe() { if (actuelle) { reprendre(); image(0, 0); } },
    taille() { if (actuelle) cadrer(1); },
    theme() { boite.mats.forEach(peindre); if (!actuelle) return; for (let i = 0; i < N; i++) { const q = teindre2(actuelle, i, J[i]); C[i * 4] = q.r; C[i * 4 + 1] = q.g; C[i * 4 + 2] = q.b; } aTeinte.needsUpdate = true; },
    allege(n) { if (n > 1) { sol.visible = false; c.rendu.shadowMap.autoUpdate = false; } else { N = Math.round(MAX * .62); for (let i = N; i < MAX; i++) P[i * 4 + 3] = 0; geo.instanceCount = quad.instanceCount = N; for (const k in F) { objet.remove(F[k].groupe); delete F[k]; } reprendre(); } },
    changer(nom, opt) { changer(nom, opt); c.dessiner(); },
    preparer(nom) { forme(nom); },
    entrer() { retenue = false; },
    ouvrir(v) { cible = borne(v); if (actuelle.surOuvrir) actuelle.surOuvrir(cible, e); c.dessiner(); },
    montrer(partie) { const g = partie && actuelle.parties && actuelle.parties[partie]; focale = g ? new Set(g) : null; e.m = g ? partie : null; vif = 1.6; c.dessiner(); if (c.calme) m.theme(); },
    get ouverture() { return ouv; }, get but() { return cible; }, get forme() { return actuelle && actuelle.nom; }, get detail() { return actuelle; }, objet, c
  };
  changer(o.forme || 'noeud', { saut: true, ouverture: o.ouverture });
  if (o.entree && !c.calme) disperser();
  return m;
}
const ZERO = [0, 0, 0], RIEN = [];

/* dôme : un sommet, un anneau à mi hauteur, un bord ; le bord déborde à peine pour garder la surface du disque */
function dome(T, g, n) {
  const p = [0, 0, 1], idx = [], k = 1 / Math.cos(Math.PI / (2 * n)) * .995;
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; p.push(Math.cos(a) * .72, Math.sin(a) * .72, .69); }
  for (let i = 0; i < 2 * n; i++) { const a = i / (2 * n) * Math.PI * 2; p.push(Math.cos(a) * k, Math.sin(a) * k, 0); }
  for (let i = 0; i < n; i++) {
    const a = 1 + i, b = 1 + (i + 1) % n, x = 1 + n + 2 * i, y = x + 1, z = 1 + n + (2 * i + 2) % (2 * n);
    idx.push(0, a, b, a, x, y, a, y, b, b, y, z);
  }
  const no = new Float32Array(p.length); for (let i = 2; i < no.length; i += 3) no[i] = 1;
  g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new T.BufferAttribute(no, 3)); g.setIndex(idx);
}
