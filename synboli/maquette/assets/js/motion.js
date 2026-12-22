/* Synboli, moteur de mouvement, chargé sur toutes les pages après main.js
   0. Contrat public : window.SynboliMotion et évènement « motion:pret »
   1. Contexte, courbes, outils
   2. Registre des apparitions : chaque élément masqué au départ a son filet de sécurité (observateur, veille, mise à l'état final)
   3. Familles animées : blocs data-revele, titres découpés, textes, cascades, filets, décodage mono, compteurs, parallaxe, chaîne du pied
   4. Premier écran des pages intérieures
   5. Défilement doux (Lenis), ancres internes, verrous (menu, panneau Industries, fenêtres)
   6. Préchargeur d'entrée, rideau et transitions de page
   7. En tête qui se replie, progression de lecture, pastille de la maquette
   8. Pointeur fin : boutons aimantés et curseur réticule
   9. Démarrage et filets de sécurité

   Contrat : window.SynboliMotion = { actif, pret, lenis, surPret(fn) } ; « motion:pret » est émis sur document
   Avec ?capture=1, mouvement réduit ou sans GSAP : actif vaut false, rien ne bouge, tout est à l'état final (celui du HTML et du CSS)
   En plus du contrat : defilerVers(cible), rafraichir() après une insertion de contenu, attendre(promesse) pendant le préchargeur

   Attributs gérés ici, sur tout le site :
   data-revele            bloc qui entre à l'écran ("" glisse, "fondu", "trait") ; une autre valeur laisse la page animer l'intérieur
   data-sans-split        titre qu'on ne découpe pas en lignes ; data-split découpe un titre hors de la liste automatique
   data-parallaxe="0.12"  parallaxe verticale légère (fraction de la hauteur d'écran)
   data-compteur          nombre réel qui défile jusqu'à la valeur écrite dans le HTML
   data-decode            petit texte mono qui se décode ; data-cascade : les enfants directs entrent l'un après l'autre
   data-curseur="Texte"   étiquette du curseur au survol (le texte vient de l'attribut)
   data-sans-mouvement    zone que le moteur n'anime jamais ; data-sans-aimant : bouton non aimanté
   data-entete-fixe       sur n'importe quel élément : l'en tête ne se replie pas sur cette page ; data-lenis-prevent : zone à défilement propre

   Jamais animés ici : la section .ouverture de l'accueil, [data-plaque], [data-chaine3d], les canvas .polymere
   Aucun texte visible n'est écrit ici, hormis les chiffres des compteurs */
