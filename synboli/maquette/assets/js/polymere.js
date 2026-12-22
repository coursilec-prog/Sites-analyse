/* ==========================================================================
   Synboli, visualisations génératives (polymere.js)
   --------------------------------------------------------------------------
   Monte automatiquement chaque élément [data-polymere] au chargement :
     champ    l'espace des candidats criblé par l'IA (canvas, ouverture de l'accueil)
     boucle   la boucle de découverte en quatre nœuds (SVG, section sombre)
     espace   de l'espace virtuel aux candidats testés (canvas, piloté par le défilement)
     chaine   chaîne de polymère décorative (SVG, séparateur ou carte)
   API publique : window.Polymere = { monter(el), demonter(el) }
   Aucune dépendance. Le script n'écrit aucun texte rédigé : les seuls repères
   textuels sont des chiffres de graduation, ou des textes lus dans les enfants
   [data-repere] fournis par la page (voir notes/polymere.md).
   Sommaire
     1. Utilitaires (aléatoire à graine, courbes, palette, horloge, observateurs)
     2. Bases communes (Visuel, VisuelToile, cadre de graphique, axes, fragments)
     3. Champ   4. Boucle   5. Espace   6. Chaîne
     7. Montage automatique et API
   ========================================================================== */
(function () {
  'use strict';

  if (window.Polymere) return;

  const RACINE = document.documentElement;
  const NS = 'http://www.w3.org/2000/svg';
  const TAU = Math.PI * 2;

  /* ------------------------------------------------------------------------
     1. Utilitaires
     ------------------------------------------------------------------------ */

  /* 1.1 Aléatoire à graine (mulberry32) : mêmes graines, mêmes dessins */
  function alea(graine) {
    let a = (graine >>> 0) || 0x9e3779b9;
    const r = function () {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    r.entre = (min, max) => min + (max - min) * r();
    r.gauss = () => {
      let u = 0;
      while (u === 0) u = r();
      return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * r());
    };
    return r;
  }

  /* 1.2 Courbes d'animation (toutes bornées à [0, 1]) */
  const borne = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
  const melange = (a, b, t) => a + (b - a) * t;
  const lisse = (x) => { x = borne(x); return x * x * (3 - 2 * x); };
  const plage = (a, b, x) => lisse((x - a) / (b - a));
  const doux = (x) => { x = borne(x); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
  const sortie = (x) => { x = borne(x); return 1 - Math.pow(1 - x, 3); };

  function entierAttr(el, nom, defaut) {
    const v = parseInt(el.getAttribute('data-' + nom), 10);
    return Number.isFinite(v) ? v : defaut;
  }

  /* 1.3 Palette : lue dans les variables CSS du thème en cours, valeurs de secours du thème clair */
  let PALETTE = null;
  function palette() {
    if (PALETTE) return PALETTE;
    const cs = getComputedStyle(RACINE);
    const lire = (nom, defaut) => (cs.getPropertyValue(nom) || '').trim() || defaut;
    PALETTE = {
      encre: lire('--encre', '#272836'),
      graphite: lire('--graphite', '#363537'),
      acier: lire('--acier', '#759aab'),
      acierFonce: lire('--acier-fonce', '#4a6d7d'),
      acierClair: lire('--acier-clair', '#a9c3cf'),
      brume: lire('--brume', '#e8eef1'),
      papier: lire('--papier', '#f9f9f9'),
      carmin: lire('--carmin', '#9f2436'),
      texteDoux: lire('--texte-doux', '#625d5d'),
      mono: lire('--mono', "'Plex Mono', ui-monospace, monospace")
    };
    return PALETTE;
  }
  /* même couleur, transparente : « #e8eef1 » et .9 donnent « rgba(232,238,241,.9) » */
  function voile(hexa, alpha) {
    const n = parseInt(hexa.slice(1), 16);
    return 'rgba(' + (n >> 16 & 255) + ',' + (n >> 8 & 255) + ',' + (n & 255) + ',' + alpha + ')';
  }

  /* 1.4 Mouvement réduit ou mode capture : on dessine directement l'état final */
  const requeteCalme = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  function estFige() {
    return requeteCalme.matches || RACINE.classList.contains('capture') ||
      /(?:^|&)capture=1(?:&|$)/.test(location.search.slice(1));
  }
  const pointeurFin = () => !!(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);

  /* 1.5 Horloge partagée : une seule boucle requestAnimationFrame pour tous les visuels animés.
     Chaque visuel expose avancer(dt) ; il renvoie false quand il n'a plus besoin d'images.
     Le temps passé par image est noté dans Polymere.mesures (moyenne glissante, maximum). */
  const mesures = {};
  function noter(type, ms) {
    const m = mesures[type] || (mesures[type] = { images: 0, moyenne: 0, max: 0 });
    m.images++;
    m.moyenne += (ms - m.moyenne) / Math.min(m.images, 120);
    if (m.images > 20 && ms > m.max) m.max = ms;
  }
  const Horloge = {
    actifs: new Set(), id: 0, avant: 0,
    ajouter(v) {
      this.actifs.add(v);
      if (!this.id) { this.avant = performance.now(); this.id = requestAnimationFrame(tic); }
    },
    retirer(v) {
      this.actifs.delete(v);
      if (!this.actifs.size && this.id) { cancelAnimationFrame(this.id); this.id = 0; }
    }
  };
  function tic(maintenant) {
    const dt = Math.min(.05, Math.max(0, (maintenant - Horloge.avant) / 1000));
    Horloge.avant = maintenant;
    Horloge.id = 0;
    for (const v of Array.from(Horloge.actifs)) {
      const t0 = performance.now();
      const encore = v.avancer(dt) !== false;
      noter(v.type, performance.now() - t0);
      if (!encore) Horloge.actifs.delete(v);
    }
    if (Horloge.actifs.size) Horloge.id = requestAnimationFrame(tic);
  }

  /* 1.6 Observateurs partagés : visibilité (pause hors écran), taille (ResizeObserver) */
  const registre = new Map();
  let obsVue = null, obsTaille = null;
  function observateurs() {
    if (!obsVue && 'IntersectionObserver' in window) {
      obsVue = new IntersectionObserver((entrees) => {
        for (const e of entrees) {
          const v = registre.get(e.target);
          if (v) v.vu(e.isIntersecting, e.intersectionRatio);
        }
      }, { threshold: [0, .3] });
    }
    if (!obsTaille && 'ResizeObserver' in window) {
      obsTaille = new ResizeObserver((entrees) => {
        for (const e of entrees) {
          const v = registre.get(e.target);
          if (v) v.taille();
        }
      });
    }
  }
  document.addEventListener('visibilitychange', () => registre.forEach((v) => v.relancer()));
  /* changement de thème (theme.js) : la palette est relue et chaque toile se repeint tout de suite ; les SVG suivent leurs variables CSS */
  document.addEventListener('synboli:theme', () => {
    PALETTE = null;
    registre.forEach((v) => { if (v.toile) { v.fondPret = false; v.dessiner(); } });
  });

  /* 1.7 Suivi des étapes d'un bloc piloté par le défilement (boucle, espace).
     Calcule une progression continue p dans [0, n-1] à partir de la position des étapes
     par rapport au centre de l'écran, et l'étape active (celle dont le centre est le plus proche).
     Pose la classe est-actif sur l'étape, data-actif="n" sur le bloc, et émet polymere:etape. */
  function suivreEtapes(bloc, attribut, rappel, visuel) {
    const etapes = Array.from(bloc.querySelectorAll('[' + attribut + ']'))
      .sort((a, b) => (parseFloat(a.getAttribute(attribut)) || 0) - (parseFloat(b.getAttribute(attribut)) || 0));
    if (!etapes.length) return null;
    let attente = 0, actifPrecedent = 0;
    /* ligne de lecture : le centre de l'écran ; si le visuel est empilé au dessus des étapes
       (téléphone, visuel collant en haut), le milieu de la partie visible sous le visuel */
    function ligne() {
      const H = window.innerHeight;
      if (!visuel) return H / 2;
      const rv = visuel.getBoundingClientRect(), re = etapes[0].getBoundingClientRect();
      const empile = rv.left < re.right - 1 && re.left < rv.right - 1;
      return empile && rv.bottom > 0 && rv.bottom < H * .75 ? (rv.bottom + H) / 2 : H / 2;
    }
    function mesurer() {
      attente = 0;
      const c = ligne();
      const centres = etapes.map((e) => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; });
      const n = centres.length;
      let p = 0;
      if (c <= centres[0]) p = 0;
      else if (c >= centres[n - 1]) p = n - 1;
      else {
        for (let k = 0; k < n - 1; k++) {
          if (c < centres[k + 1]) { p = k + (c - centres[k]) / Math.max(1, centres[k + 1] - centres[k]); break; }
        }
      }
      let actif = 0, ecart = Infinity;
      centres.forEach((y, k) => { const d = Math.abs(y - c); if (d < ecart) { ecart = d; actif = k; } });
      const numero = parseInt(etapes[actif].getAttribute(attribut), 10) || actif + 1;
      if (numero !== actifPrecedent) {
        etapes.forEach((e, k) => e.classList.toggle('est-actif', k === actif));
        bloc.setAttribute('data-actif', String(numero));
        if (actifPrecedent) bloc.dispatchEvent(new CustomEvent('polymere:etape', { detail: { etape: numero } }));
        actifPrecedent = numero;
      }
      rappel(p, actif + 1);
    }
    const demander = () => { if (!attente) attente = requestAnimationFrame(mesurer); };
    window.addEventListener('scroll', demander, { passive: true });
    window.addEventListener('resize', demander);
    mesurer();
    return {
      mesurer,
      arreter() {
        window.removeEventListener('scroll', demander);
        window.removeEventListener('resize', demander);
        if (attente) cancelAnimationFrame(attente);
      }
    };
  }

  /* ------------------------------------------------------------------------
     2. Bases communes
     ------------------------------------------------------------------------ */

  /* 2.1 Visuel : cycle de vie commun (montage, taille, visibilité, pause) */
  class Visuel {
    constructor(el, type) {
      this.el = el;
      this.type = type;
      this.fige = estFige();
      this.visible = false;
      this.anime = !this.fige;
      this.l = 0;
      this.h = 0;
    }
    monter() {
      this.el.classList.add('polymere');
      if (this.fige) this.el.classList.add('est-fige');
      this.mesurer();
      this.installer();
      if (this.l > 0 && this.h > 0) { this.redimensionner(); this.dessiner(); }
      if (obsVue) obsVue.observe(this.el); else this.vu(true, 1);
      if (obsTaille) obsTaille.observe(this.el);
    }
    mesurer() {
      const l = this.el.clientWidth, h = this.el.clientHeight;
      const change = l !== this.l || h !== this.h;
      this.l = l;
      this.h = h;
      return change;
    }
    taille() {
      if (this.mesurer() && this.l > 0 && this.h > 0) { this.redimensionner(); this.dessiner(); }
    }
    vu(visible) { this.visible = visible; this.relancer(); }
    relancer() {
      if (this.anime && this.visible && !document.hidden && !this.fige && this.l > 0) Horloge.ajouter(this);
      else Horloge.retirer(this);
    }
    demonter() {
      Horloge.retirer(this);
      if (obsVue) obsVue.unobserve(this.el);
      if (obsTaille) obsTaille.unobserve(this.el);
      this.detruire();
      this.el.classList.remove('est-fige', 'est-visible');
    }
    installer() {}
    redimensionner() {}
    dessiner() {}
    avancer() { return false; }
    detruire() {}
  }

  /* 2.2 VisuelToile : canvas 2D à densité de pixels plafonnée à 2, traits alignés sur les pixels */
  class VisuelToile extends Visuel {
    installer() {
      const c = document.createElement('canvas');
      c.className = 'polymere__toile';
      c.setAttribute('aria-hidden', 'true');
      this.el.insertBefore(c, this.el.firstChild);
      this.toile = c;
      this.ctx = c.getContext('2d');
      this.dpr = 1;
      this.lireReperes();
      /* les chiffres des axes sont en Plex Mono : on redessine quand la police est prête */
      if (document.fonts && document.fonts.load) {
        document.fonts.load('10px "Plex Mono"').then(() => { this.fondPret = false; this.dessiner(); }, () => {});
      }
    }
    dimensionnerToile() {
      this.dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = Math.max(1, Math.round(this.l * this.dpr)), h = Math.max(1, Math.round(this.h * this.dpr));
      if (this.toile.width !== w) this.toile.width = w;
      if (this.toile.height !== h) this.toile.height = h;
    }
    /* coordonnée nette pour un trait d'épaisseur ep (en px CSS) à la densité courante */
    net(v, ep = 1) {
      const d = this.dpr, w = Math.round(ep * d), x = v * d;
      return ((w % 2) ? Math.floor(x) + .5 : Math.round(x)) / d;
    }
    effacer() {
      const ctx = this.ctx;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, this.toile.width, this.toile.height);
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }
    /* repères textuels fournis par la page : [data-repere="cible"] sert d'étiquette dans le canvas */
    lireReperes() {
      this.etiquettes = Array.from(this.el.querySelectorAll('[data-repere="cible"]'))
        .map((e) => e.textContent.trim()).filter(Boolean);
    }
    detruire() { if (this.toile) this.toile.remove(); }
  }

  /* 2.3 Cadre du graphique : marges pour les axes, exportées en variables CSS
     (--pr-gauche, --pr-haut, --pr-droite, --pr-bas) pour placer les [data-repere] */
  function cadreGraphique(el, l, h) {
    const compact = Math.min(l, h) < 480;
    const g = compact ? 32 : 52, b = compact ? 30 : 44, hh = compact ? 30 : 44, d = compact ? 12 : 20;
    const c = { compact, x0: g, y0: hh, x1: l - d, y1: h - b, pw: l - d - g, ph: h - b - hh };
    el.classList.toggle('est-compact', compact);
    const s = el.style;
    s.setProperty('--pr-gauche', c.x0 + 'px');
    s.setProperty('--pr-haut', c.y0 + 'px');
    s.setProperty('--pr-droite', (l - c.x1) + 'px');
    s.setProperty('--pr-bas', (h - c.y1) + 'px');
    return c;
  }

  /* 2.4 Axes d'instrument : grille de croix, axes fins, graduations, chiffres mono discrets */
  function dessinerAxes(v, c, alpha) {
    if (alpha <= .004) return;
    const ctx = v.ctx, P = palette(), compact = c.compact;
    ctx.save();
    ctx.lineWidth = 1;
    ctx.strokeStyle = P.encre;
    /* croix de repère aux intersections de la grille principale */
    ctx.globalAlpha = .2 * alpha;
    ctx.beginPath();
    const div = 5, bras = compact ? 2.5 : 3.5;
    for (let i = 1; i <= div; i++) {
      for (let j = 0; j < div; j++) {
        if (i === div && j === 0) continue;
        const x = v.net(c.x0 + c.pw * i / div), y = v.net(c.y0 + c.ph * j / div);
        ctx.moveTo(x - bras, y); ctx.lineTo(x + bras + .01, y);
        ctx.moveTo(x, y - bras); ctx.lineTo(x, y + bras + .01);
      }
    }
    ctx.stroke();
    /* axes */
    const xa = v.net(c.x0), ya = v.net(c.y1);
    ctx.globalAlpha = .36 * alpha;
    ctx.beginPath();
    ctx.moveTo(xa, v.net(c.y0));
    ctx.lineTo(xa, ya);
    ctx.lineTo(v.net(c.x1), ya);
    ctx.stroke();
    /* graduations : fines tous les 1/25, principales tous les 1/5 */
    ctx.globalAlpha = .3 * alpha;
    ctx.beginPath();
    const fines = compact ? 20 : 25, pas = fines / 5;
    for (let i = 0; i <= fines; i++) {
      const maj = i % pas === 0, lg = maj ? (compact ? 5 : 7) : (compact ? 2.5 : 3.5);
      const x = v.net(c.x0 + c.pw * i / fines), y = v.net(c.y1 - c.ph * i / fines);
      ctx.moveTo(x, ya); ctx.lineTo(x, ya + lg);
      ctx.moveTo(xa, y); ctx.lineTo(xa - lg, y);
    }
    ctx.stroke();
    /* croix de plan au coin opposé */
    const bc = compact ? 5 : 7, xc = v.net(c.x1), yc = v.net(c.y0);
    ctx.globalAlpha = .34 * alpha;
    ctx.beginPath();
    ctx.moveTo(xc - bc, yc); ctx.lineTo(xc + bc, yc);
    ctx.moveTo(xc, yc - bc); ctx.lineTo(xc, yc + bc);
    ctx.stroke();
    /* chiffres de graduation (0 à 100, sans unité : c'est une illustration) */
    ctx.globalAlpha = .92 * alpha;
    ctx.fillStyle = P.texteDoux;
    ctx.font = '400 ' + (compact ? 9 : 10) + 'px ' + P.mono;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    const dec = compact ? 9 : 12;
    for (let i = 0; i <= 5; i++) {
      if (compact && i % 2) continue;
      ctx.fillText(String(i * 20), c.x0 + c.pw * i / 5, ya + dec);
    }
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let i = 1; i <= 5; i++) {
      if (compact && i % 2) continue;
      ctx.fillText(String(i * 20), xa - dec + 1, c.y1 - c.ph * i / 5);
    }
    ctx.restore();
  }

  /* 2.5 Fragments de chaîne : n nœuds en zigzag (angles de 120°) centrés sur (x, y), liaison b */
  function noeudsFragment(x, y, angle, n, b, sortieXY) {
    const ca = Math.cos(angle), sa = Math.sin(angle), pas = b * .866, demi = b * .25;
    for (let k = 0; k < n; k++) {
      const lx = (k - (n - 1) / 2) * pas, ly = (k % 2 ? demi : -demi);
      sortieXY[2 * k] = x + lx * ca - ly * sa;
      sortieXY[2 * k + 1] = y + lx * sa + ly * ca;
    }
  }

  /* 2.6 Tri par paquets : regroupe des indices par clé entière (un seul tracé par style) */
  function trierParCle(cles, n, nbCles, ordre, debuts) {
    debuts.fill(0);
    for (let i = 0; i < n; i++) debuts[cles[i] + 1]++;
    for (let k = 1; k <= nbCles; k++) debuts[k] += debuts[k - 1];
    const pos = debuts.slice(0, nbCles);
    for (let i = 0; i < n; i++) ordre[pos[cles[i]]++] = i;
  }

  /* ------------------------------------------------------------------------
     3. Champ : l'espace des candidats criblé par l'IA
     Cycle de 12 s : nuage calme qui respire, front de criblage, zone cible qui se resserre
     et relie les retenus en chaînes, deux ou trois candidats finaux en carmin, retour au nuage.
     ------------------------------------------------------------------------ */
  const MAX_CHAMP = 1200;
  const NIV = 10;

  class Champ extends VisuelToile {
    constructor(el) {
      super(el, 'champ');
      this.graine = entierAttr(el, 'graine', 7);
      this.section = el.closest('section') || el;
      this.duree = 12;
      this.temps = this.fige ? 9.5 : .35;
      this.respire = 0;
      this.pointeur = { present: false, dedans: false, x: 0, y: 0 };
      this.zone = null;
      this.finals = null;
      this.deplace = false;
      this.creer();
    }

    /* Candidats en coordonnées normalisées (u vers la droite, v vers le haut), tirés d'un mélange
       d'amas anisotropes, de filaments et d'un fond diffus : l'allure d'une carte de l'espace chimique */
    creer() {
      const r = alea(this.graine * 7919 + 17), N = MAX_CHAMP;
      /* une bande diagonale (deux propriétés corrélées) faite d'amas, quelques familles isolées,
         des filaments, et un halo diffus léger qui laisse de l'air près des axes */
      const comp = [
        { g: [.22, .24, .075, .04, .8], w: 1.1 },
        { g: [.37, .37, .12, .05, .72], w: 2.0 },
        { g: [.52, .47, .085, .055, .35], w: 1.3 },
        { g: [.66, .61, .07, .045, .55], w: 1.45 },
        { g: [.80, .77, .06, .035, .85], w: .8 },
        { g: [.27, .72, .065, .035, -.35], w: .65 },
        { g: [.78, .30, .045, .075, .25], w: .6 },
        { g: [.12, .56, .03, .05, 0], w: .25 },
        { f: [[.08, .36], [.26, .53], [.46, .44]], e: .017, w: .7 },
        { f: [[.50, .12], [.66, .30], [.60, .50]], e: .018, w: .5 },
        { f: [[.60, .73], [.67, .92], [.90, .90]], e: .016, w: .45 },
        { f: [[.15, .87], [.34, .83], [.44, .63]], e: .016, w: .4 },
        { u: 1, w: .42 }
      ];
      const total = comp.reduce((s, c) => s + c.w, 0);
      this.U = new Float32Array(N); this.V = new Float32Array(N);
      this.R = new Float32Array(N); this.Ty = new Uint8Array(N); this.Nf = new Uint8Array(N);
      this.An = new Float32Array(N); this.Ph1 = new Float32Array(N); this.Ph2 = new Float32Array(N);
      this.Om = new Float32Array(N); this.Amp = new Float32Array(N); this.Sc = new Float32Array(N);
      this.El = new Uint8Array(N);
      for (let i = 0; i < N; i++) {
        let u, v, essais = 0;
        do {
          let t = r() * total, c = comp[0];
          for (const k of comp) { t -= k.w; if (t <= 0) { c = k; break; } }
          if (c.g) {
            const [cx, cy, sx, sy, a] = c.g, dx = r.gauss() * sx, dy = r.gauss() * sy;
            u = cx + dx * Math.cos(a) - dy * Math.sin(a);
            v = cy + dx * Math.sin(a) + dy * Math.cos(a);
          } else if (c.f) {
            const [p0, p1, p2] = c.f, t2 = r(), m = 1 - t2;
            u = m * m * p0[0] + 2 * m * t2 * p1[0] + t2 * t2 * p2[0] + r.gauss() * c.e;
            v = m * m * p0[1] + 2 * m * t2 * p1[1] + t2 * t2 * p2[1] + r.gauss() * c.e;
          } else {
            u = r.entre(.03, .97); v = r.entre(.03, .97);
          }
        } while ((u < .02 || u > .98 || v < .025 || v > .975) && ++essais < 20);
        this.U[i] = borne(u, .02, .98);
        this.V[i] = borne(v, .025, .975);
        const t = r();
        this.Ty[i] = t < .14 ? 2 : t < .24 ? 1 : 0;           /* 2 fragment, 1 point encre, 0 point acier */
        this.R[i] = this.Ty[i] === 1 ? r.entre(.75, 1.05) : 1.05 + Math.pow(r(), 2) * .75;
        this.Nf[i] = r() < .45 ? 2 : r() < .7 ? 3 : 4;
        this.An[i] = r() * Math.PI;
        this.Ph1[i] = r() * TAU; this.Ph2[i] = r() * TAU;
        this.Om[i] = TAU / r.entre(5.5, 9.5);
        this.Amp[i] = r.entre(.5, 1.6);
        this.Sc[i] = r();
        this.El[i] = this.Sc[i] > .6 ? 1 : 0;       /* bien noté par le modèle : peut être retenu */
      }
    }

    installer() {
      super.installer();
      this.ecouter();
    }

    redimensionner() {
      this.dimensionnerToile();
      const c = this.cadre = cadreGraphique(this.el, this.l, this.h);
      this.k = c.compact ? .86 : 1;
      this.n = Math.round(borne(Math.sqrt(this.l * this.h) * 1.45, 420, MAX_CHAMP));
      const n = this.n;
      this.X = new Float32Array(n); this.Y = new Float32Array(n);
      this.PX = new Float32Array(n); this.PY = new Float32Array(n);
      this.DX = this.DX && this.DX.length === n ? this.DX : new Float32Array(n);
      this.DY = this.DY && this.DY.length === n ? this.DY : new Float32Array(n);
      this.M = new Float32Array(n); this.DIM = new Float32Array(n); this.NT = new Float32Array(n);
      this.cles = new Uint16Array(n); this.ordre = new Uint32Array(n); this.debuts = new Uint32Array(4 * (NIV + 1) + 2);
      for (let i = 0; i < n; i++) {
        this.X[i] = c.x0 + this.U[i] * c.pw;
        this.Y[i] = c.y1 - this.V[i] * c.ph;
      }
      const m = Math.min(c.pw, c.ph);
      this.rx = .2 * m;
      this.ry = .135 * m;
      this.angleZone = -.6;
      this.zoneBase = { x: c.x0 + .66 * c.pw, y: c.y1 - .60 * c.ph };
      this.zone = { x: this.zoneBase.x, y: this.zoneBase.y };
      this.rNoeud = c.compact ? 2.3 : 2.9;
      this.bFrag = c.compact ? 4.4 : 5.4;
      this.construireLiaisons();
      this.finals = null;
      this.fondPret = false;
    }

    /* Graphe des liaisons possibles sur tout le nuage : chaînes de 7 nœuds au plus, angles ouverts,
       sans cycle. Calculé une fois par taille ; la zone cible n'en montre que la partie retenue. */
    construireLiaisons() {
      const n = this.n, X = this.X, Y = this.Y, m = Math.min(this.cadre.pw, this.cadre.ph);
      const dmax = .066 * m, dmin = this.rNoeud * 2 + 6, d2max = dmax * dmax, El = this.El;
      const cols = Math.ceil(this.l / dmax) + 1, lignes = Math.ceil(this.h / dmax) + 1;
      const tete = new Int32Array(cols * lignes).fill(-1), suivant = new Int32Array(n);
      const caseDe = (i) => Math.min(lignes - 1, Math.max(0, Math.floor(Y[i] / dmax))) * cols +
        Math.min(cols - 1, Math.max(0, Math.floor(X[i] / dmax)));
      for (let i = 0; i < n; i++) { const k = caseDe(i); suivant[i] = tete[k]; tete[k] = i; }
      const paires = [];
      for (let i = 0; i < n; i++) {
        if (!El[i]) continue;
        const cx = Math.floor(X[i] / dmax), cy = Math.floor(Y[i] / dmax);
        for (let gy = cy - 1; gy <= cy + 1; gy++) {
          if (gy < 0 || gy >= lignes) continue;
          for (let gx = cx - 1; gx <= cx + 1; gx++) {
            if (gx < 0 || gx >= cols) continue;
            for (let j = tete[gy * cols + gx]; j !== -1; j = suivant[j]) {
              if (j <= i || !El[j]) continue;
              const dx = X[j] - X[i], dy = Y[j] - Y[i], d2 = dx * dx + dy * dy;
              if (d2 < d2max && d2 > dmin * dmin) paires.push(d2, i, j);
            }
          }
        }
      }
      const idx = [];
      for (let k = 0; k < paires.length; k += 3) idx.push(k);
      idx.sort((a, b) => paires[a] - paires[b]);
      const deg = new Uint8Array(n), parent = new Int32Array(n), taille = new Uint8Array(n).fill(1);
      const voisin = new Int32Array(2 * n).fill(-1);
      for (let i = 0; i < n; i++) parent[i] = i;
      const racine = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
      const angleOuvert = (a, b) => {
        if (deg[a] === 0) return true;
        const k = voisin[2 * a];
        const ux = X[k] - X[a], uy = Y[k] - Y[a], vx = X[b] - X[a], vy = Y[b] - Y[a];
        return (ux * vx + uy * vy) / Math.sqrt((ux * ux + uy * uy) * (vx * vx + vy * vy)) < -.2;
      };
      const liens = [];
      for (const k of idx) {
        const i = paires[k + 1], j = paires[k + 2];
        if (deg[i] > 1 || deg[j] > 1) continue;
        const ri = racine(i), rj = racine(j);
        if (ri === rj || taille[ri] + taille[rj] > 7) continue;
        if (!angleOuvert(i, j) || !angleOuvert(j, i)) continue;
        parent[ri] = rj; taille[rj] += taille[ri];
        voisin[2 * i + deg[i]] = j; voisin[2 * j + deg[j]] = i;
        deg[i]++; deg[j]++;
        liens.push(i, j);
      }
      this.liens = Int32Array.from(liens);
      this.deg = deg;
      const r = alea(this.graine + 101);
      this.delaiLien = new Float32Array(liens.length / 2);
      for (let e = 0; e < this.delaiLien.length; e++) this.delaiLien[e] = r();
    }

    /* Pointeur : écouté sur la section parente, seulement avec une souris ou un stylet */
    ecouter() {
      if (this.fige || !pointeurFin()) return;
      const p = this.pointeur;
      this.surMouvement = (e) => {
        if (e.pointerType === 'touch') return;
        const r = this.el.getBoundingClientRect();
        p.present = true;
        p.x = e.clientX - r.left;
        p.y = e.clientY - r.top;
        p.dedans = p.x >= 0 && p.y >= 0 && p.x <= this.l && p.y <= this.h;
      };
      this.surSortie = () => { p.present = false; p.dedans = false; };
      this.section.addEventListener('pointermove', this.surMouvement, { passive: true });
      this.section.addEventListener('pointerleave', this.surSortie);
    }

    /* Inertie : la zone suit le pointeur avec retard, les points proches s'écartent doucement */
    suivrePointeur(dt) {
      const p = this.pointeur, c = this.cadre;
      let gx = this.zoneBase.x, gy = this.zoneBase.y;
      if (p.present) {
        if (p.dedans) { gx = p.x; gy = p.y; } else { gx += (p.x - this.l / 2) * .05; gy += (p.y - this.h / 2) * .05; }
        gx = borne(gx, c.x0 + this.rx * .8, c.x1 - this.rx * .8);
        gy = borne(gy, c.y0 + this.ry * .8, c.y1 - this.ry * .8);
      }
      const k = 1 - Math.exp(-dt * 1.7);
      this.zone.x += (gx - this.zone.x) * k;
      this.zone.y += (gy - this.zone.y) * k;
      if (!p.dedans && !this.deplace) return;
      const R = c.compact ? 50 : 78, R2 = R * R, force = c.compact ? 7 : 11, kk = 1 - Math.exp(-dt * 4.5);
      const X = this.X, Y = this.Y, DX = this.DX, DY = this.DY;
      let reste = false;
      for (let i = 0; i < this.n; i++) {
        let tx = 0, ty = 0;
        if (p.dedans) {
          const ex = X[i] - p.x, ey = Y[i] - p.y, d2 = ex * ex + ey * ey;
          if (d2 < R2 && d2 > .01) {
            const d = Math.sqrt(d2), f = 1 - d / R, fo = force * f * f / d;
            tx = ex * fo; ty = ey * fo;
          }
        }
        DX[i] += (tx - DX[i]) * kk;
        DY[i] += (ty - DY[i]) * kk;
        if (DX[i] * DX[i] + DY[i] * DY[i] > .0004) reste = true;
      }
      this.deplace = reste;
    }

    avancer(dt) {
      const avant = this.temps;
      this.temps = (this.temps + dt) % this.duree;
      if (this.temps < avant || this.temps < 7.9) { this.finals = null; this.coteFinals = 0; }
      this.respire += dt;
      this.suivrePointeur(dt);
      this.dessiner();
    }

    construireFond() {
      if (!this.fond) this.fond = document.createElement('canvas');
      const f = this.fond;
      f.width = this.toile.width;
      f.height = this.toile.height;
      const ctx = this.ctx;
      this.ctx = f.getContext('2d');
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      dessinerAxes(this, this.cadre, 1);
      this.ctx = ctx;
      this.fondPret = true;
    }

    /* Choix des candidats finaux : bien notés, reliés, au cœur de la zone, espacés entre eux */
    /* côté de la colonne d'étiquettes : à droite de la zone si la place le permet */
    coteEtiquettes() {
      const c = this.cadre, besoin = c.compact ? 16 + 26 : 26 + 34;
      return this.zone.x + this.rx * 1.12 + besoin < this.l - 2 ? 1 : -1;
    }

    choisirFinals() {
      const choix = [], combien = this.cadre.compact ? 2 : 3, ecart = this.rx * .42, cote = this.coteEtiquettes();
      const cands = [];
      for (let i = 0; i < this.n; i++) {
        if (this.M[i] > .97 && this.deg[i] > 0) {
          const ex = (this.PX[i] - this.zone.x) / this.rx, ey = (this.PY[i] - this.zone.y) / this.ry;
          cands.push([this.Sc[i] - .35 * Math.sqrt(ex * ex + ey * ey) + .3 * cote * ex, i]);
        }
      }
      cands.sort((a, b) => b[0] - a[0]);
      for (const [, i] of cands) {
        if (choix.every((j) => Math.hypot(this.PX[i] - this.PX[j], this.PY[i] - this.PY[j]) > ecart)) choix.push(i);
        if (choix.length === combien) break;
      }
      return choix;
    }

    dessiner() {
      if (!this.l || !this.h || !this.X) return;
      const ctx = this.ctx, P = palette(), c = this.cadre, n = this.n, u = this.temps;
      if (!this.fondPret) this.construireFond();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, this.toile.width, this.toile.height);
      ctx.drawImage(this.fond, 0, 0);
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      /* enveloppes du cycle (secondes) */
      const retour = 1 - plage(10.1, 11.6, u);
      const zoneA = plage(1.7, 2.8, u) * (1 - plage(10.1, 11.3, u));
      const echelle = melange(1.55, 1, doux((u - 5.0) / 2.3));
      const lien = doux((u - 5.9) / 2.0) * (1 - plage(9.9, 11.0, u));
      const finale = plage(7.9, 8.8, u) * (1 - plage(9.9, 10.9, u));
      const note = sortie((u - 8.3) / 1.2) * (1 - plage(9.9, 10.9, u));
      const balX = melange(c.x0 - .1 * c.pw, c.x1 + .1 * c.pw, doux((u - 2.2) / 3.1));
      const balA = plage(2.2, 2.7, u) * (1 - plage(4.8, 5.3, u));

      /* positions courantes : respiration, inertie du pointeur, appartenance à la zone */
      const X = this.X, Y = this.Y, PX = this.PX, PY = this.PY, M = this.M, DIM = this.DIM, NT = this.NT;
      const t = this.respire, vivant = this.fige ? 0 : 1;
      const s = 1 + .007 * Math.sin(t * TAU / 7.5) * vivant;
      const cx = c.x0 + c.pw / 2, cy = c.y0 + c.ph / 2;
      const zx = this.zone.x, zy = this.zone.y, ca = Math.cos(this.angleZone), sa = Math.sin(this.angleZone);
      const irx = 1 / (this.rx * echelle), iry = 1 / (this.ry * echelle);
      const lienMax = lien * retour;
      for (let i = 0; i < n; i++) {
        const x = cx + (X[i] - cx) * s + this.Amp[i] * Math.sin(t * this.Om[i] + this.Ph1[i]) * vivant + this.DX[i];
        const y = cy + (Y[i] - cy) * s + this.Amp[i] * Math.cos(t * this.Om[i] * .83 + this.Ph2[i]) * vivant + this.DY[i];
        PX[i] = x; PY[i] = y;
        const ex = x - zx, ey = y - zy;
        const a = (ex * ca + ey * sa) * irx, b = (-ex * sa + ey * ca) * iry;
        M[i] = 1 - plage(.84, 1.02, Math.sqrt(a * a + b * b));
        /* criblé : hors zone, il s'estompe ; dans la zone mais mal noté, il s'estompe à moitié */
        DIM[i] = borne((balX - x) / 48) * (1 - M[i] * (this.El[i] ? 1 : .45)) * retour;
        NT[i] = this.deg[i] ? lienMax * M[i] : 0;
      }

      /* 1. front de criblage : sillage brume puis ligne nette */
      if (balA > .004) {
        const sillage = c.compact ? 44 : 84;
        const g = ctx.createLinearGradient(balX - sillage, 0, balX, 0);
        g.addColorStop(0, voile(P.brume, 0));
        g.addColorStop(1, voile(P.brume, .9));
        ctx.globalAlpha = balA;
        ctx.fillStyle = g;
        ctx.fillRect(balX - sillage, c.y0, sillage, c.ph);
      }

      /* 2. candidats, groupés par style et par opacité (un tracé par paquet) */
      /* force de l'estompage : plus douce en image fixe pour que le nuage reste lisible */
      const cles = this.cles, ordre = this.ordre, debuts = this.debuts, force = this.fige ? .52 : .64;
      for (let i = 0; i < n; i++) {
        const ty = this.Ty[i];
        let a = (ty === 1 ? .52 : ty === 2 ? .82 : .9) * (1 - force * DIM[i]) * (1 - NT[i]);
        cles[i] = ty * (NIV + 1) + Math.round(a * NIV);
      }
      trierParCle(cles, n, 3 * (NIV + 1), ordre, debuts);
      const couleurs = [P.acier, P.encre, P.acierFonce];
      const k = this.k, bf = this.bFrag, nf = new Float32Array(8);
      for (let ty = 0; ty < 3; ty++) {
        for (let q = 1; q <= NIV; q++) {
          const cle = ty * (NIV + 1) + q, d0 = debuts[cle], d1 = debuts[cle + 1];
          if (d1 <= d0) continue;
          ctx.globalAlpha = q / NIV;
          if (ty === 2) {
            /* fragments : liaisons puis nœuds ; ils se contractent quand ils deviennent nœuds de chaîne */
            ctx.strokeStyle = couleurs[2];
            ctx.lineWidth = .8;
            ctx.beginPath();
            for (let o = d0; o < d1; o++) {
              const i = ordre[o], nn = this.Nf[i];
              noeudsFragment(PX[i], PY[i], this.An[i], nn, bf * (1 - NT[i]), nf);
              ctx.moveTo(nf[0], nf[1]);
              for (let j = 1; j < nn; j++) ctx.lineTo(nf[2 * j], nf[2 * j + 1]);
            }
            ctx.stroke();
            ctx.fillStyle = couleurs[2];
            ctx.beginPath();
            const rf = 1.2 * k;
            for (let o = d0; o < d1; o++) {
              const i = ordre[o], nn = this.Nf[i];
              noeudsFragment(PX[i], PY[i], this.An[i], nn, bf * (1 - NT[i]), nf);
              for (let j = 0; j < nn; j++) { ctx.moveTo(nf[2 * j] + rf, nf[2 * j + 1]); ctx.arc(nf[2 * j], nf[2 * j + 1], rf, 0, TAU); }
            }
            ctx.fill();
          } else {
            ctx.fillStyle = couleurs[ty];
            ctx.beginPath();
            for (let o = d0; o < d1; o++) {
              const i = ordre[o], r = this.R[i] * k;
              ctx.moveTo(PX[i] + r, PY[i]);
              ctx.arc(PX[i], PY[i], r, 0, TAU);
            }
            ctx.fill();
          }
        }
      }

      /* 3. ligne de balayage et curseurs sur les axes */
      if (balA > .004) {
        const xl = this.net(balX);
        ctx.globalAlpha = .8 * balA;
        ctx.strokeStyle = P.acierFonce;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(xl, c.y0);
        ctx.lineTo(xl, c.y1);
        ctx.stroke();
        ctx.fillStyle = P.acierFonce;
        ctx.beginPath();
        ctx.moveTo(balX, c.y1 + 2); ctx.lineTo(balX + 4, c.y1 + 8); ctx.lineTo(balX - 4, c.y1 + 8);
        ctx.closePath();
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(xl - 4, c.y0); ctx.lineTo(xl + 4, c.y0);
        ctx.stroke();
      }

      /* 4. zone cible : ellipse en tirets fins, repères aux sommets, croix centrale */
      if (zoneA > .004) {
        const rx = this.rx * echelle, ry = this.ry * echelle;
        ctx.globalAlpha = .9 * zoneA;
        ctx.strokeStyle = P.acierFonce;
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 4]);
        ctx.lineDashOffset = -this.respire * 3 * vivant;
        ctx.beginPath();
        ctx.ellipse(zx, zy, rx, ry, this.angleZone, 0, TAU);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = .5 * zoneA * (1 - lien * .7);
        ctx.beginPath();
        ctx.moveTo(zx - 4, zy); ctx.lineTo(zx + 4, zy);
        ctx.moveTo(zx, zy - 4); ctx.lineTo(zx, zy + 4);
        ctx.stroke();
      }

      /* 5. chaînes : liaisons qui se tracent puis nœuds ouverts */
      if (lienMax > .004) {
        const L = this.liens, rN = this.rNoeud;
        ctx.strokeStyle = P.acierFonce;
        ctx.lineWidth = 1;
        for (let e = 0; e < this.delaiLien.length; e++) {
          const i = L[2 * e], j = L[2 * e + 1];
          const w = Math.min(M[i], M[j]);
          if (w < .02) continue;
          const pe = borne((lien - this.delaiLien[e] * .45) / .55);
          if (pe <= 0) continue;
          const dx = PX[j] - PX[i], dy = PY[j] - PY[i], d = Math.hypot(dx, dy) || 1;
          const ux = dx / d, uy = dy / d, a0 = rN + 1.2, a1 = d - rN - 1.2;
          if (a1 <= a0) continue;
          ctx.globalAlpha = .85 * w * retour * Math.min(1, pe * 2.5);
          ctx.beginPath();
          ctx.moveTo(PX[i] + ux * a0, PY[i] + uy * a0);
          ctx.lineTo(PX[i] + ux * melange(a0, a1, sortie(pe)), PY[i] + uy * melange(a0, a1, sortie(pe)));
          ctx.stroke();
        }
        for (let q = 1; q <= NIV; q++) {
          ctx.beginPath();
          let vide = true;
          for (let i = 0; i < n; i++) {
            if (NT[i] < .02 || Math.round(NT[i] * NIV) !== q) continue;
            const r = melange(this.R[i] * k, rN, sortie(NT[i]));
            ctx.moveTo(PX[i] + r, PY[i]);
            ctx.arc(PX[i], PY[i], r, 0, TAU);
            vide = false;
          }
          if (vide) continue;
          ctx.globalAlpha = q / NIV;
          ctx.fillStyle = P.papier;
          ctx.fill();
          ctx.strokeStyle = P.acierFonce;
          ctx.stroke();
        }
      }

      /* 6. candidats finaux en carmin : croix de visée et trait d'annotation */
      if (finale > .004) {
        if (!this.finals) { this.coteFinals = this.coteEtiquettes(); this.finals = this.choisirFinals(); }
        this.dessinerFinals(finale, note, retour);
      }
      ctx.globalAlpha = 1;
    }

    dessinerFinals(finale, note, retour) {
      const ctx = this.ctx, P = palette(), c = this.cadre, rN = this.rNoeud + .6;
      const PX = this.PX, PY = this.PY;
      /* colonne d'étiquettes alignée hors de la zone */
      const cote = this.coteFinals || (this.coteFinals = this.coteEtiquettes());
      const colX = this.zone.x + cote * (this.rx * 1.12 + (c.compact ? 16 : 26));
      /* numérotation de haut en bas ; étiquettes empilées au moins à pasY d'écart */
      const liste = this.finals.map((i) => ({ i })).sort((a, b) => PY[a.i] - PY[b.i]);
      const pasY = c.compact ? 15 : 19;
      let yPrec = -Infinity;
      liste.forEach((f, k) => { f.k = k; f.y = Math.max(PY[f.i] - (c.compact ? 8 : 12), yPrec + pasY); yPrec = f.y; });
      ctx.lineWidth = 1;
      ctx.font = '500 ' + (c.compact ? 9 : 10) + 'px ' + P.mono;
      ctx.textBaseline = 'middle';
      ctx.textAlign = cote > 0 ? 'left' : 'right';
      for (const f of liste) {
        const i = f.i, x = PX[i], y = PY[i], a = finale * borne(this.M[i] * 1.2) * retour;
        if (a < .004) continue;
        /* disque carmin */
        ctx.globalAlpha = a;
        ctx.fillStyle = P.carmin;
        ctx.beginPath();
        ctx.arc(x, y, rN * melange(.6, 1, sortie(finale)), 0, TAU);
        ctx.fill();
        /* croix de visée : quatre traits qui se referment */
        const d0 = rN + melange(9, 3, sortie(finale)), d1 = d0 + (c.compact ? 4 : 6);
        ctx.strokeStyle = P.carmin;
        ctx.beginPath();
        ctx.moveTo(x + d0, y); ctx.lineTo(x + d1, y);
        ctx.moveTo(x - d0, y); ctx.lineTo(x - d1, y);
        ctx.moveTo(x, y + d0); ctx.lineTo(x, y + d1);
        ctx.moveTo(x, y - d0); ctx.lineTo(x, y - d1);
        ctx.stroke();
        /* trait d'annotation : diagonale à 45° jusqu'à la hauteur de l'étiquette, puis palier horizontal */
        if (note > .004) {
          const sx = x + cote * (d1 + 2), sy = y;
          const ey = f.y, mx = sx + cote * Math.min(Math.abs(ey - sy), Math.abs(colX - 10 - sx)), my = ey;
          const pts = [[sx, sy], [mx, my], [colX, ey]];
          const lgs = [Math.hypot(mx - sx, my - sy), Math.abs(colX - mx)];
          const total = lgs[0] + lgs[1];
          let reste = total * note;
          ctx.globalAlpha = .62 * a;
          ctx.strokeStyle = P.encre;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          for (let s = 0; s < 2 && reste > 0; s++) {
            const t = Math.min(1, reste / (lgs[s] || 1));
            ctx.lineTo(melange(pts[s][0], pts[s + 1][0], t), melange(pts[s][1], pts[s + 1][1], t));
            reste -= lgs[s];
          }
          ctx.stroke();
          if (note > .85) {
            const b = plage(.85, 1, note);
            ctx.globalAlpha = a * b;
            ctx.beginPath();
            ctx.moveTo(this.net(colX), ey - 3.5);
            ctx.lineTo(this.net(colX), ey + 3.5);
            ctx.stroke();
            ctx.fillStyle = P.encre;
            const texte = this.etiquettes[f.k] || ('0' + (f.k + 1));
            ctx.fillText(texte, colX + cote * 6, ey + .5);
          }
        }
      }
    }

    detruire() {
      if (this.surMouvement) {
        this.section.removeEventListener('pointermove', this.surMouvement);
        this.section.removeEventListener('pointerleave', this.surSortie);
      }
      super.detruire();
    }
  }

  /* ------------------------------------------------------------------------
     4. Boucle : la boucle de découverte en quatre nœuds (SVG, fond nuit)
     01 High quality data, 02 Accelerated AI discovery, 03 Sample production forment un anneau
     (03 revient vers 01 : les résultats du labo nourrissent les données), 04 Industrial scale up
     en sort par une ligne de production. Une particule circule ; le nœud actif suit le défilement.
     ------------------------------------------------------------------------ */

  /* Pictogrammes dessinés au trait dans une boîte de 24 unités */
  const PICTOS = {
    /* base de données : cylindre à trois étages */
    1: ['M5 6v12c0 1.5 3.1 2.6 7 2.6s7-1.1 7-2.6V6', 'M5 10c0 1.5 3.1 2.6 7 2.6s7-1.1 7-2.6',
      'M5 14c0 1.5 3.1 2.6 7 2.6s7-1.1 7-2.6', 'ELLIPSE 12 6 7 2.6'],
    /* graphe de nœuds : un petit réseau de modèles, pas un cerveau */
    2: 'GRAPHE',
    /* fiole d'Erlenmeyer avec niveau et bulles */
    3: ['M9.6 3.4h4.8', 'M10.4 3.4v6.1L5.1 18.6c-.6 1 .1 2.2 1.3 2.2h11.2c1.2 0 1.9-1.2 1.3-2.2l-5.3-9.1V3.4',
      'M7.4 15.2h9.2', 'CERCLE 11 18 .7', 'CERCLE 13.8 17.1 .5'],
    /* usine : toits en dents de scie, cheminée, porte */
    4: ['M3.2 20.6h17.6', 'M4 20.6v-9l4.6 2.8v-2.8l4.6 2.8v-2.8l4.6 2.8', 'M17.8 14.4V4.2h2.4v16.4',
      'M7 20.6v-3.4h3v3.4', 'M13 17.4h2.4']
  };
  const GRAPHE = {
    n: [[5, 6.5], [13.5, 4], [19.5, 10.5], [12.2, 12.6], [5.5, 17.5], [16.5, 19.5]],
    e: [[0, 1], [0, 3], [1, 3], [1, 2], [2, 3], [3, 4], [3, 5], [2, 5]]
  };

  function svgEl(nom, attrs, parent) {
    const e = document.createElementNS(NS, nom);
    if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  function picto(numero, parent) {
    const g = svgEl('g', { class: 'pb-icone' }, parent);
    const def = PICTOS[numero];
    if (def === 'GRAPHE') {
      const r = 1.9;
      for (const [a, b] of GRAPHE.e) {
        const [x1, y1] = GRAPHE.n[a], [x2, y2] = GRAPHE.n[b];
        const d = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / d, uy = (y2 - y1) / d;
        svgEl('path', { d: 'M' + (x1 + ux * (r + .9)).toFixed(2) + ' ' + (y1 + uy * (r + .9)).toFixed(2) +
          'L' + (x2 - ux * (r + .9)).toFixed(2) + ' ' + (y2 - uy * (r + .9)).toFixed(2) }, g);
      }
      GRAPHE.n.forEach(([x, y], k) => svgEl('circle', { cx: x, cy: y, r: k === 3 ? r + .5 : r }, g));
      return g;
    }
    for (const d of def) {
      if (d.startsWith('ELLIPSE')) { const [, cx, cy, rx, ry] = d.split(' '); svgEl('ellipse', { cx, cy, rx, ry }, g); }
      else if (d.startsWith('CERCLE')) { const [, cx, cy, r] = d.split(' '); svgEl('circle', { cx, cy, r }, g); }
      else svgEl('path', { d }, g);
    }
    return g;
  }

  class Boucle extends Visuel {
    constructor(el) {
      super(el, 'boucle');
      this.bloc = el.closest('[data-boucle-bloc]');
      this.actif = 1;
      this.phase = this.fige ? .2 : 0;   /* position de la particule sur l'anneau, en tiers de tour */
      this.tours = 0;
      this.sortieT = -1;
      this.decalage = 0;
      this.attente = this.fige ? 0 : 1.5; /* le tracé se dessine avant que la particule parte */
      this.revele = false;
    }

    installer() {
      const svg = this.svg = svgEl('svg', { class: 'polymere__svg', 'aria-hidden': 'true', focusable: 'false' }, this.el);
      /* fond : repères de plan aux coins, anneau intérieur pointillé, croix centrale */
      this.gFond = svgEl('g', { class: 'pb-fond' }, svg);
      this.coins = [0, 1, 2, 3].map(() => svgEl('path', { class: 'pb-repere' }, this.gFond));
      this.anneau = svgEl('circle', { class: 'pb-anneau' }, this.gFond);
      this.croix = svgEl('path', { class: 'pb-repere' }, this.gFond);
      /* tracés */
      this.gTrace = svgEl('g', {}, svg);
      this.arcs = [0, 1].map((k) => svgEl('path', { class: 'pb-ligne pb-trace', pathLength: 1, style: '--d:' + (.15 + k * .35) + 's' }, this.gTrace));
      this.retour = svgEl('path', { class: 'pb-retour' }, this.gTrace);
      this.ligneSortie = svgEl('path', { class: 'pb-ligne pb-trace', pathLength: 1, style: '--d:.85s' }, this.gTrace);
      this.prolonge = svgEl('path', { class: 'pb-prolonge' }, this.gTrace);
      this.chevrons = [0, 1, 2, 3].map(() => svgEl('path', { class: 'pb-chevron' }, this.gTrace));
      /* particules et traînée */
      this.trainee = svgEl('path', { class: 'pb-trainee' }, svg);
      this.particule = svgEl('circle', { class: 'pb-particule', r: 3 }, svg);
      this.particuleSortie = svgEl('circle', { class: 'pb-particule', r: 2.6, opacity: 0 }, svg);
      /* nœuds */
      this.noeuds = [1, 2, 3, 4].map((numero) => {
        const g = svgEl('g', { class: 'pb-noeud', style: '--d:' + (.1 + (numero - 1) * .22) + 's' }, svg);
        const halo = svgEl('circle', { class: 'pb-halo', pathLength: 1, transform: 'rotate(-90)' }, g);
        const disque = svgEl('circle', { class: 'pb-disque' }, g);
        const icone = picto(numero, g);
        const num = svgEl('text', { class: 'pb-num', 'text-anchor': 'middle', 'dominant-baseline': 'central' }, g);
        num.textContent = '0' + numero;
        return { g, halo, disque, icone, num };
      });
      if (this.bloc) {
        this.suivi = suivreEtapes(this.bloc, 'data-boucle-etape', (p, actif) => this.activer(actif), this.el);
      }
      if (!this.suivi) this.activer(1);
      if (this.fige) this.el.classList.add('est-visible');
    }

    activer(n) {
      if (n === this.actif && this.noeuds[n - 1].g.classList.contains('est-actif')) return;
      this.actif = n;
      this.noeuds.forEach((o, k) => o.g.classList.toggle('est-actif', k === n - 1));
    }

    /* Géométrie de référence dans une boîte de 520, mise à l'échelle en pixels réels */
    redimensionner() {
      const l = this.l, h = this.h, S = Math.min(l, h), k = S / 520;
      const ox = (l - 520 * k) / 2, oy = (h - 520 * k) / 2;
      const X = (x) => ox + x * k, Y = (y) => oy + y * k;
      this.svg.setAttribute('viewBox', '0 0 ' + l + ' ' + h);
      const G = this.geo = {
        cx: X(198), cy: Y(280), R: 146 * k, r: Math.max(19, 29 * k),
        a: [-90, -210, -330].map((d) => d * Math.PI / 180)
      };
      G.p = G.a.map((a) => [G.cx + G.R * Math.cos(a), G.cy + G.R * Math.sin(a)]);
      G.p[3] = [X(452), G.p[2][1]];
      const gap = (G.r + 11) / G.R;
      G.gap = gap;
      const pt = (a, R = G.R) => (G.cx + R * Math.cos(a)).toFixed(2) + ' ' + (G.cy + R * Math.sin(a)).toFixed(2);
      const arc = (a0, a1, R = G.R) => 'M' + pt(a0, R) + 'A' + R.toFixed(2) + ' ' + R.toFixed(2) + ' 0 ' +
        (Math.abs(a1 - a0) > Math.PI ? 1 : 0) + ' 0 ' + pt(a1, R);
      const A = G.a;
      this.arcs[0].setAttribute('d', arc(A[0] - gap, A[1] + gap));
      this.arcs[1].setAttribute('d', arc(A[1] - gap, A[2] + gap));
      this.retour.setAttribute('d', arc(A[2] - gap, A[0] - TAU + gap));
      const [x3, y3] = G.p[2], [x4] = G.p[3];
      this.ligneSortie.setAttribute('d', 'M' + (x3 + G.r + 11).toFixed(2) + ' ' + y3.toFixed(2) + 'H' + (x4 - G.r - 11).toFixed(2));
      this.prolonge.setAttribute('d', 'M' + (x4 + G.r + 11).toFixed(2) + ' ' + y3.toFixed(2) + 'H' + Math.min(l - 4, x4 + G.r + 11 + 30 * k).toFixed(2));
      /* chevrons de sens au milieu des arcs et de la ligne de sortie */
      const chev = (x, y, ang) => {
        const c = 4.2, ca = Math.cos(ang), sa = Math.sin(ang);
        const p = (dx, dy) => (x + dx * ca - dy * sa).toFixed(2) + ' ' + (y + dx * sa + dy * ca).toFixed(2);
        return 'M' + p(-c * .6, -c) + 'L' + p(c * .6, 0) + 'L' + p(-c * .6, c);
      };
      [(A[0] + A[1]) / 2, (A[1] + A[2]) / 2, (A[2] + A[0] - TAU) / 2].forEach((a, i) => {
        this.chevrons[i].setAttribute('d', chev(G.cx + G.R * Math.cos(a), G.cy + G.R * Math.sin(a), a - Math.PI / 2));
      });
      this.chevrons[3].setAttribute('d', chev((x3 + x4) / 2, y3, 0));
      /* fond */
      const m = 10, b = 6;
      [[m, m], [l - m, m], [m, h - m], [l - m, h - m]].forEach(([x, y], i) => {
        this.coins[i].setAttribute('d', 'M' + (x - b) + ' ' + y + 'H' + (x + b) + 'M' + x + ' ' + (y - b) + 'V' + (y + b));
      });
      this.anneau.setAttribute('cx', G.cx.toFixed(2));
      this.anneau.setAttribute('cy', G.cy.toFixed(2));
      this.anneau.setAttribute('r', (G.R * .6).toFixed(2));
      const c5 = 5;
      this.croix.setAttribute('d', 'M' + (G.cx - c5) + ' ' + G.cy + 'H' + (G.cx + c5) + 'M' + G.cx + ' ' + (G.cy - c5) + 'V' + (G.cy + c5));
      /* nœuds */
      const ech = (G.r * 1.18) / 24;
      this.noeuds.forEach((o, i) => {
        const [x, y] = G.p[i];
        o.g.setAttribute('transform', 'translate(' + x.toFixed(2) + ' ' + y.toFixed(2) + ')');
        o.halo.setAttribute('r', (G.r + 6).toFixed(2));
        o.disque.setAttribute('r', G.r.toFixed(2));
        o.icone.setAttribute('transform', 'scale(' + ech.toFixed(4) + ') translate(-12 -12.2)');
        const dy = i === 0 ? -(G.r + 20) : G.r + 21;
        o.num.setAttribute('x', 0);
        o.num.setAttribute('y', dy.toFixed(2));
      });
      this.particule.setAttribute('r', Math.max(2.4, 3.2 * k).toFixed(2));
      this.particuleSortie.setAttribute('r', Math.max(2.2, 2.8 * k).toFixed(2));
    }

    vu(visible, ratio) {
      super.vu(visible);
      if (visible && ratio >= .3 && !this.revele) { this.revele = true; this.el.classList.add('est-visible'); }
    }

    avancer(dt) {
      if (!this.revele) return true;
      if (this.attente > 0) { this.attente -= dt; this.dessiner(); return true; }
      const avant = this.phase;
      this.phase = (this.phase + dt / 2.3) % 3;            /* 2,3 s par tronçon, avec ralenti aux nœuds */
      if (avant < 2 && this.phase >= 2) {
        this.tours++;
        if (this.tours % 2 === 1) this.sortieT = 0;         /* un tour sur deux, un résultat part vers 04 */
      }
      if (this.sortieT >= 0) { this.sortieT += dt / 2.6; if (this.sortieT > 1.25) this.sortieT = -1; }
      this.decalage -= dt * 6;
      this.dessiner();
    }

    /* angle de la particule : chaque tiers de tour est parcouru avec une accélération douce */
    angle(phase) {
      const k = Math.floor(phase), f = phase - k;
      const e = melange(f, doux(f), .7);
      return this.geo.a[0] - (k + e) * (TAU / 3);
    }

    dessiner() {
      const G = this.geo;
      if (!G) return;
      const visible = this.fige || (this.revele && this.attente <= 0);
      const a = this.angle(this.phase);
      const x = G.cx + G.R * Math.cos(a), y = G.cy + G.R * Math.sin(a);
      this.particule.setAttribute('cx', x.toFixed(2));
      this.particule.setAttribute('cy', y.toFixed(2));
      this.particule.setAttribute('opacity', visible ? 1 : 0);
      /* traînée : un arc derrière la particule, plus long quand elle va vite */
      const k = Math.floor(this.phase), f = this.phase - k;
      const vitesse = melange(1, 6 * f * (1 - f) * 2, .7);
      const lg = borne(vitesse * .19, .04, .3);
      const a0 = a + lg;
      this.trainee.setAttribute('d', 'M' + (G.cx + G.R * Math.cos(a0)).toFixed(2) + ' ' + (G.cy + G.R * Math.sin(a0)).toFixed(2) +
        'A' + G.R.toFixed(2) + ' ' + G.R.toFixed(2) + ' 0 0 0 ' + x.toFixed(2) + ' ' + y.toFixed(2));
      this.trainee.setAttribute('opacity', visible ? 1 : 0);
      this.retour.style.strokeDashoffset = this.decalage.toFixed(2);
      /* particule de sortie vers l'industrialisation */
      if (this.sortieT >= 0 && !this.fige) {
        const t = doux(this.sortieT / 1.0), [x3, y3] = G.p[2], [x4] = G.p[3];
        const xs = melange(x3 + G.r * .4, x4, t);
        this.particuleSortie.setAttribute('cx', xs.toFixed(2));
        this.particuleSortie.setAttribute('cy', y3.toFixed(2));
        this.particuleSortie.setAttribute('opacity', (plage(0, .12, this.sortieT) * (1 - plage(.9, 1.15, this.sortieT))).toFixed(3));
      } else this.particuleSortie.setAttribute('opacity', 0);
    }

    detruire() {
      if (this.suivi) this.suivi.arreter();
      if (this.svg) this.svg.remove();
    }
  }

  /* ------------------------------------------------------------------------
     5. Espace : de l'espace virtuel aux candidats testés (canvas piloté par le défilement)
     Étape 1 nuage dense de structures ; 2 l'IA prédit et classe : les points rejoignent un plan
     à deux propriétés, le front de Pareto (calculé sur les points) et la zone cible se dessinent ;
     3 quelques candidats du front sont synthétisés et testés (carrés pleins, mesure décalée de
     la prédiction) ; 4 les résultats nourrissent les modèles : flèches de retour, le nuage et
     le front avancent vers la cible, de nouveaux candidats y entrent.
     ------------------------------------------------------------------------ */
  const MAX_ESPACE = 900;

  /* front de Pareto (maximiser x et y) : points non dominés, triés de gauche à droite */
  function frontPareto(xs, ys, n) {
    const idx = Array.from({ length: n }, (_, i) => i).sort((a, b) => xs[b] - xs[a]);
    const front = [];
    let yMax = -Infinity;
    for (const i of idx) if (ys[i] > yMax) { front.push(i); yMax = ys[i]; }
    return front.reverse();
  }

  class Espace extends VisuelToile {
    constructor(el) {
      super(el, 'espace');
      this.graine = entierAttr(el, 'graine', 5);
      this.bloc = el.closest('[data-espace-bloc]');
      const etape = borne(entierAttr(el, 'etape', 1), 1, 4);
      this.p = this.cible = etape - 1;
      this.anime = false;
      /* plan des propriétés (coordonnées normalisées, origine en bas à gauche) */
      this.O = [.03, .03]; this.ax = .8; this.ay = .78; this.nf = 2.7;
      this.cibleX = .72; this.cibleY = .7;
      this.gain = .17; this.decal = .015;
      this.creer();
    }

    creer() {
      const r = alea(this.graine * 104729 + 3), N = MAX_ESPACE;
      /* 1. espace des structures : carte dense d'amas (familles de structures) reliés par des filaments,
         dans une enveloppe organique, comme une projection de l'espace chimique */
      const amas = [];
      for (let k = 0; k < 18; k++) {
        /* centres en tournesol (angle d'or) puis bousculés : couverture régulière mais organique */
        const a = k * 2.39996 + r.gauss() * .35, d = .37 * Math.sqrt((k + .5) / 18) * r.entre(.8, 1.1);
        amas.push([.5 + Math.cos(a) * d, .5 + Math.sin(a) * d * .9, r.entre(.018, .055), r.entre(.014, .04), r() * Math.PI, r.entre(.5, 1.5)]);
      }
      const totalA = amas.reduce((s, a) => s + a[5], 0);
      const ponts = [];
      amas.forEach((a, k) => {
        let best = -1, dist = Infinity;
        amas.forEach((b, j) => { const d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (j !== k && d < dist) { dist = d; best = j; } });
        if (best > k || !ponts.some((p) => p[0] === best && p[1] === k)) ponts.push([k, best, r.gauss() * .06]);
      });
      const champs = ['Sx', 'Sy', 'Px', 'Py', 'Qx', 'Qy', 'Th', 'Rho', 'D', 'D2', 'Arc', 'An', 'R'];
      champs.forEach((k) => { this[k] = new Float32Array(N); });
      this.Ty = new Uint8Array(N); this.Nf = new Uint8Array(N);
      const e = 2 / this.nf;
      for (let i = 0; i < N; i++) {
        let x, y, essais = 0;
        do {
          const t0 = r();
          if (t0 < .68) {
            let t = r() * totalA, c = amas[0];
            for (const a of amas) { t -= a[5]; if (t <= 0) { c = a; break; } }
            const dx = r.gauss() * c[2], dy = r.gauss() * c[3];
            x = c[0] + dx * Math.cos(c[4]) - dy * Math.sin(c[4]);
            y = c[1] + dx * Math.sin(c[4]) + dy * Math.cos(c[4]);
          } else if (t0 < .86) {
            /* filament courbe entre deux amas voisins */
            const [ka, kb, courbe] = ponts[Math.floor(r() * ponts.length)], A = amas[ka], B = amas[kb], t = r();
            const nx = -(B[1] - A[1]), ny = B[0] - A[0], bombe = Math.sin(Math.PI * t) * courbe;
            x = melange(A[0], B[0], t) + nx * bombe + r.gauss() * .009;
            y = melange(A[1], B[1], t) + ny * bombe + r.gauss() * .009;
          } else {
            const a = r() * TAU, d = Math.sqrt(r()) * .45;
            x = .5 + Math.cos(a) * d; y = .5 + Math.sin(a) * d * .92;
          }
        } while ((Math.hypot(x - .5, (y - .5) / .92) > .47) && ++essais < 30);
        this.Sx[i] = x; this.Sy[i] = y;
        /* 2. espace des propriétés : sous une frontière concave (compromis entre deux propriétés),
           plus dense près de la frontière, avec un bruit qui rend le front de Pareto irrégulier */
        const th = borne(Math.PI / 4 + r.gauss() * .42, .04, 1.53);
        const rho = borne(1 - Math.abs(r.gauss()) * .2 - r() * .07, .1, 1);
        const fx = this.ax * Math.pow(Math.cos(th), e), fy = this.ay * Math.pow(Math.sin(th), e);
        this.Px[i] = this.O[0] + fx * rho + r.gauss() * .012;
        this.Py[i] = this.O[1] + fy * rho + r.gauss() * .012;
        this.Th[i] = th; this.Rho[i] = rho;
        /* 4. après réentraînement : le nuage avance vers la cible, d'autant plus qu'il est près du front */
        const w = rho * rho * rho, ech = 1 + this.gain * w;
        this.Qx[i] = this.O[0] + (this.Px[i] - this.O[0]) * ech + this.decal * w;
        this.Qy[i] = this.O[1] + (this.Py[i] - this.O[1]) * ech + this.decal * w;
        this.D[i] = r(); this.D2[i] = r(); this.Arc[i] = r.gauss() * .05;
        const t = r();
        this.Ty[i] = t < .22 ? 2 : t < .31 ? 1 : 0;
        this.Nf[i] = r() < .4 ? 2 : r() < .7 ? 3 : 4;
        this.An[i] = r() * Math.PI;
        this.R[i] = this.Ty[i] === 1 ? r.entre(.7, 1) : 1 + Math.pow(r(), 2) * .65;
      }
    }

    /* candidats testés : pris sur le front prédit, répartis le long de celui-ci, loin des axes */
    choisirTestes() {
      const n = this.n, K = this.cadre.compact ? 6 : 8;
      this.front1 = frontPareto(this.Px, this.Py, n).filter((i) => this.Px[i] > .12 && this.Py[i] > .12);
      const f = this.front1, choix = [];
      for (let k = 0; k < K && f.length; k++) {
        const j = Math.round(melange(f.length * .08, f.length * .92 - 1, k / (K - 1)));
        const i = f[borne(j, 0, f.length - 1)];
        if (!choix.includes(i)) choix.push(i);
      }
      const r = alea(this.graine + 77);
      this.testes = choix.map((i) => {
        const mx = this.Px[i] + r.gauss() * .018, my = this.Py[i] + r.gauss() * .018;
        return { i, mx, my, d: r(), score: Math.min(mx / this.cibleX, my / this.cibleY) };
      });
      this.testes.slice().sort((a, b) => b.score - a.score)
        .slice(0, this.cadre.compact ? 2 : 3).forEach((t) => { t.carmin = true; });
      this.estTeste = new Uint8Array(n);
      this.testes.forEach((t) => { this.estTeste[t.i] = 1; });
      /* positions après réentraînement : les testés se rapprochent de leur mesure */
      this.Q2x = this.Qx.slice(0, n); this.Q2y = this.Qy.slice(0, n);
      for (const t of this.testes) {
        this.Q2x[t.i] = melange(t.mx, this.Px[t.i], .25);
        this.Q2y[t.i] = melange(t.my, this.Py[t.i], .25);
      }
      this.front2 = frontPareto(this.Q2x, this.Q2y, n).filter((i) => this.Q2x[i] > .12 && this.Q2y[i] > .12);
    }

    installer() {
      super.installer();
      if (this.bloc) {
        this.suivi = suivreEtapes(this.bloc, 'data-espace-etape', (p, actif) => {
          this.cible = this.fige ? actif - 1 : p;
          if (this.fige) { this.p = this.cible; this.dessiner(); return; }
          if (Math.abs(this.cible - this.p) > .0005) { this.anime = true; this.relancer(); }
        }, this.el);
        if (this.suivi) this.p = this.cible;
      }
    }

    redimensionner() {
      this.dimensionnerToile();
      this.cadre = cadreGraphique(this.el, this.l, this.h);
      this.k = this.cadre.compact ? .9 : 1;
      this.n = Math.round(borne(Math.sqrt(this.l * this.h) * 1.5, 400, MAX_ESPACE));
      this.cles = new Uint16Array(this.n); this.ordre = new Uint32Array(this.n);
      this.debuts = new Uint32Array(3 * (NIV + 1) + 2);
      this.XX = new Float32Array(this.n); this.YY = new Float32Array(this.n); this.AA = new Float32Array(this.n);
      this.T12 = new Float32Array(this.n);
      this.choisirTestes();
    }

    avancer(dt) {
      const k = 1 - Math.exp(-dt * 5.5);
      this.p += (this.cible - this.p) * k;
      if (Math.abs(this.cible - this.p) < .0008) { this.p = this.cible; this.anime = false; }
      this.dessiner();
      return this.anime;
    }

    /* plateau autour de chaque étape : l'image est stable quand le texte de l'étape est au centre */
    phases() {
      const p = borne(this.p, 0, 3), k = Math.min(2, Math.floor(p)), f = p - k;
      const q = k + plage(.16, .84, f);
      return [borne(q), borne(q - 1), borne(q - 2)];
    }

    /* front en escalier (frontière de la région dominée), tracé de gauche à droite jusqu'à la fraction part */
    tracerEscalier(liste, xs, ys, part) {
      const ctx = this.ctx, c = this.cadre;
      if (!liste.length || part <= 0) return;
      const PX = (u) => c.x0 + u * c.pw, PY = (v) => c.y1 - v * c.ph;
      const pts = [[PX(xs[liste[0]]) - 10, PY(ys[liste[0]])]];
      for (let k = 0; k < liste.length; k++) {
        const x = PX(xs[liste[k]]), y = PY(ys[liste[k]]);
        if (k) pts.push([x, pts[pts.length - 1][1]]);
        pts.push([x, y]);
      }
      const der = pts[pts.length - 1];
      pts.push([der[0], der[1] + 10]);
      let total = 0;
      for (let k = 1; k < pts.length; k++) total += Math.abs(pts[k][0] - pts[k - 1][0]) + Math.abs(pts[k][1] - pts[k - 1][1]);
      let reste = total * part;
      ctx.beginPath();
      ctx.moveTo(pts[0][0], this.net(pts[0][1]));
      for (let k = 1; k < pts.length && reste > 0; k++) {
        const lg = Math.abs(pts[k][0] - pts[k - 1][0]) + Math.abs(pts[k][1] - pts[k - 1][1]);
        const t = Math.min(1, reste / (lg || 1));
        const x = melange(pts[k - 1][0], pts[k][0], t), y = melange(pts[k - 1][1], pts[k][1], t);
        ctx.lineTo(pts[k][0] === pts[k - 1][0] ? this.net(x) : x, pts[k][1] === pts[k - 1][1] ? this.net(y) : y);
        reste -= lg;
      }
      ctx.stroke();
    }

    dessiner() {
      if (!this.l || !this.h || !this.XX) return;
      const ctx = this.ctx, P = palette(), c = this.cadre, n = this.n, k = this.k;
      const [a12, a23, a34] = this.phases();
      this.effacer();
      const PX = (u) => c.x0 + u * c.pw, PY = (v) => c.y1 - v * c.ph;

      /* cadre de l'étape 1 : coins de plan ; axes et zone cible apparaissent à l'étape 2 */
      ctx.strokeStyle = P.encre;
      ctx.lineWidth = 1;
      ctx.globalAlpha = .34 * (1 - plage(.2, .8, a12));
      ctx.beginPath();
      const b = c.compact ? 7 : 10;
      for (const [x, y, sx, sy] of [[c.x0, c.y0, 1, 1], [c.x1, c.y0, -1, 1], [c.x0, c.y1, 1, -1], [c.x1, c.y1, -1, -1]]) {
        const xn = this.net(x), yn = this.net(y);
        ctx.moveTo(xn + sx * b, yn); ctx.lineTo(xn, yn); ctx.lineTo(xn, yn + sy * b);
      }
      ctx.stroke();
      const zc = plage(.5, 1, a12);
      const tx = PX(this.cibleX), ty = PY(this.cibleY);
      if (zc > .004) {
        ctx.globalAlpha = zc;
        ctx.fillStyle = P.brume;
        ctx.fillRect(tx, c.y0, c.x1 - tx, ty - c.y0);
      }
      dessinerAxes(this, c, plage(.15, .8, a12));
      if (zc > .004) {
        ctx.globalAlpha = .8 * zc;
        ctx.strokeStyle = P.acierFonce;
        ctx.setLineDash([3, 4]);
        ctx.beginPath();
        ctx.moveTo(this.net(tx), c.y0); ctx.lineTo(this.net(tx), this.net(ty));
        ctx.lineTo(c.x1, this.net(ty));
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(tx - 6, this.net(ty)); ctx.lineTo(tx + 6, this.net(ty));
        ctx.moveTo(this.net(tx), ty - 6); ctx.lineTo(this.net(tx), ty + 6);
        ctx.stroke();
      }

      /* positions : structure → propriétés (trajets courbes, départs décalés) → après réentraînement */
      const XX = this.XX, YY = this.YY, AA = this.AA, T12 = this.T12;
      for (let i = 0; i < n; i++) {
        const t12 = doux((a12 - this.D[i] * .4) / .6), t34 = doux((a34 - this.D2[i] * .3) / .7);
        T12[i] = t12;
        const ux = melange(this.Px[i], this.Q2x[i], t34), uy = melange(this.Py[i], this.Q2y[i], t34);
        let x = melange(c.x0 + this.Sx[i] * c.pw, PX(ux), t12);
        let y = melange(c.y0 + this.Sy[i] * c.ph, PY(uy), t12);
        const arc = Math.sin(Math.PI * t12) * this.Arc[i] * c.pw;
        x += arc * .6; y -= arc;
        XX[i] = x; YY[i] = y;
        AA[i] = 1 - .6 * a23 + .22 * a34;
      }

      /* candidats groupés par style et opacité (les testés sont dessinés à part) */
      const cles = this.cles, ordre = this.ordre, debuts = this.debuts;
      for (let i = 0; i < n; i++) {
        const ty = this.Ty[i];
        const base = ty === 1 ? .5 : ty === 2 ? .85 : .9;
        cles[i] = this.estTeste[i] && a23 > .02 ? 0 : ty * (NIV + 1) + Math.round(base * AA[i] * NIV);
      }
      trierParCle(cles, n, 3 * (NIV + 1), ordre, debuts);
      const couleurs = [P.acier, P.encre, P.acierFonce], nf = new Float32Array(8), bf = (c.compact ? 4.6 : 5.6);
      for (let ty = 0; ty < 3; ty++) {
        for (let q = 1; q <= NIV; q++) {
          const cle = ty * (NIV + 1) + q, d0 = debuts[cle], d1 = debuts[cle + 1];
          if (d1 <= d0) continue;
          ctx.globalAlpha = q / NIV;
          if (ty === 2) {
            ctx.strokeStyle = couleurs[2];
            ctx.lineWidth = .8;
            ctx.beginPath();
            for (let o = d0; o < d1; o++) {
              const i = ordre[o], nn = this.Nf[i];
              if (T12[i] > .98) continue;
              noeudsFragment(XX[i], YY[i], this.An[i], nn, bf * (1 - T12[i]), nf);
              ctx.moveTo(nf[0], nf[1]);
              for (let j = 1; j < nn; j++) ctx.lineTo(nf[2 * j], nf[2 * j + 1]);
            }
            ctx.stroke();
            ctx.fillStyle = couleurs[2];
            ctx.beginPath();
            for (let o = d0; o < d1; o++) {
              const i = ordre[o], nn = this.Nf[i], rf = 1.25 * k;
              noeudsFragment(XX[i], YY[i], this.An[i], nn, bf * (1 - T12[i]), nf);
              const m = T12[i] > .98 ? 1 : nn;
              for (let j = 0; j < m; j++) { ctx.moveTo(nf[2 * j] + rf, nf[2 * j + 1]); ctx.arc(nf[2 * j], nf[2 * j + 1], rf, 0, TAU); }
            }
            ctx.fill();
          } else {
            ctx.fillStyle = couleurs[ty];
            ctx.beginPath();
            for (let o = d0; o < d1; o++) {
              const i = ordre[o], r = this.R[i] * k;
              ctx.moveTo(XX[i] + r, YY[i]);
              ctx.arc(XX[i], YY[i], r, 0, TAU);
            }
            ctx.fill();
          }
        }
      }

      /* fronts de Pareto en escalier : l'ancien passe en tirets quand le nouveau se dessine */
      const f1 = plage(.35, 1, a12);
      if (f1 > .004) {
        ctx.strokeStyle = P.acierFonce;
        ctx.lineWidth = 1;
        ctx.globalAlpha = melange(.9, .5, a34);
        if (a34 > .004) ctx.setLineDash([2, 3]);
        this.tracerEscalier(this.front1, this.Px, this.Py, f1);
        ctx.setLineDash([]);
        const f2 = plage(.35, 1, a34);
        if (f2 > .004) {
          ctx.globalAlpha = .95;
          ctx.lineWidth = 1.25;
          this.tracerEscalier(this.front2, this.Q2x, this.Q2y, f2);
        }
      }

      /* étape 3 : candidats synthétisés et testés (prédiction ouverte, mesure en carré plein) */
      if (a23 > .004) {
        const cote = c.compact ? 4.6 : 5.6;
        for (const t of this.testes) {
          const i = t.i, s = sortie(borne((a23 - t.d * .45) / .55));
          if (s <= 0) continue;
          const mx = PX(t.mx), my = PY(t.my), px = XX[i], py = YY[i];
          ctx.globalAlpha = .55 * s;
          ctx.strokeStyle = P.encre;
          ctx.lineWidth = .75;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(melange(px, mx, s), melange(py, my, s));
          ctx.stroke();
          ctx.globalAlpha = s;
          ctx.fillStyle = P.papier;
          ctx.strokeStyle = P.acierFonce;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(px, py, 2.6 * k, 0, TAU);
          ctx.fill();
          ctx.stroke();
          const d = cote * melange(.3, 1, s);
          ctx.fillStyle = t.carmin ? P.carmin : P.encre;
          ctx.fillRect(Math.round((mx - d / 2) * this.dpr) / this.dpr, Math.round((my - d / 2) * this.dpr) / this.dpr, d, d);
        }
      }

      /* étape 4 : flèches de retour (les mesures poussent les modèles vers la cible),
         nouveaux candidats entrés dans la zone cible cerclés */
      if (a34 > .004) {
        ctx.strokeStyle = P.acierFonce;
        ctx.fillStyle = P.acierFonce;
        ctx.lineWidth = 1;
        const lg = c.compact ? 18 : 24;
        this.testes.forEach((t, j) => {
          const pr = plage(0, .7, a34 - j * .03);
          if (pr <= .004) return;
          const sx = PX(t.mx), sy = PY(t.my);
          let ux = sx - PX(this.O[0]), uy = sy - PY(this.O[1]);
          const d = Math.hypot(ux, uy) || 1;
          ux /= d; uy /= d;
          const x0 = sx + ux * 7, y0 = sy + uy * 7, x1 = x0 + ux * lg, y1 = y0 + uy * lg;
          const qx = (x0 + x1) / 2 - uy * lg * .12, qy = (y0 + y1) / 2 + ux * lg * .12;
          ctx.globalAlpha = .85 * Math.min(1, pr * 3);
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          let lx = x0, ly = y0, px = x0, py = y0;
          for (let s = 1; s <= 10; s++) {
            const tt = (s / 10) * pr, m = 1 - tt;
            px = lx; py = ly;
            lx = m * m * x0 + 2 * m * tt * qx + tt * tt * x1;
            ly = m * m * y0 + 2 * m * tt * qy + tt * tt * y1;
            ctx.lineTo(lx, ly);
          }
          ctx.stroke();
          const ang = Math.atan2(ly - py, lx - px), fl = 4.2;
          ctx.beginPath();
          ctx.moveTo(lx + Math.cos(ang) * 1.2, ly + Math.sin(ang) * 1.2);
          ctx.lineTo(lx - Math.cos(ang - .42) * fl, ly - Math.sin(ang - .42) * fl);
          ctx.lineTo(lx - Math.cos(ang + .42) * fl, ly - Math.sin(ang + .42) * fl);
          ctx.closePath();
          ctx.fill();
        });
        const anneau = plage(.6, 1, a34);
        if (anneau > .004) {
          ctx.globalAlpha = .9 * anneau;
          ctx.lineWidth = 1;
          ctx.beginPath();
          const r = 3.6 * k;
          for (let i = 0; i < n; i++) {
            if (this.estTeste[i] || this.Q2x[i] < this.cibleX || this.Q2y[i] < this.cibleY) continue;
            ctx.moveTo(XX[i] + r, YY[i]);
            ctx.arc(XX[i], YY[i], r, 0, TAU);
          }
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
      this.el.style.setProperty('--pr-axes', plage(.15, .8, a12).toFixed(3));
    }

    detruire() {
      if (this.suivi) this.suivi.arreter();
      super.detruire();
    }
  }

  /* ------------------------------------------------------------------------
     6. Chaîne : polymère horizontal décoratif (SVG), déterministe selon data-graine
     Squelette en zigzag à 120°, atomes de tailles légèrement différentes, groupes latéraux,
     une ou deux liaisons doubles. Se dessine de gauche à droite à l'entrée dans l'écran
     (transitions CSS, voir polymere.css).
     ------------------------------------------------------------------------ */
  class Chaine extends Visuel {
    constructor(el) {
      super(el, 'chaine');
      this.anime = false;
      this.graine = entierAttr(el, 'graine', 1);
      this.maillons = borne(entierAttr(el, 'maillons', 14), 3, 80);
      this.accent = el.hasAttribute('data-accent') && el.getAttribute('data-accent') !== '0';
      this.revele = false;
      this.largeur = -1;
    }

    installer() {
      this.svg = svgEl('svg', { class: 'polymere__svg', 'aria-hidden': 'true', focusable: 'false' }, this.el);
      if (this.fige) { this.revele = true; this.el.classList.add('est-visible'); }
    }

    vu(visible, ratio) {
      if (visible && ratio >= .3 && !this.revele) {
        this.revele = true;
        /* deux images d'attente pour que l'état initial soit peint avant la transition */
        requestAnimationFrame(() => requestAnimationFrame(() => this.el.classList.add('est-visible')));
      }
    }

    redimensionner() {
      const l = this.l, h = this.h;
      if (l === this.largeur && h === this.hauteur) return;
      this.largeur = l; this.hauteur = h;
      const r = alea((this.graine * 2654435761) >>> 0);
      const svg = this.svg;
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      svg.setAttribute('viewBox', '0 0 ' + l + ' ' + h);
      /* longueur de liaison tirée de la hauteur : 48 px donne une chaîne fine, 96 px une chaîne ample */
      const L = borne((h - 4) / 2.3, 12, 44);
      const rb = borne(L * .17, 2.6, 6.4);
      const dx = L * Math.cos(Math.PI / 6), amp = L * Math.sin(Math.PI / 6);
      const ep = h >= 80 ? 1.5 : 1.25;
      const marge = 2 * dx + rb;
      let n = this.maillons;
      if ((n - 1) * dx > l - 2 * marge) n = Math.max(3, Math.floor((l - 2 * marge) / dx) + 1);
      const longueur = (n - 1) * dx;
      const x0 = this.el.getAttribute('data-alignement') === 'gauche' ? marge : (l - longueur) / 2;
      const ym = h / 2;
      const atomes = [];
      for (let i = 0; i < n; i++) {
        atomes.push({ x: x0 + i * dx, y: ym + (i % 2 ? amp / 2 : -amp / 2), r: rb * r.entre(.82, 1.18), plein: r() < .16 });
      }
      /* liaisons doubles (une ou deux, jamais voisines ni aux extrémités) */
      const doubles = new Set();
      const nbDoubles = n > 8 && r() < .6 ? 2 : 1;
      for (let essai = 0; doubles.size < nbDoubles && essai < 20; essai++) {
        const k = 1 + Math.floor(r() * (n - 3));
        if (!doubles.has(k - 1) && !doubles.has(k + 1)) doubles.add(k);
      }
      /* groupes latéraux vers l'extérieur du zigzag : simple, carbonyle (liaison double) ou terminal nu */
      const lateraux = [];
      let prec = false;
      for (let i = 1; i < n - 1; i++) {
        if (r() < (prec ? .12 : .42)) {
          const t = r();
          lateraux.push({ i, type: t < .5 ? 'simple' : t < .78 ? 'double' : 'nu' });
          prec = true;
        } else prec = false;
      }
      let accent = -1;
      if (this.accent) {
        const options = atomes.map((a, i) => i).filter((i) => i > 1 && i < n - 2);
        accent = options[Math.floor(r() * options.length)];
        atomes[accent].plein = true;
      }
      const delai = (x) => (borne(x / l) * 1.1).toFixed(3) + 's';
      const gTraits = svgEl('g', { class: 'pc-traits', 'stroke-width': ep }, svg);
      const gAtomes = svgEl('g', { class: 'pc-atomes', 'stroke-width': ep }, svg);
      const trait = (xa, ya, xb, yb, cls, d) => svgEl('line', {
        x1: xa.toFixed(2), y1: ya.toFixed(2), x2: xb.toFixed(2), y2: yb.toFixed(2),
        class: 'pc-trait' + (cls ? ' ' + cls : ''), pathLength: 1, style: '--d:' + delai(d)
      }, gTraits);
      const liaison = (a, b, ra, rb2, cls, double, cote) => {
        const ddx = b.x - a.x, ddy = b.y - a.y, d = Math.hypot(ddx, ddy), ux = ddx / d, uy = ddy / d;
        const ga = ra > 0 ? ra + 1.6 : 0, gb = rb2 > 0 ? rb2 + 1.6 : 0;
        const o = 3 * (ep / 1.25), nx = -uy, ny = ux;
        if (double === 'symetrique') {
          /* liaison double latérale (C=O) : deux traits égaux de part et d'autre de l'axe */
          for (const s of [-.5, .5]) {
            trait(a.x + ux * ga + nx * o * s, a.y + uy * ga + ny * o * s, b.x - ux * gb + nx * o * s, b.y - uy * gb + ny * o * s,
              cls, Math.min(a.x, b.x) + 2);
          }
          return;
        }
        trait(a.x + ux * ga, a.y + uy * ga, b.x - ux * gb, b.y - uy * gb, cls, Math.min(a.x, b.x));
        if (double) {
          /* liaison double du squelette : trait intérieur décalé et raccourci, comme en formule topologique */
          const ca = ga + .16 * d, cb = gb + .16 * d;
          trait(a.x + ux * ca + nx * o * cote, a.y + uy * ca + ny * o * cote,
            b.x - ux * cb + nx * o * cote, b.y - uy * cb + ny * o * cote, cls, Math.min(a.x, b.x) + 4);
        }
      };
      /* prolongements : la chaîne continue au delà du cadre, en s'effaçant */
      const queue = (bout, sens) => {
        let a = { x: bout.x, y: bout.y }, ra = bout.r;
        for (let s = 1; s <= 2; s++) {
          const b = { x: a.x + sens * dx, y: a.y === ym - amp / 2 ? ym + amp / 2 : ym - amp / 2 };
          liaison(a, b, ra, s === 2 ? 0 : 0, 'pc-trait--queue' + s, false, 1);
          a = b; ra = 0;
        }
      };
      queue(atomes[0], -1);
      queue(atomes[n - 1], 1);
      for (let i = 0; i < n - 1; i++) {
        const a = atomes[i], b = atomes[i + 1];
        liaison(a, b, a.r, b.r, '', doubles.has(i), (i % 2 ? -1 : 1));
      }
      for (const lat of lateraux) {
        const a = atomes[lat.i], sens = a.y < ym ? -1 : 1, s = L * .72;
        const bout = { x: a.x, y: a.y + sens * s, r: lat.type === 'nu' ? 0 : rb * r.entre(.75, .95) };
        liaison(a, bout, a.r, bout.r, 'pc-trait--lateral', lat.type === 'double' ? 'symetrique' : false, 1);
        if (bout.r) svgEl('circle', { cx: bout.x.toFixed(2), cy: bout.y.toFixed(2), r: bout.r.toFixed(2),
          class: 'pc-atome pc-atome--' + (lat.type === 'double' ? 'plein' : 'lateral'), style: '--d:' + delai(a.x + 6) }, gAtomes);
      }
      atomes.forEach((a, i) => {
        svgEl('circle', { cx: a.x.toFixed(2), cy: a.y.toFixed(2), r: a.r.toFixed(2),
          class: 'pc-atome' + (i === accent ? ' pc-atome--accent' : a.plein ? ' pc-atome--plein' : ''), style: '--d:' + delai(a.x) }, gAtomes);
      });
    }

    detruire() { if (this.svg) this.svg.remove(); }
  }

  /* ------------------------------------------------------------------------
     7. Montage automatique et API
     ------------------------------------------------------------------------ */
  const FABRIQUES = { champ: Champ, boucle: Boucle, espace: Espace, chaine: Chaine };

  function monter(el) {
    if (!el || registre.has(el)) return registre.get(el) || null;
    const Fabrique = FABRIQUES[(el.getAttribute('data-polymere') || '').trim()];
    if (!Fabrique) return null;
    observateurs();
    const v = new Fabrique(el);
    registre.set(el, v);
    v.monter();
    return v;
  }

  function demonter(el) {
    const v = registre.get(el);
    if (!v) return;
    v.demonter();
    registre.delete(el);
  }

  window.Polymere = { monter, demonter, mesures };

  const demarrer = () => document.querySelectorAll('[data-polymere]').forEach(monter);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', demarrer, { once: true });
  else demarrer();
})();
