/* ==========================================================================
   SKL Security — moteur de l'estimateur de devis
   Maquette de refonte — conception : Levan Olhesashvili

   API publique (window.SKLMoteur) :
     - calculer(config)          → estimation détaillée (équipe, heures, lignes, fourchette HT/TTC, notes)
     - estimationRapide(params)  → { total, libelle, htMin, htMax, ttc } pour l'aperçu de l'accueil
     - EVENEMENTS, CONFIG        → référentiels (libellés, horaires types, ratios, taux)
     - PROFILS_PUBLIC, NIVEAUX_VIP → profils de public et niveaux d'accompagnement VIP
     - joursFeries(annee)        → liste des jours fériés français (dates ISO)

   Toutes les valeurs tarifaires sont regroupées dans CONFIG : SKL Security peut
   les ajuster sans toucher à la logique. Estimations indicatives, non contractuelles.
   ========================================================================== */
(function (global) {
  'use strict';

  /* ------------------------------------------------------------------
     1. Référentiel tarifaire (€ HT / heure) — à valider par SKL Security
     Repères de marché 2026 pour Lyon (moyennes de grilles publiques,
     environ 8 à 10 % sous Paris). Majorations : convention collective
     de la prévention-sécurité (IDCC 1351) et Code du travail.
     ------------------------------------------------------------------ */
  var CONFIG = {
    tva: 0.20,
    taux: {
      agent:        { bas: 25, typ: 29, haut: 35, libelle: 'Agent de sécurité événementielle' },
      chefEquipe:   { bas: 29, typ: 33, haut: 38, libelle: 'Chef d’équipe' },
      coordinateur: { bas: 31, typ: 35, haut: 42, libelle: 'Responsable de dispositif' },
      vip:          { bas: 32, typ: 37, haut: 45, libelle: 'Agent d’accompagnement VIP' },
      rondier:      { bas: 24, typ: 27, haut: 31, libelle: 'Agent de surveillance' }
    },
    supplementBilingue: { bas: 2, typ: 3, haut: 5 },          // € HT / h par agent bilingue
    majorations: {             // additives, appliquées au taux de base de chaque heure concernée
      nuit: 0.10,              // 21 h → 6 h (IDCC 1351)
      dimanche: 0.10,          // 0 h → 24 h, cumulable avec un jour férié
      ferie: 1.00,             // jour férié travaillé (IDCC 1351, art. 9.05)
      premierMai: 1.00,        // Code du travail, art. L3133-6
      urgence: 0.15,           // commande à moins de 72 h (main-d’œuvre uniquement)
      urgenceForte: 0.30       // commande à moins de 24 h
    },
    debutNuit: 21,
    finNuit: 6,
    delaiUrgenceHeures: 72,
    delaiUrgenceForteHeures: 24,
    minimumHeuresVacation: 6,  // vacation minimale par agent (IDCC 1351, depuis le 1er juillet 2026)
    dureeMaxVacation: 12,      // au-delà : relève sur chaque poste
    miseEnPlaceHeures: 0.5,    // briefing et prise de poste avant l'ouverture
    acces: {                   // files de contrôle à l'entrée
      agentsParFile: 2,  debitFile: 300,               // sans palpation : personnes / heure / file
      agentsParFilePalpation: 3, debitFilePalpation: 150, // avec palpation : une femme et un homme par file
      partPointe: 0.5          // part du public qui arrive à l'heure de pointe
    },
    ajustementLieu: { interieur: 0, mixte: 0.1, exterieur: 0.2 }, // agents pour 100 personnes, en plus
    deplacement: {
      lyon:   { libelle: 'Lyon et Métropole',       aide: 'Déplacement inclus',
                parAgentJour: { bas: 0, typ: 0, haut: 0 }, hebergement: false },
      rhone:  { libelle: 'Rhône hors Métropole',   aide: 'Forfait de déplacement par agent et par jour',
                parAgentJour: { bas: 20, typ: 30, haut: 40 }, hebergement: false },
      aura:   { libelle: 'Auvergne Rhône Alpes',   aide: 'Forfait par agent et par jour, hébergement si la mission finit après 2 h ou dure plusieurs jours',
                parAgentJour: { bas: 45, typ: 60, haut: 75 }, hebergement: 'tardif' },
      france: { libelle: 'Reste de la France',     aide: 'Aller et retour par agent, hébergement des équipes en plus',
                parAgentJour: { bas: 0, typ: 0, haut: 0 }, parAgentMission: { bas: 110, typ: 150, haut: 200 }, hebergement: true }
    },
    hebergementParNuit: { bas: 90, typ: 100, haut: 120 },    // € HT par agent et par nuit, repas compris
    encadrement: {
      chefEquipeDes: 5,        // un chef d'équipe à partir de 5 agents…
      agentsParChef: 10,       // … puis un par tranche de 10 agents
      coordinateurDes: 20,     // un responsable de dispositif à partir de 20 agents…
      coordinateurAuDelaDe: 1500 // … ou au-delà de 1 500 personnes
    },
    minimumAgents: 2           // binôme minimum sur tout événement recevant du public
  };

  /* ------------------------------------------------------------------
     2. Types d'événements et profils de public
     Dimensionnement : agents pour 100 personnes selon le public,
     + alcool, + plein air, × facteur propre à l'événement ;
     puis comparaison avec les postes d'accès (on retient le plus élevé).
     ------------------------------------------------------------------ */
  var PROFILS_PUBLIC = {
    'invitation':    { libelle: 'Invités sur liste',    agentsPour100: 0.4, alcool: 0.3 },
    'professionnel': { libelle: 'Public professionnel', agentsPour100: 0.4, alcool: 0.3 },
    'grand-public':  { libelle: 'Grand public',         agentsPour100: 0.7, alcool: 0.3 },
    'festif':        { libelle: 'Public festif',        agentsPour100: 0.8, alcool: 0.2 },
    'aucun':         { libelle: 'Sans public',          agentsPour100: 0,   alcool: 0 }
  };
  Object.keys(PROFILS_PUBLIC).forEach(function (k) {   // intensité relative (compatibilité)
    var p = PROFILS_PUBLIC[k]; p.facteur = Math.round((p.agentsPour100 + p.alcool) / 0.7 * 100) / 100;
  });

  var EVENEMENTS = {
    'soiree-entreprise': { libelle: 'Soirée d’entreprise, séminaire',  public: 'invitation',    debut: '19:00', fin: '01:00', invites: 150,  alcool: true },
    'inauguration':      { libelle: 'Inauguration, lancement',         public: 'invitation',    debut: '18:00', fin: '22:00', invites: 120,  alcool: true },
    'salon-congres':     { libelle: 'Salon professionnel, congrès',    public: 'professionnel', partPointe: 0.25, debut: '08:00', fin: '19:00', invites: 1500, alcool: false },
    'sport-culture':     { libelle: 'Concert, spectacle, sport',       public: 'grand-public',  debut: '18:00', fin: '23:30', invites: 1000, alcool: true },
    'soiree-etudiante':  { libelle: 'Soirée étudiante',                public: 'festif',        facteur: 1.25, debut: '22:00', fin: '04:00', invites: 400, alcool: true },
    'soiree-privee':     { libelle: 'Soirée privée, mariage',          public: 'invitation',    debut: '19:00', fin: '02:00', invites: 100,  alcool: true },
    'vip':               { libelle: 'Accompagnement VIP',              public: 'invitation',    debut: '10:00', fin: '20:00', invites: 0,    alcool: false, vip: 1 },
    'surveillance-site': { libelle: 'Surveillance de site',            public: 'aucun',         miseEnPlace: 0, debut: '19:00', fin: '07:00', invites: 0, alcool: false }
  };
  // Repères affichables : nombre de personnes par agent, sans et avec alcool
  Object.keys(EVENEMENTS).forEach(function (k) {
    var ev = EVENEMENTS[k], p = PROFILS_PUBLIC[ev.public], f = ev.facteur || 1;
    var sans = p.agentsPour100 * f, avec = (p.agentsPour100 + p.alcool) * f;
    ev.ratio = sans ? Math.round(100 / sans) : 0;
    ev.ratioAlcool = avec ? Math.round(100 / avec) : 0;
  });

  // Accompagnement VIP : présence de sécurité discrète pendant l'événement
  var NIVEAUX_VIP = {
    discret:  { libelle: 'Présence discrète',  texte: 'Un agent attitré par personnalité, en retrait',  agentsParPersonnalite: 1 },
    renforce: { libelle: 'Présence renforcée', texte: 'Deux agents par personnalité, en relais',       agentsParPersonnalite: 2 }
  };
  function niveauVip(code) { return code === 'renforce' ? NIVEAUX_VIP.renforce : NIVEAUX_VIP.discret; }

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
      var f = ferieDu(jIso), dimanche = jour.getUTCDay() === 0;
      if (jIso.slice(5) === '05-01') res.premierMai += q;
      else if (f) res.ferie += q;
      if (dimanche) res.dimanche += q;            // cumulable avec un jour férié
      if (f) res.jours[jIso] = f.nom + (dimanche ? ' (dimanche)' : ''); else if (dimanche) res.jours[jIso] = 'Dimanche';
    }
    return res;
  }

  /* ------------------------------------------------------------------
     5. Dimensionnement de l'équipe
     ------------------------------------------------------------------ */
  function pluriel(n, sing, plur) { return n + ' ' + (n > 1 ? plur : sing); }
  function plafond(x) { return Math.ceil(x - 1e-9); }   // évite 7,000000001 → 8

  function dimensionner(c) {
    var ev = EVENEMENTS[c.evenement] || EVENEMENTS['soiree-entreprise'];
    var profil = PROFILS_PUBLIC[c.profilPublic] || PROFILS_PUBLIC[ev.public] || PROFILS_PUBLIC.invitation;
    var invites = Math.max(0, c.invites || 0);
    var missions = c.missions || {};
    var equipe = { agents: 0, chefsEquipe: 0, coordinateurs: 0, vip: 0, rondiers: 0, feminins: 0, bilingues: 0, files: 0, agentsRatio: 0, agentsAcces: 0, raisons: [] };

    if (c.evenement === 'surveillance-site') {
      equipe.agents = Math.max(1, c.agentsSite || 1);
      equipe.raisons.push(pluriel(equipe.agents, 'agent', 'agents') + ' de surveillance pour le site');
    } else if (invites > 0) {
      // a. Repère de surveillance selon le public
      var parCent = (profil.agentsPour100 + (c.alcool ? profil.alcool : 0) + (CONFIG.ajustementLieu[c.lieu] || 0)) * (ev.facteur || 1);
      var agentsRatio = plafond(invites * parCent / 100);
      // b. Postes à l'entrée : files de contrôle dimensionnées sur l'heure de pointe
      var a = CONFIG.acces;
      var debit = c.palpation ? a.debitFilePalpation : a.debitFile;
      var parFile = c.palpation ? a.agentsParFilePalpation : a.agentsParFile;
      var files = Math.max(borne(c.acces || 1, 1, 20), plafond(invites * (ev.partPointe || a.partPointe) / debit));
      var postes = files * parFile;
      var accueil = missions.accueil ? Math.max(1, plafond(invites / 500)) : 0;
      var flux = missions.flux ? Math.max(1, plafond(invites / 600)) : 0;
      var biens = missions.biens ? 1 : 0;
      postes += accueil + flux + biens;
      var agents = Math.max(CONFIG.minimumAgents, agentsRatio, postes);
      equipe.agents = agents; equipe.files = files; equipe.agentsRatio = agentsRatio; equipe.agentsAcces = postes;

      var pourUn = Math.round(100 / parCent);
      equipe.raisons.push('Repère de surveillance\u00A0: 1 agent pour ' + pourUn + ' personnes (' + profil.libelle.toLowerCase() + (c.alcool ? ', avec alcool' : '') + (c.lieu === 'exterieur' ? ', en plein air' : c.lieu === 'mixte' ? ', intérieur et extérieur' : '') + ')');
      equipe.raisons.push(pluriel(files, 'file', 'files') + ' de contrôle à l’entrée, ' + parFile + ' agents par file' + (c.palpation ? ', dont une femme et un homme pour les palpations' : ''));
      if (accueil) equipe.raisons.push(pluriel(accueil, 'agent dédié', 'agents dédiés') + ' à l’accueil sécurisé et à l’orientation');
      if (flux) equipe.raisons.push(pluriel(flux, 'agent', 'agents') + ' pour la gestion des flux et des files');
      if (biens) equipe.raisons.push('1 agent pour la surveillance des biens et des espaces sensibles');
      if (agentsRatio > postes) equipe.raisons.push('Après le pic d’arrivée, les agents de l’entrée sont redéployés dans les espaces');
      if (agents === CONFIG.minimumAgents && agentsRatio < agents && postes < agents) equipe.raisons.push('Binôme minimum sur tout événement recevant du public');
      if (c.palpation) equipe.feminins = Math.min(agents, files);
    }

    // Accompagnement VIP
    var nbVip = Math.max(0, c.vip || (c.evenement === 'vip' ? 1 : 0));
    if (nbVip > 0) {
      var nv = niveauVip(c.vipNiveau);
      equipe.vip = nbVip * nv.agentsParPersonnalite;
      equipe.raisons.push(pluriel(equipe.vip, 'agent', 'agents') + ' d’accompagnement VIP pour ' + pluriel(nbVip, 'personnalité', 'personnalités') + ' (' + nv.libelle.toLowerCase() + ')');
    }

    // Encadrement
    var terrain = equipe.agents + equipe.vip, enc = CONFIG.encadrement;
    if (terrain >= enc.chefEquipeDes) {
      equipe.chefsEquipe = plafond(terrain / enc.agentsParChef);
      equipe.raisons.push(pluriel(equipe.chefsEquipe, 'chef', 'chefs') + ' d’équipe pour coordonner le dispositif');
    }
    if (terrain >= enc.coordinateurDes || invites > enc.coordinateurAuDelaDe) {
      equipe.coordinateurs = 1;
      equipe.raisons.push('1 responsable de dispositif, votre interlocuteur unique le jour J');
    }

    // Surveillance de nuit (montage / démontage)
    if (c.nuitsSurveillance > 0) {
      equipe.rondiers = c.agentsNuit || 1;
      equipe.raisons.push(pluriel(equipe.rondiers, 'agent', 'agents') + ' de surveillance la nuit, ' + pluriel(c.nuitsSurveillance, 'nuit', 'nuits'));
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

    // Heures par vacation : mise en place incluse, minimum facturable, relève au-delà de 12 h
    var miseEnPlace = ev.miseEnPlace != null ? ev.miseEnPlace : CONFIG.miseEnPlaceHeures;
    var debutEffectif = decaler(c.debut, -miseEnPlace * 60);
    var cumul = { total: 0, reel: 0, complement: 0, nuit: 0, dimanche: 0, ferie: 0, premierMai: 0, jours: {} };
    var releve = false;
    for (var j = 0; j < jours; j++) {
      var dIso = iso(ajouterJours(new Date(c.date + 'T00:00:00Z'), j));
      // la mise en place peut commencer la veille si l'événement débute peu après minuit
      var aDate = minutes(debutEffectif) > minutes(c.debut) ? iso(ajouterJours(new Date(dIso + 'T00:00:00Z'), -1)) : dIso;
      var a = analyserVacation(aDate, debutEffectif, c.fin);
      if (a.total > CONFIG.dureeMaxVacation) releve = true;
      var facture = Math.max(a.total, CONFIG.minimumHeuresVacation);
      cumul.reel += a.total; cumul.complement += facture - a.total; cumul.total += facture;
      ['nuit', 'dimanche', 'ferie', 'premierMai'].forEach(function (k) { cumul[k] += a[k]; });
      Object.keys(a.jours).forEach(function (k) { cumul.jours[k] = a.jours[k]; });
    }
    if (releve) equipe.raisons.push('Vacation de plus de ' + CONFIG.dureeMaxVacation + ' h, une relève est organisée et deux agents se succèdent sur chaque poste');

    var lignes = [];
    var somme = { bas: 0, typ: 0, haut: 0 };
    function ajouter(l) { lignes.push(l); somme.bas += l.bas; somme.typ += l.typ; somme.haut += l.haut; return l; }

    var postes = [
      { cle: c.evenement === 'surveillance-site' ? 'rondier' : 'agent', nombre: equipe.agents },
      { cle: 'chefEquipe', nombre: equipe.chefsEquipe },
      { cle: 'coordinateur', nombre: equipe.coordinateurs },
      { cle: 'vip', nombre: equipe.vip }
    ];
    var heuresPersonnel = 0;
    postes.forEach(function (p) {
      if (!p.nombre) return;
      var t = CONFIG.taux[p.cle];
      var h = p.nombre * cumul.total;
      heuresPersonnel += h;
      ajouter({ libelle: t.libelle, quantite: p.nombre, heures: cumul.total, taux: t.typ, bas: h * t.bas, typ: h * t.typ, haut: h * t.haut, type: 'poste',
        detail: cumul.complement ? 'dont ' + formatHeures(cumul.complement) + ' de complément à la vacation minimale de ' + CONFIG.minimumHeuresVacation + ' h' : undefined });
    });

    // Surveillance de nuit (forfait 12 h par nuit, 19 h → 7 h, dont 9 h de nuit)
    if (equipe.rondiers) {
      var tr = CONFIG.taux.rondier;
      var hr = equipe.rondiers * c.nuitsSurveillance * 12;
      var nuitR = equipe.rondiers * c.nuitsSurveillance * 9;
      ajouter({ libelle: tr.libelle + ', nuits de montage et de démontage', quantite: equipe.rondiers, heures: c.nuitsSurveillance * 12, taux: tr.typ,
        bas: hr * tr.bas + nuitR * tr.bas * CONFIG.majorations.nuit,
        typ: hr * tr.typ + nuitR * tr.typ * CONFIG.majorations.nuit,
        haut: hr * tr.haut + nuitR * tr.haut * CONFIG.majorations.nuit, type: 'poste', detail: pluriel(c.nuitsSurveillance, 'nuit', 'nuits') + ' de 12 h, majoration de nuit incluse' });
    }

    // Majorations horaires, additives, sur le taux de base moyen pondéré du personnel d'événement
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
      ajouter({ libelle: libelle, quantite: effectif, heures: heures, part: part, type: 'majoration',
        bas: h * tauxMoyen.bas * part, typ: h * tauxMoyen.typ * part, haut: h * tauxMoyen.haut * part });
    }
    ajouterMajoration('Majoration de nuit, de ' + CONFIG.debutNuit + ' h à ' + CONFIG.finNuit + ' h (+' + Math.round(CONFIG.majorations.nuit * 100) + '\u00A0%)', cumul.nuit, CONFIG.majorations.nuit);
    ajouterMajoration('Majoration du dimanche (+' + Math.round(CONFIG.majorations.dimanche * 100) + '\u00A0%)', cumul.dimanche, CONFIG.majorations.dimanche);
    ajouterMajoration('Majoration jour férié (+' + Math.round(CONFIG.majorations.ferie * 100) + '\u00A0%)', cumul.ferie, CONFIG.majorations.ferie);
    ajouterMajoration('Majoration du 1er mai (+' + Math.round(CONFIG.majorations.premierMai * 100) + '\u00A0%)', cumul.premierMai, CONFIG.majorations.premierMai);

    // Agents bilingues
    if (equipe.bilingues) {
      var hb = equipe.bilingues * cumul.total, sb = CONFIG.supplementBilingue;
      ajouter({ libelle: 'Supplément agents bilingues', quantite: equipe.bilingues, heures: cumul.total, type: 'option', bas: hb * sb.bas, typ: hb * sb.typ, haut: hb * sb.haut });
    }

    // Mobilisation express : sur la main-d'œuvre uniquement
    var urgence = false, delaiHeures = null, urgenceTaux = 0;
    if (c.date) {
      var debutEvt = new Date(c.date + 'T' + c.debut + ':00');
      delaiHeures = (debutEvt.getTime() - (c.maintenant || Date.now())) / 3600000;
      if (delaiHeures >= 0 && delaiHeures < CONFIG.delaiUrgenceHeures) {
        urgence = true;
        var forte = delaiHeures < CONFIG.delaiUrgenceForteHeures;
        urgenceTaux = forte ? CONFIG.majorations.urgenceForte : CONFIG.majorations.urgence;
        var mo = { bas: somme.bas, typ: somme.typ, haut: somme.haut };
        ajouter({ libelle: 'Mobilisation express, moins de ' + (forte ? CONFIG.delaiUrgenceForteHeures : CONFIG.delaiUrgenceHeures) + ' h avant le début (+' + Math.round(urgenceTaux * 100) + '\u00A0%)', type: 'majoration', part: urgenceTaux,
          bas: mo.bas * urgenceTaux, typ: mo.typ * urgenceTaux, haut: mo.haut * urgenceTaux });
      }
    }

    // Déplacements et hébergement
    var zone = CONFIG.deplacement[c.zone] || CONFIG.deplacement.lyon;
    var personnesDeplacees = (equipe.total + equipe.rondiers) * (releve ? 2 : 1);
    if (zone.parAgentJour && zone.parAgentJour.typ > 0) {
      var pj = zone.parAgentJour;
      ajouter({ libelle: 'Déplacement, ' + zone.libelle, quantite: personnesDeplacees, type: 'frais', detail: 'forfait par personne et par jour',
        bas: personnesDeplacees * jours * pj.bas, typ: personnesDeplacees * jours * pj.typ, haut: personnesDeplacees * jours * pj.haut });
    }
    if (zone.parAgentMission && zone.parAgentMission.typ > 0) {
      var pm = zone.parAgentMission;
      ajouter({ libelle: 'Déplacement, ' + zone.libelle, quantite: personnesDeplacees, type: 'frais', detail: 'aller et retour par personne',
        bas: personnesDeplacees * pm.bas, typ: personnesDeplacees * pm.typ, haut: personnesDeplacees * pm.haut });
    }
    var finMin = minutes(c.fin), debMin = minutes(c.debut);
    var finApres2h = finMin !== null && finMin >= 2 * 60 && finMin < 6 * 60;
    var finTardive = finMin !== null && (finMin >= 21 * 60 || finMin < 6 * 60);
    var debutMatinal = debMin !== null && debMin < 10 * 60;
    var nuitsHeb = 0;
    if (zone.hebergement === 'tardif') nuitsHeb = (jours - 1) + (finApres2h ? 1 : 0);
    else if (zone.hebergement) nuitsHeb = (jours - 1) + (finTardive || debutMatinal ? 1 : 0);
    if (nuitsHeb > 0) {
      var hb2 = CONFIG.hebergementParNuit;
      ajouter({ libelle: 'Hébergement des équipes (' + pluriel(nuitsHeb, 'nuit', 'nuits') + ')', quantite: personnesDeplacees, type: 'frais', detail: 'chambre et repas compris',
        bas: personnesDeplacees * nuitsHeb * hb2.bas, typ: personnesDeplacees * nuitsHeb * hb2.typ, haut: personnesDeplacees * nuitsHeb * hb2.haut });
    }

    var ht = { min: arrondi(somme.bas, 10), typ: arrondi(somme.typ, 10), max: arrondi(somme.haut, 10) };
    var ttc = { min: arrondi(ht.min * (1 + CONFIG.tva), 10), typ: arrondi(ht.typ * (1 + CONFIG.tva), 10), max: arrondi(ht.max * (1 + CONFIG.tva), 10) };

    return {
      entree: c,
      evenement: ev,
      equipe: equipe,
      jours: jours,
      heures: { parVacation: cumul.total / jours, reellesParVacation: cumul.reel / jours, complement: cumul.complement, total: cumul.total, nuit: cumul.nuit, dimanche: cumul.dimanche, ferie: cumul.ferie, premierMai: cumul.premierMai, joursParticuliers: cumul.jours, personnel: heuresPersonnel, miseEnPlace: miseEnPlace },
      lignes: lignes,
      ht: ht,
      ttc: ttc,
      urgence: urgence,
      urgenceTaux: urgenceTaux,
      delaiHeures: delaiHeures,
      releve: releve,
      niveau: niveau(c, equipe),
      notes: notes(c, equipe, cumul, releve)
    };
  }

  function formatHeures(h) {
    var m = Math.round(h * 60), hh = Math.floor(m / 60), mm = m % 60;
    return hh + ' h' + (mm ? ' ' + String(mm).padStart(2, '0') : '');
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
      lieu: e.lieu === 'exterieur' || e.lieu === 'mixte' ? e.lieu : 'interieur',
      acces: e.acces != null ? parseInt(e.acces, 10) || 1 : 1,
      palpation: !!e.palpation,
      missions: e.missions || {},
      vip: e.vip != null ? parseInt(e.vip, 10) || 0 : (ref.vip || 0),
      vipNiveau: e.vipNiveau === 'renforce' ? 'renforce' : 'discret',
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
    if (c.invites > 2000) p += 3; else if (c.invites > 800) p += 2; else if (c.invites > 300) p += 1;
    if (c.vip > 0) p += 1;
    if (c.evenement === 'soiree-etudiante') p += 1;
    if (c.lieu !== 'interieur') p += 1;
    if (c.palpation) p += 1;
    if (c.evenement === 'vip' && c.vipNiveau === 'renforce') p += 2;
    if (c.evenement === 'surveillance-site' && c.agentsSite >= 3) p += 3;
    var fin = minutes(c.fin);
    if (fin !== null && (fin < 6 * 60 || fin >= 23 * 60)) p += 1;
    // Le texte s'adapte à la nature de la mission : public, accompagnement VIP ou surveillance de site.
    var textes = c.evenement === 'vip' ? [
      'Une présence discrète auprès de vos personnalités, de leur arrivée à leur départ',
      'Un accompagnement renforcé, coordonné avec votre organisation et le lieu de l’événement',
      'Un accompagnement complet et encadré, pour plusieurs personnalités et un public nombreux'
    ] : c.evenement === 'surveillance-site' ? [
      'Une présence dissuasive sur votre site, avec des rondes et le contrôle des accès',
      'Une surveillance continue de votre site, avec des postes fixes et des rondes',
      'Un dispositif de surveillance complet et encadré, pour un site étendu ou sensible'
    ] : [
      'Un dispositif léger et discret, centré sur l’accueil et le contrôle des accès',
      'Un dispositif structuré avec postes d’accès, surveillance des espaces et encadrement',
      'Un dispositif complet et encadré, dimensionné pour un public nombreux ou festif'
    ];
    if (p <= 2) return { code: 'essentiel', libelle: 'Essentiel', score: p, texte: textes[0] };
    if (p <= 5) return { code: 'renforce', libelle: 'Renforcé', score: p, texte: textes[1] };
    return { code: 'haute', libelle: 'Haute vigilance', score: p, texte: textes[2] };
  }

  /* Notes « Bon à savoir » : une ou deux lignes courtes par note (lignes),
     et le même contenu en un seul texte (texte, lignes séparées par un saut de ligne). */
  function note(titre, lignes) { return { titre: titre, lignes: lignes, texte: lignes.join('\n') }; }
  function notes(c, equipe, cumul, releve) {
    var n = [], evenementPublic = c.evenement !== 'vip' && c.evenement !== 'surveillance-site';
    if (c.palpation) n.push(note('Palpations de sécurité', [
      'Elles se font avec le consentement de la personne et par un agent du même sexe, dans les cas prévus par le Code de la sécurité intérieure',
      'Votre dispositif prévoit une femme et un homme à chaque file'
    ]));
    if (evenementPublic && c.invites > 300 && (c.evenement === 'sport-culture' || c.evenement === 'soiree-etudiante' || c.profilPublic === 'festif')) n.push(note('Plus de 300 spectateurs', [
      'À l’entrée d’une manifestation sportive, récréative ou culturelle de plus de 300 spectateurs, les palpations suivent un cadre fixé par le Code de la sécurité intérieure',
      'Nous préparons ce point avec vous avant l’événement'
    ]));
    if (evenementPublic && c.invites > 1500) n.push(note('Déclaration de la manifestation', [
      'Une manifestation à but lucratif de plus de 1 500 personnes, public et personnel compris, se déclare au maire au moins un mois avant',
      'Nous vous fournissons la description du dispositif de sécurité à joindre'
    ]));
    if (evenementPublic && c.invites > 500 && (c.evenement === 'soiree-etudiante' || c.profilPublic === 'festif')) n.push(note('Rassemblement festif', [
      'Un rassemblement festif à caractère musical de plus de 500 personnes, annoncé publiquement, peut devoir être déclaré au préfet un mois avant',
      'À vérifier selon le lieu et le format'
    ]));
    if (evenementPublic && c.invites >= 500) n.push(note('Poste de secours', [
      'Seules les associations agréées de sécurité civile peuvent tenir un dispositif prévisionnel de secours (DPS)',
      'Selon l’ampleur de l’événement, il complète la sécurité et nous coordonnons nos équipes avec les leurs'
    ]));
    if (c.lieu !== 'interieur') n.push(note('Voie publique', [
      'Nos agents interviennent dans l’enceinte de l’événement et dans les lieux dont vous avez la garde',
      'Une file d’attente sur le trottoir ou la surveillance des abords demande une autorisation préfectorale, à anticiper'
    ]));
    if (c.evenement === 'vip') n.push(note('Cadre de la mission', [
      'L’accompagnement VIP est une présence de sécurité discrète sur le lieu de votre événement',
      'Le déroulé se prépare avec vous lors du devis'
    ]));
    if (c.evenement === 'surveillance-site') n.push(note('Consignes de poste', [
      'Avant la mission, nous fixons avec vous les consignes de poste',
      'Accès autorisés, fréquence des rondes, conduite à tenir et personnes à prévenir en cas d’incident'
    ]));
    if (c.alcool && evenementPublic) n.push(note('Service d’alcool', [
      'Le dimensionnement tient compte du service d’alcool, avec une vigilance renforcée en fin de soirée et au moment des départs'
    ]));
    if (cumul.complement > 0) n.push(note('Vacation minimale', [
      'Chaque agent est mobilisé et facturé ' + CONFIG.minimumHeuresVacation + ' heures au minimum par vacation, comme le prévoit la convention collective des entreprises de prévention et de sécurité'
    ]));
    if (releve) n.push(note('Relève des équipes', [
      'Une vacation ne dépasse pas ' + CONFIG.dureeMaxVacation + ' heures',
      'Pour une durée plus longue, deux agents se succèdent sur chaque poste, sans surcoût horaire'
    ]));
    if (cumul.ferie || cumul.premierMai) n.push(note('Jour férié', [
      'Votre événement tombe un jour férié, les heures de ce jour sont majorées de 0 h à 24 h, selon la convention collective'
    ]));
    if (evenementPublic) n.push(note('Sécurité incendie', [
      'Si votre lieu est un établissement recevant du public, un service de sécurité incendie (SSIAP) peut être exigé selon sa catégorie',
      'Le gestionnaire du lieu vous indique ce qui s’applique'
    ]));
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
      debut: ev.debut, fin: ev.fin, acces: 1,
      date: prochainSamedi(), zone: 'lyon'
    });
    var e = r.equipe, parts = [];
    parts.push(e.agents + (e.agents > 1 ? ' agents de sécurité' : ' agent de sécurité'));
    if (e.chefsEquipe) parts.push(e.chefsEquipe + (e.chefsEquipe > 1 ? ' chefs d’équipe' : ' chef d’équipe'));
    if (e.coordinateurs) parts.push('1 responsable de dispositif');
    var equipeTexte = parts.length > 1 ? parts.slice(0, -1).join(', ') + ' et ' + parts[parts.length - 1] : parts[0];
    return { total: e.total, agents: e.agents, chefs: e.chefsEquipe + e.coordinateurs, niveau: r.niveau, libelle: equipeTexte + ', horaires types de ' + heureLisible(ev.debut) + ' à ' + heureLisible(ev.fin), htMin: r.ht.min, htMax: r.ht.max, ht: r.ht, ttc: r.ttc };
  }
  /* « 18:00 » → « 18 h », « 23:30 » → « 23 h 30 » */
  function heureLisible(hhmm) {
    var m = minutes(hhmm); if (m === null) return hhmm;
    var h = Math.floor(m / 60), mm = m % 60;
    return h + '\u00A0h' + (mm ? '\u00A0' + String(mm).padStart(2, '0') : '');
  }
  function prochainSamedi() {
    var d = new Date(); d.setDate(d.getDate() + 21);
    while (d.getDay() !== 6) d.setDate(d.getDate() + 1);
    return dateLocaleIso(d);
  }

  global.SKLMoteur = {
    version: '2.0',
    CONFIG: CONFIG,
    EVENEMENTS: EVENEMENTS,
    PROFILS_PUBLIC: PROFILS_PUBLIC,
    NIVEAUX_VIP: NIVEAUX_VIP,
    calculer: calculer,
    estimationRapide: estimationRapide,
    joursFeries: joursFeries,
    analyserVacation: analyserVacation
  };
})(typeof window !== 'undefined' ? window : globalThis);
