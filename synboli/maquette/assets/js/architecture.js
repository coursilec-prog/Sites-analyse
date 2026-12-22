/* Synboli, architecture du cahier des charges (chargé par le pied de chaque page, avec defer, après main.js)

   1. Lettre d'information (form data-infolettre, dans le pied et sur news.html) : rien n'est envoyé ni gardé,
      le formulaire vérifie l'adresse et affiche l'un des messages écrits dans le HTML (data-cas : vide, format, ok)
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
      montrer('ok');
      champ.value = '';
    });
    champ.addEventListener('input', function () {
      if (form.classList.contains('est-en-erreur')) montrer('');
    });
  });

  /* 2. Actualités : filtre par type */

  var registre = doc.querySelector('[data-actus]');
  if (registre) {
    var boutons = tous('[data-actus-filtre]', registre);
    var lignes = tous('[data-actu-type]', registre);
    var annees = tous('[data-actus-annee]', registre);
    var etat = registre.querySelector('[data-actus-etat]');
    var vide = registre.querySelector('[data-actus-vide]');
    var remplir = function (modele, n) { return String(modele || '').replace('{n}', n); };

    /* nombre d'entrées par type, écrit dans chaque bouton */
    boutons.forEach(function (b) {
      var type = b.getAttribute('data-actus-filtre');
      var compte = b.querySelector('[data-actus-compte]');
      if (!compte) return;
      var n = type === 'all' ? lignes.length : lignes.filter(function (l) { return l.getAttribute('data-actu-type') === type; }).length;
      compte.textContent = String(n).padStart(2, '0');
    });

    var filtrer = function (type) {
      var visibles = 0;
      lignes.forEach(function (l) {
        var garde = type === 'all' || l.getAttribute('data-actu-type') === type;
        l.hidden = !garde;
        if (garde) visibles++;
      });
      annees.forEach(function (a) {
        var n = tous('[data-actu-type]', a).filter(function (l) { return !l.hidden; }).length;
        a.hidden = !n;
        var compte = a.querySelector('[data-actus-annee-compte]');
        if (compte) compte.textContent = remplir(compte.getAttribute(n === 1 ? 'data-un' : 'data-plusieurs'), n);
      });
      boutons.forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-actus-filtre') === type ? 'true' : 'false'); });
      if (etat) etat.textContent = remplir(etat.getAttribute(visibles === 1 ? 'data-un' : 'data-plusieurs'), visibles);
      if (vide) vide.hidden = visibles > 0;
      if (window.ScrollTrigger && window.ScrollTrigger.refresh) window.ScrollTrigger.refresh();
    };

    boutons.forEach(function (b) {
      b.addEventListener('click', function () { filtrer(b.getAttribute('data-actus-filtre')); });
    });
    filtrer('all');
  }
})();