(function () {
  'use strict';

  /* 0. Contrat public */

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

  /* 1. Contexte, courbes, outils */

  M.actif = true;
  var SplitText = window.SplitText;
  var avecDecode = !!window.ScrambleTextPlugin;
  var avecTrace = !!window.DrawSVGPlugin;
  var survolFin = !!(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);
  var avecVT = 'CSSViewTransitionRule' in window;
  var rideauForce = false;
  try { rideauForce = window.sessionStorage.getItem('synboli-transition') === 'rideau'; } catch (err) { rideauForce = false; }

  gsap.registerPlugin(ST);
  [SplitText, window.ScrambleTextPlugin, window.DrawSVGPlugin, window.CustomEase].forEach(function (p) { if (p) gsap.registerPlugin(p); });
  var courbe = window.CustomEase ? window.CustomEase.create('synboliSortie', '.16,1,.3,1') : 'expo.out';
  var courbeDouble = window.CustomEase ? window.CustomEase.create('synboliDouble', '.7,0,.2,1') : 'power3.inOut';

  /* Zones que le moteur n'anime jamais, et zones d'interface qui ont leur propre chorégraphie */
  var PROTEGE = '.ouverture, [data-plaque], [data-chaine3d], .polymere, [data-sans-mouvement]';
  var INTERFACE = '.entete, .menu-mobile, dialog, .prechargeur, .rideau, .curseur, .defi, [data-defi]';
  var HORS = PROTEGE + ', ' + INTERFACE;
  var COLLE = '.boucle__visuel, .sommaire, .avec-aside__aside, .tec-sommaire, .tec-espace__visuel, .tec-questions__tete, .tirage__scene, .defi-fiche, [data-colle]';
  var SENSIBLE = '[data-plaque], [data-chaine3d], .polymere, canvas, ' + COLLE;
  var HEROS = [
    { racine: '.ouverture-page', pieces: ':scope > .trame, .fil, .ouverture-page__texte > *, .ouverture-page__aside, .ouverture-page__pied' },
    { racine: '.erreur', pieces: ':scope > .trame, .erreur__texte > *, .err-visuel' },
    { racine: '.defi-ouverture', pieces: '.defi-ariane, h1, .defi-chapo, .defi-reperes' }
  ];
  var SEL_HEROS = HEROS.map(function (h) { return h.racine; }).join(', ');
  var SEL_TITRES = '.titre-page, .titre-section, .bandeau__titre, .appel__titre, [data-split]';
  var SEL_TEXTES = '.surtitre, .chapo, .entete-section__texte > *, .legende, .pied__marque, .pied__contact > *, .pied__soutiens > .pied__titre, .pied__bas';
  var SEL_CASCADES = '.liste-reperes, .liste-coches, .liste-filets, .specs, .postes, .pastilles, .faits, .etapes, .pied__logos, .pied__nav, [data-cascade]';
  var SEL_DECODE = '.legende__num, .carte__num, .specs__titre > *, [data-decode]';
  /* compteurs : l'attribut, et les deux décomptes réels du premier écran des pages industrie (applications, familles de polymères) */
  var SEL_COMPTEURS = '[data-compteur], .ind-compte';

  var racineCurseur = doc.querySelector('[data-curseur-racine]');
  var GLYPHES = (racineCurseur && racineCurseur.getAttribute('data-glyphes')) || 'upperCase';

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

  /* 2. Registre des apparitions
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

  /* 3. Familles animées */

  /* 3.1 Décodage mono : le vrai texte garde sa place (opacité nulle, toujours lu), un double aria-hidden joue par dessus */
  function doubler(el) {
    var texte = el.textContent;
    var reel = doc.createElement('span');
    var jeu = doc.createElement('span');
    reel.className = 'mv-reel';
    reel.textContent = texte;
    jeu.className = 'mv-jeu';
    jeu.setAttribute('aria-hidden', 'true');
    el.textContent = '';
    el.appendChild(reel);
    el.appendChild(jeu);
    el.classList.add('mv-double');
    var defait = false;
    return {
      jeu: jeu,
      defaire: function () {
        if (defait) return;
        defait = true;
        gsap.killTweensOf(jeu);
        el.classList.remove('mv-double');
        el.textContent = texte;
      }
    };
  }

  function decoderTexte(el, delai) {
    if (!avecDecode || el.classList.contains('mv-double') || !rendu(el)) return;
    var texte = el.textContent;
    if (!texte.trim() || texte.length > 64) return;
    var hauteurLigne = parseFloat(window.getComputedStyle(el).lineHeight) || 18;
    if (el.getBoundingClientRect().height > hauteurLigne * 1.9) return;
    var d = doubler(el);
    gsap.to(d.jeu, {
      duration: borne(.4 + texte.length * .028, .5, 1.15), delay: delai || 0, ease: 'none',
      scrambleText: { text: texte, chars: GLYPHES, speed: .55, tweenLength: false },
      onComplete: d.defaire
    });
    setTimeout(d.defaire, ((delai || 0) + 2.4) * 1000);
  }

  /* Décode un élément : lui même s'il ne contient que du texte, sinon ses morceaux de texte (les nœuds nus sont emballés une fois) */
  function decoder(el, delai) {
    if (!avecDecode || !el) return;
    var cibles = [];
    if (!el.children.length) cibles.push(el);
    else {
      Array.prototype.slice.call(el.childNodes).forEach(function (n) {
        if (n.nodeType === 3 && n.nodeValue.trim()) {
          var s = doc.createElement('span');
          s.className = 'mv-texte';
          el.replaceChild(s, n);
          s.appendChild(n);
          cibles.push(s);
        } else if (n.nodeType === 1 && !n.children.length && n.textContent.trim() && !n.closest('svg')) cibles.push(n);
      });
    }
    cibles.forEach(function (c, i) { decoderTexte(c, (delai || 0) + i * .1); });
  }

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
          tous('.surtitre, .legende__num, .carte__num, [data-decode]', el).forEach(function (t) { if (!t.closest(PROTEGE)) decoder(t, .15); });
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
          type: 'lines', mask: 'lines', linesClass: 'mv-ligne', autoSplit: true,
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

  function armerTitres(ctx) {
    tous(SEL_TITRES, ctx).forEach(function (el) {
      if (el.hasAttribute('data-sans-split') || el.closest(HORS) || el.closest(SEL_HEROS)) return;
      if (el.closest('.appel') && !rendu(el)) return;
      armerTitre(el, false);
    });
  }

  /* 3.4 Textes : surtitres (qui se décodent), chapos, légendes, blocs du pied */
  function armerTextes(ctx) {
    tous(SEL_TEXTES, ctx).forEach(function (el) {
      if (parElement.has(el) || el.closest(HORS) || el.closest(SEL_HEROS) || el.matches(SEL_TITRES)) return;
      if (el.hasAttribute('data-revele') || el.closest('[data-revele]') || el.querySelector('[data-revele], ' + SEL_TITRES)) return;
      if (el.closest(SEL_CASCADES) || sensibleRapide(el)) return;
      var mono = el.matches('.surtitre, .legende');
      gsap.set(el, { opacity: 0, y: mono ? 10 : 22 });
      inscrire(el, function (delai, fin) {
        monter([el], { delai: delai, y: mono ? 10 : 22, duree: mono ? .7 : .95, fin: fin });
        if (el.matches('.surtitre')) decoder(el, delai);
        else if (el.matches('.legende')) decoder(el.querySelector('.legende__num'), delai + .1);
      }, function () { relacher([el]); });
    });
  }
  function sensibleRapide(el) { return el.matches(SENSIBLE) || !!el.querySelector(SENSIBLE); }

  /* 3.5 Cascades : les enfants directs d'une liste, d'un tableau de spécifications, d'un groupe de cartes entrent l'un après l'autre */
  function armerCascade(conteneur, enfants) {
    if (parElement.has(conteneur) || !enfants.length || enfants.length > 30) return;
    if (enfants.some(function (e) { return parElement.has(e) || sensibleRapide(e); })) return;
    gsap.set(enfants, { opacity: 0, y: 20 });
    inscrire(conteneur, function (delai, fin) {
      var visibles = enfants.filter(rendu);
      var caches = enfants.filter(function (e) { return visibles.indexOf(e) < 0; });
      if (caches.length) relacher(caches);
      if (!visibles.length) { fin(); return; }
      monter(visibles, { delai: delai, y: 20, pas: borne(.5 / visibles.length, .035, .09), duree: .85, fin: fin });
    }, function () { relacher(enfants); });
  }

  function armerCascades(ctx) {
    tous(SEL_CASCADES, ctx).forEach(function (el) {
      if (el.closest(HORS) || el.closest(SEL_HEROS) || el.hasAttribute('data-revele') || el.closest('[data-revele]')) return;
      if (el.parentElement && el.parentElement.closest(SEL_CASCADES)) return;
      if (el.closest('.appel') && !rendu(el)) return;
      var enfants = Array.prototype.slice.call(el.children).filter(function (e) { return !e.hasAttribute('data-revele') && !e.querySelector('[data-revele]'); });
      armerCascade(el, enfants);
    });
    /* groupes de cartes sœurs */
    var parents = [];
    tous('.carte', ctx).forEach(function (c) {
      if (c.hasAttribute('data-revele') || c.closest('[data-revele]') || c.closest(HORS) || c.closest(SEL_HEROS) || c.closest(SEL_CASCADES)) return;
      if (c.parentElement && parents.indexOf(c.parentElement) < 0) parents.push(c.parentElement);
    });
    parents.forEach(function (p) {
      var cartes = Array.prototype.slice.call(p.children).filter(function (e) { return e.classList.contains('carte'); });
      if (cartes.length > 1) armerCascade(p, cartes);
    });
  }

  /* 3.6 Filets de section tracés de gauche à droite (pseudo éléments pilotés par la classe est-trace), filets hr */
  function armerFilets(ctx) {
    tous('.section--filet, .appel', ctx).forEach(function (el) {
      if (el.closest(HORS) || el.classList.contains('est-trace')) return;
      if (!rendu(el)) { el.classList.add('est-trace'); return; }
      var cible = el;
      /* la section peut déjà porter un item (data-revele) : le filet se pose alors sur un témoin sans effet visuel */
      if (parElement.has(el)) { el.classList.add('est-trace'); return; }
      inscrire(cible, function (delai, fin) {
        setTimeout(function () { el.classList.add('est-trace'); fin(); }, delai * 1000);
      }, function () { el.classList.add('est-trace'); });
    });
    tous('hr.filet', ctx).forEach(function (el) {
      if (el.closest(HORS) || el.closest('[data-revele]') || el.hasAttribute('data-revele')) return;
      gsap.set(el, { scaleX: 0, transformOrigin: '0 50%' });
      inscrire(el, function (delai, fin) {
        gsap.to(el, { scaleX: 1, duration: 1.4, delay: delai, ease: courbeDouble, clearProps: 'transform,transformOrigin', onComplete: fin });
      }, function () { gsap.killTweensOf(el); gsap.set(el, { clearProps: 'transform,transformOrigin' }); });
    });
  }

  /* 3.7 Petits textes mono qui se décodent sans être masqués : numéros de figure, de carte, lignes d'en tête de fiche */
  function armerDecodages(ctx) {
    if (!avecDecode) return;
    tous(SEL_DECODE, ctx).forEach(function (el) {
      if (parElement.has(el) || el.closest(HORS) || el.closest(SEL_HEROS) || el.closest('[data-revele]')) return;
      var legende = el.closest('.legende');
      if (legende && parElement.has(legende)) return;   /* la légende décode déjà son numéro en entrant */
      inscrire(el, function (delai, fin) { decoder(el, delai + .1); fin(); }, function () { /* rien n'est masqué */ });
    });
  }

  /* 3.8 Compteurs : seulement de vrais nombres écrits dans le HTML ; le double part de zéro, le vrai texte reste lu */
  function formater(valeur, modele) {
    var chiffres = modele.replace(/\D/g, '').length;
    var texte = String(Math.round(valeur));
    while (texte.length < chiffres) texte = '0' + texte;
    var sortie = '';
    var k = texte.length - 1;
    for (var i = modele.length - 1; i >= 0; i--) {
      if (/\d/.test(modele.charAt(i))) { sortie = texte.charAt(k) + sortie; k -= 1; }
      else sortie = modele.charAt(i) + sortie;
    }
    return sortie;
  }

  function armerCompteurs(ctx) {
    tous(SEL_COMPTEURS, ctx).forEach(function (el) {
      if (parElement.has(el) || el.closest(HORS) || el.children.length || el.hasAttribute('data-sans-mouvement')) return;
      var texte = el.textContent;
      if (!/\d/.test(texte)) return;
      /* milliers séparés par une virgule en anglais, par une espace insécable en français */
      var morceaux = texte.split(/(\d(?:[\d,]|\u00a0(?=\d{3}))*)/);
      var cibles = morceaux.map(function (m, i) { return i % 2 ? parseInt(m.replace(/[,\u00a0]/g, ''), 10) || 0 : 0; });
      var d = doubler(el);
      var ecrire = function (p) {
        d.jeu.textContent = morceaux.map(function (m, i) { return i % 2 ? formater(cibles[i] * p, m) : m; }).join('');
      };
      ecrire(0);
      var tween = null;
      inscrire(el, function (delai, fin) {
        var avance = { p: 0 };
        var grand = Math.max.apply(null, cibles) > 999;
        tween = gsap.to(avance, {
          p: 1, duration: grand ? 2.2 : 1.5, delay: delai + .1, ease: 'power3.out',
          onUpdate: function () { ecrire(avance.p); },
          onComplete: function () { d.defaire(); fin(); }
        });
      }, function () { if (tween) tween.kill(); d.defaire(); });
    });
  }

  /* 3.9 Parallaxe verticale légère, portée par ScrollTrigger (donc par le défilement doux) */
  function armerParallaxes(ctx) {
    tous('[data-parallaxe]', ctx).forEach(function (el) {
      if (el.__mvParallaxe || el.closest(HORS) || sensibleRapide(el)) return;
      var force = parseFloat(el.getAttribute('data-parallaxe'));
      if (!isFinite(force) || !force) force = .12;
      force = borne(force, -.6, .6);
      el.__mvParallaxe = true;
      gsap.fromTo(el, { y: function () { return force * window.innerHeight * .5; } }, {
        y: function () { return -force * window.innerHeight * .5; }, ease: 'none',
        scrollTrigger: { trigger: el.parentElement || el, start: 'top bottom', end: 'bottom top', scrub: true, invalidateOnRefresh: true }
      });
    });
  }

  /* 3.10 Chaîne de l'appel final : la liaison se trace, les maillons se posent l'un après l'autre, le maillon carmin en dernier */
  function armerChaine() {
    var svg = doc.querySelector('.appel__chaine');
    if (!svg || parElement.has(svg) || !rendu(svg)) return;
    var liaisons = tous('.liaison', svg);
    var retenus = tous('.maillon--retenu', svg);
    var maillons = tous('.maillon', svg).filter(function (m) { return retenus.indexOf(m) < 0; });
    if (!maillons.length) return;
    gsap.set(maillons.concat(retenus), { scale: 0, transformOrigin: '50% 50%' });
    if (avecTrace) gsap.set(liaisons, { drawSVG: '0%' }); else gsap.set(liaisons, { opacity: 0 });
    var tl = null;
    var nettoyer = function () {
      gsap.set(maillons.concat(retenus), { clearProps: 'transform,transformOrigin' });
      gsap.set(liaisons, { clearProps: 'strokeDasharray,strokeDashoffset,opacity' });
    };
    inscrire(svg, function (delai, fin) {
      tl = gsap.timeline({ delay: delai + .15, onComplete: function () { nettoyer(); fin(); } });
      if (avecTrace) tl.to(liaisons, { drawSVG: '100%', duration: 1.5, ease: courbeDouble }, 0);
      else tl.to(liaisons, { opacity: 1, duration: .8 }, 0);
      tl.to(maillons, { scale: 1, duration: .7, ease: 'back.out(2.2)', stagger: .085 }, .1);
      tl.to(retenus, { scale: 1, duration: .9, ease: 'back.out(3)' }, .1 + maillons.length * .085 + .12);
    }, function () { if (tl) tl.kill(); gsap.killTweensOf(maillons.concat(retenus, liaisons)); nettoyer(); });
  }

  function armerTout(ctx) {
    armerBlocs(ctx);
    armerTitres(ctx);
    armerTextes(ctx);
    armerCascades(ctx);
    armerFilets(ctx);
    armerDecodages(ctx);
    armerCompteurs(ctx);
    armerParallaxes(ctx);
    if (!ctx) armerChaine();
  }

  /* 4. Premier écran des pages intérieures : une seule séquence, jouée quand le préchargeur ou le rideau a fini
     trame, fil d'Ariane, surtitre décodé, titre ligne par ligne, chapo, boutons, visuel ou repères, pied de l'ouverture */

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
    if (enfants.some(sensibleRapide)) return null;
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
      if (el.classList.contains('trame')) {
        gsap.set(el, { opacity: 0 });
        tl.to(el, { opacity: 1, duration: 1.8, ease: 'power1.out' }, 0);
        nettoyages.push(function () { gsap.set(el, { clearProps: 'opacity' }); });
        return;
      }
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
        tl.add(function () { decoder(el, 0); }, t);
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

  /* 5. Défilement doux, ancres internes, verrous */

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

  /* 6. Préchargeur, rideau, transitions de page */

  function precharger(fin) {
    var boite = doc.querySelector('[data-prechargeur]');
    if (!boite) { racine.classList.remove('prechargement'); fin(); return; }
    var compte = boite.querySelector('[data-prechargeur-compte]');
    var filet = boite.querySelector('[data-prechargeur-filet]');
    var scene = boite.querySelector('.prechargeur__scene');
    var mesure = boite.querySelector('.prechargeur__mesure');
    var svg = boite.querySelector('svg');
    var source = doc.getElementById('logo-marque');
    var trace = null;
    var plein = null;
    if (svg && source && source.getAttribute('d')) {
      var NS = 'http://www.w3.org/2000/svg';
      plein = doc.createElementNS(NS, 'path');
      plein.setAttribute('class', 'prechargeur__plein');
      plein.setAttribute('d', source.getAttribute('d'));
      trace = doc.createElementNS(NS, 'path');
      trace.setAttribute('class', 'prechargeur__trace');
      trace.setAttribute('d', source.getAttribute('d'));
      svg.appendChild(plein);
      svg.appendChild(trace);
      if (avecTrace) gsap.set(trace, { drawSVG: '0% 0%' }); else gsap.set(trace, { opacity: 0 });
    }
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
       pour rester autour de 1,5 s du premier rendu à la fin du lever */
    var dejaVu = 0;
    try {
      var peint = window.performance.getEntriesByType('paint')[0];
      if (peint) dejaVu = borne((window.performance.now() - peint.startTime) / 1000, 0, 2);
    } catch (err) { dejaVu = 0; }
    var MINI = Math.max(.3, .52 - dejaVu);
    var MAXI = Math.max(.42, .7 - dejaVu);
    var debut = window.performance.now();
    var avance = 0;
    var leve = false;
    var bloquerTactile = function (e) { if (e.cancelable) e.preventDefault(); };
    window.addEventListener('touchmove', bloquerTactile, { passive: false });
    verrouiller('prechargeur', true);

    var rendre = function (v) {
      if (compte) compte.textContent = ('00' + Math.round(v * 100)).slice(-3);
      if (filet) gsap.set(filet, { scaleX: v });
      if (trace && avecTrace) gsap.set(trace, { drawSVG: '0% ' + (v * 100) + '%' });
    };
    var retirer = function () {
      racine.classList.remove('prechargement');
      gsap.set([boite, scene, mesure], { clearProps: 'all' });
    };
    var lever = function () {
      if (leve) return;
      leve = true;
      gsap.ticker.remove(tic);
      window.clearTimeout(garde);
      rendre(1);
      window.removeEventListener('touchmove', bloquerTactile);
      var tl = gsap.timeline({ onComplete: retirer });
      if (plein) tl.to(plein, { opacity: 1, duration: .2, ease: 'power1.out' }, 0);
      tl.fromTo(boite, { clipPath: 'inset(0% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 100% 0%)', duration: .62, ease: courbeDouble }, .08);
      tl.to(scene, { y: -window.innerHeight * .16, opacity: 0, duration: .5, ease: 'power2.in' }, .08);
      tl.to(mesure, { opacity: 0, duration: .22, ease: 'none' }, .06);
      tl.add(function () { verrouiller('prechargeur', false); fin(); }, .3);
      window.setTimeout(function () { verrouiller('prechargeur', false); fin(); retirer(); }, 1400);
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
    var garde = window.setTimeout(lever, 1500);
    gsap.ticker.add(tic);
  }

  function leverRideau(fin) {
    var r = doc.querySelector('[data-rideau]');
    var nettoyer = function () {
      racine.classList.remove('rideau-entree');
      if (r) { r.classList.remove('est-actif'); gsap.set(r, { clearProps: 'all' }); }
    };
    if (!r) { nettoyer(); fin(); return; }
    gsap.fromTo(r, { clipPath: 'inset(0% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 100% 0%)', duration: .7, delay: .06, ease: courbeDouble, onComplete: nettoyer });
    gsap.delayedCall(.26, fin);
    window.setTimeout(function () { fin(); nettoyer(); }, 1600);
  }

  /* Repli sans View Transitions entre documents : le rideau monte (450 ms), la page suivante le lève à son arrivée */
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
    if (avecVT && !rideauForce) return;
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
      e.preventDefault();
      enRoute = true;
      verrouiller('sortie', true);
      try { window.sessionStorage.setItem('synboli-rideau', '1'); } catch (err) { /* rien */ }
      var parti = false;
      var aller = function () { if (parti) return; parti = true; window.location.href = url.href; };
      if (!r) { aller(); return; }
      r.classList.add('est-actif');
      gsap.fromTo(r, { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: .45, ease: courbeDouble, onComplete: aller });
      window.setTimeout(aller, 700);
      window.setTimeout(function () { if (doc.visibilityState === 'visible') retablir(); }, 5000);
    });
  }

  /* 7. En tête qui se replie, progression de lecture, pastille */

  function armerEntete() {
    var entete = doc.querySelector('[data-entete]');
    var barre = doc.querySelector('[data-progression]');
    var fixe = !!doc.querySelector('.tec-sommaire, .tec-espace__visuel, [data-entete-fixe]');
    var poserBarre = barre && !doc.querySelector('[data-tec-progression]') ? gsap.quickSetter(barre, 'scaleX') : null;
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
      if (poserBarre) poserBarre(borne(y / limite, 0, 1));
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

  /* 8. Pointeur fin : boutons aimantés, curseur réticule */

  function armerAimants(ctx) {
    if (!survolFin) return;
    tous('.bouton, .burger, .fenetre__fermer', ctx).forEach(function (el) {
      if (el.__mvAimant || el.classList.contains('bouton--bloc') || el.hasAttribute('data-sans-aimant') || el.closest('[data-sans-mouvement]')) return;
      el.__mvAimant = true;
      var versX = gsap.quickTo(el, 'x', { duration: .5, ease: 'power3.out' });
      var versY = gsap.quickTo(el, 'y', { duration: .5, ease: 'power3.out' });
      var centre = null;
      el.addEventListener('pointerenter', function (e) {
        if (e.pointerType && e.pointerType !== 'mouse') return;
        var r = el.getBoundingClientRect();
        centre = { x: r.left + r.width / 2 - (gsap.getProperty(el, 'x') || 0), y: r.top + r.height / 2 - (gsap.getProperty(el, 'y') || 0), l: r.width, h: r.height };
      });
      el.addEventListener('pointermove', function (e) {
        if (!centre) return;
        versX(borne((e.clientX - centre.x) * .24, -centre.l * .14, centre.l * .14));
        versY(borne((e.clientY - centre.y) * .34, -centre.h * .2, centre.h * .2));
      });
      el.addEventListener('pointerleave', function () { centre = null; versX(0); versY(0); });
    });
  }

  function armerCurseur() {
    if (!survolFin || !racineCurseur) return;
    var etiquette = doc.querySelector('[data-curseur-etiquette]');
    var versX = gsap.quickTo(racineCurseur, 'x', { duration: .28, ease: 'power3.out' });
    var versY = gsap.quickTo(racineCurseur, 'y', { duration: .28, ease: 'power3.out' });
    var suiteX = etiquette ? gsap.quickTo(etiquette, 'x', { duration: .5, ease: 'power3.out' }) : null;
    var suiteY = etiquette ? gsap.quickTo(etiquette, 'y', { duration: .5, ease: 'power3.out' }) : null;
    var vu = false;
    var classes = function (lien, marque, discret) {
      racineCurseur.classList.toggle('est-lien', lien && !marque);
      racineCurseur.classList.toggle('est-etiquete', marque);
      racineCurseur.classList.toggle('est-discret', discret);
      if (etiquette) etiquette.classList.toggle('est-visible', marque && !discret);
    };
    var regler = function (cible) {
      if (!cible || !cible.closest) return;
      var discret = !!cible.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"], iframe, dialog');
      var marque = cible.closest('[data-curseur]:not([data-curseur=""])');
      var lien = !!cible.closest('a[href], button, summary, label, [role="button"], [role="tab"]');
      if (marque && etiquette) etiquette.textContent = marque.getAttribute('data-curseur');
      classes(lien, !!marque, discret);
    };
    racine.classList.add('curseur-actif');
    window.addEventListener('pointermove', function (e) {
      if (e.pointerType && e.pointerType !== 'mouse') return;
      if (!vu) {
        vu = true;
        gsap.set(racineCurseur, { x: e.clientX, y: e.clientY });
        if (etiquette) gsap.set(etiquette, { x: e.clientX, y: e.clientY });
        racineCurseur.classList.add('est-visible');
        regler(e.target);
      }
      versX(e.clientX); versY(e.clientY);
      if (suiteX) { suiteX(e.clientX); suiteY(e.clientY); }
    }, { passive: true });
    doc.addEventListener('pointerover', function (e) { if (!e.pointerType || e.pointerType === 'mouse') regler(e.target); }, { passive: true });
    doc.addEventListener('pointerdown', function () { racineCurseur.classList.add('est-appuye'); }, { passive: true });
    doc.addEventListener('pointerup', function () { racineCurseur.classList.remove('est-appuye'); }, { passive: true });
    racine.addEventListener('pointerleave', function () { racineCurseur.classList.remove('est-visible'); if (etiquette) etiquette.classList.remove('est-visible'); vu = false; });
    doc.addEventListener('synboli:fenetre', function (e) { if (e.detail && e.detail.ouvert) classes(false, false, true); });
  }

  /* 9. Démarrage et filets de sécurité */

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
    try { armerTout(ctx || null); armerAimants(ctx || null); ST.refresh(); } catch (err) { /* le contenu reste à son état final */ }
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
    armerAimants(null);
    armerCurseur();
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
