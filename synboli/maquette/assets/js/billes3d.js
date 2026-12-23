/* Synboli, billes pleines en grand nombre

   Chaque bille est un carré tourné vers l'oeil, le shader y calcule la vraie sphère : deux triangles, un bord net à toute taille
   et une profondeur exacte. Ses six voisines lui donnent l'ombre de contact, l'ombre portée et le reflet

     const b = billes3D(c, 2400, { reflets: 1 });
     b.pos    4 par bille : x, y, z dans le repère de la caméra, puis rayon
     b.ton    4 par bille : rouge, vert, bleu (linéaires), puis présence de 0 à 1 ; b.tonsChanges() après écriture
     b.voisines(i, [j, k, …])   six au plus ; b.voisinesChangees() après écriture
     b.regler(i, flou, libre)   flou : part du flou de mise au point (0 : toujours nette) ; libre : ignore les zones de texte et l'ombre de b.ombrer
     b.ombrer([i, j, …], nombre)   billes de devant qui portent leur ombre sur toutes les autres, 24 au plus
     b.recevoir(m, l, p)        plan qui reçoit la nappe d'ombre : matrice de la caméra vers le plan, demi étendues
     b.dessiner()               une fois par image, après avoir écrit pos
     b.oeil                     focale (px), net (distance de netteté), ouverture (flou, px), avant (part du flou devant le net),
                                brume [début, fin, force], proche [disparue, entière]
     b.reserve([[x0, y0, x1, y1], …], marge, force, haut)   trois rectangles de texte au plus, en pixels : les billes y rapetissent
     b.theme()                  relit la couleur de la page

   batonnets3D(c, n, couleur) : liaisons entre deux billes, dans le même repère */

const VOISINES = 6, LARGE = 64, PORTEUSES = 24;

