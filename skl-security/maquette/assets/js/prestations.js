/* ==========================================================================
   SKL Security — page « Prestations »
   Sommaire : surligne la prestation en cours de lecture (IntersectionObserver)
   et, sur mobile, garde le lien actif visible dans la barre défilante.
   ========================================================================== */
(function () {
  'use strict';

  var sommaire = document.querySelector('[data-sommaire]');
  if (!sommaire) return;

  var liste = sommaire.querySelector('ol');
  var liens = Array.prototype.slice.call(sommaire.querySelectorAll('a[href^="#"]'));
  var cibles = liens.map(function (lien) {
    return document.getElementById(lien.getAttribute('href').slice(1));
  }).filter(Boolean);
  if (!cibles.length) return;

  var reduitMouvement = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var LIGNE = 0.45;     // ligne de lecture : 45 % de la hauteur de l'écran
  var actif = null;
  var verrouJusqua = 0; // après un clic, on laisse le défilement se terminer avant de recalculer

  /* Centre le lien actif dans la barre horizontale (mobile), sans faire défiler la page */
  function centrer(lien) {
    if (!liste || liste.scrollWidth <= liste.clientWidth + 1) return;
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

  function activer(id) {
    if (id === actif) return;
    actif = id;
    liens.forEach(function (lien) {
      if (id && lien.getAttribute('href') === '#' + id) {
        lien.setAttribute('aria-current', 'true');
        centrer(lien);
      } else {
        lien.removeAttribute('aria-current');
      }
    });
  }

  /* La prestation active est la dernière dont le haut a franchi la ligne de lecture.
     Au-dessus de la première : aucune. Entre deux blocs : la précédente reste active. */
  function recalculer() {
    if (Date.now() < verrouJusqua) return;
    var ligne = window.innerHeight * LIGNE;
    var id = null;
    for (var i = 0; i < cibles.length; i++) {
      if (cibles[i].getBoundingClientRect().top <= ligne) id = cibles[i].id;
      else break;
    }
    activer(id);
  }

  if ('IntersectionObserver' in window) {
    // Une bande fine autour de la ligne de lecture : chaque entrée ou sortie d'un bloc déclenche le recalcul
    var observateur = new IntersectionObserver(recalculer, {
      rootMargin: '-' + (LIGNE * 100 - 3) + '% 0px -' + (100 - LIGNE * 100 - 3) + '% 0px',
      threshold: 0
    });
    cibles.forEach(function (cible) { observateur.observe(cible); });
  }

  liens.forEach(function (lien) {
    lien.addEventListener('click', function () {
      verrouJusqua = 0;
      activer(lien.getAttribute('href').slice(1));
      verrouJusqua = Date.now() + (reduitMouvement ? 0 : 1000);
      setTimeout(function () { verrouJusqua = 0; recalculer(); }, reduitMouvement ? 50 : 1050);
    });
  });

  recalculer();
})();
