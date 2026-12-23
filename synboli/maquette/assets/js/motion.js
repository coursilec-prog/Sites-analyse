/* Moteur de mouvement, chargé sur toutes les pages après main.js
   Défilement doux (Lenis), ancres, préchargeur, passages d'une page à l'autre, premier écran des pages intérieures, en tête qui se replie
   window.SynboliMotion = { actif, pret, lenis, surPret(fn), defilerVers(cible), rafraichir(), attendre(promesse) }
   « motion:pret » est émis sur document. Avec ?capture=1, mouvement réduit ou sans GSAP, actif vaut false et rien ne bouge
   data-revele="nom"      la page anime elle même l'intérieur du bloc quand .est-visible est posée
   data-sans-split        titre qu'on ne découpe pas en lignes dans le premier écran
   data-curseur="Texte"   étiquette qui suit le pointeur
   data-entete-fixe       l'en tête ne se replie pas sur cette page
   data-lenis-prevent     zone à défilement propre */
(function () {
  'use strict';

  /* Contrat public */

  var doc = document;
  var racine = doc.documentElement;
  var gsap = window.gsap;
  var enAttente = [];
  var M = window.SynboliMotion = { actif: false, pret: false, lenis: null, surPret: surPret };

  function surPret(fn) {
    if (typeof fn !== 'function') return;
    if (M.pret) fn();
    else enAttente.push(fn);
  }

  function annoncerPret() {
    if (M.pret) return;
    M.pret = true;
    racine.classList.add('mouvement-pret');
    enAttente.splice(0).forEach(function (fn) {
      try { fn(); } catch (err) { setTimeout(function () { throw err; }, 0); }
    });
    doc.dispatchEvent(new CustomEvent('motion:pret'));
  }

  function quandDomPret(fn) {
    if (doc.readyState === 'complete') fn();
    else doc.addEventListener('DOMContentLoaded', fn, { once: true });
  }

  var capture = racine.classList.contains('capture') || /[?&]capture=1/.test(window.location.search);
  var reduit = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var ST = window.ScrollTrigger;

  if (capture || reduit || !gsap || !ST || !racine.classList.contains('mouvement')) {
    /* Rien ne bouge : on rend la main à la version 1 (main.js pose est-visible) et les abonnés partent tout de suite */
    racine.classList.remove('mouvement', 'prechargement', 'rideau-entree');
    M.pret = true;
    quandDomPret(function () { doc.dispatchEvent(new CustomEvent('motion:pret')); });
    return;
  }

  /* Contexte, courbes, outils */

  M.actif = true;
  var SplitText = window.SplitText;
  var survolFin = !!(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);
  var avecVT = 'CSSViewTransitionRule' in window;
  var rideauForce = false;
  try { rideauForce = window.sessionStorage.getItem('synboli-transition') === 'rideau'; } catch (err) { rideauForce = false; }

  gsap.registerPlugin(ST);
  [SplitText, window.CustomEase].forEach(function (p) { if (p) gsap.registerPlugin(p); });
  var courbe = window.CustomEase ? window.CustomEase.create('synboliSortie', '.16,1,.3,1') : 'expo.out';
  var courbeDouble = window.CustomEase ? window.CustomEase.create('synboliDouble', '.7,0,.2,1') : 'power3.inOut';

  /* Zones que le moteur n'anime jamais, et zones d'interface qui ont leur propre chorégraphie */
  var PROTEGE = '.ouverture, [data-plaque], [data-chaine3d], .polymere, [data-sans-mouvement]';
  var INTERFACE = '.entete, .menu-mobile, dialog, .prechargeur, .rideau, .curseur, .defi, [data-defi]';
  var HORS = PROTEGE + ', ' + INTERFACE;
  var COLLE = '.boucle__visuel, .sommaire, .avec-aside__aside, .tec-sommaire, .tec-espace__visuel, .tec-questions__tete, .tirage__scene, .defi-fiche, [data-colle]';
  var SENSIBLE = '[data-plaque], [data-chaine3d], .polymere, canvas, ' + COLLE;
  var HEROS = [
    { racine: '.ouverture-page', pieces: '.fil, .ouverture-page__texte > *, .ouverture-page__aside, .ouverture-page__pied' },
    { racine: '.erreur', pieces: '.erreur__texte > *, .err-visuel' },
    { racine: '.defi-ouverture', pieces: '.defi-ariane, h1, .defi-chapo, .defi-reperes' }
  ];
  var SEL_HEROS = HEROS.map(function (h) { return h.racine; }).join(', ');
  var SEL_TITRES = '.titre-page, .titre-section, .bandeau__titre, .appel__titre, [data-split]';

  function tous(sel, ctx) { return Array.prototype.slice.call((ctx || doc).querySelectorAll(sel)); }
  function rendu(el) { return el.getClientRects().length > 0; }
  function borne(v, a, b) { return v < a ? a : v > b ? b : v; }

  /* Une transition CSS sur opacity ou transform se battrait avec GSAP : on la suspend le temps de l'animation */
  function geler(el) {
    var cs = window.getComputedStyle(el);
    if (/all|opacity|transform|clip-path|translate/.test(cs.transitionProperty) && /[1-9]/.test(cs.transitionDuration)) {
      el.style.transition = 'none';
      return true;
    }
    return false;
  }

  /* Un bloc qui contient un élément collant, fixe ou protégé n'est animé qu'en opacité : jamais de transform sur un de leurs ancêtres */
  function sensible(el) {
    if (el.matches(SENSIBLE) || el.querySelector(SENSIBLE)) return true;
    var dedans = el.getElementsByTagName('*');
    if (dedans.length > 320) return true;
    for (var i = 0; i < dedans.length; i++) {
      var p = window.getComputedStyle(dedans[i]).position;
      if (p === 'sticky' || p === 'fixed') return true;
    }
    return false;
  }

  /* Registre des apparitions
     Un item : { el, jouer(delai, fin), poser() } ; états : 0 en attente (masqué), 1 en cours, 2 fini
     Trois filets : l'observateur d'intersection, la veille (toutes les 1,2 s, tout ce qui est à l'écran et encore masqué part),
     et poserTout() qui remet tout à l'état final (erreur, impression, retour depuis le cache) */

  var items = [];
  var parElement = new WeakMap();
  var observateur = null;
  var premierLot = true;

  function inscrire(el, jouer, poser) {
    if (parElement.has(el)) return null;
    var item = { el: el, jouer: jouer, poser: poser, etat: 0, vu: 0, depuis: 0, ordre: items.length };
    parElement.set(el, item);
    items.push(item);
    if (observateur) observateur.observe(el);
    return item;
  }

  function finir(item) {
    item.etat = 2;
    if (observateur) observateur.unobserve(item.el);
  }

  function lancer(item, delai) {
    if (item.etat !== 0) return;
    item.etat = 1;
    item.depuis = Date.now() + (delai || 0) * 1000;
    try { item.jouer(delai || 0, function () { finir(item); }); }
    catch (err) { poser(item); }
  }

  function poser(item) {
    if (item.etat === 2) return;
    try { item.poser(); } catch (err) { /* l'état final du CSS reste la référence */ }
    finir(item);
  }

  function poserTout() { items.forEach(poser); }

  function observer() {
    if (observateur || !('IntersectionObserver' in window)) return;
    observateur = new IntersectionObserver(function (entrees) {
      var lot = [];
      entrees.forEach(function (en) {
        var item = parElement.get(en.target);
        if (!item || item.etat !== 0) return;
        if (en.isIntersecting) lot.push(item);
        else if (en.boundingClientRect.height > 0 && en.boundingClientRect.bottom < 0) poser(item);
      });
      var depart = premierLot ? decalageDepart : 0;
      premierLot = false;
      if (!lot.length) return;
      lot.sort(function (a, b) { return a.ordre - b.ordre; });
      lot.forEach(function (item, i) { lancer(item, depart + Math.min(i * .07, .63)); });
    }, { rootMargin: '0px 0px -7% 0px', threshold: 0 });
    items.forEach(function (item) { if (item.etat === 0) observateur.observe(item.el); });
  }

  function veiller() {
    var h = window.innerHeight;
    var l = window.innerWidth;
    var maintenant = Date.now();
    items.forEach(function (item) {
      if (item.etat === 2) return;
      if (item.etat === 1) { if (maintenant - item.depuis > 5000) poser(item); return; }
      if (!M.pret) return;
      var r = item.el.getBoundingClientRect();
      if (!r.width && !r.height) return;
      if (r.bottom < 0) { poser(item); return; }
      /* à l'écran dans les deux sens : un élément encore hors champ dans une galerie horizontale attend d'y entrer */
      if (r.top < h * .96 && r.bottom > 0 && r.right > 0 && r.left < l) {
        item.vu += 1;
        if (item.vu >= 2) lancer(item, 0);
      } else item.vu = 0;
    });
  }

  /* Tout en bas de la page, les derniers éléments ne franchissent jamais la ligne de l'observateur : on les lance à l'arrivée */
  var dernierBout = 0;
  function auBout() {
    var maintenant = Date.now();
    if (!M.pret || maintenant - dernierBout < 400) return;
    dernierBout = maintenant;
    var h = window.innerHeight;
    var rang = 0;
    items.forEach(function (item) {
      if (item.etat !== 0) return;
      var r = item.el.getBoundingClientRect();
      if ((r.width || r.height) && r.top < h && r.bottom > 0 && r.right > 0 && r.left < window.innerWidth) { lancer(item, rang * .06); rang += 1; }
    });
  }

  /* Entrée générique : fondu et montée, avec un léger masque qui se lève ; nettoie tout ce qu'elle a posé */
  var PROPS = 'opacity,transform,clipPath,willChange';
  function monter(cibles, o) {
    o = o || {};
    var geles = cibles.filter(geler);
    var de = { opacity: 0 };
    var vers = { opacity: 1, duration: o.duree || .95, ease: courbe, delay: o.delai || 0, stagger: o.pas || 0 };
    if (!o.fondu) { de.y = o.y == null ? 26 : o.y; vers.y = 0; }
    if (o.masque && !o.fondu) { de.clipPath = 'inset(-60px -60px 24% -60px)'; vers.clipPath = 'inset(-60px -60px -60px -60px)'; }
    vers.onComplete = function () {
      gsap.set(cibles, { clearProps: PROPS });
      geles.forEach(function (el) { el.style.transition = ''; });
      if (o.fin) o.fin();
    };
    return gsap.fromTo(cibles, de, vers);
  }
  function relacher(cibles) {
    gsap.killTweensOf(cibles);
    gsap.set(cibles, { clearProps: PROPS });
    cibles.forEach(function (el) { if (el.style.transition === 'none') el.style.transition = ''; });
  }

  /* Familles animées */

  /* 3.2 Blocs data-revele */
  function armerBlocs(ctx) {
    tous('[data-revele]', ctx).forEach(function (el) {
      if (parElement.has(el) || el.classList.contains('est-visible')) return;
      var mode = el.getAttribute('data-revele');
      if (el.closest(HORS)) {
        /* zone protégée : comme en version 1, on ne fait que poser la classe, les transitions CSS de la zone font le reste */
        inscrire(el, function (delai, fin) {
          setTimeout(function () { el.classList.add('est-visible'); fin(); }, delai * 1000);
        }, function () { el.classList.add('est-visible'); });
        return;
      }
      if (SplitText && el.matches(SEL_TITRES) && !el.hasAttribute('data-sans-split')) return;   /* pris en charge comme titre */
      inscrire(el, function (delai, fin) {
        var va = function () {
          var simple = mode === '' || mode === 'fondu' || mode === 'trait';
          var dejaVisible = !simple && parseFloat(window.getComputedStyle(el).opacity) > .99;
          el.classList.add('est-visible');
          if (dejaVisible) { fin(); return; }
          if (mode === 'trait') {
            gsap.fromTo(el, { scaleX: 0 }, { scaleX: 1, duration: 1.4, ease: courbeDouble, clearProps: 'transform', onComplete: fin });
            return;
          }
          monter([el], { fondu: mode === 'fondu' || sensible(el), masque: true, fin: fin });
        };
        if (delai > 0) gsap.delayedCall(delai, va); else va();
      }, function () {
        el.classList.add('est-visible');
        relacher([el]);
      });
    });
  }

  /* 3.3 Titres découpés en lignes masquées
     La découpe suit le chargement des polices et les changements de largeur (autoSplit) ; une fois l'entrée finie, le titre retrouve son HTML d'origine */
  function armerTitre(el, hors) {
    if (parElement.has(el)) return null;
    var decoupe = null;
    var tween = null;
    var etat = { joue: false };
    var revele = el.hasAttribute('data-revele');
    if (SplitText) {
      try {
        if (!revele) gsap.set(el, { opacity: 0 });
        decoupe = SplitText.create(el, {
          type: 'lines', mask: 'lines', linesClass: 'mv-ligne', autoSplit: true, reduceWhiteSpace: false, wordDelimiter: { delimiter: / /, replaceWith: ' ' },   /* l'espace insécable ne coupe pas */
          onSplit: function (self) {
            if (!etat.joue) gsap.set(self.lines, { yPercent: 130 });
            if (!revele) gsap.set(el, { clearProps: 'opacity' });
          }
        });
      } catch (err) { decoupe = null; gsap.set(el, { clearProps: 'opacity' }); }
    }
    if (!decoupe) gsap.set(el, { opacity: 0, y: 24 });
    function nettoyer() {
      if (tween) tween.kill();
      if (decoupe) { try { decoupe.revert(); } catch (err) { /* déjà rendu */ } decoupe = null; }
      gsap.set(el, { clearProps: 'opacity,transform' });
    }
    function jouer(delai, fin) {
      etat.joue = true;
      if (revele) el.classList.add('est-visible');
      var lignes = decoupe && decoupe.lines;
      if (!lignes || !lignes.length) {
        if (decoupe) { try { decoupe.revert(); } catch (err) { /* rien */ } decoupe = null; }
        tween = gsap.fromTo(el, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: .9, delay: delai, ease: courbe, clearProps: 'opacity,transform', onComplete: fin });
        return tween;
      }
      gsap.set(el, { clearProps: 'opacity' });
      tween = gsap.to(lignes, {
        yPercent: 0, duration: .9, ease: courbe, stagger: .085, delay: delai,
        onComplete: function () { nettoyer(); if (fin) fin(); }
      });
      return tween;
    }
    function poserTitre() {
      etat.joue = true;
      if (revele) el.classList.add('est-visible');
      nettoyer();
    }
    if (hors) return { jouer: jouer, poser: poserTitre, lignes: function () { return decoupe && decoupe.lines ? decoupe.lines.length : 1; } };
    return inscrire(el, jouer, poserTitre);
  }

  function armerTout(ctx) {
    armerBlocs(ctx);
  }

  /* Premier écran des pages intérieures : une seule séquence, jouée quand le préchargeur ou le rideau a fini
     fil d'Ariane, titre ligne par ligne, chapo, boutons, visuel ou repères, pied de l'ouverture */

  var hero = null;
  var decalageDepart = .1;

  /* Enfants semblables d'une pièce (éléments de liste, colonnes de faits), pour les faire entrer en cascade */
  function grappe(el) {
    var c = el;
    for (var k = 0; k < 2 && c.children.length === 1; k++) c = c.firstElementChild;
    var enfants = Array.prototype.slice.call(c.children).filter(rendu);
    if (enfants.length < 2 || enfants.length > 8) return null;
    var nom = enfants[0].tagName;
    if (/^(P|H1|H2|H3|H4|SPAN|A|BUTTON|BR|SVG|IMG)$/i.test(nom)) return null;
    if (!enfants.every(function (e) { return e.tagName === nom; })) return null;
    if (enfants.some(function (e) { return e.matches(SENSIBLE) || !!e.querySelector(SENSIBLE); })) return null;
    return enfants;
  }

  function armerHero() {
    var definition = null;
    var zone = null;
    HEROS.some(function (h) {
      var el = doc.querySelector('main ' + h.racine);
      if (el && rendu(el)) { definition = h; zone = el; return true; }
      return false;
    });
    if (!zone) return;
    var pieces = tous(definition.pieces, zone).filter(function (el) { return rendu(el) && !el.closest(PROTEGE); });
    if (!pieces.length) return;
    var tl = gsap.timeline({ paused: true });
    var nettoyages = [];
    var t = 0;
    pieces.forEach(function (el) {
      if (el.matches('h1, .titre-page') && SplitText && !el.hasAttribute('data-sans-split')) {
        var titre = armerTitre(el, true);
        if (titre) {
          var debut = t;
          tl.add(function () { titre.jouer(0, null); }, debut);
          nettoyages.push(titre.poser);
          t += .16;
          return;
        }
      }
      if (el.matches('.surtitre')) {
        gsap.set(el, { opacity: 0, y: 10 });
        tl.to(el, { opacity: 1, y: 0, duration: .7, ease: courbe }, t);
        nettoyages.push(function () { relacher([el]); });
        t += .08;
        return;
      }
      var enfants = grappe(el);
      if (enfants) {
        var geles = enfants.filter(geler);
        gsap.set(el, { opacity: 0 });
        gsap.set(enfants, { opacity: 0, y: 22 });
        tl.to(el, { opacity: 1, duration: .5, ease: 'power1.out' }, t);
        tl.to(enfants, { opacity: 1, y: 0, duration: .9, ease: courbe, stagger: .07 }, t + .05);
        nettoyages.push(function () {
          gsap.set([el].concat(enfants), { clearProps: PROPS });
          geles.forEach(function (e) { e.style.transition = ''; });
        });
        t += .12;
        return;
      }
      var fondu = sensible(el);
      var gele = geler(el);
      gsap.set(el, fondu ? { opacity: 0 } : { opacity: 0, y: 24 });
      tl.to(el, fondu ? { opacity: 1, duration: 1.1, ease: 'power1.out' } : { opacity: 1, y: 0, duration: 1, ease: courbe }, t);
      nettoyages.push(function () {
        gsap.set(el, { clearProps: PROPS });
        if (gele) el.style.transition = '';
      });
      t += .1;
    });
    var fini = false;
    var terminer = function () {
      if (fini) return;
      fini = true;
      tl.kill();
      nettoyages.forEach(function (fn) { try { fn(); } catch (err) { /* état final du CSS */ } });
    };
    tl.eventCallback('onComplete', function () { gsap.delayedCall(1.3, terminer); });
    hero = {
      jouer: function () {
        if (zone.getBoundingClientRect().bottom < 0) { terminer(); return; }
        tl.play(0);
        setTimeout(terminer, 4200);
      },
      poser: terminer
    };
    decalageDepart = borne(t + .25, .3, .8);
  }

  /* Défilement doux, ancres internes, verrous */

  var lenis = null;
  var verrous = {};

  function verrouiller(nom, actif) {
    if (actif) verrous[nom] = true; else delete verrous[nom];
    if (!lenis) return;
    if (Object.keys(verrous).length) lenis.stop(); else lenis.start();
  }

  function armerDefilement() {
    if (typeof window.Lenis === 'function') {
      try {
        lenis = new window.Lenis({
          lerp: .11, smoothWheel: true, syncTouch: false, autoRaf: false, anchors: false, allowNestedScroll: true,
          prevent: function (n) { return n.nodeType === 1 && n.matches('dialog, .menu-mobile, .defi-fiche-panneau, [data-lenis-prevent]'); }
        });
      } catch (err) { lenis = null; }
    }
    if (lenis) {
      M.lenis = lenis;
      lenis.on('scroll', ST.update);
      gsap.ticker.add(function (temps) { lenis.raf(temps * 1000); });
      gsap.ticker.lagSmoothing(0);
      /* un défilement natif animé demandé par une page (scrollIntoView, scrollTo) reprend la main sur l'élan en cours */
      var calmer = function (options) {
        if (lenis.isScrolling === 'smooth' && options && typeof options === 'object' && options.behavior === 'smooth') lenis.reset();
      };
      ['scrollTo', 'scroll', 'scrollBy'].forEach(function (nom) {
        var natif = window[nom];
        if (typeof natif !== 'function') return;
        window[nom] = function (options) { calmer(options); return natif.apply(window, arguments); };
      });
      var versVue = Element.prototype.scrollIntoView;
      Element.prototype.scrollIntoView = function (options) { calmer(options); return versVue.apply(this, arguments); };
    }
    ST.config({ ignoreMobileResize: true });

    doc.addEventListener('synboli:menu', function (e) { verrouiller('menu', !!(e.detail && e.detail.ouvert)); });
    doc.addEventListener('synboli:mega', function (e) { verrouiller('mega', !!(e.detail && e.detail.ouvert)); });
    var surDialogues = function () { verrouiller('dialogue', !!doc.querySelector('dialog[open]')); };
    if ('MutationObserver' in window) {
      new MutationObserver(function (mutations) {
        if (mutations.some(function (m) { return m.target.nodeName === 'DIALOG'; })) surDialogues();
      }).observe(doc.body, { attributes: true, attributeFilter: ['open'], subtree: true });
    }
    doc.addEventListener('synboli:fenetre', surDialogues);
    surDialogues();

    /* la mise en page bouge quand les polices et les images arrivent */
    var rafraichirST = function () { ST.refresh(); };
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(rafraichirST);
    window.addEventListener('load', rafraichirST, { once: true });
  }

  function defilerVers(cible, options) {
    options = options || {};
    var rendu = false;
    var apres = function () {
      if (rendu || !options.focus || !cible || !cible.focus) return;
      rendu = true;
      if (!cible.matches('a[href], button, input, select, textarea, summary, [tabindex]')) {
        cible.setAttribute('tabindex', '-1');
        cible.classList.add('mv-cible');
        cible.addEventListener('blur', function () { cible.removeAttribute('tabindex'); cible.classList.remove('mv-cible'); }, { once: true });
      }
      cible.focus({ preventScroll: true });
    };
    if (lenis) {
      lenis.scrollTo(cible, {
        immediate: !!options.immediat, duration: options.duree || 1.15, force: !!options.force,
        easing: function (x) { return 1 - Math.pow(1 - x, 4); }, onComplete: apres
      });
      if (options.immediat) apres();
    } else {
      if (typeof cible === 'number') window.scrollTo(0, cible);
      else if (cible && cible.scrollIntoView) cible.scrollIntoView({ block: 'start' });
      apres();
    }
  }
  M.defilerVers = defilerVers;

  /* Ancres de la page courante : défilement animé, adresse mise à jour, hashchange relayé pour les scripts de page
     Les adresses d'état du constructeur de défi (#i=pharma&e=2) et les ancres sans cible restent au navigateur */
  function armerAncres() {
    doc.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
      var url;
      try { url = new URL(a.href, window.location.href); } catch (err) { return; }
      if (url.origin !== window.location.origin || url.pathname !== window.location.pathname || url.search !== window.location.search) return;
      var ancre = url.hash;
      if (!ancre || ancre === '#' || ancre.indexOf('=') > -1) return;
      var id;
      try { id = decodeURIComponent(ancre.slice(1)); } catch (err) { return; }
      var cible = doc.getElementById(id);
      if (!cible) return;
      e.preventDefault();
      if (window.location.hash !== ancre && window.history && window.history.pushState) {
        var avant = window.location.href;
        window.history.pushState(window.history.state, '', ancre);
        if (typeof window.HashChangeEvent === 'function') window.dispatchEvent(new window.HashChangeEvent('hashchange', { oldURL: avant, newURL: window.location.href }));
      }
      defilerVers(cible, { focus: true, immediat: a.classList.contains('evitement') });
    });
  }

  /* Préchargeur, rideau, transitions de page */

  function precharger(fin) {
    var boite = doc.querySelector('[data-prechargeur]');
    if (!boite) { racine.classList.remove('prechargement'); fin(); return; }
    var anneau = doc.querySelector('[data-prechargeur-anneau]');
    var billes = anneau ? Array.prototype.slice.call(anneau.children) : [];
    var symbole = boite.querySelector('.prechargeur__symbole');
    var posees = 0;
    try { window.sessionStorage.setItem('synboli-entree', '1'); } catch (err) { /* stockage indisponible */ }

    /* chargement réel : polices, images du premier écran, promesses confiées par attendre() */
    var total = 0;
    var faits = 0;
    var suivre = function (promesse) {
      total += 1;
      var ok = function () { faits += 1; };
      promesse.then(ok, ok);
    };
    if (doc.fonts && doc.fonts.ready) suivre(doc.fonts.ready);
    var h = window.innerHeight;
    Array.prototype.slice.call(doc.images).forEach(function (img) {
      if (img.complete) return;
      var r = img.getBoundingClientRect();
      if (!r.width || r.top > h * 1.1 || r.bottom < 0) return;
      suivre(new Promise(function (resoudre) {
        img.addEventListener('load', resoudre, { once: true });
        img.addEventListener('error', resoudre, { once: true });
      }));
    });
    M.attendre = function (promesse) { if (!leve && promesse && typeof promesse.then === 'function') suivre(promesse); };

    /* le préchargeur est à l'écran depuis le premier rendu : le temps déjà passé avant ce script est retiré de la durée du compteur,
       pour ne jamais retenir la page plus de 700 ms */
    var dejaVu = 0;
    try {
      var peint = window.performance.getEntriesByType('paint')[0];
      if (peint) dejaVu = borne((window.performance.now() - peint.startTime) / 1000, 0, 2);
    } catch (err) { dejaVu = 0; }
    var MINI = Math.max(.26, .5 - dejaVu);
    var MAXI = Math.max(.34, .64 - dejaVu);
    var debut = window.performance.now();
    var avance = 0;
    var leve = false;
    var bloquerTactile = function (e) { if (e.cancelable) e.preventDefault(); };
    window.addEventListener('touchmove', bloquerTactile, { passive: false });
    verrouiller('prechargeur', true);

    /* une bille du collier par palier de chargement */
    var rendre = function (v) {
      var n = Math.round(v * billes.length);
      while (posees < n) { gsap.to(billes[posees], { scale: 1, duration: .32, ease: 'back.out(2.4)' }); posees += 1; }
    };
    var retirer = function () {
      racine.classList.remove('prechargement');
      gsap.set([boite, anneau, symbole].concat(billes).filter(Boolean), { clearProps: 'transform,opacity' });
      boite.style.removeProperty('--trou');
    };
    /* le collier s'ouvre : la page apparaît à l'intérieur, les billes sortent de l'écran */
    var lever = function () {
      if (leve) return;
      leve = true;
      gsap.ticker.remove(tic);
      window.clearTimeout(garde);
      rendre(1);
      window.removeEventListener('touchmove', bloquerTactile);
      verrouiller('prechargeur', false);
      var tl = gsap.timeline({ onComplete: retirer });
      var rayon = anneau ? anneau.offsetWidth / 2 : 90;
      var loin = Math.hypot(window.innerWidth, window.innerHeight) / 2 + rayon * .4;
      tl.to(symbole, { scale: .5, opacity: 0, duration: .2, ease: 'power2.in' }, .06);
      if (anneau) tl.to(anneau, { scale: loin / rayon, rotation: 40, duration: .6, ease: 'power3.in' }, .06);
      var ouvert = { k: 0 };
      tl.to(ouvert, { k: 1, duration: .6, ease: 'none', onUpdate: function () {
        boite.style.setProperty('--trou', (rayon * .88 * (anneau ? gsap.getProperty(anneau, 'scaleX') : 1 + ouvert.k * loin / rayon) * Math.min(1, ouvert.k / .4)).toFixed(1) + 'px');
      } }, .06);
      tl.add(fin, .3);
      window.setTimeout(function () { fin(); retirer(); }, 1300);
    };
    var tic = function () {
      var t = (window.performance.now() - debut) / 1000;
      var cible = Math.min(total ? faits / total : 1, t / MINI);
      if (t >= MAXI) cible = 1;
      avance += (cible - avance) * (t >= MAXI ? .34 : .22);
      if (cible - avance < .008) avance = cible;
      rendre(avance);
      if (avance >= 1) lever();
    };
    var garde = window.setTimeout(lever, 1200);
    gsap.ticker.add(tic);
  }

  function leverRideau(fin) {
    var r = doc.querySelector('[data-rideau]');
    var nettoyer = function () {
      racine.classList.remove('rideau-entree');
      if (r) { r.classList.remove('est-actif'); gsap.set(r, { clearProps: 'all' }); r.style.removeProperty('--trou'); }
    };
    if (!r) { nettoyer(); fin(); return; }
    var loin = Math.hypot(window.innerWidth, window.innerHeight) / 2 + 20;
    gsap.fromTo(r, { '--trou': '0px' }, { '--trou': loin + 'px', duration: .5, delay: .04, ease: 'power2.inOut', onComplete: nettoyer });
    gsap.delayedCall(.2, fin);
    window.setTimeout(function () { fin(); nettoyer(); }, 1600);
  }

  /* Passage d'une page à l'autre : une bille naît sous le pointeur, grandit et devient la page suivante (motion.css, partie 5)
     Repli sans View Transitions entre documents : la même bille couvre l'écran (380 ms), la page suivante s'ouvre en son centre */
  function armerTransitions() {
    var r = doc.querySelector('[data-rideau]');
    var enRoute = false;
    var retablir = function () {
      enRoute = false;
      verrouiller('sortie', false);
      racine.classList.remove('rideau-entree');
      if (r) { gsap.killTweensOf(r); r.classList.remove('est-actif'); gsap.set(r, { clearProps: 'all' }); }
      try { window.sessionStorage.removeItem('synboli-rideau'); } catch (err) { /* rien */ }
    };
    /* une transition écartée rejette ses promesses : on les attend pour ne pas laisser d'erreur en console */
    var ecarter = function (e) {
      var v = e.viewTransition, rien = function () { /* écartée volontairement */ };
      if (!v) return;
      [v.ready, v.finished, v.updateCallbackDone].forEach(function (p) { if (p && p.catch) p.catch(rien); });
      v.skipTransition();
    };
    window.addEventListener('pageshow', function (e) {
      if (!e.persisted) return;
      retablir();
      poserTout();
      if (hero) hero.poser();
      if (lenis) lenis.resize();
    });
    if (rideauForce) window.addEventListener('pageswap', ecarter);
    var direct = avecVT && !rideauForce;
    if (rideauForce) window.addEventListener('pagereveal', ecarter);

    doc.addEventListener('click', function (e) {
      if (enRoute || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download')) return;
      var url;
      try { url = new URL(a.href, window.location.href); } catch (err) { return; }
      if (url.origin !== window.location.origin || !/^https?:$/.test(url.protocol)) return;
      if (url.pathname === window.location.pathname && url.search === window.location.search) return;
      if (!/(\.html?|\/)$/.test(url.pathname)) return;
      var x = e.clientX, y = e.clientY, b = a.getBoundingClientRect();
      if (!x && !y) { x = b.left + b.width / 2; y = b.top + b.height / 2; }
      x = Math.round(borne(x, 0, window.innerWidth)); y = Math.round(borne(y, 0, window.innerHeight));
      if (direct) {
        try { window.sessionStorage.setItem('synboli-bille', x + ',' + y); } catch (err) { return; }
        var bille = doc.createElement('span');
        bille.className = 'bille-passage';
        bille.setAttribute('aria-hidden', 'true');
        bille.style.left = x + 'px';
        bille.style.top = y + 'px';
        doc.body.appendChild(bille);
        window.setTimeout(function () { bille.remove(); }, 2500);
        return;
      }
      e.preventDefault();
      enRoute = true;
      verrouiller('sortie', true);
      try { window.sessionStorage.setItem('synboli-rideau', '1'); } catch (err) { /* rien */ }
      var parti = false;
      var aller = function () { if (parti) return; parti = true; window.location.href = url.href; };
      if (!r) { aller(); return; }
      r.classList.add('est-actif');
      gsap.fromTo(r, { clipPath: 'circle(24px at ' + x + 'px ' + y + 'px)' }, { clipPath: 'circle(' + Math.ceil(Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))) + 'px at ' + x + 'px ' + y + 'px)', duration: .38, ease: courbeDouble, onComplete: aller });
      window.setTimeout(aller, 600);
      window.setTimeout(function () { if (doc.visibilityState === 'visible') retablir(); }, 5000);
    });
  }

  /* En tête qui se replie, progression de lecture, pastille */

  function armerEntete() {
    var entete = doc.querySelector('[data-entete]');
    var fixe = !!doc.querySelector('.tec-sommaire, .tec-espace__visuel, [data-entete-fixe]');
    var dernier = window.scrollY;
    var cumul = 0;
    var pastille = doc.querySelector('[data-maquette-pastille]');
    var cachee = false;
    var limite = Math.max(1, racine.scrollHeight - window.innerHeight);
    var cacher = function (v) {
      if (v === cachee) return;
      cachee = v;
      racine.classList.toggle('entete-cachee', v);
    };
    /* la pastille de la maquette vit dans la barre : elle suit .entete-cachee (style.css), sans état à elle */
    var retenue = function () {
      var actif = doc.activeElement;
      return fixe || !!verrous.menu || !!verrous.mega || !!verrous.dialogue || (entete && entete.contains(actif)) || (pastille && actif === pastille);
    };
    var suivre = function () {
      var y = window.scrollY;
      var d = y - dernier;
      dernier = y;
      if (lenis) limite = Math.max(1, lenis.limit);
      if (y >= limite - 3) auBout();
      if (Math.abs(d) < .5) return;
      cumul = (d > 0) === (cumul > 0) ? cumul + d : d;
      if (y < 96) cacher(false);
      else if (cumul > 64) { if (!retenue()) cacher(true); }
      else if (cumul < -20) cacher(false);
    };
    if (lenis) lenis.on('scroll', suivre);
    else {
      window.addEventListener('scroll', suivre, { passive: true });
      window.addEventListener('resize', function () { limite = Math.max(1, racine.scrollHeight - window.innerHeight); });
    }
    if (entete) entete.addEventListener('focusin', function () { cacher(false); });
    if (pastille) pastille.addEventListener('focus', function () { cacher(false); });
    ['synboli:menu', 'synboli:mega'].forEach(function (nom) { doc.addEventListener(nom, function () { cacher(false); }); });
    suivre();
  }

  /* Une étiquette suit le pointeur sur les éléments data-curseur="Texte" */
  function armerEtiquette() {
    var etiquette = doc.querySelector('[data-curseur-etiquette]');
    if (!survolFin || !etiquette) return;
    var versX = gsap.quickTo(etiquette, 'x', { duration: .3, ease: 'power3.out' });
    var versY = gsap.quickTo(etiquette, 'y', { duration: .3, ease: 'power3.out' });
    var vu = false;
    var regler = function (cible) {
      if (!cible || !cible.closest) return;
      var marque = cible.closest('[data-curseur]:not([data-curseur=""])');
      if (marque && cible.closest('a[href], button, input, label, select, textarea, dialog')) marque = null;
      if (marque) etiquette.textContent = marque.getAttribute('data-curseur');
      etiquette.classList.toggle('est-visible', !!marque);
    };
    window.addEventListener('pointermove', function (e) {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      if (!vu) { vu = true; gsap.set(etiquette, { x: e.clientX, y: e.clientY }); regler(e.target); }
      versX(e.clientX); versY(e.clientY);
    }, { passive: true });
    doc.addEventListener('pointerover', function (e) { if (!e.pointerType || e.pointerType === 'mouse') regler(e.target); }, { passive: true });
    racine.addEventListener('pointerleave', function () { etiquette.classList.remove('est-visible'); vu = false; });
  }

  /* Démarrage et filets de sécurité */

  function secours(err) {
    try { poserTout(); if (hero) hero.poser(); } catch (e) { /* rien */ }
    racine.classList.remove('mouvement', 'prechargement', 'rideau-entree', 'entete-cachee');
    racine.classList.add('mouvement-arme', 'secours');
    if (lenis) { try { lenis.start(); } catch (e) { /* rien */ } }
    if (window.Synboli && window.Synboli.secours) window.Synboli.secours();
    annoncerPret();
    if (err && window.console && window.console.warn) window.console.warn('Synboli motion', err);
  }

  function demarrerApparitions() {
    if (hero) hero.jouer();
    observer();
    window.setInterval(veiller, 1200);
  }

  M.rafraichir = function (ctx) {
    try { armerTout(ctx || null); ST.refresh(); } catch (err) { /* le contenu reste à son état final */ }
  };
  M.poserTout = function () { poserTout(); if (hero) hero.poser(); };
  /* pour les contrôles : combien d'apparitions sont en attente (hors éléments non rendus), en cours, finies */
  M.etat = function () {
    var e = { attente: 0, cours: 0, finies: 0 };
    items.forEach(function (item) {
      if (item.etat === 2) e.finies += 1;
      else if (item.etat === 1) e.cours += 1;
      else if (rendu(item.el)) e.attente += 1;
    });
    return e;
  };

  try {
    armerDefilement();
    armerHero();
    armerTout(null);
    racine.classList.add('mouvement-arme');
    armerAncres();
    armerTransitions();
    armerEntete();
    armerEtiquette();
    window.addEventListener('beforeprint', M.poserTout);

    var parti = false;
    var partir = function () {
      if (parti) return;
      parti = true;
      annoncerPret();
      demarrerApparitions();
    };
    if (racine.classList.contains('prechargement')) precharger(partir);
    else if (racine.classList.contains('rideau-entree')) leverRideau(partir);
    else {
      /* ni préchargeur ni rideau : on part dès que tous les scripts différés ont eu la main, un peu plus tard si la page
         arrive par une transition de vue, pour que le premier écran entre pendant que la page se dévoile */
      var interne = false;
      try { interne = avecVT && !!doc.referrer && new URL(doc.referrer).origin === window.location.origin; } catch (err) { interne = false; }
      quandDomPret(function () {
        var fait = false;
        var va = function () { if (fait) return; fait = true; partir(); };
        if (interne) window.setTimeout(va, 300);
        else { window.requestAnimationFrame(function () { window.requestAnimationFrame(va); }); window.setTimeout(va, 400); }
      });
    }
  } catch (err) {
    secours(err);
  }
})();