const EN_TETE = `
uniform highp sampler2D tPos; uniform highp sampler2D tTon; uniform highp sampler2D tVoisines;
uniform vec4 uOeil; uniform vec4 uReserve; uniform vec4 uCadre; uniform vec4 uReserve2; uniform vec4 uReserve3; uniform vec2 uProche;
uniform vec4 uPorte[${PORTEUSES}]; uniform int uPorteuses; uniform float uReflets;
attribute float rang;
flat varying vec4 vCentre; flat varying vec4 vTon; flat varying vec4 vReflet; flat varying vec4 vProche[${VOISINES}]; flat varying float vStudio;
varying vec3 vCarre; varying float vOmbre;
ivec2 adresse(int i) { return ivec2(i % ${LARGE}, i / ${LARGE}); }
`;
const PROJETER = `
int bi = int(rang + .5);
vCentre = texelFetch(tPos, adresse(bi), 0); vTon = texelFetch(tTon, adresse(bi), 0);
ivec2 bv = adresse(bi); bv.x *= 2;
vec4 bj1 = texelFetch(tVoisines, bv, 0), bj2 = texelFetch(tVoisines, bv + ivec2(1, 0), 0);
bool blibre = bj2.w > .5;
/* zone de texte : les billes qui y entrent rapetissent jusqu'à disparaître */
if (uCadre.w > 0. && !blibre) {
  vec4 bq = projectionMatrix * vec4(vCentre.xyz, 1.); vec2 be = (bq.xy / max(bq.w, .01) * vec2(.5, -.5) + .5) * uCadre.xy;
  vec2 bo = max(uReserve.xy - be, be - uReserve.zw), bo2 = max(uReserve2.xy - be, be - uReserve2.zw), bo3 = max(uReserve3.xy - be, be - uReserve3.zw);
  float bh = min(min(length(max(bo, 0.)), length(max(bo2, 0.))), length(max(bo3, 0.))) - max(vCentre.w * uOeil.x / max(-vCentre.z, .01) - 6., 0.);
  vCentre.w *= mix(1., smoothstep(0., uCadre.z, bh), uCadre.w);
}
float br = vCentre.w, bz = max(-vCentre.z, .01);
vTon.a *= smoothstep(uProche.x, uProche.y, bz);
/* flou de mise au point : large devant, discret au loin */
float bc = uOeil.z * abs(1. - uOeil.y / bz) * (bz < uOeil.y ? uOeil.w : 1.) * (bj2.z < 0. ? 1. : bj2.z), brpx = br * uOeil.x / bz;
float bflou = min(bc / max(brpx, .01), 3.);
vReflet = vec4(0., 0., 0., bflou);
float bpoids = 0.;
for (int k = 0; k < ${VOISINES}; k++) {
  float j = k < 4 ? bj1[k] : bj2[k - 4];
  vec4 o = vec4(0.);
  if (j >= 0.) {
    ivec2 a = adresse(int(j + .5)); o = texelFetch(tPos, a, 0); vec4 t = texelFetch(tTon, a, 0); o.w *= smoothstep(0., .5, t.a);
    float e = max(length(o.xyz - vCentre.xyz) - br, .02), p = o.w * o.w / (e * e) * t.a; vReflet.rgb += t.rgb * p; bpoids += p;
  }
  vProche[k] = o;
}
vReflet.rgb /= max(bpoids, .001);
/* chaque bille reste un cercle parfait, même au bord d'un cadre large : on la regarde de face */
float bext = br * (1. + bflou) + 1.5 * bz / uOeil.x;
vCarre = vec3(position.xy * bext, 0.);
vStudio = uReflets * smoothstep(5., 20., brpx) * (1. - smoothstep(.1, .8, bflou));
/* ombre des billes de devant, décalée vers le bas à droite selon la distance */
vOmbre = 1.;
if (!blibre) for (int k = 0; k < uPorteuses; k++) {
  vec4 o = uPorte[k]; float dz = o.z + bz; if (dz < .3) continue;
  float f = bz / -o.z, r = o.w * f * 1.08 + dz * .045; vec2 e = vCentre.xy + vCarre.xy * .7 - o.xy * f - vec2(.1, -.17) * dz;
  vOmbre *= 1. - .66 * smoothstep(r * 1.5, r * .5, length(e));
}
vec4 mvPosition = vec4(vCentre.xyz + vCarre, 1.);
gl_Position = projectionMatrix * mvPosition;
if (vTon.a < .004 || br < .002 || bz < br + .05) gl_Position = vec4(2., 2., 2., 1.);
`;
const EN_TETE_F = `
uniform vec4 uOeil; uniform vec3 uBrume; uniform vec3 uPapier; uniform vec2 uProf; uniform vec2 uForce;
flat varying vec4 vCentre; flat varying vec4 vTon; flat varying vec4 vReflet; flat varying vec4 vProche[${VOISINES}]; flat varying float vStudio;
varying vec3 vCarre; varying float vOmbre;
vec3 vViewPosition;
`;
const SPHERE = `
const vec3 bdir = vec3(0., 0., -1.);
float bs = length(vCarre) / vCentre.w, bm = max(vReflet.w, fwidth(bs) * .75);
float bcouvre = (1. - smoothstep(1. - min(bm, 1.), 1. + bm, bs)) * vTon.a / max(1., vReflet.w * vReflet.w);
if (bcouvre < .004) discard;
float bsi = min(bs / (1. + vReflet.w), .9995);
vec3 bn = vec3(vCarre.xy / max(length(vCarre), 1e-5) * bsi, sqrt(1. - bsi * bsi));
vec3 bp = vCentre.xyz + bn * vCentre.w;
vViewPosition = vec3(0., 0., -bp.z);
gl_FragDepth = clamp(.5 + .5 * (uProf.x * bp.z + uProf.y) / -bp.z, 0., 1.);
diffuseColor = vec4(diffuse * vTon.rgb, bcouvre);
`;
const VOISINAGE = `
float bao = 1., bom = 1., brf = 0.;
vec3 bR = reflect(bdir, bn), bL = directionalLights[0].direction;
for (int k = 0; k < ${VOISINES}; k++) {
  vec4 o = vProche[k]; if (o.w <= 0.) continue;
  vec3 v = o.xyz - bp; float l2 = max(dot(v, v), o.w * o.w * 1.0004), l = sqrt(l2), h = l / o.w, h2 = h * h, nl = dot(bn, v) / l;
  float q = max(nl, 0.) / h2; if (h2 * nl * nl < 1.) q = pow(clamp(.5 * (nl * h + 1.) / h2, 0., 1.), 1.5);
  bao *= 1. - q;
  float a = dot(v, bL); if (a > 0.) { float p = sqrt(max(l2 - a * a, 0.)); bom *= 1. - (1. - smoothstep(o.w * .62, o.w * 1.3 + a * .22, p)) * smoothstep(0., o.w * .6, a); }
  float r = dot(v, bR); if (r > 0.) { float p = sqrt(max(l2 - r * r, 0.)); brf = max(brf, (1. - smoothstep(o.w * .7, o.w * 1.12, p)) * smoothstep(0., o.w * .4, r) * smoothstep(9., 2., h)); }
}
bao = mix(1., bao, uForce.x); bom = mix(1., bom, uForce.y);
vec3 bteinte = pow(vec3(bao), 1.35 - .6 * diffuseColor.rgb);
bom *= vOmbre; bao *= .45 + .55 * vOmbre;
reflectedLight.directDiffuse *= bom; reflectedLight.directSpecular *= bom;
reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * bteinte + (1. - bao) * vReflet.rgb * diffuseColor.rgb * .3;
reflectedLight.indirectSpecular = reflectedLight.indirectSpecular * (1. - brf * .8) * mix(1., bao, .6) + brf * vReflet.rgb * .035;
#ifdef USE_CLEARCOAT
clearcoatSpecularDirect *= bom; clearcoatSpecularIndirect = clearcoatSpecularIndirect * (1. - brf * .85) * mix(1., bao, .5) + brf * vReflet.rgb * .03;
#endif
/* sur les grosses billes : le reflet d'une fenêtre en haut à gauche, un second plus faible en bas à droite */
if (vStudio > .01) {
  float brs = vStudio * (1. - brf * .9) * mix(.35, 1., vOmbre);
  float d1 = dot(bR, vec3(-.5495, .6394, .5377)); vec2 w1 = vec2(dot(bR, vec3(.6994, 0., .7148)), dot(bR, vec3(.457, .7689, -.4472))) / max(d1, .05);
  vec2 q1 = abs(w1 - vec2(-.05 * w1.y, 0.)) - vec2(.2, .3); float s1 = length(max(q1, 0.)) + min(max(q1.x, q1.y), 0.) - .1;
  float d2 = dot(bR, vec3(.7682, -.5121, .3841)); vec2 w2 = vec2(dot(bR, vec3(-.4472, 0., .8944)), dot(bR, vec3(.458, .8588, .229))) / max(d2, .05);
  vec2 q2 = abs(w2) - vec2(.1, .5); float s2 = length(max(q2, 0.)) + min(max(q2.x, q2.y), 0.) - .09;
  float blum = smoothstep(.05, -.05, s1) * step(0., d1) * (.42 + .5 * smoothstep(-.4, .4, w1.y)) + smoothstep(.12, -.08, s2) * step(0., d2) * .1;
  reflectedLight.indirectSpecular += vec3(blum * brs);
}
`;
const BRUME = `
float bbr = smoothstep(uBrume.x, uBrume.y, -bp.z) * uBrume.z;
gl_FragColor.rgb = mix(gl_FragColor.rgb, uPapier, bbr);
`;

