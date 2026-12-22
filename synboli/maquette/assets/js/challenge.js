/* Synboli, constructeur de défi matériau (challenge.html)

   Tout le texte affiché vient de challenge.html ou de assets/data/challenge.json, jamais de ce fichier

   État : gardé dans le fragment de l'adresse (#i=pharma&a=patches&m=adhesion,biocompatibility&...)
   Le fragment n'est jamais envoyé au serveur : la page n'enregistre rien tant qu'on n'a pas envoyé le brief,
   gardé alors dans ce navigateur seulement (magasin.js, lu par le tableau de bord) ; un lien copié rouvre exactement le même défi
     i application du menu (clé « industries » du JSON), a cas d'usage (ou autre), ao cas d'usage libre, m must have, n nice to have, s point de départ,
     r contraintes, h horizon, d essais déjà faits, q quantité, t notes, e étape affichée, res résultat construit, ref référence

   Règle de recommandation (le point de départ choisi à l'étape 4 mène à l'offre) :
     data   un produit à améliorer et des données de R&D            Perform
     spec   une spécification qu'aucun matériau actuel n'atteint    Discover
   Les phrases « Why this offer » sont dans challenge.json, rubrique rules

   Ce qui ne concerne qu'une offre porte data-pour="perform" ou data-pour="discover" dans challenge.html (question sur les essais
   déjà faits ou sur la quantité, frise des durées, entonnoir) : majPour() n'affiche que ce qui répond au point de départ choisi */
