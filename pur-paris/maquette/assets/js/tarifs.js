/* PUR Maison de beauté
   La carte des soins : script propre à tarifs.html

   1. Recherche dans la carte
   2. Univers en cours dans la barre
   3. Impression

   Le script ne réécrit jamais une ligne de la carte : il pose ou retire l'attribut hidden
   Les boutons d'ajout à la sélection, tenus par main.js, restent donc intacts */

(function () {
  'use strict';

  var doc = document;
  var carte = doc.querySelector('[data-carte]');
  var champ = doc.getElementById('recherche');
  if (!carte || !champ) return;

  var INSECABLE = ' ';
  var entete = doc.querySelector('.entete');
  var sommaire = carte.querySelector('[data-sommaire]');
  var compte = doc.querySelector('[data-compte]');
  var aucun = carte.querySelector('[data-aucun]');
  var motAbsent = carte.querySelector('[data-aucun-mot]');
  var boutonEffacer = champ.form.querySelector('[data-effacer]');
  var mouvementReduit = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* 1. Recherche dans la carte
     Chaque ligne est cherchée sur son nom, le titre de son groupe et le nom de son univers,
     sans tenir compte des accents, de la casse ni de la ponctuation */

  function simplifier(texte) {
    return texte.toLowerCase()
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/œ/g, 'oe').replace(/æ/g, 'ae')
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  function intitules(ligne) {
    var textes = [];
    var groupe = ligne.closest('.carte__groupe');
    var titre = groupe && groupe.querySelector('.carte__titre');
    if (titre) textes.push(titre.textContent);
    var bloc = ligne.closest('[data-bloc]');
    while (bloc) {
      var intitule = bloc.querySelector('[data-intitule]');
      if (intitule) textes.push(intitule.textContent);
      bloc = bloc.parentElement && bloc.parentElement.closest('[data-bloc]');
    }
    return textes.join(' ');
  }

  var lignes = Array.prototype.map.call(carte.querySelectorAll('.ligne'), function (el) {
    var nom = el.querySelector('.ligne__nom');
    return {
      el: el,
      texte: simplifier((nom ? nom.textContent : '') + ' ' + intitules(el)),
      soin: !el.closest('[data-hors-compte]')
    };
  });
  var groupes = carte.querySelectorAll('.carte__groupe, [data-bloc]');
  var totalSoins = lignes.filter(function (l) { return l.soin; }).length;

  function nombre(n, singulier, pluriel) {
    return n + INSECABLE + (n > 1 ? pluriel : singulier);
  }

  var annonce = null;

  function annoncer(texte) {
    clearTimeout(annonce);
    annonce = setTimeout(function () { compte.textContent = texte; }, 200);
  }

  function filtrer(requete) {
    var mots = simplifier(requete).split(' ').filter(Boolean);
    var actif = mots.length > 0;
    var soins = 0;
    var autres = 0;

    lignes.forEach(function (l) {
      var gardee = mots.every(function (mot) { return l.texte.indexOf(mot) > -1; });
      l.el.hidden = !gardee;
      if (gardee && l.soin) soins += 1;
      if (gardee && !l.soin) autres += 1;
    });
    Array.prototype.forEach.call(groupes, function (g) {
      g.hidden = !g.querySelector('.ligne:not([hidden])');
    });

    var vide = soins + autres === 0;
    if (actif) carte.setAttribute('data-filtre', ''); else carte.removeAttribute('data-filtre');
    aucun.hidden = !vide;
    sommaire.hidden = vide;
    Array.prototype.forEach.call(sommaire.querySelectorAll('.sommaire__liste a'), function (lien) {
      var cible = doc.getElementById(lien.hash.slice(1));
      lien.parentNode.hidden = !cible || cible.hidden;
    });
    if (vide) motAbsent.textContent = requete.trim();

    return { actif: actif, soins: soins, autres: autres };
  }

  function chercher() {
    var requete = champ.value;
    var r = filtrer(requete);
    boutonEffacer.hidden = !requete;

    /* Une recherche montre ses résultats tout de suite, sans l'apparition douce des blocs */
    if (r.actif) {
      Array.prototype.forEach.call(carte.querySelectorAll('.apparait'), function (el) {
        el.setAttribute('data-vu', 'true');
      });
    }

    if (!r.actif) annoncer(nombre(totalSoins, 'soin', 'soins') + ' à la carte');
    else if (r.soins) annoncer(nombre(r.soins, 'soin trouvé', 'soins trouvés'));
    else if (r.autres) annoncer(nombre(r.autres, 'carte trouvée', 'cartes trouvées'));
    else annoncer('Aucun soin trouvé');

    reperer();
  }

  function effacer() {
    champ.value = '';
    chercher();
    champ.focus();
  }

  champ.addEventListener('input', chercher);

  champ.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && champ.value) {
      e.preventDefault();
      effacer();
    }
  });

  /* Entrée amène les résultats sous l'en tête ; sur un écran tactile, le clavier se referme */
  champ.form.addEventListener('submit', function (e) {
    e.preventDefault();
    var haut = carte.getBoundingClientRect().top + window.scrollY - (entete ? entete.offsetHeight : 0);
    window.scrollTo(0, haut);
    if (window.matchMedia('(pointer: coarse)').matches) champ.blur();
  });

  doc.addEventListener('click', function (e) {
    if (e.target.closest('[data-effacer]')) {
      effacer();
      return;
    }
    if (e.target.closest('[data-vers-recherche]')) {
      e.preventDefault();
      window.scrollTo(0, 0);
      champ.focus({ preventScroll: true });
      champ.select();
    }
  });

  /* 2. Univers en cours dans la barre */

  var liens = Array.prototype.slice.call(sommaire.querySelectorAll('.sommaire__liste a'));
  var liste = sommaire.querySelector('.sommaire__liste');
  var enCours = null;
  var enAttente = false;

  function centrer(lien) {
    if (liste.scrollWidth <= liste.clientWidth) return;
    var cadre = liste.getBoundingClientRect();
    var boite = lien.getBoundingClientRect();
    var gauche = liste.scrollLeft + boite.left - cadre.left - (cadre.width - boite.width) / 2;
    liste.scrollTo({ left: gauche, behavior: mouvementReduit ? 'auto' : 'smooth' });
  }

  function reperer() {
    enAttente = false;
    var seuil = (sommaire.hidden ? 0 : sommaire.getBoundingClientRect().bottom) + 24;
    var trouve = null;
    liens.forEach(function (lien) {
      var cible = doc.getElementById(lien.hash.slice(1));
      if (!cible || cible.hidden) return;
      var boite = cible.getBoundingClientRect();
      if (boite.top <= seuil && boite.bottom > seuil) trouve = lien;
    });
    if (trouve === enCours) return;
    if (enCours) enCours.removeAttribute('aria-current');
    if (trouve) {
      trouve.setAttribute('aria-current', 'true');
      centrer(trouve);
    }
    enCours = trouve;
  }

  function suivre() {
    if (enAttente) return;
    enAttente = true;
    window.requestAnimationFrame(reperer);
  }

  window.addEventListener('scroll', suivre, { passive: true });
  window.addEventListener('resize', suivre);

  /* 3. Impression
     La carte s'imprime entière, même quand une recherche est en cours */

  doc.addEventListener('click', function (e) {
    if (e.target.closest('[data-imprimer]')) window.print();
  });

  window.addEventListener('beforeprint', function () { filtrer(''); });
  window.addEventListener('afterprint', chercher);

  /* Départ : une recherche peut arriver par l'adresse, tarifs.html?q=lift */

  var depart = /[?&]q=([^&]*)/.exec(window.location.search);
  if (depart) {
    try { champ.value = decodeURIComponent(depart[1].replace(/\+/g, ' ')); } catch (e) {}
  }
  chercher();
  window.addEventListener('pageshow', function (e) { if (e.persisted) chercher(); });
})();
