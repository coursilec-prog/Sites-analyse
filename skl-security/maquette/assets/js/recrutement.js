/* ==========================================================================
   SKL Security — page « Recrutement »
   Compléments du formulaire de candidature (démonstration : aucun envoi,
   aucun fichier transmis). La validation commune reste celle de main.js.
   1. Disponibilités : au moins une case cochée
   2. Pièces jointes : nom et poids du fichier, format et taille contrôlés
   ========================================================================== */
(function () {
  'use strict';

  var form = document.querySelector('form[data-candidature]');
  if (!form) return;
  var each = function (liste, fn) { Array.prototype.forEach.call(liste, fn); };

  /* ------------------------------------------------------------------
     1. Groupe de cases obligatoire
     <fieldset class="choix champ" data-groupe-requis> … </fieldset>
     Tant qu'aucune case n'est cochée, toutes deviennent obligatoires
     juste avant la validation commune (écouteur en phase de capture).
     ------------------------------------------------------------------ */
  var groupes = form.querySelectorAll('[data-groupe-requis]');
  function cases(groupe) { return groupe.querySelectorAll('input[type="checkbox"]'); }
  function auMoinsUne(groupe) {
    return Array.prototype.some.call(cases(groupe), function (c) { return c.checked; });
  }
  function majGroupe(groupe) {
    var ok = auMoinsUne(groupe);
    each(cases(groupe), function (c) {
      c.required = !ok;
      if (ok) c.setAttribute('aria-invalid', 'false');
    });
    if (ok) groupe.classList.remove('est-invalide');
  }
  document.addEventListener('submit', function (e) {
    if (e.target === form) each(groupes, majGroupe);
  }, true);
  each(groupes, function (groupe) {
    groupe.addEventListener('change', function () { if (auMoinsUne(groupe)) majGroupe(groupe); });
  });

  /* ------------------------------------------------------------------
     2. Zones de dépôt de fichiers
     <label class="recrut-fichier__zone" data-fichier><input type="file" accept="…"> … </label>
     ------------------------------------------------------------------ */
  var TAILLE_MAX = 5 * 1024 * 1024;
  function taille(octets) {
    if (octets < 1024 * 1024) return Math.max(1, Math.round(octets / 1024)) + ' Ko';
    return (octets / (1024 * 1024)).toFixed(1).replace('.', ',') + ' Mo';
  }

  each(form.querySelectorAll('[data-fichier]'), function (zone) {
    var input = zone.querySelector('input[type="file"]');
    var nom = zone.querySelector('[data-fichier-nom]');
    var aide = zone.querySelector('small');
    var champ = zone.closest('.champ');
    var erreur = champ ? champ.querySelector('.champ__erreur') : null;
    if (!input || !nom || !aide) return;
    var nomInitial = nom.textContent;
    var aideInitiale = aide.textContent;
    var extensions = (input.getAttribute('accept') || '').toLowerCase().split(',')
      .map(function (s) { return s.trim(); })
      .filter(function (s) { return s.charAt(0) === '.'; });

    function extensionAcceptee(fichier) {
      var n = fichier.name.toLowerCase();
      return !extensions.length || extensions.some(function (ext) { return n.slice(-ext.length) === ext; });
    }
    function afficher() {
      var f = input.files && input.files[0];
      zone.classList.toggle('a-fichier', !!f);
      nom.textContent = f ? f.name : nomInitial;
      aide.textContent = f ? taille(f.size) + ' · cliquez pour remplacer' : aideInitiale;
    }
    function refuser(message) {
      input.value = '';
      afficher();
      if (erreur) erreur.textContent = message;
      if (champ) champ.classList.add('est-invalide');
      input.setAttribute('aria-invalid', 'true');
    }

    input.addEventListener('change', function () {
      var f = input.files && input.files[0];
      if (erreur && erreur.hasAttribute('data-erreur-defaut')) erreur.textContent = erreur.getAttribute('data-erreur-defaut');
      if (f && !extensionAcceptee(f)) {
        refuser('Format non accepté. Formats possibles : ' + extensions.map(function (e) { return e.slice(1).toUpperCase(); }).join(', ') + '.');
        return;
      }
      if (f && f.size > TAILLE_MAX) { refuser('Fichier trop volumineux : 5 Mo maximum.'); return; }
      afficher();
      if (f) {
        if (champ) champ.classList.remove('est-invalide');
        input.setAttribute('aria-invalid', 'false');
      }
    });

    ['dragenter', 'dragover'].forEach(function (type) {
      input.addEventListener(type, function () { zone.classList.add('est-survole'); });
    });
    ['dragleave', 'drop', 'blur'].forEach(function (type) {
      input.addEventListener(type, function () { zone.classList.remove('est-survole'); });
    });
  });
})();
