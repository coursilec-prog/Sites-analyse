/* ==========================================================================
   Synboli, socle commun des scènes 3D (socle3d.js, module ES)
   --------------------------------------------------------------------------
   Une même lumière de studio pour tout le site : objets satinés aux couleurs de la charte,
   posés sur la page blanche avec une ombre douce ; en thème sombre, la même scène de nuit

     import { monter3D } from './socle3d.js';
     monter3D(boite, async (c) => {
       const bille = new c.T.Mesh(new c.T.SphereGeometry(1, 48, 32), c.matiere(c.teintes.acier));
       c.scene.add(bille);
       return {
         image(dt, t) { bille.rotation.y = t * .3 + c.tour.x; },   chaque image
         taille(l, h) {},                                          facultatif, après un changement de taille
         theme(teintes) { bille.material.color.copy(teintes.acier); },   facultatif
         fixe() {},                                                facultatif, pose de l'image unique
         allege(niveau) {},                                        facultatif, appareil lent : 1 puis 2
         detruire() {}                                             facultatif
       };
     }, { champ: 32, distance: 9 });

   La boîte reçoit un <canvas class="toile3d" aria-hidden="true"> et l'attribut data-etat3d : attente, pret, repli
   La scène n'est montée qu'à l'approche de l'écran, ne tourne que visible, et se libère quand elle est loin
   Sans WebGL 2, si three ne charge pas ou si le contexte est perdu : data-etat3d="repli", le contenu de secours de la boîte reste visible
   Avec ?capture=1 ou prefers-reduced-motion : une seule image, redessinée au changement de taille ou de thème

   Options : champ (angle de vue en degrés), distance (de la caméra), ombres (carte d'ombres réelles), tournable (glisser pour tourner, avec élan,
   sans retenir le défilement vertical sur téléphone), clavier (flèches quand la boîte a le focus), marge (approche, en hauteurs d'écran), densite (plafond de pixels)

   Contexte c : T (three), rendu, scene, camera, boite, largeur, hauteur, teintes, sombre, calme, tactile,
     pointeur { x, y (de -1 à 1, lissés), vx, vy (vitesse), dedans, bas }, tour { x, y (radians, avec élan), saisi },
     matiere(couleur, { mat, verre, metal }), ombre(largeur, profondeur, force), viser(objets) (premier objet sous le pointeur),
     plan(z) (point du plan z sous le pointeur), dessiner() (demande une image quand la scène est calme)
   ========================================================================== */

const doc = document, racine = doc.documentElement;

