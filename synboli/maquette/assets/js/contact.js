/* Synboli, script des pages Carrières et Contact (chargé après le pied, avec defer)

   1. Outils
   2. Carrières : filtre des postes par équipe, curseur glissant, chaîne des postes, poste ouvert par son ancre
   3. Contact : choix du sujet, conseils, validation accessible, message prêt dans la messagerie (mailto), copie

   Aucun texte visible n'est écrit ici : les messages viennent du HTML (éléments masqués, attributs data-…)
   Avec ?capture=1 ou si l'on réduit les animations, rien ne glisse : tout est posé à l'état final
*/
(function () {
  'use strict';

  /* 1. Outils */

  var doc = document;
  var DEUX_POINTS = doc.documentElement.lang === 'fr' ? '\u00a0: ' : ': ';
  function tous(selecteur, racine) { return Array.prototype.slice.call((racine || doc).querySelectorAll(selecteur)); }
  function remplir(modele, valeurs) {
    return String(modele || '').replace(/\{(\w+)\}/g, function (m, cle) { return valeurs[cle] != null ? valeurs[cle] : ''; });
  }

  /* 2. Carrières */

  function carrieres(S) {
    var outils = doc.querySelector('[data-outils]');
    var filtre = doc.querySelector('[data-filtre]');
    var liste = doc.querySelector('[data-postes]');
    var chaine = doc.querySelector('[data-chaine]');
    var statut = doc.querySelector('[data-filtre-statut]');
    var calme = S.capture || S.reduit;

    /* un poste s'ouvre si l'adresse le désigne (careers.html#senior-chemist) */
    function ouvrirAncre() {
      var id = decodeURIComponent(location.hash.slice(1));
      var cible = id && doc.getElementById(id);
      if (cible && cible.tagName === 'DETAILS') {
        var ligne = cible.closest('li');
        if (ligne && ligne.hidden) choisir('tout');
        cible.open = true;
      }
    }

    tous('details.car-poste').forEach(function (d) {
      d.addEventListener('toggle', function () {
        if (d.open && d.id && history.replaceState) history.replaceState(history.state, '', '#' + d.id);
      });
    });

    if (!filtre || !liste) { ouvrirAncre(); return; }

    var boutons = tous('button[data-equipe]', filtre);
    var curseur = filtre.querySelector('[data-curseur]');
    var lignes = tous(':scope > li[data-equipe]', liste);
    var courante = 'tout';

    function boutonActif() {
      return boutons.filter(function (b) { return b.getAttribute('aria-pressed') === 'true'; })[0] || boutons[0];
    }

    /* le curseur encre suit la pilule choisie, même quand la rangée passe sur deux lignes */
    function placer(instant) {
      if (!curseur) return;
      var b = boutonActif();
      if (instant) filtre.classList.add('sans-transition');
      curseur.style.width = b.offsetWidth + 'px';
      curseur.style.height = b.offsetHeight + 'px';
      curseur.style.transform = 'translate(' + b.offsetLeft + 'px,' + b.offsetTop + 'px)';
      if (instant) {
        curseur.getBoundingClientRect();
        requestAnimationFrame(function () { filtre.classList.remove('sans-transition'); });
      }
      filtre.classList.add('est-pret');
    }

    function choisir(equipe, annoncer) {
      courante = equipe;
      boutons.forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-equipe') === equipe)); });
      var visibles = 0;
      lignes.forEach(function (li) {
        var garde = equipe === 'tout' || li.getAttribute('data-equipe') === equipe;
        var etaitCache = li.hidden;
        li.hidden = !garde;
        if (garde) {
          visibles += 1;
          if (etaitCache && !calme) {
            li.classList.remove('est-entree');
            void li.offsetWidth;
            li.classList.add('est-entree');
          }
        }
      });
      if (chaine) {
        if (equipe === 'tout') chaine.removeAttribute('data-filtre'); else chaine.setAttribute('data-filtre', equipe);
      }
      if (statut && annoncer) {
        statut.textContent = remplir(statut.getAttribute(visibles === 1 ? 'data-un' : 'data-plusieurs'), { n: visibles });
      }
      placer(calme);
    }

    boutons.forEach(function (b) {
      b.addEventListener('click', function () {
        var equipe = b.getAttribute('data-equipe');
        if (equipe !== courante) choisir(equipe, true);
      });
    });

    lignes.forEach(function (li) {
      li.addEventListener('animationend', function () { li.classList.remove('est-entree'); });
    });

    if (outils) outils.hidden = false;
    placer(true);
    window.addEventListener('resize', function () { placer(true); });
    if (doc.fonts && doc.fonts.ready) doc.fonts.ready.then(function () { placer(true); });

    ouvrirAncre();
    window.addEventListener('hashchange', ouvrirAncre);
  }

  /* 3. Contact */

  function contact(S) {
    var form = doc.querySelector('[data-contact]');
    if (!form) return;

    var sujet = form.querySelector('#c-sujet');
    var message = form.querySelector('#c-message');
    var compte = form.querySelector('[data-compte]');
    var resume = doc.querySelector('[data-resume]');
    var resumeTitre = doc.querySelector('[data-resume-titre]');
    var resumeListe = doc.querySelector('[data-resume-liste]');
    var envoye = doc.querySelector('[data-envoye]');
    var conseils = tous('[data-conseil]', form);
    var tentative = false;
    var dernier = null;
    var calme = S.capture || S.reduit;
    var MOTIF_COURRIEL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

    /* champs contrôlés : ceux qui portent required ou data-min */
    var controles = tous('input, select, textarea', form).filter(function (c) {
      return c.required || c.hasAttribute('data-min');
    });

    function erreurDe(champ) { return doc.getElementById(champ.id + '-erreur'); }

    function verifier(champ) {
      var v = champ.value.trim();
      if (champ.required && !v) return 'vide';
      if (v && champ.type === 'email' && !MOTIF_COURRIEL.test(v)) return 'format';
      var min = parseInt(champ.getAttribute('data-min'), 10);
      if (v && min && v.length < min) return 'court';
      return null;
    }

    function montrer(champ, cas) {
      var boite = erreurDe(champ);
      if (!boite) return;
      if (cas) {
        tous('[data-cas]', boite).forEach(function (s) { s.hidden = s.getAttribute('data-cas') !== cas; });
        boite.hidden = false;
        champ.setAttribute('aria-invalid', 'true');
        champ.setAttribute('aria-describedby', boite.id);
      } else {
        boite.hidden = true;
        champ.removeAttribute('aria-invalid');
        champ.removeAttribute('aria-describedby');
      }
    }

    function texteErreur(champ) {
      var boite = erreurDe(champ);
      var visible = boite && tous('[data-cas]', boite).filter(function (s) { return !s.hidden; })[0];
      return visible ? visible.textContent.trim() : '';
    }

    /* contrôle à la sortie d'un champ déjà touché, puis en direct tant qu'il est en erreur */
    controles.forEach(function (champ) {
      var touche = false;
      champ.addEventListener('input', function () {
        touche = true;
        if (champ.getAttribute('aria-invalid') === 'true') {
          montrer(champ, verifier(champ));
          if (tentative) majResume(false);
        }
      });
      champ.addEventListener('change', function () { touche = true; });
      champ.addEventListener('blur', function () {
        if (touche || tentative) {
          montrer(champ, verifier(champ));
          if (tentative) majResume(false);
        }
      });
    });

    function majResume(focaliser) {
      if (!resume) return;
      var fautifs = controles.filter(function (c) { return c.getAttribute('aria-invalid') === 'true'; });
      if (!fautifs.length) { resume.hidden = true; return; }
      resumeTitre.textContent = remplir(resumeTitre.getAttribute(fautifs.length === 1 ? 'data-un' : 'data-plusieurs'), { n: fautifs.length });
      resumeListe.textContent = '';
      fautifs.forEach(function (c) {
        var li = doc.createElement('li');
        var a = doc.createElement('a');
        a.href = '#' + c.id;
        a.textContent = texteErreur(c);
        a.addEventListener('click', function (e) {
          e.preventDefault();
          c.focus({ preventScroll: true });
          c.scrollIntoView({ block: 'center', behavior: calme ? 'auto' : 'smooth' });
        });
        li.appendChild(a);
        resumeListe.appendChild(li);
      });
      resume.hidden = false;
      if (focaliser) {
        resume.focus({ preventScroll: true });
        resume.scrollIntoView({ block: 'center', behavior: calme ? 'auto' : 'smooth' });
      }
    }

    /* sujet : conseil adapté (constructeur de défi, carrières) */
    var boiteConseils = form.querySelector('[data-conseils]');
    var statutConseil = form.querySelector('[data-conseil-statut]');
    function majConseils() {
      var visible = null;
      conseils.forEach(function (c) {
        c.hidden = c.getAttribute('data-conseil') !== sujet.value;
        if (!c.hidden) visible = c;
      });
      if (boiteConseils) boiteConseils.hidden = !visible;
      if (statutConseil) statutConseil.textContent = visible ? visible.querySelector('p').textContent : '';
    }
    sujet.addEventListener('change', majConseils);
    majConseils();

    /* compteur de caractères du message */
    function majCompte() {
      if (!compte) return;
      var n = message.value.length;
      var max = parseInt(message.getAttribute('maxlength'), 10) || 0;
      compte.textContent = remplir(compte.getAttribute('data-modele'), { n: n });
      compte.classList.toggle('est-proche', max > 0 && n > max * .9);
    }
    message.addEventListener('input', majCompte);
    majCompte();

    /* un sujet peut être choisi depuis la carte « Write to the team » ou par l'adresse (contact.html?topic=careers) */
    function choisirSujet(valeur) {
      var existe = tous('option', sujet).some(function (o) { return o.value === valeur; });
      if (!existe) return false;
      sujet.value = valeur;
      montrer(sujet, null);
      majConseils();
      return true;
    }
    tous('[data-choisir-sujet]').forEach(function (lien) {
      lien.addEventListener('click', function (e) {
        if (!choisirSujet(lien.getAttribute('data-choisir-sujet'))) return;
        e.preventDefault();
        var section = doc.getElementById('message');
        if (section) section.scrollIntoView({ behavior: calme ? 'auto' : 'smooth' });
        var premier = controles.filter(function (c) { return !c.value.trim(); })[0] || message;
        setTimeout(function () { premier.focus({ preventScroll: true }); }, calme ? 0 : 450);
      });
    });
    try {
      var parametre = new URLSearchParams(location.search).get('topic');
      if (parametre) choisirSujet(parametre);
    } catch (err) { /* adresse illisible : rien à préremplir */ }

    /* composition du courriel : destinataire, sujet et corps viennent des modèles posés sur le formulaire */
    function valeurDe(champ) {
      if (champ.tagName === 'SELECT') return champ.value ? champ.options[champ.selectedIndex].text.trim() : '';
      return champ.value.trim();
    }

    function composer() {
      var choisi = sujet.options[sujet.selectedIndex];
      var a = (choisi && choisi.getAttribute('data-destinataire')) || form.getAttribute('data-destinataire');
      var nom = valeurDe(form.querySelector('#c-nom'));
      var societe = valeurDe(form.querySelector('#c-societe'));
      var titre = remplir(form.getAttribute(societe ? 'data-sujet-societe' : 'data-sujet'), { topic: valeurDe(sujet), name: nom, company: societe });
      var details = tous('[data-libelle]', form).filter(function (c) { return c !== message && valeurDe(c); }).map(function (c) {
        return c.getAttribute('data-libelle') + DEUX_POINTS + valeurDe(c);
      });
      var lignes = [form.getAttribute('data-salutation'), '', message.value.trim(), '', details.join('\r\n'), '', form.getAttribute('data-signature')];
      var corps = lignes.join('\r\n');
      return {
        a: a,
        sujet: titre,
        corps: corps,
        lien: 'mailto:' + a + '?subject=' + encodeURIComponent(titre) + '&body=' + encodeURIComponent(corps)
      };
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      tentative = true;
      controles.forEach(function (c) { montrer(c, verifier(c)); });
      var fautifs = controles.filter(function (c) { return c.getAttribute('aria-invalid') === 'true'; });
      if (fautifs.length) { majResume(true); return; }
      if (resume) resume.hidden = true;

      dernier = composer();
      if (envoye) {
        envoye.querySelector('[data-envoye-a]').textContent = dernier.a;
        envoye.querySelector('[data-envoye-sujet]').textContent = dernier.sujet;
        envoye.querySelector('[data-envoye-lien]').href = dernier.lien;
        etatCopie(false);
        form.hidden = true;
        envoye.hidden = false;
        envoye.focus({ preventScroll: true });
        envoye.scrollIntoView({ block: 'start', behavior: calme ? 'auto' : 'smooth' });
      }
      if (!S.capture) window.location.href = dernier.lien;
    });

    /* message prêt : copier, ou revenir au formulaire pour le modifier */
    var copier = envoye && envoye.querySelector('[data-copier]');
    function etatCopie(fait) {
      if (!copier) return;
      copier.classList.toggle('est-copie', fait);
      copier.querySelector('[data-copier-repos]').hidden = fait;
      copier.querySelector('[data-copier-fait]').hidden = !fait;
    }
    if (copier) {
      copier.addEventListener('click', function () {
        if (!dernier) return;
        var cleA = envoye.querySelector('[data-envoye-cle="a"]').textContent.trim();
        var cleSujet = envoye.querySelector('[data-envoye-cle="sujet"]').textContent.trim();
        var texte = cleA + DEUX_POINTS + dernier.a + '\r\n' + cleSujet + DEUX_POINTS + dernier.sujet + '\r\n\r\n' + dernier.corps;
        function reussi() { etatCopie(true); setTimeout(function () { etatCopie(false); }, 2400); }
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(texte).then(reussi, function () { copieDeSecours(texte) && reussi(); });
        } else if (copieDeSecours(texte)) {
          reussi();
        }
      });
    }
    function copieDeSecours(texte) {
      var zone = doc.createElement('textarea');
      zone.value = texte;
      zone.setAttribute('readonly', '');
      zone.style.position = 'fixed';
      zone.style.opacity = '0';
      doc.body.appendChild(zone);
      zone.select();
      var ok = false;
      try { ok = doc.execCommand('copy'); } catch (err) { ok = false; }
      doc.body.removeChild(zone);
      return ok;
    }
    var modifier = envoye && envoye.querySelector('[data-modifier]');
    if (modifier) {
      modifier.addEventListener('click', function () {
        envoye.hidden = true;
        form.hidden = false;
        message.focus({ preventScroll: true });
        form.scrollIntoView({ block: 'start', behavior: calme ? 'auto' : 'smooth' });
      });
    }
  }

  function demarrer() {
    var S = window.Synboli || {};
    carrieres(S);
    contact(S);
  }
  if (window.Synboli) demarrer(); else doc.addEventListener('synboli:pret', demarrer, { once: true });
})();
