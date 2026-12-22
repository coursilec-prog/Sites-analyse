/* Synboli, architecture du cahier des charges (chargé par le pied de chaque page, avec defer, après main.js)

   1. Lettre d'information (form data-infolettre, dans le pied et sur news.html) : rien n'est envoyé, l'adresse vérifiée est gardée
      dans ce navigateur (SynboliContenu.inscrire, lue par le tableau de bord) ; messages écrits dans le HTML (data-cas : vide, format, ok, refus)
   2. Actualités (news.html) : filtre par type, boutons data-actus-filtre, lignes data-actu-type, groupes data-actus-annee

   Aucun texte visible n'est écrit ici : les messages et les modèles de phrase sont dans le HTML */
(function () {
  'use strict';

  var doc = document;
  function tous(s, r) { return Array.prototype.slice.call((r || doc).querySelectorAll(s)); }

  /* 1. Lettre d'information */

  var ADRESSE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  tous('[data-infolettre]').forEach(function (form) {
    var champ = form.querySelector('input[type="email"]');
    var zone = form.querySelector('[data-infolettre-message]');
    if (!champ || !zone) return;
    var cas = tous('[data-cas]', zone);
    function montrer(nom) {
      cas.forEach(function (c) { c.hidden = c.getAttribute('data-cas') !== nom; });
      form.classList.toggle('est-en-erreur', nom === 'vide' || nom === 'format');
      form.classList.toggle('est-inscrite', nom === 'ok');
      if (nom === 'vide' || nom === 'format') champ.setAttribute('aria-invalid', 'true'); else champ.removeAttribute('aria-invalid');
    }
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var valeur = champ.value.trim();
      if (!valeur) { montrer('vide'); champ.focus(); return; }
      if (!ADRESSE.test(valeur)) { montrer('format'); champ.focus(); return; }
      var api = window.SynboliContenu, recu = api && api.inscrire(valeur, form.closest('.pied') ? 'pied' : 'actualites');
      montrer(recu && recu.garde ? 'ok' : 'refus');
      champ.value = '';
    });
    champ.addEventListener('input', function () {
      if (form.classList.contains('est-en-erreur')) montrer('');
    });
  });

  /* 2. Actualités : filtre par type, remonté quand le tableau de bord refait la liste (évènement synboli:contenu) */

  var registre = doc.querySelector('[data-actus]');
  if (registre) {
    var etat = registre.querySelector('[data-actus-etat]');
    var vide = registre.querySelector('[data-actus-vide]');
    var courant = 'all';
    var remplir = function (modele, n) { return String(modele || '').replace('{n}', n); };
    var boutons = function () { return tous('[data-actus-filtre]', registre); };
    var lignes = function () { return tous('[data-actu-type]', registre); };

    /* nombre d'entrées par type, écrit dans chaque bouton */
    var compter = function () {
      var types = lignes().map(function (l) { return l.getAttribute('data-actu-type'); });
      boutons().forEach(function (b) {
        var type = b.getAttribute('data-actus-filtre'), compte = b.querySelector('[data-actus-compte]');
        if (compte) compte.textContent = String(type === 'all' ? types.length : types.filter(function (t) { return t === type; }).length);
      });
    };

    var filtrer = function (type) {
      var visibles = 0;
      courant = type;
      lignes().forEach(function (l) {
        var garde = type === 'all' || l.getAttribute('data-actu-type') === type;
        l.hidden = !garde;
        if (garde) visibles++;
      });
      tous('[data-actus-annee]', registre).forEach(function (a) {
        var n = tous('[data-actu-type]', a).filter(function (l) { return !l.hidden; }).length;
        a.hidden = !n;
        var compte = a.querySelector('[data-actus-annee-compte]');
        if (compte) compte.textContent = remplir(compte.getAttribute(n === 1 ? 'data-un' : 'data-plusieurs'), n);
      });
      boutons().forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-actus-filtre') === type ? 'true' : 'false'); });
      if (etat) etat.textContent = remplir(etat.getAttribute(visibles === 1 ? 'data-un' : 'data-plusieurs'), visibles);
      if (vide) vide.hidden = visibles > 0;
      if (window.ScrollTrigger && window.ScrollTrigger.refresh) window.ScrollTrigger.refresh();
    };

    registre.addEventListener('click', function (e) {
      var b = e.target.closest('[data-actus-filtre]');
      if (!b) return;
      registre.parentNode.classList.add('est-filtre');
      filtrer(b.getAttribute('data-actus-filtre'));
    });
    compter();
    filtrer('all');
    doc.addEventListener('synboli:contenu', function () {
      compter();
      filtrer(boutons().some(function (b) { return b.getAttribute('data-actus-filtre') === courant; }) ? courant : 'all');
    });
  }
})();