export const borne = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const melange = (a, b, t) => a + (b - a) * t;
export const lisse = (a, b, v) => { const t = borne((v - a) / (b - a)); return t * t * (3 - 2 * t); };
/* approche amortie, indépendante de la cadence : v = vers(v, cible, 6, dt) */
export const vers = (v, cible, force, dt) => cible + (v - cible) * Math.exp(-force * dt);
export function alea(graine) {
  let a = (graine >>> 0) || 0x9e3779b9;
  return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export const calme = () => racine.classList.contains('capture') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const sombre = () => racine.getAttribute('data-theme') === 'sombre';
const CHARTE = { anthracite: '#363537', blanc: '#ffffff', grisChaud: '#625d5d', grisClair: '#d6d5d7', acier: '#759aab', carmin: '#9f2436', cuivre: '#d49c6a', sable: '#e4d7c5', vert: '#005348', nuit: '#272836' };
/* de nuit, le carmin, le vert et les encres montent d'un ton pour se détacher du fond */
const DE_NUIT = { anthracite: '#8f93a8', grisChaud: '#8a858a', carmin: '#d9304a', vert: '#1f8a78', nuit: '#6d7388' };

/* ?qualite=fixe : essais sur machine sans carte graphique, la densité ne baisse pas */
const QUALITE_FIXE = /[?&]qualite=fixe/.test(location.search);
let promesse = null, WEBGL = null;
function three() { return promesse || (promesse = import(new URL('../vendor/three/three.module.min.js', import.meta.url).href)); }
export function webgl() {
  if (WEBGL === null) { try { const e = doc.createElement('canvas').getContext('webgl2'); WEBGL = !!e; if (e) { const p = e.getExtension('WEBGL_lose_context'); if (p) p.loseContext(); } } catch (e) { WEBGL = false; } }
  return WEBGL;
}

/* Studio : trois boîtes à lumière autour d'une pièce pâle, précalculées pour les reflets */
function studio(T, rendu, nuit) {
  const s = new T.Scene(), g = new T.BoxGeometry(1, 1, 1), jeter = [g];
  const piece = new T.MeshBasicMaterial({ color: nuit ? 0x20212c : 0xe3e6ea, side: T.BackSide }); jeter.push(piece);
  const murs = new T.Mesh(g, piece); murs.scale.set(20, 14, 20); s.add(murs);
  const lampe = (x, y, z, l, h, force, teinte) => {
    const m = new T.MeshBasicMaterial({ color: new T.Color(teinte).multiplyScalar(force) }); jeter.push(m);
    const b = new T.Mesh(g, m); b.position.set(x, y, z); b.scale.set(l, h, .1); b.lookAt(0, 0, 0); s.add(b);
  };
  lampe(-5, 6, 5, 7, 5, nuit ? 5 : 6.5, 0xffffff);
  lampe(7, 1.5, 3, 2, 8, nuit ? 3 : 3.2, nuit ? 0xa9c3cf : 0xffffff);
  lampe(0, -4, -7, 9, 3, nuit ? 1.6 : 1.8, 0xe4d7c5);
  const sol = new T.MeshBasicMaterial({ color: nuit ? 0x15161e : 0xc8ccd3 }); jeter.push(sol);
  const bas = new T.Mesh(g, sol); bas.position.y = -6.8; bas.scale.set(20, .1, 20); s.add(bas);
  const p = new T.PMREMGenerator(rendu), carte = p.fromScene(s, .035);
  p.dispose(); jeter.forEach((o) => o.dispose());
  return carte;
}

let vivantes = 0;
/* trois toiles vivantes au plus par page : quand une de plus naît, la plus éloignée de l'écran se libère, elle renaîtra à l'approche */
const PLAFOND = 3, registre = new Set();
const eloignement = (b) => { const r = b.getBoundingClientRect(); return r.top > innerHeight ? r.top - innerHeight : r.bottom < 0 ? -r.bottom : 0; };
function faireDeLaPlace(sauf) {
  while (vivantes > PLAFOND && !calme()) {
    let loin = null, d = 1; registre.forEach((x) => { const e = x === sauf ? 0 : eloignement(x.boite); if (e > d) { d = e; loin = x; } });
    if (!loin) return; loin.liberer();
  }
}

export function monter3D(boite, fabrique, options = {}) {
  if (!boite || boite.dataset.etat3d) return null;
  const o = { champ: 32, distance: 9, ombres: false, tournable: false, clavier: false, marge: .6, densite: 2, ...options };
  const etat = (e) => { boite.dataset.etat3d = e; };
  etat('attente');
  if (!webgl()) { etat('repli'); return null; }
  let vie = null, visible = false, enCours = false;

  async function naitre() {
    if (vie || enCours) return; enCours = true;
    let T; try { T = await three(); } catch (e) { etat('repli'); return; }
    /* la première image d'une scène occupe le fil principal : elle attend que le préchargeur se soit ouvert, il reste fluide */
    while (racine.classList.contains('prechargement')) await new Promise((r) => setTimeout(r, 40));
    const toile = doc.createElement('canvas'); toile.className = 'toile3d'; toile.setAttribute('aria-hidden', 'true');
    let rendu; try { rendu = new T.WebGLRenderer({ canvas: toile, antialias: true, alpha: true, powerPreference: 'high-performance' }); } catch (e) { etat('repli'); return; }
    vivantes++;
    const tactile = matchMedia('(pointer: coarse)').matches;
    rendu.toneMapping = T.NeutralToneMapping; rendu.toneMappingExposure = 1;
    if (o.ombres) { rendu.shadowMap.enabled = true; rendu.shadowMap.type = T.VSMShadowMap; }
    const scene = new T.Scene(), camera = new T.PerspectiveCamera(o.champ, 1, .1, 200);
    camera.position.z = o.distance;
    const cle = new T.DirectionalLight(0xffffff, 1.6); cle.position.set(-4, 7, 6); scene.add(cle);
    if (o.ombres) { cle.castShadow = true; cle.shadow.mapSize.set(tactile ? 512 : 1024, tactile ? 512 : 1024); cle.shadow.radius = 9; cle.shadow.blurSamples = tactile ? 8 : 14; cle.shadow.bias = -.0004; cle.shadow.normalBias = .04;
      const k = cle.shadow.camera, p = o.ombres === true ? 6 : o.ombres; k.left = k.bottom = -p; k.right = k.top = p; k.near = .5; k.far = 40; }

    const teintes = {}; Object.keys(CHARTE).forEach((k) => { teintes[k] = new T.Color(); }); teintes.papier = new T.Color(); teintes.encre = new T.Color();
    let carte = null, objet = null, image = 0, avant = 0, temps = 0, lent = 0, mesure = 0, niveau = 0, densite = 1, fini = false;
    const jeter = [];
    const c = {
      T, rendu, scene, camera, boite, cle, teintes, tactile, calme: calme(), sombre: sombre(), largeur: 1, hauteur: 1,
      pointeur: { x: 0, y: 0, vx: 0, vy: 0, dedans: false, bas: false, brutX: 0, brutY: 0 }, tour: { x: 0, y: 0, vx: 0, vy: 0, saisi: false },
      matiere(couleur, r = {}) {
        const m = r.verre
          ? new T.MeshPhysicalMaterial({ color: couleur, roughness: .08, metalness: 0, transparent: true, opacity: r.opacite || .28, clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: 1.5, side: T.DoubleSide, depthWrite: false })
          : r.mat ? new T.MeshStandardMaterial({ color: couleur, roughness: .82, metalness: 0 })
            : r.metal ? new T.MeshStandardMaterial({ color: couleur, roughness: .26, metalness: .9 })
              : new T.MeshPhysicalMaterial({ color: couleur, roughness: .42, metalness: 0, clearcoat: .55, clearcoatRoughness: .28 });
        jeter.push(m); return m;
      },
      ombre(l = 4, p = 4, force = .3) {
        const k = doc.createElement('canvas'); k.width = k.height = 128; const x = k.getContext('2d'), d = x.createRadialGradient(64, 64, 0, 64, 64, 64);
        [[0, 1], [.25, .72], [.5, .34], [.75, .09], [1, 0]].forEach(([a, b]) => d.addColorStop(a, `rgba(20,21,32,${b})`)); x.fillStyle = d; x.fillRect(0, 0, 128, 128);
        const tx = new T.CanvasTexture(k), g = new T.PlaneGeometry(l, p), m = new T.MeshBasicMaterial({ map: tx, transparent: true, opacity: force, depthWrite: false, toneMapped: false });
        const s = new T.Mesh(g, m); s.rotation.x = -Math.PI / 2; s.renderOrder = -1; jeter.push(tx, g, m); return s;
      },
      viser(objets) { if (!c.pointeur.dedans) return null; rayon.setFromCamera(point.set(c.pointeur.brutX, c.pointeur.brutY), camera); return rayon.intersectObjects(objets, true)[0] || null; },
      plan(z = 0) { rayon.setFromCamera(point.set(c.pointeur.brutX, c.pointeur.brutY), camera); const r = rayon.ray, k = (z - r.origin.z) / r.direction.z; return new T.Vector3().copy(r.direction).multiplyScalar(k).add(r.origin); },
      dessiner() { if (c.calme) poserFixe(); }
    };
    const rayon = new T.Raycaster(), point = new T.Vector2();

    function peindre() {
      c.sombre = sombre();
      Object.keys(CHARTE).forEach((k) => teintes[k].set(c.sombre && DE_NUIT[k] || CHARTE[k]));
      const st = getComputedStyle(racine); teintes.papier.set(st.getPropertyValue('--papier').trim() || '#ffffff'); teintes.encre.set(st.getPropertyValue('--encre').trim() || '#272836');
      if (carte) carte.dispose(); carte = studio(T, rendu, c.sombre); scene.environment = carte.texture;
      scene.environmentIntensity = c.sombre ? 1.05 : .66; cle.intensity = c.sombre ? 1.7 : 1.25;
      if (objet && objet.theme) objet.theme(teintes);
    }
    function mesurer() {
      const r = boite.getBoundingClientRect(), l = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
      c.largeur = l; c.hauteur = h;
      rendu.setPixelRatio(Math.min(devicePixelRatio || 1, tactile ? Math.min(o.densite, 1.75) : o.densite) * densite); rendu.setSize(l, h, false);
      camera.aspect = l / h; camera.updateProjectionMatrix();
      if (objet && objet.taille) objet.taille(l, h);
    }
    function poserFixe() { if (!objet || fini) return; if (objet.fixe) objet.fixe(); else if (objet.image) objet.image(0, 0); rendu.render(scene, camera); }

    function avancer(dt) {
      temps += dt;
      const p = c.pointeur, q = c.tour;
      const nx = vers(p.x, p.dedans ? p.brutX : 0, p.dedans ? 9 : 2.5, dt), ny = vers(p.y, p.dedans ? p.brutY : 0, p.dedans ? 9 : 2.5, dt);
      if (dt > 0) { p.vx = vers(p.vx, (nx - p.x) / dt, 12, dt); p.vy = vers(p.vy, (ny - p.y) / dt, 12, dt); } p.x = nx; p.y = ny;
      if (!q.saisi) { q.x += q.vx * dt; q.y += q.vy * dt; const f = Math.exp(-2.2 * dt); q.vx *= f; q.vy *= f; q.y = vers(q.y, 0, .8, dt); }
      objet.image(dt, temps);
    }
    function boucle(maintenant) {
      image = 0; if (fini || !visible || doc.hidden || !objet) return;
      image = requestAnimationFrame(boucle);
      const ecart = avant ? maintenant - avant : 16; avant = maintenant;
      /* image longue : le temps qui manque est rattrapé par petits pas, un assemblage dure pareil sur tous les appareils */
      for (let reste = Math.min(ecart, 240); reste > .5; reste -= 50) avancer(Math.min(reste, 50) / 1000);
      rendu.render(scene, camera);
      /* appareil lent : on baisse d'abord la densité de pixels, puis on prévient la scène */
      if (!QUALITE_FIXE && temps > 1 && ecart < 400) { mesure++; lent += ecart; if (mesure >= 45) { const moyenne = lent / mesure; mesure = lent = 0;
        if (moyenne > 27 && niveau < 3) { niveau++; if (niveau === 1 || niveau === 3) { densite = niveau === 1 ? .75 : .55; mesurer(); } else if (objet.allege) objet.allege(1); if (niveau === 3 && objet.allege) objet.allege(2); } } }
    }
    /* mouvement réduit : la scène suit la main ou les flèches, sans élan */
    function tournerCalme(pas) { c.tour.x += pas; c.tour.vx = c.tour.vy = 0; poserFixe(); }
    function relancer() { if (c.calme) { poserFixe(); return; } if (!image && visible && !fini && !doc.hidden) { avant = 0; image = requestAnimationFrame(boucle); } }

    const situer = (e) => { const r = toile.getBoundingClientRect(); c.pointeur.brutX = ((e.clientX - r.left) / r.width) * 2 - 1; c.pointeur.brutY = 1 - ((e.clientY - r.top) / r.height) * 2; };
    let px = 0, py = 0, pt = 0;
    const ecoutes = [
      [boite, 'pointermove', (e) => { situer(e); c.pointeur.dedans = true;
        if (c.tour.saisi) { const dx = e.clientX - px, dy = e.clientY - py, n = performance.now(), d = Math.max(8, n - pt) / 1000; px = e.clientX; py = e.clientY; pt = n;
          c.tour.x += dx * .008; c.tour.y = borne(c.tour.y + dy * .006, -.9, .9); c.tour.vx = melange(c.tour.vx, dx * .008 / d, .5); c.tour.vy = melange(c.tour.vy, dy * .006 / d, .5); if (c.calme) tournerCalme(0); } }],
      [boite, 'pointerleave', () => { if (!c.tour.saisi) c.pointeur.dedans = false; }],
      [boite, 'pointerdown', (e) => { situer(e); c.pointeur.dedans = c.pointeur.bas = true; if (!o.tournable || e.button || e.target.closest('a,button,input,select,label')) return;
        c.tour.saisi = true; c.tour.vx = c.tour.vy = 0; px = e.clientX; py = e.clientY; pt = performance.now(); boite.classList.add('est-saisi'); }],
      [window, 'pointerup', () => { c.pointeur.bas = false; if (c.tour.saisi) { c.tour.saisi = false; boite.classList.remove('est-saisi'); if (performance.now() - pt > 90) c.tour.vx = c.tour.vy = 0; if (tactile) c.pointeur.dedans = false; } }],
      [window, 'pointercancel', () => { c.pointeur.bas = c.pointeur.dedans = c.tour.saisi = false; boite.classList.remove('est-saisi'); }],
      [boite, 'keydown', (e) => { if (!o.clavier) return; const k = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!k) return; e.preventDefault(); if (c.calme) tournerCalme(k * .35); else c.tour.vx += k * 1.6; }],
      [doc, 'visibilitychange', () => relancer()],
      [doc, 'synboli:theme', () => { peindre(); if (c.calme) poserFixe(); }],
      [toile, 'webglcontextlost', (e) => { e.preventDefault(); if (!fini) { mourir(); etat('repli'); veille.disconnect(); } }]
    ];
    ecoutes.forEach(([n, t, f]) => n.addEventListener(t, f, { passive: t !== 'keydown' && t !== 'webglcontextlost' }));
    if (o.tournable) boite.classList.add('est-tournable');
    const tailleur = new ResizeObserver(() => { mesurer(); if (c.calme) poserFixe(); else if (objet && !image) rendu.render(scene, camera); });

    function mourir() {
      if (fini) return; fini = true; cancelAnimationFrame(image); tailleur.disconnect(); ecoutes.forEach(([n, t, f]) => n.removeEventListener(t, f));
      if (objet && objet.detruire) objet.detruire();
      scene.traverse((x) => { if (x.geometry) x.geometry.dispose(); [].concat(x.material || []).forEach((m) => m.dispose()); if (x.isInstancedMesh) x.dispose(); });
      jeter.forEach((x) => x.dispose()); if (carte) carte.dispose(); rendu.dispose(); rendu.forceContextLoss(); toile.remove(); vivantes--; registre.delete(vie); vie = null;
    }
    vie = { boite, mourir, relancer, c, liberer() { mourir(); etat('attente'); } };
    registre.add(vie); faireDeLaPlace(vie);
    peindre(); boite.appendChild(toile); mesurer();
    try { objet = await fabrique(c) || {}; } catch (e) { mourir(); etat('repli'); console.warn('Scène 3D', e); return; } finally { enCours = false; }
    if (fini) return;
    if (!objet.image) objet.image = () => {};
    mesurer(); tailleur.observe(boite);
    if (c.calme) poserFixe(); else { objet.image(0, 0); rendu.render(scene, camera); }
    etat('pret'); relancer();
  }

  const veille = new IntersectionObserver((l) => { visible = l[l.length - 1].isIntersecting; if (vie) vie.relancer(); else if (visible && boite.dataset.etat3d === 'attente') naitre(); }, { rootMargin: '4% 0px' });
  const approche = new IntersectionObserver((l) => {
    if (l[l.length - 1].isIntersecting) naitre();
    else if (vie && vivantes > 2 && !calme()) { const r = boite.getBoundingClientRect(); if (r.top > innerHeight * 3 || r.bottom < -innerHeight * 2) { vie.mourir(); etat('attente'); } }
  }, { rootMargin: Math.round(o.marge * 100) + '% 0px' });
  veille.observe(boite); approche.observe(boite);
  return { get contexte() { return vie && vie.c; }, demonter() { veille.disconnect(); approche.disconnect(); if (vie) vie.mourir(); delete boite.dataset.etat3d; } };
}
