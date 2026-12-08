/* ==========================================================================
   SKL Security — page « Événements »
   Check-list de l'organisateur : compteur de points validés et impression seule.
   ========================================================================== */
(function () {
  'use strict';

  var racine = document.documentElement;

  /* ---------- Impression de la seule check-list ---------- */
  var bouton = document.querySelector('[data-imprimer-checklist]');
  if (bouton && typeof window.print === 'function') {
    bouton.hidden = false;
    bouton.addEventListener('click', function () {
      racine.classList.add('impression-checklist');
      window.print();
    });
    window.addEventListener('afterprint', function () {
      racine.classList.remove('impression-checklist');
    });
  }

  /* ---------- Compteur de points validés ---------- */
  var liste = document.querySelector('[data-checklist]');
  var compteur = document.querySelector('[data-checklist-compteur]');
  if (!liste || !compteur) return;

  var cases = liste.querySelectorAll('input[type="checkbox"]');
  var total = cases.length;

  function mettreAJour() {
    var valides = 0;
    for (var i = 0; i < total; i++) {
      if (cases[i].checked) valides++;
    }
    var texte;
    if (valides === 0) texte = total + ' points à valider';
    else if (valides === total) texte = 'Les ' + total + ' points sont validés';
    else texte = valides + ' / ' + total + (valides > 1 ? ' points validés' : ' point validé');
    compteur.textContent = texte;
    compteur.classList.toggle('est-complet', valides === total);
  }

  liste.addEventListener('change', mettreAJour);
  mettreAJour();
})();
