/* Groupe GCM, estimateur de chantier (estimer.html)

   1. Outils et formats
   2. État : valeurs par défaut, lien partagé, exemple et paramètres venus de l'accueil
   3. Calcul : prix, installation, transport, durées, planning, recyclage, démarches (sans DOM)
   4. Affichage : total, cartes des travaux, lieu, résultat, barre basse
   5. Liaison avec la carte (carte-chantier.js)
   6. Partage, impression et demande de devis

   Les prix viennent de assets/data/grille-estimation.json, une grille de démonstration à valider par GCM.
   Rien n'est envoyé : la demande de devis ouvre un courriel prérempli dans la messagerie du visiteur
*/
(function () {
  'use strict';

  var racine = document.querySelector('[data-estimateur]');
  if (!racine) return;

  /* 1. Outils et formats */

  var doc = document;
  var corps = doc.body;
  var NBSP = ' ';
  var capture = doc.documentElement.classList.contains('capture');
  var script = doc.currentScript || doc.querySelector('script[src*="estimateur.js"]');
  var base = script && script.src ? script.src : location.href;
  var GC = window.GCMCarte || null;

  function G() { return window.GCM || {}; }
  function calme() { return capture || !!G().reduit; }
  function nb(n, d) {
    if (G().nombre) return G().nombre(n, d);
    var s = Number(n).toFixed(d || 0).split('.');
    s[0] = s[0].replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
    return d ? s[0] + ',' + s[1] : s[0];
  }
  function arrondi(n) {
    if (G().arrondiCommercial) return G().arrondiCommercial(n);
    if (n < 2000) return Math.round(n / 50) * 50;
    if (n < 20000) return Math.round(n / 100) * 100;
    if (n < 200000) return Math.round(n / 500) * 500;
    return Math.round(n / 1000) * 1000;
  }
  function eur(n) { return nb(Math.round(n)) + NBSP + '€'; }
  function fourchette(min, max, sansEuroMin) {
    var a = arrondi(min), b = arrondi(max);
    if (a === b) return eur(a);
    return (sansEuroMin ? nb(a) : eur(a)) + NBSP + 'à' + NBSP + eur(b);
  }
  function tonnes(t) {
    if (t <= 0) return 0;
    var r = t < 100 ? Math.round(t / 5) * 5 : Math.round(t / 50) * 50;
    return r || Math.ceil(t);
  }
  function decimal(v, d) { var r = Math.round(v * Math.pow(10, d)) / Math.pow(10, d); return nb(r, r % 1 ? d : 0); }
  function km(v) { return v < 0.95 ? 'moins de 1' + NBSP + 'km' : decimal(v, 1) + NBSP + 'km'; }
  function icone(nom, classe) { return '<svg class="icone' + (classe ? ' ' + classe : '') + '" aria-hidden="true"><use href="#i-' + nom + '"/></svg>'; }
  function esc(t) {
    return String(t == null ? '' : t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; });
  }
  function pluriel(n, un, plusieurs) { return n > 1 ? plusieurs : un; }
  function lire(objet, chemin) { return chemin.split('.').reduce(function (o, k) { return o == null ? undefined : o[k]; }, objet); }
  function copie(o) { return JSON.parse(JSON.stringify(o)); }
  function q(s, r) { return (r || racine).querySelector(s); }
  function qa(s, r) { return Array.prototype.slice.call((r || racine).querySelectorAll(s)); }
  function propre(t) { return GC && GC.propre ? GC.propre(t) : String(t || ''); }
  function duree(min) { return GC && GC.duree ? GC.duree(min) : Math.round(min) + NBSP + 'min'; }

  /* 2. État */

  var DEFAUTS = {
    demolition: { actif: false, surface: 1200, structure: 'maconnerie', niveaux: 2, mitoyen: false },
    desamiantage: { actif: false, surface: 500, materiau: 'dalles', occupe: false },
    terrassement: { actif: false, surface: 3000, profondeur: 0.6, deblais: 'evacues' },
    voirie: { actif: false, surface: 1500, usage: 'parking' },
    reseaux: { actif: false, longueur: 120, profondeur: 1.5, diametre: '200' },
    concassage: { actif: false, tonnage: 1000, auto: true },
    materiaux: { actif: false, produit: 'grave_0_31', tonnage: 300, livraison: true },
    location: { actif: false, engin: 'pelle_14', jours: 5, conducteur: false }
  };
  var ORDRE = ['demolition', 'desamiantage', 'terrassement', 'voirie', 'reseaux', 'concassage', 'materiaux', 'location'];
  var NOMS = {
    demolition: 'Démolition', desamiantage: 'Désamiantage', terrassement: 'Terrassement', voirie: 'Voirie et enrobés',
    reseaux: 'Réseaux et assainissement', concassage: 'Concassage sur site', materiaux: 'Matériaux recyclés livrés', location: 'Location d’engins'
  };
  var SOCIETES = {
    demolition: { cle: 'demolition', nom: 'GCM Démolition' },
    tp: { cle: 'tp', nom: 'GCM TP' },
    environnement: { cle: 'environnement', nom: 'GCM Environnement' },
    frais: { cle: 'frais', nom: 'Installation et transport' }
  };
  var SOCIETE_DE = {
    demolition: 'demolition', desamiantage: 'demolition', terrassement: 'tp', voirie: 'tp', reseaux: 'tp',
    concassage: 'environnement', materiaux: 'environnement', location: 'environnement'
  };
  var LIBELLES = {
    structure: { metallique: 'structure métallique', maconnerie: 'maçonnerie', beton: 'béton armé' },
    materiau: { dalles: 'dalles et colles', toiture: 'toiture en fibres ciment', flocage: 'flocage ou calorifugeage', enduits: 'enduits' },
    deblais: { evacues: 'déblais évacués', reemployes: 'déblais réemployés sur place' },
    usage: { trottoir: 'trottoir', parking: 'parking', lourde: 'voirie lourde' },
    produit: { grave_0_31: 'grave recyclée 0/31,5', grave_0_80: 'grave recyclée 0/80', sable: 'sable recyclé', concasse_20_40: 'concassé 20/40' },
    engin: { pelle_8: 'Pelle 8 t', pelle_14: 'Pelle 14 t', pelle_25: 'Pelle 25 t', chargeuse: 'Chargeuse', compacteur: 'Compacteur', tombereau: 'Tombereau' },
    diametre: { '200': 'DN 200 et moins', '300': 'DN 300', '400': 'DN 400', '600': 'DN 600 et plus' }
  };
  var BORNES = {
    'demolition.surface': [0, 500000], 'demolition.niveaux': [1, 40],
    'desamiantage.surface': [0, 200000],
    'terrassement.surface': [0, 1000000], 'terrassement.profondeur': [0.1, 15],
    'voirie.surface': [0, 500000],
    'reseaux.longueur': [0, 100000], 'reseaux.profondeur': [0.3, 10],
    'concassage.tonnage': [0, 1000000],
    'materiaux.tonnage': [0, 200000],
    'location.jours': [1, 250],
    'lieu.distance': [0, 600]
  };

  var grille = null;
  var etat = null;
  var carte = null;
  var resultat = null;
  var modifie = false;

  function etatVide() {
    return { travaux: copie(DEFAUTS), sources: {}, lieu: null, distance: null, public: false, dessins: { surface: null, longueur: null } };
  }

  /* Lien partagé : l'état tient dans le hash, en JSON compact encodé en base64 (+ devient ~, / devient _) */
  function versBase64(s) { return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '~').replace(/\//g, '_').replace(/=+$/, ''); }
  function depuisBase64(s) {
    s = s.replace(/~/g, '+').replace(/_/g, '/');
    while (s.length % 4) s += '=';
    return decodeURIComponent(escape(atob(s)));
  }
  function r6(c) { return [Math.round(c[0] * 1e6) / 1e6, Math.round(c[1] * 1e6) / 1e6]; }
  function sansGeometrie(o) {
    if (!o) return null;
    var c = {};
    Object.keys(o).forEach(function (k) { if (k !== 'geometrie' && o[k] !== null && o[k] !== '' && o[k] !== undefined) c[k] = o[k]; });
    return c;
  }
  function encoder(e) {
    var o = { v: 1 };
    var t = {};
    ORDRE.forEach(function (id) {
      var diff = {};
      Object.keys(e.travaux[id]).forEach(function (k) { if (e.travaux[id][k] !== DEFAUTS[id][k]) diff[k] = e.travaux[id][k]; });
      if (Object.keys(diff).length) t[id] = diff;
    });
    if (Object.keys(t).length) o.t = t;
    if (Object.keys(e.sources).length) o.s = e.sources;
    var l = e.lieu;
    if (l && l.point) {
      o.l = { p: r6(l.point), n: l.libelle || '', c: l.commune || '', v: l.ville || '', q: l.precision || '' };
      if (l.parcelle) o.l.pa = sansGeometrie(l.parcelle);
      if (l.batiment) o.l.b = sansGeometrie(l.batiment);
      if (l.trajet) o.l.r = { km: l.trajet.km, min: l.trajet.min, e: l.trajet.estime ? 1 : 0 };
    }
    if (e.distance != null) o.d = e.distance;
    if (e.public) o.u = 1;
    if (e.dessins.surface) o.gs = e.dessins.surface.coords.map(r6);
    if (e.dessins.longueur) o.gl = e.dessins.longueur.coords.map(r6);
    return versBase64(JSON.stringify(o));
  }
  function decoder(s) {
    var o = JSON.parse(depuisBase64(s));
    if (!o || o.v !== 1) return null;
    var e = etatVide();
    Object.keys(o.t || {}).forEach(function (id) {
      if (!e.travaux[id]) return;
      Object.keys(o.t[id]).forEach(function (k) { if (k in DEFAUTS[id]) e.travaux[id][k] = o.t[id][k]; });
    });
    e.sources = o.s || {};
    if (o.l && o.l.p) {
      e.lieu = {
        point: o.l.p, libelle: o.l.n || '', commune: o.l.c || '', ville: o.l.v || '', precision: o.l.q || 'clic',
        parcelle: o.l.pa || null, batiment: o.l.b || null,
        trajet: o.l.r ? { km: o.l.r.km, min: o.l.r.min, estime: !!o.l.r.e } : null,
        etat: {}
      };
    }
    e.distance = typeof o.d === 'number' ? o.d : null;
    e.public = !!o.u;
    if (o.gs && o.gs.length >= 3) e.dessins.surface = { coords: o.gs, valeur: GC ? Math.round(GC.mesures.aireAnneau(o.gs.concat([o.gs[0]]))) : 0 };
    if (o.gl && o.gl.length >= 2) e.dessins.longueur = { coords: o.gl, valeur: GC ? Math.round(GC.mesures.longueur(o.gl)) : 0 };
    return e;
  }
  function lienPartage() {
    return location.origin + location.pathname + '#e=' + encoder(etat);
  }

  function etatInitial() {
    var h = location.hash.match(/^#e=([A-Za-z0-9~_]+)/);
    if (h) {
      try { var e = decoder(h[1]); if (e) return { etat: e, origine: 'lien' }; } catch (err) {}
    }
    var p = new URLSearchParams(location.search);
    if (p.get('exemple') === '1' && grille.exemple) {
      var x = grille.exemple, ex = etatVide();
      Object.keys(x.travaux || {}).forEach(function (id) { Object.keys(x.travaux[id]).forEach(function (k) { ex.travaux[id][k] = x.travaux[id][k]; }); });
      ex.sources = copie(x.sources || {});
      ex.lieu = {
        point: x.lieu.point, libelle: x.lieu.libelle, commune: x.lieu.commune || '', ville: '', precision: 'exemple',
        parcelle: sansGeometrie(x.parcelle), batiment: sansGeometrie(x.batiment),
        trajet: { km: x.trajet.km, min: x.trajet.min, estime: false }, etat: {}
      };
      return { etat: ex, origine: 'exemple', geometries: x };
    }
    var e2 = etatVide();
    var type = p.get('travaux');
    var surface = parseFloat(String(p.get('surface') || '').replace(',', '.'));
    if (type && e2.travaux[type] && 'surface' in e2.travaux[type]) {
      e2.travaux[type].actif = true;
      if (surface > 0) {
        e2.travaux[type].surface = Math.min(surface, BORNES[type + '.surface'][1]);
        e2.sources[type + '.surface'] = 'accueil';
      }
      return { etat: e2, origine: 'accueil' };
    }
    return { etat: e2, origine: 'vide' };
  }

  /* 3. Calcul */

  function positif(v) { v = Number(v); return isFinite(v) && v > 0 ? v : 0; }
  function zoneDe(min) {
    var zones = grille.chantier.zones;
    for (var i = 0; i < zones.length; i++) if (zones[i].minutes == null || min <= zones[i].minutes) return { index: i, majoration: zones[i].majoration };
    return { index: zones.length - 1, majoration: zones[zones.length - 1].majoration };
  }
  var NOMS_ZONES = ['Moins de 30 min', '30 min à 1 h', '1 h à 1 h 30', 'Au delà de 1 h 30'];
  function nomZone(i) { return NOMS_ZONES[i].replace(/ /g, NBSP).replace(NBSP + 'à' + NBSP, ' à ').replace(NBSP + 'de' + NBSP, ' de ').replace('Au' + NBSP + 'delà' + NBSP + 'de', 'Au delà de'); }

  /* Distance retenue : saisie à la main, sinon itinéraire de l'IGN ou estimation de secours */
  function distanceRetenue(e) {
    var C = grille.chantier;
    if (e.distance != null && e.distance >= 0) return { km: e.distance, min: Math.round(e.distance / C.vitesse_moyenne_kmh * 60), source: 'saisie' };
    var t = e.lieu && e.lieu.trajet;
    if (t && t.km != null) return { km: t.km, min: t.min, source: t.estime ? 'estime' : 'trajet' };
    return null;
  }

  function calculer(e) {
    var g = grille, T = e.travaux, C = g.chantier;
    var r = {
      postes: [], installations: [], taches: {}, engins: [], lourds: 0,
      inertes: 0, metaux: 0, concasse: 0, reemploi: 0, livres: 0
    };
    var dist = distanceRetenue(e);
    var semaine = C.jours_par_semaine;
    function engins(liste) { liste.forEach(function (n) { if (n && r.engins.indexOf(n) < 0) r.engins.push(n); }); }
    function poste(id, min, max, quantite, mo) {
      r.postes.push({ id: id, nom: NOMS[id], societe: SOCIETE_DE[id], min: min, max: max, quantite: quantite, mo: mo });
    }

    if (T.demolition.actif) {
      var d = T.demolition, gd = g.demolition;
      var s = positif(d.surface), n = Math.max(1, Math.round(d.niveaux || 1));
      var st = gd.prix_m2[d.structure] ? d.structure : 'maconnerie';
      var haut = n > gd.niveaux_sans_majoration;
      var maj = 1 + (haut ? gd.majoration_hauteur : 0) + (d.mitoyen ? gd.majoration_mitoyennete : 0);
      poste('demolition', s * gd.prix_m2[st][0] * maj, s * gd.prix_m2[st][1] * maj,
        nb(s) + NBSP + 'm² de plancher, ' + LIBELLES.structure[st] + ', ' + n + NBSP + pluriel(n, 'niveau', 'niveaux') + (d.mitoyen ? ', mitoyen' : ''), true);
      r.installations.push(gd.installation);
      var w = Math.max(2, Math.round(s * gd.rythme[st] * (haut ? 1 + gd.majoration_hauteur : 1) / gd.rendement_m2_semaine) + 1);
      r.taches.demolition = [w * semaine, (w + 1) * semaine];
      r.inertes = s * gd.inertes_t_m2[st];
      r.metaux = s * gd.metaux_t_m2[st];
      var grand = s >= gd.engins_lourds.seuil_m2;
      r.lourds += (grand ? gd.engins_lourds.grand : gd.engins_lourds.petit) + (haut ? gd.engins_lourds.grande_hauteur : 0);
      engins([grand ? 'Pelles de démolition' : 'Pelle de démolition', 'Pince et cisaille de tri', haut ? 'Pelle à grande hauteur' : '']);
    }

    if (T.desamiantage.actif) {
      var a = T.desamiantage, ga = g.desamiantage;
      var sa = positif(a.surface), m = ga.prix_m2[a.materiau] ? a.materiau : 'dalles';
      var ma = 1 + (a.occupe ? ga.majoration_site_occupe : 0);
      poste('desamiantage', sa * ga.prix_m2[m][0] * ma + ga.preparation[0], sa * ga.prix_m2[m][1] * ma + ga.preparation[1],
        nb(sa) + NBSP + 'm², ' + LIBELLES.materiau[m] + (a.occupe ? ', site occupé' : '') + ', préparation comprise', true);
      var wa = Math.ceil(sa / ga.rendement_m2_semaine[m] * ma) + 1;
      r.taches.desamiantage = [wa * semaine, (wa + 1) * semaine];
      engins(['Unité de décontamination', m === 'toiture' ? 'Nacelle' : 'Extracteurs d’air']);
    }

    if (T.terrassement.actif) {
      var te = T.terrassement, gt = g.terrassement;
      var v = positif(te.surface) * positif(te.profondeur);
      var de = gt.prix_m3[te.deblais] ? te.deblais : 'evacues';
      poste('terrassement', v * gt.prix_m3[de][0], v * gt.prix_m3[de][1],
        nb(Math.round(v)) + NBSP + 'm³ (' + nb(positif(te.surface)) + NBSP + 'm² sur ' + decimal(positif(te.profondeur), 2) + NBSP + 'm), ' + LIBELLES.deblais[de], true);
      r.installations.push(gt.installation);
      var wt = Math.max(1, Math.ceil(v / gt.rendement_m3_jour / semaine));
      r.taches.terrassement = [wt * semaine, (wt + 1) * semaine];
      if (de === 'reemployes') r.reemploi = v * gt.densite_t_m3;
      var gros = v >= gt.engins_lourds.seuil_m3;
      r.lourds += gros ? gt.engins_lourds.grand : gt.engins_lourds.petit;
      engins(gros ? ['Pelles hydrauliques', 'Tombereaux', 'Bouteur', 'Compacteur'] : ['Pelle hydraulique', 'Camions bennes', 'Compacteur']);
    }

    if (T.voirie.actif) {
      var vo = T.voirie, gv = g.voirie;
      var sv = positif(vo.surface), u = gv.prix_m2[vo.usage] ? vo.usage : 'parking';
      poste('voirie', sv * gv.prix_m2[u][0], sv * gv.prix_m2[u][1], nb(sv) + NBSP + 'm², ' + LIBELLES.usage[u], true);
      r.installations.push(gv.installation);
      var wv = Math.max(1, Math.ceil(sv / gv.rendement_m2_semaine));
      r.taches.voirie = [wv * semaine, (wv + 1) * semaine];
      r.lourds += gv.engins_lourds;
      engins(['Pelle', 'Niveleuse', 'Finisseur', 'Compacteurs']);
    }

    if (T.reseaux.actif) {
      var re = T.reseaux, gr = g.reseaux;
      var L = positif(re.longueur), p = positif(re.profondeur);
      var dn = gr.plus_diametre[re.diametre] || [0, 0];
      var pr = gr.plus_profondeur[gr.plus_profondeur.length - 1].plus;
      for (var i = 0; i < gr.plus_profondeur.length; i++) {
        var b = gr.plus_profondeur[i];
        if (b.jusqua_m == null || p <= b.jusqua_m) { pr = b.plus; break; }
      }
      var regards = L > 0 ? Math.max(1, Math.ceil(L / gr.regard.tous_les_m)) : 0;
      poste('reseaux', L * (gr.prix_ml[0] + dn[0] + pr[0]) + regards * gr.regard.prix[0], L * (gr.prix_ml[1] + dn[1] + pr[1]) + regards * gr.regard.prix[1],
        nb(L) + NBSP + 'm, ' + LIBELLES.diametre[re.diametre] + ' à ' + decimal(p, 2) + NBSP + 'm, ' + regards + NBSP + pluriel(regards, 'regard', 'regards'), true);
      var jr = L / gr.rendement_ml_jour * (p > 2.5 ? gr.ralentissement_profond : 1);
      var wr = Math.max(1, Math.ceil(jr / semaine));
      r.taches.reseaux = [wr * semaine, (wr + 1) * semaine];
      r.lourds += gr.engins_lourds;
      engins(['Pelle hydraulique', 'Compacteur', p > 1.3 ? 'Blindages de tranchée' : '']);
    }

    if (T.concassage.actif) {
      var co = T.concassage, gc = g.concassage;
      var tc = co.auto && T.demolition.actif ? Math.round(r.inertes) : positif(co.tonnage);
      r.concasse = tc;
      poste('concassage', tc * gc.prix_t[0] + gc.amenee_repli[0], tc * gc.prix_t[1] + gc.amenee_repli[1],
        nb(tc) + NBSP + 't de gravats inertes, amenée et repli compris', true);
      var jc = Math.max(1, Math.ceil(tc / gc.rendement_t_jour)) + 1;
      r.taches.concassage = [jc, jc + 1];
      engins(['Concasseur mobile', 'Chargeuse']);
    }

    if (T.materiaux.actif) {
      var mt = T.materiaux, gm = g.materiaux;
      var tm = positif(mt.tonnage), pm = gm.prix_t[mt.produit] ? mt.produit : 'grave_0_31';
      var kmL = dist ? dist.km : C.distance_type_km;
      var rot = mt.livraison ? Math.ceil(tm / gm.rotation_t) : 0;
      var liv = [rot * (gm.rotation_prix[0] + gm.rotation_km * kmL), rot * (gm.rotation_prix[1] + gm.rotation_km * kmL)];
      poste('materiaux', tm * gm.prix_t[pm][0] + liv[0], tm * gm.prix_t[pm][1] + liv[1],
        nb(tm) + NBSP + 't de ' + LIBELLES.produit[pm] + (mt.livraison ? ', ' + rot + NBSP + pluriel(rot, 'rotation', 'rotations') + ' de ' + gm.rotation_t + NBSP + 't' + (dist ? '' : ' sur ' + C.distance_type_km + NBSP + 'km type') : ', enlèvement par vos soins'), false);
      r.livres = tm;
      if (mt.livraison) engins(['Semi bennes de ' + gm.rotation_t + NBSP + 't']);
    }

    if (T.location.actif) {
      var lo = T.location, gl = g.location;
      var j = Math.max(1, Math.round(lo.jours || 1)), en = gl.prix_jour[lo.engin] ? lo.engin : 'pelle_14';
      poste('location', j * (gl.prix_jour[en][0] + (lo.conducteur ? gl.conducteur_jour[0] : 0)), j * (gl.prix_jour[en][1] + (lo.conducteur ? gl.conducteur_jour[1] : 0)),
        LIBELLES.engin[en] + ', ' + j + NBSP + pluriel(j, 'jour', 'jours') + (lo.conducteur ? ', avec conducteur' : ', sans conducteur'), false);
      r.taches.location = [j, j];
      r.lourds += gl.engins_lourds;
      engins([LIBELLES.engin[en] + ' en location']);
    }

    /* Installation mutualisée : la plus importante, plus une part des autres */
    var inst = null;
    if (r.installations.length) {
      inst = [0, 1].map(function (k) {
        var v = r.installations.map(function (x) { return x[k]; });
        var plus = Math.max.apply(null, v);
        var somme = v.reduce(function (s, x) { return s + x; }, 0);
        return plus + C.installation_part_autres * (somme - plus);
      });
    }

    /* Transport des engins et éloignement, seulement quand la distance est connue */
    var mo = r.postes.filter(function (p) { return p.mo; }).reduce(function (s, p) { return [s[0] + p.min, s[1] + p.max]; }, [0, 0]);
    var transport = { connu: !!dist, min: 0, max: 0, lourds: r.lourds, km: dist ? dist.km : null, minutes: dist ? dist.min : null, zone: null, source: dist ? dist.source : null };
    if (dist && r.postes.length) {
      var z = zoneDe(dist.min);
      transport.zone = z.index;
      transport.min = r.lourds * (C.transport_engin[0] + C.transport_engin_km[0] * dist.km) + mo[0] * z.majoration[0];
      transport.max = r.lourds * (C.transport_engin[1] + C.transport_engin_km[1] * dist.km) + mo[1] * z.majoration[1];
    } else if (dist) transport.zone = zoneDe(dist.min).index;

    var total = r.postes.reduce(function (s, p) { return [s[0] + p.min, s[1] + p.max]; }, [0, 0]);
    if (inst) { total[0] += inst[0]; total[1] += inst[1]; }
    total[0] += transport.min;
    total[1] += transport.max;

    /* Répartition par société */
    var societes = {};
    r.postes.forEach(function (p) {
      var s = societes[p.societe] || (societes[p.societe] = { min: 0, max: 0 });
      s.min += p.min; s.max += p.max;
    });
    if (inst || transport.max > 0) societes.frais = { min: (inst ? inst[0] : 0) + transport.min, max: (inst ? inst[1] : 0) + transport.max };

    /* Planning en jours ouvrés : désamiantage, démolition, concassage dès la moitié de la démolition,
       terrassement, réseaux dès la moitié du terrassement, voirie à la fin */
    function planifier(k) {
      var t = r.taches, debut = {}, fin = {};
      function D(id) { return t[id] ? t[id][k] : 0; }
      if (t.desamiantage) { debut.desamiantage = 0; fin.desamiantage = D('desamiantage'); }
      var apres = fin.desamiantage || 0;
      if (t.demolition) { debut.demolition = apres; fin.demolition = apres + D('demolition'); }
      if (t.concassage) { debut.concassage = t.demolition ? debut.demolition + Math.round(D('demolition') / 2) : apres; fin.concassage = debut.concassage + D('concassage'); }
      var apresDemolition = t.demolition ? fin.demolition : apres;
      if (t.terrassement) { debut.terrassement = apresDemolition; fin.terrassement = apresDemolition + D('terrassement'); }
      if (t.reseaux) { debut.reseaux = t.terrassement ? debut.terrassement + Math.round(D('terrassement') / 2) : apresDemolition; fin.reseaux = debut.reseaux + D('reseaux'); }
      if (t.voirie) {
        var m = 0;
        Object.keys(fin).forEach(function (id) { m = Math.max(m, fin[id]); });
        debut.voirie = m; fin.voirie = m + D('voirie');
      }
      if (t.location) { debut.location = 0; fin.location = D('location'); }
      var tout = 0;
      Object.keys(fin).forEach(function (id) { tout = Math.max(tout, fin[id]); });
      return { debut: debut, fin: fin, total: tout };
    }
    var court = planifier(0), long = planifier(1);
    var planning = ['desamiantage', 'demolition', 'concassage', 'terrassement', 'reseaux', 'voirie', 'location'].filter(function (id) { return r.taches[id]; }).map(function (id) {
      return { id: id, nom: NOMS[id], societe: SOCIETE_DE[id], jours: r.taches[id], debut: court.debut[id], fin: court.fin[id], finLongue: long.fin[id], debutLong: long.debut[id] };
    });

    /* Recyclage */
    var recycle = Math.max(r.inertes, r.concasse) + r.metaux + r.reemploi + r.livres;
    var t28 = g.materiaux.rotation_t;
    var rotations = T.concassage.actif ? Math.ceil(r.concasse / t28) : Math.ceil(r.inertes / t28);
    var kmRotation = dist ? dist.km : C.distance_type_km;
    var recyclage = {
      tonnes: recycle, inertes: r.inertes, metaux: r.metaux, concasse: r.concasse, reemploi: r.reemploi, livres: r.livres,
      actif: T.concassage.actif && r.concasse > 0,
      potentiel: !T.concassage.actif && r.inertes > 0,
      rotations: rotations, km: rotations * kmRotation, co2: rotations * kmRotation * C.co2_kg_par_km / 1000,
      distanceType: !dist
    };

    return {
      vide: !r.postes.length,
      postes: r.postes,
      installation: inst ? { min: inst[0], max: inst[1], nombre: r.installations.length } : null,
      transport: transport,
      total: { min: arrondi(total[0]), max: arrondi(total[1]), brut: total },
      societes: societes,
      planning: planning,
      jours: [court.total, long.total],
      engins: r.engins,
      lourds: r.lourds,
      recyclage: recyclage,
      demarches: demarches(e, r),
      distance: dist
    };
  }

  function texteDuree(j) {
    var a = j[0], b = j[1];
    if (!b) return '';
    if (b < 10) return (a === b ? a : a + NBSP + 'à' + NBSP + b) + NBSP + pluriel(b, 'jour', 'jours');
    var sa = Math.ceil(a / 5), sb = Math.ceil(b / 5);
    return (sa === sb ? sa : sa + NBSP + 'à' + NBSP + sb) + NBSP + pluriel(sb, 'semaine', 'semaines');
  }

  function demarches(e, r) {
    var T = e.travaux, l = e.lieu || {};
    var b = l.batiment || null;
    var annee = b && b.annee;
    var plancher = T.demolition.actif ? positif(T.demolition.surface) : 0;
    var ville = l.ville || (l.parcelle && l.parcelle.commune) || '';
    var liste = [];
    if ((T.demolition.actif || T.desamiantage.actif) && (!annee || annee <= 1997)) {
      liste.push({ id: 'rat', icone: 'alerte', alerte: true, titre: 'Repérage amiante avant travaux',
        texte: annee ? 'Bâtiment de ' + annee + ' : le repérage est obligatoire quand le permis de construire est antérieur au 1er juillet 1997' : 'Année de construction inconnue : le repérage est obligatoire si le permis de construire est antérieur au 1er juillet 1997' });
    }
    if (T.desamiantage.actif) {
      liste.push({ id: 'retrait', icone: 'bouclier', alerte: true, titre: 'Plan de retrait',
        texte: 'Transmis un mois avant le début des travaux à l’inspection du travail, à la CARSAT et à l’OPPBTP' });
    }
    if (T.demolition.actif || T.terrassement.actif || T.reseaux.actif || T.voirie.actif) {
      liste.push({ id: 'dict', icone: 'tuyau', titre: 'DT et DICT',
        texte: 'Déclarations aux exploitants des réseaux enterrés et aériens avant de démolir, de terrasser ou d’intervenir sur les réseaux' });
    }
    if (T.demolition.actif) {
      liste.push({ id: 'permis', icone: 'batiment', titre: 'Permis de démolir',
        texte: 'Exigé selon la commune et la situation du bâtiment, à vérifier auprès de la mairie' + (ville ? ' de ' + ville : '') });
    }
    if (T.demolition.actif && plancher > 1000) {
      liste.push({ id: 'pemd', icone: 'recyclage', titre: 'Diagnostic PEMD',
        texte: 'Produits, équipements, matériaux et déchets : obligatoire au delà de 1' + NBSP + '000' + NBSP + 'm² de surface de plancher, avant la démolition' });
    }
    var sortie = carte && carte.sortieParcelle && carte.sortieParcelle();
    if (e.public || (T.voirie.actif && (T.voirie.usage === 'trottoir' || T.voirie.usage === 'lourde')) || sortie) {
      liste.push({ id: 'voirie', icone: 'route', titre: 'Arrêté de voirie',
        texte: e.public ? 'L’emprise touche le domaine public : autorisation à demander au gestionnaire de la voirie' :
          sortie ? 'Le tracé sort de la parcelle : si l’emprise touche le domaine public, une autorisation du gestionnaire de la voirie est nécessaire' :
          'Travaux sur une voie ouverte à la circulation : autorisation et signalisation à prévoir avec le gestionnaire' });
    }
    return liste;
  }

  /* 4. Affichage */

  var total = {
    bloc: q('[data-total]'),
    prix: q('[data-total-prix]'),
    min: q('[data-total-min]'),
    max: q('[data-total-max]'),
    vide: q('[data-total-vide]'),
    chiffres: q('[data-total-chiffres]'),
    duree: q('[data-total-duree]'),
    tonnes: q('[data-total-tonnes]'),
    engins: q('[data-total-engins]'),
    annonce: q('[data-total-annonce]')
  };
  var barre = doc.querySelector('[data-barre]');
  var barrePrix = barre && barre.querySelector('[data-barre-prix]');
  var affiche = { min: 0, max: 0 };
  var animation = null;

  function animerTotal(min, max) {
    if (animation) cancelAnimationFrame(animation);
    var depart = { min: affiche.min, max: affiche.max };
    var ecrire = function (a, b) {
      total.min.textContent = eur(a);
      total.max.textContent = eur(b);
    };
    if (calme() || (!depart.min && !depart.max)) { affiche = { min: min, max: max }; ecrire(min, max); return; }
    var t0 = performance.now();
    var pas = function (t) {
      var k = Math.min(1, (t - t0) / 420);
      var e = 1 - Math.pow(1 - k, 3);
      var a = depart.min + (min - depart.min) * e, b = depart.max + (max - depart.max) * e;
      affiche = { min: a, max: b };
      if (k < 1) { ecrire(Math.round(a / 100) * 100, Math.round(b / 100) * 100); animation = requestAnimationFrame(pas); }
      else { affiche = { min: min, max: max }; ecrire(min, max); animation = null; }
    };
    animation = requestAnimationFrame(pas);
  }

  var minuterieAnnonce = null;
  function annoncer(r) {
    clearTimeout(minuterieAnnonce);
    minuterieAnnonce = setTimeout(function () {
      total.annonce.textContent = r.vide ? 'Aucun travail choisi' :
        'Estimation de ' + eur(r.total.min) + ' à ' + eur(r.total.max) + ' hors taxes' + (r.jours[1] ? ', durée ' + texteDuree(r.jours) : '');
    }, 900);
  }

  function rendreTotal(r) {
    total.bloc.classList.toggle('est-vide', r.vide);
    total.prix.hidden = r.vide;
    total.vide.hidden = !r.vide;
    total.chiffres.hidden = r.vide;
    if (!r.vide) {
      animerTotal(r.total.min, r.total.max);
      total.duree.textContent = texteDuree(r.jours) || 'À planifier';
      total.tonnes.textContent = r.recyclage.tonnes > 0 ? nb(tonnes(r.recyclage.tonnes)) + NBSP + 't' : 'Aucun';
      total.engins.textContent = r.lourds ? String(r.lourds) : 'Aucun';
    } else {
      affiche = { min: 0, max: 0 };
    }
    if (barrePrix) barrePrix.textContent = r.vide ? 'Choisissez vos travaux' : eur(r.total.min) + ' à ' + eur(r.total.max);
    if (barre) barre.classList.toggle('est-vide', r.vide);
    annoncer(r);
  }

  function rendreCartes(r) {
    var montants = {};
    r.postes.forEach(function (p) { montants[p.id] = p; });
    ORDRE.forEach(function (id) {
      var carteTravail = q('[data-travail="' + id + '"]');
      if (!carteTravail) return;
      var actif = etat.travaux[id].actif;
      carteTravail.classList.toggle('est-actif', actif);
      var reglages = carteTravail.querySelector('[data-reglages]');
      if (reglages) {
        if (actif) reglages.removeAttribute('inert'); else reglages.setAttribute('inert', '');
      }
      var m = carteTravail.querySelector('[data-montant]');
      if (m) {
        var p = montants[id];
        m.innerHTML = p ? '<span>' + nb(arrondi(p.min)) + '</span><span>à ' + eur(arrondi(p.max)) + '</span>' : '';
      }
    });
    var concassage = etat.travaux.concassage;
    var aide = q('[data-concassage-aide]');
    if (aide) {
      if (etat.travaux.demolition.actif) {
        var inertes = Math.round(positif(etat.travaux.demolition.surface) * grille.demolition.inertes_t_m2[etat.travaux.demolition.structure]);
        aide.textContent = 'La démolition produit environ ' + nb(tonnes(inertes)) + NBSP + 't de gravats inertes';
      } else aide.textContent = 'Sans démolition cochée, indiquez le tonnage de gravats à concasser';
    }
    var champ = q('[data-champ="concassage.tonnage"]');
    if (champ && concassage.auto && etat.travaux.demolition.actif && doc.activeElement !== champ) {
      var v = Math.round(positif(etat.travaux.demolition.surface) * grille.demolition.inertes_t_m2[etat.travaux.demolition.structure]);
      concassage.tonnage = v;
      champ.value = formatChamp(v);
    }
    var volume = q('[data-terrassement-volume]');
    if (volume) volume.textContent = nb(Math.round(positif(etat.travaux.terrassement.surface) * positif(etat.travaux.terrassement.profondeur))) + NBSP + 'm³';
    var regards = q('[data-reseaux-regards]');
    if (regards) {
      var L = positif(etat.travaux.reseaux.longueur);
      var n = L > 0 ? Math.max(1, Math.ceil(L / grille.reseaux.regard.tous_les_m)) : 0;
      regards.textContent = n + NBSP + pluriel(n, 'regard', 'regards');
    }
    var rotations = q('[data-materiaux-rotations]');
    if (rotations) {
      var rt = Math.ceil(positif(etat.travaux.materiaux.tonnage) / grille.materiaux.rotation_t);
      rotations.textContent = etat.travaux.materiaux.livraison ? rt + NBSP + pluriel(rt, 'rotation', 'rotations') + ' de ' + grille.materiaux.rotation_t + NBSP + 't' : 'Enlèvement par vos soins';
    }
  }

  function rendreSources() {
    qa('[data-source]').forEach(function (s) {
      var v = etat.sources[s.getAttribute('data-source')];
      s.hidden = !v;
      s.textContent = v === 'carte' ? 'Carte' : v === 'accueil' ? 'Accueil' : v === 'exemple' ? 'Exemple' : '';
      if (v) s.setAttribute('title', v === 'carte' ? 'Valeur lue sur la carte, modifiable' : 'Valeur reprise de la simulation, modifiable');
    });
  }

  /* Le lieu */
  var blocLieu = q('[data-lieu-fiche]');
  var lieuVide = q('[data-lieu-vide]');
  function ligne(titre, valeur, classe) { return '<div' + (classe ? ' class="' + classe + '"' : '') + '><dt>' + titre + '</dt><dd>' + valeur + '</dd></div>'; }
  function attente(n) { var h = ''; for (var i = 0; i < n; i++) h += '<div class="estim-attente"><span></span><span></span></div>'; return h; }
  function rendreLieu(r) {
    var l = etat.lieu;
    var d = etat.dessins;
    var aucun = !(l && l.point) && !d.surface && !d.longueur;
    lieuVide.hidden = !aucun;
    blocLieu.hidden = aucun;
    var champDistance = q('[data-champ="lieu.distance"]');
    var aideDistance = q('[data-distance-aide]');
    var dist = r.distance;
    if (champDistance && doc.activeElement !== champDistance) champDistance.value = dist ? formatChamp(dist.km >= 100 ? Math.round(dist.km) : Math.round(dist.km * 10) / 10) : '';
    if (aideDistance) {
      aideDistance.textContent = !dist ? 'Calculée par l’itinéraire de l’IGN dès que le lieu est choisi' :
        dist.source === 'saisie' ? 'Distance saisie à la main, temps de route estimé à ' + duree(dist.min) :
        dist.source === 'estime' ? 'Itinéraire indisponible, estimation à vol d’oiseau majorée' :
        dist.km < 0.95 ? 'Itinéraire IGN de moins de 1' + NBSP + 'km, modifiable' :
        'Itinéraire IGN de ' + decimal(dist.km, 1) + NBSP + 'km et ' + duree(dist.min) + ', modifiable';
    }
    if (aucun) return;
    var h = '';
    if (l && l.point) {
      var e = l.etat || {};
      var titre = l.libelle || (e.adresse === 'attente' ? 'Recherche de l’adresse' : 'Lieu choisi sur la carte');
      h += '<div class="estim-fiche__tete">' + icone('lieu') +
        '<div><p class="estim-fiche__titre">' + esc(titre) + '</p>' + (l.commune ? '<p class="estim-fiche__sous">' + esc(l.commune) + '</p>' : '') + '</div>' +
        '<button type="button" class="estim-fiche__effacer" data-lieu-effacer aria-label="Effacer le lieu">' + icone('croix') + '</button></div>';
      if (l.trajet) {
        var z = zoneDe(l.trajet.min).index;
        var proche = l.trajet.km < 0.95;
        h += '<div class="estim-trajet">' + icone('route') + '<p>' + (proche ? '<strong>Moins de 1' + NBSP + 'km</strong> de route depuis le siège de Bouxwiller' :
          '<strong class="nombre">' + decimal(l.trajet.km, 1) + NBSP + 'km</strong> et <strong class="nombre">' + duree(l.trajet.min) + '</strong> ' +
          (l.trajet.estime ? 'environ, estimés depuis Bouxwiller' : 'de route depuis Bouxwiller')) + '</p><span class="estim-zone estim-zone--' + z + '">' + nomZone(z) + '</span></div>';
      } else if (e.trajet === 'attente') {
        h += '<div class="estim-trajet estim-trajet--attente">' + icone('route') + '<p>Calcul de l’itinéraire depuis Bouxwiller</p></div>';
      }
      var ponctuel = ['commune', 'voie', 'lieu'].indexOf(l.precision) < 0;
      if (ponctuel) {
        h += '<div class="estim-faits">';
        h += '<div class="estim-faits__bloc"><p class="estim-faits__titre">' + icone('grille') + 'Parcelle</p>';
        if (l.parcelle) {
          var p = l.parcelle;
          h += '<dl>' + ligne('Section', esc(p.section)) + ligne('Numéro', esc(GC ? GC.numeroParcelle(p.numero) : p.numero)) +
            ligne('Contenance', p.contenance ? nb(p.contenance) + NBSP + 'm²' : 'Inconnue') + (p.commune ? ligne('Commune', esc(p.commune)) : '') + '</dl>';
        } else if (e.parcelle === 'attente') h += attente(3);
        else h += '<p class="estim-faits__vide">' + (e.parcelle === 'erreur' ? 'Cadastre indisponible pour le moment' : 'Aucune parcelle cadastrée sous ce point') + '</p>';
        h += '</div>';
        h += '<div class="estim-faits__bloc"><p class="estim-faits__titre">' + icone('batiment') + 'Bâtiment</p>';
        if (l.batiment) {
          var b = l.batiment;
          var niveaux = b.etages || (b.hauteur ? Math.max(1, Math.round(b.hauteur / 3)) : null);
          var plancher = niveaux ? Math.round(b.emprise * niveaux) : b.emprise;
          var murs = GC ? GC.mesures.materiaux(b.murs, GC.MURS) : '';
          var toit = GC ? GC.mesures.materiaux(b.toiture, GC.TOITURES) : '';
          h += '<dl>' + ligne('Emprise', nb(b.emprise) + NBSP + 'm²') +
            ligne('Hauteur', b.hauteur ? decimal(b.hauteur, 1) + NBSP + 'm' : 'Inconnue') +
            ligne('Niveaux', niveaux ? niveaux + (b.etages ? '' : ' <small>estimé</small>') : 'Inconnu') +
            ligne('Plancher', '<strong>' + nb(plancher) + NBSP + 'm²</strong> <small>estimé</small>', 'estim-faits__fort') +
            ligne('Construction', b.annee ? String(b.annee) : 'Inconnue') +
            ligne('Usage', esc(b.usage || 'Non renseigné')) +
            ligne('Murs', murs || 'Non renseignés') +
            ligne('Toiture', toit || 'Non renseignée') + '</dl>';
        } else if (e.batiment === 'attente') h += attente(4);
        else h += '<p class="estim-faits__vide">' + (e.batiment === 'erreur' ? 'BD TOPO indisponible pour le moment' : 'Aucun bâtiment sous ce point') + '</p>';
        h += '</div></div>';
        if (l.batiment) {
          var b2 = l.batiment;
          if (!b2.annee || b2.annee <= 1997) {
            h += '<div class="encart encart--alerte estim-amiante">' + icone('alerte') + '<div><p class="encart__titre">Amiante possible</p><p>' +
              (!b2.annee ? 'Année de construction inconnue : un repérage amiante avant travaux est à prévoir' :
                b2.annee < 1997 ? 'Bâtiment construit en ' + b2.annee + ', avant 1997 : un repérage amiante avant travaux est à prévoir' :
                'Bâtiment construit en 1997 : un repérage amiante est à prévoir si le permis de construire date d’avant le 1er juillet 1997') + '</p></div></div>';
          }
          h += '<div class="estim-fiche__actions">' +
            '<button type="button" class="bouton bouton--petit' + (etat.travaux.demolition.actif ? '' : ' bouton--contour') + '" data-lieu-action="demolir" aria-pressed="' + etat.travaux.demolition.actif + '">' + icone(etat.travaux.demolition.actif ? 'coche' : 'plus') + 'Démolir ce bâtiment</button>' +
            '<button type="button" class="bouton bouton--petit' + (etat.travaux.desamiantage.actif ? '' : ' bouton--contour') + '" data-lieu-action="desamianter" aria-pressed="' + etat.travaux.desamiantage.actif + '">' + icone(etat.travaux.desamiantage.actif ? 'coche' : 'plus') + 'Désamianter</button></div>';
        }
      } else {
        h += '<p class="estim-fiche__conseil">' + icone('cible') + 'Cliquez sur le bâtiment ou la parcelle du chantier pour lire ses données</p>';
      }
    }
    if (d.surface || d.longueur) {
      h += '<div class="estim-traces"><p class="estim-faits__titre">' + icone('polygone') + 'Tracés sur la carte</p><ul>';
      if (d.surface) h += '<li><span>Surface</span><strong class="nombre">' + nb(d.surface.valeur) + NBSP + 'm²</strong><button type="button" class="estim-lien" data-trace-effacer="surface">Effacer</button></li>';
      if (d.longueur) h += '<li><span>Longueur</span><strong class="nombre">' + nb(d.longueur.valeur) + NBSP + 'm</strong><button type="button" class="estim-lien" data-trace-effacer="longueur">Effacer</button></li>';
      h += '</ul></div>';
    }
    if (blocLieu.__html === h) return;
    var actif = doc.activeElement && blocLieu.contains(doc.activeElement) ? doc.activeElement : null;
    var cle = !actif ? null : actif.hasAttribute('data-lieu-action') ? '[data-lieu-action="' + actif.getAttribute('data-lieu-action') + '"]' :
      actif.hasAttribute('data-trace-effacer') ? '[data-trace-effacer]' : actif.hasAttribute('data-lieu-effacer') ? '[data-lieu-effacer]' : null;
    blocLieu.innerHTML = h;
    blocLieu.__html = h;
    if (cle) { var retour = blocLieu.querySelector(cle); if (retour) retour.focus(); }
  }

  /* Le résultat */
  var blocResultat = q('[data-resultat]');
  var resultatVide = q('[data-resultat-vide]');
  var COULEURS = { demolition: 'var(--c-demolition)', tp: 'var(--c-tp)', environnement: 'var(--c-environnement)', frais: 'var(--c-frais)' };

  function rendreRepartition(r) {
    var parts = ['demolition', 'tp', 'environnement', 'frais'].filter(function (k) { return r.societes[k] && r.societes[k].max > 0; }).map(function (k) {
      var s = r.societes[k];
      return { cle: k, nom: SOCIETES[k].nom, min: s.min, max: s.max, milieu: (s.min + s.max) / 2 };
    });
    var somme = parts.reduce(function (s, p) { return s + p.milieu; }, 0) || 1;
    var etiquette = parts.map(function (p) { return p.nom + ' ' + Math.round(p.milieu / somme * 100) + ' %'; }).join(', ');
    var h = '<div class="estim-repartition__barre" role="img" aria-label="Répartition du montant : ' + esc(etiquette) + '">';
    parts.forEach(function (p) {
      h += '<span style="flex-grow:' + (p.milieu / somme).toFixed(4) + ';--couleur:' + COULEURS[p.cle] + '" title="' + esc(p.nom + ', ' + fourchette(p.min, p.max).replace(/ /g, ' ')) + '"></span>';
    });
    h += '</div><ul class="estim-repartition__legende">';
    parts.forEach(function (p) {
      h += '<li><i style="--couleur:' + COULEURS[p.cle] + '" aria-hidden="true"></i><span>' + p.nom + '</span><strong class="nombre">' + fourchette(p.min, p.max, true) + '</strong><em class="nombre">' + Math.round(p.milieu / somme * 100) + NBSP + '%</em></li>';
    });
    return h + '</ul>';
  }

  function rendreDetail(r) {
    var h = '<table class="tableau estim-detail"><caption class="sr">Détail de l’estimation hors taxes</caption><thead><tr><th scope="col">Poste</th><th scope="col" class="nombre">Montant HT</th></tr></thead><tbody>';
    r.postes.forEach(function (p) {
      h += '<tr><th scope="row"><span class="estim-detail__nom"><i style="--couleur:' + COULEURS[p.societe] + '" aria-hidden="true"></i>' + p.nom + '<small>' + SOCIETES[p.societe].nom + '</small></span><span class="estim-detail__quantite">' + p.quantite + '</span></th><td class="nombre">' + fourchette(p.min, p.max, true) + '</td></tr>';
    });
    if (r.installation) {
      h += '<tr class="estim-detail__frais"><th scope="row"><span class="estim-detail__nom"><i style="--couleur:var(--c-frais)" aria-hidden="true"></i>Installation de chantier</span><span class="estim-detail__quantite">' +
        (r.installation.nombre > 1 ? 'Commune à ' + r.installation.nombre + ' postes : clôtures, base vie, signalisation' : 'Clôtures, base vie, signalisation') + '</span></th><td class="nombre">' + fourchette(r.installation.min, r.installation.max, true) + '</td></tr>';
    }
    var t = r.transport;
    var detailTransport, montantTransport;
    if (t.connu) {
      detailTransport = (t.lourds ? t.lourds + NBSP + pluriel(t.lourds, 'engin lourd', 'engins lourds') + ' sur ' : 'Distance de ') + km(t.km) + ', ' + (t.zone != null ? 'secteur ' + nomZone(t.zone).toLowerCase() : '');
      montantTransport = t.max > 0 ? fourchette(t.min, t.max, true) : 'Compris';
    } else {
      detailTransport = 'Choisissez le lieu du chantier pour chiffrer le transport';
      montantTransport = 'Selon le lieu';
    }
    h += '<tr class="estim-detail__frais"><th scope="row"><span class="estim-detail__nom"><i style="--couleur:var(--c-frais)" aria-hidden="true"></i>Transport et éloignement</span><span class="estim-detail__quantite">' + detailTransport + '</span></th><td class="nombre">' + montantTransport + '</td></tr>';
    h += '</tbody><tfoot><tr><th scope="row">Total estimé</th><td class="nombre">' + fourchette(r.total.min, r.total.max) + '</td></tr></tfoot></table>';
    return h;
  }

  function rendrePlanning(r) {
    var jours = r.jours[1];
    if (!r.planning.length || !jours) return '<p class="estim-note">Aucune durée de travaux à planifier pour ces postes</p>';
    var parSemaine = jours >= 10;
    var unite = parSemaine ? 5 : 1;
    var graduations = Math.ceil(jours / unite);
    var saut = graduations > 24 ? 4 : graduations > 12 ? 2 : 1;
    var h = '<p class="estim-planning__total">Durée totale <strong class="nombre">' + texteDuree(r.jours) + '</strong> <span>en jours ouvrés</span></p>';
    h += '<div class="estim-gantt" role="img" aria-label="' + esc('Planning : ' + r.planning.map(function (t) { return t.nom + ' ' + texteDuree(t.jours).replace(/ /g, ' '); }).join(', ')) + '">';
    h += '<div class="estim-gantt__axe" aria-hidden="true"><span class="estim-gantt__unite">' + (parSemaine ? 'Semaines' : 'Jours') + '</span><span class="estim-gantt__graduations">';
    for (var i = 0; i < graduations; i += saut) h += '<span style="left:' + (i * unite / jours * 100).toFixed(2) + '%">' + (i + 1) + '</span>';
    h += '</span></div>';
    r.planning.forEach(function (t) {
      var debut = t.debut / jours * 100, finCourte = t.fin / jours * 100, finLongue = t.finLongue / jours * 100;
      h += '<div class="estim-gantt__ligne"><span class="estim-gantt__nom">' + t.nom + '<small>' + texteDuree(t.jours) + '</small></span>' +
        '<span class="estim-gantt__piste"><span class="estim-gantt__barre" style="left:' + debut.toFixed(2) + '%;width:' + Math.max(1.5, finCourte - debut).toFixed(2) + '%;--couleur:' + COULEURS[t.societe] + '"></span>' +
        (finLongue > finCourte ? '<span class="estim-gantt__marge" style="left:' + finCourte.toFixed(2) + '%;width:' + (finLongue - finCourte).toFixed(2) + '%;--couleur:' + COULEURS[t.societe] + '"></span>' : '') +
        '</span></div>';
    });
    h += '</div><p class="estim-gantt__legende"><span><i class="estim-gantt__cle"></i>Durée courte</span><span><i class="estim-gantt__cle estim-gantt__cle--marge"></i>Marge possible</span></p>';
    return h;
  }

  function rendreRecyclage(r) {
    var c = r.recyclage;
    if (c.tonnes <= 0 && !c.potentiel) return '<p class="estim-note">Les postes choisis ne produisent pas de matériaux à recycler</p>';
    var h = '<div class="estim-tuiles' + (c.actif ? '' : ' estim-tuiles--potentiel') + '">';
    function tuile(ic, valeur, libelle, note) {
      return '<div class="estim-tuile">' + icone(ic) + '<strong class="nombre">' + valeur + '</strong><span>' + libelle + '</span>' + (note ? '<small>' + note + '</small>' : '') + '</div>';
    }
    h += tuile('poids', nb(tonnes(c.tonnes)) + NBSP + 't', c.actif || c.reemploi || c.livres ? 'recyclées ou réemployées' : 'recyclables');
    if (c.actif || c.potentiel) {
      h += tuile('camion', String(c.rotations), c.actif ? pluriel(c.rotations, 'rotation évitée', 'rotations évitées') : pluriel(c.rotations, 'rotation évitable', 'rotations évitables'), 'Semis de 28' + NBSP + 't');
      h += tuile('route', nb(Math.round(c.km)) + NBSP + 'km', c.actif ? 'parcourus en charge en moins' : 'en charge évitables', c.distanceType ? 'Sur 25' + NBSP + 'km type' : '');
      h += tuile('nuage', '≈' + NBSP + decimal(c.co2, 1) + NBSP + 't', 'de CO₂ ' + (c.actif ? 'évitées' : 'évitables'), 'Ordre de grandeur');
    }
    h += '</div>';
    var detail = [];
    if (c.inertes > 0) detail.push(nb(tonnes(Math.max(c.inertes, c.concasse))) + NBSP + 't de gravats inertes ' + (c.actif ? 'concassés sur place' : 'à valoriser'));
    else if (c.concasse > 0) detail.push(nb(tonnes(c.concasse)) + NBSP + 't de gravats concassés sur place');
    if (c.metaux > 0) detail.push(nb(tonnes(c.metaux)) + NBSP + 't de métaux vers la filière de recyclage');
    if (c.reemploi > 0) detail.push(nb(tonnes(c.reemploi)) + NBSP + 't de déblais réemployés sur place');
    if (c.livres > 0) detail.push(nb(tonnes(c.livres)) + NBSP + 't de matériaux recyclés livrés');
    if (detail.length) h += '<ul class="estim-recyclage__detail">' + detail.map(function (d) { return '<li>' + d + '</li>'; }).join('') + '</ul>';
    if (c.potentiel) {
      h += '<div class="estim-recyclage__appel"><p>Le concassage sur site transforme ces gravats en granulats réutilisables et évite les rotations de camions</p>' +
        '<button type="button" class="bouton bouton--petit" data-ajouter-concassage>' + icone('plus') + 'Ajouter le concassage</button></div>';
    }
    h += '<p class="estim-note">Environ 1' + NBSP + 'kg de CO₂ par kilomètre de semi chargé, retours à vide non comptés</p>';
    return h;
  }

  function rendreResultat(r) {
    resultatVide.hidden = !r.vide;
    blocResultat.hidden = r.vide;
    if (r.vide) return;
    q('[data-repartition]').innerHTML = rendreRepartition(r);
    q('[data-detail]').innerHTML = rendreDetail(r);
    q('[data-planning]').innerHTML = rendrePlanning(r);
    q('[data-engins]').innerHTML = r.engins.length ? r.engins.map(function (n) { return '<li class="pastille pastille--contour">' + esc(n) + '</li>'; }).join('') : '<li class="estim-note">Aucun engin lourd</li>';
    q('[data-recyclage]').innerHTML = rendreRecyclage(r);
    q('[data-demarches]').innerHTML = r.demarches.length ? r.demarches.map(function (d) {
      return '<li class="estim-demarche' + (d.alerte ? ' estim-demarche--alerte' : '') + '">' + icone(d.icone) + '<div><strong>' + d.titre + '</strong><p>' + d.texte + '</p></div></li>';
    }).join('') : '<li class="estim-note">Aucune démarche particulière pour ces postes</li>';
  }

  function rendre() {
    resultat = calculer(etat);
    rendreTotal(resultat);
    rendreCartes(resultat);
    rendreSources();
    rendreLieu(resultat);
    rendreResultat(resultat);
    if (carte && carte.actions) carte.actions({ demolir: etat.travaux.demolition.actif, desamianter: etat.travaux.desamiantage.actif });
    memoriser();
    window.GCMEstimateur.resultat = resultat;
  }

  /* Le lien suit l'état, sans entrée d'historique, une fois que le visiteur a modifié quelque chose */
  var minuterieLien = null;
  function memoriser() {
    if (!modifie || capture) return;
    clearTimeout(minuterieLien);
    minuterieLien = setTimeout(function () {
      try { history.replaceState(null, '', location.pathname + location.search + '#e=' + encoder(etat)); } catch (e) {}
    }, 450);
  }

  /* Champs : lecture, écriture, sources */
  function formatChamp(v) {
    if (v == null || v === '') return '';
    var r = Math.round(Number(v) * 100) / 100;
    return nb(r, r % 1 ? (Math.round(r * 10) === r * 10 ? 1 : 2) : 0);
  }
  function lireNombre(input) {
    var t = String(input.value).replace(/\s| /g, '').replace(',', '.');
    if (t === '') return null;
    var v = Number(t);
    return isFinite(v) ? v : NaN;
  }
  function borner(cle, v) {
    var b = BORNES[cle];
    return b ? Math.min(b[1], Math.max(b[0], v)) : v;
  }
  function ecrireChamps() {
    qa('[data-champ]').forEach(function (input) {
      var cle = input.getAttribute('data-champ');
      var morceaux = cle.split('.');
      var v = morceaux[0] === 'lieu' ? (morceaux[1] === 'public' ? etat.public : null) : etat.travaux[morceaux[0]][morceaux[1]];
      if (morceaux[0] === 'lieu' && morceaux[1] === 'distance') return;
      if (input.type === 'checkbox') input.checked = !!v;
      else if (input.type === 'radio') input.checked = String(input.value) === String(v);
      else if (input.tagName === 'SELECT') input.value = String(v);
      else input.value = formatChamp(v);
      input.removeAttribute('aria-invalid');
    });
    qa('[data-actif]').forEach(function (c) { c.checked = !!etat.travaux[c.getAttribute('data-actif')].actif; });
  }
  function poser(cle, valeur, source) {
    var m = cle.split('.');
    etat.travaux[m[0]][m[1]] = valeur;
    if (source) etat.sources[cle] = source; else delete etat.sources[cle];
  }

  /* Le plancher suit les niveaux tant qu'il vient de la carte, la surface à désamianter suit le matériau */
  function suivreCarte(cle) {
    var b = etat.lieu && etat.lieu.batiment;
    if (!b) return;
    var T = etat.travaux;
    if (cle === 'demolition.niveaux' && etat.sources['demolition.surface'] === 'carte') {
      T.demolition.surface = Math.round(b.emprise * Math.max(1, T.demolition.niveaux));
      var c = q('[data-champ="demolition.surface"]');
      if (c) c.value = formatChamp(T.demolition.surface);
    }
    if ((cle === 'desamiantage.materiau' || cle === 'demolition.niveaux') && etat.sources['desamiantage.surface'] === 'carte') {
      T.desamiantage.surface = T.desamiantage.materiau === 'toiture' ? b.emprise : Math.round(b.emprise * Math.max(1, T.demolition.niveaux));
      var d = q('[data-champ="desamiantage.surface"]');
      if (d) d.value = formatChamp(T.desamiantage.surface);
    }
  }

  function surSaisie(e) {
    var input = e.target;
    if (input.hasAttribute('data-actif')) {
      var id = input.getAttribute('data-actif');
      etat.travaux[id].actif = input.checked;
      modifie = true;
      rendre();
      return;
    }
    var cle = input.getAttribute('data-champ');
    if (!cle) return;
    var m = cle.split('.');
    var valeur;
    if (input.type === 'checkbox') valeur = input.checked;
    else if (input.type === 'radio') { if (!input.checked) return; valeur = input.value; }
    else if (input.tagName === 'SELECT') valeur = input.value;
    else {
      var n = lireNombre(input);
      if (m[0] === 'lieu' && m[1] === 'distance') {
        if (n === null) { etat.distance = null; input.removeAttribute('aria-invalid'); modifie = true; rendre(); return; }
        if (isNaN(n)) { input.setAttribute('aria-invalid', 'true'); return; }
        etat.distance = borner(cle, n);
        input.removeAttribute('aria-invalid');
        modifie = true;
        rendre();
        return;
      }
      if (n === null || isNaN(n)) { input.setAttribute('aria-invalid', 'true'); return; }
      input.removeAttribute('aria-invalid');
      valeur = borner(cle, n);
      if (input.hasAttribute('data-entier')) valeur = Math.round(valeur);
    }
    if (m[0] === 'lieu') {
      if (m[1] === 'public') etat.public = !!valeur;
    } else {
      poser(cle, valeur, null);
      if (cle === 'concassage.tonnage') { etat.travaux.concassage.auto = false; var a = q('[data-champ="concassage.auto"]'); if (a) a.checked = false; }
      if (cle === 'concassage.auto' && valeur) { var t = q('[data-champ="concassage.tonnage"]'); if (t) t.blur(); }
      suivreCarte(cle);
    }
    modifie = true;
    rendre();
  }
  function surSortie(e) {
    var input = e.target;
    var cle = input.getAttribute && input.getAttribute('data-champ');
    if (!cle || input.type === 'checkbox' || input.type === 'radio' || input.tagName === 'SELECT') return;
    var m = cle.split('.');
    if (m[0] === 'lieu') { rendreLieu(resultat); return; }
    input.value = formatChamp(etat.travaux[m[0]][m[1]]);
    input.removeAttribute('aria-invalid');
  }

  /* Pas à pas pour les niveaux et les jours */
  function surPas(bouton) {
    var input = doc.getElementById(bouton.getAttribute('aria-controls'));
    if (!input) return;
    var cle = input.getAttribute('data-champ');
    var m = cle.split('.');
    var v = borner(cle, Math.round(etat.travaux[m[0]][m[1]] + Number(bouton.getAttribute('data-pas'))));
    input.value = String(v);
    poser(cle, v, null);
    suivreCarte(cle);
    modifie = true;
    rendre();
  }

  /* 5. Liaison avec la carte */

  function deduireStructure(b) {
    var murs = String(b.murs || '');
    if (murs.indexOf('3') >= 0) return 'beton';
    if (/[12456]/.test(murs)) return 'maconnerie';
    var niveaux = b.etages || (b.hauteur ? Math.round(b.hauteur / 3) : 1);
    if (niveaux >= 5) return 'beton';
    var activite = /industriel|agricole|commercial|annexe/i.test([b.usage, b.usage2, b.nature].join(' '));
    if (activite && niveaux <= 1) return 'metallique';
    return 'maconnerie';
  }
  function preremplirBatiment(b) {
    var niveaux = b.etages || (b.hauteur ? Math.max(1, Math.round(b.hauteur / 3)) : 1);
    var plancher = Math.round(b.emprise * niveaux);
    poser('demolition.surface', plancher, 'carte');
    poser('demolition.niveaux', Math.min(40, niveaux), 'carte');
    poser('demolition.structure', deduireStructure(b), 'carte');
    poser('desamiantage.surface', etat.travaux.desamiantage.materiau === 'toiture' ? b.emprise : plancher, 'carte');
    ecrireChamps();
  }
  function copieLieu(l) {
    return {
      point: l.point, libelle: l.libelle, commune: l.commune, ville: l.ville, precision: l.precision,
      parcelle: sansGeometrie(l.parcelle), batiment: sansGeometrie(l.batiment),
      trajet: l.trajet ? { km: l.trajet.km, min: l.trajet.min, estime: !!l.trajet.estime } : null,
      etat: copie(l.etat || {})
    };
  }
  var rappels = {
    onLieu: function (l, quoi) {
      if (quoi === 'nouveau') etat.distance = null;
      etat.lieu = copieLieu(l);
      if (quoi === 'batiment' && l.batiment) preremplirBatiment(l.batiment);
      modifie = true;
      rendre();
    },
    onDessin: function (d, type) {
      etat.dessins = d;
      if (type === 'surface') {
        if (d.surface) { poser('terrassement.surface', d.surface.valeur, 'carte'); poser('voirie.surface', d.surface.valeur, 'carte'); }
        else { delete etat.sources['terrassement.surface']; delete etat.sources['voirie.surface']; }
      }
      if (type === 'longueur') {
        if (d.longueur) poser('reseaux.longueur', d.longueur.valeur, 'carte');
        else delete etat.sources['reseaux.longueur'];
      }
      ecrireChamps();
      modifie = true;
      rendre();
    },
    onAction: function (a) { agir(a); }
  };
  function agir(a) {
    var id = a === 'demolir' ? 'demolition' : a === 'desamianter' ? 'desamiantage' : null;
    if (!id) return;
    etat.travaux[id].actif = !etat.travaux[id].actif;
    ecrireChamps();
    modifie = true;
    rendre();
    var c = q('[data-travail="' + id + '"]');
    if (c && etat.travaux[id].actif) {
      var b = c.getBoundingClientRect();
      if (b.top < 0 || b.bottom > window.innerHeight) c.scrollIntoView({ behavior: calme() ? 'auto' : 'smooth', block: 'center' });
    }
  }

  /* 6. Partage, impression et demande de devis */

  var annonceActions = q('[data-actions-annonce]');
  function copier(texte) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(texte);
    return new Promise(function (ok, ko) {
      var t = doc.createElement('textarea');
      t.value = texte;
      t.setAttribute('readonly', '');
      t.style.position = 'fixed';
      t.style.opacity = '0';
      corps.appendChild(t);
      t.select();
      var r = false;
      try { r = doc.execCommand('copy'); } catch (e) {}
      t.remove();
      if (r) ok(); else ko();
    });
  }
  function confirmer(bouton, texte) {
    var avant = bouton.innerHTML;
    bouton.innerHTML = icone('coche') + texte;
    bouton.classList.add('est-confirme');
    if (annonceActions) annonceActions.textContent = texte;
    setTimeout(function () { bouton.innerHTML = avant; bouton.classList.remove('est-confirme'); }, 2400);
  }

  /* Récapitulatif en texte, pour le courriel et le presse papiers */
  function recapitulatif(r) {
    var l = etat.lieu;
    var sans = function (t) { return String(t).replace(/<[^>]+>/g, '').replace(/ /g, ' '); };
    var lignes = ['ESTIMATION INDICATIVE HORS TAXES', ''];
    if (l && l.point) {
      lignes.push('Lieu : ' + sans(l.libelle || 'Point choisi sur la carte') + (l.commune ? ', ' + sans(l.commune) : ''));
      if (l.parcelle) lignes.push('Parcelle : section ' + l.parcelle.section + ' numéro ' + (GC ? GC.numeroParcelle(l.parcelle.numero) : l.parcelle.numero) + (l.parcelle.contenance ? ', ' + sans(nb(l.parcelle.contenance)) + ' m²' : ''));
      if (l.batiment) lignes.push('Bâtiment : ' + sans(nb(l.batiment.emprise)) + ' m² d’emprise' + (l.batiment.hauteur ? ', ' + sans(decimal(l.batiment.hauteur, 1)) + ' m de haut' : '') + (l.batiment.annee ? ', construit en ' + l.batiment.annee : ''));
      lignes.push('Coordonnées : ' + l.point[1].toFixed(6) + ' N, ' + l.point[0].toFixed(6) + ' E');
    }
    if (r.distance) lignes.push('Distance depuis Bouxwiller : ' + sans(km(r.distance.km)));
    lignes.push('');
    r.postes.forEach(function (p) { lignes.push(p.nom + ' : ' + sans(fourchette(p.min, p.max))); lignes.push('   ' + sans(p.quantite)); });
    if (r.installation) lignes.push('Installation de chantier : ' + sans(fourchette(r.installation.min, r.installation.max)));
    lignes.push('Transport et éloignement : ' + (r.transport.connu ? sans(r.transport.max > 0 ? fourchette(r.transport.min, r.transport.max) : 'compris') : 'selon le lieu'));
    lignes.push('');
    lignes.push('TOTAL ESTIMÉ : ' + sans(fourchette(r.total.min, r.total.max)) + ' HT');
    if (r.jours[1]) lignes.push('Durée : ' + sans(texteDuree(r.jours)));
    if (r.recyclage.tonnes > 0) lignes.push('Matériaux recyclés ou recyclables : ' + sans(nb(tonnes(r.recyclage.tonnes))) + ' t');
    if (r.demarches.length) lignes.push('Démarches : ' + r.demarches.map(function (d) { return d.titre; }).join(', '));
    lignes.push('');
    lignes.push('Grille de démonstration à valider par GCM, estimation indicative à confirmer par un chargé d’affaires après visite');
    return lignes.join('\n');
  }

  /* Feuille d'impression */
  var feuille = doc.querySelector('[data-impression]');
  function dateDuJour() {
    try { return new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return ''; }
  }
  function preparerImpression() {
    if (!feuille || !resultat) return;
    var r = resultat, l = etat.lieu;
    var image = carte && carte.instantane ? carte.instantane() : null;
    var h = '<header class="estim-impression__tete"><svg class="estim-impression__logo" viewBox="0 0 253.65 100" aria-hidden="true"><use href="#logo-gcm"/></svg>' +
      '<div><p class="estim-impression__surtitre">Groupe GCM, estimation de chantier</p><h2 class="estim-impression__titre">' + (r.vide ? 'Aucun travail choisi' : fourchette(r.total.min, r.total.max) + ' <span>HT</span>') + '</h2>' +
      '<p class="estim-impression__date">Établie le ' + dateDuJour() + (r.jours[1] ? ', durée estimée ' + texteDuree(r.jours) : '') + '</p></div></header>';
    h += '<div class="estim-impression__lieu">';
    if (image) h += '<img src="' + image + '" alt="Vue aérienne du chantier">';
    h += '<dl>';
    if (l && l.point) {
      h += ligne('Lieu', esc(l.libelle || 'Point choisi sur la carte') + (l.commune ? '<br>' + esc(l.commune) : ''));
      if (l.parcelle) h += ligne('Parcelle', 'Section ' + esc(l.parcelle.section) + ', n°' + NBSP + esc(GC ? GC.numeroParcelle(l.parcelle.numero) : l.parcelle.numero) + (l.parcelle.contenance ? ', ' + nb(l.parcelle.contenance) + NBSP + 'm²' : ''));
      if (l.batiment) h += ligne('Bâtiment', nb(l.batiment.emprise) + NBSP + 'm² d’emprise' + (l.batiment.hauteur ? ', ' + decimal(l.batiment.hauteur, 1) + NBSP + 'm de haut' : '') + (l.batiment.annee ? ', ' + l.batiment.annee : ''));
    } else h += ligne('Lieu', 'Non précisé');
    if (r.distance) h += ligne('Distance', km(r.distance.km).replace(/^m/, 'M') + ' depuis Bouxwiller' + (r.transport.zone != null ? ', secteur ' + nomZone(r.transport.zone).toLowerCase() : ''));
    h += '</dl></div>';
    if (!r.vide) {
      h += '<h3>Détail par poste</h3>' + rendreDetail(r);
      h += '<div class="estim-impression__duo"><div><h3>Planning</h3><ul>' + r.planning.map(function (t) { return '<li>' + t.nom + ' : ' + texteDuree(t.jours) + '</li>'; }).join('') + '</ul></div>';
      h += '<div><h3>Démarches à prévoir</h3><ul>' + (r.demarches.length ? r.demarches.map(function (d) { return '<li><strong>' + d.titre + '</strong> : ' + d.texte + '</li>'; }).join('') : '<li>Aucune démarche particulière</li>') + '</ul></div></div>';
      if (r.recyclage.tonnes > 0) {
        h += '<h3>Recyclage</h3><p>' + nb(tonnes(r.recyclage.tonnes)) + NBSP + 't recyclées ou recyclables' +
          (r.recyclage.actif ? ', ' + r.recyclage.rotations + NBSP + 'rotations de camions évitées par le concassage sur place, environ ' + decimal(r.recyclage.co2, 1) + NBSP + 't de CO₂ en moins (ordre de grandeur)' : '') + '</p>';
      }
    }
    h += '<footer class="estim-impression__pied"><p><strong>Grille de démonstration à valider par GCM</strong></p><p>Estimation indicative hors taxes, établie à partir des données publiques de l’IGN : un chargé d’affaires confirme le prix après une visite du chantier</p>' +
      '<p>Groupe GCM, Route d’Obermodern, 67330 Bouxwiller, 03' + NBSP + '88' + NBSP + '70' + NBSP + '71' + NBSP + '64, gcmtp@gcmtp.fr</p></footer>';
    feuille.innerHTML = h;
  }
  window.addEventListener('beforeprint', preparerImpression);

  /* Demande de devis : un courriel prérempli, rien n'est envoyé par la page */
  var devis = doc.getElementById('devis');
  var formDevis = devis && devis.querySelector('[data-devis]');
  var okDevis = null;
  function ouvrirDevis() {
    if (!devis) return;
    if (okDevis && okDevis.parentNode) okDevis.replaceWith(formDevis);
    var resume = devis.querySelector('[data-devis-resume]');
    if (resume && resultat) resume.innerHTML = resultat.vide ? 'Aucun travail choisi pour l’instant, décrivez votre projet dans le message' :
      '<strong class="nombre">' + fourchette(resultat.total.min, resultat.total.max) + ' HT</strong> pour ' + resultat.postes.map(function (p) { return p.nom.toLowerCase(); }).join(', ');
    if (G().ouvrir) G().ouvrir(devis); else devis.setAttribute('data-ouvert', '');
  }
  function fermerDevis() { if (G().fermer) G().fermer(devis); else devis.removeAttribute('data-ouvert'); }
  if (devis) {
    devis.addEventListener('click', function (e) { if (e.target === devis || e.target.closest('[data-fermer]')) fermerDevis(); });
  }
  if (formDevis) {
    formDevis.addEventListener('submit', function (e) {
      e.preventDefault();
      var f = formDevis.elements;
      var erreur = formDevis.querySelector('[data-devis-erreur]');
      var nom = f.nom.value.trim(), tel = f.telephone.value.trim(), courriel = f.courriel.value.trim();
      var probleme = !nom ? 'Indiquez votre nom' : !tel && !courriel ? 'Indiquez un téléphone ou un courriel pour être rappelé' :
        courriel && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(courriel) ? 'Vérifiez l’adresse de courriel' : '';
      f.nom.setAttribute('aria-invalid', String(!nom));
      f.telephone.setAttribute('aria-invalid', String(!tel && !courriel));
      f.courriel.setAttribute('aria-invalid', String((!tel && !courriel) || (!!courriel && probleme === 'Vérifiez l’adresse de courriel')));
      if (probleme) {
        erreur.textContent = probleme;
        erreur.hidden = false;
        (!nom ? f.nom : !tel && !courriel ? f.telephone : f.courriel).focus();
        return;
      }
      erreur.hidden = true;
      var r = resultat;
      var sujet = 'Demande de devis' + (r && !r.vide ? ', ' + r.postes.map(function (p) { return p.nom.toLowerCase(); }).join(', ') : '') + (etat.lieu && etat.lieu.ville ? ', ' + etat.lieu.ville : '');
      var corpsMail = ['Bonjour,', '', 'Je souhaite un devis pour le chantier décrit ci dessous', ''];
      corpsMail.push('Nom : ' + nom);
      if (f.societe.value.trim()) corpsMail.push('Société : ' + f.societe.value.trim());
      if (tel) corpsMail.push('Téléphone : ' + tel);
      if (courriel) corpsMail.push('Courriel : ' + courriel);
      corpsMail.push('Échéance : ' + f.echeance.options[f.echeance.selectedIndex].text);
      if (f.message.value.trim()) { corpsMail.push(''); corpsMail.push(f.message.value.trim()); }
      corpsMail.push('');
      corpsMail.push(r ? recapitulatif(r) : '');
      var lien = lienPartage();
      var texte = corpsMail.join('\n');
      var adresse = 'mailto:gcmtp@gcmtp.fr?subject=' + encodeURIComponent(sujet) + '&body=';
      var avecLien = texte + '\n\nEstimation en ligne : ' + lien;
      var mail = adresse + encodeURIComponent(adresse.length + encodeURIComponent(avecLien).length < 1900 ? avecLien : texte);
      window.location.href = mail;
      okDevis = okDevis || (function () {
        var d = doc.createElement('div');
        d.className = 'estim-devis__ok';
        d.innerHTML = '<span class="estim-devis__coche">' + icone('coche') + '</span><p class="titre-m">Votre courriel est prêt</p>' +
          '<p>Votre messagerie s’ouvre avec la demande et le récapitulatif adressés à gcmtp@gcmtp.fr, il ne reste qu’à l’envoyer</p>' +
          '<p>Rien ne s’ouvre ? Copiez le récapitulatif et écrivez à <a class="lien" href="mailto:gcmtp@gcmtp.fr">gcmtp@gcmtp.fr</a> ou appelez le <a class="lien" href="tel:+33388707164">03' + NBSP + '88' + NBSP + '70' + NBSP + '71' + NBSP + '64</a></p>' +
          '<div class="boutons"><button type="button" class="bouton bouton--contour" data-devis-copier>' + icone('lien') + 'Copier le récapitulatif</button><button type="button" class="bouton" data-fermer>Fermer</button></div>';
        d.addEventListener('click', function (ev) {
          var b = ev.target.closest('[data-devis-copier]');
          if (!b) return;
          copier(d.__texte || '').then(function () { confirmer(b, 'Récapitulatif copié'); }, function () { confirmer(b, 'Copie impossible, sélectionnez le texte'); });
        });
        return d;
      })();
      okDevis.__texte = 'Objet : ' + sujet + '\n\n' + avecLien;
      formDevis.replaceWith(okDevis);
      var bf = okDevis.querySelector('.bouton:not(.bouton--contour)');
      if (bf) bf.focus();
    });
  }

  /* Événements */
  racine.addEventListener('input', function (e) { if (e.target.matches('input[type="text"], input[inputmode], textarea')) surSaisie(e); });
  racine.addEventListener('change', function (e) { if (!e.target.matches('input[type="text"], input[inputmode], textarea')) surSaisie(e); });
  racine.addEventListener('focusout', surSortie);
  racine.addEventListener('keydown', function (e) {
    var input = e.target;
    if (!input.matches || !input.matches('[data-champ][inputmode]') || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    var cle = input.getAttribute('data-champ');
    var m = cle.split('.');
    if (m[0] === 'lieu') return;
    e.preventDefault();
    var pas = Number(input.getAttribute('data-pas-clavier') || 1) * (e.shiftKey ? 10 : 1) * (e.key === 'ArrowUp' ? 1 : -1);
    var v = borner(cle, Math.round((etat.travaux[m[0]][m[1]] + pas) * 100) / 100);
    poser(cle, v, null);
    input.value = formatChamp(v);
    if (cle === 'concassage.tonnage') etat.travaux.concassage.auto = false;
    suivreCarte(cle);
    modifie = true;
    rendre();
  });
  racine.addEventListener('click', function (e) {
    var b = e.target.closest('button, a');
    if (!b) return;
    if (b.hasAttribute('data-pas')) return surPas(b);
    if (b.hasAttribute('data-lieu-action')) return agir(b.getAttribute('data-lieu-action'));
    if (b.hasAttribute('data-lieu-effacer')) {
      etat.lieu = null;
      etat.distance = null;
      if (carte) carte.effacerLieu();
      modifie = true;
      return rendre();
    }
    if (b.hasAttribute('data-trace-effacer')) { if (carte) carte.effacerDessin(b.getAttribute('data-trace-effacer')); return; }
    if (b.hasAttribute('data-tracer')) { if (carte) carte.tracer(b.getAttribute('data-tracer')); return; }
    if (b.hasAttribute('data-aller-recherche')) {
      var s = doc.querySelector('[data-carte-saisie]');
      if (s) {
        s.scrollIntoView({ behavior: calme() ? 'auto' : 'smooth', block: 'center' });
        setTimeout(function () { s.focus(); }, calme() ? 0 : 350);
      }
      return;
    }
    if (b.hasAttribute('data-ajouter-concassage')) {
      etat.travaux.concassage.actif = true;
      etat.travaux.concassage.auto = true;
      ecrireChamps();
      modifie = true;
      rendre();
      var caseConcassage = q('[data-actif="concassage"]');
      if (caseConcassage) caseConcassage.focus({ preventScroll: true });
      if (annonceActions) annonceActions.textContent = 'Concassage sur site ajouté à l’estimation';
      return;
    }
    if (b.hasAttribute('data-devis-ouvrir')) return ouvrirDevis();
    if (b.hasAttribute('data-imprimer')) { preparerImpression(); window.print(); return; }
    if (b.hasAttribute('data-copier')) {
      var lien = lienPartage();
      var tactile = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
      if (tactile && navigator.share) {
        navigator.share({ title: 'Estimation de chantier, Groupe GCM', url: lien }).catch(function () {});
        return;
      }
      copier(lien).then(function () { confirmer(b, 'Lien copié'); }, function () { confirmer(b, 'Copie impossible'); });
    }
  });

  /* Les ancres de la page défilent sans effacer l'état gardé dans le hash */
  doc.addEventListener('click', function (e) {
    var a = e.target.closest('a[href^="#"]');
    if (!a || a.getAttribute('href').length < 2 || a.closest('.entete') || a.classList.contains('evitement')) return;
    var cible = doc.getElementById(a.getAttribute('href').slice(1));
    if (!cible) return;
    e.preventDefault();
    cible.scrollIntoView({ behavior: calme() ? 'auto' : 'smooth', block: 'start' });
    if (!cible.hasAttribute('tabindex')) cible.setAttribute('tabindex', '-1');
    setTimeout(function () { cible.focus({ preventScroll: true }); }, calme() ? 0 : 400);
  });
  window.addEventListener('hashchange', function () {
    var h = location.hash.match(/^#e=([A-Za-z0-9~_]+)/);
    if (!h || h[1] === encoder(etat)) return;
    try {
      var e = decoder(h[1]);
      if (!e) return;
      etat = e;
      ecrireChamps();
      if (carte) carte.restaurer(etat.lieu, etat.dessins);
      rendre();
    } catch (err) {}
  });

  /* Barre basse sur mobile : visible quand le total et le résultat sont hors de l'écran */
  if (barre && 'IntersectionObserver' in window) {
    var visibles = new Set();
    var obs = new IntersectionObserver(function (entrees) {
      entrees.forEach(function (en) { if (en.isIntersecting) visibles.add(en.target); else visibles.delete(en.target); });
      barre.classList.toggle('est-cachee', visibles.size > 0);
    }, { threshold: 0.15 });
    [total.bloc, q('#resultat'), q('.estimateur__carte'), doc.querySelector('.pied')].forEach(function (c) { if (c) obs.observe(c); });
  }

  /* Prix indicatifs affichés dans les options, tirés de la grille */
  function afficherGrille() {
    qa('[data-prix]').forEach(function (el) {
      var v = lire(grille, el.getAttribute('data-prix'));
      if (v && v.length === 2) el.textContent = nb(v[0]) + NBSP + 'à' + NBSP + nb(v[1]) + NBSP + el.getAttribute('data-unite');
    });
    qa('[data-taux]').forEach(function (el) {
      var v = lire(grille, el.getAttribute('data-taux'));
      if (typeof v === 'number') el.textContent = Math.round(v * 100) + NBSP + '%';
    });
    qa('[data-valeur]').forEach(function (el) {
      var v = lire(grille, el.getAttribute('data-valeur'));
      if (v != null) el.textContent = decimal(v, 2);
    });
  }

  function demarrer(g) {
    grille = g;
    var depart = etatInitial();
    etat = depart.etat;
    afficherGrille();
    ecrireChamps();
    var blocCarte = doc.querySelector('[data-carte]');
    if (GC && blocCarte) {
      carte = GC.creer(blocCarte, rappels);
      if (depart.origine === 'exemple') {
        var x = depart.geometries;
        carte.restaurer({
          point: x.lieu.point, libelle: x.lieu.libelle, commune: x.lieu.commune, precision: 'exemple',
          parcelle: x.parcelle, batiment: x.batiment, trajet: x.trajet
        }, null);
      } else if (etat.lieu || etat.dessins.surface || etat.dessins.longueur) {
        carte.restaurer(etat.lieu, etat.dessins);
      }
    }
    racine.classList.add('est-pret');
    rendre();
  }

  window.GCMEstimateur = { calculer: function (e) { return calculer(e || etat); }, etat: function () { return etat; }, encoder: function () { return encoder(etat); }, resultat: null };

  fetch(new URL('../data/grille-estimation.json', base).href)
    .then(function (r) { if (!r.ok) throw new Error('grille'); return r.json(); })
    .then(demarrer)
    .catch(function () {
      var m = q('[data-total-vide]');
      if (m) { m.hidden = false; m.textContent = 'La grille de prix ne s’est pas chargée, rechargez la page'; }
    });
})();
