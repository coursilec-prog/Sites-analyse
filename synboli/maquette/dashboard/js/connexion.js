/* Synboli, écran de connexion de la version livrée
   Démonstration : aucun champ ne reçoit de saisie, rien n'est envoyé ; les deux boutons ouvrent le tableau de bord avec le rôle choisi. */
(function () {
  'use strict';
  var M = window.Magasin, A = window.Ambiance, D = document, R = D.documentElement;
  var role = 'administrateur', parti = false, collier = window.Matiere.collier(D.getElementById('collier'));

  fetch('../assets/data/contenu.json').then(function (r) { return r.json(); }).catch(function () { return { pages: [] }; }).then(function (j) {
    var textes = 0, images = 0;
    j.pages.forEach(function (p) { (p.sections || []).forEach(function (s) { (s.champs || []).forEach(function (c) { if (c.type === 'image' || c.type === 'img') images++; else textes++; }); }); });
    if (!textes) return;
    var n = function (x) { return new Intl.NumberFormat('fr-FR').format(x).replace(/\s/g, '\u202f'); };
    D.getElementById('mesures').innerHTML = [['Pages', j.pages.length], ['Textes', textes], ['Images', images], ['Langues', 2]].map(function (x) { return '<div><dt>' + x[0] + '</dt><dd>' + n(x[1]) + '</dd></div>'; }).join('');
  });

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
