/* ==========================================================================
   Synboli, les deux offres et le défi matériau en trois dimensions (offres3d.js, module ES, sur socle3d.js)
   --------------------------------------------------------------------------
   1. Outils : ressorts, plaques arrondies, pose de la caméra
   2. Casier (Perform) : douze colonnes, huit rangées, une tige par essai possible ; à mener elle se lève, à écarter elle s'enfonce,
      déjà dans les données elle est de nuit. Une lame de verre passe quand le modèle recalcule. L'état vient d'offres.js (data-plan)
   3. Gabarit (Discover) : une plaque percée, un lobe par propriété ; les matériaux actuels ne passent pas ou traversent, le polymère
      conçu pour elle prend ses mesures et s'y ajuste. Les chaînes sont des cordes simulées ici, on peut les saisir et les lancer
   4. Bocal (Discover) : un kilogramme de granulés, versé au défilement, pesé sur une balance ; on peut saisir le bocal et le secouer
   5. Duo de l'accueil : un casier et un gabarit dans une seule toile, placés sous leurs textes
   6. Polymère du défi : construit bille après bille selon les réponses (challenge.js) ou selon la fiche d'exemple (accueil)
   7. Montage : data-offre3d="casier|gabarit|bocal|duo|defi|resultat|exemple"

   Aucun texte visible n'est écrit ici : tout vient du HTML. Valeurs et essais sont inventés, les légendes le disent
   Avec ?capture=1 ou en mouvement réduit, chaque scène pose directement son état final
   ========================================================================== */

import { monter3D, borne, melange, lisse, vers, alea, calme } from './socle3d.js';

const doc = document;
const TAU = Math.PI * 2;

/* 1. Outils */

/* ressorts en nombre : valeurs v, vitesses w, cibles c ; raideur et frottement au choix */
function ressorts(n, raideur, frein) {
  const v = new Float32Array(n), w = new Float32Array(n), c = new Float32Array(n);
  return { v, w, c, pas(dt) { for (let i = 0; i < n; i++) { w[i] += ((c[i] - v[i]) * raideur - w[i] * frein) * dt; v[i] += w[i] * dt; } }, poser() { v.set(c); w.fill(0); } };
}
/* un seul ressort, sans allocation */
const ressort = (v = 0) => ({ v, w: 0, c: v, pas(dt, raideur, frein) { this.w += ((this.c - this.v) * raideur - this.w * frein) * dt; this.v += this.w * dt; return this.v; } });

function rectangle(T, l, h, r, cx = 0, cy = 0) {
  const s = new T.Shape(), a = l / 2, b = h / 2;
  s.moveTo(cx - a + r, cy - b); s.lineTo(cx + a - r, cy - b); s.absarc(cx + a - r, cy - b + r, r, -Math.PI / 2, 0, false);
  s.lineTo(cx + a, cy + b - r); s.absarc(cx + a - r, cy + b - r, r, 0, Math.PI / 2, false);
  s.lineTo(cx - a + r, cy + b); s.absarc(cx - a + r, cy + b - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(cx - a, cy - b + r); s.absarc(cx - a + r, cy - b + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

/* sol qui ne montre que l'ombre portée ; plus appuyée de nuit, où la page est sombre */
function solOmbre(c, force = .17) {
  const T = c.T, m = new T.ShadowMaterial({ opacity: force }), s = new T.Mesh(new T.PlaneGeometry(60, 60), m);
  s.rotation.x = -Math.PI / 2; s.receiveShadow = true; s.renderOrder = -1;
  s.regler = () => { m.opacity = c.sombre ? force * 2.1 : force; }; s.regler();
  return s;
}

/* recule la caméra jusqu'à ce qu'une boîte (largeur, hauteur apparentes) tienne dans la toile */
function cadrer(c, cible, direction, largeur, hauteur) {
  const cam = c.camera, demi = Math.tan(cam.fov * Math.PI / 360);
  const d = Math.max(hauteur / 2 / demi, largeur / 2 / (demi * cam.aspect));
  cam.position.copy(direction).normalize().multiplyScalar(d).add(cible); cam.lookAt(cible); cam.updateMatrixWorld();
  return d;
}

/* décale l'image dans la toile sans déformer la perspective : dx, dy en fraction de la toile */
function decaler(c, dx, dy) {
  if (!dx && !dy) { c.camera.clearViewOffset(); return; }
  c.camera.setViewOffset(c.largeur, c.hauteur, -dx * c.largeur, -dy * c.hauteur, c.largeur, c.hauteur);
}

/* 2. Casier */

function creerCasier(c, o) {
  const T = c.T, { cols, lignes, textes } = { ...o }, N = cols * lignes, fin = !c.tactile && !o.leger;
  const PAS = .64, R = .235, TROU = R + .075, MARGE = .62, EPAIS = .74, B = .035;
  const L = (cols - 1) * PAS + MARGE * 2, P = (lignes - 1) * PAS + MARGE * 2;
  const groupe = new T.Group(), px = (i) => ((i % cols) - (cols - 1) / 2) * PAS, pz = (i) => (Math.floor(i / cols) - (lignes - 1) / 2) * PAS;

  /* plaque percée ; l'intérieur des trous est assombri dans la géométrie, c'est ce qui les creuse */
  const forme = rectangle(T, L - B * 2, P - B * 2, .3), seg = fin ? 15 : 9;
  for (let i = 0; i < N; i++) { const t = new T.Path(); t.absarc(px(i), -pz(i), TROU, 0, TAU, true); forme.holes.push(t); }
  const geo = new T.ExtrudeGeometry(forme, { depth: EPAIS - B * 2, bevelEnabled: true, bevelThickness: B, bevelSize: B, bevelSegments: fin ? 2 : 1, curveSegments: seg, steps: 1 });
  geo.rotateX(-Math.PI / 2); geo.translate(0, -EPAIS + B, 0);
  const pos = geo.attributes.position, creux = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const col = Math.round(x / PAS + (cols - 1) / 2), li = Math.round(z / PAS + (lignes - 1) / 2);
    const dans = col >= 0 && col < cols && li >= 0 && li < lignes && Math.hypot(x - (col - (cols - 1) / 2) * PAS, z - (li - (lignes - 1) / 2) * PAS) < TROU + .01;
    const f = dans ? melange(.9, .16, borne((-y - .01) / .2)) : 1; creux[i * 3] = creux[i * 3 + 1] = creux[i * 3 + 2] = f;
  }
  geo.setAttribute('color', new T.BufferAttribute(creux, 3));
  const mPlaque = c.matiere(c.teintes.sable); mPlaque.vertexColors = true;
  const plaque = new T.Mesh(geo, mPlaque); plaque.receiveShadow = true; groupe.add(plaque);
  /* l'ombre portée vient d'un bloc plein et invisible : la plaque percée n'est dessinée qu'une fois */
  const mBloc = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), bloc = new T.Mesh(new T.BoxGeometry(L - .1, EPAIS - .12, P - .1), mBloc);
  bloc.position.y = -EPAIS / 2 - .05; bloc.castShadow = true; groupe.add(bloc);
  const mFond = new T.MeshBasicMaterial({ color: 0x14151e }), fond = new T.Mesh(new T.PlaneGeometry(L - .5, P - .5), mFond);
  fond.rotation.x = -Math.PI / 2; fond.position.y = -EPAIS + .03; groupe.add(fond);

  /* tiges : un fût étiré en hauteur et une tête ronde, chacun dessiné en un appel */
  const tours = fin ? 20 : 11, tete = new T.SphereGeometry(R, tours, fin ? 6 : 4, 0, TAU, 0, Math.PI / 2 + .22), fut = new T.CylinderGeometry(R, R, 1, tours, 1, true);
  fut.translate(0, -.5, 0);
  const mTige = c.matiere(0xffffff), tetes = new T.InstancedMesh(tete, mTige, N), futs = new T.InstancedMesh(fut, mTige, N);
  const teinte = new T.Color(), matrice = new T.Matrix4();
  [tetes, futs].forEach((m) => { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; for (let i = 0; i < N; i++) m.setColorAt(i, teinte.set(0xffffff)); m.instanceMatrix.setUsage(T.DynamicDrawUsage); groupe.add(m); });

  /* graduations imprimées sur la plaque, comme sur une microplaque de laboratoire : lettres, chiffres, noms des axes */
  let decal = null;
  if (textes) {
    const k = doc.createElement('canvas'), e = c.tactile ? 110 : 190; k.width = Math.round(L * e); k.height = Math.round(P * e);
    const x = k.getContext('2d'), tx = new T.CanvasTexture(k); tx.anisotropy = 8; tx.colorSpace = T.SRGBColorSpace;
    decal = new T.Mesh(new T.PlaneGeometry(L, P), new T.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    decal.rotation.x = -Math.PI / 2; decal.position.y = .003; groupe.add(decal);
    decal.imprimer = () => {
      x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, k.width, k.height); x.setTransform(e, 0, 0, e, k.width / 2, k.height / 2);
      x.fillStyle = 'rgba(39,40,54,.72)'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = '400 .135px "Plex Mono", monospace'; x.letterSpacing = '0px';
      for (let i = 0; i < cols; i++) x.fillText(String(i + 1), (i - (cols - 1) / 2) * PAS, -P / 2 + .19);
      for (let i = 0; i < lignes; i++) x.fillText('ABCDEFGH'[i], -L / 2 + .2, (i - (lignes - 1) / 2) * PAS);
      x.font = '500 .17px Figtree, sans-serif'; x.textAlign = 'left'; x.fillText(textes[0] || '', -L / 2 + MARGE - R, P / 2 - .17);
      x.save(); x.translate(L / 2 - .17, P / 2 - MARGE + R); x.rotate(-Math.PI / 2); x.fillText(textes[1] || '', 0, 0); x.restore();
      tx.needsUpdate = true;
    };
    decal.imprimer(); if (doc.fonts) Promise.all([doc.fonts.load('500 20px Figtree'), doc.fonts.load('400 20px "Plex Mono"')]).then(() => { decal.imprimer(); c.dessiner(); }, () => {});
  }

  /* lame de verre : le modèle qui passe */
  const mLame = c.matiere(c.teintes.acier, { verre: true, opacite: .34 }), lame = new T.Mesh(new T.ExtrudeGeometry(rectangle(T, P - .1, 1.75, .16), { depth: .05, bevelEnabled: true, bevelSize: .02, bevelThickness: .02, bevelSegments: 2, curveSegments: 6 }), mLame);
  lame.rotation.y = Math.PI / 2; lame.visible = false; lame.renderOrder = 3; groupe.add(lame);
  let balayage = -1, duree = 1.6;

  /* états : 0 à écarter, 1 à mener, 2 déjà connu, 3 encore à juger ; force de 0 à 1 selon ce que le modèle attend */
  const h = ressorts(N, 190, 15), etat = new Uint8Array(N).fill(3), voulu = new Uint8Array(N).fill(3), force = new Float32Array(N), attente = new Float32Array(N);
  const tr = new Float32Array(N * 3), tons = [0, 1, 2, 3].map(() => new T.Color());
  const hauteur = (e, f) => (e === 1 ? .46 + f * .92 : e === 2 ? .1 : e === 3 ? .16 : -.2);
  function theme(t) {
    mPlaque.color.copy(t.sable).multiplyScalar(c.sombre ? .92 : 1); mLame.color.copy(t.acier); mFond.color.set(c.sombre ? 0x0e0f16 : 0x1c1d28);
    tons[0].copy(t.sable).lerp(t.grisChaud, c.sombre ? .34 : .2); tons[1].copy(t.cuivre); tons[2].copy(c.sombre ? tons[2].set('#3a3d52') : t.nuit); tons[3].copy(t.blanc);
    if (decal) decal.material.opacity = c.sombre ? .9 : 1;
    for (let i = 0; i < N; i++) peindre(i, 1);
    [tetes, futs].forEach((m) => { m.instanceColor.needsUpdate = true; });
  }
  function peindre(i, k) {
    const e = tons[etat[i]], a = i * 3; tr[a] += (e.r - tr[a]) * k; tr[a + 1] += (e.g - tr[a + 1]) * k; tr[a + 2] += (e.b - tr[a + 2]) * k;
    teinte.setRGB(tr[a], tr[a + 1], tr[a + 2]); tetes.setColorAt(i, teinte); futs.setColorAt(i, teinte);
  }
  function placer(i, y) {
    matrice.makeTranslation(px(i), y, pz(i)); tetes.setMatrixAt(i, matrice);
    matrice.makeScale(1, y + .5, 1).setPosition(px(i), y, pz(i)); futs.setMatrixAt(i, matrice);
  }
  const houle = { x: 99, z: 99, force: 0, cible: 0 };
  function image(dt) {
    if (balayage >= 0) {
      balayage += dt / duree; const p = balayage < 1 ? balayage * balayage * (3 - 2 * balayage) : 1, x = melange(-L / 2 - .5, L / 2 + .5, p);
      lame.visible = balayage < 1; lame.position.set(x - .025, .74, 0); mLame.opacity = .34 * Math.min(1, balayage * 8, (1 - balayage) * 8);
      for (let i = 0; i < N; i++) if (attente[i] > 90 && px(i) < x) attente[i] = 0;
      if (balayage >= 1) balayage = -1;
    }
    houle.force = vers(houle.force, houle.cible, 8, dt);
    for (let i = 0; i < N; i++) {
      if (attente[i] > 0 && attente[i] < 90) attente[i] = Math.max(0, attente[i] - dt);
      if (!attente[i]) etat[i] = voulu[i];
      const dx = px(i) - houle.x, dz = pz(i) - houle.z, g = Math.exp(-(dx * dx + dz * dz) / .55) * houle.force;
      h.c[i] = hauteur(etat[i], force[i]) + g * (etat[i] === 1 ? .16 : .3);
    }
    const n = dt > .02 ? 2 : 1; for (let k = 0; k < n; k++) h.pas(dt / n);
    const k = 1 - Math.exp(-9 * dt); for (let i = 0; i < N; i++) { placer(i, h.v[i]); peindre(i, k); }
    tetes.instanceMatrix.needsUpdate = futs.instanceMatrix.needsUpdate = tetes.instanceColor.needsUpdate = futs.instanceColor.needsUpdate = true;
  }
  /* sphère englobante posée à la main : les tiges bougent, le lancer de rayon doit toujours les voir */
  tetes.boundingSphere = new T.Sphere(new T.Vector3(), L); futs.boundingSphere = new T.Sphere(new T.Vector3(), L);
  theme(c.teintes); for (let i = 0; i < N; i++) { h.v[i] = h.c[i] = hauteur(3, 0); peindre(i, 1); placer(i, h.v[i]); }
  return {
    groupe, L, P, EPAIS, N, px, pz, h, tetes, futs, theme, image, houle, imprimer: decal && decal.imprimer,
    /* nouvel état pour toutes les tiges ; retard(i) en secondes, ou « lame » pour attendre le passage du modèle */
    definir(e, f, retard) {
      for (let i = 0; i < N; i++) { voulu[i] = e[i]; force[i] = f[i]; if (e[i] !== etat[i] || retard === 'lame') attente[i] = retard === 'lame' ? 99 : retard ? retard(i) : 0; }
      if (retard === 'lame') { balayage = 0; }
    },
    vitesse(s) { duree = s; },
    pousser(i, v) { h.w[i] += v; },
    poser() { attente.fill(0); balayage = -1; lame.visible = false; for (let i = 0; i < N; i++) { etat[i] = voulu[i]; h.c[i] = hauteur(etat[i], force[i]); } h.poser(); for (let i = 0; i < N; i++) { placer(i, h.v[i]); peindre(i, 1); }
      [tetes, futs].forEach((m) => { m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; }); }
  };
}

/* ouverture de Perform : le casier entier, relié au plan d'essais d'offres.js */
function sceneCasier(c) {
  const T = c.T, racine = c.boite.closest('[data-plan]'), plan = racine && racine.synboliPlan; if (!plan) throw new Error('plan absent');
  const textes = ['x', 'y'].map((a) => { const n = racine.querySelector('.per-plan__axe--' + a); return n ? n.textContent.trim() : ''; });
  const casier = creerCasier(c, { cols: 12, lignes: 8, textes }), pivot = new T.Group(), sol = solOmbre(c); pivot.add(casier.groupe); sol.position.y = -casier.EPAIS;
  const contact = c.ombre(casier.L * 1.3, casier.P * 1.42, .3); contact.position.y = -casier.EPAIS + .004; casier.groupe.add(contact); c.scene.add(pivot, sol);
  const e = new Uint8Array(96), f = new Float32Array(96), cible = new T.Vector3(0, -.05, 0), dir = new T.Vector3(0, .74, 1), rayon = new T.Raycaster(), point = new T.Vector2(), plat = new T.Plane(new T.Vector3(0, 1, 0), -.3), ici = new T.Vector3();
  const repere = new T.Mesh(new T.TorusGeometry(.33, .022, 8, 36), new T.MeshBasicMaterial({ color: c.teintes.encre, toneMapped: false })); repere.rotation.x = Math.PI / 2; repere.visible = false; casier.groupe.add(repere);
  let base = -.42, lue = -1, dernierX = 9, dernierY = 9, entree = c.calme ? 0 : .9, y0 = entree ? 1 : 0;
  const lire = () => { const s = plan.etat(); for (let i = 0; i < 96; i++) { e[i] = s.etats[i]; f[i] = s.forces[i]; } return s; };
  const oublier = plan.ecouter((quoi, i) => {
    if (quoi === 'lue') { lue = i == null ? -1 : i; return; }
    lire(); if (c.calme) { casier.definir(e, f); casier.poser(); c.dessiner(); return; }
    entree = 0;
    if (quoi === 'lance') { casier.vitesse(1.05); casier.definir(e, f, 'lame'); casier.pousser(i, 9); }
    else casier.definir(e, f, (k) => { const r = plan.rang(k); return r < 0 ? 0 : r * .012; });
  });
  /* entrée : les données seules, puis le modèle passe et le plan se lève */
  lire(); if (c.calme) casier.definir(e, f); else casier.definir(Uint8Array.from(e, (x) => (x === 2 ? 2 : 3)), f);
  casier.poser();

  /* un clic sans glisser mène l'essai visé */
  let bx = 0, by = 0, bas = false;
  const appui = (ev) => { bx = ev.clientX; by = ev.clientY; bas = !ev.button; };
  const leve = (ev) => { if (!bas) return; bas = false; if (Math.hypot(ev.clientX - bx, ev.clientY - by) > 7) return; const i = viser(ev); if (i >= 0) plan.lancer(i); };
  function viser(ev) {
    if (ev) { const r = c.rendu.domElement.getBoundingClientRect(); point.set((ev.clientX - r.left) / r.width * 2 - 1, 1 - (ev.clientY - r.top) / r.height * 2); } else point.set(c.pointeur.brutX, c.pointeur.brutY);
    rayon.setFromCamera(point, c.camera); const t = rayon.intersectObjects([casier.tetes, casier.futs], false)[0]; return t ? t.instanceId : -1;
  }
  c.boite.addEventListener('pointerdown', appui); c.boite.addEventListener('pointerup', leve);
  const poseLue = () => { repere.visible = lue >= 0; if (lue >= 0) repere.position.set(casier.px(lue), Math.max(.02, casier.h.v[lue] - .02), casier.pz(lue)); };
  return {
    taille(l, h) {
      const etroit = l < 620; base = etroit ? -.32 : -.42; dir.set(0, etroit ? .92 : .76, 1);
      cadrer(c, cible, dir, etroit ? casier.L * 1.25 : casier.L * 1.24, etroit ? 7.2 : 7); decaler(c, 0, etroit ? 0 : -.045);
    },
    image(dt) {
      const p = c.pointeur, bouge = p.brutX !== dernierX || p.brutY !== dernierY;
      if (p.dedans && !c.tour.saisi && !c.tactile) {
        if (bouge) { dernierX = p.brutX; dernierY = p.brutY; const i = viser(); if (i !== lue) plan.lire(i < 0 ? null : i); c.boite.classList.toggle('vise-essai', i >= 0); }
        rayon.setFromCamera(point.set(p.brutX, p.brutY), c.camera); if (rayon.ray.intersectPlane(plat, ici)) { casier.groupe.worldToLocal(ici); casier.houle.x = ici.x; casier.houle.z = ici.z; }
        casier.houle.cible = 1;
      } else { casier.houle.cible = 0; if (dernierX !== 9) { dernierX = dernierY = 9; if (!c.tactile) plan.lire(null); } }
      if (entree) { entree = Math.max(0, entree - dt); if (!entree) { lire(); casier.vitesse(1.9); casier.definir(e, f, 'lame'); } }
      y0 = vers(y0, 0, 3.2, dt);
      pivot.rotation.y = base + c.tour.x + p.x * .06 - y0 * .5; pivot.rotation.x = c.tour.y * .45 - p.y * .025; pivot.position.y = y0 * .9;
      casier.image(dt); poseLue();
    },
    fixe() { pivot.rotation.set(0, base, 0); pivot.position.y = 0; poseLue(); },
    theme(t) { casier.theme(t); sol.regler(); repere.material.color.copy(t.encre); },
    detruire() { oublier(); c.boite.removeEventListener('pointerdown', appui); c.boite.removeEventListener('pointerup', leve); }
  };
}

/* 3. Gabarit */

const COL = .15;
/* place les lobes l'un après l'autre, en léger zigzag, centrés sur zéro */
function mesures(r, x, y) {
  const n = r.length; x[0] = 0; for (let i = 1; i < n; i++) x[i] = x[i - 1] + r[i - 1] + r[i] + .06;
  const m = (x[0] - r[0] + x[n - 1] + r[n - 1]) / 2; for (let i = 0; i < n; i++) { x[i] -= m; y[i] = i % 2 ? -.15 : .15; }
}
/* contour de l'ouverture : l'union des lobes et des cols qui les relient, avec un congé à chaque raccord */
function contour(T, r, x, y, jeu, points) {
  const n = r.length, a = x[0] - r[0] - jeu, b = x[n - 1] + r[n - 1] + jeu, haut = [], bas = [], RAC = .11;
  const unir = (p, q) => { const d = RAC - Math.abs(p - q); return Math.max(p, q) + (d > 0 ? d * d / (4 * RAC) : 0); };
  for (let k = 0; k <= points; k++) {
    const u = melange(a, b, (1 - Math.cos(Math.PI * k / points)) / 2 * .5 + k / points * .5); let h = -9, l = -9;
    for (let i = 0; i < n; i++) {
      const R = r[i] + jeu, d = R * R - (u - x[i]) * (u - x[i]); if (d > 0) { const e = Math.sqrt(d); h = unir(h, y[i] + e); l = unir(l, e - y[i]); }
      if (i < n - 1 && u >= x[i] && u <= x[i + 1]) { const c = melange(y[i], y[i + 1], lisse(x[i], x[i + 1], u)); h = unir(h, c + COL + jeu); l = unir(l, COL + jeu - c); }
    }
    if (h < -5) { h = y[k < points / 2 ? 0 : n - 1]; l = -h; }
    haut.push([u, h]); bas.push([u, -l]);
  }
  const c = new T.Path(); haut.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); for (let k = points - 1; k > 0; k--) c.lineTo(bas[k][0], bas[k][1]); c.closePath();
  return c;
}

