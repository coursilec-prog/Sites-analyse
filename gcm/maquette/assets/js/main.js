/* Groupe GCM, script commun

   1. Outils
   2. En tête : état au défilement, panneau des métiers, menu mobile
   3. Fenêtres
   4. Fenêtre « maquette » et pastille
   5. Apparitions au défilement
   6. Compteurs
   7. Vidéos d'ambiance
   8. Défileurs horizontaux

   Les scripts des pages trouvent ces outils dans window.GCM
*/
(function () {
  'use strict';

  /* 1. Outils */

  var doc = document;
  var racine = doc.documentElement;
  var corps = doc.body;
  var capture = racine.classList.contains('capture');
  var reduit = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var NBSP = ' ';

  function cree(balise, classe, texte) {
    var el = doc.createElement(balise);
    if (classe) el.className = classe;
    if (texte) el.textContent = texte;
    return el;
  }
  function icone(nom, classe) {
    return '<svg class="icone' + (classe ? ' ' + classe : '') + '" aria-hidden="true"><use href="#i-' + nom + '"/></svg>';
  }
  function nombre(n, decimales) {
    var d = decimales || 0;
    var s = Number(n).toFixed(d).split('.');
    s[0] = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
    return d ? s[0] + ',' + s[1] : s[0];
  }
  function euros(n) { return nombre(Math.round(n)) + NBSP + '€'; }
  function arrondiCommercial(n) {
    if (n < 2000) return Math.round(n / 50) * 50;
    if (n < 20000) return Math.round(n / 100) * 100;
    if (n < 200000) return Math.round(n / 500) * 500;
    return Math.round(n / 1000) * 1000;
  }

  if (capture) {
    doc.querySelectorAll('img[loading="lazy"]').forEach(function (img) { img.loading = 'eager'; });
  }

  if (corps.hasAttribute('data-intro') && !capture && !reduit) {
    racine.classList.add('intro');
    setTimeout(function () { racine.classList.remove('intro'); }, 2600);
  }

  /* 2. En tête */

  var entete = doc.querySelector('[data-entete]');
  var boutonMega = doc.querySelector('[data-mega]');
  var panneauMega = doc.querySelector('[data-mega-panneau]');
  var burger = doc.querySelector('[data-burger]');
  var menuMobile = doc.querySelector('[data-menu-mobile]');
  var dernierY = window.scrollY;

  function surDefilement() {
    if (!entete) return;
    var y = window.scrollY;
    entete.classList.toggle('est-defile', y > 24);
    if (!corps.classList.contains('menu-ouvert') && !entete.classList.contains('mega-ouvert')) {
      if (y > 420 && y > dernierY + 6) entete.classList.add('est-cache');
      else if (y < dernierY - 6 || y < 420) entete.classList.remove('est-cache');
    }
    dernierY = y;
  }
  window.addEventListener('scroll', surDefilement, { passive: true });
  surDefilement();

  var minuterieMega = null;
  function ouvrirMega() {
    if (!panneauMega) return;
    clearTimeout(minuterieMega);
    panneauMega.hidden = false;
    entete.classList.add('mega-ouvert');
    boutonMega.setAttribute('aria-expanded', 'true');
    requestAnimationFrame(function () { panneauMega.classList.add('est-ouvert'); });
  }
  function fermerMega(immediat) {
    if (!panneauMega || panneauMega.hidden) return;
    boutonMega.setAttribute('aria-expanded', 'false');
    panneauMega.classList.remove('est-ouvert');
    entete.classList.remove('mega-ouvert');
    minuterieMega = setTimeout(function () { panneauMega.hidden = true; }, immediat ? 0 : 280);
  }
  if (boutonMega && panneauMega) {
    boutonMega.addEventListener('click', function () {
      if (boutonMega.getAttribute('aria-expanded') === 'true') fermerMega(); else ouvrirMega();
    });
    var survol = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (survol) {
      var attente = null;
      boutonMega.addEventListener('mouseenter', function () { attente = setTimeout(ouvrirMega, 120); });
      boutonMega.addEventListener('mouseleave', function () { clearTimeout(attente); });
      entete.addEventListener('mouseleave', function () { minuterieMega = setTimeout(function () { fermerMega(); }, 260); });
      entete.addEventListener('mouseenter', function () { if (!panneauMega.hidden) clearTimeout(minuterieMega); });
    }
    doc.addEventListener('click', function (e) { if (!entete.contains(e.target)) fermerMega(); });
    panneauMega.addEventListener('focusout', function (e) {
      if (e.relatedTarget && !panneauMega.contains(e.relatedTarget) && e.relatedTarget !== boutonMega) fermerMega();
    });
  }

  function ouvrirMenu() {
    menuMobile.hidden = false;
    corps.classList.add('menu-ouvert', 'sans-defilement');
    burger.setAttribute('aria-expanded', 'true');
    burger.setAttribute('aria-label', 'Fermer le menu');
    entete.classList.remove('est-cache');
    requestAnimationFrame(function () { menuMobile.classList.add('est-ouvert'); });
  }
  function fermerMenu(rendreFocus) {
    menuMobile.classList.remove('est-ouvert');
    corps.classList.remove('menu-ouvert', 'sans-defilement');
    burger.setAttribute('aria-expanded', 'false');
    burger.setAttribute('aria-label', 'Ouvrir le menu');
    setTimeout(function () { menuMobile.hidden = true; }, 300);
    if (rendreFocus) burger.focus();
  }
  if (burger && menuMobile) {
    burger.addEventListener('click', function () {
      if (burger.getAttribute('aria-expanded') === 'true') fermerMenu(); else ouvrirMenu();
    });
    menuMobile.addEventListener('click', function (e) { if (e.target.closest('a')) fermerMenu(); });
    window.addEventListener('resize', function () { if (window.innerWidth > 1060 && !menuMobile.hidden) fermerMenu(); });
  }

  /* 3. Fenêtres */

  var fenetreOuverte = null;
  var retourFocus = null;

  function ouvrir(fenetre) {
    if (fenetreOuverte) fermer(fenetreOuverte, true);
    retourFocus = doc.activeElement;
    fenetre.setAttribute('data-ouvert', '');
    corps.classList.add('sans-defilement');
    fenetreOuverte = fenetre;
    var cible = fenetre.querySelector('[data-focus]') || fenetre.querySelector('button, a[href], input');
    if (cible) setTimeout(function () { cible.focus(); }, 30);
  }
  function fermer(fenetre, sansRetour) {
    fenetre.removeAttribute('data-ouvert');
    if (!corps.classList.contains('menu-ouvert')) corps.classList.remove('sans-defilement');
    fenetreOuverte = null;
    if (!sansRetour && retourFocus && retourFocus.focus) retourFocus.focus();
  }
  function fenetre(id, titre, contenu, classe) {
    var el = cree('div', 'fenetre' + (classe ? ' ' + classe : ''));
    el.id = id;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', id + '-titre');
    el.innerHTML = '<div class="fenetre__boite">' +
      '<button type="button" class="fenetre__fermer" data-fermer aria-label="Fermer la fenêtre"></button>' +
      '<h2 class="titre-l" id="' + id + '-titre">' + titre + '</h2>' + contenu + '</div>';
    el.addEventListener('click', function (e) {
      if (e.target === el || e.target.closest('[data-fermer]')) fermer(el);
    });
    corps.appendChild(el);
    return el;
  }

  doc.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (fenetreOuverte) return fermer(fenetreOuverte);
      if (corps.classList.contains('menu-ouvert')) return fermerMenu(true);
      if (panneauMega && !panneauMega.hidden) { fermerMega(); boutonMega.focus(); }
      return;
    }
    if (e.key !== 'Tab') return;
    var piege = fenetreOuverte || (corps.classList.contains('menu-ouvert') ? null : null);
    if (!piege) return;
    var focusables = piege.querySelectorAll('button, a[href], input, select, textarea');
    if (!focusables.length) return;
    var premier = focusables[0];
    var dernier = focusables[focusables.length - 1];
    if (e.shiftKey && doc.activeElement === premier) { e.preventDefault(); dernier.focus(); }
    else if (!e.shiftKey && doc.activeElement === dernier) { e.preventDefault(); premier.focus(); }
  });

  /* 4. Fenêtre « maquette » et pastille */

  var CLE_MAQUETTE = 'gcm-maquette-vue';
  var maquette = fenetre('maquette', 'Maquette de démonstration',
    '<div class="fenetre__texte">' +
      '<p>Ce site est une proposition de refonte conçue pour le Groupe GCM, avec son logo, ses couleurs et ses polices</p>' +
      '<p>Les textes, les photos et le film viennent du site actuel, les prix de l’estimateur forment une grille de démonstration à valider et les formulaires n’envoient aucune donnée</p>' +
    '</div>' +
    '<div class="boutons"><button type="button" class="bouton" data-fermer data-focus>Découvrir la maquette' + icone('fleche', 'icone--fleche') + '</button></div>' +
    '<p class="fenetre__signature">Maquette conçue par <strong>Levan Olhesashvili</strong></p>');
  var logoFenetre = cree('img', 'fenetre__logo');
  logoFenetre.src = 'assets/img/logo-gcm.svg';
  logoFenetre.alt = '';
  logoFenetre.width = 83;
  logoFenetre.height = 33;
  var boite = maquette.querySelector('.fenetre__boite');
  boite.insertBefore(logoFenetre, boite.querySelector('h2'));

  if (!capture) {
    var pastille = cree('button', 'pastille-maquette', 'Maquette');
    pastille.type = 'button';
    pastille.setAttribute('aria-label', 'Informations sur cette maquette');
    pastille.addEventListener('click', function () { ouvrir(maquette); });
    corps.appendChild(pastille);
    var dejaVue = false;
    try { dejaVue = sessionStorage.getItem(CLE_MAQUETTE) === '1'; } catch (e) {}
    if (!dejaVue) {
      setTimeout(function () { ouvrir(maquette); }, corps.hasAttribute('data-intro') ? 1400 : 500);
      try { sessionStorage.setItem(CLE_MAQUETTE, '1'); } catch (e) {}
    }
  }

  /* 5. Apparitions au défilement */

  var aReveler = doc.querySelectorAll('[data-revele], [data-image-revele]');
  if (capture || reduit || !('IntersectionObserver' in window)) {
    aReveler.forEach(function (el) { el.classList.add('est-visible'); });
  } else {
    var observateur = new IntersectionObserver(function (entrees) {
      entrees.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('est-visible'); observateur.unobserve(e.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: .08 });
    aReveler.forEach(function (el) { observateur.observe(el); });
  }

  /* 6. Compteurs : <span data-compteur="180">180</span>, la valeur finale reste écrite dans la page */

  var compteurs = doc.querySelectorAll('[data-compteur]');
  function compter(el) {
    var cible = parseFloat(el.getAttribute('data-compteur'));
    var depart = parseFloat(el.getAttribute('data-depart') || '0');
    var duree = 1600;
    var t0 = null;
    function pas(t) {
      if (!t0) t0 = t;
      var p = Math.min(1, (t - t0) / duree);
      var v = depart + (cible - depart) * (1 - Math.pow(1 - p, 3));
      el.textContent = nombre(Math.round(v));
      if (p < 1) requestAnimationFrame(pas);
    }
    requestAnimationFrame(pas);
  }
  if (compteurs.length && !capture && !reduit && 'IntersectionObserver' in window) {
    var obsCompteurs = new IntersectionObserver(function (entrees) {
      entrees.forEach(function (e) {
        if (e.isIntersecting) { compter(e.target); obsCompteurs.unobserve(e.target); }
      });
    }, { threshold: .6 });
    compteurs.forEach(function (el) {
      el.textContent = nombre(parseFloat(el.getAttribute('data-depart') || '0'));
      obsCompteurs.observe(el);
    });
  }

  /* 7. Vidéos d'ambiance : en pause hors de l'écran, à l'arrêt si l'on réduit les animations ou en capture */

  doc.querySelectorAll('video[data-ambiance]').forEach(function (video) {
    var bouton = video.closest('section') && video.closest('section').querySelector('[data-video-pause]');
    var economie = navigator.connection && navigator.connection.saveData;
    var arretVoulu = capture || reduit || economie;
    function etat(lecture) {
      if (!bouton) return;
      bouton.setAttribute('aria-pressed', lecture ? 'false' : 'true');
      bouton.setAttribute('aria-label', lecture ? 'Mettre la vidéo en pause' : 'Lire la vidéo');
      bouton.innerHTML = icone(lecture ? 'pause' : 'lecture');
    }
    if (arretVoulu) {
      video.removeAttribute('autoplay');
      video.pause();
      if (capture) video.preload = 'none';
      etat(false);
    } else {
      var promesse = video.play();
      if (promesse && promesse.catch) promesse.catch(function () { etat(false); });
      etat(true);
    }
    if (bouton) {
      bouton.addEventListener('click', function () {
        if (video.paused) { arretVoulu = false; video.play(); etat(true); }
        else { arretVoulu = true; video.pause(); etat(false); }
      });
    }
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entrees) {
        entrees.forEach(function (e) {
          if (arretVoulu) return;
          if (e.isIntersecting) video.play().catch(function () {});
          else video.pause();
        });
      }, { threshold: .05 }).observe(video);
    }
  });

  /* 8. Défileurs horizontaux : [data-defileur] et ses boutons [data-defileur-prec] [data-defileur-suiv] */

  doc.querySelectorAll('[data-defileur]').forEach(function (piste) {
    var bloc = piste.closest('[data-defileur-bloc]') || piste.parentNode;
    var prec = bloc.querySelector('[data-defileur-prec]');
    var suiv = bloc.querySelector('[data-defileur-suiv]');
    function pasDefilement() {
      var premier = piste.firstElementChild;
      return premier ? premier.getBoundingClientRect().width + parseFloat(getComputedStyle(piste).columnGap || 0) : piste.clientWidth * .8;
    }
    function maj() {
      var max = piste.scrollWidth - piste.clientWidth - 2;
      if (prec) prec.disabled = piste.scrollLeft <= 2;
      if (suiv) suiv.disabled = piste.scrollLeft >= max;
    }
    if (prec) prec.addEventListener('click', function () { piste.scrollBy({ left: -pasDefilement(), behavior: reduit ? 'auto' : 'smooth' }); });
    if (suiv) suiv.addEventListener('click', function () { piste.scrollBy({ left: pasDefilement(), behavior: reduit ? 'auto' : 'smooth' }); });
    piste.addEventListener('scroll', maj, { passive: true });
    window.addEventListener('resize', maj);
    maj();
    /* glisser à la souris */
    var appui = null;
    piste.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'mouse') return;
      appui = { x: e.clientX, gauche: piste.scrollLeft, bouge: false };
    });
    window.addEventListener('pointermove', function (e) {
      if (!appui) return;
      var dx = e.clientX - appui.x;
      if (Math.abs(dx) > 4) { appui.bouge = true; piste.classList.add('est-glisse'); }
      piste.scrollLeft = appui.gauche - dx;
    });
    window.addEventListener('pointerup', function () {
      if (!appui) return;
      var bouge = appui.bouge;
      appui = null;
      setTimeout(function () { piste.classList.remove('est-glisse'); }, 0);
      if (bouge) piste.addEventListener('click', function bloque(ev) { ev.preventDefault(); ev.stopPropagation(); piste.removeEventListener('click', bloque, true); }, true);
    });
  });

  window.GCM = {
    capture: capture,
    reduit: reduit,
    cree: cree,
    icone: icone,
    nombre: nombre,
    euros: euros,
    arrondiCommercial: arrondiCommercial,
    fenetre: fenetre,
    ouvrir: ouvrir,
    fermer: fermer
  };
  doc.dispatchEvent(new CustomEvent('gcm:pret'));
})();
