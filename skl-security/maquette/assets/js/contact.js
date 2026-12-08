/* ==========================================================================
   SKL Security, page Contact
   Demande de devis guidée en quatre étapes (démonstration : aucun envoi).
   main.js garde la validation des champs au fil de la saisie et l’envoi final ;
   ce script ajoute :
   1. le passage d’une étape à l’autre, avec la vérification de l’étape en cours
   2. la progression, le focus sur le titre de l’étape et le récapitulatif
   3. le champ Société réservé aux professionnels, la date à partir d’aujourd’hui
   4. le lien entre chaque champ et son message d’erreur, seulement quand il s’affiche
   ========================================================================== */
(function () {
  'use strict';

  var form = document.querySelector('form[data-devis]');
  if (!form) return;

  var each = function (liste, fn) { Array.prototype.forEach.call(liste, fn); };
  var etapes = Array.prototype.slice.call(form.querySelectorAll('[data-etape]'));
  var reperes = form.querySelectorAll('[data-repere]');
  var total = etapes.length;
  var courante = 1;

  /* ------------------------------------------------------------------
     Vérification d’un champ : mêmes règles que main.js
     ------------------------------------------------------------------ */
  var MOTIF_MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
  var MOTIF_TEL = /^(?:\+33\s?|0)[1-9](?:[\s.-]?\d{2}){4}$/;

  function verifier(champ) {
    if (champ.disabled) return true;
    var conteneur = champ.closest('.champ');
    var valeur = (champ.value || '').trim();
    var ok = true;
    if (champ.type === 'checkbox') ok = !champ.required || champ.checked;
    else if (champ.type === 'radio') ok = true;
    else if (champ.required && !valeur) ok = false;
    else if (valeur && champ.type === 'email') ok = MOTIF_MAIL.test(valeur);
    else if (valeur && champ.type === 'tel') ok = MOTIF_TEL.test(valeur.replace(/\s+/g, ' '));
    if (conteneur) {
      conteneur.classList.toggle('est-invalide', !ok);
      majDescription(conteneur);
    }
    champ.setAttribute('aria-invalid', String(!ok));
    return ok;
  }

  function verifierEtape(etape) {
    var premier = null;
    each(etape.querySelectorAll('input, select, textarea'), function (c) {
      if (!verifier(c) && !premier) premier = c;
    });
    return premier;
  }

  /* ------------------------------------------------------------------
     4. Message d’erreur relié au champ seulement quand il est visible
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
     1 et 2. Étapes, progression, focus
     ------------------------------------------------------------------ */
  var hauteurEntete = function () {
    var entete = document.querySelector('.entete');
    return entete ? entete.getBoundingClientRect().height : 0;
  };

  function afficher(numero, focaliser) {
    courante = numero;
    etapes.forEach(function (etape, i) { etape.hidden = (i + 1) !== numero; });
    each(reperes, function (repere) {
      var n = Number(repere.getAttribute('data-repere'));
      repere.classList.toggle('est-fait', n < numero);
      if (n === numero) repere.setAttribute('aria-current', 'step');
      else repere.removeAttribute('aria-current');
    });
    if (numero === total) composerRecap();
    if (!focaliser) return;
    if (form.getBoundingClientRect().top < hauteurEntete()) form.scrollIntoView({ block: 'start' });
    var titre = etapes[numero - 1].querySelector('.devis__titre');
    if (titre) titre.focus({ preventScroll: true });
  }

  function suivant() {
    var invalide = verifierEtape(etapes[courante - 1]);
    if (invalide) { invalide.focus(); return; }
    if (courante < total) afficher(courante + 1, true);
  }
  function precedent() {
    if (courante > 1) afficher(courante - 1, true);
  }

  form.addEventListener('click', function (e) {
    if (e.target.closest('[data-suivant]')) { e.preventDefault(); suivant(); }
    else if (e.target.closest('[data-precedent]')) { e.preventDefault(); precedent(); }
  });

  /* Entrée dans un champ d’une étape intermédiaire : passe à la suivante */
  form.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' || courante === total) return;
    var t = e.target;
    if (t.tagName !== 'INPUT' || t.type === 'checkbox' || t.type === 'radio') return;
    e.preventDefault();
    suivant();
  });

  /* Envoi : avant la dernière étape, l’envoi vaut « Continuer » ; à la dernière,
     toutes les étapes sont revérifiées avant de laisser main.js afficher le succès.
     Écouteur en phase de capture : il passe avant celui de main.js. */
  document.addEventListener('submit', function (e) {
    if (e.target !== form) return;
    if (courante < total) {
      e.preventDefault();
      e.stopPropagation();
      suivant();
      return;
    }
    for (var i = 0; i < total; i++) {
      var invalide = verifierEtape(etapes[i]);
      if (invalide) {
        e.preventDefault();
        e.stopPropagation();
        if (i + 1 !== courante) afficher(i + 1, false);
        invalide.focus();
        return;
      }
    }
  }, true);

  /* ------------------------------------------------------------------
     Récapitulatif de la dernière étape (texte composé ici, sans point)
     ------------------------------------------------------------------ */
  var recap = form.querySelector('[data-recap]');
  var recapListe = form.querySelector('[data-recap-liste]');

  function valeur(nom) {
    var c = form.elements[nom];
    return c && c.value ? String(c.value).trim() : '';
  }
  function libelleCoche(nom) {
    var c = form.querySelector('input[name="' + nom + '"]:checked');
    return c ? c.parentNode.textContent.trim() : '';
  }
  function heure(h) {
    var p = h.split(':');
    return Number(p[0]) + ' h' + (p[1] && p[1] !== '00' ? ' ' + p[1] : '');
  }
  function dateLongue(iso) {
    var p = iso.split('-');
    if (p.length !== 3) return iso;
    var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
    try {
      return d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    } catch (x) { return iso; }
  }

  function composerRecap() {
    if (!recap || !recapListe) return;
    var lignes = [];
    var type = form.elements.evenement;
    if (type && type.value) lignes.push(['Événement', type.options[type.selectedIndex].text]);
    if (valeur('date')) lignes.push(['Date', dateLongue(valeur('date'))]);
    var debut = valeur('debut'), fin = valeur('fin');
    if (debut && fin) lignes.push(['Horaires', 'de ' + heure(debut) + ' à ' + heure(fin)]);
    else if (debut) lignes.push(['Horaires', 'à partir de ' + heure(debut)]);
    else if (fin) lignes.push(['Horaires', 'jusqu’à ' + heure(fin)]);
    var invites = Number(valeur('invites'));
    if (invites > 0) lignes.push(['Personnes', invites.toLocaleString('fr-FR') + (invites > 1 ? ' personnes' : ' personne')]);
    if (valeur('lieu')) lignes.push(['Lieu', valeur('lieu')]);
    var acces = libelleCoche('acces');
    if (acces) lignes.push(['Accès', acces]);
    var alcool = form.elements.alcool;
    if (alcool) lignes.push(['Alcool', alcool.checked ? 'Servi' : 'Non servi']);
    var missions = Array.prototype.map.call(form.querySelectorAll('input[name="missions"]:checked'), function (c) {
      return c.parentNode.textContent.trim();
    });
    lignes.push(['Missions', missions.length ? missions.join(', ') : 'À définir ensemble']);

    while (recapListe.firstChild) recapListe.removeChild(recapListe.firstChild);
    lignes.forEach(function (l) {
      var dt = document.createElement('dt');
      var dd = document.createElement('dd');
      dt.textContent = l[0];
      dd.textContent = l[1];
      recapListe.appendChild(dt);
      recapListe.appendChild(dd);
    });
    recap.hidden = lignes.length === 0;
  }

  /* ------------------------------------------------------------------
     3. Société pour les professionnels, date à partir d’aujourd’hui
     ------------------------------------------------------------------ */
  var societe = form.querySelector('[data-champ-societe]');
  function majProfil() {
    if (!societe) return;
    var coche = form.querySelector('input[name="profil"]:checked');
    var pro = !coche || coche.value === 'professionnel';
    societe.hidden = !pro;
    var champ = societe.querySelector('input');
    if (champ) champ.disabled = !pro;
  }
  each(form.querySelectorAll('input[name="profil"]'), function (radio) {
    radio.addEventListener('change', majProfil);
  });
  majProfil();

  var date = form.querySelector('input[type="date"]');
  if (date) {
    var j = new Date();
    var deux = function (n) { return (n < 10 ? '0' : '') + n; };
    date.min = j.getFullYear() + '-' + deux(j.getMonth() + 1) + '-' + deux(j.getDate());
  }

  afficher(1, false);
})();
