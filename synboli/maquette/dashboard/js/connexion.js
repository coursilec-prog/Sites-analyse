/* Synboli, écran de connexion de la version livrée
   Démonstration : aucun champ ne reçoit de saisie, rien n'est envoyé ; les deux boutons ouvrent le tableau de bord avec le rôle choisi. */
(function () {
  'use strict';
  var M = window.Magasin, A = window.Ambiance, D = document, R = D.documentElement;
  var role = 'administrateur', parti = false, collier = window.Matiere.collier(D.getElementById('collier'));

  var boutons = Array.prototype.slice.call(D.querySelectorAll('#role button'));
  function choisir(b, focus) { role = b.dataset.role; boutons.forEach(function (x) { x.setAttribute('aria-checked', String(x === b)); x.tabIndex = x === b ? 0 : -1; }); if (focus) b.focus(); }
  boutons.forEach(function (b, i) {
    b.addEventListener('click', function () { choisir(b); });
    b.addEventListener('keydown', function (ev) { var d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[ev.key]; if (d) { ev.preventDefault(); choisir(boutons[(i + d + boutons.length) % boutons.length], true); } });
  });
  var garde = M.pref('voirComme'); choisir(boutons.filter(function (b) { return b.dataset.role === garde; })[0] || boutons[0]);

  Array.prototype.forEach.call(D.querySelectorAll('[data-entrer]'), function (b) {
    b.addEventListener('click', function () {
      if (parti) return; parti = true; M.pref('voirComme', role === 'administrateur' ? null : role); R.classList.add('entre'); collier.partir(); b.setAttribute('aria-busy', 'true');
      setTimeout(function () { location.href = 'index.html#/accueil'; }, A.calme() ? 0 : 480);
    });
  });
  addEventListener('pageshow', function (ev) { if (ev.persisted) { parti = false; R.classList.remove('entre'); collier.revenir(); } });
  A.premiere();
})();
