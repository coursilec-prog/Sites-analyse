/* PUR Maison de beauté
   Maquette de refonte conçue par Levan Olhesashvili

   1. Données des deux maisons et formats
   2. Icônes
   3. Fenêtres
   4. Fenêtre « maquette » et pastille
   5. Réservation
   6. Navigation
   7. Rendez vous, dans rendez-vous.js
   8. Formulaires de démonstration
   9. Mouvement, apparitions et barre mobile */

(function () {
  'use strict';

  var doc = document;
  var corps = doc.body;
  var ESPACE = ' ';

  /* 1. Données des deux maisons et formats */

  var MAISONS = {
    etoile: {
      nom: 'Étoile',
      quartier: 'Paris 17',
      adresse: '9 rue d’Armaillé, 75017 Paris',
      tel: '+33769815900',
      telAffiche: '07 69 81 59 00',
      whatsapp: '33769815900',
      reservation: 'https://www.kalendes.com/pur/#/booking',
      plan: 'https://maps.app.goo.gl/dPT3H84y5RX35iQ39'
    },
    'saint-germain': {
      nom: 'Saint Germain',
      quartier: 'Paris 6',
      adresse: '80 rue de Rennes, 75006 Paris',
      tel: '+33783015140',
      telAffiche: '07 83 01 51 40',
      whatsapp: '33783015140',
      reservation: 'https://www.kalendes.com/pursaintgermain/#/booking',
      plan: 'https://maps.app.goo.gl/34xMZcH3oJBY7ymy6'
    }
  };

  function euros(n) {
    return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ESPACE) + ESPACE + '€';
  }

  function duree(minutes) {
    if (!minutes) return '';
    var h = Math.floor(minutes / 60);
    var m = minutes % 60;
    if (!h) return m + ESPACE + 'min';
    return h + ESPACE + 'h' + (m ? ESPACE + (m < 10 ? '0' + m : m) : '');
  }

  function prix(t) {
    var plus = t.supplement ? '+' + ESPACE : '';
    if (t.mode === 'devis') return 'sur devis';
    if (t.mode === 'offert') return 'offert';
    if (t.mode === 'des') return 'à partir de ' + euros(t.prix);
    if (t.mode === 'plage') return t.supplement ? plus + t.prix + ' à ' + euros(t.max) : 'de ' + t.prix + ' à ' + euros(t.max);
    return plus + euros(t.prix);
  }

  window.PUR = { maisons: MAISONS, euros: euros, duree: duree, prix: prix };

  function cree(balise, classe, html) {
    var el = doc.createElement(balise);
    if (classe) el.className = classe;
    if (html) el.innerHTML = html;
    return el;
  }

  /* 2. Icônes */

  var ICONES = {
    fleche: '<path d="M3 12h18M14 5l7 7-7 7"/>',
    telephone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
    whatsapp: '<path d="M3.5 20.5l1.3-4.6a8.5 8.5 0 1 1 3.3 3.2z"/><path d="M9 8.5c0 3.5 3 6.5 6.5 6.5l1-1.5-2-1-1 1c-1.2-.5-2-1.3-2.5-2.5l1-1-1-2z"/>',
    lieu: '<path d="M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    horloge: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    instagram: '<rect x="3.5" y="3.5" width="17" height="17" rx="4.5"/><circle cx="12" cy="12" r="4"/><path d="M17.2 6.8h.01"/>',
    courriel: '<rect x="3" y="5" width="18" height="14"/><path d="M3 6l9 7 9-7"/>',
    chevron: '<path d="M2 4l4 4 4-4"/>'
  };

  var planche = '<svg xmlns="http://www.w3.org/2000/svg" hidden style="display:none">';
  Object.keys(ICONES).forEach(function (nom) {
    var boite = nom === 'chevron' ? '0 0 12 12' : '0 0 24 24';
    planche += '<symbol id="i-' + nom + '" viewBox="' + boite + '">' + ICONES[nom] + '</symbol>';
  });
  corps.insertAdjacentHTML('afterbegin', planche + '</svg>');

  function icone(nom, classe) {
    return '<svg class="icone' + (classe ? ' ' + classe : '') + '" aria-hidden="true"><use href="#i-' + nom + '"/></svg>';
  }

  /* 3. Fenêtres */

  var fenetreOuverte = null;
  var retourFocus = null;

  function ouvrir(fenetre) {
    if (fenetreOuverte) fermer(fenetreOuverte, true);
    retourFocus = doc.activeElement;
    fenetre.setAttribute('data-ouvert', 'true');
    corps.classList.add('sans-defilement');
    fenetreOuverte = fenetre;
    var cible = fenetre.querySelector('[data-focus]') || fenetre.querySelector('button, a[href]');
    if (cible) cible.focus();
  }

  function fermer(fenetre, sansRetour) {
    fenetre.removeAttribute('data-ouvert');
    corps.classList.remove('sans-defilement');
    fenetreOuverte = null;
    if (!sansRetour && retourFocus && retourFocus.focus) retourFocus.focus();
  }

  function fenetre(id, classe, titre, contenu) {
    var el = cree('div', 'fenetre' + (classe ? ' ' + classe : ''));
    el.id = id;
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    el.setAttribute('aria-labelledby', id + '-titre');
    el.innerHTML =
      '<div class="fenetre__boite">' +
        '<button type="button" class="fenetre__fermer" data-fermer aria-label="Fermer la fenêtre"></button>' +
        '<h2 class="titre-m" id="' + id + '-titre">' + titre + '</h2>' +
        contenu +
      '</div>';
    el.addEventListener('click', function (e) {
      if (e.target === el || e.target.closest('[data-fermer]')) fermer(el);
    });
    corps.appendChild(el);
    return el;
  }

  doc.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && fenetreOuverte) fermer(fenetreOuverte);
    if (e.key !== 'Tab' || !fenetreOuverte) return;
    var focusables = fenetreOuverte.querySelectorAll('button, a[href], input, select, textarea');
    if (!focusables.length) return;
    var premier = focusables[0];
    var dernier = focusables[focusables.length - 1];
    if (e.shiftKey && doc.activeElement === premier) { e.preventDefault(); dernier.focus(); }
    else if (!e.shiftKey && doc.activeElement === dernier) { e.preventDefault(); premier.focus(); }
  });

  /* 4. Fenêtre « maquette » et pastille */

  var CLE_MAQUETTE = 'pur-maquette-vue';
  var capture = /[?&]capture=1/.test(location.search);

  var maquette = fenetre('maquette', '', 'Maquette de démonstration',
    '<div class="fenetre__texte">' +
      '<p>Ce site est une proposition de refonte conçue pour PUR Maison de beauté</p>' +
      '<p>Les tarifs et les textes viennent du site actuel, les boutons de réservation ouvrent l’agenda en ligne de chaque maison et les formulaires n’envoient aucune donnée</p>' +
    '</div>' +
    '<div class="boutons"><button type="button" class="btn btn--plein" data-fermer data-focus>Découvrir la maquette ' + icone('fleche', 'icone--fleche') + '</button></div>' +
    '<p class="fenetre__signature">Maquette conçue par <strong>Levan Olhesashvili</strong></p>');

  var pastille = cree('button', 'pastille', 'Maquette');
  pastille.type = 'button';
  pastille.setAttribute('aria-label', 'Informations sur cette maquette');
  pastille.addEventListener('click', function () { ouvrir(maquette); });

  if (!capture) {
    corps.appendChild(pastille);
    var dejaVue = false;
    try { dejaVue = sessionStorage.getItem(CLE_MAQUETTE) === '1'; } catch (e) {}
    if (!dejaVue) {
      ouvrir(maquette);
      try { sessionStorage.setItem(CLE_MAQUETTE, '1'); } catch (e) {}
    }
  }

  /* Versions anglaise et russe : annoncées, reprises à la mise en ligne */

  var langues = fenetre('langues', '', 'Anglais et russe',
    '<div class="fenetre__texte">' +
      '<p>Le site actuel existe en français, en anglais et en russe</p>' +
      '<p>Les deux autres versions seront reprises à la mise en ligne, cette maquette présente la version française</p>' +
    '</div>' +
    '<div class="boutons"><button type="button" class="btn" data-fermer data-focus>Continuer en français</button></div>');

  doc.addEventListener('click', function (e) {
    var bouton = e.target.closest('[data-langue]');
    if (bouton) ouvrir(langues);
  });

  /* 5. Réservation */

  function carteMaison(cle) {
    var m = MAISONS[cle];
    return '<div class="reserver__maison">' +
      '<span class="surtitre" style="margin:0">' + m.quartier + '</span>' +
      '<h3 class="titre-m">' + m.nom + '</h3>' +
      '<p class="discret petit">' + m.adresse + '</p>' +
      '<a class="btn btn--plein btn--large" href="' + m.reservation + '" target="_blank" rel="noopener" data-reservation="' + cle + '">Réserver en ligne</a>' +
      '<p class="reserver__contacts">' +
        '<a class="lien-texte" href="tel:' + m.tel + '">' + m.telAffiche + '</a>' +
        '<a class="lien-texte" href="https://wa.me/' + m.whatsapp + '" target="_blank" rel="noopener">WhatsApp</a>' +
      '</p>' +
    '</div>';
  }

  var reserver = fenetre('reserver', 'fenetre--large', 'Choisissez votre maison',
    '<div class="reserver__maisons">' + carteMaison('etoile') + carteMaison('saint-germain') + '</div>' +
    '<p class="reserver__note">Du lundi au samedi de 10 h à 20 h<br>Une empreinte bancaire de 50 % confirme la réservation, l’annulation est sans frais jusqu’à 48 h avant le rendez vous</p>' +
    '<p class="reserver__composer"><button type="button" class="lien" data-selection-voir>Composer mon rendez vous ' + icone('fleche', 'icone--fleche') + '</button></p>');

  doc.addEventListener('click', function (e) {
    var declencheur = e.target.closest('[data-reserver]');
    if (!declencheur) return;
    var cle = declencheur.getAttribute('data-reserver');
    if (MAISONS[cle]) return; /* lien direct vers l'agenda d'une maison */
    e.preventDefault();
    fermerMenus();
    ouvrir(reserver);
  });

  /* 6. Navigation */

  var boutonSoins = doc.querySelector('[data-panneau]');
  var panneau = doc.getElementById('panneau-soins');
  var burger = doc.querySelector('.burger');
  var menu = doc.getElementById('menu');

  function fermerMenus() {
    if (panneau) panneau.removeAttribute('data-ouvert');
    if (boutonSoins) boutonSoins.setAttribute('aria-expanded', 'false');
    if (menu && menu.getAttribute('data-ouvert')) {
      menu.removeAttribute('data-ouvert');
      burger.setAttribute('aria-expanded', 'false');
      corps.classList.remove('sans-defilement');
    }
  }

  if (boutonSoins && panneau) {
    boutonSoins.addEventListener('click', function () {
      var ouvert = panneau.getAttribute('data-ouvert') === 'true';
      fermerMenus();
      if (!ouvert) {
        panneau.setAttribute('data-ouvert', 'true');
        boutonSoins.setAttribute('aria-expanded', 'true');
      }
    });
    doc.addEventListener('click', function (e) {
      if (!e.target.closest('.entete') && !e.target.closest('#menu')) fermerMenus();
    });
    doc.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && panneau.getAttribute('data-ouvert')) { fermerMenus(); boutonSoins.focus(); }
    });
  }

  if (burger && menu) {
    burger.addEventListener('click', function () {
      var ouvert = menu.getAttribute('data-ouvert') === 'true';
      if (ouvert) { fermerMenus(); return; }
      menu.setAttribute('data-ouvert', 'true');
      burger.setAttribute('aria-expanded', 'true');
      corps.classList.add('sans-defilement');
    });
    menu.addEventListener('click', function (e) {
      var bascule = e.target.closest('[data-sous-menu]');
      if (bascule) {
        var sous = doc.getElementById(bascule.getAttribute('data-sous-menu'));
        var ouvert = sous.getAttribute('data-ouvert') === 'true';
        sous.setAttribute('data-ouvert', ouvert ? 'false' : 'true');
        bascule.setAttribute('aria-expanded', ouvert ? 'false' : 'true');
        return;
      }
      if (e.target.closest('a[href]')) fermerMenus();
    });
  }

  /* 7. Le rendez vous (sélection de soins, calculs, envoi) est dans rendez-vous.js */

  window.PUR.capture = capture;
  window.PUR.cree = cree;
  window.PUR.icone = icone;
  window.PUR.fenetre = fenetre;
  window.PUR.ouvrir = ouvrir;
  window.PUR.fermer = fermer;

  /* 8. Formulaires de démonstration : rien n'est envoyé */

  doc.querySelectorAll('form[data-formulaire]').forEach(function (form) {
    form.setAttribute('novalidate', '');
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var valide = true;
      form.querySelectorAll('[required]').forEach(function (champ) {
        var bloc = champ.closest('.champ');
        var ok = champ.checkValidity();
        if (bloc) bloc.setAttribute('data-erreur', ok ? 'false' : 'true');
        champ.setAttribute('aria-invalid', ok ? 'false' : 'true');
        if (!ok && valide) { champ.focus(); valide = false; }
      });
      if (!valide) return;
      form.setAttribute('data-envoye', 'true');
      var retour = form.querySelector('.formulaire__retour');
      if (retour) { retour.setAttribute('tabindex', '-1'); retour.focus(); }
    });
  });

  /* 9. Mouvement, apparitions et barre mobile */

  /* Le titre d'ouverture est découpé en mots, chacun monte derrière un cache */
  doc.querySelectorAll('.ouverture .titre-xl, .ouverture-simple .titre-xl').forEach(function (titre) {
    if (titre.childElementCount) return;
    var mots = titre.textContent.trim().split(/[ \n\t]+/);
    titre.setAttribute('aria-label', titre.textContent.trim());
    titre.textContent = '';
    mots.forEach(function (mot, i) {
      var cache = cree('span', 'mot');
      var interieur = cree('span');
      cache.setAttribute('aria-hidden', 'true');
      interieur.textContent = mot;
      interieur.style.setProperty('--n', i);
      cache.appendChild(interieur);
      titre.appendChild(cache);
      if (i < mots.length - 1) titre.appendChild(doc.createTextNode(' '));
    });
    titre.setAttribute('data-mots', '');
  });

  /* Les grilles et les listes apparaissent élément par élément */
  doc.querySelectorAll('.univers.apparait, .bandeau.apparait, .offres.apparait, .maisons.apparait, .filets.apparait, .questions.apparait').forEach(function (grille) {
    grille.classList.add('cascade');
    Array.prototype.forEach.call(grille.children, function (el, i) { el.style.setProperty('--n', Math.min(i, 8)); });
  });
  doc.querySelectorAll('.menu__liste > li').forEach(function (el, i) { el.style.setProperty('--n', i); });

  var aReveler = doc.querySelectorAll('.apparait');
  if ('IntersectionObserver' in window && !capture) {
    var observateur = new IntersectionObserver(function (entrees) {
      entrees.forEach(function (entree) {
        if (!entree.isIntersecting) return;
        entree.target.setAttribute('data-vu', 'true');
        observateur.unobserve(entree.target);
      });
    }, { rootMargin: '0px 0px -8% 0px' });
    aReveler.forEach(function (el) { observateur.observe(el); });
  } else {
    aReveler.forEach(function (el) { el.setAttribute('data-vu', 'true'); });
  }

  var m0 = MAISONS.etoile;
  var barreMobile = cree('nav', 'barre-mobile',
    '<a href="#" data-reserver>Réserver</a>' +
    '<a href="tel:' + m0.tel + '">' + icone('telephone') + 'Appeler</a>' +
    '<a href="https://wa.me/' + m0.whatsapp + '" target="_blank" rel="noopener">' + icone('whatsapp') + 'WhatsApp</a>');
  barreMobile.setAttribute('aria-label', 'Accès rapides');
  corps.appendChild(barreMobile);

  function defile() {
    barreMobile.setAttribute('data-visible', window.scrollY > 320 || capture ? 'true' : 'false');
    if (window.scrollY > 320) corps.setAttribute('data-defile', ''); else corps.removeAttribute('data-defile');
  }
  window.addEventListener('scroll', defile, { passive: true });
  defile();
})();