const NP = 5, NB = NP * 2 - 1;          /* propriétés, billes par chaîne (lobes et cols) */
function creerGabarit(c, o) {
  const T = c.T, fin = !c.tactile && !o.leger, groupe = new T.Group();
  const W = 6.5, H = 3, E = .62, B = .05, CY = 1.56, TOUR = [.4, .4, .4, .4, .4], MAT = o.materiaux || [];
  const spec = ressorts(NP, 220, 22), trouX = new Float32Array(NP), trouY = new Float32Array(NP);
  for (let i = 0; i < NP; i++) spec.c[i] = spec.v[i] = (o.spec || TOUR)[i];

  /* la plaque : rouverte à chaque réglage */
  const mPlaque = c.matiere(c.teintes.sable), plaque = new T.Mesh(new T.BufferGeometry(), mPlaque), socleP = new T.Group(); plaque.castShadow = plaque.receiveShadow = true; socleP.add(plaque); groupe.add(socleP);
  let k = null, x = null, tx = null, decal = null; const noms = o.noms || [];
  if (noms.length) {
    k = doc.createElement('canvas'); k.width = c.tactile ? 1024 : 1664; k.height = c.tactile ? 80 : 128; x = k.getContext('2d'); tx = new T.CanvasTexture(k); tx.anisotropy = 8; tx.colorSpace = T.SRGBColorSpace;
    decal = new T.Mesh(new T.PlaneGeometry(W, W * k.height / k.width), new T.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    decal.position.set(0, .36, E / 2 + .003); socleP.add(decal);
  }
  function percer() {
    mesures(spec.v, trouX, trouY);
    const f = rectangle(T, W - B * 2, H - B * 2, .3); f.holes.push(contour(T, spec.v, trouX, trouY, B + .012, fin ? 150 : 90));
    const g = new T.ExtrudeGeometry(f, { depth: E - B * 2, bevelEnabled: true, bevelThickness: B, bevelSize: B, bevelSegments: fin ? 3 : 2, curveSegments: fin ? 10 : 6, steps: 1 }); g.translate(0, 0, -E / 2 + B);
    /* H / 2 est le milieu de la plaque, l'ouverture se lit à hauteur CY */
    const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + CY); g.computeVertexNormals();
    plaque.geometry.dispose(); plaque.geometry = g;
    if (decal) { const e = k.width / W; x.clearRect(0, 0, k.width, k.height); x.font = `500 ${.165 * e}px Figtree, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = 'rgba(39,40,54,.78)'; 
      /* chaque nom sous son lobe, écartés s'ils se touchent */
      const l = noms.map((n) => x.measureText(n).width / e / 2 + .09), p = [...trouX]; for (let t = 0; t < 24; t++) for (let i = 1; i < p.length; i++) { const d = l[i - 1] + l[i] - (p[i] - p[i - 1]); if (d > 0) { p[i - 1] -= d / 2; p[i] += d / 2; } }
      noms.forEach((n, i) => x.fillText(n, k.width / 2 + p[i] * e, k.height / 2)); tx.needsUpdate = true; }
  }

  /* les chaînes : cinq lobes et quatre cols, reliés par des contraintes de distance (dynamique par positions) */
  const NC = MAT.length, N = NC * NB, X = new Float32Array(N * 3), V = new Float32Array(N * 3), P = new Float32Array(N * 3), C = new Float32Array(N * 3), R = new Float32Array(N), masse = new Float32Array(N);
  const mode = new Uint8Array(NC), rayons = MAT.map((m) => { const r = ressorts(NP, 160, 13); r.c.set(m.r); r.poser(); return r; }), liens = new Float32Array(NC * 8), ecarts = new Float32Array(NC * 3), lx = new Float32Array(NP), ly = new Float32Array(NP);
  const LIBRE = 0, PILOTE = 1, POSE = 2;
  function etalonner(q) {
    const r = rayons[q].v; mesures(r, lx, ly);
    for (let i = 0; i < NB; i++) { const j = q * NB + i; R[j] = i % 2 ? COL - .02 : r[i / 2]; masse[j] = i % 2 ? 1 : .45; }
    for (let i = 0; i < NP - 1; i++) { const d = Math.hypot(lx[i + 1] - lx[i], ly[i + 1] - ly[i]) / 2; liens[q * 8 + i * 2] = liens[q * 8 + i * 2 + 1] = d; if (i < NP - 2) ecarts[q * 3 + i] = (lx[i + 2] - lx[i]) * .9; }
  }
  const saisie = { q: -1, j: -1, x: 0, y: 0, z: 0 }, impact = ressort(0);
  let essai = -1;                       /* chaîne en train d'entrer dans l'ouverture : elle bute sur le bord si un lobe est trop gros */
  const butee = (i) => { const r = R[essai * NB + i * 2], t = spec.v[i] + .012; return r > t ? E / 2 + Math.sqrt(r * r - t * t) : -9; };
  function pas(h) {
    for (let j = 0; j < N; j++) {
      const q = (j / NB) | 0, a = j * 3, m = mode[q];
      if (m === LIBRE) V[a + 1] -= 13 * h;
      else { const kk = m === POSE ? 900 : 120, d = m === POSE ? 46 : 17; for (let e = 0; e < 3; e++) V[a + e] += ((C[a + e] - X[a + e]) * kk - V[a + e] * d) * h; }
      if (saisie.j === j) { V[a] += ((saisie.x - X[a]) * 260 - V[a] * 24) * h; V[a + 1] += ((saisie.y - X[a + 1]) * 260 - V[a + 1] * 24 + 13) * h; V[a + 2] += ((saisie.z - X[a + 2]) * 260 - V[a + 2] * 24) * h; }
      for (let e = 0; e < 3; e++) P[a + e] = X[a + e] + V[a + e] * h;
    }
    for (let it = 0; it < 5; it++) {
      for (let q = 0; q < NC; q++) {
        if (mode[q] !== LIBRE) continue;
        for (let i = 0; i < 8; i++) lier(q * NB + i, q * NB + i + 1, liens[q * 8 + i], false);
        for (let i = 0; i < 3; i++) lier(q * NB + i * 2, q * NB + i * 2 + 4, ecarts[q * 3 + i], true);
      }
      for (let j = 0; j < N; j++) {
        const q = (j / NB) | 0, a = j * 3, r = R[j]; if (mode[q] === POSE) continue;
        if (q === essai) { if (!((j - q * NB) % 2)) { const b = butee((j - q * NB) / 2); if (P[a + 2] < b) { if (it === 0 && V[a + 2] < -1) impact.w -= .12; P[a + 2] = b; } } continue; }
        if (P[a + 1] < r) P[a + 1] = r;
        /* bords du plateau, dans le repère de la caméra : rien ne sort de l'image ni ne passe devant les réglages */
        const vx = P[a] * CB + P[a + 2] * SB, vz = P[a + 2] * CB - P[a] * SB, nx = borne(vx, BORDS[0] + r, BORDS[1] - r), nz = borne(vz, -2.7, BORDS[2] - r);
        if (nx !== vx || nz !== vz) { P[a] = nx * CB - nz * SB; P[a + 2] = nz * CB + nx * SB; }
        if (Math.abs(P[a]) < W / 2 + r * .6 && P[a + 1] < H + .06 + r * .6 && Math.abs(P[a + 2]) < E / 2 + r) {
          const dessus = H + .06 + r - P[a + 1], face = E / 2 + r - Math.abs(P[a + 2]);
          if (dessus < face) P[a + 1] += dessus; else P[a + 2] = X[a + 2] >= 0 ? E / 2 + r : -E / 2 - r;
        }
        for (let l = j + 1; l < N; l++) {
          const s = (l / NB) | 0; if (s === q || mode[s] !== LIBRE) continue; const b = l * 3, dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2], t = r + R[l], d2 = dx * dx + dy * dy + dz * dz;
          if (d2 < t * t && d2 > 1e-6) { const d = Math.sqrt(d2), f = (t - d) / d * .5; P[a] -= dx * f; P[a + 1] -= dy * f; P[a + 2] -= dz * f; P[b] += dx * f; P[b + 1] += dy * f; P[b + 2] += dz * f; }
        }
      }
    }
    for (let j = 0; j < N; j++) {
      const a = j * 3, sol = mode[(j / NB) | 0] === LIBRE && P[a + 1] < R[j] + .012, f = sol ? Math.exp(-5.5 * h) : Math.exp(-.5 * h);
      V[a] = (P[a] - X[a]) / h * f; V[a + 1] = (P[a + 1] - X[a + 1]) / h; V[a + 2] = (P[a + 2] - X[a + 2]) / h * f; if (sol && V[a + 1] > 0) V[a + 1] *= .5;
      X[a] = P[a]; X[a + 1] = P[a + 1]; X[a + 2] = P[a + 2];
    }
  }
  const BORDS = o.bords || [-3.35, 3.7, 3.1]; let CB = Math.cos(o.angle || 0), SB = Math.sin(o.angle || 0);
  function lier(i, j, d, mini) {
    const a = i * 3, b = j * 3, dx = P[b] - P[a], dy = P[b + 1] - P[a + 1], dz = P[b + 2] - P[a + 2], l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-5; if (mini && l > d) return;
    const wa = masse[i], wb = masse[j], f = (l - d) / l / (wa + wb) * (mini ? .35 : 1);
    P[a] += dx * f * wa; P[a + 1] += dy * f * wa; P[a + 2] += dz * f * wa; P[b] -= dx * f * wb; P[b + 1] -= dy * f * wb; P[b + 2] -= dz * f * wb;
  }

  /* dessin */
  const geo = new T.SphereGeometry(1, fin ? 30 : 18, fin ? 20 : 12), mat = c.matiere(0xffffff), billes = N ? new T.InstancedMesh(geo, mat, N) : null, m4 = new T.Matrix4(), col = new T.Color();
  if (billes) { billes.castShadow = billes.receiveShadow = true; billes.frustumCulled = false; billes.instanceMatrix.setUsage(T.DynamicDrawUsage); groupe.add(billes); }
  function theme(t) {
    mPlaque.color.copy(t.sable).multiplyScalar(c.sombre ? .92 : 1); if (!billes) return;
    MAT.forEach((m, q) => { for (let i = 0; i < NB; i++) billes.setColorAt(q * NB + i, col.copy(t[i % 2 ? (i === 3 && m.bore ? 'carmin' : m.col) : m.ton])); }); billes.instanceColor.needsUpdate = true;
  }
  function dessiner() { for (let j = 0; j < N; j++) { const a = j * 3; m4.makeScale(R[j], R[j], R[j]).setPosition(X[a], X[a + 1], X[a + 2]); billes.setMatrixAt(j, m4); } if (billes) billes.instanceMatrix.needsUpdate = true; }

  /* récit : chaque geste est une fonction qui rend la main à chaque image */
  const poseLay = (q, z, s = 1, haut = 0) => { /* cible : la chaîne devant l'ouverture, à distance z ; s de 0 (ses propres mesures) à 1 (celles de l'ouverture) */
    mesures(rayons[q].v, lx, ly);
    for (let i = 0; i < NB; i++) { const a = (q * NB + i) * 3, u = i >> 1, v = i % 2; const bx = v ? (lx[u] + lx[u + 1]) / 2 : lx[u], by = v ? 0 : ly[u], hx = v ? (trouX[u] + trouX[u + 1]) / 2 : trouX[u], hy = v ? 0 : trouY[u];
      C[a] = melange(bx, hx, s); C[a + 1] = CY + haut + melange(by, hy, s); C[a + 2] = z; } };
  const loin = (q) => { let d = 0; for (let j = q * NB; j < (q + 1) * NB; j++) { const a = j * 3; d = Math.max(d, Math.abs(X[a] - C[a]) + Math.abs(X[a + 1] - C[a + 1]) + Math.abs(X[a + 2] - C[a + 2])); } return d; };
  const lancer = (q, vx, vy, vz) => { for (let j = q * NB; j < (q + 1) * NB; j++) { V[j * 3] += vx; V[j * 3 + 1] += vy; V[j * 3 + 2] += vz * (.7 + .6 * ((j * 7) % 5) / 5); } };
  function* attendre(s) { let t = 0; while (t < s) t += yield; }
  function* approcher(q, z, s, limite = 1.1) { let t = 0; do { poseLay(q, z, s); t += yield; } while (loin(q) > .16 && t < limite); }
  function* lever(q) {
    mode[q] = PILOTE; if (X[q * NB * 3 + 2] < 0 && X[q * NB * 3 + 1] < H) { let t = 0; while (t < .55) { poseLay(q, t < .3 ? -1.3 : .2, 0, 2.6); t += yield; } }
    yield* approcher(q, 1.75, .3);
  }
  function* essayer(q) {
    yield* lever(q); yield* attendre(.12); essai = q; let t = 0, bloque = false; for (let i = 0; i < NP; i++) if (butee(i) > 0) bloque = true;
    while (t < .5) { poseLay(q, melange(1.75, bloque ? .1 : -1.7, lisse(0, .42, t)), 1); t += yield; }
    if (bloque) { yield* attendre(.16); for (let j = q * NB; j < (q + 1) * NB; j++) V[j * 3 + 2] = 0; lancer(q, .2, 2, 4.4); } else lancer(q, 0, 0, -1.2);
    mode[q] = LIBRE; essai = -1;
  }
  function* concevoir(q) {
    yield* lever(q); for (let i = 0; i < NP; i++) rayons[q].c[i] = spec.c[i] - .004;
    let t = 0; while (t < .75) { poseLay(q, 1.75, lisse(0, .6, t)); t += yield; }
    essai = q; t = 0; while (t < .34) { poseLay(q, melange(1.75, 0, lisse(0, .34, t)), 1); t += yield; }
    essai = -1; mode[q] = POSE; poseLay(q, 0, 1); impact.w -= .5;
  }
  const O = {
    groupe, E, W, H, CY, spec, impact, rayons, mode, X, R, NC, saisie, essayer, concevoir, attendre, lancer, theme, percer, recit: null, prises: 0,
    /* une chaîne lâchée devant l'ouverture tente sa chance */
    devant(q) { let mx = 0, my = 0, mz = 0; for (let i = 0; i < NP; i++) { const a = (q * NB + i * 2) * 3; mx += X[a] / NP; my += X[a + 1] / NP; mz += X[a + 2] / NP; } return Math.abs(mx) < 1.5 && Math.abs(my - CY) < 1.1 && mz > 0; },
    convient(q) { for (let i = 0; i < NP; i++) if (Math.abs(rayons[q].v[i] - spec.c[i]) > .05) return false; return true; },
    ejecter(q) { if (mode[q] === POSE) { mode[q] = LIBRE; lancer(q, .4, 2.4, 5.6); } },
    /* étend une chaîne au sol, enroulée de « courbe » radians à chaque maillon */
    poserSol(q, px, pz, a, courbe = 0) {
      etalonner(q); let x0 = 0, z0 = 0, cap = a - courbe * 4, mx = 0, mz = 0; const debut = q * NB;
      for (let i = 0; i < NB; i++) { const b = (debut + i) * 3; X[b] = x0; X[b + 1] = R[debut + i] + .01; X[b + 2] = z0; mx += x0 / NB; mz += z0 / NB; V[b] = V[b + 1] = V[b + 2] = 0; if (i < 8) { x0 += Math.cos(cap) * liens[q * 8 + i]; z0 += Math.sin(cap) * liens[q * 8 + i]; cap += courbe; } }
      for (let i = 0; i < NB; i++) { const b = (debut + i) * 3; X[b] += px - mx; X[b + 2] += pz - mz; } mode[q] = LIBRE;
    },
    /* au dessus de l'image, en attente */
    cacher(q) { etalonner(q); mode[q] = PILOTE; poseLay(q, 1.9, 0, 4.2); for (let j = q * NB * 3; j < (q + 1) * NB * 3; j++) { X[j] = C[j]; V[j] = 0; } },
    angle(a) { CB = Math.cos(a); SB = Math.sin(a); },
    installer(q) { rayons[q].c.set(spec.c); rayons[q].poser(); etalonner(q); mode[q] = POSE; poseLay(q, 0, 1); for (let j = q * NB * 3; j < (q + 1) * NB * 3; j++) { X[j] = C[j]; V[j] = 0; } },
    image(dt) {
      let bouge = 0; for (let i = 0; i < NP; i++) bouge = Math.max(bouge, Math.abs(spec.c[i] - spec.v[i]), Math.abs(spec.w[i]) * .05);
      if (bouge > .0012) { spec.pas(Math.min(dt, .033)); percer(); }
      if (O.recit && O.recit.next(dt).done) O.recit = null;
      for (let q = 0; q < NC; q++) { const r = rayons[q]; r.pas(Math.min(dt, .033)); etalonner(q); if (mode[q] === POSE) poseLay(q, 0, 1); }
      const n = Math.max(1, Math.min(6, Math.round(dt / .009))); for (let i = 0; i < n; i++) pas(dt / n || .001);
      impact.pas(Math.min(dt, .033), 260, 13); socleP.rotation.x = impact.v * .5; if (dt) dessiner();
    },
    simuler(s) { for (let q = 0; q < NC; q++) etalonner(q); for (let t = 0; t < s; t += .009) pas(.009); dessiner(); }
  };
  percer(); theme(c.teintes); for (let q = 0; q < NC; q++) etalonner(q); if (doc.fonts && decal) doc.fonts.load('500 20px Figtree').then(() => { percer(); c.dessiner(); }, () => {});
  return O;
}

const ACTUELS = [
  { ton: 'acier', col: 'nuit', r: [.52, .3, .47, .34, .53] },
  { ton: 'grisClair', col: 'grisChaud', r: [.27, .25, .28, .25, .27] }
];
const NOUVEAU = { ton: 'vert', col: 'nuit', bore: true, r: [.36, .36, .36, .36, .36] };
const versRayon = (v) => .29 + v * .023;

/* ouverture de Discover : le visiteur règle la spécification, les matériaux actuels essaient, le polymère conçu pour elle s'ajuste */
function sceneGabarit(c) {
  const T = c.T, racine = c.boite.closest('[data-specification]'), reglages = [...racine.querySelectorAll('[data-spec]')], phrases = [...racine.querySelectorAll('[data-spec-texte]')], zone = racine.querySelector('[data-spec-zone]');
  const lireSpec = () => reglages.map((r) => versRayon(+r.value));
  const g = creerGabarit(c, { spec: lireSpec(), noms: reglages.map((r) => (racine.querySelector(`label[for="${r.id}"]`) || r).textContent.trim()), materiaux: [...ACTUELS, NOUVEAU], angle: -.44 }), V = 2;
  const pivot = new T.Group(), sol = solOmbre(c); pivot.add(g.groupe); c.scene.add(pivot, sol);
  const cible = new T.Vector3(0, 1.32, .5), dir = new T.Vector3(0, .34, 1), rayon = new T.Raycaster(), point = new T.Vector2(), plat = new T.Plane(), ici = new T.Vector3(), b = new T.Vector3(), normale = new T.Vector3();
  let base = -.44, tour = 0, repos = 0, reglee = false;
  const dire = (n) => { phrases.forEach((p) => { p.hidden = p.dataset.specTexte !== String(n); }); };
  const { attendre } = g;
  function* ouvrir() { dire(1); yield* attendre(1); dire(1); yield* g.essayer(0); yield* attendre(.55); yield* g.essayer(1); yield* attendre(.6); dire(2); yield* finir(); }
  function* finir() { dire(2); yield* g.concevoir(V); dire(4); }
  function* reprendre() { g.ejecter(V); dire(1); while (repos < .45) yield; const q = tour++ % 2; if (!g.convient(q)) yield* g.essayer(q); yield* attendre(.45); yield* finir(); }
  function* tenter(q) { if (g.convient(q)) yield* finir(); else { g.ejecter(V); dire(1); yield* g.essayer(q); yield* attendre(.5); yield* finir(); } }
  const surReglage = () => { reglee = true; repos = 0; if (zone) zone.setAttribute('aria-live', 'polite'); lireSpec().forEach((v, i) => { g.spec.c[i] = v; }); remplir(); if (c.calme) { fixer(); c.dessiner(); return; } if (!g.recit || !g.recit.reprise) { g.saisie.j = -1; for (let q = 0; q < V; q++) if (g.mode[q] === 1) g.mode[q] = 0; g.recit = reprendre(); g.recit.reprise = true; } };
  const remplir = () => reglages.forEach((r) => r.style.setProperty('--rempli', (r.value - r.min) / (r.max - r.min) * 100 + '%'));
  reglages.forEach((r) => r.addEventListener('input', surReglage)); remplir();
  function poser() { const e = c.largeur < 620; g.poserSol(0, e ? -.9 : -1.1, 1.75, .12, -.16); g.poserSol(1, e ? 2 : 2.5, 1.35, -.2, .34); }
  function fixer() { g.spec.poser(); g.percer(); poser(); g.installer(V); g.simuler(1.5); dire(4); }
  poser(); g.cacher(V); g.simuler(.6); if (c.calme) fixer(); else g.recit = ouvrir();

  /* saisir une bille : la chaîne suit, relâchée devant l'ouverture elle tente sa chance */
  function viser(ev) {
    const r = c.rendu.domElement.getBoundingClientRect(); rayon.setFromCamera(point.set((ev.clientX - r.left) / r.width * 2 - 1, 1 - (ev.clientY - r.top) / r.height * 2), c.camera);
    let mieux = -1, d = 1e9; for (let j = 0; j < g.R.length; j++) { b.set(g.X[j * 3], g.X[j * 3 + 1], g.X[j * 3 + 2]); pivot.localToWorld(b); const s = b.clone().sub(rayon.ray.origin).dot(rayon.ray.direction), e = rayon.ray.distanceSqToPoint(b); if (e < g.R[j] * g.R[j] * (c.tactile ? 2 : 1.15) && s < d) { d = s; mieux = j; } }
    return mieux;
  }
  const suivre = () => { rayon.setFromCamera(point.set(c.pointeur.brutX, c.pointeur.brutY), c.camera); if (rayon.ray.intersectPlane(plat, ici)) { pivot.worldToLocal(ici); g.saisie.x = ici.x; g.saisie.y = Math.max(.2, ici.y); g.saisie.z = Math.max(g.E / 2 + .3, ici.z); } };
  const appui = (ev) => { if (ev.button) return; const j = viser(ev); if (j < 0) return; const q = (j / 9) | 0; c.tour.saisi = false; g.recit = null; 
    for (let s = 0; s < V; s++) if (g.mode[s] === 1) g.mode[s] = 0; if (g.mode[q] === 2) g.ejecter(q); g.mode[q] = 0; g.saisie.q = q; g.saisie.j = j;
    b.set(g.X[j * 3], g.X[j * 3 + 1], Math.max(g.X[j * 3 + 2], 1)); pivot.localToWorld(b); c.camera.getWorldDirection(normale); plat.setFromNormalAndCoplanarPoint(normale, b); suivre(); c.boite.classList.add('est-saisi'); };
  const leve = () => { if (g.saisie.j < 0) return; const q = g.saisie.q; g.saisie.j = g.saisie.q = -1; c.boite.classList.remove('est-saisi'); if (g.devant(q)) g.recit = tenter(q); else { repos = -1.6; g.recit = (function* () { while (repos < .45) yield; yield* finir(); })(); } };
  c.boite.addEventListener('pointerdown', appui); window.addEventListener('pointerup', leve); window.addEventListener('pointercancel', leve);
  return {
    taille(l) { const e = l < 620; base = e ? -.36 : -.44; dir.set(0, e ? .46 : .42, 1); cible.set(e ? -.1 : -.05, 1.02, .5); cadrer(c, cible, dir, e ? 7.5 : 8.1, e ? 5.2 : 5); },
    image(dt) {
      repos += dt; if (g.saisie.j >= 0) suivre();
      pivot.rotation.y = base + borne(c.tour.x, -.75, 1.3) + c.pointeur.x * .07; pivot.rotation.x = c.tour.y * .3 - c.pointeur.y * .02; g.angle(pivot.rotation.y);
      g.image(dt);
    },
    fixe() { pivot.rotation.set(0, base, 0); },
    theme(t) { g.theme(t); sol.regler(); },
    detruire() { reglages.forEach((r) => r.removeEventListener('input', surReglage)); c.boite.removeEventListener('pointerdown', appui); window.removeEventListener('pointerup', leve); window.removeEventListener('pointercancel', leve); }
  };
}

/* 4. Bocal */

/* verre : à peine teinté de face, dense sur les bords, et l'éclat des lampes reste plein */
function verre(c, teinte, face = .045, bord = .66) {
  const m = c.matiere(teinte, { verre: true, opacite: 1 });
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `
    float rasant = pow(1. - abs(dot(normalize(normal), normalize(vViewPosition))), 2.6);
    float eclat = smoothstep(.9, 1.9, max(outgoingLight.r, max(outgoingLight.g, outgoingLight.b)));
    outgoingLight *= mix(1., .5, rasant); diffuseColor.a = max(mix(${face.toFixed(3)}, ${bord.toFixed(3)}, rasant), eclat * .8);
    #include <opaque_fragment>`); };
  return m;
}

/* grains : sphères rangées dans une grille, écartées deux à deux, dans le repère du bocal ; la pesanteur et l'élan du bocal arrivent de l'extérieur */
function creerGrains(N, RI, r, alaite) {
  const X = new Float32Array(N * 3), V = new Float32Array(N * 3), P = new Float32Array(N * 3), etat = new Uint8Array(N), contacts = new Uint8Array(N), touche = new Uint8Array(N);
  const cote = r * 2.02, demi = Math.ceil(RI / cote) + 1, lx = demi * 2, ly = Math.ceil(7 / cote), tete = new Int32Array(lx * lx * ly), suite = new Int32Array(N), paires = new Int32Array(N * 24), VOIS = [];
  for (let dy = 0; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (dy > 0 || dz > 0 || (dz === 0 && dx > 0)) VOIS.push(dx + dz * lx + dy * lx * lx);
  const G = { X, V, etat, contacts, touche, n: 0, plafond: 0, repos: 0, calme: 0 };
  G.pas = (h, gx, gy, gz) => {
    let actifs = 0, vif = 0; tete.fill(-1);
    for (let i = 0; i < N; i++) { if (etat[i] !== 1) continue; actifs++; const a = i * 3; V[a] += gx * h; V[a + 1] += gy * h; V[a + 2] += gz * h; P[a] = X[a] + V[a] * h; P[a + 1] = X[a + 1] + V[a + 1] * h; P[a + 2] = X[a + 2] + V[a + 2] * h; contacts[i] = 0;
      const k = borne(Math.floor(P[a] / cote) + demi, 1, lx - 2) + borne(Math.floor(P[a + 2] / cote) + demi, 1, lx - 2) * lx + borne(Math.floor(P[a + 1] / cote), 0, ly - 2) * lx * lx; suite[i] = tete[k]; tete[k] = i; }
    let np = 0; const portee = cote * cote * 1.05, noter = (i, j) => { const a = i * 3, b = j * 3, x = P[a] - P[b], y = P[a + 1] - P[b + 1], z = P[a + 2] - P[b + 2]; if (x * x + y * y + z * z < portee && np < paires.length) { paires[np++] = i; paires[np++] = j; } };
    for (let k = 0; k < tete.length; k++) for (let i = tete[k]; i >= 0; i = suite[i]) { for (let j = suite[i]; j >= 0; j = suite[j]) noter(i, j); for (let v = 0; v < 13; v++) { const q = k + VOIS[v]; if (q < 0 || q >= tete.length) continue; for (let j = tete[q]; j >= 0; j = suite[j]) noter(i, j); } }
    const D = r * 2, D2 = D * D, mur = RI - r, COL_BOCAL = 3.1;
    for (let it = 0; it < 3; it++) {
      for (let k = 0; k < np; k += 2) { const i = paires[k], j = paires[k + 1], a = i * 3, b = j * 3, x = P[a] - P[b], y = P[a + 1] - P[b + 1], z = P[a + 2] - P[b + 2], d2 = x * x + y * y + z * z; if (d2 >= D2 || d2 < 1e-9 || P[a + 1] > COL_BOCAL) continue;
        const d = Math.sqrt(d2), f = (D - d) / d * .92, wa = y > 0 ? .62 : .38, fa = f * wa, fb = f - fa; P[a] += x * fa; P[a + 1] += y * fa; P[a + 2] += z * fa; P[b] -= x * fb; P[b + 1] -= y * fb; P[b + 2] -= z * fb; if (it === 0) { contacts[i]++; contacts[j]++; } }
      for (let i = 0; i < N; i++) { if (etat[i] !== 1) continue; const a = i * 3; if (P[a + 1] < r) { P[a + 1] = r; if (it === 0) contacts[i] += 2; } else if (G.plafond && P[a + 1] > G.plafond - r && X[a + 1] < G.plafond) P[a + 1] = G.plafond - r;
        const d = P[a] * P[a] + P[a + 2] * P[a + 2], m = P[a + 1] > COL_BOCAL ? .34 : mur; if (d > m * m) { const f = m / Math.sqrt(d); P[a] *= f; P[a + 2] *= f; if (it === 0) contacts[i]++; } }
    }
    const fr = Math.exp(-5 * h);
    for (let i = 0; i < N; i++) { if (etat[i] !== 1) continue; const a = i * 3, k = contacts[i]; let x = (P[a] - X[a]) / h, y = (P[a + 1] - X[a + 1]) / h, z = (P[a + 2] - X[a + 2]) / h; const v2 = x * x + y * y + z * z;
      if (k > 0) { if (y > -2.5 && P[a + 1] < 2.9) touche[i] = 1; if (v2 < .0012 && k > 2) { V[a] = V[a + 1] = V[a + 2] = 0; X[a] += (P[a] - X[a]) * .5; X[a + 1] += (P[a + 1] - X[a + 1]) * .5; X[a + 2] += (P[a + 2] - X[a + 2]) * .5; continue; } x *= fr; z *= fr; if (y > 0) y *= .5; }
      const lim = 11; V[a] = borne(x, -lim, lim); V[a + 1] = borne(y, -lim, lim); V[a + 2] = borne(z, -lim, lim); X[a] = P[a]; X[a + 1] = P[a + 1]; X[a + 2] = P[a + 2]; vif = Math.max(vif, v2); }
    G.calme = vif < .03 ? G.calme + h : 0; return actifs;
  };
  G.verser = (haut) => { for (let i = 0; i < N; i++) if (!etat[i]) { const a = i * 3, t = alaite() * TAU, d = Math.sqrt(alaite()) * .24; X[a] = Math.cos(t) * d; X[a + 1] = haut + alaite() * .9; X[a + 2] = Math.sin(t) * d; V[a] = (alaite() - .5) * .5; V[a + 1] = -4.5 - alaite(); V[a + 2] = (alaite() - .5) * .5; etat[i] = 1; touche[i] = 0; G.n++; G.calme = 0; return i; } return -1; };
  G.retirer = () => { let m = -1, y = -9; for (let i = 0; i < N; i++) if (etat[i] === 1 && X[i * 3 + 1] > y) { y = X[i * 3 + 1]; m = i; } if (m >= 0) { etat[m] = 2; V[m * 3 + 1] = 1.5; touche[m] = 0; G.n--; G.calme = 0; } return m; };
  return G;
}

function sceneBocal(c) {
  const T = c.T, racine = c.boite.closest('[data-kilo]'), sortie = racine.querySelector('[data-kilo-masse]'), bouton = racine.querySelector('[data-kilo-secouer]');
  const N = c.tactile ? 430 : 960, RI = 1.14, HB = 3.02, r = Math.cbrt(Math.PI * RI * RI * 1.38 / N * 3 / (4 * Math.PI)), hasard = alea(41), G = creerGrains(N, RI, r, hasard);
  const monde = new T.Group(); c.scene.add(monde);

  /* balance : un corps blanc, un plateau d'acier, un afficheur */
  const mCorps = c.matiere(c.teintes.blanc), corps = new T.ExtrudeGeometry(rectangle(T, 3.3, 3, .5), { depth: .5, bevelEnabled: true, bevelThickness: .07, bevelSize: .07, bevelSegments: 4, curveSegments: 14 }); corps.rotateX(-Math.PI / 2); corps.translate(0, .08, 0);
  const balance = new T.Mesh(corps, mCorps); balance.castShadow = balance.receiveShadow = true; monde.add(balance);
  const mPlateau = c.matiere(c.teintes.blanc, { metal: true }), plateau = new T.Mesh(new T.LatheGeometry([[0, 0], [1.4, 0], [1.44, .03], [1.44, .07], [1.4, .1], [0, .1]].map((p) => new T.Vector2(p[0], p[1])), 72), mPlateau); plateau.castShadow = plateau.receiveShadow = true; monde.add(plateau);
  const k = doc.createElement('canvas'); k.width = 640; k.height = 176; const x = k.getContext('2d'), tx = new T.CanvasTexture(k); tx.colorSpace = T.SRGBColorSpace; tx.anisotropy = 8;
  const ecran = new T.Mesh(new T.PlaneGeometry(1.42, .39), new T.MeshBasicMaterial({ map: tx, transparent: true, toneMapped: false })); ecran.position.set(0, .335, 1.5 + .0715); monde.add(ecran);
  const contact = c.ombre(5.4, 5, .34); contact.position.y = .004; monde.add(contact); const sol = solOmbre(c, .13); monde.add(sol);

  /* bocal : paroi double, épaule, bague ; un couvercle de nuit */
  const bocal = new T.Group(); monde.add(bocal);
  const e = .075, RO = RI + e, profil = [[0, -.1], [RO - .16, -.1], [RO - .05, -.06], [RO, .05], [RO, 2.62], [RO - .03, 2.76], [RO - .13, 2.88], [RO - .16, 2.95], [RO - .16, 3.14], [RO - .19, 3.18], [RO - .23, 3.14], [RO - .23, 2.95], [RI - .1, 2.84], [RI, 2.7], [RI, .1], [RI - .08, .01], [0, 0]].map((p) => new T.Vector2(p[0], p[1]));
  const mVerre = verre(c, c.teintes.acier), paroi = new T.Mesh(new T.LatheGeometry(profil, c.tactile ? 48 : 80), mVerre); paroi.renderOrder = 4; bocal.add(paroi);
  const mCouvercle = c.matiere(c.teintes.nuit), couvercle = new T.Mesh(new T.LatheGeometry([[0, .34], [.98, .34], [1.05, .32], [1.08, .26], [1.08, .02], [1.05, 0], [.98, 0], [.98, .2], [0, .2]].map((p) => new T.Vector2(p[0], p[1])), 72), mCouvercle); couvercle.castShadow = true; bocal.add(couvercle);

  /* granulés : petits cylindres aux arêtes rabattues */
  const pr = [[0, .8], [.72, .8], [.98, .52], [1.02, 0], [.98, -.52], [.72, -.8], [0, -.8]].map((p) => new T.Vector2(p[0] * r, p[1] * r)).reverse(), geo = new T.LatheGeometry(pr, c.tactile ? 8 : 10), mGrain = c.matiere(0xffffff);
  const grains = new T.InstancedMesh(geo, mGrain, N), Q = new Float32Array(N * 4), eclat = new Float32Array(N), nuance = new Float32Array(N), m4 = new T.Matrix4(), q = new T.Quaternion(), dq = new T.Quaternion(), axe = new T.Vector3(), lieu = new T.Vector3(), un = new T.Vector3(1, 1, 1), nul = new T.Vector3(0, 0, 0), ton = new T.Color(), clair = new T.Color();
  grains.frustumCulled = false; grains.instanceMatrix.setUsage(T.DynamicDrawUsage); bocal.add(grains);
  for (let i = 0; i < N; i++) { q.setFromEuler(new T.Euler(hasard() * TAU, hasard() * TAU, hasard() * TAU)); Q.set([q.x, q.y, q.z, q.w], i * 4); nuance[i] = hasard(); eclat[i] = 1; grains.setColorAt(i, ton.set(0xffffff)); }

  const pos = { x: ressort(0), y: 0, vy: 0, z: ressort(0), roul: ressort(0), tang: ressort(0), tenu: false, ax: 0, ay: 0, pvx: 0, pvy: 0 }, appui = ressort(0), lecture = ressort(0), bouchon = ressort(0);
  let progres = 0, reserve = 0, affiche = -1, coup = 0, secousse = 0, decalX = 0, decalY = 0, sale = true, niv = 1; const plat = new T.Plane(new T.Vector3(0, 0, 1), 0), rayon = new T.Raycaster(), point = new T.Vector2(), ici = new T.Vector3();
  const POSE_Y = .78;

  function afficher(g) {
    if (g === affiche) return; affiche = g; const t = String(g); if (sortie) sortie.textContent = t; c.boite.dataset.masse = t;
    x.clearRect(0, 0, 640, 176); x.fillStyle = c.sombre ? '#12131b' : '#272836'; x.beginPath(); x.roundRect(4, 4, 632, 168, 22); x.fill(); x.fillStyle = '#e4d7c5'; x.font = '500 118px "Plex Mono", monospace'; x.textAlign = 'right'; x.textBaseline = 'middle'; x.fillText(t, 486, 94); x.font = '400 74px "Plex Mono", monospace'; x.fillStyle = 'rgba(228,215,197,.7)'; x.fillText('g', 580, 100); tx.needsUpdate = true;
  }
  function tourner(i, dt) {
    const a = i * 3, vx = G.V[a], vy = G.V[a + 1], vz = G.V[a + 2], v = Math.sqrt(vx * vx + vy * vy + vz * vz); if (v < .3) return; const b = i * 4;
    axe.set(vz + vy * (nuance[i] - .5), vx * .2, -vx + vy * .4 * (nuance[i] - .3)); const l = axe.length(); if (l < 1e-4) return; axe.multiplyScalar(1 / l); dq.setFromAxisAngle(axe, Math.min(.6, v * dt * 3.4)); q.set(Q[b], Q[b + 1], Q[b + 2], Q[b + 3]).premultiply(dq).normalize(); Q[b] = q.x; Q[b + 1] = q.y; Q[b + 2] = q.z; Q[b + 3] = q.w;
  }
  function dessiner(dt) {
    for (let i = 0; i < N; i++) {
      const a = i * 3, b = i * 4; if (!G.etat[i]) { m4.makeScale(0, 0, 0); grains.setMatrixAt(i, m4); continue; }
      if (dt) tourner(i, dt); m4.compose(lieu.set(G.X[a], G.X[a + 1], G.X[a + 2]), q.set(Q[b], Q[b + 1], Q[b + 2], Q[b + 3]), un); grains.setMatrixAt(i, m4);
      /* un grain entouré de voisins reçoit moins de lumière */
      const cible = 1 - .072 * Math.min(8, G.contacts[i]); eclat[i] += (cible - eclat[i]) * (dt ? Math.min(1, dt * 7) : 1); ton.copy(c.teintes.vert).lerp(clair, nuance[i] * .34).multiplyScalar(.62 + eclat[i] * .55); grains.setColorAt(i, ton);
    }
    grains.instanceMatrix.needsUpdate = grains.instanceColor.needsUpdate = true;
  }
  function peser(dt) {
    let n = 0; for (let i = 0; i < N; i++) if (G.etat[i] === 1 && G.touche[i]) n++;
    const pose = !pos.tenu && pos.y < .01; lecture.c = pose ? n / N * 1000 : 0;
    if (dt) { lecture.pas(dt, 120, 13); lecture.v += coup; } else lecture.v = lecture.c; coup *= Math.exp(-18 * (dt || 0));
    const g = Math.round(lecture.v); afficher(borne(Math.abs(lecture.v - lecture.c) < 1.2 && Math.abs(lecture.w) < 3 ? Math.round(lecture.c) : g, 0, 1400)); appui.c = pose ? -.055 * n / N : .02; return n;
  }
  const avancement = () => { const b = racine.getBoundingClientRect(), course = b.height - innerHeight; return course > 60 ? borne(-b.top / course) : borne((innerHeight - b.top) / innerHeight); };

  function saisirIci() { rayon.setFromCamera(point.set(c.pointeur.brutX, c.pointeur.brutY), c.camera); return rayon.ray.intersectPlane(plat, ici); }
  const appuyer = (ev) => { if (ev.button || ev.target.closest('a,button')) return; if (!saisirIci()) return; const y = ici.y - POSE_Y - pos.y, xx = ici.x - pos.x.v; if (Math.abs(xx) > RO * 1.1 || y < -.2 || y > 3.6) return; pos.tenu = true; decalX = xx; decalY = y; c.boite.classList.add('est-saisi'); };
  const lacher = () => { if (!pos.tenu) return; pos.tenu = false; c.boite.classList.remove('est-saisi'); };
  const secouer = () => { secousse = 1.15; };
  c.boite.addEventListener('pointerdown', appuyer); window.addEventListener('pointerup', lacher); window.addEventListener('pointercancel', lacher); if (bouton) bouton.addEventListener('click', secouer);

  function avancer(dt) {
    /* le bocal : un ressort plus mou quand il est plein, on sent son poids ; relâché, il revient au dessus du plateau puis tombe */
    const plein = G.n / N, vx0 = pos.x.w, vy0 = pos.vy; let cx = 0, soutenu = false, cy = 0;
    if (pos.tenu && saisirIci()) { cx = borne(ici.x - decalX, -2.6, 2.6); cy = borne(ici.y - POSE_Y - decalY, 0, 1.05); soutenu = true; }
    if (secousse > 0) { secousse = Math.max(0, secousse - dt); const v = Math.min(1, secousse * 4, (1.15 - secousse) * 8); cx = Math.sin(secousse * 27) * .34 * v; cy = (c.largeur < 760 ? .3 : .5) * v; soutenu = true; }
    pos.x.c = cx; const raide = soutenu ? 170 / (1 + plein * 1.1) : 70; pos.x.pas(dt, raide, 2 * Math.sqrt(raide) * .62);
    if (soutenu) { pos.vy += ((cy - pos.y) * raide - pos.vy * 2 * Math.sqrt(raide) * .66) * dt; } else if (Math.abs(pos.x.v) < .2) pos.vy -= 15 * dt; else pos.vy += (0 - pos.vy) * Math.min(1, 9 * dt);
    pos.y += pos.vy * dt; if (pos.y < 0) { if (pos.vy < -.6) { appui.w += pos.vy * .55 * (.4 + plein); coup += -pos.vy * 40 * plein; } pos.y = 0; pos.vy = pos.vy < -1 ? -pos.vy * .16 : 0; }
    pos.roul.c = borne(-pos.x.w * .05, -.34, .34); pos.roul.pas(dt, 120, 12); appui.pas(dt, 420, 15);
    const ax = borne((pos.x.w - vx0) / dt, -55, 55), ay = borne((pos.vy - vy0) / dt, -45, 45);
    pos.ax = vers(pos.ax, ax, 40, dt); pos.ay = vers(pos.ay, pos.y > 0 || soutenu ? ay : 0, 40, dt);
    const ro = pos.roul.v, cosR = Math.cos(ro), sinR = Math.sin(ro), wx = -pos.ax, wy = -13 - pos.ay, gx = wx * cosR + wy * sinR, gy = -wx * sinR + wy * cosR;

    /* versement et retrait suivent le défilement */
    progres = avancement(); const voulu = Math.round(lisse(.02, .7, progres) * N), leve = soutenu || pos.y > .02;
    if (!leve) { const e2 = voulu - G.n; reserve += dt * N * .62; if (e2 > 0) { let v = Math.min(e2, Math.floor(reserve), 14); reserve -= Math.floor(reserve); while (v-- > 0) G.verser(4.4); } else { if (e2 < 0) { let v = Math.min(-e2, 16); while (v-- > 0) G.retirer(); } reserve = Math.min(reserve, 1); } }
    bouchon.c = voulu >= N * .995 && G.n >= N * .995 && G.calme > .12 ? 0 : 1; if (bouchon.c === 0 && bouchon.v > .02) { bouchon.w -= 26 * dt; bouchon.v += bouchon.w * dt; if (bouchon.v < 0) { bouchon.v = 0; if (bouchon.w < -1.4) { appui.w -= 1.1; coup += 26; } bouchon.w = bouchon.w < -1.5 ? -bouchon.w * .22 : 0; } } else if (bouchon.c === 1) bouchon.pas(dt, 40, 11);
    G.plafond = bouchon.v < .3 || leve ? 3.12 : 0;

    for (let i = 0; i < N; i++) if (G.etat[i] === 2) { const a = i * 3; G.V[a + 1] += 30 * dt; G.X[a + 1] += G.V[a + 1] * dt; G.X[a] *= 1 - 3 * dt; G.X[a + 2] *= 1 - 3 * dt; if (G.X[a + 1] > 5.6) G.etat[i] = 0; }
    const remue = leve || Math.abs(pos.ax) > .5 || Math.abs(ro) > .004; if (remue) G.calme = 0;
    if (G.calme < .4 || sale) { const sous = c.tactile ? 2 : niv > 1 ? 2 : 3; for (let s = 0; s < sous; s++) G.pas(dt / sous, gx, gy, 0); dessiner(dt); sale = G.calme < .4; }
    peser(dt); poser();
  }
  function poser() { plateau.position.y = .64 + appui.v; bocal.position.set(pos.x.v, POSE_Y + 0.062 + pos.y + (pos.y > .01 ? 0 : appui.v), 0); bocal.rotation.z = pos.roul.v; couvercle.position.y = 2.93 + borne(bouchon.v, 0, 1.4) * 3.2; couvercle.visible = bouchon.v < .97; }
  bouchon.v = bouchon.c = 1;
  function remplirTout() { while (G.n < N) { const i = G.verser(.2), a = i * 3, t = i / N, an = i * 2.399, d = Math.sqrt((i * .618) % 1) * (RI - r); G.X[a] = Math.cos(an) * d; G.X[a + 1] = r + t * 3.3; G.X[a + 2] = Math.sin(an) * d; G.V[a + 1] = 0; } for (let t = 0; t < 230; t++) { const k = t < 130 ? 12 : 0; G.pas(.0125, Math.cos(t * .35) * k, -13, Math.sin(t * .35) * k); } /* un tour de main nivelle le tas */ G.touche.fill(1); bouchon.v = bouchon.c = 0; dessiner(0); peser(0); poser(); }

  const cible = new T.Vector3(0, 2.05, 0), dir = new T.Vector3(.0, .2, 1);
  /* colonnes sur écran large ; sur écran étroit, le bocal tient entre le texte et la masse, quelle que soit la hauteur */
  function cadre() {
    const b = c.boite.getBoundingClientRect(), t = racine.querySelector('.dis-kilo__texte').getBoundingClientRect(), m = racine.querySelector('.dis-kilo__pesee').getBoundingClientRect(), haut = t.bottom - b.top, bas = m.top - b.top;
    if (m.left > t.right - 4) { cadrer(c, cible, dir, 7, 5.7); decaler(c, 0, .02); return; }
    cadrer(c, cible, dir, 4.3, 4.9 * c.hauteur / Math.max(150, bas - haut)); decaler(c, 0, (haut + bas) / 2 / c.hauteur - .5);
  }
  if (doc.fonts) doc.fonts.ready.then(() => { cadre(); c.dessiner(); }, () => {});
  theme(c.teintes); if (c.calme) remplirTout(); else { dessiner(0); peser(0); poser(); }
  if (doc.fonts) doc.fonts.load('500 20px "Plex Mono"').then(() => { const v = affiche; affiche = -1; afficher(v); c.dessiner(); }, () => {});
  function theme(t) { mCorps.color.copy(c.sombre ? t.grisClair : t.blanc); mPlateau.color.copy(t.blanc); mCouvercle.color.copy(t.nuit); mVerre.color.copy(t.acier).lerp(t.blanc, .35); clair.set(c.sombre ? 0x63c3ae : 0x1f8f79); sol.regler(); contact.material.opacity = c.sombre ? .6 : .34; const v = affiche; affiche = -1; if (v >= 0) afficher(v); sale = true; dessiner(0); }
  return {
    taille: cadre,
    image(dt) { monde.rotation.y = c.pointeur.x * .1; if (dt) avancer(Math.min(dt, .034)); },
    fixe() {}, theme, allege(n) { niv = n + 1; },
    detruire() { c.boite.removeEventListener('pointerdown', appuyer); window.removeEventListener('pointerup', lacher); window.removeEventListener('pointercancel', lacher); if (bouton) bouton.removeEventListener('click', secouer); }
  };
}

/* 5. Duo de l'accueil */

/* une seule toile derrière les deux colonnes ; chaque objet se place sur l'emplacement que la page lui réserve [data-voie-objet] */
const SPECS = [[.5, .3, .43, .33, .47], [.34, .5, .31, .46, .38], [.42, .35, .52, .3, .4], [.3, .44, .36, .52, .34]];
function sceneDuo(c) {
  const T = c.T, voies = [...c.boite.querySelectorAll('.voie')], lieux = voies.map((v) => v.querySelector('[data-voie-objet]')), COLS = 9, LIG = 5, N = COLS * LIG, hasard = alea(23);
  const casier = creerCasier(c, { cols: COLS, lignes: LIG, leger: true }), gabarit = creerGabarit(c, { spec: SPECS[0], materiaux: [NOUVEAU], leger: true });
  const mise = (objet, incline, face, sol, l, p) => { const g = new T.Group(), axe = new T.Group(), s = solOmbre(c, .16), k = c.ombre(l, p, .3); g.rotation.x = incline; s.scale.set(sol ? .17 : .112, .15, 1); s.position.set(sol ? 0 : 1.05, sol, 0); k.position.y = sol + .004; axe.add(objet, k); g.add(axe, s); c.scene.add(g); return { g, axe, s, k, face, tour: ressort(0), leve: ressort(0), saisi: false, px: 0, pt: 0 }; };
  const A = mise(casier.groupe, .62, -.44, -casier.EPAIS, casier.L * 1.3, casier.P * 1.5), B = mise(gabarit.groupe, .24, -.46, 0, 8.4, 4.4), O = [A, B], e = new Uint8Array(N), f = new Float32Array(N), connus = new Uint8Array(N).fill(3);
  for (let k = 0; k < 7; k++) connus[Math.floor(hasard() * N)] = 2;
  /* un plan plausible : les essais prometteurs se regroupent autour de deux zones */
  function planifier() { const z = [0, 1].map(() => [hasard() * COLS, hasard() * LIG]); for (let i = 0; i < N; i++) { const x = i % COLS, y = Math.floor(i / COLS), d = Math.min(...z.map((p) => Math.hypot(x - p[0], y - p[1]))), v = 1.15 - d * .42 + (hasard() - .5) * .3; e[i] = connus[i] === 2 ? 2 : v > .42 ? 1 : 0; f[i] = borne(v); } }
  let spec = 0, visite = [c.calme ? 1 : 0, c.calme ? 1 : 0], attente = .5, u = 80, pret = false;
  const rayon = new T.Raycaster(), point = new T.Vector2(), plat = new T.Plane(), ici = new T.Vector3(), haut = new T.Vector3(), base = new T.Vector3();
  casier.definir(connus, f); casier.poser(); if (c.calme) { planifier(); casier.definir(e, f); casier.poser(); gabarit.installer(0); } else gabarit.cacher(0); gabarit.simuler(.05);
  function* refaire(neuve) {
    if (gabarit.mode[0] === 2) { for (let j = 0; j < NB; j++) gabarit.X[j * 3 + 2] += .06; gabarit.impact.w += .25; }
    if (neuve) { spec = (spec + 1) % SPECS.length; gabarit.spec.c.set(SPECS[spec]); } yield* gabarit.concevoir(0);
  }
  /* rejouer : le modèle repasse sur d'autres essais, la spécification change et le polymère est conçu de nouveau */
  const rejouer = (k) => { if (c.calme || !pret) return; O[k].leve.w += 1.4; if (k === 0) { planifier(); casier.vitesse(1.15); casier.definir(e, f, 'lame'); } else if (!gabarit.recit) gabarit.recit = refaire(true); };
  const ecoutes = []; const ecouter = (n, t, g) => { n.addEventListener(t, g); ecoutes.push([n, t, g]); };
  voies.forEach((v, k) => {
    ecouter(v, 'pointerenter', (ev) => { if (ev.pointerType === 'mouse') rejouer(k); }); ecouter(v, 'focusin', () => { if (!v.dataset.lu) { v.dataset.lu = 1; rejouer(k); } }); ecouter(v, 'focusout', (ev) => { if (!v.contains(ev.relatedTarget)) delete v.dataset.lu; });
    ecouter(lieux[k], 'pointerdown', (ev) => { if (ev.button) return; const o = O[k]; o.saisi = true; o.px = ev.clientX; o.pt = performance.now(); o.bouge = 0; lieux[k].classList.add('est-saisi'); });
  });
  ecouter(window, 'pointermove', (ev) => { O.forEach((o) => { if (!o.saisi) return; const n = performance.now(), d = ev.clientX - o.px; o.tour.v += d * .009; o.tour.w = melange(o.tour.w, d * .009 / Math.max(.008, (n - o.pt) / 1000), .5); o.px = ev.clientX; o.pt = n; o.bouge += Math.abs(d); }); });
  const lacher = (ev) => O.forEach((o, k) => { if (!o.saisi) return; o.saisi = false; lieux[k].classList.remove('est-saisi'); if (performance.now() - o.pt > 90) o.tour.w = 0; if (ev.type === 'pointerup' && o.bouge < 6) rejouer(k); });
  ecouter(window, 'pointerup', lacher); ecouter(window, 'pointercancel', lacher);
  function ranger() {
    const b = c.boite.getBoundingClientRect(), l0 = lieux[0].getBoundingClientRect(); u = Math.min(l0.width / 7.1, l0.height / 4.55); const D = c.hauteur / (2 * u * Math.tan(c.camera.fov * Math.PI / 360)); c.camera.position.set(0, 0, D); c.camera.near = 1; c.camera.far = D + 60; c.camera.lookAt(0, 0, 0); c.camera.updateProjectionMatrix();
    O.forEach((o, k) => { const r = lieux[k].getBoundingClientRect(); o.g.position.set((r.left + r.width / 2 - b.left - c.largeur / 2) / u, (c.hauteur / 2 - (r.top + r.height / 2 - b.top)) / u - (k ? 1.42 : -.12), 0); });
    /* le casier recule un peu, à taille égale à l'écran : son ombre passe derrière le gabarit */
    const recul = Math.abs(A.g.position.x - B.g.position.x) > 3 ? 3.4 : 0, f2 = (D + recul) / D; A.g.position.multiplyScalar(f2); A.g.position.z = -recul; A.g.scale.setScalar(f2);
    const large = Math.abs(A.g.position.x - B.g.position.x) > 3, s = c.cle.shadow.camera, p = large ? Math.max(9, Math.abs(A.g.position.x - B.g.position.x) / 2 + 6.4) : 5; s.left = s.bottom = -p; s.right = s.top = p; s.far = 60; s.updateProjectionMatrix(); O.etage = !large;
  }
  function eclairer() { /* la lampe suit l'objet à l'écran quand ils sont l'un sous l'autre */
    let y = (A.g.position.y + B.g.position.y) / 2, x = 0; if (O.etage) { const r = lieux.map((n) => { const q = n.getBoundingClientRect(); return Math.abs(q.top + q.height / 2 - innerHeight / 2); }); const o = r[0] < r[1] ? A : B; y = o.g.position.y; x = o.g.position.x; }
    c.cle.position.set(x - 4.6, y + 7, 9.4); c.cle.target.position.set(x, y, 0); c.cle.target.updateMatrixWorld();
  }
  return {
    taille: ranger,
    image(dt, t) {
      pret = true; eclairer(); const p = c.pointeur;
      if (dt) lieux.forEach((n, k) => { if (visite[k]) return; const r = n.getBoundingClientRect(); if (r.top + r.height * .6 > innerHeight || r.bottom < 0) return; if (k && !O.etage && attente > 0) { attente -= dt; return; } visite[k] = 1; if (k) gabarit.recit = refaire(false); else { planifier(); casier.vitesse(1.5); casier.definir(e, f, 'lame'); } });
      O.forEach((o, k) => { if (!o.saisi && dt) { const h = Math.min(dt, .034); if (Math.abs(o.tour.w) > 5) { o.tour.v += o.tour.w * h; o.tour.w *= Math.exp(-2.4 * h); } else { o.tour.c = Math.round(o.tour.v / TAU) * TAU; o.tour.pas(h, 9, 4.2); } } o.leve.pas(Math.min(dt, .034), 120, 9); o.axe.position.y = o.leve.v * .5; o.axe.rotation.y = o.face + o.tour.v + Math.sin((t || 0) * .4 + k * 2) * .05 + p.x * .07; });
      let vu = 0; if (p.dedans && !c.tactile && !A.saisi) { rayon.setFromCamera(point.set(p.brutX, p.brutY), c.camera); haut.set(0, 1, 0).transformDirection(A.axe.matrixWorld); base.setFromMatrixPosition(A.axe.matrixWorld).addScaledVector(haut, .3); plat.setFromNormalAndCoplanarPoint(haut, base); if (rayon.ray.intersectPlane(plat, ici)) { casier.groupe.worldToLocal(ici); casier.houle.x = ici.x; casier.houle.z = ici.z; vu = 1; } }
      casier.houle.cible = vu; if (dt) { casier.image(dt); gabarit.image(dt); }
    },
    fixe() { this.image(0, 0); },
    theme(t) { casier.theme(t); gabarit.theme(t); O.forEach((o) => { o.s.regler(); o.k.material.opacity = c.sombre ? .55 : .28; }); },
    detruire() { ecoutes.forEach(([n, t, g]) => n.removeEventListener(t, g)); voies.forEach((v) => delete v.dataset.lu); }
  };
}

/* 6. Polymère du défi */

/* deux tons pour la chaîne, un pour les propriétés visées */
const TONS = { '': ['blanc', 'grisClair', 'grisClair'], energy: ['cuivre', 'nuit', 'sable'], water: ['acier', 'blanc', 'nuit'], agriculture: ['vert', 'sable', 'cuivre'], construction: ['anthracite', 'sable', 'acier'], pharma: ['blanc', 'carmin', 'acier'], cosmetics: ['sable', 'cuivre', 'carmin'] };
/* quatre architectures ; les deux premières sont ouvertes, les deux autres se referment */
const FORMES = [
  { f: (t, o) => { o[0] = t; o[1] = Math.sin(t * 1.75) * .62; o[2] = Math.cos(t * 1.2) * .3; } },
  { f: (t, o) => { o[0] = t * .4; o[1] = Math.sin(t * 1.15) * .86; o[2] = Math.cos(t * 1.15) * .86; } },
  { ferme: true, f: (t, o) => { o[0] = (Math.sin(t) + 2 * Math.sin(2 * t)) * 1.12; o[1] = (Math.cos(t) - 2 * Math.cos(2 * t)) * .92; o[2] = -Math.sin(3 * t) * 1.15; } },
  { ferme: true, f: (t, o) => { o[0] = Math.cos(t) * 1.25; o[1] = Math.sin(t) * .86; o[2] = Math.sin(t * 3) * .22; } }
];
/* points à égale distance le long de la courbe, centrés sur zéro */
function tracer(forme, n, pas, X) {
  const F = FORMES[forme], a = [0, 0, 0], b = [0, 0, 0]; let e = 1, l = 0, t = 0;
  if (F.ferme) { F.f(0, a); for (let k = 1; k <= 480; k++) { F.f(k / 480 * TAU, b); l += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); a[0] = b[0]; a[1] = b[1]; a[2] = b[2]; } e = n * pas / l; }
  F.f(0, a); l = 0; const dt = .008, m = [0, 0, 0];
  for (let i = 0; i < n; i++) { while (l < i * pas && t < 60) { t += dt; F.f(t, b); l += e * Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); a[0] = b[0]; a[1] = b[1]; a[2] = b[2]; } for (let k = 0; k < 3; k++) { X[i * 3 + k] = a[k] * e; m[k] += a[k] * e / n; } }
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) X[i * 3 + k] -= m[k];
  return !!F.ferme;
}

