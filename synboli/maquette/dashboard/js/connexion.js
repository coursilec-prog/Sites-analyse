/* Synboli, écran de connexion de la version livrée
   Démonstration : aucun champ ne reçoit de saisie, rien n'est envoyé ; les deux boutons ouvrent le tableau de bord avec le rôle choisi. */
(function () {
  'use strict';
  var M = window.Magasin, D = document, R = D.documentElement, CALME = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var hote = D.getElementById('galaxie'), role = 'administrateur', galaxie = null, parti = false;

  /* la même galaxie que la vue d'ensemble : un point par texte du site, un anneau par image */
  fetch('../assets/data/contenu.json').then(function (r) { return r.json(); }).catch(function () { return { pages: [] }; }).then(function (j) {
    var ordre = [], par = {}, textes = 0, images = 0;
    j.pages.forEach(function (p) {
      if (!par[p.groupe]) { par[p.groupe] = { nom: p.groupe, points: [] }; ordre.push(p.groupe); }
      (p.sections || []).forEach(function (s) { (s.champs || []).forEach(function (c) { var im = c.type === 'image' || c.type === 'img'; if (im) images++; else textes++; par[p.groupe].points.push({ page: p.id, cle: c.cle, image: im }); }); });
    });
    if (window.Galaxie && ordre.length) galaxie = window.Galaxie(hote, { groupes: ordre.map(function (k) { return par[k]; }), etiquettes: false, tour: true, bord: -innerHeight * .04, ampleur: innerWidth < 881 ? .78 : .46, inclinaison: .74 });
    if (!textes) return;
    var n = function (x) { return new Intl.NumberFormat('fr-FR').format(x).replace(/\s/g, '\u202f'); };
    D.getElementById('mesures').innerHTML = [['Pages', j.pages.length], ['Textes', textes], ['Images', images], ['Langues', 2]].map(function (x) { return '<div><dt>' + x[0] + '</dt><dd>' + n(x[1]) + '</dd></div>'; }).join('');
  });

  function peindre(t) {
    R.dataset.theme = t; try { localStorage.setItem('synboli.tableau.theme', t); } catch (e) { /* stockage refusé */ }
    var b = D.getElementById('theme'); b.setAttribute('aria-label', t === 'sombre' ? 'Passer en clair' : 'Passer en sombre');
    b.innerHTML = '<svg class="ic" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (t === 'sombre' ? '<circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600 7 7M17 17l1.400 1.400M18.400 5.600 17 7M7 17l-1.400 1.400"/>' : '<path d="M19.500 14.200A8 8 0 0 1 9.800 4.500a8 8 0 1 0 9.700 9.700z"/>') + '</svg>';
    D.querySelector('meta[name=theme-color]').content = t === 'sombre' ? '#191a24' : '#f7f7f8';
    D.dispatchEvent(new CustomEvent('tableau:theme', { detail: t }));
  }
  peindre(R.dataset.theme === 'clair' ? 'clair' : 'sombre');
  D.getElementById('theme').addEventListener('click', function () {
    var t = R.dataset.theme === 'sombre' ? 'clair' : 'sombre'; if (D.startViewTransition && !CALME) D.startViewTransition(function () { peindre(t); }); else peindre(t);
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
      if (parti) return; parti = true; M.pref('voirComme', role === 'administrateur' ? null : role); R.classList.add('entre'); b.setAttribute('aria-busy', 'true');
      setTimeout(function () { location.href = 'index.html#/accueil'; }, CALME ? 0 : 560);
    });
  });
  addEventListener('pageshow', function (ev) { if (ev.persisted) { parti = false; R.classList.remove('entre'); } });
})();
