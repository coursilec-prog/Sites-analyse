/* Synboli, tableau de bord : boîte de réception des formulaires (#/demandes, #/demandes/<id>)

   1. Libellés : identifiants de challenge.json, ou texte écrit par le site, vers un nom français (window.TableauDemandes.nom)
   2. État de la vue, filtres, tri
   3. Liste, sélection multiple
   4. Tableau par statut : glisser déposer à la souris, au doigt et au clavier
   5. Fiche : défi, contact, candidature ; statut, attribution, étiquettes, note, suivi
   6. Réponse par courriel, modèles en deux langues
   7. Export CSV et impression
   8. Vue */
(function () {
  'use strict';

  var T = window.Tableau, M = window.Magasin, h = T.h;
  var doc = document;
  if (window.TableauIcones && !window.TableauIcones.imprimer) window.TableauIcones.imprimer = '<path d="M7 8.500v-5h10v5M7 16.500H4v-8h16v8h-3"/><path d="M7 13.500h10v7H7z"/>';

  /* 1. Libellés */

  var D = null; /* { fr: challenge.fr.json, en: challenge.json } */
  var index = {};
  var charge = Promise.all(['.fr', ''].map(function (l) {
    return fetch('../assets/data/challenge' + l + '.json').then(function (r) { return r.json(); });
  })).then(function (r) { D = { fr: r[0], en: r[1] }; indexer(); }).catch(function () { D = null; });

  function cle(t) { return String(t == null ? '' : t).replace(/[\u00a0\u202f]/g, ' ').replace(/’/g, "'").trim().toLowerCase(); }
  function noter(type, id, fr, en) {
    var o = { id: id, fr: fr || en, en: en || fr };
    index[type] = index[type] || {};
    [id, fr, en].forEach(function (k) { if (k && !index[type][cle(k)]) index[type][cle(k)] = o; });
  }
  function indexer() {
    index = {};
    D.en.industries.forEach(function (ind, i) {
      var f = D.fr.industries[i] || ind;
      noter('industrie', ind.id, f.name, ind.name);
      ind.applications.forEach(function (a, j) {
        var g = (f.applications || [])[j] || a;
        noter('usage ' + ind.id, a.id, g.name, a.name);
        noter('usage', ind.id + '/' + a.id, g.name, a.name);
        (a.families || []).forEach(function (x, k) { noter('famille', x, (g.families || [])[k] || x, x); });
      });
    });
    (D.en.crossApplications || []).forEach(function (a, i) {
      var g = (D.fr.crossApplications || [])[i] || a;
      noter('usage', a.id, g.name, a.name);
    });
    Object.keys(D.en.properties).forEach(function (k) { noter('propriete', k, (D.fr.properties[k] || {}).name, D.en.properties[k].name); });
    [['depart', 'starts'], ['reglementation', 'regulations'], ['horizon', 'horizons'], ['quantite', 'quantities'], ['essais', 'records'], ['offre', 'offers']].forEach(function (p) {
      (D.en[p[1]] || []).forEach(function (x, i) { noter(p[0], x.id, ((D.fr[p[1]] || [])[i] || x).name, x.name); });
    });
  }
  /* type : industrie, usage (préciser l'industrie), famille, propriete, depart, reglementation, horizon, quantite, offre */
  function fiche(type, v, industrie) {
    if (v == null || v === '') return null;
    var k = cle(v), o = null;
    if (type === 'usage' && industrie) {
      var ind = fiche('industrie', industrie);
      o = ind && index['usage ' + ind.id] && index['usage ' + ind.id][k];
    }
    return o || (index[type] && index[type][k]) || null;
  }
  function nom(type, v, langue, industrie) {
    var o = fiche(type, v, industrie);
    return o ? o[langue || 'fr'] : (v == null ? '' : String(v));
  }
  function suite(v) { return Array.isArray(v) ? v.filter(Boolean) : v ? String(v).split(/\s*,\s*/).filter(Boolean) : []; }
  function noms(type, v, langue) { return suite(v).map(function (x) { return nom(type, x, langue); }); }
  function offreDe(d) {
    var v = d.details && d.details.offre;
    var k = cle(v);
    return /perform/.test(k) ? 'perform' : /discover/.test(k) ? 'discover' : '';
  }
  function reference(d) {
    if (d.source !== 'defi') return '';
    return window.TableauExemples ? window.TableauExemples.reference(d) : ((d.details || {}).reference || '');
  }

  var SOURCES = {
    defi: { nom: 'Défi matériau', pluriel: 'Défis', icone: 'molecule' },
    contact: { nom: 'Contact', pluriel: 'Contacts', icone: 'newsletter' },
    candidature: { nom: 'Candidature', pluriel: 'Candidatures', icone: 'postes' }
  };
  var STATUTS = {
    'nouvelle': { nom: 'Nouvelle', pluriel: 'Nouvelles', ton: 'cuivre' },
    'en cours': { nom: 'En cours', pluriel: 'En cours', ton: 'acier' },
    'traitee': { nom: 'Traitée', pluriel: 'Traitées', ton: 'vert' },
    'archivee': { nom: 'Archivée', pluriel: 'Archivées', ton: 'neutre' }
  };
  var ORDRE = Object.keys(STATUTS);
  var OFFRES = {
    discover: { nom: 'Discover', phrase: 'Une spécification qu’aucun matériau actuel ne remplit', livre: ['Polymère validé', 'Jusqu’à 1 kg'] },
    perform: { nom: 'Perform', phrase: 'Un produit à améliorer à partir des données de R&D du client', livre: ['Base de données', 'Modèle entraîné', 'Logiciel'] }
  };
  /* sujets du formulaire de contact, dans les deux langues */
  var SUJETS = { challenge: 'Défi matériau', 'material challenge': 'Défi matériau', partnership: 'Partenariat', investors: 'Investisseurs', press: 'Presse', careers: 'Carrières', other: 'Autre sujet' };

  function statutDe(d) { return STATUTS[d.statut] ? d.statut : 'nouvelle'; }
  function sujetDe(d) {
    var x = d.details || {};
    if (d.source === 'defi') {
      var u = nom('usage', x.usage, 'fr', x.application);
      return u || nom('industrie', x.application) || d.sujet || 'Défi matériau';
    }
    if (d.source === 'candidature') { var p = posteDe(d); return p || d.sujet || 'Candidature spontanée'; }
    return SUJETS[cle(d.sujet)] || d.sujet || 'Message';
  }
  function posteDe(d) {
    var r = (d.details || {}).reference;
    if (!r) return '';
    var p = (T.contenus ? T.contenus.postes() : []).filter(function (x) { return x.id === r; })[0];
    return p ? ((p.fr && p.fr.titre) || (p.en && p.en.titre) || '') : '';
  }
  function qui(d) { return d.societe || d.nom || d.email || 'Sans nom'; }
  function membres() { return M.liste('equipe'); }
  function membre(id) { return membres().filter(function (m) { return m.id === id; })[0] || null; }
  function initiales(n) {
    var mots = String(n || '').trim().split(/\s+/), dernier = mots[mots.length - 1] || '';
    return ((mots[0] || '').charAt(0) + (/^\d+$/.test(dernier) ? String(+dernier) : mots.length > 1 ? dernier.charAt(0) : '')).toUpperCase();
  }
  function monogramme(id) {
    var m = membre(id);
    return m ? h`<span class="dem-mono" data-bulle="${m.nom}"><span aria-hidden="true">${initiales(m.nom)}</span><span class="sr">Attribuée à ${m.nom}</span></span>`
      : h`<span class="dem-mono dem-mono--vide" data-bulle="Non attribuée"><span class="sr">Non attribuée</span></span>`;
  }
  function marqueOffre(o) {
    return o ? h`<span class="dem-offre dem-offre--${o}">${T.icone(o, 14)}${OFFRES[o].nom}</span>` : '';
  }

  window.TableauDemandes = { nom: nom, fiche: fiche, offre: offreDe, sujet: sujetDe, sources: SOURCES, statuts: STATUTS, pret: charge };

  /* 2. État, filtres, tri */

  var VIDE = { q: '', source: '', statut: '', assignee: '', offre: '', etiquette: '', langue: '' };
  var F = Object.assign({}, VIDE);
  var tri = 'recentes';
  var choix = {};      /* identifiants cochés */
  var connus = null;   /* identifiants déjà vus, pour repérer une arrivée */
  var arrivees = {};
  var ouverte = '';
  var R = {};          /* repères du document */
  var annonces = {};   /* avis d'arrivée encore affichés, par demande */

  var TRIS = [
    { v: 'recentes', t: 'Plus récentes', f: function (a, b) { return b.date < a.date ? -1 : 1; } },
    { v: 'anciennes', t: 'Plus anciennes', f: function (a, b) { return a.date < b.date ? -1 : 1; } },
    { v: 'societe', t: 'Nom ou société', f: function (a, b) { return qui(a).localeCompare(qui(b), 'fr'); } },
    { v: 'statut', t: 'Statut', f: function (a, b) { return ORDRE.indexOf(statutDe(a)) - ORDRE.indexOf(statutDe(b)) || (b.date < a.date ? -1 : 1); } }
  ];

  function plat(t) { return cle(t).normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
  function foin(d) {
    var x = d.details || {};
    return plat([d.nom, d.societe, d.email, d.sujet, sujetDe(d), d.message, d.note, reference(d), x.notes, nom('industrie', x.application), (d.etiquettes || []).join(' '),
      noms('propriete', x.indispensable).concat(noms('propriete', x.souhaite), noms('famille', x.familles)).join(' '), OFFRES[offreDe(d)] ? OFFRES[offreDe(d)].nom : ''].join(' '));
  }
  function passe(d, sauf) {
    var mots = plat(F.q).split(/\s+/).filter(Boolean);
    if (mots.length) { var f = foin(d); if (!mots.every(function (m) { return f.indexOf(m) >= 0; })) return false; }
    if (F.source && sauf !== 'source' && d.source !== F.source) return false;
    if (F.statut === 'ouvertes') { if (/^(traitee|archivee)$/.test(statutDe(d))) return false; } else if (F.statut === 'nonlues') { if (d.lue) return false; } else if (F.statut && statutDe(d) !== F.statut) return false;
    if (F.assignee === '-' ? d.assignee : F.assignee && d.assignee !== F.assignee) return false;
    if (F.offre && offreDe(d) !== F.offre) return false;
    if (F.etiquette && (d.etiquettes || []).indexOf(F.etiquette) < 0) return false;
    if (F.langue && d.langue !== F.langue) return false;
    return true;
  }
  function toutes() { return M.liste('demandes'); }
  function visibles() { return toutes().filter(function (d) { return passe(d); }).sort((TRIS.filter(function (t) { return t.v === tri; })[0] || TRIS[0]).f); }
  function une(id) { return toutes().filter(function (d) { return d.id === id; })[0] || null; }
  function etiquettes() {
    var r = {};
    toutes().forEach(function (d) { (d.etiquettes || []).forEach(function (e) { r[e] = (r[e] || 0) + 1; }); });
    return Object.keys(r).sort(function (a, b) { return a.localeCompare(b, 'fr'); });
  }
  function mode() { return M.pref('demandes.mode') === 'tableau' ? 'tableau' : 'liste'; }
  function pluriel(n, un, plusieurs) { return T.nombre(n) + '\u00a0' + (n > 1 ? plusieurs : un); }

  /* écriture : le suivi garde la trace de ce qui a été fait */
  function modifier(id, champs, suivi, muet) {
    var d = une(id);
    if (!d) return null;
    if (suivi) champs.suivi = (d.suivi || []).concat([{ date: new Date().toISOString(), texte: suivi }]);
    silence = !!muet;
    var r = M.changer('demandes', id, champs);
    silence = false;
    return r;
  }
  var silence = false;
  function changerStatut(ids, statut) {
    var avant = {};
    ids = ids.filter(function (id) { var d = une(id); return d && statutDe(d) !== statut; });
    if (!ids.length) return;
    ids.forEach(function (id) {
      var d = une(id);
      avant[id] = { statut: d.statut, suivi: d.suivi || [], lue: d.lue };
      modifier(id, { statut: statut, lue: true }, 'Statut : ' + STATUTS[statut].nom.toLowerCase());
    });
    T.message(ids.length > 1 ? pluriel(ids.length, 'demande déplacée', 'demandes déplacées') + ' vers ' + STATUTS[statut].pluriel : qui(une(ids[0])) + ' : ' + STATUTS[statut].nom.toLowerCase(), {
      annuler: function () { Object.keys(avant).forEach(function (id) { if (une(id)) M.changer('demandes', id, avant[id]); }); }
    });
  }
  function attribuer(ids, qui_) {
    var m = membre(qui_), avant = {};
    ids.forEach(function (id) {
      var d = une(id);
      if (!d || (d.assignee || '') === (qui_ || '')) return;
      avant[id] = { assignee: d.assignee || null, suivi: d.suivi || [] };
      modifier(id, { assignee: qui_ || null }, m ? 'Attribuée à ' + m.nom : 'Attribution retirée');
    });
    var n = Object.keys(avant).length;
    if (n) T.message(m ? (n > 1 ? pluriel(n, 'demande', 'demandes') + ' attribuées à ' : 'Attribuée à ') + m.nom : 'Attribution retirée', {
      annuler: function () { Object.keys(avant).forEach(function (id) { if (une(id)) M.changer('demandes', id, avant[id]); }); }
    });
  }
  function supprimer(ids) {
    var gardees = toutes().filter(function (d) { return ids.indexOf(d.id) >= 0; });
    if (!gardees.length) return;
    T.confirmer({
      titre: gardees.length > 1 ? 'Supprimer ' + gardees.length + ' demandes ?' : 'Supprimer cette demande ?',
      texte: gardees.length > 1 ? 'Les messages, les notes et le suivi de ces demandes seront effacés' : 'Le message de ' + qui(gardees[0]) + ', la note et le suivi seront effacés',
      action: 'Supprimer', danger: true
    }).then(function (oui) {
      if (!oui) return;
      if (ids.indexOf(ouverte) >= 0) T.aller('#/demandes', true);
      gardees.forEach(function (d) { delete choix[d.id]; M.retirer('demandes', d.id); });
      T.message(gardees.length > 1 ? pluriel(gardees.length, 'demande supprimée', 'demandes supprimées') : 'Demande supprimée', {
        annuler: function () { gardees.slice().reverse().forEach(function (d) { M.ajouter('demandes', d); }); }
      });
    });
  }

  /* 3. Liste */

  function ligne(d) {
    var s = statutDe(d), o = offreDe(d), coche = !!choix[d.id];
    var el = h`<li class="dem-ligne ${d.lue ? '' : 'est-nonlue'} ${d.id === ouverte ? 'est-ouverte' : ''} ${coche ? 'est-cochee' : ''} ${arrivees[d.id] ? 'est-arrivee' : ''}" data-id="${d.id}">
      <label class="dem-ligne__coche"><input type="checkbox" class="coche" aria-label="${'Sélectionner ' + qui(d)}"></label>
      <a class="dem-ligne__lien" href="${'#/demandes/' + d.id}">
        <span class="dem-ligne__qui"><span class="dem-ligne__point" aria-hidden="true"></span>${d.lue ? '' : h`<span class="sr">Non lue,</span>`}<span class="dem-ligne__nom coupe">${qui(d)}</span></span>
        <span class="dem-ligne__type mono">${T.icone(SOURCES[d.source] ? SOURCES[d.source].icone : 'newsletter', 14)}<span>${SOURCES[d.source] ? SOURCES[d.source].nom : 'Message'}</span></span>
        <span class="dem-ligne__sujet"><span class="dem-ligne__titre coupe">${sujetDe(d)}</span><span class="dem-ligne__extrait coupe">${d.message || (d.details || {}).notes || ''}</span></span>
        <span class="dem-ligne__offre">${marqueOffre(o)}</span>
        <span class="dem-ligne__statut">${T.badge(STATUTS[s].nom, STATUTS[s].ton)}</span>
        <time class="dem-ligne__date mono" datetime="${d.date}" title="${T.date(d.date, 'complet')}">${T.date(d.date, 'relatif')}</time>
      </a>
      <span class="dem-ligne__membre">${monogramme(d.assignee)}</span>
    </li>`;
    var c = T.q('.coche', el);
    c.checked = coche;
    /* Majuscule et clic : toute la plage depuis la dernière case cochée */
    c.addEventListener('click', function (ev) {
      var ids = visibles().map(function (x) { return x.id; }), a = ids.indexOf(derniere), b = ids.indexOf(d.id), on = c.checked;
      if (ev.shiftKey && a >= 0 && b >= 0) {
        ids.slice(Math.min(a, b), Math.max(a, b) + 1).forEach(function (i) { if (on) choix[i] = 1; else delete choix[i]; });
        T.qq('.dem-ligne', R.liste).forEach(function (x) { var v = !!choix[x.getAttribute('data-id')]; T.q('.coche', x).checked = v; x.classList.toggle('est-cochee', v); });
      } else {
        if (on) choix[d.id] = 1; else delete choix[d.id];
        el.classList.toggle('est-cochee', on);
      }
      derniere = d.id;
      selection();
    });
    return el;
  }

  var derniere = '';

  function rien() {
    var filtre = Object.keys(F).some(function (k) { return F[k]; });
    return filtre
      ? T.vide({ icone: 'filtre', titre: 'Aucune demande avec ces filtres', texte: 'Élargissez la recherche ou retirez un filtre', action: h`<button class="bt" type="button" onclick=${reinitialiser}>Retirer les filtres</button>` })
      : T.vide({ icone: 'demandes', titre: 'Aucune demande pour le moment', texte: 'Les messages, les défis et les candidatures envoyés depuis le site arrivent ici aussitôt', action: h`<a class="bt" href="../fr/contact.html" target="_blank" rel="noopener">Ouvrir la page Contact${T.icone('externe', 16)}</a>` });
  }

  function selection() {
    var ids = Object.keys(choix).filter(une);
    choix = {}; ids.forEach(function (i) { choix[i] = 1; });
    var n = ids.length;
    R.lot.hidden = !n;
    R.vue.classList.toggle('a-selection', n > 0);
    if (!n) { R.lot.textContent = ''; majTout(); return; }
    if (!R.lot.firstChild) {
      R.lot.append(h`
        <span class="dem-lot__compte mono" role="status"></span>
        <button class="bt bt--mini" type="button" data-droit="demandes" onclick=${function (e) { menuStatut(e.currentTarget, cochees()); }}>Statut${T.icone('chevron-bas', 14)}</button>
        <button class="bt bt--mini" type="button" data-droit="demandes" onclick=${function (e) { menuMembre(e.currentTarget, cochees()); }}>Attribuer${T.icone('chevron-bas', 14)}</button>
        <button class="bt bt--mini" type="button" data-droit="demandes" onclick=${function (e) { menuEtiquettes(e.currentTarget, cochees()); }}>Étiquette${T.icone('chevron-bas', 14)}</button>
        <button class="bt bt--mini" type="button" data-droit="demandes" onclick=${function () { var ids = cochees(), lue = ids.some(function (i) { return !une(i).lue; }); ids.forEach(function (i) { M.changer('demandes', i, { lue: lue }); }); }}>Lue ou non lue</button>
        <button class="bt bt--mini" type="button" data-droit="exporter" onclick=${function () { exporter(toutes().filter(function (d) { return choix[d.id]; })); }}>${T.icone('telecharger', 14)}Exporter</button>
        <button class="bt bt--mini bt--danger" type="button" data-droit="supprimer" onclick=${function () { supprimer(cochees()); }}>${T.icone('corbeille', 14)}Supprimer</button>
        <button class="bt bt--mini bt--nu" type="button" onclick=${function () { choix = {}; dessinerListe(); }}>Annuler la sélection</button>`);
    }
    T.q('.dem-lot__compte', R.lot).textContent = pluriel(n, 'sélectionnée', 'sélectionnées');
    majTout();
  }
  function cochees() { return Object.keys(choix); }
  function majTout() {
    var l = visibles(), n = l.filter(function (d) { return choix[d.id]; }).length;
    R.tout.checked = n > 0 && n === l.length;
    R.tout.indeterminate = n > 0 && n < l.length;
    R.tout.disabled = !l.length;
  }

  function menuStatut(bouton, ids) {
    var seul = ids.length === 1 ? statutDe(une(ids[0])) : '';
    T.menu(bouton, ORDRE.map(function (s) { return { texte: STATUTS[s].nom, coche: s === seul, faire: function () { changerStatut(ids, s); }, droit: 'demandes' }; }));
  }
  function menuMembre(bouton, ids) {
    var seul = ids.length === 1 ? une(ids[0]).assignee : null;
    T.menu(bouton, membres().map(function (m) { return { texte: m.nom, coche: m.id === seul, faire: function () { attribuer(ids, m.id); }, droit: 'demandes' }; })
      .concat(['-', { texte: 'Personne', coche: ids.length === 1 && !seul, faire: function () { attribuer(ids, ''); }, droit: 'demandes' }]));
  }
  function menuEtiquettes(bouton, ids) {
    var portee = etiquettes();
    T.menu(bouton, portee.map(function (e) {
      var toutesPortent = ids.every(function (i) { return (une(i).etiquettes || []).indexOf(e) >= 0; });
      return { texte: e, coche: toutesPortent, droit: 'demandes', faire: function () {
        ids.forEach(function (i) {
          var l = (une(i).etiquettes || []).filter(function (x) { return x !== e; });
          M.changer('demandes', i, { etiquettes: toutesPortent ? l : l.concat([e]) });
        });
      } };
    }).concat(portee.length ? ['-'] : [], [{ texte: 'Nouvelle étiquette', icone: 'plus', droit: 'demandes', faire: function () { nouvelleEtiquette(ids); } }]));
  }
  function nouvelleEtiquette(ids) {
    var champ = h`<label class="champ"><span class="champ__nom">Nom de l'étiquette</span><input class="saisie" type="text" maxlength="28"></label>`;
    var saisie = T.q('input', champ), fen;
    function poser() {
      var e = saisie.value.trim();
      if (!e) { saisie.focus(); return; }
      ids.forEach(function (i) { var l = une(i).etiquettes || []; if (l.indexOf(e) < 0) M.changer('demandes', i, { etiquettes: l.concat([e]) }); });
      fen.fermer();
    }
    saisie.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); poser(); } });
    fen = T.modale({ surtitre: 'Demandes', titre: 'Nouvelle étiquette', contenu: champ, actions: [{ texte: 'Annuler', ferme: true }, { texte: 'Ajouter', principal: true, faire: poser, ferme: false }] });
    setTimeout(function () { saisie.focus(); }, 60);
  }

  /* en tête des filtres : comptes, listes déroulantes, état des boutons */
  function dessinerFiltres() {
    var base = toutes().filter(function (d) { return passe(d, 'source'); });
    T.qq('[data-source]', R.sources).forEach(function (b) {
      var s = b.getAttribute('data-source');
      b.setAttribute('aria-pressed', String(F.source === s));
      T.q('.compte', b).textContent = base.filter(function (d) { return !s || d.source === s; }).length;
    });
    function options(sel, liste, valeur) {
      if (doc.activeElement === sel && sel.options.length === liste.length) { sel.value = valeur; return; }
      sel.textContent = '';
      liste.forEach(function (o) { var op = doc.createElement('option'); op.value = o.v; op.textContent = o.t; sel.appendChild(op); });
      sel.value = valeur;
      sel.classList.toggle('est-actif', !!valeur);
    }
    options(R.fStatut, [{ v: '', t: 'Tous les statuts' }, { v: 'nonlues', t: 'Non lues' }, { v: 'ouvertes', t: 'À traiter' }].concat(ORDRE.map(function (s) { return { v: s, t: STATUTS[s].pluriel }; })), F.statut);
    options(R.fMembre, [{ v: '', t: 'Toute l’équipe' }, { v: '-', t: 'Non attribuées' }].concat(membres().map(function (m) { return { v: m.id, t: m.nom }; })), F.assignee);
    options(R.fOffre, [{ v: '', t: 'Toutes les offres' }, { v: 'discover', t: 'Discover' }, { v: 'perform', t: 'Perform' }], F.offre);
    options(R.fEtiquette, [{ v: '', t: 'Toutes les étiquettes' }].concat(etiquettes().map(function (e) { return { v: e, t: e }; })), F.etiquette);
    options(R.fLangue, [{ v: '', t: 'Toutes les langues' }, { v: 'fr', t: 'Français' }, { v: 'en', t: 'Anglais' }], F.langue);
    [[R.fStatut, 'statut'], [R.fMembre, 'assignee'], [R.fOffre, 'offre'], [R.fEtiquette, 'etiquette'], [R.fLangue, 'langue']].forEach(function (p) { p[0].classList.toggle('est-actif', !!F[p[1]]); });
    var n = ['statut', 'assignee', 'offre', 'etiquette', 'langue'].filter(function (k) { return F[k]; }).length;
    R.nFiltres.textContent = n; R.nFiltres.hidden = !n;
    R.raz.hidden = !n && !F.q && !F.source;
    if (doc.activeElement !== R.q) R.q.value = F.q;
  }
  function reinitialiser() { F = Object.assign({}, VIDE); R.q.value = ''; dessiner(); }

  function dessinerListe() {
    var l = visibles(), m = mode(), haut = R.liste.scrollTop;
    R.vue.classList.toggle('en-tableau', m === 'tableau');
    T.qq('[data-mode]', R.modes).forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-mode') === m)); });
    var actif = doc.activeElement && doc.activeElement.closest && doc.activeElement.closest('[data-id]');
    var garde = actif && R.zone.contains(actif) ? actif.getAttribute('data-id') : '';
    var surMembre = garde && doc.activeElement.classList.contains('dem-carte__menu');
    R.compte.textContent = pluriel(l.length, 'demande', 'demandes');
    if (m === 'tableau') tableau(l);
    else {
      R.liste.textContent = '';
      if (l.length) { var ul = h`<ul class="dem-liste" aria-label="Demandes"></ul>`; l.forEach(function (d) { ul.append(ligne(d)); }); R.liste.append(ul); } else R.liste.append(rien());
      R.liste.scrollTop = haut;
    }
    if (garde) {
      var n = T.q('[data-id="' + garde + '"] ' + (surMembre ? '.dem-carte__menu' : 'a'), R.zone);
      if (n) n.focus({ preventScroll: true });
    }
    selection();
  }
  function dessiner() { dessinerFiltres(); dessinerListe(); }

  /* flèches haut et bas d'une demande à l'autre */
  function fleches(e) {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    var a = e.target.closest && e.target.closest('.dem-ligne__lien');
    if (!a) return;
    var tous = T.qq('.dem-ligne__lien', R.liste), i = tous.indexOf(a) + (e.key === 'ArrowDown' ? 1 : -1);
    if (tous[i]) { e.preventDefault(); tous[i].focus(); if (ouverte) T.aller(tous[i].getAttribute('href'), true); }
  }

  /* 4. Tableau par statut */

  function carte(d) {
    var o = offreDe(d);
    var el = h`<article class="dem-carte ${d.lue ? '' : 'est-nonlue'} ${d.id === ouverte ? 'est-ouverte' : ''} ${arrivees[d.id] ? 'est-arrivee' : ''}" data-id="${d.id}">
      <header class="dem-carte__tete"><span class="mono">${T.icone(SOURCES[d.source] ? SOURCES[d.source].icone : 'newsletter', 14)}${SOURCES[d.source] ? SOURCES[d.source].nom : 'Message'}</span>
        <button class="bt bt--icone bt--nu dem-carte__menu" type="button" data-droit="demandes" aria-label="${'Déplacer ' + qui(d)}">${T.icone('points', 16)}</button></header>
      <a class="dem-carte__lien" href="${'#/demandes/' + d.id}" draggable="false" aria-describedby="dem-aide-clavier">${d.lue ? '' : h`<span class="sr">Non lue,</span>`}${qui(d)}</a>
      <p class="dem-carte__sujet">${sujetDe(d)}</p>
      ${(d.etiquettes || []).length ? h`<p class="dem-etiquettes">${d.etiquettes.map(function (e) { return h`<span class="dem-etiquette">${e}</span>`; })}</p>` : ''}
      <footer class="dem-carte__pied">${marqueOffre(o)}<time class="mono" datetime="${d.date}">${T.date(d.date, 'relatif')}</time>${monogramme(d.assignee)}</footer>
    </article>`;
    T.q('.dem-carte__menu', el).addEventListener('click', function (e) { menuStatut(e.currentTarget, [d.id]); });
    el.addEventListener('pointerdown', function (e) { prendre(e, el, d); });
    T.q('.dem-carte__lien', el).addEventListener('keydown', function (e) { clavier(e, el, d); });
    return el;
  }
  function tableau(l) {
    var defile = R.liste.scrollLeft, hauts = {};
    T.qq('.dem-colonne__corps', R.liste).forEach(function (c) { hauts[c.parentNode.getAttribute('data-statut')] = c.scrollTop; });
    R.liste.textContent = '';
    var t = h`<div class="dem-tableau"></div>`;
    ORDRE.forEach(function (s) {
      var ici = l.filter(function (d) { return statutDe(d) === s; });
      var col = h`<section class="dem-colonne" data-statut="${s}" aria-label="${STATUTS[s].pluriel}">
        <h2 class="dem-colonne__tete"><span class="pastille pastille--${STATUTS[s].ton}" aria-hidden="true"></span>${STATUTS[s].pluriel}<span class="compte">${ici.length}</span></h2>
        <div class="dem-colonne__corps">${ici.map(carte)}</div>
        <p class="dem-colonne__vide mono" ${ici.length ? 'hidden' : ''}>Déposez une demande ici</p>
      </section>`;
      T.q('.dem-colonne__vide', col).hidden = !!ici.length;
      t.append(col);
    });
    R.liste.append(t);
    R.liste.scrollLeft = defile;
    T.qq('.dem-colonne', R.liste).forEach(function (c) { T.q('.dem-colonne__corps', c).scrollTop = hauts[c.getAttribute('data-statut')] || 0; });
  }

  /* glisser : la souris part après 6 px, le doigt après un appui long */
  var prise = null;
  function prendre(e, el, d) {
    if (e.button || e.target.closest('button') || !T.peut('demandes')) return;
    var doigt = e.pointerType !== 'mouse', x0 = e.clientX, y0 = e.clientY, dx, dy, fantome = null, cible = null, minuteur = null, x = x0, y = y0, boucle = 0;
    function lever() {
      var r = el.getBoundingClientRect();
      dx = x0 - r.left; dy = y0 - r.top;
      fantome = el.cloneNode(true);
      fantome.removeAttribute('data-id');
      fantome.classList.add('est-levee');
      fantome.setAttribute('aria-hidden', 'true');
      fantome.style.width = r.width + 'px';
      doc.body.appendChild(fantome);
      el.classList.add('est-place');
      R.vue.classList.add('en-glisse');
      prise = el;
      placer();
      boucle = requestAnimationFrame(defiler);
    }
    function placer() { fantome.style.transform = 'translate(' + (x - dx) + 'px,' + (y - dy) + 'px) rotate(1.2deg)'; }
    function viser() {
      var sous = doc.elementFromPoint(x, y), c = sous && sous.closest('.dem-colonne');
      if (c === cible) return;
      if (cible) cible.classList.remove('est-visee');
      cible = c;
      if (cible) cible.classList.add('est-visee');
    }
    /* près d'un bord, le tableau défile tout seul */
    function defiler() {
      var r = R.liste.getBoundingClientRect(), v = x < r.left + 48 ? -9 : x > r.right - 48 ? 9 : 0;
      if (v) { R.liste.scrollLeft += v; viser(); }
      boucle = requestAnimationFrame(defiler);
    }
    function bouger(ev) {
      if (ev.pointerId !== e.pointerId) return;
      x = ev.clientX; y = ev.clientY;
      if (!fantome) {
        var ecart = Math.abs(x - x0) + Math.abs(y - y0);
        if (doigt) { if (ecart > 10) finir(); return; }
        if (ecart < 6) return;
        lever();
      }
      ev.preventDefault();
      placer(); viser();
    }
    function bloquer(ev) { if (fantome) ev.preventDefault(); }
    function lacher(ev) {
      if (ev.pointerId !== e.pointerId) return;
      var but = fantome && cible && cible.getAttribute('data-statut'), leve = !!fantome;
      finir();
      if (leve) {
        /* le clic qui suit un déplacement n'ouvre pas la fiche */
        doc.addEventListener('click', avaler, true);
        setTimeout(function () { doc.removeEventListener('click', avaler, true); }, 0);
      }
      if (but) changerStatut([d.id], but);
    }
    function avaler(ev) { ev.preventDefault(); ev.stopPropagation(); }
    function touche(ev) { if (ev.key === 'Escape' && fantome) { ev.stopPropagation(); finir(); } }
    function finir() {
      clearTimeout(minuteur); cancelAnimationFrame(boucle);
      window.removeEventListener('pointermove', bouger); window.removeEventListener('pointerup', lacher); window.removeEventListener('pointercancel', finir);
      window.removeEventListener('touchmove', bloquer); window.removeEventListener('keydown', touche, true);
      if (fantome) fantome.remove();
      if (cible) cible.classList.remove('est-visee');
      el.classList.remove('est-place');
      R.vue.classList.remove('en-glisse');
      fantome = null; prise = null;
    }
    window.addEventListener('pointermove', bouger, { passive: false });
    window.addEventListener('pointerup', lacher);
    window.addEventListener('pointercancel', finir);
    window.addEventListener('touchmove', bloquer, { passive: false });
    window.addEventListener('keydown', touche, true);
    if (doigt) minuteur = setTimeout(lever, 320); else e.preventDefault();
    if (!doigt) { var lien = T.q('.dem-carte__lien', el); if (lien && e.target.closest('a')) lien.focus({ preventScroll: true }); }
  }

  /* clavier : Espace saisit la carte, flèches gauche et droite, Espace pose, Échap annule */
  var saisie = null;
  function clavier(e, el, d) {
    if (!saisie || saisie.id !== d.id) {
      if (e.key === ' ' && T.peut('demandes')) {
        e.preventDefault();
        saisie = { id: d.id, depart: statutDe(d), vise: statutDe(d) };
        el.classList.add('est-saisie');
        dire(qui(d) + ' saisie, colonne ' + STATUTS[saisie.vise].pluriel + ', flèches gauche et droite pour déplacer, Espace pour poser, Échap pour annuler');
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        var suivant = e.key === 'ArrowDown' ? el.nextElementSibling : el.previousElementSibling;
        if (suivant) { e.preventDefault(); T.q('.dem-carte__lien', suivant).focus(); }
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        var cols = T.qq('.dem-colonne', R.liste).filter(function (c) { return T.q('.dem-carte', c); }), i = cols.indexOf(el.closest('.dem-colonne')) + (e.key === 'ArrowRight' ? 1 : -1);
        if (cols[i]) { e.preventDefault(); T.q('.dem-carte__lien', cols[i]).focus(); }
      }
      return;
    }
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      var k = Math.max(0, Math.min(ORDRE.length - 1, ORDRE.indexOf(saisie.vise) + (e.key === 'ArrowRight' ? 1 : -1)));
      saisie.vise = ORDRE[k];
      var col = T.q('.dem-colonne[data-statut="' + saisie.vise + '"]', R.liste);
      T.q('.dem-colonne__corps', col).prepend(el);
      T.qq('.dem-colonne', R.liste).forEach(function (c) { c.classList.toggle('est-visee', c === col); });
      T.q('.dem-carte__lien', el).focus();
      dire('Colonne ' + STATUTS[saisie.vise].pluriel);
    } else if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      var s = saisie; saisie = null;
      dire('Posée dans ' + STATUTS[s.vise].pluriel);
      if (s.vise !== s.depart) changerStatut([d.id], s.vise); else dessinerListe();
    } else if (e.key === 'Escape') {
      e.preventDefault(); e.stopPropagation();
      saisie = null; dire('Déplacement annulé'); dessinerListe();
    }
  }
  function dire(t) { if (R.voix) { R.voix.textContent = ''; setTimeout(function () { if (R.voix) R.voix.textContent = t; }, 30); } }

  /* 5. Fiche */

  function bloc(titre, contenu, num) {
    return h`<section class="dem-bloc"><header class="dem-bloc__tete"><h3 class="mono">${titre}</h3>${num ? h`<span class="mono pale">${num}</span>` : ''}</header>${contenu}</section>`;
  }
  function specs(lignes) {
    return h`<dl class="dem-specs">${lignes.filter(function (l) { return l[1]; }).map(function (l) { return h`<div><dt>${l[0]}</dt><dd>${l[1]}</dd></div>`; })}</dl>`;
  }
  function chaine(liste, classe) {
    return h`<ul class="dem-chaine dem-chaine--${classe}">${liste.map(function (p) { return h`<li>${p}</li>`; })}</ul>`;
  }
  function corpsDefi(d) {
    var x = d.details || {}, o = offreDe(d), r = h`<div class="dem-defi"></div>`;
    if (o) r.append(h`<section class="dem-reco dem-reco--${o}" aria-label="Offre recommandée">
      <span class="dem-reco__picto" aria-hidden="true">${T.icone(o, 34)}</span>
      <div class="dem-reco__texte"><p class="mono">Offre recommandée</p><p class="dem-reco__nom">${'Synboli ' + OFFRES[o].nom}</p><p>${OFFRES[o].phrase}</p></div>
      <div class="dem-reco__livre"><p class="mono">Livrables</p><ul>${OFFRES[o].livre.map(function (l) { return h`<li>${l}</li>`; })}</ul></div>
    </section>`);
    var ind = noms('propriete', x.indispensable), sou = noms('propriete', x.souhaite);
    r.append(bloc('Propriétés recherchées', h`<div class="dem-proprietes">
      <div><h4>Indispensables <span class="compte">${ind.length}</span></h4>${ind.length ? chaine(ind, 'pleine') : h`<p class="doux petit">Aucune propriété indispensable</p>`}</div>
      <div><h4>Souhaitées <span class="compte">${sou.length}</span></h4>${sou.length ? chaine(sou, 'vide') : h`<p class="doux petit">Aucune propriété souhaitée</p>`}</div>
    </div>`));
    var fam = noms('famille', x.familles);
    r.append(bloc('Fiche de spécifications', specs([
      ['Application', nom('industrie', x.application)],
      ['Cas d’usage', nom('usage', x.usage, 'fr', x.application)],
      ['Familles de polymères', fam.length ? h`<span class="dem-familles">${fam.map(function (f) { return h`<span>${f}</span>`; })}</span>` : 'À définir avec l’équipe'],
      ['Point de départ', nom('depart', x.depart)],
      ['Contexte réglementaire', noms('reglementation', x.reglementation).join(', ')],
      ['Échéance souhaitée', nom('horizon', x.horizon)],
      ['Essais disponibles', nom('essais', x.essais)],
      ['Quantité souhaitée', nom('quantite', x.quantite)],
      ['Formulaire du client', /^https?:/.test(x.partage || '') ? h`<a class="dem-lien dem-lien--externe" href="${x.partage}" target="_blank" rel="noopener">Rouvrir le défi sur le site${T.icone('externe', 14)}</a>` : '']
    ]), reference(d)));
    var texte = d.message && d.message !== x.notes ? d.message : '';
    if (texte) r.append(bloc('Message', h`<blockquote class="dem-message" lang="${d.langue || 'fr'}" data-brut>${texte}</blockquote>`));
    if (x.notes) r.append(bloc('Notes du client', h`<blockquote class="dem-message" lang="${d.langue || 'fr'}" data-brut>${x.notes}</blockquote>`));
    return r;
  }
  function corpsMessage(d) {
    var x = d.details || {}, r = h`<div class="dem-defi"></div>`, o = offreDe(d), p = posteDe(d);
    var autres = Object.keys(x).filter(function (k) { return ['offre', 'reference', 'poste'].indexOf(k) < 0 && typeof x[k] === 'string' && x[k]; });
    r.append(bloc('Message', h`<blockquote class="dem-message dem-message--grand" lang="${d.langue || 'fr'}" data-brut>${d.message || 'Aucun message'}</blockquote>`));
    var l = [];
    if (d.source === 'candidature') l.push(['Poste visé', p ? h`<a class="dem-lien" href="${'#/postes/' + x.reference}">${p}</a>` : (x.poste || d.sujet || 'Candidature spontanée')]);
    else l.push(['Sujet', sujetDe(d)]);
    if (o) l.push(['Offre qui l’intéresse', marqueOffre(o)]);
    var CHAMPS = { essais: 'Essais disponibles', telephone: 'Téléphone', role: 'Fonction', lien: 'Lien', disponibilite: 'Disponibilité', application: 'Application' };
    autres.forEach(function (k) { l.push([CHAMPS[k] || k.charAt(0).toUpperCase() + k.slice(1), k === 'application' ? nom('industrie', x[k]) : /^https?:/.test(x[k]) ? h`<a class="dem-lien" href="${x[k]}" target="_blank" rel="noopener noreferrer">${x[k]}</a>` : x[k]]); });
    r.append(bloc(d.source === 'candidature' ? 'Candidature' : 'Demande', specs(l)));
    return r;
  }

  function dessinerFiche() {
    var d = ouverte && une(ouverte);
    R.vue.classList.toggle('a-fiche', !!d);
    R.fiche.hidden = !d;
    if (!d) { R.fiche.textContent = ''; return; }
    var note = T.q('.dem-note', R.fiche), enCours = note && doc.activeElement === note ? { v: note.value, a: note.selectionStart } : null;
    var haut = R.fiche.getAttribute('data-id') === d.id ? R.corps.scrollTop : 0;
    var actif = R.fiche.contains(doc.activeElement) ? doc.activeElement.getAttribute('data-repere') : null;
    var l = visibles(), i = l.map(function (x) { return x.id; }).indexOf(d.id);
    var s = statutDe(d), el;
    function voisin(k) { return i >= 0 && l[i + k] ? function () { T.aller('#/demandes/' + l[i + k].id, true); } : null; }
    R.fiche.textContent = '';
    R.fiche.setAttribute('data-id', d.id);
    el = h`<div class="dem-fiche">
      <header class="dem-fiche__barre">
        <a class="bt bt--nu bt--mini dem-fiche__retour" href="#/demandes">${T.icone('fleche-gauche', 16)}Demandes</a>
        <span class="dem-fiche__pas"><button class="bt bt--icone bt--nu" type="button" data-repere="avant" aria-label="Demande précédente">${T.icone('chevron-haut', 16)}</button><button class="bt bt--icone bt--nu" type="button" data-repere="apres" aria-label="Demande suivante">${T.icone('chevron-bas', 16)}</button></span>
        <span class="mono pale dem-fiche__rang">${i >= 0 ? (i + 1) + ' sur ' + l.length : 'Hors filtre'}</span>
        <span class="dem-fiche__outils">
          <button class="bt bt--icone bt--nu" type="button" data-droit="demandes" data-repere="lue" aria-label="Marquer comme non lue" data-bulle="Marquer comme non lue">${T.icone('newsletter', 16)}</button>
          <button class="bt bt--icone bt--nu" type="button" data-repere="imprimer" aria-label="Imprimer la fiche" data-bulle="Imprimer la fiche">${T.icone('imprimer', 16)}</button>
          <button class="bt bt--icone bt--nu" type="button" data-droit="demandes" data-repere="archiver" aria-label="${s === 'archivee' ? 'Sortir des archives' : 'Archiver'}" data-bulle="${s === 'archivee' ? 'Sortir des archives' : 'Archiver'}">${T.icone('archive', 16)}</button>
          <button class="bt bt--icone bt--nu" type="button" data-droit="supprimer" data-repere="supprimer" aria-label="Supprimer la demande" data-bulle="Supprimer">${T.icone('corbeille', 16)}</button>
          <a class="bt bt--icone bt--nu dem-fiche__fermer" href="#/demandes" aria-label="Fermer la fiche">${T.icone('fermer', 16)}</a>
        </span>
      </header>
      <div class="dem-fiche__corps">
        <div class="dem-fiche__titre">
          <p class="mono">${T.icone(SOURCES[d.source] ? SOURCES[d.source].icone : 'newsletter', 14)}${SOURCES[d.source] ? SOURCES[d.source].nom : 'Message'}${d.exemple ? T.badge('Exemple', 'exemple') : ''}</p>
          <h2 tabindex="-1">${sujetDe(d)}</h2>
          <dl class="dem-identite">
            ${d.nom ? h`<div><dt>Contact</dt><dd>${d.nom}</dd></div>` : ''}
            ${d.societe ? h`<div><dt>Société</dt><dd>${d.societe}</dd></div>` : ''}
            <div class="dem-identite__adresse"><dt>Adresse</dt><dd>${d.email ? h`<a class="dem-lien" href="${'mailto:' + d.email}" data-brut>${d.email}</a><button class="bt bt--icone bt--nu bt--mini" type="button" data-repere="copier" aria-label="Copier l'adresse">${T.icone('copie', 14)}</button>` : 'Non renseignée'}</dd></div>
            <div><dt>Reçue</dt><dd>${T.date(d.date, 'complet')}</dd></div>
            <div><dt>Langue</dt><dd>${d.langue === 'en' ? 'Anglais' : 'Français'}</dd></div>
          </dl>
        </div>
        <div class="dem-actions">
          <label class="champ"><span class="champ__nom">Statut</span><select class="saisie" data-droit="demandes" data-repere="statut">${ORDRE.map(function (k) { return h`<option value="${k}">${STATUTS[k].nom}</option>`; })}</select></label>
          <label class="champ"><span class="champ__nom">Attribuée à</span><select class="saisie" data-droit="demandes" data-repere="membre"><option value="">Personne</option>${membres().map(function (m) { return h`<option value="${m.id}">${m.nom}</option>`; })}</select></label>
          <button class="bt bt--plein" type="button" data-droit="demandes" data-repere="repondre">${T.icone('repondre', 16)}Répondre</button>
        </div>
        ${d.source === 'defi' ? corpsDefi(d) : corpsMessage(d)}
        <div class="dem-interne">
          ${bloc('Note interne', h`<div class="pile pile--serree"><textarea class="saisie dem-note" rows="4" data-droit="demandes" data-repere="note" aria-label="Note interne" placeholder="Visible par l'équipe seulement"></textarea><p class="petit pale dem-note__etat" role="status">Enregistrée pendant la frappe</p></div>`)}
          ${bloc('Étiquettes', h`<div class="dem-etiquettes">${(d.etiquettes || []).map(function (e) {
            return h`<span class="dem-etiquette">${e}<button type="button" data-droit="demandes" aria-label="${'Retirer l’étiquette ' + e}" onclick=${function () { M.changer('demandes', d.id, { etiquettes: d.etiquettes.filter(function (x) { return x !== e; }) }); }}>${T.icone('fermer', 12)}</button></span>`;
          })}<button class="bt bt--mini" type="button" data-droit="demandes" data-repere="etiquette">${T.icone('plus', 14)}Étiquette</button></div>`)}
          ${bloc('Suivi', h`<ol class="dem-suivi">${(d.suivi || []).slice().reverse().concat([{ date: d.date, texte: d.source === 'defi' ? 'Défi reçu depuis le site' : d.source === 'candidature' ? 'Candidature reçue depuis le site' : 'Message reçu depuis le site' }]).map(function (e) {
            return h`<li><span>${e.texte}</span><time class="mono" datetime="${e.date}">${T.date(e.date, 'complet')}</time></li>`;
          })}</ol>`)}
        </div>
      </div>
    </div>`;
    function rep(n) { return T.q('[data-repere="' + n + '"]', el); }
    [['avant', -1], ['apres', 1]].forEach(function (p) { var f = voisin(p[1]), b = rep(p[0]); b.disabled = !f; if (f) b.addEventListener('click', f); });
    rep('lue').addEventListener('click', function () { silenceLecture = d.id; M.changer('demandes', d.id, { lue: false }); T.aller('#/demandes', true); T.message('Marquée comme non lue'); });
    rep('imprimer').addEventListener('click', function () { imprimer(une(d.id)); });
    rep('archiver').addEventListener('click', function () { changerStatut([d.id], s === 'archivee' ? 'en cours' : 'archivee'); });
    rep('supprimer').addEventListener('click', function () { supprimer([d.id]); });
    if (rep('copier')) rep('copier').addEventListener('click', function () { T.copier(d.email, 'Adresse copiée'); });
    rep('statut').value = s;
    rep('statut').addEventListener('change', function () { changerStatut([d.id], this.value); });
    rep('membre').value = membre(d.assignee) ? d.assignee : '';
    rep('membre').addEventListener('change', function () { attribuer([d.id], this.value); });
    rep('repondre').addEventListener('click', function () { repondre(une(d.id)); });
    rep('etiquette').addEventListener('click', function (e) { menuEtiquettes(e.currentTarget, [d.id]); });
    var zone = rep('note'), minuteur = null;
    zone.value = enCours ? enCours.v : d.note || '';
    function garder() { clearTimeout(minuteur); minuteur = null; if (une(d.id) && zone.value !== (une(d.id).note || '')) { modifier(d.id, { note: zone.value }, null, true); T.q('.dem-note__etat', el).textContent = 'Note enregistrée à ' + T.date(new Date().toISOString(), 'heure'); } }
    zone.addEventListener('input', function () { clearTimeout(minuteur); minuteur = setTimeout(garder, 500); });
    zone.addEventListener('blur', garder);
    finNote = garder;
    R.fiche.append(el);
    R.corps = T.q('.dem-fiche__corps', el);
    R.corps.scrollTop = haut;
    if (enCours) { zone.focus({ preventScroll: true }); zone.setSelectionRange(enCours.a, enCours.a); }
    else if (actif && rep(actif)) rep(actif).focus({ preventScroll: true });
  }
  var finNote = null, silenceLecture = '';

  /* la fiche se déplie depuis la ligne choisie ; elle répond au clic et au clavier dès la première image */
  function deplier(depart) {
    var el = R.fiche.firstElementChild; if (!depart || !depart.height || !el || !el.animate || window.Ambiance.calme()) return;
    var f = el.getBoundingClientRect(), haut = Math.max(0, Math.min(f.height - 40, depart.top - f.top)), bas = Math.max(0, f.height - haut - depart.height);
    if (!f.height) return;
    el.animate([{ clipPath: 'inset(' + haut + 'px 0 ' + bas + 'px 0 round 10px)', opacity: .4 }, { opacity: 1, offset: .35 }, { clipPath: 'inset(0 0 0 0 round 0px)', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }

  function ouvrir(id) {
    if (finNote) { finNote(); finNote = null; }
    var avant = ouverte, ligne = id && id !== avant ? T.q('[data-id="' + id + '"]', R.liste) : null, depart = ligne && ligne.getBoundingClientRect();
    ouverte = id || '';
    var d = ouverte && une(ouverte);
    if (ouverte && annonces[ouverte]) { annonces[ouverte].fermer(); delete annonces[ouverte]; }
    if (ouverte && !d) { ouverte = ''; T.message('Cette demande n’existe plus', { ton: 'info' }); T.aller('#/demandes', true); return; }
    if (d && !d.lue && silenceLecture !== d.id) { delete arrivees[d.id]; M.changer('demandes', d.id, { lue: true }); }
    silenceLecture = '';
    dessinerListe();
    dessinerFiche();
    if (d) {
      deplier(depart);
      var l = T.q('[data-id="' + d.id + '"]', R.liste);
      if (l && l.scrollIntoView) l.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      if (!avant && window.matchMedia('(max-width: 960px)').matches) T.q('h2', R.fiche).focus({ preventScroll: true });
    } else if (avant) {
      var r = T.q('[data-id="' + avant + '"] a', R.liste);
      if (r) r.focus({ preventScroll: true });
    }
  }

  /* 6. Réponse */

  /* {objet, texte} ; les repères {nom}, {usage}, {proprietes}, {offre}, {poste}, {reference} sont remplacés */
  var MODELES = {
    recu: {
      nom: 'Accuser réception', pour: ['defi', 'contact'],
      fr: { objet: 'Votre message à Synboli', objetDefi: 'Votre défi matériau, {reference}', texte: 'Bonjour {nom},\n\nNous avons bien reçu votre message et nous vous en remercions\n{resume}\nNos équipes le lisent et reviennent vers vous pour la suite\n\nCordialement,\nL’équipe Synboli\ncontact@synboli.com', resume: '\nVotre demande porte sur : {usage}\nPropriétés indispensables : {proprietes}\n' },
      en: { objet: 'Your message to Synboli', objetDefi: 'Your material challenge, {reference}', texte: 'Hello {nom},\n\nThank you, we have received your message\n{resume}\nOur team is reading it and will come back to you with the next step\n\nKind regards,\nThe Synboli team\ncontact@synboli.com', resume: '\nYour request: {usage}\nMust have properties: {proprietes}\n' }
    },
    echange: {
      nom: 'Proposer un échange', pour: ['defi', 'contact'],
      fr: { objet: 'Échangeons sur votre projet', objetDefi: 'Échangeons sur votre défi matériau, {reference}', texte: 'Bonjour {nom},\n\nMerci pour votre message, nous aimerions en parler avec vous de vive voix\n{resume}\nMerci de nous indiquer deux ou trois créneaux de trente minutes qui vous conviennent, en visioconférence ou à Mérignac\n\nCordialement,\nL’équipe Synboli\ncontact@synboli.com', resume: '\nAu programme : {usage}, les propriétés visées et la façon dont {offre} peut y répondre\n' },
      en: { objet: 'Talking about your project', objetDefi: 'Talking about your material challenge, {reference}', texte: 'Hello {nom},\n\nThank you for your message, we would like to talk it through with you\n{resume}\nCould you send us two or three thirty minute slots that suit you, by video call or in Mérignac?\n\nKind regards,\nThe Synboli team\ncontact@synboli.com', resume: '\nOn the agenda: {usage}, the target properties and how {offre} can answer them\n' }
    },
    precisions: {
      nom: 'Demander des précisions', pour: ['defi'],
      fr: { objetDefi: 'Quelques précisions sur votre défi matériau, {reference}', texte: 'Bonjour {nom},\n\nMerci pour votre défi, il est clair et bien renseigné\n\nPour préparer notre réponse, il nous manque trois éléments :\n1) la valeur cible et la méthode de mesure pour chaque propriété indispensable ({proprietes})\n2) le matériau utilisé aujourd’hui, s’il y en a un\n{question}\n\nNous pouvons signer un accord de confidentialité avant tout partage\n\nCordialement,\nL’équipe Synboli\ncontact@synboli.com', perform: '3) la forme de vos données d’essais : tableurs, base de données ou cahiers de laboratoire', discover: '3) les conditions d’usage du matériau : température, durée et environnement' },
      en: { objetDefi: 'A few questions about your material challenge, {reference}', texte: 'Hello {nom},\n\nThank you for your challenge, it is clear and complete\n\nTo prepare our answer, three items are still missing:\n1) the target value and the test method for each must have property ({proprietes})\n2) the material you use today, if there is one\n{question}\n\nWe can sign a confidentiality agreement before you share anything\n\nKind regards,\nThe Synboli team\ncontact@synboli.com', perform: '3) the form of your trial data: spreadsheets, database or lab notebooks', discover: '3) the conditions of use of the material: temperature, duration and environment' }
    },
    recuPoste: {
      nom: 'Accuser réception', pour: ['candidature'],
      fr: { objet: 'Votre candidature chez Synboli', texte: 'Bonjour {nom},\n\nNous avons bien reçu votre candidature{poste} et nous vous en remercions\n\nNous l’étudions avec attention et revenons vers vous pour la suite\n\nCordialement,\nL’équipe Synboli\njobs@synboli.com' },
      en: { objet: 'Your application to Synboli', texte: 'Hello {nom},\n\nThank you, we have received your application{poste}\n\nWe are reading it carefully and will come back to you with the next step\n\nKind regards,\nThe Synboli team\njobs@synboli.com' }
    },
    entretien: {
      nom: 'Proposer un entretien', pour: ['candidature'],
      fr: { objet: 'Un premier entretien avec Synboli', texte: 'Bonjour {nom},\n\nVotre candidature{poste} a retenu notre attention et nous aimerions vous rencontrer\n\nMerci de nous indiquer vos disponibilités pour un premier entretien, en visioconférence ou à Mérignac\n\nCordialement,\nL’équipe Synboli\njobs@synboli.com' },
      en: { objet: 'A first interview with Synboli', texte: 'Hello {nom},\n\nYour application{poste} caught our attention and we would like to meet you\n\nCould you let us know when you are available for a first interview, by video call or in Mérignac?\n\nKind regards,\nThe Synboli team\njobs@synboli.com' }
    },
    refus: {
      nom: 'Décliner', pour: ['candidature'],
      fr: { objet: 'Votre candidature chez Synboli', texte: 'Bonjour {nom},\n\nMerci pour le temps consacré à votre candidature{poste}\n\nNous avons choisi de poursuivre avec d’autres profils pour ce poste, et nous vous souhaitons une belle suite dans vos recherches\n\nCordialement,\nL’équipe Synboli\njobs@synboli.com' },
      en: { objet: 'Your application to Synboli', texte: 'Hello {nom},\n\nThank you for the time you put into your application{poste}\n\nWe have decided to move forward with other profiles for this role, and we wish you the best in your search\n\nKind regards,\nThe Synboli team\njobs@synboli.com' }
    },
    libre: { nom: 'Message libre', pour: ['defi', 'contact', 'candidature'], fr: { objet: 'Synboli', texte: 'Bonjour {nom},\n\n\n\nCordialement,\nL’équipe Synboli' }, en: { objet: 'Synboli', texte: 'Hello {nom},\n\n\n\nKind regards,\nThe Synboli team' } }
  };
  function composer(d, modele, l) {
    var m = MODELES[modele][l], x = d.details || {}, o = offreDe(d), defi = d.source === 'defi';
    var usage = nom('usage', x.usage, l, x.application) || nom('industrie', x.application, l);
    var props = noms('propriete', x.indispensable, l).join(', ');
    var poste = posteDe(d), p = (T.contenus ? T.contenus.postes() : []).filter(function (q) { return q.id === x.reference; })[0];
    if (p && p[l] && p[l].titre) poste = p[l].titre;
    var v = {
      nom: d.nom || '', reference: reference(d), usage: usage, proprietes: props || (l === 'fr' ? 'à préciser' : 'to be specified'),
      offre: o ? OFFRES[o].nom : 'Synboli', poste: poste ? (l === 'fr' ? ' pour le poste ' : ' for the position ') + poste : '',
      question: m[o || 'discover'] || ''
    };
    function mettre(t) { return String(t || '').replace(/\{(\w+)\}/g, function (s, k) { return v[k] != null ? v[k] : ''; }); }
    var c = M.valeur ? M.valeur('reglages.contact') || {} : {};
    var texte = String(m.texte).replace('{resume}', defi && m.resume ? m.resume : '').replace('contact@synboli.com', c.email || 'contact@synboli.com').replace('jobs@synboli.com', c.emploi || 'jobs@synboli.com');
    return {
      objet: mettre(defi && m.objetDefi && v.reference ? m.objetDefi : m.objet || m.objetDefi).replace(/, $/, ''),
      texte: mettre(texte).replace(/ ,/g, ',').replace(/\n{3,}/g, modele === 'libre' ? '\n\n\n' : '\n\n')
    };
  }
  function repondre(d) {
    var dispo = Object.keys(MODELES).filter(function (k) { return MODELES[k].pour.indexOf(d.source) >= 0; });
    var modele = dispo[0], l = d.langue === 'en' ? 'en' : 'fr', touche = false, pan;
    var corps = h`<form class="dem-reponse pile">
      <div class="champ"><span class="champ__nom">Modèle</span><div class="dem-modeles" role="group" aria-label="Modèle de réponse">${dispo.map(function (k) { return h`<button type="button" class="bt bt--mini" data-modele="${k}">${MODELES[k].nom}</button>`; })}</div></div>
      <div class="champ"><span class="champ__nom">Langue de la réponse</span><div class="segments" role="group" aria-label="Langue de la réponse"><button type="button" data-l="fr">Français</button><button type="button" data-l="en">Anglais</button></div></div>
      <label class="champ"><span class="champ__nom">Destinataire</span><input class="saisie" type="email" name="a"></label>
      <label class="champ"><span class="champ__nom">Objet</span><input class="saisie" type="text" name="objet"></label>
      <label class="champ"><span class="champ__nom">Message</span><textarea class="saisie" name="texte" rows="15"></textarea></label>
      <p class="petit doux dem-info">${T.icone('info', 16)}<span>Le message s'ouvre dans votre messagerie, prêt à relire et à envoyer : rien ne part du tableau de bord</span></p>
    </form>`;
    var a = corps.elements.a, objet = corps.elements.objet, texte = corps.elements.texte;
    a.value = d.email || '';
    function poser() {
      var c = composer(d, modele, l);
      objet.value = c.objet; texte.value = c.texte; touche = false; etat();
    }
    function etat() {
      T.qq('[data-modele]', corps).forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-modele') === modele)); });
      T.qq('[data-l]', corps).forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-l') === l)); });
      texte.lang = l;
    }
    function changer(f) {
      if (!touche) { f(); poser(); return; }
      T.confirmer({ titre: 'Remplacer votre texte ?', texte: 'Vous avez modifié ce message, le modèle va le remplacer', action: 'Remplacer' }).then(function (oui) { if (oui) { f(); poser(); } });
    }
    T.qq('[data-modele]', corps).forEach(function (b) { b.addEventListener('click', function () { changer(function () { modele = b.getAttribute('data-modele'); }); }); });
    T.qq('[data-l]', corps).forEach(function (b) { b.addEventListener('click', function () { changer(function () { l = b.getAttribute('data-l'); }); }); });
    [objet, texte].forEach(function (c) { c.addEventListener('input', function () { touche = true; }); });
    corps.addEventListener('submit', function (e) { e.preventDefault(); ouvrirMessagerie(); });
    function noterReponse(quoi) {
      var actuel = une(d.id), c = {};
      if (actuel && statutDe(actuel) === 'nouvelle') c.statut = 'en cours';
      modifier(d.id, c, quoi + (l === 'fr' ? ' en français' : ' en anglais') + ', ' + MODELES[modele].nom.toLowerCase());
    }
    function ouvrirMessagerie() {
      if (!a.value.trim() || !a.checkValidity()) { a.setAttribute('aria-invalid', 'true'); a.focus(); T.message('Vérifiez l’adresse du destinataire', { ton: 'alerte' }); return; }
      a.removeAttribute('aria-invalid');
      var lien = doc.createElement('a');
      lien.href = 'mailto:' + encodeURIComponent(a.value.trim()).replace(/%40/g, '@') + '?subject=' + encodeURIComponent(objet.value) + '&body=' + encodeURIComponent(texte.value.replace(/\r?\n/g, '\r\n'));
      lien.setAttribute('data-mailto', '');
      lien.click();
      noterReponse('Réponse préparée');
      pan.fermer();
      T.message('Réponse ouverte dans votre messagerie');
    }
    pan = T.panneau({
      surtitre: 'Répondre', titre: qui(d), contenu: corps, large: true,
      pied: h`<div class="rang rang--fin"><button class="bt" type="button" onclick=${function () { T.copier(texte.value, 'Message copié'); noterReponse('Réponse copiée'); }}>${T.icone('copie', 16)}Copier le message</button><button class="bt bt--plein" type="button" data-envoyer onclick=${ouvrirMessagerie}>${T.icone('envoyer', 16)}Ouvrir dans ma messagerie</button></div>`
    });
    poser();
  }

  /* 7. Export et impression */

  function exporter(liste) {
    if (!liste.length) { T.message('Aucune demande à exporter', { ton: 'info' }); return; }
    var tete = ['Date', 'Source', 'Référence', 'Statut', 'Attribuée à', 'Nom', 'Société', 'Adresse e-mail', 'Langue', 'Sujet', 'Message', 'Application', 'Cas d’usage', 'Familles', 'Indispensable', 'Souhaité', 'Point de départ', 'Réglementation', 'Échéance', 'Essais disponibles', 'Quantité souhaitée', 'Offre', 'Notes', 'Étiquettes', 'Note interne', 'Exemple'];
    var lignes = liste.map(function (d) {
      var x = d.details || {}, defi = d.source === 'defi', m = membre(d.assignee);
      return [T.date(d.date, 'complet'), SOURCES[d.source] ? SOURCES[d.source].nom : d.source, defi ? reference(d) : '', STATUTS[statutDe(d)].nom, m ? m.nom : '', d.nom, d.societe, d.email, d.langue === 'en' ? 'Anglais' : 'Français', sujetDe(d), d.message,
        nom('industrie', x.application), defi ? nom('usage', x.usage, 'fr', x.application) : '', noms('famille', x.familles).join(', '), noms('propriete', x.indispensable).join(', '), noms('propriete', x.souhaite).join(', '), nom('depart', x.depart), noms('reglementation', x.reglementation).join(', '), nom('horizon', x.horizon), nom('essais', x.essais), nom('quantite', x.quantite),
        offreDe(d) ? OFFRES[offreDe(d)].nom : '', x.notes, (d.etiquettes || []).join(', '), d.note, d.exemple ? 'oui' : 'non'];
    });
    T.telecharger('synboli-demandes-' + new Date().toISOString().slice(0, 10) + '.csv', T.csv([tete].concat(lignes)), 'text/csv');
    T.message(pluriel(liste.length, 'demande exportée', 'demandes exportées'));
  }

  function imprimer(d) {
    var x = d.details || {}, o = offreDe(d), m = membre(d.assignee), e = T.e;
    function ligneP(k, v) { return v ? '<tr><th scope="row">' + e(k) + '</th><td>' + e(v) + '</td></tr>' : ''; }
    function listeP(t, l, c) { return '<div><h3>' + t + '</h3>' + (l.length ? '<ul class="' + c + '">' + l.map(function (p) { return '<li>' + e(p) + '</li>'; }).join('') + '</ul>' : '<p>Aucune</p>') + '</div>'; }
    var base = new URL('../', location.href).href;
    var page = '<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><title>' + e('Synboli, ' + sujetDe(d) + ', ' + qui(d)) + '</title><style>' +
      "@font-face{font-family:Figtree;src:url('" + base + "assets/fonts/figtree-latin.woff2') format('woff2');font-weight:300 900}@font-face{font-family:Plex;src:url('" + base + "assets/fonts/plex-mono-400.woff2') format('woff2')}" +
      '@page{size:A4;margin:16mm 16mm 18mm}*{box-sizing:border-box}body{margin:0;font:10.5pt/1.5 Figtree,Arial,sans-serif;color:#363537;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
      'header{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #363537;padding-bottom:10px}header img{height:30px}.mono,h3{font:400 8pt/1.4 Plex,monospace;letter-spacing:.08em;text-transform:uppercase;color:#625D5D}' +
      'h1{font-size:22pt;line-height:1.1;letter-spacing:-.02em;font-weight:600;margin:20px 0 4px}.qui{margin:0 0 16px}table{width:100%;border-collapse:collapse;margin:0 0 16px}th,td{text-align:left;vertical-align:top;padding:6px 0;border-bottom:1px solid #D6D5D7;font-weight:400}th{width:36%;color:#625D5D}' +
      '.offre{display:flex;justify-content:space-between;gap:20px;padding:12px 16px;border-radius:4px;margin:0 0 16px;break-inside:avoid}.offre strong{font-size:14pt;display:block}.discover{background:#E8F1EF}.discover strong{color:#005348}.perform{background:#F6EFE6}.perform strong{color:#865223}.offre p{margin:0}' +
      '.props{display:grid;grid-template-columns:1fr 1fr;gap:20px;margin:0 0 16px;break-inside:avoid}ul{list-style:none;margin:6px 0 0;padding:0}li{padding:4px 0 4px 18px;position:relative}li:before{content:"";position:absolute;left:0;top:10px;width:8px;height:8px;border-radius:50%;border:1.5px solid #363537}.plein li:before{background:#363537}' +
      'blockquote{margin:6px 0 16px;padding:0;white-space:pre-wrap}section{break-inside:avoid}footer{margin-top:20px;border-top:1px solid #D6D5D7;padding-top:8px}</style></head><body>' +
      '<header><img src="' + base + 'assets/img/logo-synboli.svg" alt="Synboli"><span class="mono">' + e(reference(d) || (SOURCES[d.source] || {}).nom || '') + (d.exemple ? ' &nbsp; Exemple' : '') + '</span></header>' +
      '<h1>' + e(sujetDe(d)) + '</h1><p class="qui">' + e([d.nom, d.societe].filter(Boolean).join(', ')) + '</p>' +
      (o ? '<div class="offre ' + o + '"><p><span class="mono">' + (d.source === 'defi' ? 'Offre recommandée' : 'Offre citée') + '</span><strong>' + OFFRES[o].nom + '</strong>' + e(OFFRES[o].phrase) + '</p><p><span class="mono">Livrables</span><br>' + OFFRES[o].livre.map(e).join('<br>') + '</p></div>' : '') +
      (d.source === 'defi' ? '<div class="props">' + listeP('Propriétés indispensables', noms('propriete', x.indispensable), 'plein') + listeP('Propriétés souhaitées', noms('propriete', x.souhaite), 'creux') + '</div>' : '') +
      '<table><tbody>' + ligneP('Reçue', T.date(d.date, 'complet')) + ligneP('Adresse e-mail', d.email) + ligneP('Langue', d.langue === 'en' ? 'Anglais' : 'Français') +
      (d.source === 'defi' ? ligneP('Application', nom('industrie', x.application)) + ligneP('Cas d’usage', nom('usage', x.usage, 'fr', x.application)) + ligneP('Familles de polymères', noms('famille', x.familles).join(', ') || 'À définir avec l’équipe') + ligneP('Point de départ', nom('depart', x.depart)) + ligneP('Contexte réglementaire', noms('reglementation', x.reglementation).join(', ')) + ligneP('Échéance souhaitée', nom('horizon', x.horizon)) + ligneP('Essais disponibles', nom('essais', x.essais)) + ligneP('Quantité souhaitée', nom('quantite', x.quantite)) : d.source === 'candidature' ? ligneP('Poste visé', posteDe(d)) : '') +
      ligneP('Statut', STATUTS[statutDe(d)].nom) + ligneP('Attribuée à', m && m.nom) + ligneP('Étiquettes', (d.etiquettes || []).join(', ')) + '</tbody></table>' +
      (d.message ? '<section><h3>Message</h3><blockquote>' + e(d.message) + '</blockquote></section>' : '') + (x.notes && x.notes !== d.message ? '<section><h3>Notes du client</h3><blockquote>' + e(x.notes) + '</blockquote></section>' : '') + (d.note ? '<section><h3>Note interne</h3><blockquote>' + e(d.note) + '</blockquote></section>' : '') +
      '<footer class="mono">' + e('Imprimé le ' + T.date(new Date().toISOString(), 'complet')) + '</footer></body></html>';
    var ancien = doc.getElementById('dem-impression');
    if (ancien) ancien.remove();
    var cadre = doc.createElement('iframe');
    cadre.id = 'dem-impression'; cadre.title = 'Fiche à imprimer'; cadre.setAttribute('aria-hidden', 'true'); cadre.tabIndex = -1;
    cadre.className = 'dem-impression';
    cadre.onload = function () {
      var w = cadre.contentWindow;
      (w.document.fonts && w.document.fonts.ready ? w.document.fonts.ready : Promise.resolve()).then(function () { w.focus(); w.print(); });
    };
    cadre.srcdoc = page;
    doc.body.appendChild(cadre);
  }

  /* 8. Vue */

  function monter(el, params) {
    R = {};
    choix = {}; arrivees = {}; ouverte = '';
    connus = {}; toutes().forEach(function (d) { connus[d.id] = 1; });
    var racine = h`<div class="dem">
      <div class="dem-haut"></div>
      <div class="outils dem-outils">
        <label class="recherche dem-recherche">${T.icone('recherche')}<input class="saisie" type="search" placeholder="Rechercher" aria-label="Rechercher une société, une propriété, un mot"></label>
        <div class="segments dem-sources" role="group" aria-label="Type de demande">
          <button type="button" data-source="">Toutes <span class="compte"></span></button>${Object.keys(SOURCES).map(function (s) { return h`<button type="button" data-source="${s}">${SOURCES[s].pluriel} <span class="compte"></span></button>`; })}
        </div>
        <button class="bt bt--mini dem-bouton-filtres" type="button" aria-expanded="false" aria-controls="dem-filtres">${T.icone('filtre', 16)}Filtres<span class="compte" hidden></span></button>
        <div class="segments dem-modes" role="group" aria-label="Présentation"><button type="button" data-mode="liste">${T.icone('liste', 16)}<span>Liste</span></button><button type="button" data-mode="tableau">${T.icone('grille', 16)}<span>Tableau</span></button></div>
      </div>
      <div class="dem-filtres" id="dem-filtres">
        <select class="saisie" aria-label="Filtrer par statut"></select><select class="saisie" aria-label="Filtrer par personne"></select><select class="saisie" aria-label="Filtrer par offre"></select><select class="saisie" aria-label="Filtrer par étiquette"></select><select class="saisie" aria-label="Filtrer par langue"></select>
        <button class="bt bt--mini bt--nu" type="button">Retirer les filtres</button>
        <label class="dem-tri"><span class="mono">Trier</span><select class="saisie" aria-label="Trier les demandes">${TRIS.map(function (t) { return h`<option value="${t.v}">${t.t}</option>`; })}</select></label>
      </div>
      <div class="dem-lot" role="group" aria-label="Actions sur la sélection" hidden></div>
      <div class="dem-zone">
        <div class="dem-gauche">
          <div class="dem-entete-liste"><label class="dem-tout"><input type="checkbox" class="coche" aria-label="Tout sélectionner"></label><span class="mono dem-compte" role="status"></span></div>
          <div class="dem-defile" tabindex="-1"></div>
        </div>
        <section class="dem-droite" aria-label="Demande ouverte" hidden></section>
      </div>
      <p class="sr" id="dem-aide-clavier">Espace pour saisir la demande et la déplacer d'une colonne à l'autre avec les flèches</p>
      <p class="sr" aria-live="assertive"></p>
    </div>`;
    T.q('.dem-haut', racine).append(T.entete({
      surtitre: 'Relations', titre: 'Demandes', texte: 'Messages, défis matériau et candidatures envoyés depuis le site',
      actions: [h`<button class="bt" type="button" data-droit="exporter" onclick=${function () { exporter(visibles()); }}>${T.icone('telecharger', 16)}Exporter en CSV</button>`]
    }));
    el.append(racine);
    R.vue = racine; R.zone = T.q('.dem-zone', racine); R.liste = T.q('.dem-defile', racine); R.fiche = T.q('.dem-droite', racine); R.lot = T.q('.dem-lot', racine);
    R.tout = T.q('.dem-tout input', racine); R.compte = T.q('.dem-compte', racine); R.modes = T.q('.dem-modes', racine); R.sources = T.q('.dem-sources', racine);
    R.q = T.q('.dem-recherche input', racine); R.voix = T.q('[aria-live="assertive"]', racine);
    var sel = T.qq('.dem-filtres > select', racine);
    R.fStatut = sel[0]; R.fMembre = sel[1]; R.fOffre = sel[2]; R.fEtiquette = sel[3]; R.fLangue = sel[4];
    R.raz = T.q('.dem-filtres > button', racine);
    var bf = T.q('.dem-bouton-filtres', racine); R.nFiltres = T.q('.compte', bf);
    bf.addEventListener('click', function () { var o = racine.classList.toggle('filtres-ouverts'); bf.setAttribute('aria-expanded', String(o)); });
    R.raz.addEventListener('click', reinitialiser);
    R.q.value = F.q;
    R.q.addEventListener('input', function () { F.q = R.q.value; dessiner(); });
    [[R.fStatut, 'statut'], [R.fMembre, 'assignee'], [R.fOffre, 'offre'], [R.fEtiquette, 'etiquette'], [R.fLangue, 'langue']].forEach(function (p) { p[0].addEventListener('change', function () { F[p[1]] = p[0].value; dessiner(); }); });
    T.qq('[data-source]', R.sources).forEach(function (b) { b.addEventListener('click', function () { F.source = b.getAttribute('data-source'); dessiner(); }); });
    T.qq('[data-mode]', R.modes).forEach(function (b) { b.addEventListener('click', function () { M.pref('demandes.mode', b.getAttribute('data-mode')); choix = {}; dessinerListe(); }); });
    var st = T.q('.dem-tri select', racine); st.value = tri; st.addEventListener('change', function () { tri = st.value; dessinerListe(); });
    R.tout.addEventListener('change', function () { var on = R.tout.checked; visibles().forEach(function (d) { if (on) choix[d.id] = 1; else delete choix[d.id]; }); dessinerListe(); });
    R.liste.addEventListener('keydown', fleches);
    racine.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Escape' || !ouverte || saisie || prise || ev.defaultPrevented || /^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName)) return;
      ev.preventDefault(); T.aller('#/demandes');
    });

    T.ecouter(function (m) {
      if (m.sujet !== 'demandes' && m.sujet !== 'equipe' && m.sujet !== 'tout') return;
      if (prise || (saisie && m.sujet !== 'tout')) return;
      var neuves = toutes().filter(function (d) { return !connus[d.id]; });
      neuves.forEach(function (d) { connus[d.id] = 1; if (!d.lue) arrivees[d.id] = 1; });
      if (neuves.length) setTimeout(function () { neuves.forEach(function (d) { delete arrivees[d.id]; }); }, 6000);
      if (silence) return;
      dessiner();
      if (ouverte && !une(ouverte)) { T.aller('#/demandes', true); return; }
      dessinerFiche();
    });
    var horloge = setInterval(function () { if (!prise && !saisie && !doc.hidden) dessinerListe(); }, 60000);
    T.surQuitter(function () { clearInterval(horloge); if (finNote) { finNote(); finNote = null; } });

    dessinerFiltres();
    charge.then(function () { if (R.vue !== racine || !racine.isConnected) return; dessiner(); ouvrir((params || [])[0]); });
  }

  /* où que l'on soit dans le tableau de bord, une demande envoyée depuis le site s'annonce aussitôt */
  doc.addEventListener('tableau:pret', function () {
    var vus = {};
    toutes().forEach(function (d) { vus[d.id] = 1; });
    M.ecouter(function (m) {
      if (m.sujet !== 'demandes' && m.sujet !== 'tout') return;
      var neuves = toutes().filter(function (d) { return !vus[d.id]; });
      neuves.forEach(function (d) { vus[d.id] = 1; });
      if (m.sujet === 'tout') return;
      neuves = neuves.filter(function (d) { return !d.lue && !d.exemple; });
      if (!neuves.length || !T.peut('demandes')) return;
      var d = neuves[0], gauche = R.vue && R.vue.isConnected && R.vue.querySelector('.dem-gauche');
      /* la boîte ouverte à l'écran montre déjà la nouvelle ligne : l'avis ne sert qu'ailleurs, et part dès que la demande est ouverte */
      charge.then(function () {
        var texte = (d.source === 'candidature' ? 'Nouvelle candidature : ' : d.source === 'defi' ? 'Nouveau défi : ' : 'Nouveau message : ') + qui(d);
        if (gauche && gauche.offsetParent) { T.annoncer(texte); return; }
        annonces[d.id] = T.message(texte, { ton: 'info', action: { texte: 'Ouvrir', faire: function () { T.aller('#/demandes/' + d.id); } } });
      });
    });
  }, { once: true });

  T.vue('demandes', { titre: 'Demandes', pleine: true, monter: monter, params: function (p) { ouvrir((p || [])[0]); }, langue: function () {} });
})();