/* chaque réponse a son effet : l'application donne les tons, le cas d'usage l'architecture, les familles le motif, une propriété indispensable un gros groupe
   latéral, une propriété souhaitée un petit, un cadre réglementaire une bague, le point de départ les deux extrémités, la quantité ou les essais la longueur */
function creerPolymere(c, o = {}) {
  const T = c.T, B = 24, G = 12, N = B + G * 2, A = 9, PAS = .585, fin = !c.tactile && !o.leger, groupe = new T.Group();
  const geo = new T.SphereGeometry(1, fin ? 30 : 20, fin ? 20 : 14), mat = c.matiere(0xffffff), billes = new T.InstancedMesh(geo, mat, N), mBague = c.matiere(c.teintes.nuit), bagues = new T.InstancedMesh(new T.TorusGeometry(1, .13, fin ? 14 : 9, fin ? 44 : 28), mBague, A);
  [billes, bagues].forEach((m) => { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.instanceMatrix.setUsage(T.DynamicDrawUsage); groupe.add(m); });
  const X = new Float32Array(N * 3), V = new Float32Array(N * 3), C = new Float32Array(N * 3), r = ressorts(N, 170, 15), CR = new Float32Array(N), attente = new Float32Array(N), ton = new Array(N).fill('blanc'), tr = new Float32Array(N * 3), trace = new Float32Array(B * 3);
  const AX = new Float32Array(A * 3), AC = new Float32Array(A * 3), AT = new Float32Array(A * 3), ar = ressorts(A, 150, 13), AR = new Float32Array(A), aa = new Float32Array(A), porteuse = new Int8Array(A).fill(-1);
  const m4 = new T.Matrix4(), q = new T.Quaternion(), z = new T.Vector3(0, 0, 1), d = new T.Vector3(), pos = new T.Vector3(), ech = new T.Vector3(), teinte = new T.Color(), lo = [0, 0, 0], taille = { l: ressort(3), h: ressort(1.6), bas: ressort(-.5) };
  let temps = 0, cle = '', premier = true, arrivee = [-4.5, 2.4, 1.5];
  function serrer(x) { const large = Math.abs(x.c) > Math.abs(x.v); x.pas(+this, large ? 160 : 26, large ? 25 : 10); }
  for (let i = 0; i < N; i++) billes.setColorAt(i, teinte.set(0xffffff));

  function normale(i, n, ferme) { /* vers l'extérieur de la courbe */
    let x = 0, y = 0, zz = 0, k = 0; for (let e = -2; e <= 2; e++) { let j = i + e; if (ferme) j = (j + n) % n; else if (j < 0 || j >= n) continue; x += trace[j * 3]; y += trace[j * 3 + 1]; zz += trace[j * 3 + 2]; k++; }
    x = trace[i * 3] - x / k; y = trace[i * 3 + 1] - y / k; zz = trace[i * 3 + 2] - zz / k; const l = Math.hypot(x, y, zz); if (l < .02) { x = 0; y = i % 2 ? -1 : 1; zz = .3; } const m = Math.hypot(x, y, zz); lo[0] = x / m; lo[1] = y / m; lo[2] = zz / m;
  }
  function viserBille(i, x, y, zz, rayon, t, delai) {
    const a = i * 3, neuve = CR[i] < .01 && rayon > .01; C[a] = x; C[a + 1] = y; C[a + 2] = zz; if (rayon > .01) ton[i] = t;
    if (neuve) { X[a] = x + arrivee[0]; X[a + 1] = y + arrivee[1]; X[a + 2] = zz + arrivee[2]; V[a] = V[a + 1] = V[a + 2] = 0; r.v[i] = 0; r.w[i] = 0; const e = c.teintes[t]; tr[a] = e.r; tr[a + 1] = e.g; tr[a + 2] = e.b; }
    CR[i] = rayon; attente[i] = delai;
  }
  function definir(s, sec) {
    const k = JSON.stringify(s); if (k === cle) return; const avant = cle; cle = k; const tons = TONS[s.application] || TONS[''], rang = s.rang, use = rang >= 0;
    const n = !s.application ? 3 : !use ? 7 : Math.min(B, 15 + (s.ampleur || 0) * 2), forme = use ? rang % 4 : 0, ferme = tracer(forme, n, forme === 1 ? PAS * .97 : PAS, trace); let retard = 0; const suivant = (e) => (sec ? 0 : (retard += e));
    const motif = !use ? [0, 1] : [[0, 1], [0, 0, 1], [0, 1, 0, 1, 1], [0, 0, 1, 1]][Math.min(3, s.familles)] || [0, 1];
    for (let i = 0; i < B; i++) {
      if (i >= n) { CR[i] = 0; attente[i] = 0; continue; }
      const m = motif[i % motif.length], bout = s.offre && (i === 0 || i === (ferme ? n >> 1 : n - 1)), neuve = CR[i] < .01;
      viserBille(i, trace[i * 3], trace[i * 3 + 1], trace[i * 3 + 2], bout ? .42 : !s.application ? .27 : m ? .25 : .325, bout ? (s.offre === 'perform' ? 'cuivre' : 'vert') : tons[m], neuve ? suivant(.05) : 0);
    }
    /* groupes latéraux : une place par propriété, stable d'une réponse à l'autre */
    const pris = new Set(), total = Math.max(1, s.proprietes || 1); let x = 0;
    const poser = (p, gros) => {
      let i = Math.round((p + .5) / total * n - .5); for (let e = 0; e < n; e++) { const j = i + (e % 2 ? 1 : -1) * ((e + 1) >> 1); if (j >= 0 && j < n && !pris.has(j) && !(s.offre && (j === 0 || j === (ferme ? n >> 1 : n - 1)))) { i = j; break; } } pris.add(i);
      normale(i, n, ferme); const g = B + p % G, l = g + G, ri = CR[i], rg = gros ? .36 : .19, a = i * 3, d1 = ri + .05, d2 = ri + .1 + rg, w = suivant(CR[g] < .01 ? .07 : 0);
      viserBille(l, trace[a] + lo[0] * d1, trace[a + 1] + lo[1] * d1, trace[a + 2] + lo[2] * d1, .1, 'nuit', w); viserBille(g, trace[a] + lo[0] * d2, trace[a + 1] + lo[1] * d2, trace[a + 2] + lo[2] * d2, rg, tons[2], w); x |= 1 << (p % G);
    };
    s.indispensables.forEach((p) => poser(p, true)); s.souhaitees.forEach((p) => poser(p, false)); for (let p = 0; p < G; p++) if (!(x & (1 << p))) CR[B + p] = CR[B + G + p] = 0;
    /* bagues : une par cadre réglementaire, passées autour d'une bille libre */
    const libres = []; for (let i = 1; i < n - 1; i++) if (!pris.has(i) && !(s.offre && ferme && i === n >> 1)) libres.push(i); const nb = Math.min(A, s.cadres || 0, libres.length);
    for (let b = 0; b < A; b++) { if (b >= nb) { AR[b] = 0; continue; } const i = libres[Math.floor((b + .5) / nb * libres.length)], a = i * 3, j = Math.min(n - 1, i + 1) * 3, h = Math.max(0, i - 1) * 3; porteuse[b] = i;
      for (let e = 0; e < 3; e++) { AC[b * 3 + e] = trace[a + e]; AT[b * 3 + e] = trace[j + e] - trace[h + e] + (e === 2 ? .62 : 0); } if (AR[b] < .01) { AX[b * 3] = trace[a] + arrivee[0]; AX[b * 3 + 1] = trace[a + 1] + arrivee[1]; AX[b * 3 + 2] = trace[a + 2]; ar.v[b] = 0; aa[b] = suivant(.09); } AR[b] = CR[i] + .1; }
    let hx = .4, hy = .4, bas = 0; for (let i = 0; i < N; i++) if (CR[i] > .01) { hx = Math.max(hx, Math.hypot(C[i * 3], C[i * 3 + 2] * .45) + CR[i]); hy = Math.max(hy, Math.abs(C[i * 3 + 1]) + CR[i]); bas = Math.min(bas, C[i * 3 + 1] - CR[i]); }
    taille.l.c = hx * 2; taille.h.c = hy * 2; taille.bas.c = bas; if (sec || premier) { taille.l.v = hx * 2; taille.h.v = hy * 2; taille.bas.v = bas; } premier = false;
    if (sec) { X.set(C); V.fill(0); r.c.set(CR); r.poser(); AX.set(AC); ar.c.set(AR); ar.poser(); attente.fill(0); aa.fill(0); for (let i = 0; i < N; i++) { const e = c.teintes[ton[i]]; tr[i * 3] = e.r; tr[i * 3 + 1] = e.g; tr[i * 3 + 2] = e.b; } ecrire(); }
    return !!avant;
  }
  function ecrire() {
    for (let i = 0; i < N; i++) { const a = i * 3, k = Math.max(0, r.v[i]); m4.makeScale(k, k, k).setPosition(X[a], X[a + 1], X[a + 2]); billes.setMatrixAt(i, m4); billes.setColorAt(i, teinte.setRGB(tr[a], tr[a + 1], tr[a + 2])); }
    for (let b = 0; b < A; b++) { const a = b * 3, k = Math.max(0, ar.v[b]); d.set(AT[a], AT[a + 1], AT[a + 2]).normalize(); q.setFromUnitVectors(z, d); m4.compose(pos.set(AX[a], AX[a + 1], AX[a + 2]), q, ech.set(k, k, k)); bagues.setMatrixAt(b, m4); }
    billes.instanceMatrix.needsUpdate = billes.instanceColor.needsUpdate = bagues.instanceMatrix.needsUpdate = true;
  }
  function image(dt) {
    dt = Math.min(dt, .034); temps += dt; const h = dt / 2, f = 1 - Math.exp(-7 * dt);
    for (let i = 0; i < N; i++) {
      if (attente[i] > 0) { attente[i] -= dt; continue; } r.c[i] = CR[i]; const a = i * 3, k = i < B ? 95 : 130, fr = i < B ? 12.5 : 11, ph = temps * 1.1 + C[a] * .8, oy = Math.sin(ph) * .035, oz = Math.cos(ph * .8) * .03;
      for (let p = 0; p < 2; p++) { V[a] += ((C[a] - X[a]) * k - V[a] * fr) * h; V[a + 1] += ((C[a + 1] + oy - X[a + 1]) * k - V[a + 1] * fr) * h; V[a + 2] += ((C[a + 2] + oz - X[a + 2]) * k - V[a + 2] * fr) * h; X[a] += V[a] * h; X[a + 1] += V[a + 1] * h; X[a + 2] += V[a + 2] * h; }
      const e = c.teintes[ton[i]]; tr[a] += (e.r - tr[a]) * f; tr[a + 1] += (e.g - tr[a + 1]) * f; tr[a + 2] += (e.b - tr[a + 2]) * f;
    }
    r.pas(dt);
    for (let b = 0; b < A; b++) { if (aa[b] > 0) { aa[b] -= dt; continue; } ar.c[b] = AR[b]; const a = b * 3, g = porteuse[b] * 3, v = Math.min(1, dt * 9); if (g >= 0) for (let e = 0; e < 3; e++) AX[a + e] += ((AR[b] ? X[g + e] : AC[a + e]) - AX[a + e]) * v; }
    ar.pas(dt); /* la vue s'élargit avant que la chaîne n'arrive, et se resserre plus lentement */
    [taille.l, taille.h, taille.bas].forEach(serrer, dt); ecrire();
  }
  return {
    groupe, definir, image, taille, theme(t) { mBague.color.copy(t.nuit); for (let i = 0; i < N; i++) { const e = t[ton[i]]; tr[i * 3] = e.r; tr[i * 3 + 1] = e.g; tr[i * 3 + 2] = e.b; } ecrire(); },
    arrivee(x, y, zz) { arrivee = [x, y, zz]; },
    /* repousse les billes autour d'un point du repère de la chaîne */
    pousser(p, force) { for (let i = 0; i < N; i++) { const a = i * 3, x = X[a] - p.x, y = X[a + 1] - p.y, zz = X[a + 2] - p.z, l2 = x * x + y * y + zz * zz * .3; if (l2 > 1.1) continue; const l = Math.sqrt(l2) || .1, g = force * (1.05 - l) / l; V[a] += x * g; V[a + 1] += y * g; V[a + 2] += (zz * .4 - .2) * g; } },
    impulsion(v) { for (let i = 0; i < N; i++) V[i * 3 + 1] += v * (.6 + .4 * Math.sin(i * 1.7)); },
    rayon(i) { return CR[i]; }
  };
}

