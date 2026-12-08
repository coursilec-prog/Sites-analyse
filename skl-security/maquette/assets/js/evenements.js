/* ==========================================================================
   SKL Security, page « Événements » (V2)
   1. Sommaire collant : souligne le type d'événement en cours de lecture et,
      quand la barre défile (mobile), garde le lien actif visible.
   2. Liste de contrôle : compte les points validés.
   3. Bouton d'impression : n'imprime que la liste de contrôle.
   ========================================================================== */
(function () {
  'use strict';

  var reduitMouvement = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* 1. Sommaire collant */
  (function () {
    var sommaire = document.querySelector('[data-sommaire]');
    if (!sommaire) return;
    var liste = sommaire.querySelector('ul');
    var liens = Array.prototype.slice.call(sommaire.querySelectorAll('a[href^="#"]'));
    var cibles = liens.map(function (lien) {
      return document.getElementById(lien.getAttribute('href').slice(1));
    });
    if (!liste || cibles.indexOf(null) !== -1) return;

    var actif = -1;
    var verrouJusqua = 0;
    var enAttente = false;

    function centrer(lien) {
      if (liste.scrollWidth <= liste.clientWidth + 1) return;
      var rLien = lien.getBoundingClientRect();
      var rListe = liste.getBoundingClientRect();
      var ecart = (rLien.left + rLien.width / 2) - (rListe.left + rListe.width / 2);
      if (Math.abs(ecart) < 4) return;
      if (typeof liste.scrollBy === 'function') {
        liste.scrollBy({ left: ecart, behavior: reduitMouvement ? 'auto' : 'smooth' });
      } else {
        liste.scrollLeft += ecart;
      }
    }

    function activer(index) {
      if (index === actif) return;
      actif = index;
      // Avant le premier chapitre, la barre revient à son début
      if (index === -1 && liste.scrollLeft > 0) liste.scrollLeft = 0;
      liens.forEach(function (lien, i) {
        if (i === index) {
          lien.setAttribute('aria-current', 'true');
          centrer(lien);
        } else {
          lien.removeAttribute('aria-current');
        }
      });
    }

    /* Le type actif est le dernier dont le haut a passé la ligne de lecture,
       placée sous la barre collante. Avant le premier type, aucun n'est actif. */
    function recalculer() {
      enAttente = false;
      if (Date.now() < verrouJusqua) return;
      var basBarre = (parseFloat(window.getComputedStyle(sommaire).top) || 0) + sommaire.offsetHeight;
      var ligne = Math.max(basBarre + 48, window.innerHeight * 0.4);
      var index = -1;
      for (var i = 0; i < cibles.length; i++) {
        if (cibles[i].getBoundingClientRect().top <= ligne) index = i;
        else break;
      }
      activer(index);
    }

    function demander() {
      if (enAttente) return;
      enAttente = true;
      window.requestAnimationFrame(recalculer);
    }

    window.addEventListener('scroll', demander, { passive: true });
    window.addEventListener('resize', demander);
    liens.forEach(function (lien, i) {
      lien.addEventListener('click', function () {
        verrouJusqua = 0;
        activer(i);
        var duree = reduitMouvement ? 60 : 900;
        verrouJusqua = Date.now() + duree;
        window.setTimeout(function () { verrouJusqua = 0; demander(); }, duree + 50);
      });
    });
    recalculer();
  })();

  /* 2. Liste de contrôle : compteur et jauge */
  (function () {
    var liste = document.querySelector('[data-liste]');
    var compteur = document.querySelector('[data-compteur]');
    var jauge = document.querySelector('[data-jauge]');
    if (!liste || !compteur) return;
    var cases = Array.prototype.slice.call(liste.querySelectorAll('input[type="checkbox"]'));
    var total = cases.length;

    function texte(n) {
      if (n === 0) return 'Aucun point validé sur ' + total;
      if (n === total) return 'Les ' + total + ' points sont validés';
      return n + (n === 1 ? ' point validé sur ' : ' points validés sur ') + total;
    }

    function mettreAJour() {
      var n = cases.filter(function (c) { return c.checked; }).length;
      compteur.textContent = texte(n);
      if (jauge) jauge.style.width = (total ? (n / total) * 100 : 0) + '%';
    }

    liste.addEventListener('change', mettreAJour);
    mettreAJour();
  })();

  /* 3. Impression de la seule liste de contrôle */
  (function () {
    var bouton = document.querySelector('[data-imprimer]');
    if (!bouton || typeof window.print !== 'function') return;
    var racine = document.documentElement;
    bouton.hidden = false;
    bouton.addEventListener('click', function () {
      racine.classList.add('impression-liste');
      window.print();
    });
    window.addEventListener('afterprint', function () {
      racine.classList.remove('impression-liste');
    });
  })();
})();
