/* ==========================================================================
   SKL Security, page « Prestations » (V2)
   Sommaire collant des sept missions : souligne la mission en cours de lecture
   et, quand la barre défile (mobile), garde le lien actif visible.
   Le défilement de la page n'est jamais modifié par ce script.
   ========================================================================== */
(function () {
  'use strict';

  var sommaire = document.querySelector('[data-sommaire]');
  if (!sommaire) return;

  var liste = sommaire.querySelector('ul');
  var liens = Array.prototype.slice.call(sommaire.querySelectorAll('a[href^="#"]'));
  var cibles = liens.map(function (lien) {
    return document.getElementById(lien.getAttribute('href').slice(1));
  });
  if (!liste || cibles.indexOf(null) !== -1) return;

  var reduitMouvement = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var actif = -1;
  var verrouJusqua = 0;   // après un clic, le défilement doux se termine avant tout recalcul
  var enAttente = false;

  /* Centre le lien actif dans la barre, en ne faisant défiler que la barre */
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

  /* La mission active est la dernière dont le haut a passé la ligne de lecture,
     placée sous la barre collante. Avant la première mission, aucune n'est active. */
  function recalculer() {
    enAttente = false;
    if (Date.now() < verrouJusqua) return;
    // Bas de la barre une fois collée sous l'en tête, même avant qu'elle ne colle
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