/* lâchée, la chaîne revient de face par le plus court chemin */
function revenir(c, dt) { const q = c.tour; if (q.saisi || Math.abs(q.vx) > .5) return; q.x = vers(q.x, Math.round(q.x / TAU) * TAU, 1.1, dt); }

/* présentation commune : la chaîne tourne doucement, se saisit, s'écarte au passage du pointeur ; la caméra garde tout dans l'image */
function presenter(c, poly, o = {}) {
  const T = c.T, pivot = new T.Group(), contact = c.ombre(1, 1, .3), sol = solOmbre(c, .1), cible = new T.Vector3(), dir = new T.Vector3(0, .16, 1), p = new T.Vector3(), rayon = new T.Raycaster(), point = new T.Vector2(), plat = new T.Plane(new T.Vector3(0, 0, 1), 0), elan = ressort(0); let t = 0;
  pivot.add(poly.groupe); c.scene.add(pivot, contact, sol);
  return { pivot, contact, sol, elan, theme(x) { poly.theme(x); sol.regler(); contact.material.opacity = c.sombre ? .55 : .26; },
    image(dt) {
      t += dt; const k = poly.taille; if (dt) revenir(c, dt); elan.pas(Math.min(dt, .034), 22, 5); pivot.rotation.y = -.28 + Math.sin(t * .32) * .22 + elan.v + c.tour.x + c.pointeur.x * .1; pivot.rotation.x = c.tour.y * .6 - c.pointeur.y * .04;
      if (dt && c.pointeur.dedans && !c.tour.saisi && !c.tactile) { const v = Math.hypot(c.pointeur.vx, c.pointeur.vy); if (v > .25) { rayon.setFromCamera(point.set(c.pointeur.brutX, c.pointeur.brutY), c.camera); if (rayon.ray.intersectPlane(plat, p)) { poly.groupe.worldToLocal(p); poly.pousser(p, Math.min(2.2, v * .8)); } } }
      const bas = k.bas.v - .34; sol.position.y = bas; contact.position.y = bas + .004; contact.scale.set(k.l.v * 1.25, Math.max(1.6, k.h.v * .9), 1); const marge = o.marge || 1.16; cible.y = (k.h.v / 2 + bas) / 2 * .5; cadrer(c, cible, dir, k.l.v * marge, (k.h.v + .5) * (o.haut || 1.12));
      if (dt) poly.image(dt);
    } };
}

