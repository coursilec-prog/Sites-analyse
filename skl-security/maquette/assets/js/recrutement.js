/* ==========================================================================
   SKL Security, page Recrutement
   Compléments du formulaire de candidature (démonstration : aucun envoi,
   aucun fichier transmis). main.js garde la validation des champs et l’envoi ;
   ce script ajoute :
   1. le groupe Disponibilités, valide dès qu’une case est cochée
   2. les zones de dépôt : nom et poids du fichier, format et poids contrôlés
   3. le lien entre chaque champ et son message d’erreur, seulement quand il s’affiche
   ========================================================================== */
(function () {
  'use strict';

  var form = document.querySelector('form[data-candidature]');
  if (!form) return;
  var each = function (liste, fn) { Array.prototype.forEach.call(liste, fn); };

  /* ------------------------------------------------------------------
     3. Message d’erreur relié au champ seulement quand il est visible
     ------------------------------------------------------------------ */
  var liens = [];
  each(form.querySelectorAll('.champ__erreur[id]'), function (erreur) {
    var conteneur = erreur.closest('.champ');
    if (!conteneur) return;
    each(conteneur.querySelectorAll('[aria-describedby]'), function (c) {
      var ids = c.getAttribute('aria-describedby').split(/\s+/);
      if (ids.indexOf(erreur.id) < 0) return;
      liens.push({ conteneur: conteneur, champ: c, id: erreur.id });
    });
  });
  function majDescription(conteneur) {
    var invalide = conteneur.classList.contains('est-invalide');
    liens.forEach(function (l) {
      if (l.conteneur !== conteneur) return;
      var ids = (l.champ.getAttribute('aria-describedby') || '').split(/\s+/).filter(function (id) {
        return id && id !== l.id;
      });
      if (invalide) ids.push(l.id);
      if (ids.length) l.champ.setAttribute('aria-describedby', ids.join(' '));
      else l.champ.removeAttribute('aria-describedby');
    });
  }
  liens.forEach(function (l) { majDescription(l.conteneur); });
  if ('MutationObserver' in window) {
    var observateur = new MutationObserver(function (mutations) {
      mutations.forEach(function (m) { majDescription(m.target); });
    });
    liens.forEach(function (l) { observateur.observe(l.conteneur, { attributes: true, attributeFilter: ['class'] }); });
  }

  /* ------------------------------------------------------------------
     1. Groupe de cases obligatoire
     <div class="champ" data-groupe-requis><fieldset class="choix"> … </fieldset> … </div>
     Tant qu’aucune case n’est cochée, toutes deviennent obligatoires juste
     avant la validation commune (écouteur en phase de capture)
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
     <div class="recrut-fichier" data-fichier><input type="file" accept="…"> … </div>
     ------------------------------------------------------------------ */
  var POIDS_MAX = 5 * 1024 * 1024;
  function poids(octets) {
    if (octets < 1024 * 1024) return Math.max(1, Math.round(octets / 1024)) + ' Ko';
    return (octets / (1024 * 1024)).toFixed(1).replace('.', ',') + ' Mo';
  }
  function enumerer(mots) {
    if (mots.length < 2) return mots.join('');
    return mots.slice(0, -1).join(', ') + ' ou ' + mots[mots.length - 1];
  }

  each(form.querySelectorAll('[data-fichier]'), function (zone) {
    var input = zone.querySelector('input[type="file"]');
    var nom = zone.querySelector('[data-fichier-nom]');
    var aide = zone.querySelector('[data-fichier-aide]');
    var champ = zone.closest('.champ');
    var erreur = champ ? champ.querySelector('.champ__erreur') : null;
    if (!input || !nom || !aide) return;
    var nomInitial = nom.textContent;
    var aideInitiale = aide.textContent;
    var extensions = (input.getAttribute('accept') || '').toLowerCase().split(',')
      .map(function (s) { return s.trim(); })
      .filter(function (s) { return s.charAt(0) === '.'; });
    var formats = [];
    extensions.forEach(function (ext) {
      var mot = ext.slice(1).toUpperCase();
      if (mot === 'JPEG') return;
      if (formats.indexOf(mot) < 0) formats.push(mot);
    });

    function extensionAcceptee(fichier) {
      var n = fichier.name.toLowerCase();
      return !extensions.length || extensions.some(function (ext) { return n.slice(-ext.length) === ext; });
    }
    function afficher() {
      var f = input.files && input.files[0];
      zone.classList.toggle('a-fichier', !!f);
      nom.textContent = f ? f.name : nomInitial;
      aide.textContent = f ? poids(f.size) + ', choisissez un autre fichier pour le remplacer' : aideInitiale;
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
        refuser('Format non accepté, choisissez un fichier ' + enumerer(formats));
        return;
      }
      if (f && f.size > POIDS_MAX) {
        refuser('Ce fichier dépasse 5 Mo, choisissez un fichier plus léger');
        return;
      }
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