export function billes3D(c, n, options = {}) {
  const T = c.T, o = { nappe: c.tactile ? 160 : 256, reflets: 0, ...options };
  const lignes = Math.ceil(n / LARGE), place = LARGE * lignes;
  const pos = new Float32Array(place * 4), ton = new Float32Array(place * 4), vois = new Float32Array(place * 8).fill(-1);
  const texture = (d, l) => { const t = new T.DataTexture(d, l, lignes, T.RGBAFormat, T.FloatType); t.needsUpdate = true; return t; };
  const tPos = texture(pos, LARGE), tTon = texture(ton, LARGE), tVoisines = texture(vois, LARGE * 2);
  const oeil = { focale: 900, net: 9, ouverture: 0, avant: 1, brume: [1e3, 2e3, 0], proche: [0, .01], contact: 1, portee: .95 };
  const u = { tPos: { value: tPos }, tTon: { value: tTon }, tVoisines: { value: tVoisines }, uOeil: { value: new T.Vector4() }, uReserve: { value: new T.Vector4() }, uCadre: { value: new T.Vector4(0, 0, 0, 0) }, uReserve2: { value: new T.Vector4(-1e4, -1e4, -9e3, -9e3) }, uReserve3: { value: new T.Vector4(-1e4, -1e4, -9e3, -9e3) },
    uPorte: { value: Array.from({ length: PORTEUSES }, () => new T.Vector4()) }, uPorteuses: { value: 0 }, uReflets: { value: o.reflets }, uProche: { value: new T.Vector2() }, uBrume: { value: new T.Vector3() },
    uPapier: { value: new T.Vector3() }, uProf: { value: new T.Vector2() }, uForce: { value: new T.Vector2(1, 1) } };

  const geo = new T.InstancedBufferGeometry();
  geo.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  geo.setAttribute('normal', new T.BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1]), 3));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  const rang = new T.InstancedBufferAttribute(new Float32Array(place), 1); rang.setUsage(T.DynamicDrawUsage); geo.setAttribute('rang', rang);
  geo.instanceCount = 0;

  const mat = c.matiere(new T.Color(1, 1, 1)); mat.transparent = true;
  mat.customProgramCacheKey = () => 'synboli-billes';
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('varying vec3 vViewPosition;', EN_TETE).replace('#include <project_vertex>', PROJETER)
      .replace('vViewPosition = - mvPosition.xyz;', '');
    s.fragmentShader = s.fragmentShader.replace('varying vec3 vViewPosition;', EN_TETE_F)
      .replace('#include <clipping_planes_fragment>', SPHERE)
      .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.; vec3 normal = bn; vec3 nonPerturbedNormal = bn;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = min(roughness + vReflet.w * .4, 1.);')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + VOISINAGE)
      .replace('#include <fog_fragment>', BRUME);
  };
  const maille = new T.Mesh(geo, mat); maille.frustumCulled = false; maille.renderOrder = 2; c.scene.add(maille);

  /* nappe d'ombre : chaque bille y dépose une tache, large et pâle si elle est haute, petite et dense si elle touche le plan */
  const encreOmbre = new T.Vector3(), plan = new T.Matrix4(), inverse = new T.Matrix4(), etendue = new T.Vector2(9, 9);
  const cible = new T.WebGLRenderTarget(o.nappe, o.nappe, { type: T.HalfFloatType, depthBuffer: false, format: T.RGBAFormat });
  const uo = { tPos: u.tPos, tTon: u.tTon, uPlan: { value: plan }, uEtendue: { value: etendue }, uFuite: { value: new T.Vector3(.3, -.35, .34) } };
  const matTache = new T.ShaderMaterial({ uniforms: uo, transparent: true, depthTest: false, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor,
    vertexShader: `uniform highp sampler2D tPos; uniform highp sampler2D tTon; uniform mat4 uPlan; uniform vec2 uEtendue; uniform vec3 uFuite; attribute float rang; varying vec3 v;
      void main() { int i = int(rang + .5); ivec2 a = ivec2(i % ${LARGE}, i / ${LARGE}); vec4 b = texelFetch(tPos, a, 0); vec3 m = (uPlan * vec4(b.xyz, 1.)).xyz;
        float h = max(m.y - b.w * .6, 0.), r = b.w * 1.05 + h * uFuite.z; v = vec3(position.xy, texelFetch(tTon, a, 0).a * min(1., 1.25 * b.w * b.w / (r * r)) * step(-b.w, m.y));
        gl_Position = vec4((m.xz + uFuite.xy * h + position.xy * r * 1.5) / uEtendue, 0., 1.); }`,
    fragmentShader: 'varying vec3 v; void main() { float d = dot(v.xy, v.xy); if (d > 1.) discard; float e = 1. - d; gl_FragColor = vec4(e * e * v.z); }' });
  const taches = new T.Mesh(geo, matTache); taches.frustumCulled = false;
  const sceneOmbre = new T.Scene(), vueOmbre = new T.Camera(); sceneOmbre.add(taches);
  const matNappe = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { t: { value: cible.texture }, k: { value: .2 }, teinte: { value: encreOmbre }, dens: { value: 1.1 } },
    vertexShader: 'varying vec2 v; void main() { v = position.xz * .5 + .5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform sampler2D t; uniform float k, dens; uniform vec3 teinte; varying vec2 v; void main() { vec2 e = smoothstep(vec2(0.), vec2(.12), v) * smoothstep(vec2(1.), vec2(.88), v); gl_FragColor = vec4(teinte, k * e.x * e.y * (1. - exp(-dens * texture2D(t, v).r))); }' });
  const carre = new T.BufferGeometry(); carre.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, 0, -1, 1, 0, -1, 1, 0, 1, -1, 0, 1]), 3)); carre.setIndex([0, 1, 2, 0, 2, 3]);
  const nappe = new T.Mesh(carre, matNappe); nappe.renderOrder = 0; nappe.frustumCulled = false; nappe.matrixAutoUpdate = false; c.scene.add(nappe);

  /* tri du fond vers l'avant, par cases : d² moins r², l'ordre exact d'occultation de sphères qui ne se coupent pas */
  const CASES = 4096, rangs = new Float32Array(n), compte = new Uint32Array(CASES + 1), cases = new Uint16Array(n);
  const zones = [u.uReserve.value, u.uReserve2.value, u.uReserve3.value];
  let nb = 0, porteuses = null;
  const b = {
    n, pos, ton, oeil, matiere: mat, fuite: uo.uFuite.value, force: .2,   /* fuite : dérive de l'ombre par unité de hauteur, puis flou */
    limite: n,                       /* billes dessinées : les dernières (la poussière) partent les premières sur un appareil lent */
    voisines(i, l) { for (let k = 0; k < VOISINES; k++) vois[i * 8 + k] = l && l[k] >= 0 ? l[k] : -1; },
    regler(i, flou, libre) { vois[i * 8 + 6] = flou; vois[i * 8 + 7] = libre ? 1 : -1; },
    ombrer(l, k) { porteuses = l; u.uPorteuses.value = Math.min(k, PORTEUSES); },
    tonsChanges() { tTon.needsUpdate = true; },
    voisinesChangees() { tVoisines.needsUpdate = true; },
    reserve(l, marge = 60, force = 1, haut = 0) {
      for (let k = 0; k < 3; k++) { const a = l[k]; if (a) zones[k].set(a[0], a[1] - haut, a[2], a[3] - haut); else zones[k].set(-1e4, -1e4, -9e3, -9e3); }
      u.uCadre.value.set(c.largeur, c.hauteur, marge, l.length ? force : 0);
    },
    theme() {
      const p = c.teintes.papier.clone().convertLinearToSRGB(); u.uPapier.value.set(p.r, p.g, p.b);
      encreOmbre.set(...(c.sombre ? [9 / 255, 9 / 255, 15 / 255] : [22 / 255, 24 / 255, 40 / 255])); matNappe.uniforms.dens.value = c.sombre ? 1.5 : 1.1;
    },
    recevoir(m, l, p) { plan.copy(m); etendue.set(l, p); },
    dessiner() {
      let min = 1e9, max = 0, z, i, k;
      const m = Math.min(b.limite, n);
      for (i = 0; i < m; i++) { k = i * 4; if (ton[k + 3] < .004) continue; z = pos[k] * pos[k] + pos[k + 1] * pos[k + 1] + pos[k + 2] * pos[k + 2] - pos[k + 3] * pos[k + 3]; rangs[i] = z; if (z < min) min = z; if (z > max) max = z; }
      const e = (CASES - 1) / Math.max(max - min, 1e-4);
      compte.fill(0); nb = 0;
      for (i = 0; i < m; i++) { if (ton[i * 4 + 3] < .004) { cases[i] = 65535; continue; } k = ((max - rangs[i]) * e) | 0; cases[i] = k; compte[k + 1]++; nb++; }
      for (k = 0; k < CASES; k++) compte[k + 1] += compte[k];
      const r = rang.array; for (i = 0; i < m; i++) if (cases[i] !== 65535) r[compte[cases[i]]++] = i;
      rang.needsUpdate = true; geo.instanceCount = nb; tPos.needsUpdate = true;
      const p = c.camera.projectionMatrix.elements; u.uProf.value.set(p[10], p[14]);
      u.uOeil.value.set(oeil.focale, oeil.net, oeil.ouverture, oeil.avant);
      for (k = 0; k < u.uPorteuses.value; k++) { i = porteuses[k] * 4; u.uPorte.value[k].set(pos[i], pos[i + 1], pos[i + 2], pos[i + 3]); } u.uBrume.value.fromArray(oeil.brume); u.uProche.value.fromArray(oeil.proche); u.uForce.value.set(oeil.contact, oeil.portee);
      nappe.visible = b.force > .002;
      if (nappe.visible) {
        matNappe.uniforms.k.value = b.force;
        nappe.matrix.copy(c.camera.matrixWorld).multiply(inverse.copy(plan).invert()); inverse.makeScale(etendue.x, 1, etendue.y); nappe.matrix.multiply(inverse); nappe.matrixWorldNeedsUpdate = true;
        c.rendu.setRenderTarget(cible); c.rendu.clear(); c.rendu.render(sceneOmbre, vueOmbre); c.rendu.setRenderTarget(null);
      }
      return nb;
    },
    detruire() { [tPos, tTon, tVoisines, cible, geo, carre, matTache, matNappe].forEach((x) => x.dispose()); }
  };
  b.theme();
  return b;
}