/* fiche du défi : l'état vient de challenge.js ; sur téléphone la scène passe dans la barre du bas, puis dans la feuille ouverte */
const VIDE = { application: '', rang: -1, familles: 0, indispensables: [], souhaitees: [], proprietes: 0, cadres: 0, offre: '', ampleur: 0, pret: false, annonce: false };
const etatDefi = () => ({ ...VIDE, ...(window.synboliDefi || {}) });
/* la chaîne ne dépend que des réponses qui la dessinent */
const dessin = (s) => ({ application: s.application, rang: s.rang, familles: s.familles, indispensables: s.indispensables, souhaitees: s.souhaitees, proprietes: s.proprietes, cadres: s.cadres, offre: s.offre, ampleur: s.ampleur });
function sceneDefi(c) {
  const poly = creerPolymere(c), vue = presenter(c, poly, { marge: 1.14, haut: 1.05 }); poly.definir(dessin(etatDefi()), true); vue.theme(c.teintes);
  const suivre = () => { if (poly.definir(dessin(etatDefi()), c.calme)) vue.elan.w += 1.5; c.dessiner(); };
  doc.addEventListener('synboli:defi', suivre);
  return { image: vue.image, fixe() { vue.image(0); }, theme: vue.theme, detruire() { doc.removeEventListener('synboli:defi', suivre); } };
}
function placerDefi(boite) {
  const fiche = boite.closest('[data-fiche]'), barre = fiche && fiche.querySelector('[data-fiche-ouvrir]'), mobile = matchMedia('(max-width: 959.98px)'), repere = doc.createComment('scène du défi'); if (!barre) return; boite.before(repere);
  const placer = () => { const enBarre = mobile.matches && !fiche.classList.contains('est-ouverte'); if (enBarre && boite.parentNode !== barre) barre.prepend(boite); else if (!enBarre && boite.parentNode === barre) repere.after(boite); };
  new MutationObserver(placer).observe(fiche, { attributes: true, attributeFilter: ['class'] }); mobile.addEventListener('change', placer); placer();
}

