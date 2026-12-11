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

  /* Le body porte aussi data-entete (sur-image) : on vise bien la balise header */
  var entete = doc.querySelector('header[data-entete]');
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
      '<p>Les photos et le film viennent du site actuel, les textes reprennent les informations publiques du groupe et restent à relire, les prix de l’estimateur forment une grille de démonstration et les formulaires n’envoient aucune donnée</p>' +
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

  /* 9. Recherche rapide dans le site : bouton loupe, touche / ou Ctrl K */

  var INDEX = [
    { r: 'Outils', t: 'Estimer mon chantier', d: 'Fourchette de prix, durée, engins et démarches à partir de la carte du lieu', l: 'estimer.html', i: 'euro', m: 'estimateur estimation devis prix tarif cout chiffrage carte cadastre parcelle simulateur' },
    { r: 'Outils', t: 'Calculer mes matériaux recyclés', d: 'Volume, tonnage, semi remorques et CO2 évité pour votre grave ou votre sable recyclé', l: 'environnement.html#quantites', i: 'poids', m: 'calculateur quantite tonnes volume grave sable concasse granulats co2 semi' },
    { r: 'Outils', t: 'Calculer un terrassement ou une voirie', d: 'Volumes, tonnages, rotations de camions et coupe de chaussée dessinée', l: 'travaux-publics.html#calculateur', i: 'regle', m: 'calculateur volume deblai structure chaussee couche de forme grave enrobe epaisseur tonnes camions coupe' },
    { r: 'Outils', t: 'Mon bâtiment et l’amiante', d: 'Diagnostics et démarches obligatoires avant de démolir, avec un calendrier type', l: 'demolition.html#verificateur', i: 'alerte', m: 'amiante verificateur diagnostic reperage 1997 permis de demolir pemd dt dict plan de retrait calendrier obligations' },
    { r: 'Outils', t: 'Louer un engin', d: 'Pelles, chargeuses, compacteurs et tombereaux, avec ou sans conducteur', l: 'environnement.html#location', i: 'cle', m: 'location reservation pelle mecanique minipelle chargeuse compacteur tombereau engin materiel' },
    { r: 'Outils', t: 'Temps de route depuis Bouxwiller', d: 'Calculez le trajet de nos équipes jusqu’à votre chantier', l: 'index.html#zone', i: 'route', m: 'zone intervention secteur carte trajet distance alsace bas rhin moselle' },
    { r: 'Métiers', t: 'Terrassement', d: 'GCM TP, terrassements généraux, plateformes et fouilles guidés par GPS', l: 'travaux-publics.html#terrassement', i: 'pelle', m: 'terrassement deblai remblai plateforme fouille nivellement gps tp' },
    { r: 'Métiers', t: 'Voirie et réseaux divers', d: 'GCM TP, voiries, parkings, trottoirs, bordures et enrobés', l: 'travaux-publics.html#vrd', i: 'route', m: 'vrd voirie route enrobe bitume parking trottoir bordure amenagement' },
    { r: 'Métiers', t: 'Assainissement', d: 'GCM TP, réseaux d’eaux usées et pluviales, regards et branchements', l: 'travaux-publics.html#assainissement', i: 'tuyau', m: 'assainissement canalisation reseau eaux usees pluviales regard branchement tranchee' },
    { r: 'Métiers', t: 'Transport de matériaux', d: 'GCM TP, camions et semi remorques pour vos déblais et vos granulats', l: 'travaux-publics.html#transport', i: 'camion', m: 'transport camion semi benne evacuation livraison' },
    { r: 'Métiers', t: 'Désamiantage', d: 'GCM Démolition, retrait de l’amiante en zone confinée, Qualibat 1552', l: 'demolition.html#desamiantage', i: 'bouclier', m: 'amiante desamiantage retrait confinement plan de retrait ss3 encapsulage 1552' },
    { r: 'Métiers', t: 'Démolition', d: 'GCM Démolition, bâtiments industriels, militaires et résidentiels, Qualibat 1112', l: 'demolition.html#demolition', i: 'batiment', m: 'demolition batiment grande hauteur pelle cisaille immeuble hangar 1112' },
    { r: 'Métiers', t: 'Déconstruction et curage', d: 'GCM Démolition, tri des matériaux à la source avant démolition', l: 'demolition.html#deconstruction', i: 'calque', m: 'deconstruction curage tri selectif dechets pemd' },
    { r: 'Métiers', t: 'Dépollution des sols', d: 'GCM Démolition, terres polluées et remise en état des terrains', l: 'demolition.html#depollution', i: 'goutte', m: 'depollution sols pollues terres friche remise en etat' },
    { r: 'Métiers', t: 'Concassage et criblage', d: 'GCM Environnement, concasseurs mobiles sur la plateforme ou sur votre chantier', l: 'environnement.html#concassage', i: 'recyclage', m: 'concassage concasseur criblage crible mobile beton enrobe' },
    { r: 'Métiers', t: 'Catalogue des matériaux recyclés', d: 'GCM Environnement, graves, sables et concassés recyclés avec leurs usages', l: 'environnement.html#materiaux', i: 'calque', m: 'materiaux recycles catalogue grave 0/31,5 0/80 sable concasse 20/40 densite usages' },
    { r: 'Métiers', t: 'Les étapes d’une démolition', d: 'GCM Démolition, du diagnostic à la remise en état du terrain', l: 'demolition.html#etapes', i: 'calendrier', m: 'etapes deroulement diagnostic curage desamiantage demolition tri evacuation remise en etat' },
    { r: 'Métiers', t: 'Revalorisation des inertes', d: 'GCM Environnement, bétons, enrobés et gravats transformés en granulats', l: 'environnement.html#revalorisation', i: 'feuille', m: 'recyclage revalorisation inertes gravats beton economie circulaire dechets' },
    { r: 'Le groupe', t: 'Histoire et valeurs', d: 'Depuis 1994 à Bouxwiller, trois sociétés et un bureau d’études', l: 'groupe.html#histoire', i: 'horloge', m: 'histoire groupe georges metzger valeurs bouxwiller entreprise' },
    { r: 'Le groupe', t: 'Engagements et certifications', d: 'ISO 9001, 14001, 45001, 26000, MASE, Qualibat 1112 et 1552', l: 'groupe.html#engagements', i: 'coche', m: 'qse qualite securite environnement certification iso mase qualibat rse' },
    { r: 'Le groupe', t: 'Nos réalisations', d: 'Chantiers de travaux publics, de démolition et de recyclage', l: 'realisations.html', i: 'grille', m: 'realisations references chantiers projets photos' },
    { r: 'Le groupe', t: 'Démolition de l’ancien Simply Market à Schiltigheim', d: 'Le film du chantier de GCM Démolition', l: 'realisations.html#schiltigheim', i: 'lecture', m: 'schiltigheim simply market film video' },
    { r: 'Carrières', t: 'Conducteur d’engins guidage GPS', d: 'CDI à temps plein dans le Bas Rhin', l: 'recrutement.html#conducteur-engins', i: 'pelle', m: 'emploi offre recrutement conducteur engins pelle gps cdi' },
    { r: 'Carrières', t: 'Mécanicien engins de travaux publics', d: 'CDI à l’atelier et sur les chantiers', l: 'recrutement.html#mecanicien', i: 'cle', m: 'emploi offre recrutement mecanicien atelier maintenance cdi' },
    { r: 'Carrières', t: 'Opérateur de désamiantage', d: 'CDI, débutant accepté, formation SS3', l: 'recrutement.html#operateur-desamiantage', i: 'bouclier', m: 'emploi offre recrutement operateur desamiantage amiante ss3 urgent cdi' },
    { r: 'Carrières', t: 'Candidature spontanée', d: 'Envoyez nous votre profil, nous vous répondons', l: 'recrutement.html#candidature', i: 'utilisateur', m: 'emploi candidature spontanee cv postuler' },
    { r: 'Contact', t: 'Nous écrire', d: 'Devis, matériaux, location ou recrutement : la bonne équipe vous répond', l: 'contact.html', i: 'mail', m: 'contact devis demande message formulaire adresse courriel' },
    { r: 'Contact', t: 'Appeler le 03 88 70 71 64', d: 'Siège du groupe, Route d’Obermodern à Bouxwiller', l: 'tel:+33388707164', i: 'telephone', m: 'telephone appeler numero standard' },
    { r: 'Contact', t: 'Mentions légales', d: 'Éditeur, hébergement, crédits et données personnelles', l: 'mentions-legales.html', i: 'info', m: 'mentions legales rgpd donnees cookies credits' }
  ];
  var ACCES_RAPIDE = ['Estimer mon chantier', 'Mon bâtiment et l’amiante', 'Calculer mes matériaux recyclés', 'Louer un engin', 'Conducteur d’engins guidage GPS', 'Nous écrire'].map(function (t) { for (var k = 0; k < INDEX.length; k++) if (INDEX[k].t === t) return k; return 0; });

  function sansAccent(t) { return t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
  function echappe(t) { return t.replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  INDEX.forEach(function (e) {
    e.nt = sansAccent(e.t);
    e.tout = sansAccent(e.t + ' ' + e.d + ' ' + e.m + ' ' + e.r);
  });

  function chercher(requete) {
    var termes = sansAccent(requete).split(/[\s,']+/).filter(function (t) { return t.length > 0; });
    if (!termes.length) return null;
    var trouves = [];
    INDEX.forEach(function (e, rang) {
      var score = 0;
      for (var i = 0; i < termes.length; i++) {
        var t = termes[i];
        var dans = e.tout.indexOf(t);
        if (dans === -1) return;
        var titre = e.nt.indexOf(t);
        if (titre === 0) score += 8;
        else if (titre > 0 && e.nt.charAt(titre - 1) === ' ') score += 6;
        else if (titre > 0) score += 3;
        else if (e.tout.indexOf(' ' + t) > -1 || dans === 0) score += 2;
        else score += 1;
      }
      trouves.push({ e: e, s: score, rang: rang });
    });
    trouves.sort(function (a, b) { return b.s - a.s || a.rang - b.rang; });
    return trouves.map(function (x) { return x.e; });
  }

  function surligne(texte, requete) {
    var termes = sansAccent(requete).split(/[\s,']+/).filter(function (t) { return t.length > 1; });
    if (!termes.length) return echappe(texte);
    var plat = '';
    for (var k = 0; k < texte.length; k++) plat += sansAccent(texte.charAt(k)).charAt(0) || ' ';
    var marque = new Array(texte.length).fill(false);
    termes.forEach(function (t) {
      var depuis = 0, pos;
      while ((pos = plat.indexOf(t, depuis)) > -1) {
        for (var j = pos; j < pos + t.length; j++) marque[j] = true;
        depuis = pos + t.length;
      }
    });
    var html = '', ouvert = false;
    for (var n = 0; n < texte.length; n++) {
      if (marque[n] && !ouvert) { html += '<mark>'; ouvert = true; }
      if (!marque[n] && ouvert) { html += '</mark>'; ouvert = false; }
      html += echappe(texte.charAt(n));
    }
    return html + (ouvert ? '</mark>' : '');
  }

  var boutonsRecherche = doc.querySelectorAll('[data-recherche]');
  var recherche = cree('div', 'fenetre fenetre--recherche');
  recherche.id = 'recherche';
  recherche.setAttribute('role', 'dialog');
  recherche.setAttribute('aria-modal', 'true');
  recherche.setAttribute('aria-label', 'Rechercher sur le site');
  recherche.innerHTML =
    '<div class="recherche">' +
      '<div class="recherche__champ">' + icone('recherche') +
        '<input class="recherche__saisie" type="search" id="recherche-saisie" placeholder="Un métier, un outil, une offre d’emploi" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="true" aria-controls="recherche-liste" aria-autocomplete="list" aria-label="Rechercher sur le site" data-focus>' +
        '<button class="recherche__fermer" type="button" data-fermer aria-label="Fermer la recherche">Échap</button>' +
      '</div>' +
      '<div class="recherche__corps" id="recherche-liste" role="listbox" aria-label="Résultats"></div>' +
      '<p class="recherche__pied"><span><kbd>↑</kbd><kbd>↓</kbd>pour parcourir</span><span><kbd>Entrée</kbd>pour ouvrir</span><span><kbd>/</kbd>ou<kbd style="margin-left:.2rem">Ctrl K</kbd>depuis toutes les pages</span></p>' +
    '</div>' +
    '<p class="visuellement-cache" aria-live="polite" data-recherche-annonce></p>';
  corps.appendChild(recherche);
  var saisieRecherche = recherche.querySelector('.recherche__saisie');
  var listeRecherche = recherche.querySelector('.recherche__corps');
  var annonceRecherche = recherche.querySelector('[data-recherche-annonce]');
  var optionActive = -1;

  function option(e, n, requete) {
    return '<a class="recherche__option" role="option" id="recherche-option-' + n + '" href="' + e.l + '" tabindex="-1" aria-selected="false">' +
      '<span class="recherche__puce">' + icone(e.i) + '</span>' +
      '<span class="recherche__texte"><span class="recherche__titre">' + surligne(e.t, requete) + '</span><span class="recherche__desc">' + echappe(e.d) + '</span></span>' +
      icone('fleche', 'recherche__aller') + '</a>';
  }

  function afficheResultats() {
    var requete = saisieRecherche.value.trim();
    var resultats = chercher(requete);
    var html = '', n = 0;
    if (resultats === null) {
      html += '<p class="recherche__groupe" role="presentation">Accès rapide</p>';
      ACCES_RAPIDE.forEach(function (rang) { html += option(INDEX[rang], n++, ''); });
    } else if (!resultats.length) {
      html = '<p class="recherche__vide">Aucun résultat pour « ' + echappe(requete) + ' »<br>Appelez nous au <a href="tel:+33388707164">03&nbsp;88&nbsp;70&nbsp;71&nbsp;64</a> ou <a href="contact.html">écrivez nous</a></p>';
    } else {
      var rubriques = [];
      resultats.forEach(function (e) { if (rubriques.indexOf(e.r) === -1) rubriques.push(e.r); });
      rubriques.forEach(function (r) {
        html += '<p class="recherche__groupe" role="presentation">' + r + '</p>';
        resultats.forEach(function (e) { if (e.r === r) html += option(e, n++, requete); });
      });
    }
    listeRecherche.innerHTML = html;
    annonceRecherche.textContent = resultats === null ? '' : (resultats.length ? resultats.length + (resultats.length > 1 ? ' résultats' : ' résultat') : 'Aucun résultat');
    activeOption(n ? 0 : -1, true);
  }

  function activeOption(n, sansDefilement) {
    var options = listeRecherche.querySelectorAll('.recherche__option');
    if (!options.length) { optionActive = -1; saisieRecherche.removeAttribute('aria-activedescendant'); return; }
    optionActive = (n + options.length) % options.length;
    options.forEach(function (o, k) { o.setAttribute('aria-selected', k === optionActive ? 'true' : 'false'); });
    saisieRecherche.setAttribute('aria-activedescendant', options[optionActive].id);
    if (!sansDefilement) options[optionActive].scrollIntoView({ block: 'nearest' });
  }

  function ouvrirRecherche() {
    if (recherche.hasAttribute('data-ouvert')) return;
    if (corps.classList.contains('menu-ouvert')) fermerMenu();
    if (panneauMega && !panneauMega.hidden) fermerMega(true);
    saisieRecherche.value = '';
    afficheResultats();
    ouvrir(recherche);
  }

  saisieRecherche.addEventListener('input', afficheResultats);
  saisieRecherche.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); activeOption(optionActive + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); activeOption(optionActive - 1); }
    else if (e.key === 'Enter') {
      var choisie = listeRecherche.querySelectorAll('.recherche__option')[optionActive];
      if (choisie) { e.preventDefault(); choisie.click(); }
    }
  });
  listeRecherche.addEventListener('mousemove', function (e) {
    var o = e.target.closest('.recherche__option');
    if (!o) return;
    var options = Array.prototype.slice.call(listeRecherche.querySelectorAll('.recherche__option'));
    var k = options.indexOf(o);
    if (k !== optionActive) activeOption(k, true);
  });
  listeRecherche.addEventListener('click', function (e) {
    var o = e.target.closest('a');
    if (!o || e.ctrlKey || e.metaKey || e.shiftKey) return;
    fermer(recherche, true);
  });
  recherche.addEventListener('click', function (e) {
    if (e.target === recherche || e.target.closest('[data-fermer]')) fermer(recherche);
  });
  recherche.addEventListener('keydown', function (e) {
    if (e.key !== 'Tab') return;
    e.preventDefault();
    e.stopPropagation();
    var fermerBouton = recherche.querySelector('.recherche__fermer');
    (doc.activeElement === saisieRecherche ? fermerBouton : saisieRecherche).focus();
  });
  boutonsRecherche.forEach(function (b) { b.addEventListener('click', ouvrirRecherche); });
  doc.addEventListener('keydown', function (e) {
    var cible = e.target;
    var tape = cible && (/^(INPUT|TEXTAREA|SELECT)$/.test(cible.tagName) || cible.isContentEditable);
    if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey) && !e.altKey) {
      e.preventDefault();
      if (recherche.hasAttribute('data-ouvert')) fermer(recherche); else ouvrirRecherche();
    } else if (e.key === '/' && !tape && !fenetreOuverte && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      ouvrirRecherche();
    }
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
    fermer: fermer,
    recherche: ouvrirRecherche
  };
  doc.dispatchEvent(new CustomEvent('gcm:pret'));
})();
