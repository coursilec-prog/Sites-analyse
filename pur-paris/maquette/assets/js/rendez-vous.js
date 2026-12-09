/* PUR Maison de beauté : composition du rendez vous
   Maquette de refonte conçue par Levan Olhesashvili

   Chaque tarif de la carte porte un bouton d'ajout
   Le rendez vous suit le visiteur de page en page, calcule le total, la durée
   et les avantages annoncés par la maison, puis part vers WhatsApp, l'agenda ou un courriel

   1. État et catalogue
   2. Avantages et calcul
   3. Barre et panneau
   4. Affichage
   5. Recherche d'un soin
   6. Envoi
   7. Actions */

(function () {
  'use strict';

  var PUR = window.PUR;
  if (!PUR) return;

  var doc = document;
  var corps = doc.body;
  var ESPACE = '\u00a0';
  var MAISONS = PUR.maisons;
  var euros = PUR.euros;
  var duree = PUR.duree;
  var prix = PUR.prix;
  var cree = PUR.cree;
  var icone = PUR.icone;

  /* 1. État et catalogue */

  var CLE_SELECTION = 'pur-selection';
  var CLE_CHOIX = 'pur-rendez-vous';

  function stocke(cle, valeur) {
    try { localStorage.setItem(cle, JSON.stringify(valeur)); } catch (e) {}
  }

  function relit(cle, defaut) {
    try { return JSON.parse(localStorage.getItem(cle)) || defaut; } catch (e) { return defaut; }
  }

  var selection = relit(CLE_SELECTION, []);
  if (!Array.isArray(selection)) selection = [];
  var choix = relit(CLE_CHOIX, {});
  if (!MAISONS[choix.maison]) choix.maison = 'etoile';

  /* Le catalogue donne, pour chaque clé, l'univers, le groupe et la nature du soin
     Il sert à la recherche et aux avantages : sans lui le total reste juste, sans remise */
  var catalogue = null;
  var fiches = {};

  function univers(cle) { return cle.split('/')[0]; }

  function fiche(s) { return fiches[s.cle] || {}; }

  function versSoin(f) {
    return {
      cle: f.c,
      nom: f.n,
      detail: f.d || '',
      mode: f.m,
      prix: f.p == null ? null : f.p,
      max: f.x == null ? null : f.x,
      duree: f.t || null,
      supplement: f.s === 1
    };
  }

  function present(cle) {
    return selection.some(function (s) { return s.cle === cle; });
  }

  /* 2. Avantages et calcul
     Les règles viennent du site de PUR
     Épilation : 20 % de remise à partir de 3 zones
     Corps et minceur : 5 séances achetées, la 6e offerte
     Visage : une option à 20 € offerte avec un soin
     Mains et pieds : les deux soins en même temps, à quatre mains, avec un supplément
     Cils : l'épilation des sourcils offerte avec une extension */

  var ZONES_EPILATION = 3;
  var REMISE_EPILATION = 0.2;
  var LOT_CURE = 6;
  var OPTION_VISAGE = 20;

  function estCure(s) { return univers(s.cle) === 'corps-et-minceur' && s.mode === 'fixe'; }

  function calcul() {
    var min = 0, max = 0, minutes = 0, ouvert = false, devis = false, dureeInconnue = false;
    var avantages = [], conseils = [], ajouts = [];

    selection.forEach(function (s) {
      var q = s.q || 1;
      if (s.mode === 'devis') { devis = true; return; }
      min += (s.prix || 0) * q;
      max += (s.max || s.prix || 0) * q;
      if (s.mode === 'des') ouvert = true;
      if (s.duree) minutes += s.duree; else if (!s.supplement) dureeInconnue = true;
    });

    var zones = selection.filter(function (s) { return univers(s.cle) === 'epilation' && s.mode === 'fixe'; });
    if (zones.length >= ZONES_EPILATION) {
      var somme = zones.reduce(function (t, s) { return t + s.prix; }, 0);
      avantages.push({ nom: 'Épilation, 20 % de remise à partir de 3 zones', montant: Math.round(somme * REMISE_EPILATION) });
    } else if (zones.length === ZONES_EPILATION - 1) {
      conseils.push('Avec une zone d’épilation de plus, la remise de 20 % s’applique');
    }

    var offertes = 0, cure = false;
    selection.forEach(function (s) {
      if (!estCure(s)) return;
      cure = true;
      offertes += Math.floor((s.q || 1) / LOT_CURE) * s.prix;
    });
    if (offertes) avantages.push({ nom: 'Corps et minceur, la 6e séance offerte', montant: offertes });
    else if (cure) conseils.push('Corps et minceur, 5 séances achetées, la 6e offerte');

    if (catalogue) {
      var soinVisage = selection.some(function (s) { return univers(s.cle) === 'visage' && !fiche(s).o; });
      var optionVisage = selection.some(function (s) { return univers(s.cle) === 'visage' && fiche(s).o && s.prix === OPTION_VISAGE; });
      if (soinVisage && optionVisage) avantages.push({ nom: 'Visage, une option à 20 € offerte avec un soin', montant: OPTION_VISAGE });
      else if (soinVisage) conseils.push('Avec un soin du visage, une option à 20 € est offerte');

      if (selection.some(function (s) { return fiche(s).g === 'Extensions de cils' && s.mode !== 'devis'; })) {
        conseils.push('Avec une extension de cils, l’épilation des sourcils est offerte');
      }

      /* À ajouter : le supplément quatre mains, puis les options des univers choisis */
      var manucure = selection.some(function (s) { return fiche(s).g === 'Manucure'; });
      var pieds = selection.some(function (s) { return fiche(s).g === 'Beauté des pieds' && !s.supplement; });
      var quatreMains = catalogue.soins.filter(function (f) { return /4 mains/.test(f.n); })[0];
      if (manucure && pieds && quatreMains && !present(quatreMains.c)) {
        ajouts.push({ fiche: quatreMains, nom: 'À quatre mains, vos deux soins en même temps' });
      }
      var vus = {};
      selection.forEach(function (s) {
        var u = univers(s.cle);
        if (vus[u] || fiche(s).o) return;
        vus[u] = true;
        catalogue.soins.filter(function (f) { return univers(f.c) === u && f.o && !present(f.c); }).slice(0, 3).forEach(function (f) {
          if (ajouts.length < 6) ajouts.push({ fiche: f, nom: f.n });
        });
      });
    }

    var remise = avantages.reduce(function (t, a) { return t + a.montant; }, 0);
    min -= remise;
    max -= remise;

    var montant = ouvert ? 'à partir de ' + euros(min) : (max > min ? 'de ' + min + ' à ' + euros(max) : euros(min));
    if (!min && devis) montant = 'sur devis';
    else if (devis) montant += ' hors devis';

    var carte = null;
    if (catalogue && !devis && min >= 100) {
      carte = catalogue.cartes.filter(function (c) { return c.credit >= min; })[0] || catalogue.cartes[catalogue.cartes.length - 1];
    }

    return {
      montant: montant,
      nombre: !ouvert && !devis && max === min ? min : null,
      minutes: minutes,
      dureeInconnue: dureeInconnue,
      avantages: avantages,
      conseils: conseils,
      ajouts: ajouts,
      carte: carte
    };
  }

  function texteDuree(t) {
    if (!t.minutes) return 'confirmée par la maison';
    return duree(t.minutes) + (t.dureeInconnue ? ' et plus' : '');
  }

  /* 3. Barre et panneau */

  var barre = cree('div', 'selection-barre',
    '<div class="conteneur selection-barre__contenu">' +
      '<p class="selection-barre__resume" aria-live="polite"><span data-selection-nombre></span><span data-selection-total></span></p>' +
      '<button type="button" class="btn btn--fin" data-selection-ouvrir>Mon rendez vous</button>' +
    '</div>');
  corps.appendChild(barre);

  var JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  var MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  var MOMENTS = [
    { cle: '', nom: 'Indifférent', phrase: '' },
    { cle: 'matin', nom: 'Matin', phrase: 'le matin' },
    { cle: 'midi', nom: 'Midi', phrase: 'à midi' },
    { cle: 'apres-midi', nom: 'Après midi', phrase: 'l’après midi' },
    { cle: 'soiree', nom: 'Soirée', phrase: 'en soirée' }
  ];

  /* Les six prochains jours d'ouverture, du lundi au samedi */
  function prochainsJours() {
    var jours = [];
    var d = new Date();
    while (jours.length < 6) {
      d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
      if (d.getDay() === 0) continue;
      jours.push({
        cle: d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate(),
        nom: JOURS[d.getDay()].slice(0, 3) + ESPACE + d.getDate(),
        phrase: JOURS[d.getDay()] + ' ' + d.getDate() + ' ' + MOIS[d.getMonth()]
      });
    }
    return jours;
  }

  var jours = [{ cle: '', nom: 'Indifférent', phrase: '' }].concat(prochainsJours());
  if (!jours.some(function (j) { return j.cle === choix.jour; })) choix.jour = '';
  if (!MOMENTS.some(function (m) { return m.cle === choix.moment; })) choix.moment = '';

  function groupeChoix(titre, nom, options, valeur, classe) {
    return '<fieldset class="rdv__champ"><legend class="rdv__titre">' + titre + '</legend>' +
      '<div class="choix choix--fin' + (classe ? ' ' + classe : '') + '">' +
      options.map(function (o) {
        return '<label><input type="radio" name="' + nom + '" value="' + o.cle + '"' + (o.cle === valeur ? ' checked' : '') + '><span>' + o.nom + '</span></label>';
      }).join('') +
      '</div></fieldset>';
  }

  var tiroir = PUR.fenetre('selection', 'tiroir', 'Mon rendez vous',
    '<div class="rdv">' +
      '<div class="rdv__corps">' +
        '<div class="rdv__recherche">' +
          '<label class="rdv__titre" for="rdv-recherche">Ajouter un soin</label>' +
          '<input class="champ__saisie" type="text" inputmode="search" id="rdv-recherche" placeholder="Manucure, balayage, drainage" autocomplete="off" enterkeyhint="search">' +
          '<ul class="rdv__resultats" data-rdv-resultats aria-live="polite"></ul>' +
        '</div>' +
        '<div data-rdv-vide class="rdv__vide">' +
          '<p>Ajoutez vos soins depuis la carte ou avec la recherche</p>' +
          '<p>Le total, la durée et les avantages de la maison se calculent au fur et à mesure</p>' +
          '<a class="lien" href="tarifs.html">La carte des soins ' + icone('fleche', 'icone--fleche') + '</a>' +
        '</div>' +
        '<div data-rdv-plein>' +
          '<div data-rdv-liste></div>' +
          '<div data-rdv-ajouts></div>' +
          '<div data-rdv-avantages></div>' +
          '<p class="rdv__carte" data-rdv-carte></p>' +
          groupeChoix('Votre maison', 'rdv-maison', [{ cle: 'etoile', nom: 'Étoile' }, { cle: 'saint-germain', nom: 'Saint Germain' }], choix.maison) +
          groupeChoix('Jour souhaité', 'rdv-jour', jours, choix.jour, 'choix--defile') +
          groupeChoix('Moment de la journée', 'rdv-moment', MOMENTS, choix.moment, 'choix--defile') +
          '<p class="rdv__liens">' +
            '<button type="button" class="lien-texte" data-rdv-copier>Copier le récapitulatif</button>' +
            '<a class="lien-texte" data-rdv-courriel>Envoyer par courriel</a>' +
            '<button type="button" class="lien-texte" data-rdv-vider>Tout retirer</button>' +
          '</p>' +
        '</div>' +
      '</div>' +
      '<div class="rdv__pied" data-rdv-pied>' +
        '<dl class="rdv__total">' +
          '<div><dt>Durée estimée</dt><dd data-rdv-duree></dd></div>' +
          '<div class="rdv__montant"><dt>Total estimé</dt><dd data-rdv-montant></dd></div>' +
        '</dl>' +
        '<a class="btn btn--plein btn--large" data-rdv-whatsapp target="_blank" rel="noopener">' + icone('whatsapp') + 'Envoyer par WhatsApp</a>' +
        '<p class="rdv__mention">Estimation indicative, ou <a class="lien-texte" data-rdv-agenda target="_blank" rel="noopener">réserver en ligne</a></p>' +
      '</div>' +
    '</div>');

  function zone(nom) { return tiroir.querySelector('[data-rdv-' + nom + ']'); }

  /* 4. Affichage */

  /* Un montant simple glisse de l'ancienne valeur à la nouvelle */
  function compte(el, texte, nombre) {
    var depart = Number(el.getAttribute('data-nombre'));
    var anime = nombre != null && el.hasAttribute('data-nombre') && depart !== nombre && !PUR.capture &&
      !(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (nombre == null) el.removeAttribute('data-nombre'); else el.setAttribute('data-nombre', nombre);
    if (!anime) { el.textContent = texte; return; }
    var debut = null;
    var jeton = (el._jeton || 0) + 1;
    el._jeton = jeton;
    function pas(t) {
      if (el._jeton !== jeton) return;
      if (debut === null) debut = t;
      var p = Math.min(1, (t - debut) / 450);
      var doux = 1 - Math.pow(1 - p, 3);
      el.textContent = euros(Math.round(depart + (nombre - depart) * doux));
      if (p < 1) requestAnimationFrame(pas); else el.textContent = texte;
    }
    requestAnimationFrame(pas);
  }

  function titre(texte) {
    var el = cree('h3', 'rdv__titre');
    el.textContent = texte;
    return el;
  }

  function ligneSoin(s) {
    var li = cree('li', 'rdv__ligne');
    var nom = cree('span', 'rdv__nom');
    nom.textContent = s.nom;
    if (s.detail) {
      var det = cree('span', 'rdv__detail');
      det.textContent = s.detail;
      nom.appendChild(det);
    }
    li.appendChild(nom);

    var q = s.q || 1;
    var montant = cree('span', 'rdv__prix');
    montant.textContent = q > 1 && s.mode === 'fixe' ? euros(s.prix * q) : prix(s);
    li.appendChild(montant);

    var retirer = cree('button', 'rdv__retirer');
    retirer.type = 'button';
    retirer.setAttribute('aria-label', 'Retirer ' + s.nom);
    retirer.addEventListener('click', function () {
      selection = selection.filter(function (x) { return x.cle !== s.cle; });
      peindre();
    });
    li.appendChild(retirer);

    /* Une cure se compose séance par séance */
    if (estCure(s)) {
      var pas = cree('span', 'rdv__seances');
      var moins = cree('button', 'pas pas--moins');
      var plus = cree('button', 'pas pas--plus');
      var nombre = cree('span', 'rdv__nombre');
      moins.type = plus.type = 'button';
      moins.setAttribute('aria-label', 'Une séance de moins pour ' + s.nom);
      plus.setAttribute('aria-label', 'Une séance de plus pour ' + s.nom);
      moins.disabled = q <= 1;
      plus.disabled = q >= 12;
      nombre.textContent = q + (q > 1 ? ' séances' : ' séance') + (q >= LOT_CURE ? ', dont ' + Math.floor(q / LOT_CURE) + (Math.floor(q / LOT_CURE) > 1 ? ' offertes' : ' offerte') : '');
      moins.addEventListener('click', function () { s.q = Math.max(1, q - 1); peindre(); });
      plus.addEventListener('click', function () { s.q = Math.min(12, q + 1); peindre(); });
      pas.appendChild(moins);
      pas.appendChild(nombre);
      pas.appendChild(plus);
      if (q < LOT_CURE) {
        var cure = cree('button', 'lien-texte rdv__cure');
        cure.type = 'button';
        cure.textContent = 'Cure de 6 séances';
        cure.addEventListener('click', function () { s.q = LOT_CURE; peindre(); });
        pas.appendChild(cure);
      }
      li.appendChild(pas);
    }
    return li;
  }

  var dejaPeint = false;

  function peindre(nouvelle) {
    stocke(CLE_SELECTION, selection);
    var n = selection.length;
    var t = calcul();

    barre.setAttribute('data-visible', n ? 'true' : 'false');
    if (n) corps.setAttribute('data-selection', 'true'); else corps.removeAttribute('data-selection');
    barre.querySelector('[data-selection-nombre]').textContent = n + (n > 1 ? ' soins choisis' : ' soin choisi');
    compte(barre.querySelector('[data-selection-total]'), t.montant, t.nombre);
    if (dejaPeint && n) {
      barre.removeAttribute('data-bat');
      void barre.offsetWidth;
      barre.setAttribute('data-bat', '');
    }

    doc.querySelectorAll('.tarif__ajout').forEach(function (b) {
      b.setAttribute('aria-pressed', present(b.dataset.cle) ? 'true' : 'false');
    });

    zone('vide').hidden = n > 0;
    zone('plein').hidden = !n;
    zone('pied').hidden = !n;

    /* Soins, regroupés par univers quand le catalogue est là */
    var liste = zone('liste');
    liste.textContent = '';
    var groupes = [];
    selection.forEach(function (s) {
      var u = univers(s.cle);
      var g = groupes.filter(function (x) { return x.id === u; })[0];
      if (!g) { g = { id: u, soins: [] }; groupes.push(g); }
      g.soins.push(s);
    });
    groupes.forEach(function (g) {
      var nomUnivers = catalogue ? (catalogue.univers.filter(function (u) { return u.id === g.id; })[0] || {}).nom : '';
      liste.appendChild(titre(nomUnivers || 'Vos soins'));
      var ul = cree('ul', 'rdv__liste');
      g.soins.forEach(function (s) {
        var li = ligneSoin(s);
        if (s.cle === nouvelle) li.setAttribute('data-nouveau', '');
        ul.appendChild(li);
      });
      liste.appendChild(ul);
    });

    /* À ajouter */
    var ajouts = zone('ajouts');
    ajouts.textContent = '';
    if (t.ajouts.length) {
      ajouts.appendChild(titre('À ajouter'));
      var rang = cree('div', 'rdv__ajouts');
      t.ajouts.forEach(function (a) {
        var b = cree('button', 'rdv__ajout');
        b.type = 'button';
        var nom = cree('span');
        nom.textContent = a.nom;
        var p = cree('span', 'rdv__ajout-prix');
        p.textContent = prix(versSoin(a.fiche));
        b.appendChild(nom);
        b.appendChild(p);
        b.addEventListener('click', function () { ajouter(versSoin(a.fiche)); });
        rang.appendChild(b);
      });
      ajouts.appendChild(rang);
    }

    /* Avantages et conseils */
    var avantages = zone('avantages');
    avantages.textContent = '';
    if (t.avantages.length || t.conseils.length) {
      avantages.appendChild(titre('Avantages de la maison'));
      var ul = cree('ul', 'rdv__avantages');
      t.avantages.forEach(function (a) {
        var li = cree('li', 'rdv__avantage');
        var nom = cree('span');
        nom.textContent = a.nom;
        var m = cree('span', 'rdv__prix');
        m.textContent = euros(a.montant) + (a.montant > 1 ? ' déduits' : ' déduit');
        li.appendChild(nom);
        li.appendChild(m);
        ul.appendChild(li);
      });
      t.conseils.forEach(function (c) {
        var li = cree('li', 'rdv__conseil');
        li.textContent = c;
        ul.appendChild(li);
      });
      avantages.appendChild(ul);
    }

    zone('duree').textContent = texteDuree(t);
    compte(zone('montant'), t.montant, t.nombre);

    var carte = zone('carte');
    carte.hidden = !t.carte;
    if (t.carte) {
      carte.textContent = 'Avec la carte de soins à ' + euros(t.carte.prix) + ', vous disposez de ' + euros(t.carte.credit) + ' chez PUR, ';
      var lien = cree('a', 'lien-texte');
      lien.href = 'forfaits.html#cartes';
      lien.textContent = 'voir les cartes';
      carte.appendChild(lien);
    }

    liens(t);
    if (zone('resultats').childElementCount) chercher();
    dejaPeint = true;
  }

  /* 5. Recherche d'un soin */

  var champ = tiroir.querySelector('#rdv-recherche');

  function simple(texte) {
    return texte.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\u00a0/g, ' ');
  }

  function chercher() {
    var resultats = zone('resultats');
    var mots = simple(champ.value).split(/\s+/).filter(function (m) { return m.length > 1; });
    resultats.textContent = '';
    if (!mots.length || !catalogue) return;
    var trouves = catalogue.soins.filter(function (f) {
      return mots.every(function (m) { return f.r.indexOf(m) >= 0; });
    });
    if (!trouves.length) {
      var rien = cree('li', 'rdv__rien');
      rien.textContent = 'Aucun soin ne correspond à cette recherche';
      resultats.appendChild(rien);
      return;
    }
    trouves.slice(0, 8).forEach(function (f) {
      var s = versSoin(f);
      var li = cree('li', 'rdv__resultat');
      var nom = cree('span', 'rdv__nom');
      nom.textContent = s.nom;
      if (s.detail) {
        var det = cree('span', 'rdv__detail');
        det.textContent = s.detail;
        nom.appendChild(det);
      }
      var p = cree('span', 'rdv__prix');
      p.textContent = prix(s);
      var b = cree('button', 'tarif__ajout');
      b.type = 'button';
      b.dataset.cle = s.cle;
      b.setAttribute('aria-pressed', present(s.cle) ? 'true' : 'false');
      b.setAttribute('aria-label', 'Ajouter ' + s.nom + (s.detail ? ' ' + s.detail : '') + ' à mon rendez vous');
      b.addEventListener('click', function (e) {
        e.stopPropagation();
        if (present(s.cle)) { selection = selection.filter(function (x) { return x.cle !== s.cle; }); peindre(); }
        else ajouter(s);
      });
      li.appendChild(nom);
      li.appendChild(p);
      li.appendChild(b);
      resultats.appendChild(li);
    });
    if (trouves.length > 8) {
      var suite = cree('li', 'rdv__rien');
      suite.textContent = trouves.length - 8 + ' autres soins, précisez votre recherche';
      resultats.appendChild(suite);
    }
  }

  champ.addEventListener('input', chercher);

  /* 6. Envoi */

  function creneau() {
    var jour = jours.filter(function (j) { return j.cle === choix.jour; })[0];
    var moment = MOMENTS.filter(function (m) { return m.cle === choix.moment; })[0];
    return [jour && jour.phrase, moment && moment.phrase].filter(Boolean).join(', ');
  }

  function message(t) {
    var m = MAISONS[choix.maison];
    var lignes = ['Bonjour, je souhaite réserver chez PUR ' + m.nom, '', 'Mes soins'];
    selection.forEach(function (s) {
      var q = s.q || 1;
      lignes.push(s.nom + (s.detail ? ' ' + s.detail : '') + (q > 1 ? ', ' + q + ' séances, ' + euros(s.prix * q) : ', ' + prix(s)));
    });
    if (t.avantages.length) {
      lignes.push('', 'Avantages');
      t.avantages.forEach(function (a) { lignes.push(a.nom + ', ' + euros(a.montant) + ' déduits'); });
    }
    lignes.push('', 'Total estimé ' + t.montant);
    if (t.minutes) lignes.push('Durée estimée ' + texteDuree(t));
    if (creneau()) lignes.push('Créneau souhaité ' + creneau());
    return lignes.join('\n').replace(/\u00a0/g, ' ');
  }

  function liens(t) {
    var m = MAISONS[choix.maison];
    var texte = message(t || calcul());
    zone('whatsapp').href = 'https://wa.me/' + m.whatsapp + '?text=' + encodeURIComponent(texte);
    zone('agenda').href = m.reservation;
    zone('courriel').href = 'mailto:contact@pur-paris.com?subject=' + encodeURIComponent('Demande de rendez vous, PUR ' + m.nom) + '&body=' + encodeURIComponent(texte);
  }

  /* 7. Actions */

  function ajouter(soin) {
    if (present(soin.cle)) return;
    selection = selection.concat(soin);
    peindre(soin.cle);
  }

  function lire(bouton) {
    var d = bouton.dataset;
    return {
      cle: d.cle,
      nom: d.nom,
      detail: d.detail || '',
      mode: d.mode || 'fixe',
      prix: d.prix ? Number(d.prix) : null,
      max: d.max ? Number(d.max) : null,
      duree: d.duree ? Number(d.duree) : null,
      supplement: d.supp === '1'
    };
  }

  tiroir.addEventListener('change', function (e) {
    var champChoix = e.target;
    if (champChoix.name === 'rdv-maison') choix.maison = champChoix.value;
    if (champChoix.name === 'rdv-jour') choix.jour = champChoix.value;
    if (champChoix.name === 'rdv-moment') choix.moment = champChoix.value;
    stocke(CLE_CHOIX, choix);
    liens();
  });

  zone('vider').addEventListener('click', function () { selection = []; champ.value = ''; zone('resultats').textContent = ''; peindre(); });

  zone('copier').addEventListener('click', function () {
    var bouton = zone('copier');
    var texte = message(calcul());
    function fait() {
      bouton.textContent = 'Récapitulatif copié';
      setTimeout(function () { bouton.textContent = 'Copier le récapitulatif'; }, 2200);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(texte).then(fait, function () {});
  });

  barre.querySelector('[data-selection-ouvrir]').addEventListener('click', function () { PUR.ouvrir(tiroir); });

  doc.addEventListener('click', function (e) {
    var bouton = e.target.closest('.tarif__ajout');
    if (bouton && !bouton.closest('#selection')) {
      var soin = lire(bouton);
      if (present(soin.cle)) { selection = selection.filter(function (s) { return s.cle !== soin.cle; }); peindre(); }
      else ajouter(soin);
      return;
    }
    if (e.target.closest('[data-selection-voir]')) { e.preventDefault(); PUR.ouvrir(tiroir); }
  });

  peindre();
  PUR.selection = { lire: function () { return selection.slice(); }, peindre: peindre };

  fetch('assets/data/catalogue.json')
    .then(function (reponse) { return reponse.json(); })
    .then(function (donnees) {
      var noms = {};
      donnees.univers.forEach(function (u) { noms[u.id] = u.nom; });
      donnees.soins.forEach(function (f) {
        f.r = simple(f.n + ' ' + f.g + ' ' + noms[univers(f.c)] + ' ' + (f.d || ''));
        fiches[f.c] = f;
      });
      catalogue = donnees;
      dejaPeint = false;
      peindre();
    })
    .catch(function () {});
})();