/* résultat : le polymère du visiteur se pose sur un socle au ton de l'offre recommandée */
function sceneResultat(c) {
  const T = c.T, poly = creerPolymere(c), pivot = new T.Group(), sol = solOmbre(c, .16), contact = c.ombre(9, 7, .3), mSocle = c.matiere(c.teintes.vert), R = 2.45, H = .5;
  const socle = new T.Mesh(new T.LatheGeometry([[0, 0], [R - .05, 0], [R, .05], [R, H - .09], [R - .03, H - .03], [R - .09, H], [0, H]].map((p) => new T.Vector2(p[0], p[1])), c.tactile ? 72 : 120), mSocle); socle.castShadow = socle.receiveShadow = true;
  pivot.add(poly.groupe); c.scene.add(pivot, socle, sol, contact); contact.position.y = .004; poly.arrivee(0, 5.2, 0);
  const monte = ressort(1), ton = new T.Color(), cible = new T.Vector3(0, 1.9, 0), dir = new T.Vector3(0, .3, 1), vide = JSON.stringify(dessin(VIDE)); let t = 0, vu = c.calme, veille = null, offre = '';
  const suivre = () => { const s = etatDefi(); if (!vu || !s.annonce) return; if (offre && s.offre !== offre) monte.w -= 2.4; offre = s.offre; const d = dessin(s); poly.definir(JSON.stringify(d) === vide ? d : { ...d }, c.calme); c.dessiner(); };
  if (!vu) { monte.v = 0; veille = new IntersectionObserver((l) => { if (l[l.length - 1].isIntersecting) { vu = true; veille.disconnect(); suivre(); } }, { threshold: .35 }); veille.observe(c.boite); } else suivre();
  const viserTon = () => c.teintes[etatDefi().offre === 'perform' ? 'cuivre' : 'vert']; ton.copy(viserTon()); mSocle.color.copy(ton);
  doc.addEventListener('synboli:defi', suivre);
  function image(dt) {
    t += dt; if (dt) { if (vu) { monte.c = 1; monte.pas(Math.min(dt, .034), 60, 9); } ton.lerp(viserTon(), 1 - Math.exp(-4 * dt)); mSocle.color.copy(ton); if (vu) poly.image(dt); }
    const m = monte.v, k = poly.taille, e = Math.min(1.25, 5 / Math.max(3.4, k.l.v)); socle.position.y = (m - 1) * (H + .2); socle.visible = m > .02; contact.material.opacity = (c.sombre ? .55 : .3) * borne(m);
    poly.groupe.scale.setScalar(e); poly.groupe.position.y = H - k.bas.v * e + .3 + (m - 1) * .4; if (dt) revenir(c, dt); pivot.rotation.y = Math.sin(t * .26) * .34 - .24 + c.tour.x + c.pointeur.x * .08; socle.rotation.y = pivot.rotation.y; cible.y = 1.5; cadrer(c, cible, dir, c.largeur < 620 ? 6 : 6.6, 5.9);
  }
  return { image, fixe() { monte.v = 1; image(0); }, theme(x) { poly.theme(x); sol.regler(); ton.copy(viserTon()); mSocle.color.copy(ton); }, detruire() { if (veille) veille.disconnect(); doc.removeEventListener('synboli:defi', suivre); } };
}