(function () {
  'use strict';

  var racine = document.querySelector('[data-defi]');
  if (!racine) return;

  var NS = 'http://www.w3.org/2000/svg';
  var html = document.documentElement;
  var calme = html.classList.contains('capture') || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var mobile = window.matchMedia('(max-width: 959.98px)');
  var etroit = window.matchMedia('(max-width: 639.98px)');
  /* pages françaises (fr/challenge.html) : données challenge.fr.json, deux points précédés d'une espace, dates en français.
     L'adresse des données part de celle de ce script, car la page peut être à la racine ou dans fr/ */
  var francais = html.lang === 'fr';
  var DEUX_POINTS = francais ? '\u00a0: ' : ': ';
  var source = (document.currentScript && document.currentScript.src) || new URL('assets/js/challenge.js', document.baseURI).href;
  var version = new URL(source).searchParams.get('v') || '';
  var donnees = new URL('../data/challenge' + (francais ? '.fr' : '') + '.json' + (version ? '?v=' + version : ''), source).href;

  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function el(balise, classe, texte) {
    var n = document.createElement(balise);
    if (classe) n.className = classe;
    if (texte != null) n.textContent = texte;
    return n;
  }
  function icone(id, classe) {
    var s = document.createElementNS(NS, 'svg');
    s.setAttribute('aria-hidden', 'true');
    s.setAttribute('focusable', 'false');
    if (classe) s.setAttribute('class', classe);
    var u = document.createElementNS(NS, 'use');
    u.setAttribute('href', '#' + id);
    s.appendChild(u);
    return s;
  }
  function fmt(t, v) { return String(t).replace(/\{(\w+)\}/g, function (m, k) { return v[k] != null ? v[k] : m; }); }
  /* même typographie que construire.py : apostrophes, espaces insécables entre nombre et unité */
  function soigne(t) {
    return String(t)
      .replace(/(\d) to (\d)/g, '$1\u00a0to\u00a0$2')
      .replace(/(\d) (months?|weeks?|years?|g|kg)\b/g, '$1\u00a0$2')
      .replace(/'/g, '\u2019');
  }

  /* une valeur écrite après un deux points commence en minuscule */
  function minuscule(t) { return t.charAt(0).toLowerCase() + t.slice(1); }

  var D = null;
  var etat = { i: '', a: '', ao: '', m: [], n: [], s: '', r: [], h: '', d: '', q: '', t: '', e: 1, res: false, ref: '' };
  var reco = null;
  var form = $('[data-formulaire]');
  var annonce = $('[data-annonce]');
  var annonceOffre = $('[data-annonce-offre]');

  /* ---------- Données ---------- */

  function industrie() {
    if (!D) return null;
    for (var k = 0; k < D.industries.length; k++) if (D.industries[k].id === etat.i) return D.industries[k];
    return null;
  }
  function applicationsDe(ind) {
    if (!ind) return [];
    return ind.applications.concat(D.crossApplications.filter(function (c) { return c.industries.indexOf(ind.id) >= 0; }));
  }
  function application() {
    var ind = industrie();
    if (!ind || !etat.a) return null;
    if (etat.a === 'autre') return { id: 'autre', autre: true, name: etat.ao.trim(), families: [] };
    var liste = applicationsDe(ind);
    for (var k = 0; k < liste.length; k++) if (liste[k].id === etat.a) return liste[k];
    return null;
  }
  function parId(liste, id) {
    for (var k = 0; k < liste.length; k++) if (liste[k].id === id) return liste[k];
    return null;
  }
  function nom(liste, id) { var x = parId(liste, id); return x ? x.name : ''; }
  function niveau(id) { return etat.m.indexOf(id) >= 0 ? 2 : etat.n.indexOf(id) >= 0 ? 1 : 0; }

  function nouvelleRef() {
    var d = new Date();
    return String(d.getFullYear()).slice(2) + String(d.getMonth() + 1).padStart(2, '0') + String(Math.floor(Math.random() * 10000)).padStart(4, '0');
  }
  function refTexte() { return D.ui.refPrefix + ' ' + etat.ref.slice(0, 4) + ' ' + etat.ref.slice(4); }
  function dateTexte(longue) {
    /* en français, le mois abrégé porte un point (déc.) : il est toujours écrit en entier */
    return new Intl.DateTimeFormat(francais ? 'fr-FR' : 'en-GB', { day: 'numeric', month: longue || francais ? 'long' : 'short', year: 'numeric' }).format(new Date());
  }

  /* ---------- Validation et recommandation ---------- */

  function manque(n) {
    if (n === 1) return !etat.i;
    if (n === 2) { var app = application(); return !app || (app.autre && !app.name); }
    if (n === 3) return !(etat.m.length + etat.n.length);
    if (n === 4) return !etat.s;
    return false;
  }
  function complet() { return !manque(1) && !manque(2) && !manque(3) && !manque(4); }

  function recommander() {
    if (!etat.s) return null;
    var r = D.rules[etat.s];
    return { offre: parId(D.offers, r.offer), aussi: parId(D.offers, r.also), pourquoi: r.why, aussiPourquoi: r.alsoWhy };
  }

  /* la quantité ne concerne que Discover, les essais déjà faits que Perform : une seule des deux questions compte */
  function champPropre() { return etat.s === 'data' ? 'records' : 'quantity'; }
  function champsComptes() { return CHAMPS_COMPTES.concat(champPropre()); }
  function majPour() {
    var offre = etat.s ? D.rules[etat.s].offer : '';
    $$('[data-pour]').forEach(function (x) { x.hidden = x.getAttribute('data-pour') !== offre; });
    $$('[data-champ="records"], [data-doc-champ="records"]').forEach(function (x) { x.hidden = champPropre() !== 'records'; });
    $$('[data-champ="quantity"], [data-doc-champ="quantity"]').forEach(function (x) { x.hidden = champPropre() !== 'quantity'; });
  }

  /* ---------- Valeurs de la fiche ---------- */

  function valeurs() {
    var ind = industrie(), app = application();
    var noms = function (ids) { return ids.map(function (id) { return D.properties[id] ? D.properties[id].name : ''; }).filter(Boolean); };
    return {
      industry: ind ? ind.name : '',
      application: app ? app.name : '',
      families: app && app.name ? (app.families.length ? app.families.join(', ') : D.ui.familiesNone) : '',
      must: noms(etat.m),
      nice: noms(etat.n),
      start: nom(D.starts, etat.s),
      regulatory: etat.r.map(function (id) { return nom(D.regulations, id); }).filter(Boolean).join(', '),
      horizon: nom(D.horizons, etat.h),
      records: etat.s === 'data' ? nom(D.records, etat.d) : '',
      quantity: etat.s === 'data' ? '' : nom(D.quantities, etat.q),
      notes: etat.t.trim(),
      offer: etat.res && reco ? reco.offre.name : ''
    };
  }
  var CHAMPS_COMPTES = ['industry', 'application', 'must', 'nice', 'start', 'regulatory', 'horizon', 'notes'];
  function rempli(v) { return Array.isArray(v) ? v.length > 0 : !!v; }

  /* ---------- Rendu des étapes ---------- */

  function rendreApplications() {
    var zone = $('[data-applications]');
    var vide = $('[data-etape="2"] [data-vide]');
    zone.textContent = '';
    var ind = industrie();
    vide.hidden = !!ind;
    if (!ind) return;
    applicationsDe(ind).forEach(function (app, k) {
      var id = 'defi-app-' + app.id;
      var label = el('label', 'defi-appli');
      var input = el('input');
      input.type = 'radio'; input.name = 'application'; input.value = app.id;
      input.setAttribute('aria-labelledby', id + '-nom');
      input.setAttribute('aria-describedby', id + '-detail' + (app.families.length ? ' ' + id + '-familles' : ''));
      label.appendChild(input);
      label.appendChild(el('span', 'defi-marque')).setAttribute('aria-hidden', 'true');
      var corps = el('span', 'defi-appli-corps');
      var tete = el('span', 'defi-appli-tete');
      var n = el('span', 'defi-appli-nom', soigne(app.name)); n.id = id + '-nom';
      tete.appendChild(n);
      if (app.tag) tete.appendChild(el('span', 'defi-appli-tag', app.tag));
      corps.appendChild(tete);
      var d = el('span', 'defi-appli-detail', soigne(app.detail)); d.id = id + '-detail';
      corps.appendChild(d);
      if (app.families.length) {
        var f = el('span', 'defi-familles'); f.id = id + '-familles';
        f.appendChild(el('span', 'defi-masque', D.fields.families));
        app.families.forEach(function (x) { f.appendChild(el('span', 'defi-famille', x)); });
        corps.appendChild(f);
      }
      label.appendChild(corps);
      zone.appendChild(label);
    });
    /* autre application, avec un champ court qui se déplie */
    var bloc = el('div', 'defi-appli-bloc');
    var label = el('label', 'defi-appli');
    var input = el('input');
    input.type = 'radio'; input.name = 'application'; input.value = 'autre';
    input.setAttribute('aria-labelledby', 'defi-app-autre-nom');
    input.setAttribute('aria-describedby', 'defi-app-autre-detail');
    label.appendChild(input);
    label.appendChild(el('span', 'defi-marque')).setAttribute('aria-hidden', 'true');
    var corps = el('span', 'defi-appli-corps');
    var n = el('span', 'defi-appli-nom', D.other.name); n.id = 'defi-app-autre-nom';
    var d = el('span', 'defi-appli-detail', D.other.detail); d.id = 'defi-app-autre-detail';
    corps.appendChild(n); corps.appendChild(d);
    label.appendChild(corps);
    bloc.appendChild(label);
    var tiroir = el('div', 'defi-autre'); tiroir.setAttribute('data-autre', '');
    var dedans = el('div');
    var interieur = el('div', 'defi-autre-interieur');
    var lab = el('label', 'defi-masque', D.other.label); lab.htmlFor = 'defi-autre-champ';
    var champ = el('input', 'defi-champ');
    champ.type = 'text'; champ.id = 'defi-autre-champ'; champ.name = 'autre'; champ.maxLength = 80;
    champ.placeholder = D.other.placeholder; champ.value = etat.ao;
    interieur.appendChild(lab); interieur.appendChild(champ);
    dedans.appendChild(interieur); tiroir.appendChild(dedans);
    bloc.appendChild(tiroir);
    zone.appendChild(bloc);
  }

  function segments(conteneur, nomGroupe, options, prefixe) {
    options.forEach(function (o, k) {
      var input = el('input');
      input.type = 'radio'; input.name = nomGroupe; input.value = o.value; input.id = prefixe + k;
      var label = el('label', null, soigne(o.label)); label.htmlFor = input.id;
      conteneur.appendChild(input); conteneur.appendChild(label);
    });
  }

  function rendreProprietes() {
    var zone = $('[data-proprietes]');
    var ind = industrie();
    $('[data-etape="3"] [data-vide]').hidden = !!ind;
    $('[data-compteur]').hidden = !ind;
    zone.textContent = '';
    if (!ind) return;
    ind.properties.forEach(function (id) {
      var p = D.properties[id];
      if (!p) return;
      var ligne = el('div', 'defi-propriete');
      ligne.setAttribute('data-propriete', id);
      var texte = el('div', 'defi-propriete-texte');
      var n = el('span', 'defi-propriete-nom', p.name); n.id = 'defi-p-' + id;
      var a = el('span', 'defi-propriete-aide', soigne(p.hint)); a.id = 'defi-p-' + id + '-aide';
      texte.appendChild(n); texte.appendChild(a);
      var seg = el('div', 'defi-segments');
      seg.setAttribute('role', 'radiogroup');
      seg.setAttribute('aria-labelledby', n.id);
      seg.setAttribute('aria-describedby', a.id);
      segments(seg, 'p-' + id, D.levels.map(function (l, k) { return { value: String(k), label: l }; }), 'defi-p-' + id + '-');
      ligne.appendChild(texte); ligne.appendChild(seg);
      zone.appendChild(ligne);
    });
  }

  function rendreEtape4() {
    var departs = $('[data-departs]');
    D.starts.forEach(function (s) {
      var label = el('label', 'defi-depart');
      var input = el('input');
      input.type = 'radio'; input.name = 'depart'; input.value = s.id;
      input.setAttribute('aria-labelledby', 'defi-d-' + s.id);
      input.setAttribute('aria-describedby', 'defi-d-' + s.id + '-detail');
      label.appendChild(input);
      var offre = D.rules[s.id].offer;
      label.classList.add('ton-' + offre);
      var ic = el('span', 'defi-depart-icone sceau'); ic.setAttribute('aria-hidden', 'true');
      ic.appendChild(icone('i-' + offre, 'icone'));
      label.appendChild(ic);
      var texte = el('span', 'defi-depart-texte');
      var n = el('span', 'defi-depart-nom', s.name); n.id = 'defi-d-' + s.id;
      var d = el('span', 'defi-depart-detail', soigne(s.detail)); d.id = 'defi-d-' + s.id + '-detail';
      texte.appendChild(n); texte.appendChild(d);
      label.appendChild(texte);
      label.appendChild(el('span', 'defi-marque')).setAttribute('aria-hidden', 'true');
      departs.appendChild(label);
    });
    var regl = $('[data-reglementations]');
    D.regulations.forEach(function (r) {
      var label = el('label', 'defi-puce');
      var input = el('input');
      input.type = 'checkbox'; input.name = 'reglementation'; input.value = r.id;
      label.appendChild(input);
      var cas = el('span', 'defi-puce-case'); cas.setAttribute('aria-hidden', 'true');
      cas.appendChild(icone('defi-i-coche'));
      label.appendChild(cas);
      label.appendChild(el('span', null, r.name));
      regl.appendChild(label);
    });
    segments($('[data-horizons]'), 'horizon', D.horizons.map(function (h) { return { value: h.id, label: h.name }; }), 'defi-h-');
    segments($('[data-essais]'), 'essais', D.records.map(function (q) { return { value: q.id, label: soigne(q.name) }; }), 'defi-r-');
    segments($('[data-quantites]'), 'quantite', D.quantities.map(function (q) { return { value: q.id, label: soigne(q.name) }; }), 'defi-q-');
    var pips = $('[data-pips]');
    for (var k = 0; k < D.mustLimit; k++) pips.appendChild(el('i'));
    $$('[data-jauge]').forEach(function (j) { for (var k = 0; k < champsComptes().length; k++) j.appendChild(el('i')); });
  }

  /* reporte l'état dans les contrôles (après un rendu ou une restauration) */
  function appliquerEntrees() {
    $$('input[name="industrie"]', form).forEach(function (x) { x.checked = x.value === etat.i; });
    $$('input[name="application"]', form).forEach(function (x) { x.checked = x.value === etat.a; });
    var champ = $('#defi-autre-champ');
    if (champ && champ.value !== etat.ao) champ.value = etat.ao;
    $$('.defi-propriete', form).forEach(function (ligne) {
      var id = ligne.getAttribute('data-propriete'), nv = String(niveau(id));
      $$('input', ligne).forEach(function (x) { x.checked = x.value === nv; });
    });
    $$('input[name="depart"]', form).forEach(function (x) { x.checked = x.value === etat.s; });
    $$('input[name="reglementation"]', form).forEach(function (x) { x.checked = etat.r.indexOf(x.value) >= 0; });
    $$('input[name="horizon"]', form).forEach(function (x) { x.checked = x.value === etat.h; });
    $$('input[name="essais"]', form).forEach(function (x) { x.checked = x.value === etat.d; });
    $$('input[name="quantite"]', form).forEach(function (x) { x.checked = x.value === etat.q; });
    var notes = $('[data-notes]');
    if (notes.value !== etat.t) notes.value = etat.t;
  }

  /* classes d'état des contrôles, compteurs */
  function majChoix() {
    $$('.defi-industrie, .defi-appli, .defi-depart, .defi-puce', form).forEach(function (l) {
      var x = $('input', l);
      l.classList.toggle('est-choisi', !!(x && x.checked));
    });
    $$('.defi-propriete', form).forEach(function (ligne) {
      ligne.setAttribute('data-niveau', String(niveau(ligne.getAttribute('data-propriete'))));
    });
    [['[data-horizons]', D.horizons, etat.h], ['[data-essais]', D.records, etat.d], ['[data-quantites]', D.quantities, etat.q]].forEach(function (g) {
      var seg = $(g[0]), k = -1;
      g[1].forEach(function (o, j) { if (o.id === g[2]) k = j; });
      if (k >= 0) seg.setAttribute('data-pos', String(k)); else seg.removeAttribute('data-pos');
    });
    var tiroir = $('[data-autre]');
    if (tiroir) tiroir.classList.toggle('est-ouvert', etat.a === 'autre');
    /* must have : limite douce */
    var n = etat.m.length, max = D.mustLimit;
    $$('[data-pips] i').forEach(function (p, k) { p.classList.toggle('est-plein', k < n); });
    $('[data-compteur]').classList.toggle('est-depasse', n > max);
    $('[data-compteur-texte]').textContent = fmt(n > max ? D.ui.mustOver : D.ui.mustCount, { n: n, max: max });
    var limite = $('[data-limite]');
    var texteLimite = n > max ? D.ui.mustOverNote : '';
    if (limite.textContent !== texteLimite) limite.textContent = texteLimite;
    $('[data-notes-compte]').textContent = fmt(D.ui.notesCount, { n: etat.t.length, max: D.notesMax });
    /* progression */
    $$('.defi-progression [data-aller]').forEach(function (b) {
      var k = +b.getAttribute('data-aller');
      if (!manque(k)) b.setAttribute('data-etat', 'fait'); else b.removeAttribute('data-etat');
    });
    majPour();
    majBoutonSuivant();
  }

  /* ---------- Fiche de spécification ---------- */

  var premierRendu = true;
  var fileAnnonce = null, minuterieAnnonce = 0;

  /* deux régions polies : la fiche et la recommandation ne s'écrasent pas */
  var minuterieOffre = 0;
  function annoncer(texte, delai, offre) {
    var zone = offre ? annonceOffre : annonce;
    if (offre) clearTimeout(minuterieOffre); else clearTimeout(minuterieAnnonce);
    var m = setTimeout(function () {
      zone.textContent = '';
      setTimeout(function () { zone.textContent = texte; }, 40);
    }, delai || 0);
    if (offre) minuterieOffre = m; else minuterieAnnonce = m;
  }

  function ecrireValeur(cible, valeur, champ) {
    cible.textContent = '';
    if (Array.isArray(valeur)) {
      var ul = el('ul', 'defi-liste defi-liste-' + champ);
      valeur.forEach(function (v) { ul.appendChild(el('li', null, v)); });
      cible.appendChild(ul);
    } else {
      cible.textContent = soigne(valeur);
    }
  }

  function majFiche() {
    var v = valeurs();
    var dernier = null;
    $$('[data-champ]').forEach(function (ligne) {
      var champ = ligne.getAttribute('data-champ');
      var valeur = v[champ];
      var cle = JSON.stringify(valeur);
      if (ligne.getAttribute('data-cle') === cle) return;
      ligne.setAttribute('data-cle', cle);
      var cible = $('[data-valeur]', ligne);
      ecrireValeur(cible, valeur, champ);
      ligne.classList.toggle('est-rempli', rempli(valeur));
      if (!premierRendu && !calme) {
        cible.classList.remove('est-ecrit'); ligne.classList.remove('est-flash');
        void cible.offsetWidth;
        if (rempli(valeur)) cible.classList.add('est-ecrit');
        ligne.classList.add('est-flash');
      }
      if (champ !== 'families' && champ !== 'offer') dernier = { champ: champ, valeur: valeur };
    });
    if (dernier && !premierRendu) {
      var texte = rempli(dernier.valeur)
        ? fmt(D.ui.announce.set, { field: D.fields[dernier.champ], value: Array.isArray(dernier.valeur) ? dernier.valeur.join(', ') : dernier.valeur })
        : fmt(D.ui.announce.cleared, { field: D.fields[dernier.champ] });
      annoncer(texte, 700);
    }
    var comptes = champsComptes();
    var nb = comptes.filter(function (c) { return rempli(v[c]); }).length;
    var compte = fmt(D.ui.fieldsCount, { n: nb, total: comptes.length });
    $$('[data-compte]').forEach(function (x) { x.textContent = compte; });
    $$('[data-jauge]').forEach(function (j) { $$('i', j).forEach(function (i, k) { i.classList.toggle('est-plein', k < nb); }); });
    var statut = $('[data-statut]');
    var pret = complet();
    statut.textContent = pret ? D.ui.status.ready : D.ui.status.draft;
    statut.classList.toggle('est-pret', pret);
    majDoc(v);
    direEtat(pret);
  }

  /* réponses utiles au polymère en relief de la fiche (offres3d.js) ; sans lui, rien ne change */
  function direEtat(pret) {
    var ind = industrie(), app = application();
    var rangs = function (ids) { return ids.map(function (id) { return ind ? ind.properties.indexOf(id) : -1; }).filter(function (k) { return k >= 0; }); };
    var ampleur = etat.s === 'data' ? D.records : D.quantities, choix = etat.s === 'data' ? etat.d : etat.q, n = 0;
    ampleur.forEach(function (x, k) { if (x.id === choix) n = k + 1; });
    window.synboliDefi = {
      application: etat.i,
      rang: !app ? -1 : app.autre ? 1 : applicationsDe(ind).indexOf(app),
      familles: app ? app.families.length : 0,
      proprietes: ind ? ind.properties.length : 0,
      indispensables: rangs(etat.m), souhaitees: rangs(etat.n),
      cadres: etat.r.length,
      offre: etat.s ? D.rules[etat.s].offer : '',
      ampleur: n, pret: pret, annonce: !!(etat.res && reco)
    };
    document.dispatchEvent(new CustomEvent('synboli:defi'));
  }

  /* ---------- Brief : document imprimable, texte du courriel ---------- */

  function majDoc(v) {
    $$('[data-doc-champ]').forEach(function (ligne) {
      var champ = ligne.getAttribute('data-doc-champ');
      var valeur = v[champ];
      var dd = $('dd', ligne);
      var texte = Array.isArray(valeur) ? valeur.join(', ') : valeur;
      dd.textContent = texte ? soigne(texte) : D.brief.empty;
      dd.classList.toggle('est-vide', !texte);
    });
    var titre = [v.industry, v.application].filter(Boolean).join(', ');
    $('[data-doc-titre]').textContent = soigne(titre);
    var r = etat.res ? reco : null;
    $('[data-doc-offre]').textContent = r ? soigne(r.offre.name + ', ' + r.offre.line) : D.brief.empty;
    $('[data-doc-raison]').textContent = r ? soigne(r.pourquoi) : '';
    $('[data-doc-livre]').textContent = r ? soigne(D.brief.delivered + DEUX_POINTS + minuscule(r.offre.delivered)) : '';
    $$('[data-date]').forEach(function (x) { x.textContent = dateTexte(false); });
    $$('[data-ref]').forEach(function (x) { x.textContent = refTexte(); });
    var envoyer = $('[data-envoyer]');
    if (envoyer) envoyer.href = mailto(v);
  }

  function texteBrief(v) {
    var B = D.brief, F = D.fields, L = [];
    var ligne = function (cle, val) { L.push(F[cle] + DEUX_POINTS + (Array.isArray(val) ? (val.join(', ') || B.empty) : (val || B.empty))); };
    L.push(B.greeting, '', B.intro, '');
    L.push(B.reference + DEUX_POINTS + refTexte(), B.date + DEUX_POINTS + dateTexte(true), '');
    ligne('industry', v.industry); ligne('application', v.application); ligne('families', v.families); L.push('');
    ligne('must', v.must); ligne('nice', v.nice); L.push('');
    ligne('start', v.start); ligne('regulatory', v.regulatory); ligne('horizon', v.horizon); ligne(champPropre(), v[champPropre()]); L.push('');
    if (v.notes) L.push(B.notesTitle + DEUX_POINTS.trimEnd(), v.notes, '');
    if (etat.res && reco) {
      L.push(B.offerTitle + DEUX_POINTS + reco.offre.name + ', ' + reco.offre.line);
      L.push(B.delivered + DEUX_POINTS + minuscule(reco.offre.delivered));
      L.push(B.why + DEUX_POINTS + reco.pourquoi);
      L.push(B.also + DEUX_POINTS + reco.aussi.name + ', ' + reco.aussiPourquoi, '');
    }
    L.push(B.link + DEUX_POINTS + lienPartage(), '');
    L.push(B.contactTitle + DEUX_POINTS.trimEnd());
    B.contactFields.forEach(function (c) { L.push(c + DEUX_POINTS); });
    return L.join('\r\n');
  }

  /* lien partageable : l'adresse en cours sans les paramètres d'affichage */
  function lienPartage() {
    var recherche = new URLSearchParams(location.search);
    ['capture', 'theme'].forEach(function (x) { recherche.delete(x); });
    var q = recherche.toString();
    return location.origin + location.pathname + (q ? '?' + q : '') + location.hash;
  }

  function mailto(v) {
    var sujet = v.industry && v.application
      ? fmt(D.brief.subject, { ref: refTexte(), industry: v.industry, application: v.application })
      : fmt(D.brief.subjectEmpty, { ref: refTexte() });
    var api = window.SynboliContenu;
    return 'mailto:' + ((api && api.coordonnee && api.coordonnee('email')) || 'contact@synboli.com') + '?subject=' + encodeURIComponent(sujet) + '&body=' + encodeURIComponent(texteBrief(v));
  }

  /* ---------- Envoi : le défi rejoint le tableau de bord de la démonstration, gardé dans ce navigateur (contenu.js) ---------- */

  var envoi = $('[data-envoi]'), envoiFait = $('[data-envoi-fait]'), demande = null, commence = false;

  function erreurEnvoi(champ) {
    var v = champ.value.trim();
    var cas = champ.required && !v ? 'vide' : champ.type === 'email' && v && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? 'format' : '';
    var boite = document.getElementById(champ.id + '-erreur');
    if (!boite) return '';
    $$('[data-cas]', boite).forEach(function (x) { x.hidden = x.getAttribute('data-cas') !== cas; });
    boite.hidden = !cas;
    if (cas) { champ.setAttribute('aria-invalid', 'true'); champ.setAttribute('aria-describedby', boite.id); }
    else { champ.removeAttribute('aria-invalid'); champ.removeAttribute('aria-describedby'); }
    return cas;
  }
  function envoyerDefi() {
    var champs = $$('input', envoi), fautif = champs.filter(function (c) { return !!erreurEnvoi(c); })[0];
    if (fautif) { fautif.focus(); return; }
    var v = valeurs(), app = application(), api = window.SynboliContenu;
    var recu = api && api.demander({
      id: demande, source: 'defi', nom: $('#defi-nom').value.trim(), societe: $('#defi-societe').value.trim(), email: $('#defi-email').value.trim(),
      sujet: [v.industry, v.application].filter(Boolean).join(', '), message: etat.t.trim(),
      details: {
        reference: refTexte(), application: etat.i, usage: etat.a === 'autre' ? etat.ao.trim() : etat.a, familles: app ? app.families.slice() : [],
        indispensable: etat.m.slice(), souhaite: etat.n.slice(), depart: etat.s, reglementation: etat.r.slice(), horizon: etat.h,
        essais: etat.s === 'data' ? etat.d : '', quantite: etat.s === 'data' ? '' : etat.q, offre: reco ? reco.offre.id : '', notes: etat.t.trim(), partage: lienPartage()
      }
    });
    var garde = !!(recu && recu.garde), tableau = $('[data-envoi-tableau]');
    if (garde) { demande = recu.id; tableau.href = tableau.getAttribute('href').split('#')[0] + '#/demandes/' + demande; }
    $$('[data-si]', envoiFait).forEach(function (x) { x.hidden = x.getAttribute('data-si') !== (garde ? 'garde' : 'refus'); });
    envoi.hidden = true;
    envoiFait.hidden = false;
    envoiFait.focus({ preventScroll: true });
  }
  /* un défi modifié après l'envoi peut repartir : le formulaire revient, la même demande sera mise à jour */
  function rouvrirEnvoi() { if (envoi && envoi.hidden) { envoi.hidden = false; envoiFait.hidden = true; } }
  function brancherEnvoi() {
    if (!envoi) return;
    envoi.addEventListener('submit', function (e) { e.preventDefault(); envoyerDefi(); });
    envoi.addEventListener('input', function (e) { if (e.target.getAttribute('aria-invalid') === 'true') erreurEnvoi(e.target); });
  }

  /* ---------- Résultat ---------- */

  var offreAffichee = '';

  function majResultat() {
    reco = complet() ? recommander() : null;
    var zone = $('[data-resultats]');
    if (!etat.res || !reco) { zone.hidden = true; return; }
    zone.hidden = false;
    var o = reco.offre;
    var carte = $('.defi-offre');
    var change = offreAffichee && offreAffichee !== o.id;
    D.offers.forEach(function (x) { zone.classList.toggle('ton-' + x.id, x === o); });
    $('[data-offre-icone]').setAttribute('href', '#i-' + o.id);
    $('[data-offre-besoin]').textContent = o.need;
    $('[data-offre-nom]').textContent = o.name;
    $('[data-offre-livre]').textContent = soigne(o.delivered);
    $('[data-offre-resume]').textContent = soigne(o.summary);
    $('[data-offre-raison]').textContent = soigne(reco.pourquoi);
    $('[data-offre-lien]').href = o.href;
    $('[data-aussi-nom]').textContent = reco.aussi.name;
    $('[data-aussi-nom]').href = reco.aussi.href;
    $('[data-aussi-raison]').textContent = soigne(reco.aussiPourquoi);
    var preuve = $('[data-preuve]');
    preuve.textContent = soigne(o.proof || '');
    preuve.hidden = !o.proof;
    if (change && !calme) {
      carte.classList.remove('est-change'); void carte.offsetWidth; carte.classList.add('est-change');
    }
    if (offreAffichee !== o.id) {
      if (offreAffichee) {
        annoncer(fmt(D.ui.announce.offer, { offer: o.name, line: o.line }), 1200, true);
        demanderEntonnoir();
      }
      offreAffichee = o.id;
    }
    /* frise, seulement pour une offre qui annonce une durée : 12 mois occupent 72 % de la piste */
    if (o.range) {
      var ligne = $('[data-frise-synboli]');
      $('[data-frise-offre]').textContent = o.name;
      $('[data-frise-duree]').textContent = soigne(o.duration);
      ligne.style.setProperty('--a', (o.range[0] / 12 * 72) + '%');
      ligne.style.setProperty('--b', (o.range[1] / 12 * 72) + '%');
      $('[data-frise-barre]').style.setProperty('--w', (o.range[0] / 12 * 72) + '%');
    }
  }

  /* ---------- Entonnoir (illustration) : des candidats au polymère livré pour Discover, des essais possibles aux essais à mener pour Perform ---------- */

  function aleatoire(graine) {
    var a = graine >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  var entonnoir = { cle: '', attente: false, vu: false };

  function cleEntonnoir(largeur) { return [largeur, etroit.matches, etat.i, etat.s, etat.ref].join('|'); }

  function dessinerEntonnoir(animer) {
    var svg = $('[data-entonnoir-svg]');
    if (!svg || $('[data-resultats]').hidden) return;
    var vertical = etroit.matches;
    var W = Math.round(svg.getBoundingClientRect().width);
    if (!W) return;
    var H = vertical ? 416 : Math.round(Math.max(240, Math.min(320, W * 0.25)));
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.style.height = H + 'px';
    entonnoir.cle = cleEntonnoir(W);
    var essais = etat.s === 'data';
    var Lg = vertical ? H : W, C = vertical ? W : H;
    function pos(u, v) { return vertical ? [C / 2 + v, u] : [u, C / 2 + v]; }
    function demi(t) { return C * (0.04 + 0.41 * Math.pow(1 - t, 1.25)); }
    var indice = Math.max(0, D.industries.indexOf(industrie()));
    var rnd = aleatoire(parseInt(etat.ref, 10) + (indice + 1) * 7919);
    svg.textContent = '';
    var cree = function (balise, attrs, classe) {
      var n = document.createElementNS(NS, balise);
      for (var k in attrs) n.setAttribute(k, attrs[k]);
      if (classe) n.setAttribute('class', classe);
      svg.appendChild(n);
      return n;
    };
    /* enveloppe */
    var haut = [], bas = [];
    for (var k = 0; k <= 60; k++) {
      var t = k / 60;
      haut.push(pos(t * Lg, -demi(t)));
      bas.push(pos(t * Lg, demi(t)));
    }
    var trace = function (p) { return p[0].toFixed(1) + ' ' + p[1].toFixed(1); };
    cree('path', { d: 'M' + haut.map(trace).join('L') + 'L' + bas.reverse().map(trace).join('L') + 'Z' }, 'defi-e-enveloppe');
    [0.25, 0.5, 0.75].forEach(function (t) {
      var a = pos(t * Lg, -C / 2), b = pos(t * Lg, C / 2);
      cree('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1] }, 'defi-e-separation');
    });
    /* un essai est une case, comme dans le plan d'essais de la page Perform, un candidat est un point */
    var marque = function (p, rayon, classe) {
      if (!essais) return cree('circle', { cx: p[0].toFixed(1), cy: p[1].toFixed(1), r: rayon }, classe);
      var c = rayon * 1.8;
      return cree('rect', { x: (p[0] - c / 2).toFixed(1), y: (p[1] - c / 2).toFixed(1), width: c.toFixed(1), height: c.toFixed(1), rx: (c * 0.2).toFixed(1) }, classe);
    };
    /* trois étages : tout l'espace, ce que le modèle retient, ce qui passe au laboratoire */
    var etages = [
      { n: vertical ? 70 : 120, de: 0.02, a: 0.225, r: vertical ? 1.8 : 2.1, classe: 'defi-e-point e1' },
      { n: vertical ? 22 : 30, de: 0.28, a: 0.47, r: vertical ? 2.4 : 2.7, classe: 'defi-e-point e2' },
      { n: 7, de: 0.54, a: 0.71, r: vertical ? 4.2 : 5, classe: 'defi-e-echantillon' }
    ];
    var formes = [], precedents = [];
    etages.forEach(function (e, j) {
      var ici = [];
      var ecart = e.r * (j === 2 ? 4.4 : 2.6);
      for (var k = 0; k < e.n; k++) {
        /* tirage avec un écart minimal entre points du même étage, pour une lecture nette */
        var p = null;
        for (var essai = 0; essai < 40; essai++) {
          var t = e.de + rnd() * (e.a - e.de);
          var q = pos(t * Lg, (rnd() * 2 - 1) * demi(t) * 0.84);
          var libre = ici.every(function (o) { return Math.hypot(o[0] - q[0], o[1] - q[1]) > ecart; });
          p = q;
          if (libre) break;
        }
        var c = marque(p, e.r, e.classe);
        var depart = j === 0 ? null : precedents[Math.floor(rnd() * precedents.length)];
        formes.push({ n: c, de: depart ? [depart[0] - p[0], depart[1] - p[1]] : [0, 0], delai: j === 0 ? k * 4 : 420 + (j - 1) * 700 + k * (j === 1 ? 14 : 60), duree: j === 0 ? 500 : 1100 });
        ici.push(p);
      }
      precedents = ici;
    });
    /* dernier étage : une chaîne de polymère dont un motif est marqué, ou l'essai retenu */
    var noeuds = essais ? [pos(0.875 * Lg, 0)] : [];
    for (var m = 0; m < 4 && !essais; m++) {
      var tt = 0.8 + m * 0.05;
      noeuds.push(pos(tt * Lg, (m % 2 ? 1 : -1) * C * 0.035));
    }
    for (var m2 = 0; m2 + 1 < noeuds.length; m2++) {
      var l = cree('line', { x1: noeuds[m2][0].toFixed(1), y1: noeuds[m2][1].toFixed(1), x2: noeuds[m2 + 1][0].toFixed(1), y2: noeuds[m2 + 1][1].toFixed(1) }, 'defi-e-lien');
      formes.push({ n: l, de: [0, 0], delai: 2050 + m2 * 120, duree: 500, trait: true });
    }
    noeuds.forEach(function (p, j) {
      var retenu = essais || j === 2;
      var c = marque(p, essais ? 10 : retenu ? 6 : 4.2, retenu ? 'defi-e-retenu' : 'defi-e-noeud');
      var depart = precedents[Math.floor(rnd() * precedents.length)];
      formes.push({ n: c, de: [depart[0] - p[0], depart[1] - p[1]], delai: 1800 + j * 90, duree: 900 });
      if (essais) formes.push({ n: cree('path', { d: 'M' + trace([p[0] - 4.4, p[1] + 0.4]) + 'l3 3l6 -6.8' }, 'defi-e-coche'), de: [0, 0], delai: 2500, duree: 400 });
    });
    if (!animer || calme) return;
    formes.forEach(function (f) {
      f.n.style.opacity = '0';
      if (f.de[0] || f.de[1]) f.n.style.transform = 'translate(' + f.de[0].toFixed(1) + 'px,' + f.de[1].toFixed(1) + 'px)';
    });
    requestAnimationFrame(function () {
      requestAnimationFrame(function () {
        formes.forEach(function (f) {
          f.n.style.transition = 'transform ' + f.duree + 'ms cubic-bezier(.2,.7,.2,1) ' + f.delai + 'ms, opacity ' + Math.min(600, f.duree) + 'ms ease ' + f.delai + 'ms';
          f.n.style.opacity = '';
          f.n.style.transform = '';
        });
      });
    });
  }

  function demanderEntonnoir() {
    if (calme) { dessinerEntonnoir(false); return; }
    if (entonnoir.vu) dessinerEntonnoir(true);
    else entonnoir.attente = true;
  }

  /* ---------- Navigation entre les étapes ---------- */

  function hauteurEntete() {
    return parseFloat(getComputedStyle(html).getPropertyValue('--entete-h')) || 76;
  }
  function defiler(cible, marge) {
    var y = window.scrollY + cible.getBoundingClientRect().top - hauteurEntete() - (marge || 16);
    window.scrollTo({ top: Math.max(0, y), behavior: calme ? 'auto' : 'smooth' });
  }

  function majBoutonSuivant() {
    var texte = $('[data-suivant-texte]');
    texte.textContent = etat.e < 4 ? D.ui.continue : etat.res ? D.ui.view : D.ui.build;
  }

  function allerA(n, options) {
    n = Math.min(4, Math.max(1, n || 1));
    var ancien = etat.e;
    etat.e = n;
    $$('[data-etape]', form).forEach(function (s) {
      var actif = +s.getAttribute('data-etape') === n;
      s.hidden = !actif;
      if (actif && n !== ancien && !calme) {
        s.classList.remove('est-entree'); void s.offsetWidth; s.classList.add('est-entree');
      }
    });
    $$('.defi-progression [data-aller]').forEach(function (b) {
      if (+b.getAttribute('data-aller') === n) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
    });
    $('[data-progression-rempli]').style.width = (n * 25) + '%';
    $('[data-precedent]').classList.toggle('est-cache', n === 1);
    $('[data-manque]').hidden = true;
    majBoutonSuivant();
    if (options && options.focus) {
      var nav = $('.defi-progression');
      if (nav.getBoundingClientRect().top < hauteurEntete()) defiler(nav, 20);
      var titre = $('[data-etape="' + n + '"] h2');
      if (titre) titre.focus({ preventScroll: true });
    }
    ecrireURL();
  }

  function alerter(n) {
    var zone = $('[data-alerte="' + n + '"]');
    zone.textContent = '';
    setTimeout(function () { zone.textContent = D.ui.invalid[n]; }, 30);
  }
  function effacerAlertes() {
    $$('[data-alerte]').forEach(function (a) { if (a.textContent) a.textContent = ''; });
  }
  function premierControle(n) {
    var s = $('[data-etape="' + n + '"]');
    if (n === 2 && etat.a === 'autre') return $('#defi-autre-champ');
    return $('input:checked', s) || $('input, textarea, button', s);
  }

  function suivant() {
    if (etat.e < 4) {
      if (manque(etat.e)) {
        alerter(etat.e);
        var c = premierControle(etat.e);
        if (c) c.focus();
        return;
      }
      allerA(etat.e + 1, { focus: true });
      return;
    }
    construire();
  }

  function construire() {
    var manquants = [1, 2, 3, 4].filter(manque);
    var boite = $('[data-manque]');
    if (manquants.length) {
      if (manquants.length === 1 && manquants[0] === 4) {
        boite.hidden = true;
        alerter(4);
        var c = premierControle(4);
        if (c) c.focus();
        return;
      }
      var liste = $('[data-manque-liste]');
      liste.textContent = '';
      manquants.forEach(function (k) {
        var li = el('li');
        var b = el('button', 'defi-lien-bouton', D.steps[k - 1]);
        b.type = 'button';
        b.setAttribute('data-aller', String(k));
        li.appendChild(b);
        liste.appendChild(li);
      });
      boite.hidden = false;
      $('button', liste).focus();
      return;
    }
    var premiere = !etat.res;
    etat.res = true;
    var zone = $('[data-resultats]');
    majResultat();
    majFiche();
    majBoutonSuivant();
    ecrireURL();
    if (premiere && !calme) {
      zone.classList.remove('est-revele'); void zone.offsetWidth; zone.classList.add('est-revele');
    }
    if (premiere) {
      annoncer(fmt(D.ui.announce.offer, { offer: reco.offre.name, line: reco.offre.line }), 400, true);
      demanderEntonnoir();
    }
    fermerFiche(false);
    defiler(zone, 0);
    $('#defi-reco-titre').focus({ preventScroll: true });
  }

  /* ---------- Adresse partageable ---------- */

  var minuterieURL = 0;
  function ecrireURL() {
    clearTimeout(minuterieURL);
    minuterieURL = setTimeout(function () {
      var p = new URLSearchParams();
      if (etat.i) p.set('i', etat.i);
      if (etat.a) p.set('a', etat.a);
      if (etat.a === 'autre' && etat.ao) p.set('ao', etat.ao);
      if (etat.m.length) p.set('m', etat.m.join(','));
      if (etat.n.length) p.set('n', etat.n.join(','));
      if (etat.s) p.set('s', etat.s);
      if (etat.r.length) p.set('r', etat.r.join(','));
      if (etat.h) p.set('h', etat.h);
      if (etat.d && etat.s === 'data') p.set('d', etat.d);
      if (etat.q && etat.s !== 'data') p.set('q', etat.q);
      if (etat.t) p.set('t', etat.t);
      p.set('e', String(etat.e));
      if (etat.res) p.set('res', '1');
      p.set('ref', etat.ref);
      var adresse = location.pathname + location.search + '#' + p.toString();
      if (adresse !== location.pathname + location.search + location.hash) history.replaceState(history.state, '', adresse);
      var envoyer = $('[data-envoyer]');
      if (envoyer && D) envoyer.href = mailto(valeurs());
    }, 120);
  }

  function lireURL() {
    var h = location.hash.slice(1);
    if (!h || h.indexOf('=') < 0) return false;
    var p = new URLSearchParams(h);
    var liste = function (x) { return (p.get(x) || '').split(',').filter(Boolean); };
    var ref = p.get('ref') || '';
    etat.ref = /^\d{8}$/.test(ref) ? ref : (etat.ref || nouvelleRef());
    var ind = parId(D.industries, p.get('i'));
    etat.i = ind ? ind.id : '';
    etat.a = ''; etat.ao = ''; etat.m = []; etat.n = [];
    if (ind) {
      var a = p.get('a');
      if (a === 'autre') { etat.a = 'autre'; etat.ao = (p.get('ao') || '').slice(0, 80); }
      else if (parId(applicationsDe(ind), a)) etat.a = a;
      etat.m = liste('m').filter(function (id) { return ind.properties.indexOf(id) >= 0; });
      etat.n = liste('n').filter(function (id) { return ind.properties.indexOf(id) >= 0 && etat.m.indexOf(id) < 0; });
    }
    etat.s = parId(D.starts, p.get('s')) ? p.get('s') : '';
    etat.r = liste('r').filter(function (id) { return parId(D.regulations, id); });
    if (etat.r.indexOf('none') >= 0) etat.r = ['none'];
    etat.h = parId(D.horizons, p.get('h')) ? p.get('h') : '';
    etat.d = parId(D.records, p.get('d')) ? p.get('d') : '';
    etat.q = parId(D.quantities, p.get('q')) ? p.get('q') : '';
    etat.t = (p.get('t') || '').slice(0, D.notesMax);
    etat.e = Math.min(4, Math.max(1, parseInt(p.get('e'), 10) || 1));
    etat.res = p.get('res') === '1' && complet();
    return true;
  }

  /* ---------- Changements ---------- */

  function changerIndustrie(id) {
    etat.i = id;
    var ind = industrie();
    if (!parId(applicationsDe(ind), etat.a) && etat.a !== 'autre') etat.a = '';
    etat.m = etat.m.filter(function (p) { return ind.properties.indexOf(p) >= 0; });
    etat.n = etat.n.filter(function (p) { return ind.properties.indexOf(p) >= 0; });
    rendreApplications();
    rendreProprietes();
    appliquerEntrees();
    var picto = $('input[value="' + id + '"]', form).parentNode.querySelector('.defi-picto');
    if (picto && !calme) { picto.classList.remove('est-pop'); void picto.offsetWidth; picto.classList.add('est-pop'); }
    if (etat.res) demanderEntonnoir();
  }

  function apresChangement() {
    if (!commence && etat.i) { commence = true; if (window.SynboliContenu) window.SynboliContenu.compter('defi'); }
    rouvrirEnvoi();
    effacerAlertes();
    majChoix();
    majResultat();
    majFiche();
    ecrireURL();
  }

  function brancher() {
    form.addEventListener('submit', function (e) { e.preventDefault(); suivant(); });
    form.addEventListener('change', function (e) {
      var x = e.target;
      if (x.name === 'industrie') changerIndustrie(x.value);
      else if (x.name === 'application') {
        etat.a = x.value;
        if (x.value === 'autre') {
          var champ = $('#defi-autre-champ');
          if (champ) etat.ao = champ.value.trim() ? champ.value : etat.ao;
        }
      } else if (x.name === 'depart') {
        etat.s = x.value;
        var ic = x.parentNode.querySelector('.defi-depart-icone');
        if (ic && !calme) { ic.classList.remove('est-pop'); void ic.offsetWidth; ic.classList.add('est-pop'); }
      } else if (x.name === 'reglementation') {
        if (x.value === 'none' && x.checked) etat.r = ['none'];
        else {
          etat.r = $$('input[name="reglementation"]', form).filter(function (c) { return c.checked && c.value !== 'none'; }).map(function (c) { return c.value; });
        }
        appliquerEntrees();
      } else if (x.name === 'horizon') etat.h = x.value;
      else if (x.name === 'essais') etat.d = x.value;
      else if (x.name === 'quantite') etat.q = x.value;
      else if (x.name && x.name.indexOf('p-') === 0) {
        var id = x.name.slice(2), nv = +x.value;
        etat.m = etat.m.filter(function (p) { return p !== id; });
        etat.n = etat.n.filter(function (p) { return p !== id; });
        if (nv === 2) etat.m.push(id);
        if (nv === 1) etat.n.push(id);
        /* garder l'ordre de l'industrie */
        var ordre = industrie().properties;
        var tri = function (a, b) { return ordre.indexOf(a) - ordre.indexOf(b); };
        etat.m.sort(tri); etat.n.sort(tri);
      } else return;
      apresChangement();
    });
    form.addEventListener('input', function (e) {
      var x = e.target;
      if (x.id === 'defi-autre-champ') {
        etat.ao = x.value;
        if (etat.a !== 'autre') {
          etat.a = 'autre';
          appliquerEntrees();
        }
        apresChangement();
      } else if (x.hasAttribute('data-notes')) {
        etat.t = x.value.slice(0, D.notesMax);
        apresChangement();
      }
    });
    form.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target.id === 'defi-autre-champ') { e.preventDefault(); suivant(); }
    });
    brancherEnvoi();
    $('[data-suivant]').addEventListener('click', suivant);
    $('[data-precedent]').addEventListener('click', function () { allerA(etat.e - 1, { focus: true }); });
    racine.addEventListener('click', function (e) {
      var b = e.target.closest('[data-aller]');
      if (b) { allerA(+b.getAttribute('data-aller'), { focus: true }); fermerFiche(false); }
    });

    /* recommencer, en deux temps */
    var recommencer = $('[data-recommencer]');
    var texteInitial = recommencer.textContent, confirmer = false, minuterie = 0;
    recommencer.addEventListener('click', function () {
      if (!confirmer) {
        confirmer = true;
        recommencer.textContent = D.ui.startOverConfirm;
        recommencer.classList.add('est-alerte');
        minuterie = setTimeout(function () { confirmer = false; recommencer.textContent = texteInitial; recommencer.classList.remove('est-alerte'); }, 3200);
        return;
      }
      clearTimeout(minuterie);
      confirmer = false;
      recommencer.textContent = texteInitial;
      recommencer.classList.remove('est-alerte');
      etat = { i: '', a: '', ao: '', m: [], n: [], s: '', r: [], h: '', d: '', q: '', t: '', e: 1, res: false, ref: nouvelleRef() };
      demande = null;
      offreAffichee = '';
      rendreApplications();
      rendreProprietes();
      appliquerEntrees();
      apresChangement();
      allerA(1);
      annoncer(fmt(D.ui.announce.reset, { ref: refTexte() }), 200);
    });

    /* copier, imprimer */
    $$('[data-copier]').forEach(function (b) {
      b.addEventListener('click', function () {
        var quoi = b.getAttribute('data-copier');
        var texte = quoi === 'lien' ? lienPartage() : texteBrief(valeurs());
        copier(texte).then(function () {
          retour(b, quoi === 'lien' ? D.ui.linkCopied : D.ui.copied);
        }, function () {
          $('[data-copie-statut]').textContent = D.ui.copyFailed;
        });
      });
    });
    $('[data-imprimer]').addEventListener('click', function () { window.print(); });

    window.addEventListener('hashchange', function () {
      if (lireURL()) {
        rendreApplications();
        rendreProprietes();
        appliquerEntrees();
        majChoix();
        majResultat();
        majFiche();
        allerA(etat.e);
        if (etat.res) demanderEntonnoir();
      }
    });
  }

  function copier(texte) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(texte);
    return new Promise(function (ok, ko) {
      var zone = el('textarea');
      zone.value = texte;
      zone.setAttribute('readonly', '');
      zone.style.position = 'fixed'; zone.style.top = '0'; zone.style.left = '0'; zone.style.opacity = '0';
      document.body.appendChild(zone);
      zone.select();
      var reussi = false;
      try { reussi = document.execCommand('copy'); } catch (e) { reussi = false; }
      document.body.removeChild(zone);
      if (reussi) ok(); else ko();
    });
  }
  function retour(bouton, message) {
    var span = $('[data-copier-texte]', bouton);
    if (!bouton.dataset.initial) bouton.dataset.initial = span.textContent;
    span.textContent = message;
    bouton.classList.add('est-copie');
    $('[data-copie-statut]').textContent = message;
    clearTimeout(bouton._minuterie);
    bouton._minuterie = setTimeout(function () {
      span.textContent = bouton.dataset.initial;
      bouton.classList.remove('est-copie');
    }, 2200);
  }

  /* ---------- Fiche sur téléphone : barre résumé puis feuille ---------- */

  var fiche = $('[data-fiche]');
  var barre = $('[data-fiche-ouvrir]');
  var panneau = $('[data-fiche-panneau]');
  var voile = $('[data-voile]');
  var boutonFermer = $('[data-fiche-fermer]');

  function ouvrirFiche() {
    if (!mobile.matches) return;
    fiche.classList.add('est-ouverte');
    barre.setAttribute('aria-expanded', 'true');
    panneau.setAttribute('role', 'dialog');
    panneau.setAttribute('aria-modal', 'true');
    panneau.setAttribute('aria-labelledby', 'defi-fiche-titre');
    voile.hidden = false;
    requestAnimationFrame(function () { voile.classList.add('est-visible'); });
    document.body.style.overflow = 'hidden';
    panneau.scrollTop = 0;
    boutonFermer.focus({ preventScroll: true });
  }
  function fermerFiche(rendreFocus) {
    if (!fiche.classList.contains('est-ouverte')) return;
    fiche.classList.remove('est-ouverte');
    barre.setAttribute('aria-expanded', 'false');
    panneau.removeAttribute('role');
    panneau.removeAttribute('aria-modal');
    panneau.removeAttribute('aria-labelledby');
    voile.classList.remove('est-visible');
    setTimeout(function () { if (!fiche.classList.contains('est-ouverte')) voile.hidden = true; }, calme ? 0 : 320);
    document.body.style.overflow = '';
    if (rendreFocus) barre.focus({ preventScroll: true });
  }
  function brancherFiche() {
    barre.addEventListener('click', ouvrirFiche);
    boutonFermer.addEventListener('click', function () { fermerFiche(true); });
    voile.addEventListener('click', function () { fermerFiche(true); });
    document.addEventListener('keydown', function (e) {
      if (!fiche.classList.contains('est-ouverte')) return;
      if (e.key === 'Escape') { e.preventDefault(); fermerFiche(true); return; }
      if (e.key === 'Tab') {
        var focusables = $$('button, a[href], input, textarea', panneau).filter(function (x) { return x.offsetParent !== null; });
        if (!focusables.length) return;
        var premier = focusables[0], dernier = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === premier) { e.preventDefault(); dernier.focus(); }
        else if (!e.shiftKey && document.activeElement === dernier) { e.preventDefault(); premier.focus(); }
      }
    });
    var change = function () { if (!mobile.matches) fermerFiche(false); };
    if (mobile.addEventListener) mobile.addEventListener('change', change); else mobile.addListener(change);
    /* la barre n'apparaît que lorsque le constructeur est à l'écran */
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entrees) {
        entrees.forEach(function (en) { fiche.classList.toggle('est-visible', en.isIntersecting); });
      }, { rootMargin: '-30% 0px -45% 0px' }).observe($('[data-atelier]'));
    } else fiche.classList.add('est-visible');
  }

  /* ---------- Apparitions du résultat ---------- */

  function observerResultat() {
    var frise = $('[data-frise]');
    var figure = $('[data-entonnoir]');
    if (calme || !('IntersectionObserver' in window)) {
      frise.classList.add('est-vu');
      entonnoir.vu = true;
      return;
    }
    new IntersectionObserver(function (entrees, obs) {
      entrees.forEach(function (en) {
        if (en.isIntersecting) { frise.classList.add('est-vu'); obs.disconnect(); }
      });
    }, { threshold: 0.35 }).observe(frise);
    new IntersectionObserver(function (entrees) {
      entrees.forEach(function (en) {
        entonnoir.vu = en.isIntersecting;
        if (en.isIntersecting && entonnoir.attente) { entonnoir.attente = false; dessinerEntonnoir(true); }
      });
    }, { threshold: 0.3 }).observe(figure);
    var minuterie = 0;
    window.addEventListener('resize', function () {
      clearTimeout(minuterie);
      minuterie = setTimeout(function () {
        var svg = $('[data-entonnoir-svg]');
        if ($('[data-resultats]').hidden || !svg) return;
        var cle = cleEntonnoir(Math.round(svg.getBoundingClientRect().width));
        if (cle !== entonnoir.cle && !entonnoir.attente) dessinerEntonnoir(false);
      }, 180);
    });
  }

  /* ---------- Démarrage ---------- */

  function demarrer(donnees) {
    D = donnees;
    var restaure = lireURL();
    if (!etat.ref) etat.ref = nouvelleRef();
    rendreApplications();
    rendreProprietes();
    rendreEtape4();
    appliquerEntrees();
    majChoix();
    majResultat();
    majFiche();
    premierRendu = false;
    brancher();
    brancherFiche();
    observerResultat();
    allerA(restaure ? etat.e : 1);
    if (etat.res) {
      offreAffichee = reco ? reco.offre.id : '';
      if (calme) dessinerEntonnoir(false); else entonnoir.attente = true;
      if (!calme && entonnoir.vu) { entonnoir.attente = false; dessinerEntonnoir(true); }
    }
  }

  fetch(donnees, { cache: 'no-cache' })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(demarrer)
    .catch(function () {
      var erreur = $('[data-erreur]');
      if (erreur) erreur.hidden = false;
    });
})();
