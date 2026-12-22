/* Synboli, script commun (chargé par le pied de chaque page, avec defer)

   1. Outils
   2. En tête : filet et fond translucide dès qu'on défile
   3. Panneaux de navigation Offers et Applications (boutons data-mega)
   4. Menu mobile plein écran (bouton data-burger)
   5. Fenêtre « Demonstration mockup » et pastille « Mockup »
   6. Apparitions au défilement (data-revele), quand le moteur de mouvement ne s'en charge pas
   7. Sommaire de page (nav data-sommaire) : aria-current sur la partie lue
   8. Interface publique : window.Synboli et évènement « synboli:pret »

   Aucun texte visible n'est écrit ici : tout est dans le HTML des fragments
   Avec ?capture=1 (classe .capture sur <html>) ou si l'on réduit les animations, tout est à l'état final

   Version 2 : motion.js (chargé juste après) anime le site avec GSAP et Lenis quand <html> porte .mouvement
   Ce script reste autonome : sans GSAP, il retire .mouvement et le site retrouve les transitions CSS de la version 1
   Il prévient motion.js par trois évènements sur document : synboli:mega, synboli:menu, synboli:fenetre (detail.ouvert)
*/
(function () {
  'use strict';

  /* 1. Outils */

  var doc = document;
  var racine = doc.documentElement;
  var corps = doc.body;
  var capture = racine.classList.contains('capture');
  var reduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var survolFin = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
  /* Le moteur de mouvement prend la main si le script en ligne de l'en tête a posé .mouvement et si GSAP est chargé */
  var moteur = racine.classList.contains('mouvement') && !!window.gsap;
  if (!moteur) racine.classList.remove('mouvement', 'prechargement', 'rideau-entree');
  var SELECTEUR_FOCUS = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  /* Éléments qui peuvent recevoir le focus et qui sont visibles */
  function focusables(conteneur) {
    return Array.prototype.filter.call(conteneur.querySelectorAll(SELECTEUR_FOCUS), function (el) {
      return el.getClientRects().length > 0;
    });
  }

  /* Garde le focus dans une liste d'éléments quand on appuie sur Tab */
  function pieger(evenement, elements) {
    if (!elements.length) return;
    var premier = elements[0];
    var dernier = elements[elements.length - 1];
    if (evenement.shiftKey && doc.activeElement === premier) { evenement.preventDefault(); dernier.focus(); }
    else if (!evenement.shiftKey && doc.activeElement === dernier) { evenement.preventDefault(); premier.focus(); }
  }

  /* Prévient motion.js : il arrête le défilement doux et garde l'en tête affiché tant qu'un panneau est ouvert */
  function annoncer(nom, ouvert) {
    doc.dispatchEvent(new CustomEvent('synboli:' + nom, { detail: { ouvert: ouvert } }));
  }

  /* En capture, toutes les images se chargent tout de suite */
  if (capture) {
    doc.querySelectorAll('img[loading="lazy"]').forEach(function (img) { img.loading = 'eager'; });
  }

  /* 2. En tête */

  var entete = doc.querySelector('[data-entete]');
  var attenteDefilement = false;
  function etatEntete() {
    attenteDefilement = false;
    if (entete) entete.classList.toggle('est-defile', window.scrollY > 8);
  }
  window.addEventListener('scroll', function () {
    if (!attenteDefilement) { attenteDefilement = true; requestAnimationFrame(etatEntete); }
  }, { passive: true });
  etatEntete();

  /* 3. Panneaux de navigation (Offers, Applications) : clic, survol avec un court délai, Échap, clic ou focus hors du panneau
     Chaque bouton data-mega ouvre le panneau nommé par son aria-controls ; un seul panneau est ouvert à la fois */

  var megas = Array.prototype.map.call(doc.querySelectorAll('[data-mega]'), function (bouton) {
    return { bouton: bouton, panneau: doc.getElementById(bouton.getAttribute('aria-controls')), zone: bouton.parentNode, minuterie: null, attente: null };
  }).filter(function (m) { return m.panneau; });

  function megaCourant() {
    for (var k = 0; k < megas.length; k++) if (megas[k].bouton.getAttribute('aria-expanded') === 'true') return megas[k];
    return null;
  }
  function megaOuvert() { return !!megaCourant(); }
  function replierMega(m, tout) {
    m.bouton.setAttribute('aria-expanded', 'false');
    m.panneau.classList.remove('est-ouvert');
    clearTimeout(m.minuterie);
    clearTimeout(m.attente);
    if (tout) m.panneau.hidden = true;
    else m.minuterie = setTimeout(function () { m.panneau.hidden = true; }, reduit ? 0 : 340);
  }
  function ouvrirMega(m) {
    var autre = megaCourant();
    if (autre === m) return;
    megas.forEach(function (x) { clearTimeout(x.attente); });
    if (autre) replierMega(autre, true);
    clearTimeout(m.minuterie);
    m.panneau.hidden = false;
    m.bouton.setAttribute('aria-expanded', 'true');
    entete.classList.add('mega-ouvert');
    requestAnimationFrame(function () { requestAnimationFrame(function () {
      if (m.bouton.getAttribute('aria-expanded') === 'true') m.panneau.classList.add('est-ouvert');
    }); });
    if (!autre) annoncer('mega', true);
  }
  function fermerMega(rendreFocus) {
    var m = megaCourant();
    if (!m) return;
    replierMega(m, false);
    entete.classList.remove('mega-ouvert');
    if (rendreFocus) m.bouton.focus();
    annoncer('mega', false);
  }

  if (megas.length && entete) {
    megas.forEach(function (m) {
      m.bouton.addEventListener('click', function () {
        if (megaCourant() === m) fermerMega(); else ouvrirMega(m);
      });
      if (survolFin) {
        m.zone.addEventListener('mouseenter', function () {
          clearTimeout(m.minuterie);
          if (megaCourant() !== m) m.attente = setTimeout(function () { ouvrirMega(m); }, megaOuvert() ? 60 : 140);
        });
        m.zone.addEventListener('mouseleave', function () {
          clearTimeout(m.attente);
          if (megaCourant() === m) m.minuterie = setTimeout(function () { if (megaCourant() === m) fermerMega(); }, 240);
        });
      }
      m.zone.addEventListener('focusout', function (e) {
        if (megaCourant() === m && e.relatedTarget && !m.zone.contains(e.relatedTarget)) fermerMega();
      });
    });
    doc.addEventListener('click', function (e) {
      var m = megaCourant();
      if (m && !m.zone.contains(e.target)) fermerMega();
    });
    /* la molette referme le panneau : on ne reste jamais bloqué au dessus de la page */
    window.addEventListener('wheel', function (e) {
      if (megaOuvert() && Math.abs(e.deltaY) > 4) fermerMega();
    }, { passive: true });
  }

  /* 4. Menu mobile : focus piégé entre le bouton et le menu, Échap ferme et rend le focus au bouton */

  var burger = doc.querySelector('[data-burger]');
  var menuMobile = doc.querySelector('[data-menu-mobile]');
  var minuterieMenu = null;

  function menuOuvert() { return burger && burger.getAttribute('aria-expanded') === 'true'; }
  function ouvrirMenu() {
    clearTimeout(minuterieMenu);
    menuMobile.hidden = false;
    burger.setAttribute('aria-expanded', 'true');
    corps.classList.add('menu-ouvert', 'sans-defilement');
    requestAnimationFrame(function () { requestAnimationFrame(function () { menuMobile.classList.add('est-ouvert'); }); });
    var premier = menuMobile.querySelector('a[href]');
    if (premier) setTimeout(function () { premier.focus({ preventScroll: true }); }, 60);
    annoncer('menu', true);
  }
  function fermerMenu(rendreFocus) {
    if (!menuOuvert()) return;
    burger.setAttribute('aria-expanded', 'false');
    menuMobile.classList.remove('est-ouvert');
    corps.classList.remove('menu-ouvert', 'sans-defilement');
    minuterieMenu = setTimeout(function () { menuMobile.hidden = true; }, reduit ? 0 : 440);
    if (rendreFocus) burger.focus();
    annoncer('menu', false);
  }

  if (burger && menuMobile) {
    burger.addEventListener('click', function () {
      if (menuOuvert()) fermerMenu(); else ouvrirMenu();
    });
    menuMobile.addEventListener('click', function (e) {
      if (e.target.closest('a[href]')) fermerMenu();
    });
    window.addEventListener('resize', function () {
      if (menuOuvert() && window.innerWidth >= 1080) fermerMenu();
    });
  }

  doc.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (menuOuvert()) { fermerMenu(true); return; }
      if (megaOuvert()) { fermerMega(true); }
      return;
    }
    if (e.key === 'Tab' && menuOuvert()) {
      pieger(e, [burger].concat(focusables(menuMobile)));
    }
  });

  /* 5. Fenêtre « Demonstration mockup » : ouverte à la première visite de la session, rouverte par la pastille
     Le dialogue natif gère le focus piégé et la touche Échap ; on rend le focus à l'élément d'origine
     Avec le moteur de mouvement, elle attend la fin du préchargeur (évènement motion:pret) : préchargeur d'abord, fenêtre ensuite */

  var fenetre = doc.querySelector('[data-maquette]');
  var pastille = doc.querySelector('[data-maquette-pastille]');
  var CLE_MAQUETTE = 'synboli-maquette-vue';
  var retourFocus = null;

  function ouvrirFenetre() {
    if (!fenetre || fenetre.open) return;
    retourFocus = doc.activeElement;
    fenetre.showModal();
    var bouton = fenetre.querySelector('.bouton[data-fermer]');
    if (bouton) bouton.focus();
    annoncer('fenetre', true);
  }
  function fermerFenetre() {
    if (!fenetre || !fenetre.open) return;
    fenetre.close();
  }

  if (fenetre && pastille && !capture && typeof fenetre.showModal === 'function') {
    pastille.hidden = false;
    pastille.addEventListener('click', ouvrirFenetre);
    fenetre.addEventListener('click', function (e) {
      if (e.target === fenetre || e.target.closest('[data-fermer]')) fermerFenetre();
    });
    fenetre.addEventListener('close', function () {
      if (retourFocus && retourFocus.focus && retourFocus !== corps) retourFocus.focus({ preventScroll: true });
      annoncer('fenetre', false);
    });
    var dejaVue = false;
    try { dejaVue = sessionStorage.getItem(CLE_MAQUETTE) === '1'; } catch (err) { dejaVue = false; }
    if (!dejaVue) {
      var fenetrePrevue = false;
      var prevoirFenetre = function (delai) {
        if (fenetrePrevue) return;
        fenetrePrevue = true;
        setTimeout(ouvrirFenetre, delai);
      };
      if (moteur) {
        var avecPrechargeur = racine.classList.contains('prechargement');
        doc.addEventListener('motion:pret', function () { prevoirFenetre(avecPrechargeur ? 1500 : 900); }, { once: true });
        setTimeout(function () { prevoirFenetre(0); }, 7000);
      } else prevoirFenetre(700);
      try { sessionStorage.setItem(CLE_MAQUETTE, '1'); } catch (err) { /* stockage indisponible : la fenêtre s'ouvrira à chaque visite */ }
    }
  }

  /* 6. Apparitions au défilement : la classe est-visible est posée une fois, l'observateur se retire ensuite
     Avec le moteur de mouvement, c'est motion.js qui pose est-visible et anime les blocs
     secours() reprend la main si le moteur n'a pas démarré (appelé par le script en ligne de l'en tête, ou par motion.js en cas d'erreur) */

  var revelationsLancees = false;
  function reveler(tout) {
    if (revelationsLancees && !tout) return;
    revelationsLancees = true;
    var aReveler = doc.querySelectorAll('[data-revele]:not(.est-visible)');
    if (tout || capture || reduit || !('IntersectionObserver' in window)) {
      aReveler.forEach(function (el) { el.classList.add('est-visible'); });
      return;
    }
    var observateur = new IntersectionObserver(function (entrees) {
      entrees.forEach(function (entree) {
        if (entree.isIntersecting) {
          entree.target.classList.add('est-visible');
          observateur.unobserve(entree.target);
        }
      });
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0 });
    aReveler.forEach(function (el) { observateur.observe(el); });
  }
  function secours() {
    racine.classList.remove('mouvement', 'prechargement', 'rideau-entree');
    reveler(false);
  }
  if (!moteur) reveler(false);

  /* 7. Sommaire de page : le lien de la partie qui occupe le haut de l'écran reçoit aria-current="true"
     <nav class="sommaire" data-sommaire> ... <a href="#partie"> ; chaque cible est un id présent dans la page */

  doc.querySelectorAll('[data-sommaire]').forEach(function (sommaire) {
    var liens = Array.prototype.filter.call(sommaire.querySelectorAll('a[href^="#"]'), function (a) {
      return a.getAttribute('href').length > 1 && doc.getElementById(a.getAttribute('href').slice(1));
    });
    if (!liens.length) return;
    var cibles = liens.map(function (a) { return doc.getElementById(a.getAttribute('href').slice(1)); });
    var attente = false;
    var precedent = -1;
    function marquer() {
      attente = false;
      var seuil = window.innerHeight * .32;
      var actif = 0;
      cibles.forEach(function (cible, i) { if (cible.getBoundingClientRect().top <= seuil) actif = i; });
      if (actif === precedent) return;
      liens.forEach(function (a, i) {
        if (i === actif) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
      });
      precedent = actif;
      var courant = liens[actif];
      var liste = courant.closest('ol, ul');
      if (liste && liste.scrollWidth > liste.clientWidth) {
        liste.scrollTo({ left: courant.offsetLeft - 24, behavior: reduit ? 'auto' : 'smooth' });
      }
    }
    window.addEventListener('scroll', function () {
      if (!attente) { attente = true; requestAnimationFrame(marquer); }
    }, { passive: true });
    window.addEventListener('resize', marquer);
    marquer();
  });

  /* 8. Interface publique pour les scripts des pages */

  window.Synboli = {
    capture: capture,
    reduit: reduit,
    survolFin: survolFin,
    focusables: focusables,
    pieger: pieger,
    fermerMenu: fermerMenu,
    fermerMega: fermerMega,
    ouvrirFenetre: ouvrirFenetre,
    secours: secours
  };
  doc.dispatchEvent(new CustomEvent('synboli:pret'));
})();