/* accueil : la fiche d'exemple se remplit, la chaîne suit ligne par ligne */
const EXEMPLE = [[.45, { application: 'cosmetics' }], [.95, { rang: 0 }], [1.95, { familles: 2 }], [2.45, { indispensables: [1, 7], proprietes: 11 }], [2.95, { cadres: 2 }], [3.45, { offre: 'discover' }]];
function sceneExemple(c) {
  const poly = creerPolymere(c), vue = presenter(c, poly, { marge: 1.12, haut: 1.08 }), fiche = c.boite.closest('.fiche'); let s = { ...dessin(VIDE) }, k = 0, t = 0; const fini = () => { while (k < EXEMPLE.length) Object.assign(s, EXEMPLE[k++][1]); };
  if (c.calme || !fiche) fini(); poly.definir({ ...s }, true); vue.theme(c.teintes);
  return { image(dt) { if (k < EXEMPLE.length && fiche.classList.contains('est-visible')) { t = t || performance.now(); const passe = (performance.now() - t) / 1000; let neuf = false; while (k < EXEMPLE.length && passe > EXEMPLE[k][0]) { Object.assign(s, EXEMPLE[k++][1]); neuf = true; } if (neuf) poly.definir({ ...s }); } vue.image(dt); }, fixe() { vue.image(0); }, theme: vue.theme };
}

/* 7. Montage */

const REGLAGES = {
  casier: [sceneCasier, { champ: 26, ombres: 6, tournable: true }],
  gabarit: [sceneGabarit, { champ: 28, ombres: 6, tournable: true }],
  bocal: [sceneBocal, { champ: 24, ombres: 4.5, densite: 1.75 }],
  duo: [sceneDuo, { champ: 15, ombres: 9, densite: 1.75 }],
  defi: [sceneDefi, { champ: 24, ombres: 5, tournable: true }],
  resultat: [sceneResultat, { champ: 24, ombres: 6, tournable: true }],
  exemple: [sceneExemple, { champ: 24, ombres: 5, tournable: true }]
};
doc.querySelectorAll('[data-offre3d]').forEach((b) => { const r = REGLAGES[b.dataset.offre3d]; if (r) { if (b.dataset.offre3d === 'defi') placerDefi(b); monter3D(b, r[0], r[1]); } });
