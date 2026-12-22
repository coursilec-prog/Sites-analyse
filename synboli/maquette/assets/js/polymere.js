/* ==========================================================================
   Synboli, visualisations génératives (polymere.js)
   --------------------------------------------------------------------------
   Monte automatiquement chaque élément [data-polymere] au chargement :
     champ    l'espace des candidats criblé par l'IA (canvas, ouverture de l'accueil)
     chaine   chaîne de polymère décorative (SVG, séparateur ou carte)
   API publique : window.Polymere = { monter(el), demonter(el) }
   Aucune dépendance. Le script n'écrit aucun texte rédigé : les seuls repères
   textuels sont des chiffres de graduation, ou des textes lus dans les enfants
   [data-repere] fournis par la page (voir notes/polymere.md).
   Sommaire
     1. Utilitaires (aléatoire à graine, courbes, palette, horloge, observateurs)
     2. Bases communes (Visuel, VisuelToile, cadre de graphique, axes, fragments)
     3. Champ   4. Chaîne   5. Montage automatique et API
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
      papier: lire('--papier', '#ffffff'),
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
     4. Chaîne : polymère horizontal décoratif (SVG), déterministe selon data-graine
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
     5. Montage automatique et API
     ------------------------------------------------------------------------ */
  const FABRIQUES = { champ: Champ, chaine: Chaine };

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
