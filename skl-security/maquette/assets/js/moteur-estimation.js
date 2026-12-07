/* ==========================================================================
   SKL Security — moteur de l'estimateur de devis
   Maquette de refonte — conception : Levan Olhesashvili

   API publique (window.SKLMoteur) :
     - calculer(config)          → estimation détaillée (équipe, heures, lignes, fourchette HT/TTC, notes)
     - estimationRapide(params)  → { total, libelle, htMin, htMax } pour l'aperçu de l'accueil
     - EVENEMENTS, CONFIG        → référentiels (libellés, horaires types, ratios, taux)
     - joursFeries(annee)        → liste des jours fériés français (dates ISO)

   Toutes les valeurs tarifaires sont regroupées dans CONFIG : SKL Security peut
   les ajuster sans toucher à la logique. Estimations indicatives, non contractuelles.
   ========================================================================== */
(function (global) {
  'use strict';

  /* ------------------------------------------------------------------
     1. Référentiel tarifaire (€ HT / heure) — à valider par SKL Security
     ------------------------------------------------------------------ */
  var CONFIG = {
    tva: 0.20,
    taux: {
      agent:        { bas: 24, typ: 27, haut: 31, libelle: 'Agent de sécurité événementielle' },
      chefEquipe:   { bas: 28, typ: 31, haut: 36, libelle: 'Chef d’équipe' },
      coordinateur: { bas: 33, typ: 37, haut: 44, libelle: 'Responsable de dispositif' },
      vip:          { bas: 42, typ: 50, haut: 65, libelle: 'Agent d’accompagnement VIP' },
      rondier:      { bas: 24, typ: 27, haut: 31, libelle: 'Agent de surveillance' }
    },
    supplementBilingue: { bas: 2, typ: 3, haut: 4 },          // € HT / h par agent bilingue
    majorations: {                                              // cumulatives, en part du taux horaire
      nuit: 0.10,            // heures entre debutNuit et finNuit
      dimanche: 0.10,
      ferie: 0.50,
      premierMai: 1.00,
      urgence: 0.15          // demande à moins de DELAI_URGENCE_H heures du début
    },
    debutNuit: 21,           // 21 h → 6 h
    finNuit: 6,
    delaiUrgenceHeures: 72,
    minimumHeuresVacation: 4,
    miseEnPlaceHeures: 0.5,  // briefing et prise de poste avant l'ouverture
    deplacement: {           // forfait par agent et par jour d'intervention
      lyon:   { libelle: 'Lyon & Métropole',              parAgentJour: { bas: 0,  typ: 0,  haut: 0 },   hebergement: false },
      rhone:  { libelle: 'Rhône (hors Métropole)',        parAgentJour: { bas: 10, typ: 15, haut: 20 },  hebergement: false },
      aura:   { libelle: 'Auvergne-Rhône-Alpes',          parAgentJour: { bas: 25, typ: 35, haut: 45 },  hebergement: false },
      france: { libelle: 'Reste de la France',            parAgentJour: { bas: 55, typ: 75, haut: 95 },  hebergement: true }
    },
    hebergementParNuit: { bas: 85, typ: 105, haut: 130 },    // € HT par agent et par nuit (hors région)
    encadrement: {
      chefEquipeDes: 5,        // un chef d'équipe à partir de 5 agents…
      agentsParChef: 10,       // … puis un par tranche de 10 agents
      coordinateurDes: 30      // un responsable de dispositif à partir de 30 agents
    },
    minimumAgents: 2           // binôme minimum sur tout événement recevant du public
  };

  /* ------------------------------------------------------------------
     2. Types d'événements : ratios et horaires types
     ratio = nombre de personnes surveillées par agent (hors postes d'accès)
     ------------------------------------------------------------------ */
  var EVENEMENTS = {
    'soiree-entreprise': { libelle: 'Soirée d’entreprise / séminaire', public: 'invitation', ratio: 150, ratioAlcool: 120, debut: '19:00', fin: '01:00', invites: 150, alcool: true },
    'inauguration':      { libelle: 'Inauguration / lancement',        public: 'invitation', ratio: 150, ratioAlcool: 125, debut: '18:00', fin: '22:00', invites: 120, alcool: true },
    'salon-congres':     { libelle: 'Salon professionnel / congrès',   public: 'professionnel', simultane: 0.5, ratio: 250, ratioAlcool: 200, debut: '08:00', fin: '19:00', invites: 1500, alcool: false },
    'sport-culture':     { libelle: 'Concert, spectacle, sport',       public: 'grand-public', ratio: 100, ratioAlcool: 80, debut: '18:00', fin: '23:30', invites: 1000, alcool: true },
    'soiree-etudiante':  { libelle: 'Soirée étudiante',                public: 'festif', ratio: 75, ratioAlcool: 60, debut: '22:00', fin: '04:00', invites: 400, alcool: true },
    'soiree-privee':     { libelle: 'Soirée privée / gala',            public: 'invitation', ratio: 120, ratioAlcool: 100, debut: '19:00', fin: '02:00', invites: 100, alcool: true },
    'vip':               { libelle: 'Accompagnement VIP',              public: 'invitation', ratio: 0, ratioAlcool: 0, debut: '10:00', fin: '20:00', invites: 0, alcool: false, vip: 1 },
    'surveillance-site': { libelle: 'Surveillance de lieu / de biens', public: 'aucun', ratio: 0, ratioAlcool: 0, debut: '19:00', fin: '07:00', invites: 0, alcool: false }
  };

  var PROFILS_PUBLIC = {
    'invitation':    { libelle: 'Invités sur liste', facteur: 1 },
    'professionnel': { libelle: 'Public professionnel', facteur: 1 },
    'grand-public':  { libelle: 'Grand public', facteur: 1.2 },
    'festif':        { libelle: 'Public festif', facteur: 1.35 },
    'aucun':         { libelle: 'Sans public', facteur: 1 }
  };

  /* ------------------------------------------------------------------
     3. Calendrier : jours fériés français (dont Pâques, Ascension, Pentecôte)
     ------------------------------------------------------------------ */
  function paques(annee) { // algorithme de Meeus / Jones / Butcher
    var a = annee % 19, b = Math.floor(annee / 100), c = annee % 100,
        d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25),
        g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30,
        i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7,
        m = Math.floor((a + 11 * h + 22 * l) / 451),
        mois = Math.floor((h + l - 7 * m + 114) / 31), jour = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(Date.UTC(annee, mois - 1, jour));
  }
  function iso(d) { return d.toISOString().slice(0, 10); }
  function ajouterJours(d, n) { var r = new Date(d.getTime()); r.setUTCDate(r.getUTCDate() + n); return r; }
  var cacheFeries = {};
  function joursFeries(annee) {
    if (cacheFeries[annee]) return cacheFeries[annee];
    var p = paques(annee);
    var liste = [
      { date: annee + '-01-01', nom: 'Jour de l’an' },
      { date: iso(ajouterJours(p, 1)), nom: 'Lundi de Pâques' },
      { date: annee + '-05-01', nom: 'Fête du Travail' },
      { date: annee + '-05-08', nom: 'Victoire 1945' },
      { date: iso(ajouterJours(p, 39)), nom: 'Ascension' },
      { date: iso(ajouterJours(p, 50)), nom: 'Lundi de Pentecôte' },
      { date: annee + '-07-14', nom: 'Fête nationale' },
      { date: annee + '-08-15', nom: 'Assomption' },
      { date: annee + '-11-01', nom: 'Toussaint' },
      { date: annee + '-11-11', nom: 'Armistice 1918' },
      { date: annee + '-12-25', nom: 'Noël' }
    ];
    cacheFeries[annee] = liste;
    return liste;
  }
  function ferieDu(dateIso) {
    var annee = parseInt(dateIso.slice(0, 4), 10);
    var l = joursFeries(annee);
    for (var i = 0; i < l.length; i++) if (l[i].date === dateIso) return l[i];
    return null;
  }

  /* ------------------------------------------------------------------
     4. Outils
     ------------------------------------------------------------------ */
  function minutes(hhmm) {
    var m = /^(\d{1,2}):(\d{2})$/.exec(hhmm || '');
    return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : null;
  }
  function borne(n, min, max) { return Math.min(max, Math.max(min, n)); }
  function arrondi(n, pas) { pas = pas || 1; return Math.round(n / pas) * pas; }
  function dateLocaleIso(d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  /* Découpe une vacation (début → fin, éventuellement après minuit) en heures
     normales / nuit / dimanche / férié / 1er mai, au quart d'heure près. */
  function analyserVacation(dateIso, debut, fin) {
    var d0 = minutes(debut), d1 = minutes(fin);
    if (d0 === null || d1 === null) return null;
    var duree = d1 - d0; if (duree <= 0) duree += 24 * 60;
    var base = new Date(dateIso + 'T00:00:00Z');
    var res = { total: 0, nuit: 0, dimanche: 0, ferie: 0, premierMai: 0, jours: {} };
    for (var t = 0; t < duree; t += 15) {
      var abs = d0 + t;
      var jourDecal = Math.floor(abs / 1440), minuteJour = abs % 1440, heure = Math.floor(minuteJour / 60);
      var jour = ajouterJours(base, jourDecal), jIso = iso(jour);
      var q = 0.25;
      res.total += q;
      if (heure >= CONFIG.debutNuit || heure < CONFIG.finNuit) res.nuit += q;
      var f = ferieDu(jIso);
      if (jIso.slice(5) === '05-01') res.premierMai += q;
      else if (f) res.ferie += q;
      else if (jour.getUTCDay() === 0) res.dimanche += q;
      if (f) res.jours[jIso] = f.nom; else if (jour.getUTCDay() === 0) res.jours[jIso] = 'Dimanche';
    }
    return res;
  }

  /* ------------------------------------------------------------------
     5. Dimensionnement de l'équipe
     ------------------------------------------------------------------ */
  function dimensionner(c) {
    var ev = EVENEMENTS[c.evenement] || EVENEMENTS['soiree-entreprise'];
    var profil = PROFILS_PUBLIC[c.profilPublic || ev.public] || PROFILS_PUBLIC.invitation;
    var profilRef = PROFILS_PUBLIC[ev.public] || PROFILS_PUBLIC.invitation;
    var facteurProfil = profil.facteur / profilRef.facteur;
    var invites = Math.max(0, c.invites || 0);
    var simultanes = Math.ceil(invites * (ev.simultane || 1));
    var equipe = { agents: 0, chefsEquipe: 0, coordinateurs: 0, vip: 0, rondiers: 0, feminins: 0, bilingues: 0, raisons: [] };

    if (c.evenement === 'surveillance-site') {
      equipe.agents = Math.max(1, c.agentsSite || 1);
      equipe.raisons.push(equipe.agents + (equipe.agents > 1 ? ' agents' : ' agent') + ' de surveillance pour le site');
    } else if (invites > 0) {
      var ratio = c.alcool ? ev.ratioAlcool : ev.ratio;
      var surveillance = Math.ceil(simultanes * facteurProfil / ratio);
      if (c.lieu === 'exterieur') surveillance = Math.ceil(surveillance * 1.25);
      else if (c.lieu === 'mixte') surveillance = Math.ceil(surveillance * 1.15);
      var acces = borne(c.acces || 1, 1, 20);
      var parAcces = c.palpation ? 2 : 1;
      var postesAcces = acces * parAcces;
      var agents = Math.max(surveillance, postesAcces + (invites > 150 ? 1 : 0));
      equipe.raisons.push(postesAcces + (postesAcces > 1 ? ' postes' : ' poste') + ' au contrôle des accès (' + acces + (acces > 1 ? ' entrées' : ' entrée') + (c.palpation ? ', équipes mixtes pour les palpations' : '') + ')');
      if (c.missions && c.missions.accueil) {
        var acc = Math.max(1, Math.ceil(simultanes / 400));
        agents += acc; equipe.raisons.push(acc + ' agent' + (acc > 1 ? 's' : '') + ' dédié' + (acc > 1 ? 's' : '') + ' à l’accueil sécurisé et à l’orientation');
      }
      if (c.missions && c.missions.flux) {
        var fl = Math.max(1, Math.ceil(simultanes / 600));
        agents += fl; equipe.raisons.push(fl + ' agent' + (fl > 1 ? 's' : '') + ' pour la gestion des flux et des files');
      }
      if (c.missions && c.missions.biens) {
        agents += 1; equipe.raisons.push('1 agent pour la surveillance des biens et des espaces sensibles');
      }
      agents = Math.max(CONFIG.minimumAgents, agents);
      equipe.agents = agents;
      equipe.raisons.unshift('Ratio de surveillance adapté au public (' + profil.libelle.toLowerCase() + (c.alcool ? ', avec alcool' : '') + ')');
      if (c.palpation) equipe.feminins = Math.min(agents, Math.max(1, acces));
    }

    // Accompagnement VIP
    var nbVip = Math.max(0, c.vip || (c.evenement === 'vip' ? 1 : 0));
    if (nbVip > 0) {
      equipe.vip = nbVip * (c.vipNiveau === 'rapproche' ? 2 : 1);
      equipe.raisons.push(equipe.vip + ' agent' + (equipe.vip > 1 ? 's' : '') + ' d’accompagnement VIP pour ' + nbVip + (nbVip > 1 ? ' personnalités' : ' personnalité'));
    }

    // Encadrement
    var terrain = equipe.agents + equipe.vip;
    if (terrain >= CONFIG.encadrement.chefEquipeDes) {
      equipe.chefsEquipe = Math.max(1, Math.floor(terrain / CONFIG.encadrement.agentsParChef));
      equipe.raisons.push(equipe.chefsEquipe + ' chef' + (equipe.chefsEquipe > 1 ? 's' : '') + ' d’équipe pour coordonner le dispositif');
    }
    if (terrain >= CONFIG.encadrement.coordinateurDes) {
      equipe.coordinateurs = 1;
      equipe.raisons.push('1 responsable de dispositif, interlocuteur de l’organisateur');
    }

    // Surveillance de nuit (montage / démontage)
    if (c.nuitsSurveillance > 0) {
      equipe.rondiers = c.agentsNuit || 1;
      equipe.raisons.push(equipe.rondiers + ' agent' + (equipe.rondiers > 1 ? 's' : '') + ' de surveillance la nuit, ' + c.nuitsSurveillance + (c.nuitsSurveillance > 1 ? ' nuits' : ' nuit'));
    }

    equipe.bilingues = Math.min(equipe.agents + equipe.chefsEquipe + equipe.vip, Math.max(0, c.bilingues || 0));
    equipe.total = equipe.agents + equipe.chefsEquipe + equipe.coordinateurs + equipe.vip;
    return equipe;
  }

  /* ------------------------------------------------------------------
     6. Calcul complet
     ------------------------------------------------------------------ */
  function calculer(entree) {
    var c = normaliser(entree);
    var ev = EVENEMENTS[c.evenement];
    var equipe = dimensionner(c);
    var jours = borne(c.jours, 1, 14);

    // Heures par vacation (mise en place incluse, minimum facturable)
    var debutEffectif = decaler(c.debut, -CONFIG.miseEnPlaceHeures * 60);
    var heuresJour = [];
    var cumul = { total: 0, nuit: 0, dimanche: 0, ferie: 0, premierMai: 0, jours: {} };
    for (var j = 0; j < jours; j++) {
      var dIso = iso(ajouterJours(new Date(c.date + 'T00:00:00Z'), j));
      // la mise en place peut commencer la veille si l'événement débute peu après minuit
      var aDate = minutes(debutEffectif) > minutes(c.debut) ? iso(ajouterJours(new Date(dIso + 'T00:00:00Z'), -1)) : dIso;
      var a = analyserVacation(aDate, debutEffectif, c.fin);
      if (a.total < CONFIG.minimumHeuresVacation) a.total = CONFIG.minimumHeuresVacation;
      heuresJour.push({ date: dIso, analyse: a });
      ['total', 'nuit', 'dimanche', 'ferie', 'premierMai'].forEach(function (k) { cumul[k] += a[k]; });
      Object.keys(a.jours).forEach(function (k) { cumul.jours[k] = a.jours[k]; });
    }

    var lignes = [];
    var postes = [
      { cle: c.evenement === 'surveillance-site' ? 'rondier' : 'agent', nombre: equipe.agents },
      { cle: 'chefEquipe', nombre: equipe.chefsEquipe },
      { cle: 'coordinateur', nombre: equipe.coordinateurs },
      { cle: 'vip', nombre: equipe.vip }
    ];
    var somme = { bas: 0, typ: 0, haut: 0 };
    var heuresPersonnel = 0;
    postes.forEach(function (p) {
      if (!p.nombre) return;
      var t = CONFIG.taux[p.cle];
      var h = p.nombre * cumul.total;
      heuresPersonnel += h;
      var l = { libelle: t.libelle, quantite: p.nombre, heures: cumul.total, taux: t.typ, bas: h * t.bas, typ: h * t.typ, haut: h * t.haut, type: 'poste' };
      lignes.push(l);
      somme.bas += l.bas; somme.typ += l.typ; somme.haut += l.haut;
    });

    // Surveillance de nuit (forfait 12 h par nuit, 19 h → 7 h)
    if (equipe.rondiers) {
      var tr = CONFIG.taux.rondier;
      var hr = equipe.rondiers * c.nuitsSurveillance * 12;
      var nuitR = equipe.rondiers * c.nuitsSurveillance * 9; // 21 h → 6 h
      var lr = { libelle: tr.libelle + ' — nuits de montage / démontage', quantite: equipe.rondiers, heures: c.nuitsSurveillance * 12, taux: tr.typ,
        bas: hr * tr.bas + nuitR * tr.bas * CONFIG.majorations.nuit,
        typ: hr * tr.typ + nuitR * tr.typ * CONFIG.majorations.nuit,
        haut: hr * tr.haut + nuitR * tr.haut * CONFIG.majorations.nuit, type: 'poste', detail: c.nuitsSurveillance + ' nuit(s) de 12 h, majoration de nuit incluse' };
      lignes.push(lr);
      somme.bas += lr.bas; somme.typ += lr.typ; somme.haut += lr.haut;
    }

    // Majorations horaires (sur le taux moyen pondéré du personnel d'événement)
    var tauxMoyen = { bas: 0, typ: 0, haut: 0 };
    postes.forEach(function (p) {
      if (!p.nombre || !heuresPersonnel) return;
      var poids = p.nombre * cumul.total / heuresPersonnel;
      ['bas', 'typ', 'haut'].forEach(function (k) { tauxMoyen[k] += poids * CONFIG.taux[p.cle][k]; });
    });
    var effectif = equipe.total;
    function ajouterMajoration(libelle, heures, part) {
      if (!heures || !effectif) return;
      var h = heures * effectif;
      var l = { libelle: libelle, quantite: effectif, heures: heures, part: part, type: 'majoration',
        bas: h * tauxMoyen.bas * part, typ: h * tauxMoyen.typ * part, haut: h * tauxMoyen.haut * part };
      lignes.push(l); somme.bas += l.bas; somme.typ += l.typ; somme.haut += l.haut;
    }
    ajouterMajoration('Majoration heures de nuit (' + CONFIG.debutNuit + ' h – ' + CONFIG.finNuit + ' h)', cumul.nuit, CONFIG.majorations.nuit);
    ajouterMajoration('Majoration dimanche', cumul.dimanche, CONFIG.majorations.dimanche);
    ajouterMajoration('Majoration jour férié', cumul.ferie, CONFIG.majorations.ferie);
    ajouterMajoration('Majoration 1er mai', cumul.premierMai, CONFIG.majorations.premierMai);

    // Agents bilingues
    if (equipe.bilingues) {
      var hb = equipe.bilingues * cumul.total, sb = CONFIG.supplementBilingue;
      var lb = { libelle: 'Supplément agents bilingues', quantite: equipe.bilingues, heures: cumul.total, type: 'option', bas: hb * sb.bas, typ: hb * sb.typ, haut: hb * sb.haut };
      lignes.push(lb); somme.bas += lb.bas; somme.typ += lb.typ; somme.haut += lb.haut;
    }

    // Déplacements et hébergement
    var zone = CONFIG.deplacement[c.zone] || CONFIG.deplacement.lyon;
    var personnesDeplacees = equipe.total + equipe.rondiers;
    if (zone.parAgentJour.typ > 0) {
      var ld = { libelle: 'Frais de déplacement — ' + zone.libelle, quantite: personnesDeplacees, type: 'frais',
        bas: personnesDeplacees * jours * zone.parAgentJour.bas, typ: personnesDeplacees * jours * zone.parAgentJour.typ, haut: personnesDeplacees * jours * zone.parAgentJour.haut };
      lignes.push(ld); somme.bas += ld.bas; somme.typ += ld.typ; somme.haut += ld.haut;
    }
    var finMin = minutes(c.fin), finTardive = finMin !== null && (finMin >= 21 * 60 || finMin < 6 * 60);
    var nuitsHeb = jours > 1 ? jours : (finTardive ? 1 : 0);
    if (zone.hebergement && nuitsHeb > 0) {
      var nuits = nuitsHeb, hb2 = CONFIG.hebergementParNuit;
      var lh = { libelle: 'Hébergement des équipes (' + nuits + (nuits > 1 ? ' nuits' : ' nuit') + ')', quantite: personnesDeplacees, type: 'frais',
        bas: personnesDeplacees * nuits * hb2.bas, typ: personnesDeplacees * nuits * hb2.typ, haut: personnesDeplacees * nuits * hb2.haut };
      lignes.push(lh); somme.bas += lh.bas; somme.typ += lh.typ; somme.haut += lh.haut;
    }

    // Mobilisation express
    var urgence = false, delaiHeures = null;
    if (c.date) {
      var debutEvt = new Date(c.date + 'T' + c.debut + ':00');
      delaiHeures = (debutEvt.getTime() - (c.maintenant || Date.now())) / 3600000;
      if (delaiHeures >= 0 && delaiHeures < CONFIG.delaiUrgenceHeures) {
        urgence = true;
        var lu = { libelle: 'Mobilisation express (moins de ' + CONFIG.delaiUrgenceHeures + ' h)', type: 'majoration', part: CONFIG.majorations.urgence,
          bas: somme.bas * CONFIG.majorations.urgence, typ: somme.typ * CONFIG.majorations.urgence, haut: somme.haut * CONFIG.majorations.urgence };
        lignes.push(lu); somme.bas += lu.bas; somme.typ += lu.typ; somme.haut += lu.haut;
      }
    }

    var ht = { min: arrondi(somme.bas, 10), typ: arrondi(somme.typ, 10), max: arrondi(somme.haut, 10) };
    var ttc = { min: arrondi(ht.min * (1 + CONFIG.tva), 10), typ: arrondi(ht.typ * (1 + CONFIG.tva), 10), max: arrondi(ht.max * (1 + CONFIG.tva), 10) };

    return {
      entree: c,
      evenement: ev,
      equipe: equipe,
      jours: jours,
      heures: { parVacation: cumul.total / jours, total: cumul.total, nuit: cumul.nuit, dimanche: cumul.dimanche, ferie: cumul.ferie, premierMai: cumul.premierMai, joursParticuliers: cumul.jours, personnel: heuresPersonnel },
      lignes: lignes,
      ht: ht,
      ttc: ttc,
      urgence: urgence,
      delaiHeures: delaiHeures,
      niveau: niveau(c, equipe),
      notes: notes(c, equipe, cumul)
    };
  }

  function decaler(hhmm, deltaMin) {
    var m = minutes(hhmm); if (m === null) return hhmm;
    m = ((m + deltaMin) % 1440 + 1440) % 1440;
    return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
  }

  function normaliser(e) {
    e = e || {};
    var ev = EVENEMENTS[e.evenement] ? e.evenement : 'soiree-entreprise';
    var ref = EVENEMENTS[ev];
    var demain = new Date(Date.now() + 14 * 86400000);
    return {
      evenement: ev,
      invites: e.invites != null ? Math.max(0, parseInt(e.invites, 10) || 0) : ref.invites,
      profilPublic: e.profilPublic || ref.public,
      alcool: e.alcool != null ? !!e.alcool : ref.alcool,
      lieu: e.lieu || 'interieur',
      acces: e.acces != null ? parseInt(e.acces, 10) || 1 : 1,
      palpation: !!e.palpation,
      missions: e.missions || {},
      vip: e.vip != null ? parseInt(e.vip, 10) || 0 : (ref.vip || 0),
      vipNiveau: e.vipNiveau || 'discret',
      bilingues: parseInt(e.bilingues, 10) || 0,
      nuitsSurveillance: parseInt(e.nuitsSurveillance, 10) || 0,
      agentsNuit: parseInt(e.agentsNuit, 10) || 1,
      agentsSite: parseInt(e.agentsSite, 10) || 1,
      date: /^\d{4}-\d{2}-\d{2}$/.test(e.date || '') ? e.date : dateLocaleIso(demain),
      debut: minutes(e.debut) !== null ? e.debut : ref.debut,
      fin: minutes(e.fin) !== null ? e.fin : ref.fin,
      jours: parseInt(e.jours, 10) || 1,
      zone: e.zone || 'lyon',
      maintenant: e.maintenant
    };
  }

  function niveau(c, equipe) {
    var p = 0;
    if (c.alcool) p += 1;
    if (c.profilPublic === 'festif') p += 2; else if (c.profilPublic === 'grand-public') p += 1;
    if (c.invites > 3000) p += 3; else if (c.invites > 1000) p += 2; else if (c.invites > 300) p += 1;
    if (c.vip > 0) p += 1;
    if (c.lieu !== 'interieur') p += 1;
    if (c.palpation) p += 1;
    var fin = minutes(c.fin);
    if (fin !== null && (fin < 6 * 60 || fin >= 23 * 60)) p += 1;
    if (p <= 2) return { code: 'essentiel', libelle: 'Essentiel', score: p, texte: 'Un dispositif léger et discret, centré sur l’accueil et le contrôle des accès.' };
    if (p <= 5) return { code: 'renforce', libelle: 'Renforcé', score: p, texte: 'Un dispositif structuré : postes d’accès, surveillance des espaces et encadrement.' };
    return { code: 'haute', libelle: 'Haute vigilance', score: p, texte: 'Un dispositif complet et encadré, dimensionné pour un public nombreux ou festif.' };
  }

  function notes(c, equipe, cumul) {
    var n = [];
    if (c.palpation) n.push({ titre: 'Palpations de sécurité', texte: 'Elles exigent le consentement exprès de la personne et sont réalisées par un agent du même sexe, dans les cas prévus par le Code de la sécurité intérieure (art. L613-2 et L613-3). Votre dispositif prévoit des équipes mixtes.' });
    if (c.invites > 300 && (c.evenement === 'sport-culture' || c.evenement === 'soiree-etudiante')) n.push({ titre: 'Manifestation de plus de 300 personnes', texte: 'Pour l’accès aux manifestations sportives, récréatives ou culturelles de plus de 300 spectateurs, les palpations sont possibles sous conditions (art. L613-3 CSI). Nous vous accompagnons dans ces démarches.' });
    if (c.invites >= 1500) n.push({ titre: 'Déclaration de la manifestation', texte: 'Au-delà de 1 500 personnes, les manifestations à but lucratif doivent être déclarées au maire (ou au préfet) en amont. Pensez-y dès maintenant.' });
    if (c.invites >= 500 && c.evenement !== 'vip' && c.evenement !== 'surveillance-site') n.push({ titre: 'Secours', texte: 'Selon la nature et l’ampleur de l’événement, un dispositif prévisionnel de secours (DPS) assuré par une association agréée de sécurité civile peut être nécessaire, en complément de la sécurité.' });
    if (c.lieu !== 'interieur') n.push({ titre: 'Voie publique', texte: 'Nos agents interviennent dans l’enceinte de votre événement. La sécurisation de la voie publique relève des forces de l’ordre, sauf autorisation préfectorale spécifique.' });
    if (c.alcool) n.push({ titre: 'Service d’alcool', texte: 'Le dimensionnement tient compte du service d’alcool : vigilance renforcée en fin de soirée et lors des départs.' });
    if (cumul.ferie || cumul.premierMai) n.push({ titre: 'Jour férié', texte: 'Votre événement tombe un jour férié : les heures concernées sont majorées, conformément aux usages de la profession.' });
    if (c.evenement !== 'vip' && c.evenement !== 'surveillance-site') n.push({ titre: 'Sécurité incendie', texte: 'Si votre lieu est un établissement recevant du public, un service de sécurité incendie (SSIAP) peut être exigé selon sa catégorie : renseignez-vous auprès du gestionnaire du lieu.' });
    return n;
  }

  /* ------------------------------------------------------------------
     7. Estimation rapide (aperçu de l'accueil)
     ------------------------------------------------------------------ */
  function estimationRapide(p) {
    p = p || {};
    var ev = EVENEMENTS[p.evenement] || EVENEMENTS['soiree-entreprise'];
    var r = calculer({
      evenement: p.evenement, invites: p.invites, alcool: p.alcool,
      debut: ev.debut, fin: ev.fin, acces: p.invites > 1500 ? 3 : (p.invites > 500 ? 2 : 1),
      date: prochainSamedi(), zone: 'lyon'
    });
    var e = r.equipe, parts = [];
    parts.push(e.agents + (e.agents > 1 ? ' agents de sécurité' : ' agent de sécurité'));
    if (e.chefsEquipe) parts.push(e.chefsEquipe + (e.chefsEquipe > 1 ? ' chefs d’équipe' : ' chef d’équipe'));
    if (e.coordinateurs) parts.push('1 responsable de dispositif');
    return { total: e.total, agents: e.agents, chefs: e.chefsEquipe + e.coordinateurs, niveau: r.niveau, libelle: parts.join(' + ') + ' · horaires types ' + ev.debut.replace(':', 'h') + ' – ' + ev.fin.replace(':', 'h'), htMin: r.ht.min, htMax: r.ht.max, ht: r.ht };
  }
  function prochainSamedi() {
    var d = new Date(); d.setDate(d.getDate() + 21);
    while (d.getDay() !== 6) d.setDate(d.getDate() + 1);
    return dateLocaleIso(d);
  }

  global.SKLMoteur = {
    version: '1.0',
    CONFIG: CONFIG,
    EVENEMENTS: EVENEMENTS,
    PROFILS_PUBLIC: PROFILS_PUBLIC,
    calculer: calculer,
    estimationRapide: estimationRapide,
    joursFeries: joursFeries,
    analyserVacation: analyserVacation
  };
})(typeof window !== 'undefined' ? window : globalThis);
