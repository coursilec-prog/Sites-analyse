/* Synboli, données d'exemple du tableau de bord (window.TableauExemples)

   Les fiches d'exemple (demandes, inscrits, campagnes, équipe) sont dans donnees/exemples.json, datées en minutes avant l'ouverture.
   visites(jours, c)   série quotidienne, la plus ancienne en premier :
                       [ { date: 'AAAA-MM-JJ', visites, visiteurs, vues, duree, defis, demandes, inscriptions } ]
                       le jour décalé de « c » s'arrête à l'heure qu'il est, pour comparer deux périodes égales
   sessions(jours, d)  détail des visites des « jours » derniers jours, décalé de « d » jours vers le passé
   evenements(jours)   les mêmes visites, une ligne par page vue, dans la forme de Magasin.visites()
   reference(demande)  référence d'un défi, dont l'année et le mois suivent la date de la demande
   Le générateur est déterministe : un même jour donne toujours les mêmes chiffres, sur toutes les vues. */
(function () {
  'use strict';
  if (window.TableauExemples) return;

  var JOUR = 86400000;

  function minuit(decalage) { var d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (decalage || 0)); return d; }
  function cle(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

  function reference(demande) {
    var d = new Date(demande.date), r = (demande.details && demande.details.reference) || '';
    return String(r).replace('{aamm}', String(d.getFullYear()).slice(2) + String(d.getMonth() + 1).padStart(2, '0'));
  }

  /* Générateur : suite pseudo aléatoire propre à chaque jour (mulberry32) */
  function suite(graine) {
    var a = graine >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function tirer(alea, poids) {
    var somme = 0, k;
    for (k in poids) somme += poids[k];
    var x = alea() * somme;
    for (k in poids) { x -= poids[k]; if (x <= 0) return k; }
    return k;
  }

  var PAYS = { FR: 54, DE: 10, GB: 6, US: 9, CH: 5, BE: 4, NL: 3, IT: 3, ES: 3, CA: 2, JP: 1 };
  var FRANCOPHONE = { FR: .9, BE: .6, CH: .5, CA: .35 };
  var SOURCES = { recherche: 40, direct: 24, linkedin: 21, presse: 6, partenaires: 5, lettre: 4 };
  var ENTREES = { index: 52, technology: 9, energy: 8, news: 6, careers: 6, discover: 5, perform: 3, water: 3, company: 3, pharma: 2, cosmetics: 2, agriculture: 1, construction: 1, challenge: 1 };
  var SUITES = { technology: 16, discover: 13, perform: 10, energy: 10, company: 9, challenge: 7, careers: 7, water: 5, contact: 6, news: 6, pharma: 4, cosmetics: 4, agriculture: 3, construction: 3, index: 5 };
  var HEURES = [0, 0, 0, 0, 0, 1, 2, 4, 9, 12, 12, 10, 6, 8, 12, 12, 10, 8, 5, 3, 3, 3, 2, 1];
  var heures = {}; HEURES.forEach(function (p, i) { if (p) heures[i] = p; });

  var memoire = {};
  /* visites d'un jour : chacune garde ses pages dans l'ordre, sa durée et ce qui a été fait */
  function jour(decalage) {
    var d = minuit(decalage), k = cle(d);
    if (memoire[k]) return memoire[k];
    var numero = Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / JOUR);
    var alea = suite(numero * 2654435761);
    var semaine = d.getDay(), creux = semaine === 0 ? .34 : semaine === 6 ? .38 : semaine === 5 ? .86 : 1;
    var conge = (d.getMonth() === 7 ? .62 : 1) * (d.getMonth() === 11 && d.getDate() > 23 ? .5 : 1);
    var elan = 1 / (1 + Math.max(0, decalage) / 520);
    var pic = alea() > .955 ? 1.55 : 1;
    var n = Math.max(3, Math.round(58 * creux * conge * elan * pic * (.8 + alea() * .4)));
    var liste = [];
    for (var i = 0; i < n; i++) {
      var pays = tirer(alea, PAYS), source = pic > 1 && alea() > .55 ? 'linkedin' : tirer(alea, SOURCES);
      var langue = alea() < (FRANCOPHONE[pays] || .04) ? 'fr' : 'en';
      var appareil = alea() < (source === 'linkedin' ? .5 : .3) ? 'telephone' : alea() < .06 ? 'tablette' : 'ordinateur';
      var theme = alea() < .27 ? 'sombre' : 'clair';
      var pages = [tirer(alea, ENTREES)], suivante = alea() > .43;
      while (suivante && pages.length < 9) {
        var p = tirer(alea, SUITES);
        if (pages.indexOf(p) < 0) pages.push(p);
        suivante = alea() > .36;
      }
      var defi = pages.indexOf('challenge') >= 0 && alea() < .55;
      var envoye = defi ? alea() < .035 : pages.indexOf('contact') >= 0 && alea() < .02;
      var inscription = alea() < .011;
      var h = +tirer(alea, heures), t = d.getTime() + h * 3600000 + Math.floor(alea() * 3600000);
      var temps = pages.map(function (p) { return Math.round(14 + Math.pow(alea(), 1.8) * 130) + (p === 'challenge' && defi ? 60 + Math.round(alea() * 200) : 0); });
      var duree = temps.reduce(function (a, b) { return a + b; }, 0);
      liste.push({
        t: t, visiteur: numero + '-' + (alea() < .84 ? i : Math.floor(alea() * n)), pays: pays, langue: langue, theme: theme, appareil: appareil, source: source,
        pages: pages, temps: temps, duree: duree, defi: defi, demande: envoye, inscription: inscription, exemple: true
      });
    }
    liste.sort(function (a, b) { return a.t - b.t; });
    memoire[k] = liste;
    return liste;
  }
  /* Les demandes et les inscriptions des dernières semaines sont celles des vues Demandes et Newsletter : chaque fiche d'exemple est
     rattachée à une visite de son jour. Avant ce relevé, elles sont tirées au même rythme. */
  var RELEVE = 90, relie = {};
  var PAGE_ENVOI = { defi: 'challenge', candidature: 'careers', contact: 'contact' };
  function fiches() {
    var M = window.Magasin, garde = function (x) { return x.exemple; };
    return { demandes: M ? M.liste('demandes').filter(garde) : [], inscrits: M ? M.liste('inscrits').filter(garde) : [] };
  }
  function jourRelie(decalage, toutes) {
    var base = jour(decalage);
    var parDemande = toutes.demandes.length > 0, parInscrit = toutes.inscrits.length > 0;
    if (decalage >= RELEVE || (!parDemande && !parInscrit)) return base;
    var k = cle(minuit(decalage)), ceJour = function (x) { return cle(new Date(x.date)) === k; }, duJour = toutes.demandes.filter(ceJour), venus = toutes.inscrits.filter(ceJour);
    var signature = [k, parDemande, parInscrit].concat(duJour.concat(venus).map(function (d) { return d.id + d.date + (d.langue || ''); })).join();
    if (relie[k] && relie[k].signature === signature) return relie[k].liste;
    var liste = base.map(function (v) { var c = {}, n; for (n in v) c[n] = v[n]; if (parDemande) c.demande = false; if (parInscrit) c.inscription = false; return c; }), pris = {};
    duJour.forEach(function (d) {
      var t = new Date(d.date).getTime(), page = PAGE_ENVOI[d.source] || 'contact', choix = -1, ecart = Infinity;
      liste.forEach(function (v, i) {
        var e = Math.abs(v.t - t) + (v.langue === d.langue ? 0 : JOUR);
        if (!pris[i] && e < ecart) { ecart = e; choix = i; }
      });
      if (choix < 0) return;
      pris[choix] = true;
      var v = liste[choix];
      v.langue = d.langue || v.langue;
      if (v.pages.indexOf(page) < 0) { v.pages = v.pages.concat(page); v.temps = v.temps.concat(page === 'challenge' ? 196 : 88); v.duree += page === 'challenge' ? 196 : 88; }
      if (page === 'challenge') v.defi = true;
      v.demande = true; v.envois = [page]; v.t = t - v.duree * 1000;
    });
    venus.forEach(function (x) {
      var t = new Date(x.date).getTime(), choix = null, ecart = Infinity;
      liste.forEach(function (v) {
        var e = Math.abs(v.t - t) + (v.langue === x.langue ? 0 : JOUR) + (x.source !== 'actualites' || v.pages.indexOf('news') >= 0 ? 0 : JOUR / 2);
        if (!v.inscription && e < ecart) { ecart = e; choix = v; }
      });
      if (choix) choix.inscription = true;
    });
    liste.sort(function (a, b) { return a.t - b.t; });
    relie[k] = { signature: signature, liste: liste };
    return liste;
  }

  /* la journée en cours s'arrête à l'heure qu'il est */
  function jusquaMaintenant(liste, decalage) {
    if (decalage) return liste;
    var m = Date.now();
    return liste.filter(function (s) { return s.t <= m; });
  }
  function sessions(jours, depuis) {
    var r = [], toutes = fiches();
    for (var i = (depuis || 0) + jours - 1; i >= (depuis || 0); i--) r = r.concat(jusquaMaintenant(jourRelie(i, toutes), i));
    return r;
  }
  function visites(jours, coupure) {
    var r = [], toutes = fiches();
    for (var i = (jours || 30) - 1; i >= 0; i--) {
      var l = jusquaMaintenant(jourRelie(i, toutes), i).filter(function (s) { return i !== coupure || s.t <= Date.now() - coupure * JOUR; }), uniques = {}, vues = 0, duree = 0, defis = 0, demandes = 0, inscriptions = 0;
      l.forEach(function (s) {
        uniques[s.visiteur] = 1; vues += s.pages.length; duree += s.duree;
        defis += s.defi ? 1 : 0; demandes += s.demande ? 1 : 0; inscriptions += s.inscription ? 1 : 0;
      });
      r.push({
        date: cle(minuit(i)), visites: l.length, visiteurs: Object.keys(uniques).length, vues: vues,
        duree: l.length ? Math.round(duree / l.length) : 0, defis: defis, demandes: demandes, inscriptions: inscriptions
      });
    }
    return r;
  }

  function evenements(jours) {
    var r = [];
    sessions(jours).forEach(function (s) {
      var debut = s.t;
      s.pages.forEach(function (p, i) {
        var pas = s.temps[i];
        debut += pas * 1000;
        r.push({ t: debut, page: p, langue: s.langue, theme: s.theme, appareil: s.appareil, source: s.source, pays: s.pays, duree: pas, evenement: 'vue', exemple: true });
      });
      [['defi', 'challenge'], ['demande', s.envois ? s.envois[0] : s.defi ? 'challenge' : 'contact'], ['inscription', s.pages[0]]].forEach(function (e) {
        if (s[e[0]]) r.push({ t: s.t + s.duree * 1000, page: e[1], langue: s.langue, theme: s.theme, appareil: s.appareil, source: s.source, pays: s.pays, duree: 0, evenement: e[0], exemple: true });
      });
    });
    return r.sort(function (a, b) { return a.t - b.t; });
  }

  window.TableauExemples = { visites: visites, sessions: sessions, evenements: evenements, reference: reference };
})();
