/* PUR Maison de beauté : composition du rendez vous
   Maquette de refonte conçue par Levan Olhesashvili

   Chaque tarif de la carte porte un bouton d'ajout
   Le rendez vous suit le visiteur de page en page, montre chaque soin avec sa photo,
   calcule le total, la durée et les avantages annoncés par la maison,
   puis part vers WhatsApp, l'agenda ou un courriel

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

  function nomUnivers(cle) {
    var u = catalogue && catalogue.univers.filter(function (x) { return x.id === univers(cle); })[0];
    return u ? u.nom : '';
  }

  function majuscule(texte) { return texte.charAt(0).toUpperCase() + texte.slice(1); }

  /* Ce que le rendez vous affiche d'un soin : sa famille, son nom court, ses précisions
     « Soins Dermalogica, Hydrafacial » devient Hydrafacial, rangé sous Soins Dermalogica */
  function libelle(s) {
    var f = fiche(s);
    var famille = f.g || nomUnivers(s.cle);
    var nom = s.nom;
    var precisions = s.detail ? [s.detail] : [];
    if (f.g && nom.indexOf(f.g + ', ') === 0) nom = nom.slice(f.g.length + 2);
    var forfait = /^(Forfait [A-Z]), (.+)$/.exec(nom);
    if (forfait) { nom = forfait[1]; precisions.push(forfait[2]); }
    if (f.g && univers(s.cle) === 'homme') famille = 'Homme, ' + f.g.charAt(0).toLowerCase() + f.g.slice(1);
    return { famille: famille, nom: majuscule(nom), precisions: precisions.join(', ') };
  }

  function ecrit(balise, classe, texte) {
    var el = cree(balise, classe);
    el.textContent = texte;
    return el;
  }

  /* La photo d'un soin, au format 4:5
     Le cadre garde sa place tant que l'image n'est pas là, puis l'image se pose en fondu
     Une vignette déjà affichée est reprise telle quelle, sans clignement */
  var cadres = {};

  function vignette(image, memoire) {
    if (memoire && cadres[memoire] && cadres[memoire].image === image) return cadres[memoire].el;
    var cadre = cree('span', 'vignette');
    if (image) {
      var img = cree('img');
      img.alt = '';
      img.width = 200;
      img.height = 250;
      img.decoding = 'async';
      img.addEventListener('load', function () { img.setAttribute('data-pret', ''); });
      img.src = 'assets/img/vignettes/' + image + '.webp';
      if (img.complete && img.naturalWidth) img.setAttribute('data-pret', '');
      cadre.appendChild(img);
    }
    if (memoire) cadres[memoire] = { image: image, el: cadre };
    return cadre;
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
        ajouts.push({ fiche: quatreMains, nom: 'Vos deux soins à quatre mains' });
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
      '<span class="selection-barre__images" data-selection-images aria-hidden="true"></span>' +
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
        '<p class="rdv__annule" data-rdv-annule hidden><span></span><button type="button" class="lien-texte">Annuler</button></p>' +
        '<div data-rdv-vide class="rdv__vide">' +
          '<p>Choisissez vos soins dans la carte ou avec la recherche</p>' +
          '<p>Le total, la durée et les avantages de la maison se calculent au fur et à mesure</p>' +
        '</div>' +
        '<div data-rdv-liste></div>' +
        '<div data-rdv-avantages></div>' +
        '<p class="rdv__carte" data-rdv-carte></p>' +
        '<div class="rdv__recherche">' +
          '<label class="rdv__titre" for="rdv-recherche">Ajouter un soin</label>' +
          '<input class="champ__saisie" type="text" inputmode="search" id="rdv-recherche" placeholder="Manucure, balayage, drainage" autocomplete="off" enterkeyhint="search">' +
          '<ul class="rdv__resultats" data-rdv-resultats aria-live="polite"></ul>' +
        '</div>' +
        '<div data-rdv-ajouts></div>' +
        '<div data-rdv-univers>' +
          '<a class="lien rdv__vers-carte" href="tarifs.html">La carte des soins ' + icone('fleche', 'icone--fleche') + '</a>' +
        '</div>' +
        '<div data-rdv-plein>' +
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

  /* Le nombre de soins, à côté du titre du panneau */
  var compteur = cree('span', 'rdv__compte');
  tiroir.querySelector('#selection-titre').appendChild(compteur);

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
    var l = libelle(s);
    var q = s.q || 1;
    var li = cree('li', 'rdv__ligne');
    li.appendChild(vignette(fiche(s).i, s.cle));

    var texte = cree('div', 'rdv__texte');
    if (l.famille) texte.appendChild(ecrit('p', 'rdv__famille', l.famille));
    texte.appendChild(ecrit('p', 'rdv__nom', l.nom));
    if (l.precisions) texte.appendChild(ecrit('p', 'rdv__detail', l.precisions));
    li.appendChild(texte);

    var bouton = cree('button', 'rdv__retirer');
    bouton.type = 'button';
    bouton.setAttribute('aria-label', 'Retirer ' + s.nom);
    bouton.addEventListener('click', function () { retirer([s.cle]); });
    li.appendChild(bouton);

    /* Une cure se compose séance par séance */
    if (estCure(s)) {
      var offertes = Math.floor(q / LOT_CURE);
      var pas = cree('div', 'rdv__seances');
      var moins = cree('button', 'pas pas--moins');
      var plus = cree('button', 'pas pas--plus');
      moins.type = plus.type = 'button';
      moins.setAttribute('aria-label', 'Une séance de moins pour ' + s.nom);
      plus.setAttribute('aria-label', 'Une séance de plus pour ' + s.nom);
      moins.disabled = q <= 1;
      plus.disabled = q >= 12;
      moins.addEventListener('click', function () { s.q = Math.max(1, q - 1); peindre(); });
      plus.addEventListener('click', function () { s.q = Math.min(12, q + 1); peindre(); });
      pas.appendChild(moins);
      pas.appendChild(ecrit('span', 'rdv__nombre', String(q)));
      pas.appendChild(plus);
      pas.appendChild(ecrit('span', 'rdv__unite', q > 1 ? 'séances' : 'séance'));
      li.appendChild(pas);

      var note = cree('p', 'rdv__note');
      if (offertes) {
        note.textContent = 'dont ' + offertes + (offertes > 1 ? ' offertes' : ' offerte');
      } else {
        var cure = ecrit('button', 'lien-texte', 'Cure de 6 séances, la 6e offerte');
        cure.type = 'button';
        cure.addEventListener('click', function () { s.q = LOT_CURE; peindre(); });
        note.appendChild(cure);
      }
      li.appendChild(note);
    }

    li.appendChild(ecrit('p', 'rdv__prix', q > 1 && s.mode === 'fixe' ? euros(s.prix * q) : prix(s)));
    return li;
  }

  /* Un soin retiré peut revenir à sa place pendant quelques secondes */
  var partis = [];
  var minuteur = null;

  function oublie() {
    clearTimeout(minuteur);
    partis = [];
    zone('annule').hidden = true;
  }

  function retirer(cles) {
    var retires = [];
    selection.forEach(function (s, rang) {
      if (cles.indexOf(s.cle) >= 0) retires.push({ soin: s, rang: rang });
    });
    if (!retires.length) return;
    selection = selection.filter(function (s) { return cles.indexOf(s.cle) < 0; });
    retires.forEach(function (r) { delete cadres[r.soin.cle]; });
    clearTimeout(minuteur);
    partis = retires;
    zone('annule').firstChild.textContent = retires.length > 1 ? retires.length + ' soins retirés' : 'Soin retiré';
    zone('annule').hidden = false;
    minuteur = setTimeout(oublie, 7000);
    peindre();
  }

  zone('annule').querySelector('button').addEventListener('click', function () {
    var retour = partis;
    oublie();
    retour.forEach(function (r) {
      if (!present(r.soin.cle)) selection.splice(Math.min(r.rang, selection.length), 0, r.soin);
    });
    peindre(retour.length === 1 ? retour[0].soin.cle : null);
  });

  /* Sans soin, le panneau ouvre sur les univers de la maison */
  function peindreUnivers() {
    var boite = zone('univers');
    if (!catalogue || boite.querySelector('.rdv__univers')) return;
    var ici = location.pathname.split('/').pop();
    var grille = cree('ul', 'rdv__univers');
    catalogue.univers.forEach(function (u) {
      var li = cree('li');
      var a = cree('a');
      a.href = u.page;
      a.appendChild(vignette(u.i));
      a.appendChild(ecrit('span', 'rdv__univers-nom', u.nom));
      if (u.page === ici) a.addEventListener('click', function (e) { e.preventDefault(); PUR.fermer(tiroir); });
      li.appendChild(a);
      grille.appendChild(li);
    });
    boite.insertBefore(titre('Les soins de la maison'), boite.firstChild);
    boite.insertBefore(grille, boite.querySelector('.rdv__vers-carte'));
  }

  var dejaPeint = false;

  function peindre(nouvelle) {
    stocke(CLE_SELECTION, selection);
    var n = selection.length;
    var t = calcul();

    barre.setAttribute('data-visible', n ? 'true' : 'false');
    if (n) corps.setAttribute('data-selection', 'true'); else corps.removeAttribute('data-selection');
    var nombre = barre.querySelector('[data-selection-nombre]');
    nombre.textContent = n + (n > 1 ? ' soins' : ' soin');
    nombre.appendChild(ecrit('span', 'selection-barre__suite', n > 1 ? ' choisis' : ' choisi'));
    var images = barre.querySelector('[data-selection-images]');
    images.textContent = '';
    selection.slice(-3).forEach(function (s) {
      if (fiche(s).i) images.appendChild(vignette(fiche(s).i, 'barre ' + s.cle));
    });
    compteur.textContent = n ? n + (n > 1 ? ' soins' : ' soin') : '';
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
    zone('univers').hidden = n > 0;
    zone('plein').hidden = !n;
    zone('pied').hidden = !n;
    if (!n) peindreUnivers();

    /* Les soins, dans l'ordre où ils ont été choisis */
    var liste = zone('liste');
    liste.textContent = '';
    if (n) {
      var soins = cree('ul', 'rdv__liste');
      selection.forEach(function (s) {
        var li = ligneSoin(s);
        if (s.cle === nouvelle) li.setAttribute('data-nouveau', '');
        soins.appendChild(li);
      });
      liste.appendChild(soins);
    }

    /* Pour compléter : le supplément quatre mains, les options des univers choisis */
    var ajouts = zone('ajouts');
    ajouts.textContent = '';
    if (t.ajouts.length) {
      ajouts.appendChild(titre('Pour compléter'));
      var rang = cree('ul', 'rdv__ajouts');
      t.ajouts.forEach(function (a) {
        var soin = versSoin(a.fiche);
        var li = cree('li');
        var b = cree('button', 'rdv__ajout');
        b.type = 'button';
        b.setAttribute('aria-label', 'Ajouter ' + soin.nom + ' à mon rendez vous');
        b.appendChild(vignette(a.fiche.i, 'ajout ' + soin.cle));
        var texte = cree('span', 'rdv__ajout-texte');
        texte.appendChild(ecrit('span', 'rdv__ajout-nom', a.nom !== a.fiche.n ? a.nom : libelle(soin).nom));
        texte.appendChild(ecrit('span', 'rdv__ajout-prix', prix(soin)));
        b.appendChild(texte);
        b.appendChild(cree('span', 'rdv__ajout-plus'));
        b.addEventListener('click', function () { ajouter(soin); });
        li.appendChild(b);
        rang.appendChild(li);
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
      var l = libelle(s);
      var li = cree('li', 'rdv__resultat');
      var nom = cree('div', 'rdv__texte');
      var sous = [l.famille, l.precisions].filter(Boolean).join(', ');
      nom.appendChild(ecrit('p', 'rdv__nom', l.nom));
      if (sous) nom.appendChild(ecrit('p', 'rdv__detail', sous));
      var p = ecrit('span', 'rdv__prix', prix(s));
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
      li.appendChild(vignette(f.i));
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
    oublie();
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

  zone('vider').addEventListener('click', function () {
    champ.value = '';
    zone('resultats').textContent = '';
    retirer(selection.map(function (s) { return s.cle; }));
  });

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

  /* Le catalogue est revalidé à chaque visite : un tarif corrigé ne reste pas en mémoire */
  fetch('assets/data/catalogue.json', { cache: 'no-cache' })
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