export function batonnets3D(c, n, couleur) {
  const T = c.T, mat = c.matiere(couleur), g = new T.CylinderGeometry(1, 1, 1, c.tactile ? 14 : 22, 1, true);
  const m = new T.InstancedMesh(g, mat, n); m.instanceMatrix.setUsage(T.DynamicDrawUsage); m.frustumCulled = false; m.renderOrder = 1; m.count = 0; c.scene.add(m);
  /* le bâtonnet s'assombrit là où il entre dans la bille */
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vLong;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLong = position.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLong;')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nfloat bo = 1. - .62 * smoothstep(.1, .5, abs(vLong)); reflectedLight.directDiffuse *= bo; reflectedLight.indirectDiffuse *= bo; reflectedLight.indirectSpecular *= bo;');
  };
  mat.customProgramCacheKey = () => 'synboli-batonnets';
  const o = new T.Object3D(), de = new T.Vector3(), a = new T.Vector3(), haut = new T.Vector3(0, 1, 0), inverse = new T.Matrix4();
  let k = 0;
  return {
    maille: m, matiere: mat,
    debut() { k = 0; },
    /* de la bille i à la bille j du tableau pos ; part : longueur posée, de 0 à 1, à partir de i */
    poser(pos, i, j, rayon, part = 1) {
      if (k >= n || part <= .001) return;
      de.set(pos[i * 4], pos[i * 4 + 1], pos[i * 4 + 2]); a.set(pos[j * 4], pos[j * 4 + 1], pos[j * 4 + 2]).sub(de);
      const l = a.length(); if (l < 1e-4) return; a.divideScalar(l);
      o.position.copy(de).addScaledVector(a, l * part / 2); o.quaternion.setFromUnitVectors(haut, a); o.scale.set(rayon, l * part, rayon); o.updateMatrix(); m.setMatrixAt(k++, o.matrix);
    },
    fin() { m.count = k; m.visible = k > 0; if (!k) return; m.instanceMatrix.needsUpdate = true; m.matrixAutoUpdate = false; m.matrix.copy(c.camera.matrixWorld); m.matrixWorldNeedsUpdate = true; }
  };
}
