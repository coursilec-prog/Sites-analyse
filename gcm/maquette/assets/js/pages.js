/* Groupe GCM, script des pages institutionnelles

   1. Outils
   2. Sommaires : lien actif selon la section à l'écran
   3. Formulaires qui préparent un courriel (candidature et contact)
   4. Contact : questions et destinataire selon l'objet de la demande
   5. Réalisations : mur de photos, film, filtres, mise en page, visionneuse
   6. Carrières : trajet jusqu'au siège calculé par l'IGN
   7. Page introuvable

   Chaque partie ne s'active que si sa page contient les éléments attendus
*/
(function () {
  'use strict';

  function demarre() {
    var doc = document;
    var corps = doc.body;
    var G = window.GCM || {};
    var capture = !!G.capture;
    var reduit = !!G.reduit || capture;
    var ESP = ' ';

    /* 1. Outils */

    function un(s, c) { return (c || doc).querySelector(s); }
    function tous(s, c) { return Array.prototype.slice.call((c || doc).querySelectorAll(s)); }
    function icone(nom, classe) {
      return G.icone ? G.icone(nom, classe) : '<svg class="icone' + (classe ? ' ' + classe : '') + '" aria-hidden="true"><use href="#i-' + nom + '"/></svg>';
    }
    function echappe(t) {
      return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
    }
    /* Noms de lieux affichés sans tiret ni point */
    function propre(t) {
      return String(t || '').replace(/[\-‐-―−]/g, ' ').replace(/\./g, ' ').replace(/\s+/g, ' ').trim();
    }
    function sansAccent(t) { return String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); }
    function nombre(n, d) {
      if (G.nombre) return G.nombre(n, d);
      return Number(n).toFixed(d || 0).replace('.', ',');
    }
    function duree(min) {
      min = Math.max(1, Math.round(min));
      if (min < 60) return min + ESP + 'min';
      var h = Math.floor(min / 60), m = min % 60;
      return h + ESP + 'h' + (m ? ESP + (m < 10 ? '0' + m : m) : '');
    }
    function distance(km) { return (km < 100 ? nombre(km, 1) : nombre(Math.round(km))) + ESP + 'km'; }
    function parTrame(fn) {
      var attente = false;
      return function () {
        if (attente) return;
        attente = true;
        requestAnimationFrame(function () { attente = false; fn(); });
      };
    }

    /* 2. Sommaires */

    tous('[data-sommaire]').forEach(function (nav) {
      var liens = tous('a[href^="#"]', nav);
      var cibles = liens.map(function (a) { return doc.getElementById(a.getAttribute('href').slice(1)); });
      var actif = -1;
      function actualise() {
        var ligne = window.innerHeight * 0.32;
        var i = -1;
        cibles.forEach(function (c, k) { if (c && c.getBoundingClientRect().top - ligne <= 0) i = k; });
        if (window.innerHeight + window.scrollY >= doc.documentElement.scrollHeight - 4 && cibles[cibles.length - 1]) {
          var derniere = cibles[cibles.length - 1].getBoundingClientRect();
          if (derniere.top < window.innerHeight) i = cibles.length - 1;
        }
        if (i === actif) return;
        actif = i;
        liens.forEach(function (a, k) {
          if (k === i) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
        });
        var a = liens[i];
        var liste = a && a.parentNode && a.parentNode.parentNode;
        if (liste && liste.scrollWidth > liste.clientWidth + 2) {
          liste.scrollTo({ left: Math.max(0, a.offsetLeft - 24), behavior: reduit ? 'auto' : 'smooth' });
        }
      }
      window.addEventListener('scroll', parTrame(actualise), { passive: true });
      window.addEventListener('resize', parTrame(actualise));
      actualise();
    });

    /* 3. Formulaires qui préparent un courriel */

    var MESSAGES = {
      nom: 'Indiquez votre nom et votre prénom',
      telephone: 'Indiquez un numéro de téléphone à 10 chiffres',
      courriel: 'Vérifiez l’adresse de courriel, par exemple prenom@exemple.fr',
      metier: 'Choisissez le métier visé',
      objet: 'Choisissez l’objet de votre demande'
    };

    function valeurChamp(form, nom) {
      var c = form.elements[nom];
      return c && c.value ? c.value.trim() : '';
    }
    function cases(conteneur, nom) {
      return tous('input[type="checkbox"]', conteneur).filter(function (c) {
        return c.name === nom && c.checked && !c.disabled;
      }).map(function (c) { return c.value; });
    }
    function signale(champ, message) {
      var id = champ.getAttribute('aria-describedby');
      var zone = id ? doc.getElementById(id.split(' ')[0]) : null;
      if (message) {
        champ.setAttribute('aria-invalid', 'true');
        if (zone) { zone.textContent = message; zone.hidden = false; }
      } else {
        champ.removeAttribute('aria-invalid');
        if (zone) { zone.textContent = ''; zone.hidden = true; }
      }
    }
    function chiffres(t) { return (t.match(/\d/g) || []).length; }
    function courrielValide(t) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(t); }

    function copie(texte, bouton) {
      function fait() {
        bouton.innerHTML = icone('coche') + 'Message copié';
        setTimeout(function () { bouton.innerHTML = icone('lien') + 'Copier le message'; }, 2600);
      }
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(texte).then(fait, function () { secours(); });
      } else secours();
      function secours() {
        var zone = doc.createElement('textarea');
        zone.value = texte;
        zone.setAttribute('readonly', '');
        zone.style.position = 'fixed';
        zone.style.opacity = '0';
        corps.appendChild(zone);
        zone.select();
        try { doc.execCommand('copy'); fait(); } catch (e) {}
        corps.removeChild(zone);
      }
    }

    function prepareCourriel(form, prefixe, destinataire, sujet, lignes, consigne) {
      var corpsMessage = lignes.join('\r\n');
      var adresse = 'mailto:' + destinataire + '?subject=' + encodeURIComponent(sujet) + '&body=' + encodeURIComponent(corpsMessage);
      var retour = un('[data-courriel-retour]', form);
      if (retour) {
        retour.innerHTML =
          '<div class="encart">' + icone('coche') +
            '<div class="' + prefixe + '-retour__texte">' +
              '<p class="encart__titre">Votre courriel est prêt</p>' +
              '<p>Votre messagerie s’ouvre avec un message adressé à ' + echappe(destinataire) + consigne + '</p>' +
              '<p>Rien ne s’est ouvert' + ESP + '? Copiez le texte et envoyez le depuis votre messagerie habituelle</p>' +
              '<div class="' + prefixe + '-retour__actions">' +
                '<button type="button" class="' + prefixe + '-retour__copier">' + icone('lien') + 'Copier le message</button>' +
                '<a class="lien" href="' + echappe(adresse) + '">Écrire à ' + echappe(destinataire) + '</a>' +
              '</div>' +
            '</div>' +
          '</div>';
        un('.' + prefixe + '-retour__copier', retour).addEventListener('click', function () {
          copie('À' + ESP + ': ' + destinataire + '\r\nObjet' + ESP + ': ' + sujet + '\r\n\r\n' + corpsMessage, this);
        });
      }
      if (!capture) window.location.href = adresse;
    }

    function ligne(libelle, valeur) { return valeur ? libelle + ESP + ': ' + valeur : null; }
    function nettoie(lignes) {
      var sortie = [];
      lignes.forEach(function (l) {
        if (l === null || l === undefined) return;
        if (l === '' && (sortie.length === 0 || sortie[sortie.length - 1] === '')) return;
        sortie.push(l);
      });
      while (sortie.length && sortie[sortie.length - 1] === '') sortie.pop();
      return sortie;
    }

    tous('form[data-courriel]').forEach(function (form) {
      var type = form.getAttribute('data-courriel');
      var prefixe = type === 'candidature' ? 'recru' : 'contact';

      form.addEventListener('input', function (e) {
        var c = e.target;
        if (c.getAttribute && c.getAttribute('aria-invalid') === 'true') signale(c, '');
      });
      form.addEventListener('change', function (e) {
        var c = e.target;
        if (c.name === 'objet') {
          tous('input[name="objet"]', form).forEach(function (r) { signale(r, ''); });
        } else if (c.getAttribute && c.getAttribute('aria-invalid') === 'true') signale(c, '');
      });

      form.addEventListener('submit', function (e) {
        e.preventDefault();
        var erreurs = [];
        function verifie(nom, test, message) {
          var champ = form.elements[nom];
          if (!champ) return;
          if (test(valeurChamp(form, nom))) signale(champ, '');
          else { signale(champ, message); erreurs.push(champ); }
        }

        var objet = null;
        if (type === 'contact') {
          var radios = tous('input[name="objet"]', form);
          objet = radios.filter(function (r) { return r.checked; })[0] || null;
          var zoneObjet = doc.getElementById('objet-erreur');
          if (!objet) {
            radios.forEach(function (r) { r.setAttribute('aria-invalid', 'true'); });
            if (zoneObjet) { zoneObjet.textContent = MESSAGES.objet; zoneObjet.hidden = false; }
            erreurs.push(radios[0]);
          } else {
            radios.forEach(function (r) { r.removeAttribute('aria-invalid'); });
            if (zoneObjet) { zoneObjet.textContent = ''; zoneObjet.hidden = true; }
          }
        }
        verifie('nom', function (v) { return v.length >= 2; }, MESSAGES.nom);
        verifie('telephone', function (v) { return chiffres(v) >= 9; }, MESSAGES.telephone);
        verifie('courriel', function (v) { return !v || courrielValide(v); }, MESSAGES.courriel);
        if (type === 'candidature') verifie('metier', function (v) { return !!v; }, MESSAGES.metier);

        if (erreurs.length) {
          var retour = un('[data-courriel-retour]', form);
          if (retour) retour.innerHTML = '';
          erreurs[0].focus();
          return;
        }

        var nom = valeurChamp(form, 'nom');
        var tel = valeurChamp(form, 'telephone');
        var courriel = valeurChamp(form, 'courriel');
        var message = valeurChamp(form, 'message');

        if (type === 'candidature') {
          var metier = valeurChamp(form, 'metier');
          var permis = cases(form, 'permis');
          var caces = cases(form, 'caces');
          var bas = metier.toLowerCase();
          var poste = /^autre/.test(bas) ? '' :
            bas === 'administratif' ? ' pour un poste administratif' :
            /^bureau/.test(bas) ? ' pour un poste au ' + bas :
            ' pour un poste ' + (/^[aeiouyéèêh]/.test(bas) ? 'd’' : 'de ') + bas;
          prepareCourriel(form, prefixe, 'recrutement@gcmtp.fr', 'Candidature spontanée' + ESP + ': ' + bas, nettoie([
            'Bonjour,', '',
            'Je vous adresse ma candidature spontanée' + poste, '',
            ligne('Nom et prénom', nom),
            ligne('Téléphone', tel),
            ligne('Courriel', courriel),
            ligne('Permis', permis.join(', ')),
            ligne('CACES et formation amiante', caces.join(', ')), '',
            message, '',
            'Je joins mon CV à ce courriel', '',
            'Cordialement', nom
          ]), ', il ne reste qu’à joindre votre CV');
          return;
        }

        /* Contact : champs du bloc affiché pour l'objet choisi */
        var bloc = un('.contact-bloc[data-pour="' + objet.value + '"]', form);
        var precisions = [];
        if (bloc) {
          var vus = {};
          tous('input, select, textarea', bloc).forEach(function (c) {
            if (c.disabled || !c.name || vus[c.name]) return;
            if (c.type === 'checkbox') {
              vus[c.name] = true;
              precisions.push(ligne(c.name, cases(bloc, c.name).join(', ')));
            } else if (c.value.trim()) {
              var v = c.value.trim();
              if (c.type === 'number') v += c.getAttribute('data-contact-surface') !== null ? ESP + 'm²' : '';
              if (c.type === 'date') v = v.split('-').reverse().join('/');
              precisions.push(ligne(c.name, v));
            }
          });
        }
        var libelle = objet.getAttribute('data-libelle');
        var lieu = bloc ? (tous('input[name="Commune du chantier"]', bloc).map(function (c) { return c.value.trim(); })[0] || '') : '';
        var societe = valeurChamp(form, 'societe');
        var sujet = libelle + ESP + ': ' + (lieu || societe || nom);
        prepareCourriel(form, prefixe, objet.getAttribute('data-destinataire'), sujet, nettoie([
          'Bonjour,', '',
          message, '',
          ligne('Objet', libelle)
        ].concat(precisions).concat([
          '',
          ligne('Nom', nom),
          ligne('Société ou collectivité', societe),
          ligne('Téléphone', tel),
          ligne('Courriel', courriel), '',
          'Cordialement', nom
        ])), objet.value === 'recrutement' ? ', pensez à y joindre votre CV' : ', il ne reste qu’à l’envoyer');
      });
    });

    /* 4. Contact : questions selon l'objet */

    var formContact = un('form[data-courriel="contact"]');
    if (formContact) {
      var radiosObjet = tous('input[name="objet"]', formContact);
      var blocs = tous('.contact-bloc', formContact);
      var attente = un('.contact-precisions__attente[data-pour="aucun"]', formContact);
      var dest = un('[data-contact-destinataire]', formContact);
      var carte = un('.contact-estimer');
      var AIDES = {
        defaut: { s: 'Estimateur en ligne', i: 'euro', t: 'Un premier chiffre, sans attendre', x: 'Situez votre chantier sur la carte : fourchette de prix, durée, engins et démarches à prévoir s’affichent aussitôt', b: 'Estimer mon chantier', l: 'estimer.html' },
        tp: { s: 'Estimateur en ligne', i: 'euro', t: 'Vos travaux, chiffrés en quelques clics', x: 'Terrassement ou voirie : situez le chantier sur la carte pour obtenir une fourchette de prix et une durée', b: 'Estimer mes travaux', l: 'estimer.html?travaux=terrassement' },
        demolition: { s: 'Estimateur en ligne', i: 'euro', t: 'Votre démolition, chiffrée en quelques clics', x: 'Surface de plancher, tonnes recyclables et diagnostics à prévoir, à partir de la carte du lieu', b: 'Estimer ma démolition', l: 'estimer.html?travaux=demolition' },
        materiaux: { s: 'Calculateur de matériaux', i: 'poids', t: 'Combien de tonnes' + ESP + '?', x: 'Volume, tonnage et nombre de camions pour votre grave ou votre sable recyclé', b: 'Calculer mes matériaux', l: 'environnement.html#materiaux' },
        location: { s: 'Location d’engins', i: 'cle', t: 'Choisir son engin', x: 'Pelles, chargeuses, compacteurs et tombereaux, avec ou sans conducteur', b: 'Voir les engins', l: 'environnement.html#location' },
        recrutement: { s: 'Carrières', i: 'utilisateur', t: 'Trois postes en CDI', x: 'Conducteur d’engins, mécanicien et opérateur de désamiantage : missions, profil et avantages de chaque offre', b: 'Voir les offres', l: 'recrutement.html#offres' }
      };

      var choisit = function (valeur, anime) {
        blocs.forEach(function (b) {
          var actif = b.getAttribute('data-pour') === valeur;
          b.hidden = !actif;
          tous('input, select, textarea', b).forEach(function (c) { c.disabled = !actif; });
        });
        if (attente) attente.hidden = !!valeur;
        var radio = radiosObjet.filter(function (r) { return r.value === valeur; })[0];
        if (dest && radio) {
          var adresse = radio.getAttribute('data-destinataire');
          if (dest.textContent !== adresse) {
            dest.textContent = adresse;
            if (anime && !reduit) { dest.classList.remove('est-change'); void dest.offsetWidth; dest.classList.add('est-change'); }
          }
        }
        if (carte) {
          var a = AIDES[valeur] || AIDES.defaut;
          un('.contact-estimer__surtitre', carte).innerHTML = icone(a.i) + a.s;
          un('[data-contact-estimer-titre]', carte).textContent = a.t;
          un('.contact-estimer__texte', carte).textContent = a.x;
          var lien = un('[data-contact-estimer-lien]', carte);
          lien.innerHTML = a.b + icone('fleche', 'icone--fleche');
          lien.setAttribute('href', a.l);
        }
      };
      blocs.forEach(function (b) { tous('input, select, textarea', b).forEach(function (c) { c.disabled = true; }); });
      radiosObjet.forEach(function (r) {
        r.addEventListener('change', function () { if (r.checked) choisit(r.value, true); });
      });
      var demande = (location.search.match(/[?&]objet=([a-z]+)/) || [])[1];
      var initial = radiosObjet.filter(function (r) { return r.checked || r.value === demande; })[0];
      if (initial) { initial.checked = true; choisit(initial.value, false); }

      var permis = un('[data-contact-permis]', formContact);
      var amiante = un('[data-contact-amiante]', formContact);
      if (permis && amiante) {
        permis.addEventListener('change', function () {
          amiante.hidden = !(permis.value && permis.value.indexOf('Postérieur') !== 0);
        });
      }
      var surface = un('[data-contact-surface]', formContact);
      var pemd = un('[data-contact-pemd]', formContact);
      if (surface && pemd) {
        surface.addEventListener('input', function () { pemd.hidden = !(parseFloat(surface.value) > 1000); });
      }
    }

    /* 5. Réalisations */

    /* Mur de photos de l'ouverture, en pause hors de l'écran */
    var mur = un('.real-mur');
    if (mur && 'IntersectionObserver' in window) {
      new IntersectionObserver(function (entrees) {
        entrees.forEach(function (e) {
          tous('.real-mur__colonne', mur).forEach(function (c) { c.style.animationPlayState = e.isIntersecting ? '' : 'paused'; });
        });
      }).observe(mur);
    }

    /* Film : bouton de lancement, puis commandes natives */
    tous('[data-lecteur]').forEach(function (bloc) {
      var video = un('video', bloc);
      var bouton = un('[data-lecteur-lancer]', bloc);
      if (!video || !bouton) return;
      video.removeAttribute('controls');
      bouton.hidden = false;
      bouton.addEventListener('click', function () {
        video.setAttribute('controls', '');
        bouton.hidden = true;
        var lecture = video.play();
        if (lecture && lecture.catch) lecture.catch(function () {});
        video.focus();
      });
    });

    var grille = un('[data-galerie]');
    if (grille) {
      var cartes = tous('.real-carte', grille);
      var boutonsFiltre = tous('[data-filtre]');
      var etat = un('[data-filtres-etat]');
      var NOMS = { tp: 'GCM TP', demolition: 'GCM Démolition', environnement: 'GCM Environnement' };
      var MOTIF = [['large', 'haute'], ['', '', ''], ['haute', 'large'], ['', '', '']];
      var filtreActif = 'toutes';

      var visibles = function () { return cartes.filter(function (c) { return !c.hidden; }); };
      /* Rangées alternées (large et haute, puis trois cartes), une rangée finale incomplète
         est fondue avec la précédente pour ne jamais laisser une carte seule étirée */
      var dispose = function () {
        var liste = visibles();
        cartes.forEach(function (c) { c.classList.remove('real-carte--large', 'real-carte--haute', 'real-carte--moitie', 'real-carte--pleine', 'real-carte--tete'); });
        var rangees = [];
        var i = 0, rang = 0;
        while (i < liste.length) {
          var motif = MOTIF[rang % MOTIF.length];
          var n = Math.min(motif.length, liste.length - i);
          rangees.push(n === motif.length ? motif : n);
          i += n;
          rang++;
        }
        var derniere = rangees[rangees.length - 1];
        if (typeof derniere === 'number') {
          rangees.pop();
          if (derniere === 2) rangees.push(['moitie', 'moitie']);
          else {
            var precedente = rangees.pop();
            if (!precedente) rangees.push(['pleine']);
            else if (precedente.length === 3) rangees.push(['moitie', 'moitie'], ['moitie', 'moitie']);
            else rangees.push(['', '', '']);
          }
        }
        i = 0;
        rangees.forEach(function (r) {
          r.forEach(function (k) { if (k) liste[i].classList.add('real-carte--' + k); i++; });
        });
        /* Sur deux colonnes, un nombre impair de cartes ouvre sur une carte pleine largeur */
        if (liste.length % 2) liste[0].classList.add('real-carte--tete');
      };
      var annonce = function () {
        var n = visibles().length;
        etat.textContent = n + ' réalisation' + (n > 1 ? 's' : '') + ' affichée' + (n > 1 ? 's' : '') + (NOMS[filtreActif] ? ' pour ' + NOMS[filtreActif] : '');
      };
      var applique = function (valeur) {
        filtreActif = NOMS[valeur] ? valeur : 'toutes';
        boutonsFiltre.forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-filtre') === filtreActif ? 'true' : 'false'); });
        cartes.forEach(function (c) { c.hidden = !(filtreActif === 'toutes' || c.getAttribute('data-societe') === filtreActif); });
        dispose();
        annonce();
      };
      var filtre = function (valeur) {
        if (valeur === filtreActif) return;
        var fin = function () {
          applique(valeur);
          if (!reduit && grille.animate) {
            visibles().forEach(function (c, k) {
              c.animate([{ opacity: 0, transform: 'translateY(22px)' }, { opacity: 1, transform: 'none' }],
                { duration: 560, delay: Math.min(k, 8) * 55, easing: 'cubic-bezier(.2, .7, .2, 1)', fill: 'backwards' });
            });
          }
          var url = location.pathname + (filtreActif === 'toutes' ? '' : '?societe=' + filtreActif);
          try { history.replaceState(null, '', url); } catch (e) {}
        };
        if (reduit || !grille.animate) { fin(); return; }
        grille.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, easing: 'ease-in' }).onfinish = fin;
      };
      boutonsFiltre.forEach(function (b) {
        b.addEventListener('click', function () { filtre(b.getAttribute('data-filtre')); });
      });
      var demandee = (location.search.match(/[?&]societe=([a-z]+)/) || [])[1];
      var cible = location.hash ? doc.getElementById(location.hash.slice(1)) : null;
      if (cible && cible.classList.contains('real-carte') && demandee && cible.getAttribute('data-societe') !== demandee) demandee = null;
      applique(demandee || 'toutes');

      /* Visionneuse plein écran */
      var photos = [];
      var index = 0;
      var retourFocus = null;
      var vis = doc.createElement('div');
      vis.className = 'real-visionneuse';
      vis.setAttribute('role', 'dialog');
      vis.setAttribute('aria-modal', 'true');
      vis.setAttribute('aria-labelledby', 'visionneuse-nom');
      vis.hidden = true;
      vis.innerHTML =
        '<div class="real-visionneuse__barre">' +
          '<p class="real-visionneuse__titre"><span class="real-visionneuse__societe"></span><span class="real-visionneuse__nom" id="visionneuse-nom"></span></p>' +
          '<p class="real-visionneuse__compteur" aria-live="polite"></p>' +
          '<button type="button" class="real-visionneuse__fermer" aria-label="Fermer la visionneuse">' + icone('croix') + '</button>' +
        '</div>' +
        '<figure class="real-visionneuse__scene"><img class="real-visionneuse__image" alt="" decoding="async"></figure>' +
        '<div class="real-visionneuse__pied">' +
          '<p class="real-visionneuse__legende" aria-hidden="true"></p>' +
          '<div class="real-visionneuse__points"></div>' +
          '<p class="real-visionneuse__aide">Flèches du clavier pour passer d’une photo à l’autre, Échap pour fermer</p>' +
        '</div>' +
        '<button type="button" class="real-visionneuse__prec" aria-label="Photo précédente">' + icone('fleche-gauche') + '</button>' +
        '<button type="button" class="real-visionneuse__suiv" aria-label="Photo suivante">' + icone('fleche') + '</button>';
      corps.appendChild(vis);
      var visImage = un('.real-visionneuse__image', vis);
      var visScene = un('.real-visionneuse__scene', vis);
      var visSociete = un('.real-visionneuse__societe', vis);
      var visNom = un('.real-visionneuse__nom', vis);
      var visCompteur = un('.real-visionneuse__compteur', vis);
      var visLegende = un('.real-visionneuse__legende', vis);
      var visPoints = un('.real-visionneuse__points', vis);
      var visFermer = un('.real-visionneuse__fermer', vis);
      var visPrec = un('.real-visionneuse__prec', vis);
      var visSuiv = un('.real-visionneuse__suiv', vis);

      var collecte = function () {
        var liste = [];
        visibles().forEach(function (c) {
          var lien = un('[data-visionneuse]', c);
          if (!lien) return;
          var image = un('img', lien);
          var titre = un('.real-carte__titre', c).textContent;
          var societe = un('.real-carte__societe', c).textContent;
          var serie = [{ src: lien.getAttribute('href'), srcset: image.getAttribute('srcset') || '', alt: image.alt }];
          var modele = un('template[data-serie]', c);
          if (modele) {
            tous('img', modele.content).forEach(function (im) {
              serie.push({ src: im.getAttribute('src'), srcset: im.getAttribute('srcset') || '', alt: im.getAttribute('alt') || '' });
            });
          }
          serie.forEach(function (p, k) {
            p.titre = titre; p.societe = societe; p.carte = c; p.rang = k; p.taille = serie.length;
            liste.push(p);
          });
        });
        return liste;
      };
      var montre = function (i, sens) {
        if (!photos.length) return;
        index = (i + photos.length) % photos.length;
        var p = photos[index];
        visImage.removeAttribute('srcset');
        visImage.src = p.src;
        if (p.srcset) { visImage.sizes = '100vw'; visImage.srcset = p.srcset; }
        visImage.alt = p.alt;
        visSociete.textContent = p.societe;
        visNom.textContent = p.titre;
        visLegende.textContent = p.alt;
        visCompteur.textContent = (index + 1) + ' sur ' + photos.length;
        var points = '';
        for (var k = 0; k < p.taille; k++) {
          points += '<button type="button" data-cran="' + (index - p.rang + k) + '" aria-label="Photo ' + (k + 1) + ' de la série"' + (k === p.rang ? ' aria-current="true"' : '') + '></button>';
        }
        visPoints.innerHTML = p.taille > 1 ? points : '';
        if (sens && !reduit && visImage.animate) {
          visImage.animate([{ opacity: 0, transform: 'translateX(' + (sens * 48) + 'px) scale(.985)' }, { opacity: 1, transform: 'none' }],
            { duration: 420, easing: 'cubic-bezier(.2, .7, .2, 1)' });
        }
        [index + 1, index - 1].forEach(function (k) {
          var voisin = photos[(k + photos.length) % photos.length];
          if (voisin) { var im = new Image(); im.src = voisin.src; }
        });
      };
      var ouvre = function (carte) {
        photos = collecte();
        var depart = 0;
        photos.some(function (p, k) { if (p.carte === carte) { depart = k; return true; } return false; });
        retourFocus = doc.activeElement;
        vis.classList.remove('est-sortante');
        vis.hidden = false;
        corps.classList.add('sans-defilement');
        montre(depart, 0);
        visFermer.focus();
      };
      var ferme = function () {
        if (vis.hidden) return;
        var fin = function () {
          vis.hidden = true;
          vis.classList.remove('est-sortante');
          if (!corps.classList.contains('menu-ouvert')) corps.classList.remove('sans-defilement');
          if (retourFocus && retourFocus.focus) retourFocus.focus();
        };
        if (reduit) { fin(); return; }
        vis.classList.add('est-sortante');
        setTimeout(fin, 240);
      };

      grille.addEventListener('click', function (e) {
        var lien = e.target.closest('[data-visionneuse]');
        if (!lien || e.ctrlKey || e.metaKey || e.shiftKey || e.button > 0) return;
        e.preventDefault();
        ouvre(lien.closest('.real-carte'));
      });
      visFermer.addEventListener('click', ferme);
      visPrec.addEventListener('click', function () { montre(index - 1, -1); });
      visSuiv.addEventListener('click', function () { montre(index + 1, 1); });
      visPoints.addEventListener('click', function (e) {
        var b = e.target.closest('[data-cran]');
        if (!b) return;
        var k = parseInt(b.getAttribute('data-cran'), 10);
        if (k !== index) montre(k, k > index ? 1 : -1);
        var actuel = un('[aria-current="true"]', visPoints);
        if (actuel) actuel.focus();
      });

      window.addEventListener('keydown', function (e) {
        if (vis.hidden) return;
        var k = e.key;
        if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); ferme(); return; }
        if (k === 'ArrowRight' || k === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); montre(index + (k === 'ArrowRight' ? 1 : -1), k === 'ArrowRight' ? 1 : -1); return; }
        if (k === 'Home' || k === 'End') { e.preventDefault(); e.stopPropagation(); montre(k === 'Home' ? 0 : photos.length - 1, k === 'Home' ? -1 : 1); return; }
        if (k === 'Tab') {
          e.preventDefault();
          e.stopPropagation();
          var ordre = [visFermer].concat(tous('button', visPoints)).concat([visPrec, visSuiv]);
          var pos = ordre.indexOf(doc.activeElement);
          var suivant = e.shiftKey ? (pos <= 0 ? ordre.length - 1 : pos - 1) : (pos === -1 || pos === ordre.length - 1 ? 0 : pos + 1);
          ordre[suivant].focus();
          return;
        }
        if (k === '/' || ((k === 'k' || k === 'K') && (e.ctrlKey || e.metaKey))) { e.preventDefault(); e.stopPropagation(); }
      }, true);

      /* Balayage sur écran tactile, clic hors de la photo pour fermer */
      var appui = null;
      visScene.addEventListener('pointerdown', function (e) { appui = { x: e.clientX, y: e.clientY, t: Date.now() }; });
      visScene.addEventListener('pointerup', function (e) {
        if (!appui) return;
        var dx = e.clientX - appui.x, dy = e.clientY - appui.y;
        var balaye = Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.2;
        if (balaye) montre(index + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
        else if (e.target === visScene && Math.abs(dx) < 8 && Math.abs(dy) < 8) ferme();
        appui = null;
      });
      visScene.addEventListener('pointercancel', function () { appui = null; });
    }

    /* 6. Carrières : trajet jusqu'au siège */

    var formTrajet = un('[data-trajet]');
    if (formTrajet) {
      var SIEGE = [7.496753, 48.832214];
      var IGN = {
        completion: 'https://data.geopf.fr/geocodage/completion',
        itineraire: 'https://data.geopf.fr/navigation/itineraire'
      };
      var REPERES = [
        ['Saverne', 7.3627, 48.7415, 25], ['Haguenau', 7.7906, 48.8156, 41], ['Sarrebourg', 7.0532, 48.7343, 44],
        ['Strasbourg', 7.7521, 48.5734, 45], ['Molsheim', 7.4925, 48.5418, 53], ['Sarreguemines', 7.0686, 49.1097, 60],
        ['Wissembourg', 7.9459, 49.0373, 69]
      ];
      var saisie = un('[data-trajet-saisie]', formTrajet);
      var liste = un('[data-trajet-suggestions]', formTrajet);
      var boutonCalcul = un('.recru-trajet__calculer', formTrajet);
      var resultat = un('[data-trajet-resultat]');
      var plan = un('[data-trajet-plan]');
      var essais = tous('[data-trajet-ville]');
      var suggestions = [];
      var active = -1;
      var minuteur = null;
      var numero = 0;
      var trajet = null;
      var vue = null;
      var animation = null;

      saisie.setAttribute('role', 'combobox');
      saisie.setAttribute('aria-autocomplete', 'list');
      saisie.setAttribute('aria-expanded', 'false');
      saisie.setAttribute('aria-controls', liste.id);

      /* Plan schématique : coordonnées en kilomètres autour du siège */
      var KX = 111.32 * Math.cos(SIEGE[1] * Math.PI / 180);
      var KY = 111.32;
      var km = function (lon, lat) { return [(lon - SIEGE[0]) * KX, -(lat - SIEGE[1]) * KY]; };
      var taille = function () {
        var l = plan.getBoundingClientRect().width || 600;
        var w = Math.max(320, Math.round(l));
        return { w: w, h: Math.round(w * 440 / 600) };
      };
      var cadre = function (points, marge, minimum) {
        var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        points.forEach(function (p) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); });
        var cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
        var w = Math.max(x1 - x0, minimum) * (1 + marge), h = Math.max(y1 - y0, minimum * 0.73) * (1 + marge);
        var t = taille();
        var ratio = t.w / t.h;
        if (w / h > ratio) h = w / ratio; else w = h * ratio;
        return { x: cx - w / 2, y: cy - h / 2, w: w, h: h };
      };
      var vueInitiale = function () {
        var t = taille();
        var villes = t.w < 480 ? REPERES.slice(0, 4) : REPERES;
        /* Le point à 12 km au nord garde la place du nom du siège et de l'anneau des 10 km */
        return cadre([[0, 0], [0, -12]].concat(villes.map(function (v) { return km(v[1], v[2]); })), 0.32, 40);
      };
      /* Cadre d'un trajet, avec un peu de marge au nord du siège pour son nom */
      var vueTrajet = function (points) {
        var ys = points.map(function (p) { return p[1]; });
        var haut = Math.max.apply(null, ys) - Math.min.apply(null, ys);
        return cadre([[0, 0], [0, -Math.max(3, haut * 0.14)]].concat(points), 0.28, 14);
      };
      var dessine = function (v) {
        var t = taille();
        var W = t.w, H = t.h;
        var s = W / v.w;
        var px = function (p) { return [(p[0] - v.x) * s, (p[1] - v.y) * s]; };
        var f = function (n) { return Math.round(n * 10) / 10; };
        var svg = '';
        var pasGrille = 10 * s;
        if (pasGrille > 18) {
          var debutX = Math.ceil(v.x / 10) * 10, debutY = Math.ceil(v.y / 10) * 10;
          for (var gx = debutX; gx < v.x + v.w; gx += 10) svg += '<line class="recru-plan__grille" x1="' + f((gx - v.x) * s) + '" y1="0" x2="' + f((gx - v.x) * s) + '" y2="' + H + '"/>';
          for (var gy = debutY; gy < v.y + v.h; gy += 10) svg += '<line class="recru-plan__grille" x1="0" y1="' + f((gy - v.y) * s) + '" x2="' + W + '" y2="' + f((gy - v.y) * s) + '"/>';
        }
        var centre = px([0, 0]);
        [10, 20, 40, 60].forEach(function (r) {
          var rp = r * s;
          if (rp < 30 || rp > Math.max(W, H) * 1.2) return;
          svg += '<circle class="recru-plan__anneau" cx="' + f(centre[0]) + '" cy="' + f(centre[1]) + '" r="' + f(rp) + '"/>';
          svg += '<text class="recru-plan__anneau-texte" x="' + f(centre[0] + 6) + '" y="' + f(centre[1] - rp - 6) + '">' + r + ESP + 'km</text>';
        });
        var villes = W < 480 ? REPERES.slice(0, 4) : REPERES;
        var depart = trajet ? px(trajet.points[0]) : null;
        villes.forEach(function (ville) {
          var p = px(km(ville[1], ville[2]));
          /* Seuls les repères entiers dans le cadre, et pas sous le point de départ */
          if (p[0] < 10 || p[0] > W - 10 || p[1] < 16 || p[1] > H - 22) return;
          if (depart && Math.abs(p[0] - depart[0]) < 70 && Math.abs(p[1] - depart[1]) < 34) return;
          var aDroite = p[0] < W - 110;
          var tx = aDroite ? p[0] + 9 : p[0] - 9;
          svg += '<line class="recru-plan__lien" x1="' + f(centre[0]) + '" y1="' + f(centre[1]) + '" x2="' + f(p[0]) + '" y2="' + f(p[1]) + '"/>';
          svg += '<g class="recru-plan__ville"><circle cx="' + f(p[0]) + '" cy="' + f(p[1]) + '" r="3.5"/>' +
            '<text x="' + f(tx) + '" y="' + f(p[1] - 2) + '" text-anchor="' + (aDroite ? 'start' : 'end') + '">' + ville[0] + '</text>' +
            '<text class="recru-plan__temps" x="' + f(tx) + '" y="' + f(p[1] + 13) + '" text-anchor="' + (aDroite ? 'start' : 'end') + '">' + duree(ville[3]) + '</text></g>';
        });
        if (trajet) {
          var d = '';
          trajet.points.forEach(function (q, k) { var p = px(q); d += (k ? 'L' : 'M') + f(p[0]) + ' ' + f(p[1]); });
          svg += '<path class="recru-plan__route" d="' + d + '"/>';
          var dep = px(trajet.points[0]);
          var aGauche = dep[0] > W - 150;
          svg += '<g class="recru-plan__depart"><circle cx="' + f(dep[0]) + '" cy="' + f(dep[1]) + '" r="6.5"/>' +
            '<text x="' + f(aGauche ? dep[0] - 13 : dep[0] + 13) + '" y="' + f(dep[1] + 5) + '" text-anchor="' + (aGauche ? 'end' : 'start') + '">' + echappe(trajet.nom) + '</text></g>';
        }
        svg += '<circle class="recru-plan__siege-halo" cx="' + f(centre[0]) + '" cy="' + f(centre[1]) + '" r="20"/>' +
          '<rect class="recru-plan__siege-fond" x="' + f(centre[0] - 8) + '" y="' + f(centre[1] - 8) + '" width="16" height="16" transform="rotate(45 ' + f(centre[0]) + ' ' + f(centre[1]) + ')"/>' +
          '<text class="recru-plan__siege-nom" x="' + f(Math.min(Math.max(centre[0], 54), W - 54)) + '" y="' + f(centre[1] - 27) + '" text-anchor="middle">Bouxwiller</text>';
        plan.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
        plan.innerHTML = svg;
      };
      var anime = function (cible, puis) {
        if (animation) cancelAnimationFrame(animation);
        var depart = vue || cible;
        if (reduit) { vue = cible; dessine(vue); if (puis) puis(); return; }
        var t0 = null;
        var pas = function (t) {
          if (t0 === null) t0 = t;
          var k = Math.min(1, (t - t0) / 900);
          var e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
          vue = { x: depart.x + (cible.x - depart.x) * e, y: depart.y + (cible.y - depart.y) * e, w: depart.w + (cible.w - depart.w) * e, h: depart.h + (cible.h - depart.h) * e };
          dessine(vue);
          if (k < 1) animation = requestAnimationFrame(pas);
          else { animation = null; if (puis) puis(); }
        };
        animation = requestAnimationFrame(pas);
      };
      var traceRoute = function () {
        var chemin = un('.recru-plan__route', plan);
        if (!chemin || reduit || !chemin.getTotalLength) return;
        var l = chemin.getTotalLength();
        chemin.style.strokeDasharray = l;
        chemin.style.strokeDashoffset = l;
        chemin.getBoundingClientRect();
        chemin.style.transition = 'stroke-dashoffset 1.4s cubic-bezier(.65, 0, .35, 1)';
        chemin.style.strokeDashoffset = '0';
      };
      vue = vueInitiale();
      dessine(vue);
      window.addEventListener('resize', parTrame(function () {
        if (animation) return;
        vue = trajet ? vueTrajet(trajet.points) : vueInitiale();
        dessine(vue);
      }));

      /* Suggestions de communes */
      var libelle = function (r) {
        var t = r.fulltext || '';
        var m = t.match(/^(.*?),\s*(\d{5})\s+(.*)$/);
        if (m && sansAccent(propre(m[1])) === sansAccent(propre(m[3]))) return { nom: propre(m[1]), cp: m[2] };
        if (m) return { nom: propre(m[1]), cp: m[2] + ' ' + propre(m[3]) };
        return { nom: propre(t), cp: '' };
      };
      var fermeListe = function () {
        liste.hidden = true;
        liste.innerHTML = '';
        active = -1;
        saisie.setAttribute('aria-expanded', 'false');
        saisie.removeAttribute('aria-activedescendant');
      };
      var marque = function (k) {
        active = k;
        tous('[role="option"]', liste).forEach(function (o, j) { o.setAttribute('aria-selected', j === k ? 'true' : 'false'); });
        if (k >= 0) saisie.setAttribute('aria-activedescendant', 'trajet-option-' + k); else saisie.removeAttribute('aria-activedescendant');
      };
      var afficheListe = function () {
        if (!suggestions.length) { fermeListe(); return; }
        liste.innerHTML = suggestions.map(function (s, k) {
          return '<li role="option" id="trajet-option-' + k + '" aria-selected="false" data-rang="' + k + '"><span>' + echappe(s.nom) + '</span>' + (s.cp ? '<small>' + echappe(s.cp) + '</small>' : '') + '</li>';
        }).join('');
        liste.hidden = false;
        saisie.setAttribute('aria-expanded', 'true');
        active = -1;
      };
      var cherche = function (texte, puis) {
        var n = ++numero;
        var url = IGN.completion + '?text=' + encodeURIComponent(texte) + '&type=PositionOfInterest,StreetAddress&maximumResponses=8&lonlat=' + SIEGE[0] + ',' + SIEGE[1];
        fetch(url).then(function (r) { if (!r.ok) throw new Error('ign'); return r.json(); }).then(function (d) {
          if (n !== numero) return;
          var res = (d.results || []).filter(function (r) { return r.x && r.y; });
          res.sort(function (a, b) { return (b.kind === 'municipality') - (a.kind === 'municipality'); });
          var vus = {};
          suggestions = [];
          res.forEach(function (r) {
            var l = libelle(r);
            var cle = l.nom + l.cp;
            if (vus[cle] || suggestions.length >= 5) return;
            vus[cle] = true;
            suggestions.push({ nom: l.nom, cp: l.cp, lon: r.x, lat: r.y });
          });
          if (puis) puis(); else afficheListe();
        }).catch(function () {
          if (n !== numero) return;
          suggestions = [];
          if (puis) puis(); else fermeListe();
        });
      };
      var erreur = function (texte) {
        resultat.innerHTML = '<p class="recru-trajet__erreur">' + icone('alerte') + '<span>' + texte + '</span></p>';
      };
      var occupe = function (oui) {
        boutonCalcul.classList.toggle('est-occupe', oui);
        boutonCalcul.setAttribute('aria-disabled', oui ? 'true' : 'false');
      };
      var calcule = function (lieu) {
        fermeListe();
        occupe(true);
        resultat.innerHTML = '<p class="recru-trajet__repere">Calcul du trajet depuis ' + echappe(lieu.nom) + '</p>';
        var url = IGN.itineraire + '?resource=bdtopo-osrm&start=' + lieu.lon + ',' + lieu.lat + '&end=' + SIEGE[0] + ',' + SIEGE[1] +
          '&profile=car&optimization=fastest&distanceUnit=kilometer&timeUnit=minute&getSteps=false&geometryFormat=geojson';
        fetch(url).then(function (r) { if (!r.ok) throw new Error('ign'); return r.json(); }).then(function (d) {
          occupe(false);
          var coords = d.geometry && d.geometry.coordinates;
          if (!coords || !coords.length || !(d.duration >= 0)) throw new Error('vide');
          var points = coords.map(function (c) { return km(c[0], c[1]); });
          trajet = { nom: lieu.nom, points: points };
          resultat.innerHTML =
            '<p class="recru-trajet__repere">Depuis ' + echappe(lieu.nom) + (lieu.cp ? ', ' + echappe(lieu.cp) : '') + '</p>' +
            '<div class="recru-trajet__chiffres">' +
              '<p class="recru-trajet__chiffre"><span class="recru-trajet__valeur nombre">' + duree(d.duration) + '</span><span class="recru-trajet__libelle">en voiture jusqu’au siège</span></p>' +
              '<p class="recru-trajet__chiffre"><span class="recru-trajet__valeur recru-trajet__valeur--petit nombre">' + distance(d.distance) + '</span><span class="recru-trajet__libelle">par la route</span></p>' +
              '<p class="recru-trajet__chiffre"><span class="recru-trajet__valeur recru-trajet__valeur--petit nombre">' + duree(d.duration * 2) + '</span><span class="recru-trajet__libelle">aller et retour</span></p>' +
            '</div>';
          anime(vueTrajet(points), traceRoute);
        }).catch(function () {
          occupe(false);
          erreur('Calcul indisponible pour le moment, appelez nous au <a href="tel:+33388707164">03' + ESP + '88' + ESP + '70' + ESP + '71' + ESP + '64</a>');
        });
      };
      var choisitSuggestion = function (k) {
        var s = suggestions[k];
        if (!s) return;
        saisie.value = s.nom;
        essais.forEach(function (b) { b.setAttribute('aria-pressed', 'false'); });
        calcule(s);
      };

      saisie.addEventListener('input', function () {
        clearTimeout(minuteur);
        var t = saisie.value.trim();
        if (t.length < 3) { numero++; suggestions = []; fermeListe(); return; }
        minuteur = setTimeout(function () { cherche(t); }, 220);
      });
      saisie.addEventListener('keydown', function (e) {
        if (liste.hidden) return;
        var n = suggestions.length;
        if (e.key === 'ArrowDown') { e.preventDefault(); marque(active + 1 >= n ? 0 : active + 1); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); marque(active <= 0 ? n - 1 : active - 1); }
        else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); fermeListe(); }
      });
      saisie.addEventListener('blur', function () { setTimeout(fermeListe, 160); });
      liste.addEventListener('mousedown', function (e) { e.preventDefault(); });
      liste.addEventListener('click', function (e) {
        var o = e.target.closest('[data-rang]');
        if (o) choisitSuggestion(parseInt(o.getAttribute('data-rang'), 10));
      });
      formTrajet.addEventListener('submit', function (e) {
        e.preventDefault();
        if (!liste.hidden && active >= 0) { choisitSuggestion(active); return; }
        var t = saisie.value.trim();
        if (t.length < 2) { erreur('Saisissez le nom de votre commune'); saisie.focus(); return; }
        clearTimeout(minuteur);
        occupe(true);
        cherche(t, function () {
          occupe(false);
          if (suggestions.length) choisitSuggestion(0);
          else erreur('Commune introuvable, essayez avec son code postal');
        });
      });
      essais.forEach(function (b) {
        b.setAttribute('aria-pressed', 'false');
        b.addEventListener('click', function () {
          essais.forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
          saisie.value = b.getAttribute('data-trajet-ville');
          calcule({ nom: b.getAttribute('data-trajet-ville'), cp: '', lon: parseFloat(b.getAttribute('data-lon')), lat: parseFloat(b.getAttribute('data-lat')) });
        });
      });
    }

    /* 7. Page introuvable */

    var piste = un('[data-erreur-piste]');
    if (piste) {
      var chemin = '';
      try { chemin = sansAccent(decodeURIComponent(location.pathname + ' ' + location.search)); } catch (e) { chemin = sansAccent(location.pathname); }
      var PISTES = [
        [/demol|desamiant|amiante|deconstr|depollu|curage/, 'demolition.html', 'GCM Démolition'],
        [/recycl|environ|concass|granulat|materiau|crible|location|engin|louer/, 'environnement.html', 'GCM Environnement'],
        [/terrass|vrd|voirie|assain|reseau|transport|travaux|\btp\b/, 'travaux-publics.html', 'GCM TP'],
        [/estim|devis|prix|tarif|simul|chiffr/, 'estimer.html', 'Estimer mon chantier'],
        [/recrut|emploi|job|carriere|offre|candidat|postul/, 'recrutement.html', 'Carrières'],
        [/realis|reference|photo|galerie|video|film|schiltigheim|chantier/, 'realisations.html', 'Réalisations'],
        [/groupe|histoire|societe|valeur|certif|qse|iso|qualibat|siege|metzger|propos/, 'groupe.html', 'Le groupe'],
        [/contact|adresse|telephone|acces|itineraire|plan/, 'contact.html', 'Contact'],
        [/mention|legal|rgpd|cookie|confidential|donnee/, 'mentions-legales.html', 'Mentions légales']
      ];
      PISTES.some(function (p) {
        if (!p[0].test(chemin)) return false;
        piste.innerHTML = icone('info') + '<span>Vous cherchiez peut être la page</span><a class="lien" href="' + p[1] + '">' + p[2] + '</a>';
        piste.hidden = false;
        return true;
      });
    }
    var boutonRecherche = un('[data-erreur-recherche]');
    if (boutonRecherche && G.recherche) {
      boutonRecherche.hidden = false;
      boutonRecherche.addEventListener('click', function () { G.recherche(); });
    }
  }

  if (window.GCM) demarre();
  else document.addEventListener('gcm:pret', demarre, { once: true });
})();
