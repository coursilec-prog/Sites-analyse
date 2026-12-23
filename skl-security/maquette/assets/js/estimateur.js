/* ==========================================================================
   SKL Security, estimateur de devis (estimateur.html)
   Maquette de refonte, conception Levan Olhesashvili

   Cinq questions (événement, lieu sur la carte, public, horaires, missions),
   récapitulatif en direct, résultat détaillé, version imprimable et lien
   de partage.
   Aucun montant, taux, seuil ni règle de calcul n'est écrit ici : tout est lu
   dans le moteur partagé (window.SKLMoteur, assets/js/moteur-estimation.js).
   La carte est fournie par le module window.SKLPlan (assets/js/plan.js) ;
   sans lui, l'étape du lieu passe sur une saisie de la ville et de la zone.

   Règle de rédaction : aucun texte affiché ne contient de point, de tiret,
   de point médian ni de points de suspension (voir propre() pour les
   données venues de la carte).
   ========================================================================== */
(function () {
  'use strict';

  /* ------------------------------------------------------------------
     0. Démarrage
     ------------------------------------------------------------------ */
  var racine = document.querySelector('[data-estimateur]');
  if (!racine) return;
  var M = window.SKLMoteur;
  if (!M || typeof M.calculer !== 'function') {
    var zoneTypes = racine.querySelector('[data-types]');
    if (zoneTypes) zoneTypes.outerHTML = '<p class="estim-erreur" role="alert">L’estimateur ne peut pas s’afficher, pour une estimation appelez le <a href="tel:+33744539250">07&nbsp;44&nbsp;53&nbsp;92&nbsp;50</a>, 24h/24 et 7j/7</p>';
    return;
  }

  var CONFIG = M.CONFIG;
  var EVENEMENTS = M.EVENEMENTS;
  var PROFILS = M.PROFILS_PUBLIC || {};
  var TYPES = Object.keys(EVENEMENTS);
  var ZONES = Object.keys(CONFIG.deplacement);
  var NBSP = '\u00A0';
  var medias = {
    mouvementReduit: window.matchMedia('(prefers-reduced-motion: reduce)'),
    mobile: window.matchMedia('(max-width: 1079px)')
  };
  function reduit() { return medias.mouvementReduit.matches; }

  /* Ordre des étapes : cinq questions puis le résultat */
  var ETAPES = ['evenement', 'lieu', 'public', 'horaires', 'missions', 'resultat'];
  var NB_QUESTIONS = 5;
  function rang(nom) { var i = ETAPES.indexOf(nom); return i < 0 ? 0 : i; }

  /* ------------------------------------------------------------------
     1. Outils et formats français
     ------------------------------------------------------------------ */
  function q(sel, ctx) { return (ctx || document).querySelector(sel); }
  function qq(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }
  function echapper(t) {
    return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', '\'': '&#39;' }[c];
    });
  }
  function icone(nom) { return '<svg class="estim-icone" aria-hidden="true" focusable="false"><use href="#estim-i-' + nom + '"/></svg>'; }
  function borne(n, min, max) { return Math.min(max, Math.max(min, n)); }
  function capitaliser(t) { return t ? t.charAt(0).toUpperCase() + t.slice(1) : t; }
  function minuscule(t) { return t ? t.charAt(0).toLowerCase() + t.slice(1) : t; }
  /* « a, b et c » */
  function enumerer(liste) {
    liste = liste.filter(Boolean);
    if (liste.length < 2) return liste[0] || '';
    return liste.slice(0, -1).join(', ') + ' et ' + liste[liste.length - 1];
  }
  /* Remplace le contenu d'un nœud seulement s'il a changé */
  function remplir(noeud, html) {
    if (!noeud || noeud._html === html) return false;
    noeud._html = html; noeud.innerHTML = html; return true;
  }
  function texte(noeud, t) { if (noeud && noeud.textContent !== t) noeud.textContent = t; }

  /* Textes venus de la carte, d'un lien ou du stockage : sans balise, sans tiret
     ni point (« Décines-Charpieu » devient « Décines Charpieu »), apostrophe typographique */
  function propre(t) {
    return String(t == null ? '' : t)
      .replace(/[\u0000-\u001f<>]/g, ' ')
      .replace(/[\-\u2010-\u2015\u2212]/g, ' ')
      .replace(/[.\u00B7\u2022\u2026]/g, ' ')
      .replace(/'/g, '’')
      .replace(/["\u201C\u201D]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function cle(t) { return propre(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }

  var NF = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
  var NF1 = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 1 });
  var PCT = new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 0 });
  var F_DATE = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  var F_DATE_SANS_ANNEE = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  var F_JOUR = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', timeZone: 'UTC' });
  var F_JOUR_MOIS = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

  // Intl sépare les milliers par une espace fine insécable (U+202F) :
  // le texte courant utilise l'espace insécable ordinaire, plus lisible.
  function insecable(t) { return String(t).replace(/\u202F/g, NBSP); }
  /* Textes du moteur : espace insécable dans les nombres (1 500) et entre un nombre et son unité (12 h, 30 €) */
  function typo(t) {
    return String(t).replace(/(\d) (?=\d{3}(?!\d)|(?:h|min|km|heures?|jours?|nuits?|personnes|agents?|spectateurs)(?![A-Za-zÀ-ÿ])|[€%])/g, '$1' + NBSP);
  }
  function nombre(n) { return insecable(NF.format(n)); }
  function euros(n) { return nombre(n) + NBSP + '€'; }
  function pourcent(x) { return insecable(PCT.format(x)); }
  function pluriel(n, singulier, plurielTexte) { return nombre(n) + NBSP + (n > 1 ? plurielTexte : singulier); }
  /* « de 1 200 à 1 800 € », ou « 1 200 € » si les deux bornes sont égales */
  function fourchette(a, b) { return a === b ? euros(a) : 'de ' + nombre(a) + ' à ' + euros(b); }

  /* Dates ISO (AAAA-MM-JJ) traitées en UTC pour éviter tout décalage de fuseau */
  function dateUtc(iso) { var p = iso.split('-'); return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])); }
  function isoUtc(d) { return d.toISOString().slice(0, 10); }
  function decalerIso(iso, jours) { var d = dateUtc(iso); d.setUTCDate(d.getUTCDate() + jours); return isoUtc(d); }
  function isoLocal(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function aujourdhui() { return isoLocal(new Date()); }
  function dateMax() { var d = new Date(); d.setFullYear(d.getFullYear() + 3); return isoLocal(d); }
  function dateValide(iso) { return /^\d{4}-\d{2}-\d{2}$/.test(iso || '') && !isNaN(dateUtc(iso).getTime()) && isoUtc(dateUtc(iso)) === iso; }
  /* « samedi 16 janvier 2027 », avec « 1er » pour le premier jour du mois */
  function formaterDate(iso, format) {
    return (format || F_DATE).formatToParts(dateUtc(iso)).map(function (p) {
      return p.type === 'day' && p.value === '1' ? '1er' : p.value;
    }).join('');
  }
  /* Date par défaut : premier samedi situé au moins trois semaines plus tard,
     comme l'aperçu de la page d'accueil */
  function dateParDefaut() {
    var d = new Date(); d.setDate(d.getDate() + 21);
    while (d.getDay() !== 6) d.setDate(d.getDate() + 1);
    return isoLocal(d);
  }

  /* Heures : « 19 h », « 23 h 30 », « minuit » ; durées « 6 h 30 » ou « 30 min » */
  function minutesDe(hhmm) { var m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(hhmm || ''); return m ? (+m[1]) * 60 + (+m[2]) : null; }
  function versHhmm(min) { min = ((min % 1440) + 1440) % 1440; return String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0'); }
  function heureCourte(min) {
    min = ((min % 1440) + 1440) % 1440;
    var h = Math.floor(min / 60), mm = min % 60;
    return h + NBSP + 'h' + (mm ? NBSP + String(mm).padStart(2, '0') : '');
  }
  function heure(hhmm) { var m = minutesDe(hhmm); return m === null ? '' : heureCourte(m); }
  function heureTexte(hhmm) { return minutesDe(hhmm) === 0 ? 'minuit' : heure(hhmm); }
  function formaterDuree(heures) {
    var total = Math.round(heures * 60), h = Math.floor(total / 60), m = total % 60;
    if (!h) return m + NBSP + 'min';
    return h + NBSP + 'h' + (m ? NBSP + String(m).padStart(2, '0') : '');
  }
  function plage(debut, fin) { return 'de ' + heureTexte(debut) + ' à ' + heureTexte(fin); }
  function passeMinuit(c) { var a = minutesDe(c.debut), b = minutesDe(c.fin); return a !== null && b !== null && b <= a; }

  function ferieDe(iso) {
    var liste = typeof M.joursFeries === 'function' ? M.joursFeries(+iso.slice(0, 4)) : [];
    for (var i = 0; i < liste.length; i++) if (liste[i].date === iso) return liste[i];
    return null;
  }

  /* Distances et durées de trajet fournies par la carte */
  function formaterKm(km) { return (km < 10 ? insecable(NF1.format(km)) : nombre(Math.round(km))) + NBSP + 'km'; }
  function formaterMinutes(min) {
    min = Math.max(1, Math.round(min));
    if (min < 60) return min + NBSP + 'min';
    var h = Math.floor(min / 60), m = min % 60;
    return h + NBSP + 'h' + (m ? NBSP + String(m).padStart(2, '0') : '');
  }

  /* ------------------------------------------------------------------
     2. Référentiels d'interface (textes uniquement, aucun chiffre tarifaire)
     ------------------------------------------------------------------ */
  var TYPES_UI = {
    'soiree-entreprise': 'Convention, soirée de fin d’année, réception d’entreprise',
    'inauguration':      'Vernissage, ouverture d’un lieu, présentation de produit',
    'salon-congres':     'Stands, conférences, visiteurs accrédités',
    'sport-culture':     'Billetterie ouverte, en salle ou en plein air',
    'soiree-etudiante':  'Gala, soirée d’école ou d’association',
    'soiree-privee':     'Anniversaire, réception, fête de famille',
    'vip':               'Présence discrète auprès de vos personnalités',
    'surveillance-site': 'Lieu fermé, chantier, matériel, de jour comme de nuit'
  };
  /* Type de client : les prix sont affichés TTC d'abord pour un particulier */
  var CLIENTS = [
    { valeur: 'professionnel', libelle: 'Professionnel', aide: 'Prix affichés HT' },
    { valeur: 'particulier', libelle: 'Particulier', aide: 'Prix affichés TTC' }
  ];
  var CLIENT_SUGGERE = { 'soiree-privee': 'particulier' }; // tant que le visiteur n'a pas choisi
  var PROFILS_UI = {
    'invitation':    'Invités connus, accès sur liste ou sur invitation',
    'professionnel': 'Visiteurs accrédités, exposants, congressistes',
    'grand-public':  'Billetterie ouverte, public non identifié',
    'festif':        'Ambiance de fête, public jeune ou nombreux'
  };
  var CADRES = [
    { valeur: 'interieur', libelle: 'Intérieur' },
    { valeur: 'exterieur', libelle: 'Plein air' },
    { valeur: 'mixte', libelle: 'Intérieur et extérieur' }
  ];
  var SITES = [
    { valeur: 'evenementiel', libelle: 'Lieu d’événement' },
    { valeur: 'chantier', libelle: 'Chantier' },
    { valeur: 'entrepot', libelle: 'Entrepôt, stock' },
    { valeur: 'commerce', libelle: 'Commerce, bureaux' },
    { valeur: 'autre', libelle: 'Autre' }
  ];
  var TENUES = [
    { valeur: 'costume', libelle: 'Costume sombre', aide: 'Pour les réceptions et les soirées d’entreprise' },
    { valeur: 'siglee', libelle: 'Tenue siglée', aide: 'Agents repérés au premier coup d’œil par le public' },
    { valeur: 'conseil', libelle: 'À définir ensemble', aide: 'Selon le lieu et votre image' }
  ];
  /* Horaires courants (en plus des horaires types du moteur) */
  var PREREGLAGES = [
    { libelle: 'Journée', debut: '09:00', fin: '18:00' },
    { libelle: 'Soirée', debut: '19:00', fin: '00:00' },
    { libelle: 'Soirée tardive', debut: '21:00', fin: '03:00' },
    { libelle: 'Nuit complète', debut: '20:00', fin: '06:00' }
  ];
  var TEXTES_LIEU = {
    standard: { titre: '<span class="estim-leger">Le lieu</span> <span class="estim-gras">de l’événement</span>', intro: 'Recherchez une salle, un lieu ou une adresse, la distance depuis notre siège de Lyon fixe les frais de déplacement' },
    vip: { titre: '<span class="estim-leger">Le lieu</span> <span class="estim-gras">de l’événement</span>', intro: 'Recherchez une salle, un lieu ou une adresse, la distance depuis notre siège de Lyon fixe les frais de déplacement' },
    site: { titre: '<span class="estim-leger">Le site</span> <span class="estim-gras">à surveiller</span>', intro: 'Recherchez l’adresse du site, la distance depuis notre siège de Lyon fixe les frais de déplacement' },
    secours: 'La distance depuis notre siège de Lyon fixe les frais de déplacement'
  };
  var TEXTES_PUBLIC = {
    standard: { label: 'Public', titre: '<span class="estim-leger">Votre</span> <span class="estim-gras">public</span>', intro: 'Le nombre de personnes et leur profil fixent le repère de surveillance, l’heure de pointe des arrivées fixe le nombre de files à l’entrée' },
    vip: { label: 'Personnalités', titre: '<span class="estim-leger">Vos</span> <span class="estim-gras">personnalités</span>', intro: 'Une présence de sécurité discrète auprès de chaque personnalité, pendant toute la durée de l’événement' },
    site: { label: 'Site', titre: '<span class="estim-leger">Le site</span> <span class="estim-gras">et l’effectif</span>', intro: 'Indiquez l’effectif souhaité, nous l’affinons avec vous selon la surface et les accès' }
  };
  var NOTES_TYPE = {
    vip: 'L’équipe suit les personnalités et le niveau de présence choisis à l’étape Personnalités, vous pouvez ajouter des agents bilingues',
    site: 'L’effectif est celui indiqué à l’étape Site, vous pouvez ajouter des agents bilingues'
  };
  var OPTIONS = ['palpation', 'accueil', 'flux', 'biens', 'optVip', 'optBilingues', 'optNuit'];
  var OPTIONS_LIBELLES = {
    palpation: 'Filtrage renforcé', accueil: 'Accueil et orientation', flux: 'Gestion des flux',
    biens: 'Surveillance des biens', optVip: 'Accompagnement VIP', optBilingues: 'Agents bilingues', optNuit: 'Surveillance de nuit'
  };
  var OPTIONS_URL = { palpation: 'filtrage', accueil: 'accueil', flux: 'flux', biens: 'biens', optVip: 'vip', optBilingues: 'bilingues', optNuit: 'nuit' };
  /* Noms des postes du moteur (CONFIG.taux) pour les textes du résultat */
  var NOMS_POSTES = {
    agent: ['agent de sécurité', 'agents de sécurité'],
    chefEquipe: ['chef d’équipe', 'chefs d’équipe'],
    coordinateur: ['responsable de dispositif', 'responsables de dispositif'],
    vip: ['agent d’accompagnement VIP', 'agents d’accompagnement VIP'],
    rondier: ['agent de surveillance', 'agents de surveillance']
  };
  var SEUIL_GROUPE = 12;      // au delà, les silhouettes d'un même rôle sont regroupées par dix
  var TAILLE_GROUPE = 10;
  var CLE_STOCKAGE = 'skl-estimation';
  var DELAI_CARTE = 15000;    // au delà, la carte est jugée indisponible

  var NIVEAUX_VIP = M.NIVEAUX_VIP || {
    discret: { libelle: 'Présence discrète', texte: '', agentsParPersonnalite: 1 },
    renforce: { libelle: 'Présence renforcée', texte: '', agentsParPersonnalite: 2 }
  };
  var CODES_VIP = Object.keys(NIVEAUX_VIP);

  function categorie(type) {
    var ev = EVENEMENTS[type];
    if (!ev) return 'standard';
    if (ev.vip) return 'vip';
    if (ev.public === 'aucun' || !ev.invites) return 'site';
    return 'standard';
  }
  function libelleDe(liste, valeur) { for (var i = 0; i < liste.length; i++) if (liste[i].valeur === valeur) return liste[i].libelle; return ''; }
  function valeurConnue(liste, valeur) { return !!libelleDe(liste, valeur); }
  function tenueParDefaut(type) {
    var p = EVENEMENTS[type] && EVENEMENTS[type].public;
    return p === 'invitation' || p === 'professionnel' ? 'costume' : 'siglee';
  }

  /* ------------------------------------------------------------------
     3. Éléments de la page
     ------------------------------------------------------------------ */
  var el = {
    principal: q('[data-principal]', racine),
    assistant: q('[data-assistant]', racine),
    etapes: qq('.estim-etapes__bouton', racine),
    compteurEtape: q('[data-compteur-etape]', racine),
    compteurLibelle: q('[data-compteur-libelle]', racine),
    progression: q('[data-progression]', racine),
    restauration: q('[data-restauration]', racine),
    labelLieu: q('[data-label-lieu]', racine),
    labelPublic: q('[data-label-public]', racine),
    // Étape 1
    types: q('[data-types]', racine),
    astuce: q('[data-astuce]', racine),
    clients: q('[data-clients]', racine),
    // Étape 2
    titreLieu: q('[data-titre-lieu]', racine),
    introLieu: q('[data-intro-lieu]', racine),
    planCadre: q('[data-plan-cadre]', racine),
    planConteneur: q('[data-plan-conteneur]', racine),
    planEtat: q('[data-plan-etat]', racine),
    secours: q('[data-secours]', racine),
    ville: q('#estim-ville'),
    lieuChoisi: q('[data-lieu-choisi]', racine),
    lieuNom: q('[data-lieu-nom]', racine),
    lieuAdresse: q('[data-lieu-adresse]', racine),
    lieuTrajet: q('[data-lieu-trajet]', racine),
    lieuExterieur: q('[data-lieu-exterieur]', racine),
    zoneOrigine: q('[data-zone-origine]', racine),
    zones: q('[data-zones]', racine),
    // Étape 3
    titrePublic: q('[data-titre-public]', racine),
    introPublic: q('[data-intro-public]', racine),
    invites: q('#estim-invites'),
    curseur: q('#estim-invites-curseur'),
    graduations: q('[data-graduations]', racine),
    aideInvites: q('[data-aide-invites]', racine),
    profils: q('[data-profils]', racine),
    cadres: q('[data-cadres]', racine),
    suggestionCadre: q('[data-suggestion-cadre]', racine),
    aideAcces: q('[data-aide-acces]', racine),
    alcool: q('[data-alcool]', racine),
    sites: q('[data-sites]', racine),
    // Étape 4
    date: q('#estim-date'),
    dateLettres: q('[data-date-lettres]', racine),
    debut: q('#estim-debut'),
    fin: q('#estim-fin'),
    prereglages: q('[data-prereglages]', racine),
    erreurTexteHoraires: q('[data-erreur-texte]', racine),
    detection: q('[data-detection]', racine),
    friseResume: q('[data-frise-resume]', racine),
    frise: q('[data-frise]', racine),
    legendeNuit: q('[data-legende-nuit]', racine),
    legendeMep: q('[data-legende-mep]', racine),
    // Étape 5
    noteType: q('[data-note-type]', racine),
    tenues: q('[data-tenues]', racine),
    aideVipOption: q('[data-aide-vip-option]', racine),
    libelleSuivant: q('[data-suivant-libelle]', racine),
    // Résultat
    resultat: q('[data-panneau="resultat"]', racine),
    resTitreNiveau: q('[data-res-titre-niveau]', racine),
    resFaits: q('[data-res-faits]', racine),
    resTotal: q('[data-res-total]', racine),
    resPictos: q('[data-res-pictos]', racine),
    resComposition: q('[data-res-composition]', racine),
    resHeures: q('[data-res-heures]', racine),
    resJauge: q('[data-res-jauge]', racine),
    resNiveau: q('[data-res-niveau]', racine),
    resNiveauTexte: q('[data-res-niveau-texte]', racine),
    resFourchette: q('[data-res-fourchette]', racine),
    resTypique: q('[data-res-typique]', racine),
    resAutreLabel: q('[data-res-autre-label]', racine),
    resAutre: q('[data-res-autre]', racine),
    resPrixIntro: q('[data-res-prix-intro]', racine),
    resPostes: q('[data-res-postes]', racine),
    resTableau: q('[data-res-tableau]', racine),
    resRaisons: q('[data-res-raisons]', racine),
    resDemande: q('[data-res-demande]', racine),
    resNotesBloc: q('[data-res-notes-bloc]', racine),
    resNotes: q('[data-res-notes]', racine),
    pjTitre: q('[data-pj-titre]', racine),
    pjDetail: q('[data-pj-detail]', racine),
    pjMontant: q('[data-pj-montant]', racine),
    champEstimation: q('[data-champ-estimation]', racine),
    formulaireDevis: q('form[data-demo]', racine),
    lienSecours: q('[data-lien-secours]', racine),
    lienChamp: q('[data-lien-champ]', racine),
    // Récapitulatif
    recap: q('[data-recap]', racine),
    bascule: q('[data-recap-bascule]', racine),
    barreAgents: q('[data-barre-agents]', racine),
    barreBudget: q('[data-barre-budget]', racine),
    barreLibelle: q('[data-barre-libelle]', racine),
    recapType: q('[data-recap-type]', racine),
    recapMeta: q('[data-recap-meta]', racine),
    recapLieuBloc: q('[data-recap-lieu-bloc]', racine),
    recapLieu: q('[data-recap-lieu]', racine),
    recapTrajet: q('[data-recap-trajet]', racine),
    recapQuandBloc: q('[data-recap-quand-bloc]', racine),
    recapQuand: q('[data-recap-quand]', racine),
    recapHeures: q('[data-recap-heures]', racine),
    recapTotal: q('[data-recap-total]', racine),
    recapPictos: q('[data-recap-pictos]', racine),
    recapEquipe: q('[data-recap-equipe]', racine),
    recapJauge: q('[data-recap-jauge]', racine),
    recapNiveau: q('[data-recap-niveau]', racine),
    recapBudget: q('[data-recap-budget]', racine),
    recapFourchette: q('[data-recap-fourchette]', racine),
    recapTtc: q('[data-recap-ttc]', racine),
    recapPuces: q('[data-recap-puces]', racine),
    annonce: q('[data-annonce]', racine),
    // Hors du configurateur
    voile: q('[data-voile]'),
    toast: q('[data-toast]'),
    impression: q('[data-impression]'),
    section: q('#estimateur'),
    conversion: q('#estim-devis')
  };
  /* Les champs internes de la carte ne sont jamais confondus avec ceux de l'estimateur */
  function dansCarte(noeud) { return !!(noeud && noeud.closest && noeud.closest('[data-plan-conteneur]')); }
  function champs(nom) { return qq('[name="' + nom + '"]', el.assistant).filter(function (n) { return !dansCarte(n); }); }
  function champ(nom) { return champs(nom)[0] || null; }
  function bornesDe(input) { return { min: +input.min, max: +input.max }; }
  var BORNES = {};
  ['invites', 'acces', 'vipNombre', 'agentsSite', 'jours', 'bilingues', 'nuits', 'agentsNuit'].forEach(function (nom) {
    var c = champ(nom); BORNES[nom] = c ? bornesDe(c) : { min: 1, max: 20 };
  });

  /* ------------------------------------------------------------------
     4. État de l'estimation
     ------------------------------------------------------------------ */
  function configVierge() {
    var ref = EVENEMENTS[TYPES[0]];
    return {
      evenement: null,
      client: CLIENTS[0].valeur, clientManuel: false,
      // Lieu : la carte fournit un lieu (lieuChoisi) et la zone de déplacement ;
      // « lieu » garde son sens historique de cadre (intérieur, plein air, mixte)
      lieuChoisi: null, zone: ZONES[0], zoneManuelle: false, ville: '',
      invites: borne(ref.invites || BORNES.invites.min, BORNES.invites.min, BORNES.invites.max),
      profilPublic: PROFILS[ref.public] ? ref.public : Object.keys(PROFILS_UI)[0],
      alcool: !!ref.alcool, lieu: CADRES[0].valeur, cadreManuel: false, cadreAuto: false,
      acces: BORNES.acces.min,
      vipNombre: BORNES.vipNombre.min, vipNiveau: CODES_VIP[0],
      agentsSite: BORNES.agentsSite.min, typeSite: SITES[0].valeur,
      date: dateParDefaut(), debut: ref.debut, fin: ref.fin, jours: BORNES.jours.min,
      palpation: false, accueil: false, flux: false, biens: false,
      optVip: false, optBilingues: false, bilingues: BORNES.bilingues.min,
      optNuit: false, nuits: BORNES.nuits.min, agentsNuit: BORNES.agentsNuit.min,
      tenue: TENUES[0].valeur
    };
  }
  var etat = { config: configVierge(), etape: 'evenement', etapeMax: 0 };
  var dernier = null;          // dernier résultat du moteur

  function texteSur(v, max) { return typeof v === 'string' ? v.replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max) : ''; }
  function nombreSur(v, min, max) {
    if (v === null || v === undefined || v === '') return null;
    var n = typeof v === 'number' ? v : parseFloat(v);
    return isFinite(n) && n >= min && n <= max ? n : null;
  }
  /* Lieu fourni par la carte, un lien ou le stockage : contrôlé champ par champ.
     Les coordonnées manquent quand le visiteur garde son texte sans choisir de suggestion. */
  function assainirLieu(l) {
    if (!l || typeof l !== 'object') return null;
    var lon = Array.isArray(l.coord) ? nombreSur(l.coord[0], -180, 180) : null;
    var lat = Array.isArray(l.coord) ? nombreSur(l.coord[1], -90, 90) : null;
    var libelle = texteSur(l.libelle, 140) || texteSur(l.adresse, 140);
    if (!libelle) return null;
    var cp = String(l.codePostal || '').trim();
    var insee = String(l.codeInsee || '').trim().toUpperCase();
    var precision = String(l.precision || '').trim();
    return {
      libelle: libelle,
      adresse: texteSur(l.adresse, 160),
      ville: texteSur(l.ville, 80),
      codePostal: /^\d{5}$/.test(cp) ? cp : '',
      codeInsee: /^[0-9][0-9AB]\d{3}$/.test(insee) ? insee : '',
      departement: texteSur(l.departement, 60),
      coord: lon !== null && lat !== null ? [Math.round(lon * 1e6) / 1e6, Math.round(lat * 1e6) / 1e6] : null,
      type: l.type === 'adresse' ? 'adresse' : 'lieu',
      precision: /^[a-z ]{1,20}$/.test(precision) ? precision : '',
      categorie: texteSur(l.categorie, 60),
      exterieurProbable: l.exterieurProbable === true,
      distanceKm: nombreSur(l.distanceKm, 0, 5000),
      dureeMin: nombreSur(l.dureeMin, 0, 6000),
      zone: CONFIG.deplacement[l.zone] ? l.zone : null
    };
  }

  /* Contrôle et nettoyage d'une configuration venant du stockage ou d'une adresse.
     « base » fournit les valeurs de repli (par défaut, une configuration vierge). */
  function assainir(brut, base) {
    var c = base ? Object.assign({}, base) : configVierge();
    if (!brut || typeof brut !== 'object') return c;
    function entier(v, b, defaut) { var n = parseInt(v, 10); return isNaN(n) ? defaut : borne(n, b.min, b.max); }
    function bool(v, defaut) { return v === true || v === 1 || v === '1' ? true : v === false || v === 0 || v === '0' ? false : defaut; }
    if (EVENEMENTS[brut.evenement]) c.evenement = brut.evenement;
    if (valeurConnue(CLIENTS, brut.client)) c.client = brut.client;
    c.clientManuel = bool(brut.clientManuel, c.clientManuel === true);
    c.invites = entier(brut.invites, BORNES.invites, c.invites);
    if (PROFILS_UI[brut.profilPublic] && PROFILS[brut.profilPublic]) c.profilPublic = brut.profilPublic;
    c.alcool = bool(brut.alcool, c.alcool);
    if (valeurConnue(CADRES, brut.lieu)) c.lieu = brut.lieu;
    c.cadreManuel = bool(brut.cadreManuel, c.cadreManuel === true);
    c.cadreAuto = bool(brut.cadreAuto, c.cadreAuto === true);
    c.acces = entier(brut.acces, BORNES.acces, c.acces);
    if (CONFIG.deplacement[brut.zone]) c.zone = brut.zone;
    c.zoneManuelle = bool(brut.zoneManuelle, c.zoneManuelle === true);
    if (typeof brut.ville === 'string') c.ville = texteSur(brut.ville, 80);
    if ('lieuChoisi' in brut) c.lieuChoisi = assainirLieu(brut.lieuChoisi);
    c.vipNombre = entier(brut.vipNombre, BORNES.vipNombre, c.vipNombre);
    if (NIVEAUX_VIP[brut.vipNiveau]) c.vipNiveau = brut.vipNiveau;
    c.agentsSite = entier(brut.agentsSite, BORNES.agentsSite, c.agentsSite);
    if (valeurConnue(SITES, brut.typeSite)) c.typeSite = brut.typeSite;
    if (dateValide(brut.date)) c.date = brut.date;
    if (minutesDe(brut.debut) !== null) c.debut = versHhmm(minutesDe(brut.debut));
    if (minutesDe(brut.fin) !== null) c.fin = versHhmm(minutesDe(brut.fin));
    c.jours = entier(brut.jours, BORNES.jours, c.jours);
    OPTIONS.forEach(function (o) { c[o] = bool(brut[o], c[o] === true); });
    c.bilingues = entier(brut.bilingues, BORNES.bilingues, c.bilingues);
    c.nuits = entier(brut.nuits, BORNES.nuits, c.nuits);
    c.agentsNuit = entier(brut.agentsNuit, BORNES.agentsNuit, c.agentsNuit);
    if (valeurConnue(TENUES, brut.tenue)) c.tenue = brut.tenue;
    if (!c.lieuChoisi) c.cadreAuto = false;
    return c;
  }

  /* ------------------------------------------------------------------
     5. Passerelle avec le moteur
     ------------------------------------------------------------------ */
  function versMoteur(c) {
    var type = c.evenement || TYPES[0];
    var cat = categorie(type), standard = cat === 'standard';
    var ev = EVENEMENTS[type];
    return {
      evenement: type,
      invites: standard ? c.invites : 0,            // VIP et surveillance de site : pas de dimensionnement sur le public
      profilPublic: standard ? c.profilPublic : ev.public,
      alcool: standard ? c.alcool : false,
      lieu: standard ? c.lieu : CADRES[0].valeur,
      acces: standard ? c.acces : 1,
      palpation: standard && c.palpation,
      missions: standard ? { accueil: c.accueil, flux: c.flux, biens: c.biens } : {},
      vip: cat === 'vip' ? c.vipNombre : (standard && c.optVip ? c.vipNombre : 0),
      vipNiveau: c.vipNiveau,
      bilingues: c.optBilingues ? c.bilingues : 0,
      nuitsSurveillance: standard && c.optNuit ? c.nuits : 0,
      agentsNuit: c.agentsNuit,
      agentsSite: c.agentsSite,
      date: dateValide(c.date) ? c.date : dateParDefaut(),
      debut: minutesDe(c.debut) !== null ? c.debut : ev.debut,
      fin: minutesDe(c.fin) !== null ? c.fin : ev.fin,
      jours: c.jours,
      zone: c.zone
    };
  }
  function calculSur(c) {
    if (!c.evenement) return null;
    try {
      var r = M.calculer(versMoteur(c));
      var ok = r && r.ht && r.equipe && isFinite(r.ht.min) && isFinite(r.ht.max) && isFinite(r.ttc.max) && isFinite(r.equipe.total);
      return ok ? r : null;
    } catch (e) {
      return null;
    }
  }
  /* Prix : HT d'abord pour un professionnel, TTC d'abord pour un particulier */
  function particulier() { return etat.config.client === 'particulier'; }
  function prix(r) {
    var ttc = particulier();
    return { principal: ttc ? r.ttc : r.ht, secondaire: ttc ? r.ht : r.ttc, unite: ttc ? 'TTC' : 'HT', uniteSecondaire: ttc ? 'HT' : 'TTC', facteur: ttc ? 1 + CONFIG.tva : 1 };
  }
  function montantHtml(min, max, unite) {
    if (min === max) return '<span class="estim-chiffre">' + nombre(min) + '</span> <span class="estim-unite">€' + NBSP + unite + '</span>';
    return '<span class="estim-mot">de</span> <span class="estim-chiffre">' + nombre(min) + '</span> <span class="estim-mot">à</span> <span class="estim-chiffre">' + nombre(max) + '</span> <span class="estim-unite">€' + NBSP + unite + '</span>';
  }

  /* ------------------------------------------------------------------
     6. Construction des choix (à partir du moteur)
     ------------------------------------------------------------------ */
  var MARQUE = '<span class="estim-choix__marque" aria-hidden="true">' + icone('check') + '</span>';
  function tuile(nom, valeur, titre, aide, meta) {
    return '<label class="estim-choix"><input type="radio" name="' + nom + '" value="' + echapper(valeur) + '">' +
      '<span class="estim-choix__corps">' + MARQUE +
        '<span class="estim-choix__titre">' + echapper(titre) + '</span>' +
        (aide ? '<span class="estim-choix__texte">' + echapper(aide) + '</span>' : '') +
        (meta ? '<span class="estim-choix__meta">' + meta + '</span>' : '') +
      '</span></label>';
  }
  function segment(nom, valeur, libelle, aide) {
    return '<label class="estim-segment"><input type="radio" name="' + nom + '" value="' + echapper(valeur) + '">' +
      '<span>' + echapper(libelle) + (aide ? '<small>' + echapper(aide) + '</small>' : '') + '</span></label>';
  }
  function construireChoix() {
    // Étape 1 : types d'événements, libellés et valeurs types du moteur
    el.types.innerHTML = TYPES.map(function (cleType) {
      var ev = EVENEMENTS[cleType], meta = [];
      if (ev.invites > 0) meta.push(pluriel(ev.invites, 'personne', 'personnes'));
      else if (ev.vip) meta.push(pluriel(ev.vip, 'personnalité', 'personnalités'));
      meta.push(plage(ev.debut, ev.fin));
      return tuile('evenement', cleType, ev.libelle, TYPES_UI[cleType] || '', '<span class="sr-only">Valeurs types, </span>' + echapper(capitaliser(meta.join(', '))));
    }).join('');
    el.clients.innerHTML = CLIENTS.map(function (c) { return segment('client', c.valeur, c.libelle, c.aide); }).join('');
    // Étape 2 : zones de déplacement du moteur
    el.zones.innerHTML = ZONES.map(function (z) {
      var d = CONFIG.deplacement[z];
      return tuile('zone', z, d.libelle, d.aide || '');
    }).join('');
    // Étape 3
    el.profils.innerHTML = Object.keys(PROFILS_UI).filter(function (k) { return PROFILS[k]; }).map(function (k) {
      return tuile('profilPublic', k, PROFILS[k].libelle, PROFILS_UI[k]);
    }).join('');
    el.cadres.innerHTML = CADRES.map(function (l) { return segment('lieu', l.valeur, l.libelle); }).join('');
    el.alcool.innerHTML = segment('alcool', '1', 'Oui') + segment('alcool', '0', 'Non');
    el.sites.innerHTML = SITES.map(function (s) { return segment('typeSite', s.valeur, s.libelle); }).join('');
    qq('[data-niveaux-vip]', racine).forEach(function (conteneur) {
      var nom = conteneur.getAttribute('data-niveaux-vip');
      var tuiles = conteneur.classList.contains('estim-grille');
      conteneur.innerHTML = CODES_VIP.map(function (code) {
        var n = NIVEAUX_VIP[code];
        return tuiles
          ? tuile(nom, code, n.libelle, n.texte || pluriel(n.agentsParPersonnalite, 'agent', 'agents') + ' par personnalité')
          : segment(nom, code, n.libelle);
      }).join('');
    });
    // Graduations du curseur de personnes (échelle logarithmique)
    var b = BORNES.invites, marques = [b.min];
    [100, 500, 2000].forEach(function (v) { if (v > b.min * 2 && v < b.max / 2) marques.push(v); });
    marques.push(b.max);
    el.graduations.innerHTML = marques.map(function (v) {
      return '<span style="left:' + (invitesVersCurseur(v) / 10).toFixed(2) + '%">' + nombre(v) + '</span>';
    }).join('');
    // Étape 4
    texte(el.legendeNuit, 'Heures de nuit, de ' + heureCourte(CONFIG.debutNuit * 60) + ' à ' + heureCourte(CONFIG.finNuit * 60));
    el.date.min = aujourdhui();
    el.date.max = dateMax();
    // Étape 5 : tenues
    el.tenues.innerHTML = TENUES.map(function (t) { return tuile('tenue', t.valeur, t.libelle, t.aide); }).join('');
  }
  function construirePrereglages() {
    var ev = EVENEMENTS[etat.config.evenement || TYPES[0]];
    var liste = [{ libelle: 'Horaires types', debut: ev.debut, fin: ev.fin }];
    PREREGLAGES.forEach(function (p) { if (p.debut !== ev.debut || p.fin !== ev.fin) liste.push(p); });
    remplir(el.prereglages, liste.map(function (p) {
      return '<button type="button" class="estim-prereglage" data-debut="' + p.debut + '" data-fin="' + p.fin + '" aria-pressed="false">' +
        echapper(p.libelle) + ' <small>' + plage(p.debut, p.fin) + '</small></button>';
    }).join(''));
    majPrereglages();
  }
  function majPrereglages() {
    var c = etat.config;
    qq('.estim-prereglage', el.prereglages).forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-debut') === c.debut && b.getAttribute('data-fin') === c.fin));
    });
  }

  /* Curseur logarithmique : 20 à 10 000 personnes sur une échelle de 0 à 1 000 */
  function invitesVersCurseur(n) {
    var b = BORNES.invites;
    return Math.round((Math.log(n) - Math.log(b.min)) / (Math.log(b.max) - Math.log(b.min)) * 1000);
  }
  function curseurVersInvites(v) {
    var b = BORNES.invites;
    var brut = Math.exp(Math.log(b.min) + v / 1000 * (Math.log(b.max) - Math.log(b.min)));
    var pas = brut < 100 ? 5 : brut < 500 ? 10 : brut < 2000 ? 50 : brut < 5000 ? 100 : 250;
    return borne(Math.round(brut / pas) * pas, b.min, b.max);
  }
  function majCurseur() {
    var n = etat.config.invites;
    el.curseur.value = invitesVersCurseur(n);
    el.curseur.style.setProperty('--pct', (el.curseur.value / 10) + '%');
    el.curseur.setAttribute('aria-valuetext', pluriel(n, 'personne', 'personnes'));
  }

  /* ------------------------------------------------------------------
     7. Formulaire et état
     ------------------------------------------------------------------ */
  function cocher(nom, valeur) { champs(nom).forEach(function (r) { r.checked = r.value === valeur; }); }
  function majCompteur(input) {
    var b = bornesDe(input), v = parseInt(input.value, 10), cpt = input.closest('.estim-compteur');
    if (!cpt) return;
    qq('[data-pas]', cpt).forEach(function (btn) {
      var pas = +btn.getAttribute('data-pas');
      btn.setAttribute('aria-disabled', String(isNaN(v) ? false : (pas < 0 ? v <= b.min : v >= b.max)));
    });
  }
  function ecrireFormulaire() {
    var c = etat.config;
    cocher('evenement', c.evenement);
    cocher('client', c.client);
    cocher('zone', c.zone);
    if (el.ville) el.ville.value = c.ville;
    el.invites.value = c.invites; majCurseur();
    cocher('profilPublic', c.profilPublic);
    cocher('lieu', c.lieu);
    champ('acces').value = c.acces;
    cocher('alcool', c.alcool ? '1' : '0');
    champs('vipNombre').forEach(function (i) { i.value = c.vipNombre; });
    cocher('vipNiveau', c.vipNiveau); cocher('vipNiveauOption', c.vipNiveau);
    champ('agentsSite').value = c.agentsSite;
    cocher('typeSite', c.typeSite);
    el.date.value = c.date; el.debut.value = c.debut; el.fin.value = c.fin;
    champ('jours').value = c.jours;
    OPTIONS.forEach(function (o) { champ(o).checked = c[o]; majOption(o); });
    champ('bilingues').value = c.bilingues;
    champ('nuits').value = c.nuits;
    champ('agentsNuit').value = c.agentsNuit;
    cocher('tenue', c.tenue);
    qq('.estim-compteur__valeur', el.assistant).forEach(majCompteur);
  }
  function majOption(nom) {
    var bloc = q('[data-option="' + nom + '"]', el.assistant); if (!bloc) return;
    var reglages = q('[data-reglages]', bloc);
    if (reglages) reglages.hidden = !etat.config[nom];
  }

  var COMPTEURS = { acces: 1, vipNombre: 1, agentsSite: 1, jours: 1, bilingues: 1, nuits: 1, agentsNuit: 1 };
  function surSaisie(e) {
    var cible = e.target, nom = cible.name, c = etat.config;
    if (!nom || dansCarte(cible) || !el.assistant.contains(cible)) return;
    var valide = e.type === 'change';
    if (nom === 'evenement') { if (cible.checked) choisirType(cible.value, true); return; }
    if (nom === 'client') { if (!cible.checked) return; c.client = cible.value; c.clientManuel = true; }
    else if (nom === 'zone') {
      if (!cible.checked || !CONFIG.deplacement[cible.value]) return;
      c.zone = cible.value;
      c.zoneManuelle = !!(c.lieuChoisi && c.lieuChoisi.zone && c.lieuChoisi.zone !== c.zone);
    }
    else if (nom === 'ville') c.ville = texteSur(cible.value, 80);
    else if (nom === 'invites') {
      var n = parseInt(cible.value, 10), b = BORNES.invites;
      if (valide) { n = borne(isNaN(n) ? c.invites : n, b.min, b.max); cible.value = n; }
      if (isNaN(n) || n < b.min || n > b.max) return;
      c.invites = n; majCurseur();
    }
    else if (nom === 'invites-curseur') { c.invites = curseurVersInvites(+cible.value); el.invites.value = c.invites; majCurseur(); }
    else if (COMPTEURS[nom]) {
      var bc = bornesDe(cible), v = parseInt(cible.value, 10);
      if (valide) { v = borne(isNaN(v) ? c[nom] : v, bc.min, bc.max); cible.value = v; }
      majCompteur(cible);
      if (isNaN(v) || v < bc.min || v > bc.max) return;
      c[nom] = v;
      if (nom === 'vipNombre') champs('vipNombre').forEach(function (i) { if (i !== cible) { i.value = v; majCompteur(i); } });
    }
    else if (nom === 'vipNiveau' || nom === 'vipNiveauOption') {
      if (!cible.checked) return;
      c.vipNiveau = cible.value; cocher('vipNiveau', c.vipNiveau); cocher('vipNiveauOption', c.vipNiveau);
    }
    else if (OPTIONS.indexOf(nom) >= 0) { c[nom] = cible.checked; majOption(nom); }
    else if (nom === 'alcool') { if (!cible.checked) return; c.alcool = cible.value === '1'; }
    else if (nom === 'lieu') { if (!cible.checked) return; c.lieu = cible.value; c.cadreManuel = true; c.cadreAuto = false; }
    else if (nom === 'profilPublic' || nom === 'typeSite' || nom === 'tenue') { if (cible.checked) c[nom] = cible.value; }
    else if (nom === 'date') c.date = cible.value;
    else if (nom === 'debut' || nom === 'fin') { if (minutesDe(cible.value) !== null) c[nom] = cible.value; else if (!valide) return; }
    else return;
    if (etat.etape === 'horaires' && !q('[data-erreur="horaires"]', racine).hidden) valider('horaires');
    planifierMaj();
  }

  function choisirType(type, parVisiteur) {
    var c = etat.config, ev = EVENEMENTS[type];
    if (!ev) return;
    if (c.evenement !== type) {
      // Valeurs types du moteur pour ce format, toutes modifiables
      c.evenement = type;
      c.debut = ev.debut; c.fin = ev.fin;
      if (ev.invites > 0) c.invites = borne(ev.invites, BORNES.invites.min, BORNES.invites.max);
      c.alcool = !!ev.alcool;
      if (PROFILS_UI[ev.public]) c.profilPublic = ev.public;
      c.tenue = tenueParDefaut(type);
      if (!c.clientManuel) c.client = CLIENT_SUGGERE[type] || CLIENTS[0].valeur;
      appliquerCadreDuLieu();
      ecrireFormulaire();
      if (parVisiteur) {
        remplir(el.astuce, '<span><strong>Horaires types</strong> ' + plage(c.debut, c.fin) + ', modifiables à l’étape Horaires</span>');
      }
    }
    q('[data-erreur="evenement"]', racine).hidden = true;
    adapterAuType();
    construirePrereglages();
    planifierMaj();
  }

  /* Adapte les étapes au format choisi (public, VIP, surveillance de site) */
  function adapterAuType() {
    var c = etat.config, cat = categorie(c.evenement);
    qq('[data-pour]', racine).forEach(function (b) { b.hidden = b.getAttribute('data-pour') !== cat; });
    qq('[data-pour-options]', racine).forEach(function (b) { b.hidden = b.getAttribute('data-pour-options') !== cat; });
    var tp = TEXTES_PUBLIC[cat], tl = TEXTES_LIEU[cat];
    texte(el.labelPublic, tp.label);
    remplir(el.titrePublic, tp.titre);
    texte(el.introPublic, tp.intro);
    remplir(el.titreLieu, tl.titre);
    texte(el.introLieu, carte.etat === 'indisponible' ? TEXTES_LIEU.secours : tl.intro);
    if (NOTES_TYPE[cat]) { el.noteType.hidden = false; texte(el.noteType, NOTES_TYPE[cat]); }
    else el.noteType.hidden = true;
    var ev = c.evenement ? EVENEMENTS[c.evenement] : null;
    var pointe = ev && ev.partPointe && CONFIG.acces && ev.partPointe !== CONFIG.acces.partPointe;
    texte(el.aideInvites, pointe
      ? 'Fréquentation totale attendue, les arrivées étant étalées, l’entrée est dimensionnée sur environ ' + pourcent(ev.partPointe) + ' du public à l’heure de pointe'
      : 'Nombre total de personnes attendues sur le lieu');
  }

  /* ------------------------------------------------------------------
     8. Lieu de l'événement : carte SKLPlan, sinon ville et zone
     ------------------------------------------------------------------ */
  // etat : attente, chargement, prete (module en place, carte ou repli du module), indisponible (saisie de la ville)
  var carte = { etat: 'attente', instance: null, etatPlan: '', minuterie: null };

  function copieLieu(l) { return l ? JSON.parse(JSON.stringify(l)) : null; }
  function zoneDuLieu(l) {
    if (l.zone) return l.zone;
    try {
      if (window.SKLPlan && typeof window.SKLPlan.zoneDepuis === 'function') {
        var z = window.SKLPlan.zoneDepuis({ codeInsee: l.codeInsee, codePostal: l.codePostal });
        if (CONFIG.deplacement[z]) return z;
      }
    } catch (e) { /* zone laissée au choix du visiteur */ }
    return null;
  }
  /* Nom, adresse et trajet d'un lieu, prêts à afficher */
  function nomLieu(l) { return propre(l.libelle) || propre(l.adresse); }
  function adresseLieu(l) {
    var nom = cle(l.libelle), morceaux = [];
    var adresse = propre(l.adresse), commune = propre([l.codePostal, l.ville].filter(Boolean).join(' '));
    if (adresse && nom.indexOf(cle(adresse)) < 0) morceaux.push(adresse);
    if (commune && nom.indexOf(cle(commune)) < 0 && cle(adresse).indexOf(cle(commune)) < 0) morceaux.push(commune);
    return morceaux.join(', ');
  }
  function trajetLieu(l, long) {
    var morceaux = [];
    if (l.distanceKm !== null && l.distanceKm !== undefined) morceaux.push(formaterKm(l.distanceKm));
    if (l.dureeMin !== null && l.dureeMin !== undefined) morceaux.push(formaterMinutes(l.dureeMin) + ' en voiture');
    if (!morceaux.length) return '';
    return morceaux.join(', ') + (long ? ' depuis notre siège de Lyon' : '');
  }

  function carteDisponible() { return !!(window.SKLPlan && typeof window.SKLPlan.creer === 'function'); }

  /* Création de la carte à la première ouverture de l'étape (le conteneur doit être visible).
     Dès que le module construit son cadre (recherche, fiche du lieu), il gère lui même ses replis :
     le délai de garde ne sert qu'à un module absent, bloqué ou trop lent à démarrer. */
  function preparerCarte() {
    if (carte.etat === 'prete') {
      try { if (carte.instance && carte.instance.redimensionner) carte.instance.redimensionner(); } catch (e) { /* sans incidence */ }
      return;
    }
    if (carte.etat !== 'attente') return;
    if (!carteDisponible()) { passerEnSecours(); return; }
    carte.etat = 'chargement';
    el.planEtat.hidden = false;
    var delaiDepasse = false;
    carte.minuterie = setTimeout(function () { delaiDepasse = true; passerEnSecours(); }, DELAI_CARTE);
    var promesse;
    try {
      promesse = window.SKLPlan.creer(el.planConteneur, {
        mode: 'lieu', theme: 'clair',
        recherche: true, itineraire: true, satellite: true, relief3d: true,
        geolocalisation: true, pleinEcran: true,
        valeurInitiale: copieLieu(etat.config.lieuChoisi),
        onLieu: surLieuCarte,
        onEtat: surEtatCarte
      });
    } catch (e) { promesse = Promise.reject(e); }
    Promise.resolve(promesse).then(function (instance) {
      clearTimeout(carte.minuterie);
      if (!instance) { passerEnSecours(); return; }
      carte.instance = instance;
      carte.etat = 'prete';
      // Arrivée tardive après la bascule sur la saisie de la ville : la carte reprend sa place
      el.planCadre.classList.remove('est-indisponible');
      el.secours.hidden = true;
      el.planEtat.hidden = true;
      adapterAuType();
      rendreLieu();
      if (delaiDepasse && instance.definirLieu) {
        try { instance.definirLieu(copieLieu(etat.config.lieuChoisi)); } catch (e) { /* sans incidence */ }
      }
      try { if (instance.redimensionner) instance.redimensionner(); } catch (e) { /* sans incidence */ }
    }, function () {
      clearTimeout(carte.minuterie);
      passerEnSecours();
    });
  }
  function surEtatCarte(etatPlan) {
    carte.etatPlan = etatPlan;
    el.planCadre.classList.toggle('est-repli', etatPlan === 'secours');   // carte remplacée par la recherche seule
    if (etatPlan === 'chargement' || etatPlan === 'prete' || etatPlan === 'secours') {
      clearTimeout(carte.minuterie);
      el.planEtat.hidden = true;   // le module affiche son propre état de chargement
    }
  }
  function passerEnSecours() {
    if (carte.etat === 'prete') return;
    carte.etat = 'indisponible';
    el.planCadre.classList.add('est-indisponible');
    el.secours.hidden = false;
    adapterAuType();
    rendreLieu();
  }

  /* Lieu choisi sur la carte (recherche, clic sur la carte, position ou texte libre).
     La carte annonce elle même le lieu retenu ; l'annonce de l'estimation précise la zone. */
  function surLieuCarte(brut) {
    if (!brut) { retirerLieu(false); return; }
    var l = assainirLieu(brut);
    if (!l) return;
    l.zone = zoneDuLieu(l);
    var c = etat.config;
    c.lieuChoisi = l;
    if (l.zone) {
      if (c.zone !== l.zone) prefixeAnnonce = 'Zone de déplacement ' + CONFIG.deplacement[l.zone].libelle + ', déduite du lieu, ';
      c.zone = l.zone; c.zoneManuelle = false; cocher('zone', c.zone);
    }
    appliquerCadreDuLieu();
    cocher('lieu', c.lieu);
    planifierMaj();
  }
  function retirerLieu(depuisBouton) {
    var c = etat.config;
    if (!c.lieuChoisi) return;
    c.lieuChoisi = null;
    c.zoneManuelle = false;
    appliquerCadreDuLieu();
    cocher('lieu', c.lieu);
    if (depuisBouton && carte.instance && carte.instance.effacer) {
      try { carte.instance.effacer(); } catch (e) { /* sans incidence */ }
    }
    if (depuisBouton) annoncerTexte('Lieu retiré, la zone de déplacement reste choisie');
    planifierMaj();
  }
  /* Cadre suggéré par le lieu : présélectionné tant que le visiteur n'a pas choisi
     lui même, jamais modifié en silence (un message l'indique à l'étape Public) */
  function appliquerCadreDuLieu() {
    var c = etat.config, l = c.lieuChoisi;
    var standard = categorie(c.evenement) === 'standard';
    if (l && l.exterieurProbable && standard && !c.cadreManuel && c.lieu === 'interieur') { c.lieu = 'exterieur'; c.cadreAuto = true; }
    else if (c.cadreAuto && (!l || !l.exterieurProbable)) { c.lieu = 'interieur'; c.cadreAuto = false; }
  }

  /* Sous la carte : la zone de déplacement et ce que le lieu change à l'estimation.
     Le nom, l'adresse et le trajet s'affichent dans la fiche de la carte ; la fiche de la page
     ne sert que si la carte est indisponible (lieu repris d'un lien ou d'une sauvegarde). */
  function rendreLieu() {
    var c = etat.config, l = c.lieuChoisi;
    var secours = carte.etat === 'indisponible';
    el.lieuChoisi.hidden = !l || !secours;
    if (l && secours) {
      texte(el.lieuNom, nomLieu(l));
      var adresse = adresseLieu(l);
      texte(el.lieuAdresse, adresse);
      el.lieuAdresse.hidden = !adresse;
      var trajet = trajetLieu(l, true);
      remplir(el.lieuTrajet, trajet ? icone('voiture') + '<span>' + echapper(trajet) + '</span>' : '');
      el.lieuTrajet.hidden = !trajet;
    }
    var note = '';
    if (l && l.exterieurProbable && categorie(c.evenement) === 'standard') {
      if (c.cadreAuto && c.lieu === 'exterieur') note = 'Lieu probablement en plein air, le cadre Plein air est présélectionné pour l’estimation, modifiable à l’étape Public';
      else if (c.lieu === 'interieur') note = 'Lieu probablement en plein air, vous avez indiqué un cadre intérieur, à vérifier à l’étape Public';
    }
    remplir(el.lieuExterieur, note ? icone('info') + '<span>' + echapper(note) + '</span>' : '');
    el.lieuExterieur.hidden = !note;
    // Origine de la zone de déplacement
    var origine = '';
    if (l && l.zone && !c.zoneManuelle) origine = 'Déduite du lieu choisi, modifiable';
    else if (l && l.zone) origine = 'Choisie par vos soins, le lieu relève de la zone ' + CONFIG.deplacement[l.zone].libelle;
    else if (l) origine = 'À choisir, elle n’a pas pu être déduite du lieu';
    else if (!secours) origine = 'Lieu facultatif, la zone suffit pour estimer les frais de déplacement';
    texte(el.zoneOrigine, origine);
  }

  /* Message du cadre suggéré, à l'étape Public */
  function rendreSuggestionCadre() {
    var c = etat.config, l = c.lieuChoisi, html = '';
    if (l && l.exterieurProbable && categorie(c.evenement) === 'standard') {
      if (c.cadreAuto && c.lieu === 'exterieur') {
        html = '<span>Plein air retenu d’après le lieu choisi</span><button type="button" class="estim-lien" data-cadre="interieur">Garder l’intérieur</button>';
      } else if (c.lieu === 'interieur') {
        html = '<span>Le lieu choisi semble en plein air</span><button type="button" class="estim-lien" data-cadre="exterieur">Retenir le plein air</button>';
      }
    }
    remplir(el.suggestionCadre, html);
    el.suggestionCadre.hidden = !html;
  }

  /* ------------------------------------------------------------------
     9. Mise à jour (regroupée sur une image d'animation)
     ------------------------------------------------------------------ */
  var majPrevue = false;
  function planifierMaj() {
    if (majPrevue) return;
    majPrevue = true;
    requestAnimationFrame(function () { majPrevue = false; majTout(); });
  }
  function majTout() {
    dernier = calculSur(etat.config);
    rendreRecap(dernier);
    rendreLieu();
    var n = etat.etape;
    if (n === 'public') rendrePublic(dernier);
    if (n === 'horaires') rendreHoraires(dernier);
    if (n === 'missions') rendreMissions(dernier);
    if (n === 'resultat') rendreResultat(dernier);
    sauvegarder();
  }

  /* ------------------------------------------------------------------
     10. Navigation entre les étapes
     ------------------------------------------------------------------ */
  function erreurHoraires() {
    var c = etat.config;
    if (!dateValide(c.date)) return { texte: 'Indiquez la date de votre événement', champ: el.date };
    if (c.date < aujourdhui()) return { texte: 'Cette date est passée, choisissez une date à venir', champ: el.date };
    if (c.date > dateMax()) return { texte: 'Choisissez une date dans les trois prochaines années', champ: el.date };
    if (minutesDe(el.debut.value) === null) return { texte: 'Indiquez l’heure de début', champ: el.debut };
    if (minutesDe(el.fin.value) === null) return { texte: 'Indiquez l’heure de fin', champ: el.fin };
    var r = calculSur(c);
    if (r && r.delaiHeures !== null && r.delaiHeures < 0) return { texte: 'Cet horaire de début est passé, choisissez un horaire à venir', champ: el.debut };
    return null;
  }
  function valider(nom, focaliser) {
    if (nom === 'evenement') {
      var ok = !!etat.config.evenement;
      q('[data-erreur="evenement"]', racine).hidden = ok;
      if (!ok && focaliser) { var premier = champ('evenement'); if (premier) premier.focus(); }
      return ok;
    }
    if (nom === 'horaires') {
      var err = erreurHoraires(), bloc = q('[data-erreur="horaires"]', racine);
      bloc.hidden = !err;
      if (err) { texte(el.erreurTexteHoraires, err.texte); if (focaliser) err.champ.focus(); }
      return !err;
    }
    return true;
  }

  function allerA(nom, options) {
    options = options || {};
    var cible = rang(nom);
    if (nom === etat.etape && !options.force) return;
    if (cible > rang(etat.etape)) {
      // En avançant, chaque étape franchie doit être complète
      for (var i = 0; i < cible; i++) {
        var etape = ETAPES[i];
        if (!valider(etape)) {
          if (etape !== etat.etape) afficherEtape(etape, { apres: valider.bind(null, etape, true) });
          else valider(etape, true);
          return;
        }
      }
    }
    afficherEtape(nom, options);
  }
  function suivante() { allerA(ETAPES[Math.min(ETAPES.length - 1, rang(etat.etape) + 1)]); }
  function precedente() { allerA(ETAPES[Math.max(0, rang(etat.etape) - 1)]); }

  function afficherEtape(nom, options) {
    options = options || {};
    etat.etape = nom;
    etat.etapeMax = Math.max(etat.etapeMax, rang(nom));
    if (el.restauration && !options.initial) el.restauration.hidden = true;
    racine.setAttribute('data-etape', nom);
    document.body.classList.toggle('estim-sur-resultat', nom === 'resultat');
    el.assistant.hidden = nom === 'resultat';
    qq('[data-panneau]', racine).forEach(function (p) { p.hidden = p.getAttribute('data-panneau') !== nom; });
    if (nom === 'resultat') basculerRecap(false);
    majIndicateur();
    majTout();
    if (nom === 'lieu') preparerCarte();
    if (nom === 'horaires') rendreHoraires(dernier);   // la frise a besoin de sa largeur réelle
    if (!options.initial) defilerEtFocaliser(nom);
    if (options.apres) options.apres();
  }
  function defilerEtFocaliser(nom, instantane) {
    var entete = q('.entete'), hauteur = entete ? entete.getBoundingClientRect().height : 80;
    var cible = el.principal.getBoundingClientRect().top + window.pageYOffset - hauteur - 16;
    if (Math.abs(window.pageYOffset - cible) > 24) window.scrollTo({ top: cible, behavior: reduit() || instantane ? 'auto' : 'smooth' });
    var titre = q('#estim-titre-' + nom);
    if (!titre) return;
    try { titre.focus({ preventScroll: true }); } catch (e) { titre.focus(); }
  }
  var LIBELLES_ETAPES = { evenement: 'Événement', lieu: 'Lieu', horaires: 'Horaires', missions: 'Missions', resultat: 'Estimation' };
  function libelleEtape(nom) { return nom === 'public' ? TEXTES_PUBLIC[categorie(etat.config.evenement)].label : LIBELLES_ETAPES[nom]; }
  function majIndicateur() {
    var courant = rang(etat.etape);
    el.etapes.forEach(function (b) {
      var nom = b.getAttribute('data-aller'), i = rang(nom);
      var courante = i === courant, faite = !courante && i <= etat.etapeMax && i < NB_QUESTIONS;
      b.classList.toggle('est-courante', courante);
      b.classList.toggle('est-faite', faite);
      b.disabled = i > etat.etapeMax;
      if (courante) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
      var sr = q('[data-etat-etape]', b);
      if (sr) sr.textContent = courante ? ', étape en cours' : faite ? ', déjà renseignée' : i > etat.etapeMax ? ', à venir' : '';
    });
    if (etat.etape === 'resultat') {
      texte(el.compteurEtape, 'Votre estimation');
      texte(el.compteurLibelle, 'Prête');
    } else {
      texte(el.compteurEtape, 'Étape ' + (courant + 1) + ' sur ' + NB_QUESTIONS);
      texte(el.compteurLibelle, libelleEtape(etat.etape));
    }
    el.progression.style.setProperty('--progression', String(Math.min(1, (courant + 1) / NB_QUESTIONS)));
    texte(el.libelleSuivant, etat.etape === 'missions' ? 'Voir mon estimation' : 'Continuer');
  }

  /* ------------------------------------------------------------------
     11. Rendu des étapes Public, Horaires et Missions
     ------------------------------------------------------------------ */
  function rendrePublic(r) {
    var c = etat.config;
    if (categorie(c.evenement) === 'standard') {
      texte(el.aideAcces, 'Chaque entrée compte au moins une file de contrôle' +
        (r && r.equipe.files ? ', pour ' + pluriel(c.invites, 'personne', 'personnes') + ' nous prévoyons ' + pluriel(r.equipe.files, 'file', 'files') + ' à l’heure de pointe' : ''));
    }
    rendreSuggestionCadre();
  }

  /* Ce que l'analyse de la vacation révèle (nuit, dimanche, jour férié, urgence) */
  function detecter(r, c) {
    var liste = [];
    if (!r) return liste;
    var maj = CONFIG.majorations;
    if (r.urgence) {
      var forte = CONFIG.delaiUrgenceForteHeures && r.delaiHeures < CONFIG.delaiUrgenceForteHeures;
      var delai = forte ? CONFIG.delaiUrgenceForteHeures : CONFIG.delaiUrgenceHeures;
      var taux = r.urgenceTaux || maj.urgence;
      liste.push({ icone: 'sablier', mini: true, titre: 'Mobilisation express',
        texte: 'Début dans moins de ' + delai + NBSP + 'h, +' + pourcent(taux) + ' sur le personnel', court: 'Mobilisation express', valeur: '+' + pourcent(taux) });
    }
    if (passeMinuit(c)) {
      liste.push({ icone: 'horloge', titre: 'Passage de minuit',
        texte: 'Fin le ' + formaterDate(decalerIso(c.date, 1), F_DATE_SANS_ANNEE) + ' à ' + heureTexte(c.fin) });
    }
    if (r.heures.nuit > 0) {
      liste.push({ icone: 'lune', mini: true, titre: formaterDuree(r.heures.nuit / r.jours) + ' de nuit' + (r.jours > 1 ? ' par jour' : ''),
        texte: 'De ' + heureCourte(CONFIG.debutNuit * 60) + ' à ' + heureCourte(CONFIG.finNuit * 60) + ', heures majorées de ' + pourcent(maj.nuit),
        court: 'Heures de nuit', valeur: '+' + pourcent(maj.nuit) });
    }
    var dimanches = [], feries = [];
    Object.keys(r.heures.joursParticuliers || {}).sort().forEach(function (iso) {
      var f = ferieDe(iso);
      if (f) feries.push({ iso: iso, nom: f.nom });
      if (dateUtc(iso).getUTCDay() === 0) dimanches.push(iso);
    });
    if (r.heures.dimanche > 0 && dimanches.length) {
      var cumul = dimanches.some(function (iso) { return !!ferieDe(iso); });
      liste.push({ icone: 'calendrier', mini: true,
        titre: dimanches.length > 1 ? dimanches.length + ' dimanches' : capitaliser(formaterDate(dimanches[0], F_DATE_SANS_ANNEE)),
        texte: formaterDuree(r.heures.dimanche) + ' majorées de ' + pourcent(maj.dimanche) + (cumul ? ', en plus du jour férié' : ''),
        court: 'Dimanche', valeur: '+' + pourcent(maj.dimanche) });
    }
    feries.forEach(function (f) {
      var premierMai = f.iso.slice(5) === '05-01';
      var part = premierMai ? maj.premierMai : maj.ferie;
      liste.push({ icone: 'calendrier', mini: true,
        titre: (premierMai ? '1er mai, ' : 'Jour férié, ') + f.nom,
        texte: capitaliser(formaterDate(f.iso, F_DATE_SANS_ANNEE)) + ', heures majorées de ' + pourcent(part),
        court: premierMai ? '1er mai' : f.nom, valeur: '+' + pourcent(part) });
    });
    if (r.heures.complement > 0) {
      liste.push({ icone: 'horloge', titre: 'Vacation minimale de ' + CONFIG.minimumHeuresVacation + NBSP + 'h',
        texte: formaterDuree(r.heures.reellesParVacation) + ' de présence, facturées ' + CONFIG.minimumHeuresVacation + NBSP + 'h par agent selon la convention collective' });
    }
    if (r.releve) {
      liste.push({ icone: 'equipe', titre: 'Relève des équipes',
        texte: 'Plus de ' + CONFIG.dureeMaxVacation + NBSP + 'h de vacation, deux agents se succèdent sur chaque poste' });
    }
    if (r.jours > 1) {
      liste.push({ icone: 'calendrier', neutre: true, titre: r.jours + ' jours consécutifs',
        texte: 'Du ' + formaterDate(c.date, F_DATE_SANS_ANNEE) + ' au ' + formaterDate(decalerIso(c.date, r.jours - 1), F_DATE_SANS_ANNEE) });
    }
    if (!r.urgence && !r.heures.nuit && !r.heures.dimanche && !r.heures.ferie && !r.heures.premierMai) {
      liste.push({ icone: 'check', neutre: true, titre: 'Aucune majoration horaire', texte: 'Ni nuit, ni dimanche, ni jour férié' });
    }
    return liste;
  }
  function relevesHtml(liste) {
    return liste.map(function (p) {
      return '<li class="estim-releve' + (p.neutre ? ' estim-releve--neutre' : '') + '">' + icone(p.icone) +
        '<strong>' + echapper(p.titre) + '</strong><span>' + echapper(p.texte) + '</span></li>';
    }).join('');
  }

  function rendreHoraires(r) {
    var c = etat.config;
    var f = dateValide(c.date) ? ferieDe(c.date) : null;
    texte(el.dateLettres, dateValide(c.date) ? capitaliser(formaterDate(c.date)) + (f ? ', ' + f.nom : '') : '');
    majPrereglages();
    remplir(el.detection, relevesHtml(detecter(r, c)));
    rendreFrise(r, c);
  }

  /* Frise horaire : mise en place, prestation, plages de nuit et changement de jour */
  function rendreFrise(r, c) {
    var d0 = minutesDe(c.debut), d1 = minutesDe(c.fin);
    if (!r || d0 === null || d1 === null || !dateValide(c.date)) { remplir(el.frise, ''); texte(el.friseResume, ''); return; }
    var mep = Math.round((r.heures.miseEnPlace || 0) * 60);
    var S = d0, E = d1 <= d0 ? d1 + 1440 : d1, A = S - mep;
    // Fenêtre : heures pleines, une heure de marge de chaque côté, 8 h au minimum
    var W0 = Math.floor((A - 60) / 60) * 60, W1 = Math.ceil((E + 60) / 60) * 60;
    if (W1 - W0 < 480) { var manque = 480 - (W1 - W0); W0 -= Math.floor(manque / 120) * 60; W1 = W0 + 480; }
    var L = W1 - W0;
    function pos(m) { return ((m - W0) / L * 100).toFixed(3) + '%'; }
    function larg(a, b) { return ((b - a) / L * 100).toFixed(3) + '%'; }

    var jours = '', j0 = Math.floor(W0 / 1440), j1 = Math.floor((W1 - 1) / 1440);
    for (var j = j0; j <= j1; j++) {
      var a = Math.max(W0, j * 1440), b = Math.min(W1, (j + 1) * 1440), part = (b - a) / L;
      var iso = decalerIso(c.date, j), f = ferieDe(iso), dim = dateUtc(iso).getUTCDay() === 0;
      var lib = part > 0.34 ? capitaliser(formaterDate(iso, F_DATE_SANS_ANNEE)) + (f ? ', ' + f.nom : '') : part > 0.12 ? capitaliser(F_JOUR.format(dateUtc(iso))) : '';
      jours += '<span class="estim-frise__jour' + (f || dim ? ' estim-frise__jour--majore' : '') + '" style="left:' + pos(a) + ';width:' + larg(a, b) + '">' + echapper(lib) + '</span>';
    }
    var piste = '', dn = CONFIG.debutNuit * 60, fn = CONFIG.finNuit * 60;
    for (var k = j0 - 1; k <= j1; k++) {
      var na = k * 1440 + dn, nb = dn > fn ? (k + 1) * 1440 + fn : k * 1440 + fn;
      var a2 = Math.max(W0, na), b2 = Math.min(W1, nb);
      if (b2 > a2) piste += '<span class="estim-frise__nuit" style="left:' + pos(a2) + ';width:' + larg(a2, b2) + '">' +
        ((b2 - a2) / L > 0.14 ? '<span class="estim-frise__nuit-label">' + icone('lune') + 'Nuit</span>' : '') + '</span>';
    }
    for (var m = Math.ceil((W0 + 1) / 1440) * 1440; m < W1; m += 1440) piste += '<span class="estim-frise__minuit" style="left:' + pos(m) + '"></span>';
    if (mep > 0) piste += '<span class="estim-frise__mep" style="left:' + pos(A) + ';width:' + larg(A, S) + '"></span>';
    piste += '<span class="estim-frise__vacation' + ((E - S) / L < 0.3 ? ' est-etroit' : '') + '" style="left:' + pos(S) + ';width:' + larg(S, E) + '">' +
      '<span>' + heure(c.debut) + '</span><span>' + heure(c.fin) + '</span></span>';

    // Graduations : densité adaptée à la largeur disponible
    var largeur = el.frise.clientWidth || 640, pxParHeure = largeur / (L / 60);
    var pasH = [1, 2, 3, 4, 6].filter(function (p) { return p * pxParHeure >= 46; })[0] || 6;
    var grads = '';
    for (var t = Math.ceil(W0 / (pasH * 60)) * pasH * 60; t <= W1; t += pasH * 60) {
      var p = (t - W0) / L;
      if (p < 0.03 || p > 0.97) continue;
      var hj = ((t % 1440) + 1440) % 1440;
      grads += '<span class="estim-frise__graduation' + (hj === 0 ? ' estim-frise__graduation--minuit' : '') + '" style="left:' + pos(t) + '">' + heureCourte(hj) + '</span>';
    }
    remplir(el.frise, '<div class="estim-frise__jours">' + jours + '</div><div class="estim-frise__piste">' + piste + '</div><div class="estim-frise__graduations">' + grads + '</div>');
    var nuitParJour = r.heures.nuit / r.jours;
    el.frise.setAttribute('aria-label', 'Frise horaire, ' + (mep ? 'mise en place à ' + heureCourte(A) + ', ' : '') +
      'prestation ' + plage(c.debut, c.fin) + (E > 1440 ? ' le lendemain' : '') +
      (nuitParJour ? ', dont ' + formaterDuree(nuitParJour) + ' en heures de nuit' : ''));
    if (el.legendeMep) el.legendeMep.hidden = !mep;
    texte(el.friseResume, capitaliser(texteHeures(r)) + (r.jours > 1 ? ', sur ' + r.jours + ' jours' : ''));
  }

  /* Impact de chaque mission : le moteur calcule l'estimation avec et sans */
  function rendreMissions(r) {
    var c = etat.config;
    var niveau = NIVEAUX_VIP[c.vipNiveau];
    if (el.aideVipOption && niveau) {
      texte(el.aideVipOption, pluriel(niveau.agentsParPersonnalite, 'agent', 'agents') + ' par personnalité, soit ' + pluriel(niveau.agentsParPersonnalite * c.vipNombre, 'agent', 'agents') + ' en tout');
    }
    if (!r) return;
    OPTIONS.forEach(function (nom) {
      var bloc = q('[data-option="' + nom + '"]', el.assistant);
      if (!bloc || bloc.hidden) return;
      var avec = Object.assign({}, c), sans = Object.assign({}, c);
      avec[nom] = true; sans[nom] = false;
      var ra = calculSur(avec), rs = calculSur(sans), sortie = q('[data-impact]', bloc);
      if (!ra || !rs || !sortie) return;
      var dAgents = effectif(ra.equipe) - effectif(rs.equipe);
      var pa = prix(ra), ps = prix(rs), dPrix = pa.principal.typ - ps.principal.typ;
      var morceaux = [];
      if (dAgents > 0) morceaux.push('+' + pluriel(dAgents, nom === 'optNuit' ? 'agent de nuit' : 'agent', nom === 'optNuit' ? 'agents de nuit' : 'agents'));
      if (dPrix > 0) morceaux.push('environ +' + euros(dPrix) + NBSP + pa.unite);
      var t = morceaux.length ? morceaux.join(', ') : 'Couvert par l’équipe prévue';
      texte(sortie, c[nom] ? 'Inclus, ' + minuscule(t) : t);
    });
  }

  /* ------------------------------------------------------------------
     12. Équipe : textes et pictogrammes
     ------------------------------------------------------------------ */
  var SILHOUETTE = '<svg aria-hidden="true" focusable="false"><use href="#estim-silhouette"/></svg>';
  function unitesEquipe(e) {
    var roles = [
      { role: 'coordinateur', n: e.coordinateurs },
      { role: 'chef', n: e.chefsEquipe },
      { role: 'agent', n: e.agents },
      { role: 'vip', n: e.vip },
      { role: 'nuit', n: e.rondiers }
    ];
    var unites = [];
    roles.forEach(function (r) {
      var n = r.n || 0, groupes = n > SEUIL_GROUPE ? Math.floor(n / TAILLE_GROUPE) : 0, reste = n - groupes * TAILLE_GROUPE;
      for (var g = 0; g < groupes; g++) unites.push({ role: r.role, groupe: TAILLE_GROUPE });
      for (var i = 0; i < reste; i++) unites.push({ role: r.role, groupe: 0 });
    });
    return unites;
  }
  function pictoHtml(u) {
    var contenu = u.groupe ? SILHOUETTE + SILHOUETTE + SILHOUETTE + '<b>×' + u.groupe + '</b>' : SILHOUETTE;
    return '<span class="estim-picto estim-picto--' + u.role + (u.groupe ? ' estim-picto--groupe' : '') + '">' + contenu + '</span>';
  }
  function pictosHtml(e) { return unitesEquipe(e).map(pictoHtml).join(''); }
  function pictosFantomes() { return [0, 1, 2].map(function () { return '<span class="estim-picto estim-picto--fantome">' + SILHOUETTE + '</span>'; }).join(''); }
  function effectif(e) { return e.total + (e.rondiers || 0); }
  function nomAgents(cat) { return cat === 'site' ? NOMS_POSTES.rondier : NOMS_POSTES.agent; }
  /* « 10 agents de sécurité, 1 chef d’équipe et 1 responsable de dispositif » */
  function libellesEquipe(e, cat) {
    var parts = [];
    if (e.agents) parts.push(pluriel(e.agents, nomAgents(cat)[0], nomAgents(cat)[1]));
    if (e.chefsEquipe) parts.push(pluriel(e.chefsEquipe, NOMS_POSTES.chefEquipe[0], NOMS_POSTES.chefEquipe[1]));
    if (e.coordinateurs) parts.push(pluriel(e.coordinateurs, NOMS_POSTES.coordinateur[0], NOMS_POSTES.coordinateur[1]));
    if (e.vip) parts.push(pluriel(e.vip, NOMS_POSTES.vip[0], NOMS_POSTES.vip[1]));
    if (e.rondiers) parts.push(pluriel(e.rondiers, 'agent de nuit', 'agents de nuit'));
    var dont = [];
    if (e.feminins) dont.push(pluriel(e.feminins, 'agente', 'agentes') + ' pour les palpations');
    if (e.bilingues) dont.push(pluriel(e.bilingues, 'agent bilingue', 'agents bilingues'));
    return enumerer(parts) + (dont.length ? ', dont ' + enumerer(dont) : '');
  }
  function compositionHtml(r, c) {
    var e = r.equipe, cat = categorie(c.evenement), lignes = [];
    function ligne(role, n, noms, dont) {
      return '<li>' + pictoHtml({ role: role, groupe: 0 }) +
        '<span><strong>' + nombre(n) + '</strong> ' + (n > 1 ? noms[1] : noms[0]) + (dont ? '<span class="estim-composition__dont">' + dont + '</span>' : '') + '</span></li>';
    }
    if (e.agents) lignes.push(ligne('agent', e.agents, nomAgents(cat),
      e.feminins ? 'Dont ' + pluriel(e.feminins, 'agente', 'agentes') + ' pour les palpations' : (e.files ? capitaliser(pluriel(e.files, 'file', 'files')) + ' de contrôle à l’entrée' : '')));
    if (e.chefsEquipe) lignes.push(ligne('chef', e.chefsEquipe, NOMS_POSTES.chefEquipe, 'Coordination des postes'));
    if (e.coordinateurs) lignes.push(ligne('coordinateur', e.coordinateurs, NOMS_POSTES.coordinateur, 'Votre interlocuteur unique le jour J'));
    if (e.vip) {
      var nv = NIVEAUX_VIP[c.vipNiveau];
      lignes.push(ligne('vip', e.vip, NOMS_POSTES.vip, (nv ? nv.libelle + ', ' : '') + pluriel(c.vipNombre, 'personnalité', 'personnalités')));
    }
    if (e.rondiers) lignes.push(ligne('nuit', e.rondiers, ['agent de surveillance de nuit', 'agents de surveillance de nuit'], capitaliser(pluriel(c.nuits, 'nuit', 'nuits')) + ' de montage et de démontage'));
    if (e.bilingues) lignes.push('<li>' + icone('equipe') + '<span>Dont <strong>' + nombre(e.bilingues) + '</strong> ' + (e.bilingues > 1 ? 'agents bilingues' : 'agent bilingue') + '</span></li>');
    if (r.releve) lignes.push('<li>' + icone('horloge') + '<span>Relève organisée, deux agents se succèdent sur chaque poste</span></li>');
    return lignes.join('');
  }
  function rangNiveau(r) { return r ? ({ essentiel: 1, renforce: 2, haute: 3 }[r.niveau.code] || 1) : 0; }
  function resumePublic(c) {
    var cat = categorie(c.evenement), morceaux = [];
    if (cat === 'standard') {
      morceaux.push(pluriel(c.invites, 'personne', 'personnes'));
      if (PROFILS[c.profilPublic]) morceaux.push(minuscule(PROFILS[c.profilPublic].libelle));
      if (c.alcool) morceaux.push('avec alcool');
    } else if (cat === 'vip') {
      morceaux.push(pluriel(c.vipNombre, 'personnalité', 'personnalités'));
      if (NIVEAUX_VIP[c.vipNiveau]) morceaux.push(minuscule(NIVEAUX_VIP[c.vipNiveau].libelle));
    } else {
      morceaux.push(libelleDe(SITES, c.typeSite));
      morceaux.push(pluriel(c.agentsSite, 'agent', 'agents'));
    }
    return capitaliser(morceaux.join(', '));
  }
  /* Où : nom du lieu choisi, sinon la ville et la zone */
  function texteOu(c) {
    if (c.lieuChoisi) return nomLieu(c.lieuChoisi);
    var z = CONFIG.deplacement[c.zone];
    return c.ville ? propre(c.ville) : (z ? z.libelle : '');
  }
  function texteDate(c) { return capitaliser(formaterDate(c.date)) + (c.jours > 1 ? ', ' + c.jours + ' jours' : ''); }
  // Au delà de la durée maximale d'une vacation, deux agents se relaient :
  // la durée de présence s'entend alors par poste, et non par agent.
  function parQui(r) { return r.releve ? 'par poste, en relève' : 'par agent'; }
  function texteHeures(r) {
    var h = r.heures;
    return formaterDuree(h.reellesParVacation) + ' de présence ' + parQui(r) + (r.jours > 1 ? ' et par jour' : '') +
      (h.miseEnPlace ? ', mise en place incluse' : '') +
      (h.complement > 0 ? ', facturées ' + CONFIG.minimumHeuresVacation + NBSP + 'h' : '');
  }

  /* ------------------------------------------------------------------
     13. Récapitulatif en direct
     ------------------------------------------------------------------ */
  var derniereAnnonce = '', minuterieAnnonce = null, prefixeAnnonce = '';
  function annoncer(t) {
    t = capitaliser(t);
    if (t === derniereAnnonce) return;
    derniereAnnonce = t;
    clearTimeout(minuterieAnnonce);
    minuterieAnnonce = setTimeout(function () { el.annonce.textContent = t; }, 900);
  }
  function annoncerTexte(t) { clearTimeout(minuterieAnnonce); derniereAnnonce = t; el.annonce.textContent = t; }

  var budgetAffiche = '';
  function rendreRecap(r) {
    var c = etat.config, vide = !r;
    el.recap.classList.toggle('est-vide', vide);
    texte(el.recapType, c.evenement ? EVENEMENTS[c.evenement].libelle : 'À choisir');
    texte(el.recapMeta, c.evenement ? resumePublic(c) : 'Choisissez un type d’événement pour commencer');

    // Lieu : nom et trajet, ou la zone de déplacement
    var lieuVisible = !!c.evenement && etat.etapeMax >= rang('lieu');
    el.recapLieuBloc.hidden = !lieuVisible;
    if (lieuVisible) {
      var z = CONFIG.deplacement[c.zone];
      texte(el.recapLieu, texteOu(c));
      var details = c.lieuChoisi ? [trajetLieu(c.lieuChoisi), z ? z.libelle : ''] : [z ? (c.ville ? z.libelle : z.aide) : ''];
      texte(el.recapTrajet, details.filter(Boolean).join(', '));
    }
    var quandVisible = !!c.evenement && etat.etapeMax >= rang('horaires') && dateValide(c.date);
    el.recapQuandBloc.hidden = !quandVisible;
    if (quandVisible) {
      texte(el.recapQuand, texteDate(c));
      texte(el.recapHeures, capitaliser(plage(c.debut, c.fin)) + (passeMinuit(c) ? ', fin le lendemain' : ''));
    }

    if (vide) {
      remplir(el.recapTotal, '');
      remplir(el.recapPictos, pictosFantomes());
      texte(el.recapEquipe, 'L’équipe apparaît ici');
      el.recapJauge.setAttribute('data-rang', '0');
      texte(el.recapNiveau, '');
      remplir(el.recapFourchette, 'Dès le choix de l’événement');
      texte(el.recapTtc, '');
      remplir(el.recapPuces, '');
      texte(el.barreAgents, 'Votre estimation');
      remplir(el.barreBudget, 'Choisissez votre événement');
      budgetAffiche = '';
      return;
    }
    var e = r.equipe, cat = categorie(c.evenement), p = prix(r), n = effectif(e);
    remplir(el.recapTotal, nombre(n) + ' <small>' + (n > 1 ? 'agents' : 'agent') + '</small>');
    remplir(el.recapPictos, pictosHtml(e));
    texte(el.recapEquipe, capitaliser(libellesEquipe(e, cat)));
    el.recapJauge.setAttribute('data-rang', String(rangNiveau(r)));
    texte(el.recapNiveau, 'Dispositif ' + r.niveau.libelle.toLowerCase());
    var budget = montantHtml(p.principal.min, p.principal.max, p.unite);
    if (remplir(el.recapFourchette, budget) && budgetAffiche && !reduit()) {
      el.recapFourchette.classList.remove('estim-budget-maj'); void el.recapFourchette.offsetWidth; el.recapFourchette.classList.add('estim-budget-maj');
    }
    budgetAffiche = budget;
    texte(el.recapTtc, 'Soit ' + fourchette(p.secondaire.min, p.secondaire.max) + NBSP + p.uniteSecondaire + ', montant typique ' + euros(p.principal.typ) + NBSP + p.unite);
    remplir(el.recapPuces, detecter(r, c).filter(function (x) { return x.mini; }).map(function (x) {
      return '<li><span>' + echapper(x.court) + '</span><b>' + echapper(x.valeur) + '</b></li>';
    }).join(''));
    texte(el.barreAgents, pluriel(n, 'agent', 'agents'));
    remplir(el.barreBudget, '<b>' + fourchette(p.principal.min, p.principal.max) + NBSP + p.unite + '</b>');
    annoncer(prefixeAnnonce + 'estimation mise à jour, ' + pluriel(n, 'agent', 'agents') + ', ' + fourchette(p.principal.min, p.principal.max) + NBSP + p.unite);
    prefixeAnnonce = '';
  }

  /* ------------------------------------------------------------------
     14. Écran de résultat
     ------------------------------------------------------------------ */
  function lignesDemande(c) {
    var cat = categorie(c.evenement), z = CONFIG.deplacement[c.zone], lignes = [];
    lignes.push({ dt: 'Événement', dd: EVENEMENTS[c.evenement].libelle, petit: libelleDe(CLIENTS, c.client) + ', prix ' + (particulier() ? 'TTC' : 'HT'), etape: 'evenement' });
    if (c.lieuChoisi) {
      lignes.push({ dt: 'Lieu', dd: nomLieu(c.lieuChoisi), petit: [adresseLieu(c.lieuChoisi), trajetLieu(c.lieuChoisi)].filter(Boolean).join(', '), etape: 'lieu' });
    } else if (c.ville) {
      lignes.push({ dt: 'Lieu', dd: propre(c.ville), etape: 'lieu' });
    }
    lignes.push({ dt: 'Déplacement', dd: z ? z.libelle : '', petit: z ? z.aide : '', etape: 'lieu' });
    if (cat === 'standard') {
      lignes.push({ dt: 'Public', dd: pluriel(c.invites, 'personne', 'personnes') + (PROFILS[c.profilPublic] ? ', ' + minuscule(PROFILS[c.profilPublic].libelle) : ''), petit: c.alcool ? 'Avec service d’alcool' : 'Sans alcool', etape: 'public' });
      lignes.push({ dt: 'Cadre', dd: libelleDe(CADRES, c.lieu) + ', ' + pluriel(c.acces, 'entrée', 'entrées'), etape: 'public' });
    } else if (cat === 'vip') {
      lignes.push({ dt: 'Personnalités', dd: pluriel(c.vipNombre, 'personnalité', 'personnalités') + (NIVEAUX_VIP[c.vipNiveau] ? ', ' + minuscule(NIVEAUX_VIP[c.vipNiveau].libelle) : ''), etape: 'public' });
    } else {
      lignes.push({ dt: 'Site', dd: libelleDe(SITES, c.typeSite) + ', ' + pluriel(c.agentsSite, 'agent', 'agents'), etape: 'public' });
    }
    lignes.push({ dt: 'Date', dd: texteDate(c), etape: 'horaires' });
    lignes.push({ dt: 'Horaires', dd: capitaliser(plage(c.debut, c.fin)) + (passeMinuit(c) ? ', fin le lendemain' : ''), etape: 'horaires' });
    var opts = OPTIONS.filter(function (o) {
      var bloc = q('[data-option="' + o + '"]', el.assistant);
      return c[o] && bloc && !bloc.hidden;
    }).map(function (o, i) { return i ? minuscule(OPTIONS_LIBELLES[o]).replace(/vip$/, 'VIP') : OPTIONS_LIBELLES[o]; });
    lignes.push({ dt: 'Missions', dd: opts.length ? enumerer(opts) : 'Aucune option', etape: 'missions' });
    lignes.push({ dt: 'Tenue', dd: libelleDe(TENUES, c.tenue), etape: 'missions' });
    return lignes;
  }

  /* Ce qui fait le prix : postes classés du plus lourd au plus léger */
  function postesPrix(r) {
    var p = prix(r), postes = [];
    r.lignes.forEach(function (l) {
      var nom = l.libelle, detail = '';
      if (l.type === 'poste') {
        var cleTaux = null;
        Object.keys(CONFIG.taux).forEach(function (k) { if (CONFIG.taux[k].libelle === l.libelle) cleTaux = k; });
        if (cleTaux && NOMS_POSTES[cleTaux]) {
          nom = capitaliser(pluriel(l.quantite, NOMS_POSTES[cleTaux][0], NOMS_POSTES[cleTaux][1]));
          detail = formaterDuree(l.heures) + (l.quantite > 1 ? ' chacun, ' : ', ') + euros(l.taux) + NBSP + 'HT de l’heure';
        } else {
          nom = 'Surveillance de nuit';
          detail = l.detail ? capitaliser(l.detail) : '';
        }
      } else if (l.type === 'frais' && l.detail) {
        detail = capitaliser(l.detail);
      }
      postes.push({ nom: nom, detail: detail, montant: l.typ * p.facteur });
    });
    postes.sort(function (a, b) { return b.montant - a.montant; });
    if (postes.length > 7) {
      var autres = postes.slice(6).reduce(function (s, x) { return s + x.montant; }, 0);
      postes = postes.slice(0, 6).concat([{ nom: 'Autres postes', detail: '', montant: autres }]);
    }
    var total = postes.reduce(function (s, x) { return s + x.montant; }, 0) || 1;
    return postes.map(function (x) { x.part = x.montant / total; return x; });
  }
  function postesHtml(r) {
    return postesPrix(r).map(function (x) {
      var largeur = Math.max(0.5, x.part * 100).toFixed(1);
      return '<li class="estim-poste">' +
        '<span class="estim-poste__nom">' + echapper(typo(x.nom)) + (x.detail ? '<small>' + echapper(typo(x.detail)) + '</small>' : '') + '</span>' +
        '<span class="estim-poste__barre" aria-hidden="true"><span style="width:' + largeur + '%"></span></span>' +
        '<span class="estim-poste__chiffres">' + euros(Math.round(x.montant / 10) * 10) + '<small>' + pourcent(x.part) + ' du total</small></span>' +
      '</li>';
    }).join('');
  }

  /* Tableau « Détail ligne par ligne » à partir des lignes du moteur */
  var GROUPES = [
    { type: 'poste', titre: 'Personnel' },
    { type: 'majoration', titre: 'Majorations' },
    { type: 'option', titre: 'Options' },
    { type: 'frais', titre: 'Déplacement et hébergement' }
  ];
  function tableauHtml(r) {
    var corps = '';
    GROUPES.forEach(function (g) {
      var lignes = r.lignes.filter(function (l) { return l.type === g.type; });
      if (!lignes.length) return;
      corps += '<tr class="estim-tableau__groupe"><th colspan="5" scope="colgroup">' + g.titre + '</th></tr>';
      lignes.forEach(function (l) {
        var qte = l.quantite != null ? nombre(l.quantite) : '';
        var heures = l.heures != null ? formaterDuree(l.heures) : '';
        var base = l.type === 'poste' && l.taux != null ? euros(l.taux) + '/h'
          : l.type === 'option' && CONFIG.supplementBilingue ? '+' + euros(CONFIG.supplementBilingue.typ) + '/h' : '';
        var resume = [qte && heures ? qte + NBSP + '×' + NBSP + heures : qte ? pluriel(l.quantite, 'personne', 'personnes') : '', base].filter(Boolean).join(', ');
        corps += '<tr>' +
          '<td class="estim-tableau__libelle">' + echapper(typo(l.libelle)) +
            (l.detail ? '<small>' + echapper(typo(capitaliser(l.detail))) + '</small>' : '') +
            (resume ? '<span class="estim-tableau__mobile">' + echapper(resume) + '</span>' : '') + '</td>' +
          '<td class="num" data-col="qte">' + qte + '</td>' +
          '<td class="num" data-col="heures">' + heures + '</td>' +
          '<td class="num" data-col="base">' + base + '</td>' +
          '<td class="num" data-col="montant">' + fourchette(Math.round(l.bas), Math.round(l.haut)) + '</td></tr>';
      });
    });
    var tva = { min: r.ttc.min - r.ht.min, max: r.ttc.max - r.ht.max };
    var pied =
      '<tr' + (particulier() ? '' : ' class="est-principal"') + '><th scope="row" colspan="4">Total estimé HT</th><td class="num">' + fourchette(r.ht.min, r.ht.max) + '</td></tr>' +
      '<tr><th scope="row" colspan="4">TVA ' + pourcent(CONFIG.tva) + '</th><td class="num">' + fourchette(tva.min, tva.max) + '</td></tr>' +
      '<tr' + (particulier() ? ' class="est-principal"' : '') + '><th scope="row" colspan="4">Total estimé TTC</th><td class="num">' + fourchette(r.ttc.min, r.ttc.max) + '</td></tr>';
    return '<table class="estim-tableau"><caption class="sr-only">Détail du calcul de l’estimation, fourchette basse et haute</caption>' +
      '<thead><tr><th scope="col">Poste</th><th scope="col" class="num" data-col="qte">Nombre</th><th scope="col" class="num" data-col="heures">Heures</th><th scope="col" class="num" data-col="base">Taux</th><th scope="col" class="num">Montant HT</th></tr></thead>' +
      '<tbody>' + corps + '</tbody><tfoot>' + pied + '</tfoot></table>' +
      '<p class="estim-tableau__note">Montants hors taxes, fourchette basse et haute selon le profil des agents retenus, totaux arrondis à la dizaine d’euros</p>';
  }

  function notesHtml(r, balise) {
    return r.notes.map(function (nt) {
      var lignes = nt.lignes && nt.lignes.length ? nt.lignes : String(nt.texte || '').split('\n');
      return '<article class="estim-note"><' + balise + ' class="estim-note__titre">' + echapper(typo(nt.titre)) + '</' + balise + '>' +
        lignes.map(function (l) { return '<p class="estim-note__texte">' + echapper(typo(l)) + '</p>'; }).join('') + '</article>';
    }).join('');
  }

  function rendreResultat(r) {
    if (!r) return;
    var c = etat.config, e = r.equipe, p = prix(r), n = effectif(e);
    texte(el.resTitreNiveau, r.niveau.libelle.toLowerCase());
    var faits = [EVENEMENTS[c.evenement].libelle, resumePublic(c), texteDate(c), capitaliser(plage(c.debut, c.fin)), texteOu(c)];
    remplir(el.resFaits, faits.filter(Boolean).map(function (t) { return '<li>' + echapper(t) + '</li>'; }).join(''));

    remplir(el.resTotal, nombre(n) + ' <small>' + (n > 1 ? 'agents' : 'agent') + '</small>');
    remplir(el.resPictos, pictosHtml(e));
    remplir(el.resComposition, compositionHtml(r, c));
    var mep = Math.round((r.heures.miseEnPlace || 0) * 60), debutAgents = minutesDe(c.debut) - mep;
    remplir(el.resHeures, icone('horloge') + '<span><strong>' + formaterDuree(r.heures.reellesParVacation) + '</strong> de présence ' + parQui(r) +
      (r.jours > 1 ? ' et par jour, sur ' + r.jours + ' jours' : '') + ', de ' + heureCourte(debutAgents) + ' à ' + heure(c.fin) +
      (mep ? ', mise en place incluse' : '') +
      (r.heures.complement > 0 ? ', facturées ' + CONFIG.minimumHeuresVacation + NBSP + 'h' : '') +
      (r.heures.nuit ? ', dont ' + formaterDuree(r.heures.nuit / r.jours) + ' de nuit' : '') + '</span>');
    el.resJauge.setAttribute('data-rang', String(rangNiveau(r)));
    texte(el.resNiveau, 'Dispositif ' + r.niveau.libelle.toLowerCase());
    texte(el.resNiveauTexte, r.niveau.texte);

    remplir(el.resFourchette, montantHtml(p.principal.min, p.principal.max, p.unite));
    texte(el.resTypique, euros(p.principal.typ) + NBSP + p.unite);
    texte(el.resAutreLabel, particulier() ? 'Soit, hors taxes' : 'Soit, toutes taxes comprises');
    texte(el.resAutre, fourchette(p.secondaire.min, p.secondaire.max) + NBSP + p.uniteSecondaire);

    texte(el.resPrixIntro, 'Montants typiques en €' + NBSP + p.unite + ', du poste le plus important au plus léger');
    remplir(el.resPostes, postesHtml(r));
    remplir(el.resTableau, tableauHtml(r));

    remplir(el.resRaisons, r.equipe.raisons.map(function (t) { return '<li>' + echapper(typo(t)) + '</li>'; }).join(''));
    remplir(el.resDemande, lignesDemande(c).map(function (l) {
      return '<div><dt>' + l.dt + '</dt><dd>' + echapper(l.dd) + (l.petit ? '<small>' + echapper(l.petit) + '</small>' : '') + '</dd>' +
        '<button type="button" class="estim-modifier" data-aller="' + l.etape + '" aria-label="Modifier, ' + echapper(minuscule(l.dt)) + '">Modifier</button></div>';
    }).join(''));
    el.resNotesBloc.hidden = !r.notes.length;
    remplir(el.resNotes, notesHtml(r, 'h4'));

    // Pièce jointe visuelle et champ caché du formulaire de demande
    texte(el.pjTitre, EVENEMENTS[c.evenement].libelle);
    texte(el.pjDetail, 'Dispositif ' + r.niveau.libelle.toLowerCase() + ', ' + pluriel(n, 'agent', 'agents') + ', ' + formaterDate(c.date, F_DATE_SANS_ANNEE));
    remplir(el.pjMontant, fourchette(p.principal.min, p.principal.max) + ' <small>' + p.unite + '</small>');
    el.champEstimation.value = texteEstimation(r);
  }
  function texteEstimation(r) {
    var c = etat.config, p = prix(r);
    return [
      'Estimation SKL Security, ' + EVENEMENTS[c.evenement].libelle,
      resumePublic(c),
      texteOu(c) + (c.lieuChoisi && trajetLieu(c.lieuChoisi) ? ', ' + trajetLieu(c.lieuChoisi) : ''),
      texteDate(c) + ', ' + plage(c.debut, c.fin),
      capitaliser(libellesEquipe(r.equipe, categorie(c.evenement))),
      'Budget estimé ' + fourchette(p.principal.min, p.principal.max) + NBSP + p.unite + ', soit ' + fourchette(p.secondaire.min, p.secondaire.max) + NBSP + p.uniteSecondaire,
      'Lien ' + lienEstimation()
    ].join('\n');
  }

  /* ------------------------------------------------------------------
     15. Version imprimable (seule l'estimation s'imprime, sur une page A4)
     ------------------------------------------------------------------ */
  function rendreImpression() {
    var r = dernier || calculSur(etat.config), c = etat.config;
    var maintenant = new Date();
    var horodatage = 'Établie le ' + insecable(F_JOUR_MOIS.format(maintenant)).replace(/^1 /, '1er ') + ' à ' + heureCourte(maintenant.getHours() * 60 + maintenant.getMinutes());
    var tel = '07' + NBSP + '44' + NBSP + '53' + NBSP + '92' + NBSP + '50';
    var tete = '<header class="estim-imp__tete"><img src="assets/img/logo-skl-security-sombre.webp" alt="SKL Security" width="765" height="299">' +
      '<div class="estim-imp__doc"><p class="estim-imp__doc-titre">Estimation indicative</p><p>' + horodatage + '</p><p>skl-security.fr</p></div></header>';
    var pied = '<footer class="estim-imp__pied">' +
      '<p class="estim-imp__mention">Estimation indicative et non contractuelle, établie selon les usages de la profession, le devis définitif suit un échange avec nos équipes</p>' +
      '<p>SKL Security, 254 rue Vendôme 69003 Lyon, ' + tel + ', contact@skl-security.fr, 24h/24 et 7j/7</p>' +
      '<p>Autorisation d’exercice n° AUT-069-2123-07-01-2024-094183 délivrée par le CNAPS</p>' +
      '<p>L’autorisation d’exercice délivrée par le CNAPS ne confère aucune prérogative de puissance publique à l’entreprise ou aux personnes qui en bénéficient</p>' +
      '<p class="estim-imp__signature">Maquette conçue par Levan Olhesashvili</p></footer>';
    if (!r) {
      el.impression.innerHTML = tete + '<p class="estim-imp__titre">Aucune estimation en cours</p><p class="estim-imp__sous-titre">Estimez votre dispositif sur skl-security.fr ou appelez le ' + tel + '</p>' + pied;
      return;
    }
    var e = r.equipe, cat = categorie(c.evenement), p = prix(r), n = effectif(e);
    var membres = [];
    if (e.agents) membres.push(pluriel(e.agents, nomAgents(cat)[0], nomAgents(cat)[1]) + (e.feminins ? ', dont ' + pluriel(e.feminins, 'agente', 'agentes') + ' pour les palpations' : ''));
    if (e.chefsEquipe) membres.push(pluriel(e.chefsEquipe, NOMS_POSTES.chefEquipe[0], NOMS_POSTES.chefEquipe[1]));
    if (e.coordinateurs) membres.push(pluriel(e.coordinateurs, NOMS_POSTES.coordinateur[0], NOMS_POSTES.coordinateur[1]));
    if (e.vip) membres.push(pluriel(e.vip, NOMS_POSTES.vip[0], NOMS_POSTES.vip[1]) + (NIVEAUX_VIP[c.vipNiveau] ? ', ' + minuscule(NIVEAUX_VIP[c.vipNiveau].libelle) : ''));
    if (e.rondiers) membres.push(pluriel(e.rondiers, 'agent de surveillance de nuit', 'agents de surveillance de nuit') + ', ' + pluriel(c.nuits, 'nuit', 'nuits'));
    if (e.bilingues) membres.push('Dont ' + pluriel(e.bilingues, 'agent bilingue', 'agents bilingues'));
    var demande = lignesDemande(c).filter(function (l) { return l.dt !== 'Lieu'; }).map(function (l) {
      return '<div><dt>' + l.dt + '</dt><dd>' + echapper(l.dd) + '</dd></div>';
    }).join('');
    var lieu = '';
    if (c.lieuChoisi) {
      var l = c.lieuChoisi;
      lieu = '<p class="estim-imp__lieu"><strong>' + echapper(nomLieu(l)) + '</strong>' +
        (adresseLieu(l) ? ', ' + echapper(adresseLieu(l)) : '') + (trajetLieu(l, true) ? ', ' + echapper(trajetLieu(l, true)) : '') + '</p>';
    } else if (c.ville) {
      lieu = '<p class="estim-imp__lieu"><strong>' + echapper(propre(c.ville)) + '</strong></p>';
    }
    var notes = r.notes.map(function (nt) {
      var lignes = nt.lignes && nt.lignes.length ? nt.lignes : [nt.texte];
      return '<div class="estim-imp__note"><strong>' + echapper(typo(nt.titre)) + '</strong>' + lignes.map(function (x) { return '<p>' + echapper(typo(x)) + '</p>'; }).join('') + '</div>';
    }).join('');
    el.impression.innerHTML = tete +
      '<p class="estim-imp__titre">' + echapper(EVENEMENTS[c.evenement].libelle) + ' <b>dispositif ' + echapper(r.niveau.libelle.toLowerCase()) + '</b></p>' +
      '<p class="estim-imp__sous-titre">' + echapper(resumePublic(c)) + ', ' + echapper(minuscule(texteDate(c))) + ', ' + plage(c.debut, c.fin) + '</p>' +
      lieu +
      '<div class="estim-imp__grille">' +
        '<section class="estim-imp__boite"><h2 class="estim-imp__h">Équipe recommandée, ' + pluriel(n, 'agent', 'agents') + '</h2>' +
          '<ul class="estim-imp__liste">' + membres.map(function (m) { return '<li>' + echapper(capitaliser(m)) + '</li>'; }).join('') + '</ul>' +
          '<p>' + echapper(capitaliser(texteHeures(r))) + '</p>' +
          '<p>' + echapper(r.niveau.texte) + '</p></section>' +
        '<section class="estim-imp__boite estim-imp__boite--budget"><h2 class="estim-imp__h">Budget estimé</h2>' +
          '<p class="estim-imp__fourchette">' + fourchette(p.principal.min, p.principal.max) + ' <small>' + p.unite + '</small></p>' +
          '<p>Montant typique ' + euros(p.principal.typ) + NBSP + p.unite + '</p>' +
          '<p>Soit ' + fourchette(p.secondaire.min, p.secondaire.max) + NBSP + p.uniteSecondaire + (p.unite === 'HT' ? ', TVA ' + pourcent(CONFIG.tva) : '') + '</p></section>' +
      '</div>' +
      '<section class="estim-imp__section"><h2 class="estim-imp__h">Votre demande</h2><dl class="estim-imp__demande">' + demande + '</dl></section>' +
      '<section class="estim-imp__section estim-imp__section--tableau"><h2 class="estim-imp__h">Détail du calcul</h2>' + tableauHtml(r) + '</section>' +
      (notes ? '<section class="estim-imp__section"><h2 class="estim-imp__h">Bon à savoir</h2><div class="estim-imp__notes">' + notes + '</div></section>' : '') +
      pied;
    ajusterImpression();
  }
  // Une page A4 : la version imprimable est mesurée hors écran à la largeur utile de la page
  // (186 mm), puis resserrée par paliers tant qu'elle dépasse la hauteur utile (276 mm, marge de sûreté comprise)
  var PALIERS_IMPRESSION = ['est-serre-1', 'est-serre-2', 'est-serre-3', 'est-serre-4', 'est-serre-5'];
  function ajusterImpression() {
    var bloc = el.impression, hauteurUtile = 270 * 96 / 25.4;
    PALIERS_IMPRESSION.forEach(function (palier) { bloc.classList.remove(palier); });
    bloc.classList.add('est-mesure');
    for (var i = 0; i < PALIERS_IMPRESSION.length && bloc.offsetHeight > hauteurUtile; i++) bloc.classList.add(PALIERS_IMPRESSION[i]);
    bloc.classList.remove('est-mesure');
  }

  /* ------------------------------------------------------------------
     16. Récapitulatif mobile (barre collante dépliable)
     ------------------------------------------------------------------ */
  function basculerRecap(ouvrir) {
    if (ouvrir === undefined) ouvrir = !el.recap.classList.contains('est-ouvert');
    if (ouvrir && (!medias.mobile.matches || etat.etape === 'resultat')) ouvrir = false;
    el.recap.classList.toggle('est-ouvert', ouvrir);
    el.bascule.setAttribute('aria-expanded', String(ouvrir));
    texte(el.barreLibelle, ouvrir ? 'Fermer' : 'Détails');
    if (el.voile) el.voile.hidden = !ouvrir;
  }
  if ('IntersectionObserver' in window && el.section) {
    new IntersectionObserver(function (entrees) {
      var visible = entrees[0].isIntersecting;
      document.body.classList.toggle('estim-barre-active', visible);
      if (!visible) basculerRecap(false);
    }, { rootMargin: '0px 0px -40% 0px' }).observe(el.section);
    if (el.conversion) {
      new IntersectionObserver(function (entrees) {
        document.body.classList.toggle('estim-devis-visible', entrees[0].isIntersecting);
      }).observe(el.conversion);
    }
  } else {
    document.body.classList.add('estim-barre-active');
  }
  function surChangementMedia() {
    if (!medias.mobile.matches) basculerRecap(false);
    if (etat.etape === 'horaires') rendreFrise(dernier, etat.config);
  }
  if (medias.mobile.addEventListener) medias.mobile.addEventListener('change', surChangementMedia);
  else if (medias.mobile.addListener) medias.mobile.addListener(surChangementMedia);

  /* Hauteur de l'en-tête collant : décalages du titre, du récapitulatif et des ancres */
  function mesurerEntete() {
    var entete = q('.entete');
    if (!entete) return;
    var h = Math.round(entete.getBoundingClientRect().height);
    if (h > 0) document.body.style.setProperty('--estim-entete', h + 'px');
  }

  /* ------------------------------------------------------------------
     17. Messages, lien de partage, impression, recommencer
     ------------------------------------------------------------------ */
  var minuterieToast = null;
  function toast(t, nomIcone) {
    el.toast.innerHTML = icone(nomIcone || 'check') + '<span>' + echapper(t) + '</span>';
    el.toast.classList.add('est-visible');
    clearTimeout(minuterieToast);
    minuterieToast = setTimeout(function () { el.toast.classList.remove('est-visible'); }, 3200);
  }

  function parametresUrl(c) {
    var p = new URLSearchParams(), cat = categorie(c.evenement);
    p.set('evenement', c.evenement);
    p.set('client', c.client);
    if (cat === 'standard') {
      p.set('invites', c.invites); p.set('profil', c.profilPublic); p.set('alcool', c.alcool ? 1 : 0);
      p.set('lieu', c.lieu); p.set('entrees', c.acces);
      if (c.cadreAuto) p.set('cadre', 'auto');
    }
    if (cat === 'vip' || (cat === 'standard' && c.optVip)) { p.set('personnalites', c.vipNombre); p.set('niveau', c.vipNiveau); }
    if (cat === 'site') { p.set('agents', c.agentsSite); p.set('site', c.typeSite); }
    p.set('zone', c.zone);
    var l = c.lieuChoisi;
    if (l) {
      // Lieu choisi sur la carte : nom, coordonnées et trajet, pour retrouver la même estimation
      p.set('nomLieu', l.libelle);
      if (l.adresse && l.adresse !== l.libelle) p.set('adresse', l.adresse);
      if (l.coord) p.set('coord', l.coord[0].toFixed(5) + ',' + l.coord[1].toFixed(5));
      if (l.codePostal) p.set('cp', l.codePostal);
      if (l.codeInsee) p.set('insee', l.codeInsee);
      if (l.distanceKm !== null) p.set('km', Math.round(l.distanceKm * 10) / 10);
      if (l.dureeMin !== null) p.set('min', Math.round(l.dureeMin));
      if (l.zone && l.zone !== c.zone) p.set('zoneLieu', l.zone);
      if (l.exterieurProbable) p.set('exterieur', 1);
      if (l.type === 'adresse') p.set('typeLieu', 'adresse');
      if (l.precision) p.set('precision', l.precision);
      if (l.categorie) p.set('categorie', l.categorie);
    }
    var ville = (l && l.ville) || c.ville;
    if (ville) p.set('ville', ville);
    p.set('date', c.date); p.set('debut', c.debut); p.set('fin', c.fin); p.set('jours', c.jours);
    var opts = OPTIONS.filter(function (o) { return c[o] && (cat === 'standard' || o === 'optBilingues'); }).map(function (o) { return OPTIONS_URL[o]; });
    if (opts.length) p.set('options', opts.join(','));
    if (c.optBilingues) p.set('bilingues', c.bilingues);
    if (cat === 'standard' && c.optNuit) { p.set('nuits', c.nuits); p.set('agentsNuit', c.agentsNuit); }
    p.set('tenue', c.tenue);
    p.set('etape', 5);
    return p;
  }
  function lienEstimation() {
    return location.href.split(/[?#]/)[0] + '?' + parametresUrl(etat.config).toString();
  }
  /* Lien de la page d'accueil (événement, personnes, alcool) ou lien partagé (étape 5) */
  function lireUrl() {
    var p = new URLSearchParams(location.search);
    var type = p.get('evenement');
    if (!EVENEMENTS[type]) return null;
    var c = configVierge();
    etat.config = c;
    choisirType(type, false);
    var etapeUrl = p.get('etape');
    var complet = p.has('date') || etapeUrl === '5' || etapeUrl === 'resultat';
    var brut = Object.assign({}, c);
    if (p.has('client')) { brut.client = p.get('client'); brut.clientManuel = true; }
    if (p.has('invites')) brut.invites = p.get('invites');
    if (p.has('alcool')) brut.alcool = p.get('alcool');
    if (p.has('profil')) brut.profilPublic = p.get('profil');
    if (p.has('lieu')) { brut.lieu = p.get('lieu'); brut.cadreAuto = p.get('cadre') === 'auto'; brut.cadreManuel = !brut.cadreAuto; }
    if (p.has('entrees')) brut.acces = p.get('entrees');
    if (p.has('personnalites')) brut.vipNombre = p.get('personnalites');
    if (p.has('niveau')) brut.vipNiveau = p.get('niveau');
    if (p.has('agents')) brut.agentsSite = p.get('agents');
    if (p.has('site')) brut.typeSite = p.get('site');
    ['zone', 'date', 'debut', 'fin', 'jours', 'bilingues', 'nuits', 'agentsNuit', 'tenue'].forEach(function (k) { if (p.has(k)) brut[k] = p.get(k); });
    // La ville saisie à la main (carte indisponible) ; avec un lieu, elle appartient au lieu
    if (p.has('ville') && !p.has('nomLieu')) brut.ville = p.get('ville');
    if (p.has('options')) {
      var liste = p.get('options').split(',');
      OPTIONS.forEach(function (o) { brut[o] = liste.indexOf(OPTIONS_URL[o]) >= 0; });
    }
    if (p.has('nomLieu')) {
      var coord = (p.get('coord') || '').split(',');
      brut.lieuChoisi = {
        libelle: p.get('nomLieu'), adresse: p.get('adresse') || '', ville: p.get('ville') || '',
        codePostal: p.get('cp') || '', codeInsee: p.get('insee') || '',
        coord: coord.length === 2 ? [parseFloat(coord[0]), parseFloat(coord[1])] : null,
        type: p.get('typeLieu') === 'adresse' ? 'adresse' : 'lieu',
        precision: p.get('precision') || '', categorie: p.get('categorie') || '',
        exterieurProbable: p.get('exterieur') === '1',
        distanceKm: p.get('km'), dureeMin: p.get('min'),
        zone: p.get('zoneLieu') || p.get('zone')
      };
    }
    var config = assainir(brut, c);
    config.evenement = type;
    if (config.lieuChoisi) config.zoneManuelle = !!(config.lieuChoisi.zone && config.lieuChoisi.zone !== config.zone);
    // Date illisible dans le lien : vidée, pour être remplacée et signalée à l'étape Horaires
    if (p.has('date') && !dateValide(p.get('date'))) config.date = '';
    var etape = complet ? 'resultat' : 'lieu';
    return { config: config, etape: etape, etapeMax: rang(etape) };
  }
  function nettoyerUrl() {
    if (!window.history || !history.replaceState) return;
    var p = new URLSearchParams(location.search), garder = new URLSearchParams();
    if (p.get('capture') === '1') garder.set('capture', '1');
    var requete = garder.toString();
    history.replaceState(null, '', location.pathname + (requete ? '?' + requete : '') + location.hash);
  }

  function copierTexte(t) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(t);
    return new Promise(function (ok, ko) {
      var zone = document.createElement('textarea');
      zone.value = t; zone.setAttribute('readonly', '');
      zone.style.position = 'fixed'; zone.style.top = '0'; zone.style.opacity = '0';
      document.body.appendChild(zone); zone.select();
      var reussi = false;
      try { reussi = document.execCommand('copy'); } catch (err) { reussi = false; }
      document.body.removeChild(zone);
      if (reussi) ok(); else ko(new Error('copie refusée'));
    });
  }
  function copierLien(bouton) {
    var lien = lienEstimation();
    var libelle = q('[data-copier-libelle]', bouton), use = q('[data-copier-icone] use', bouton);
    copierTexte(lien).then(function () {
      bouton.classList.add('est-copie');
      if (use) use.setAttribute('href', '#estim-i-check');
      texte(libelle, 'Lien copié');
      toast('Le lien de votre estimation est copié');
      clearTimeout(bouton._minuterie);
      bouton._minuterie = setTimeout(function () {
        bouton.classList.remove('est-copie');
        if (use) use.setAttribute('href', '#estim-i-lien');
        texte(libelle, 'Copier le lien de l’estimation');
      }, 2800);
    }, function () {
      // Copie impossible : le lien est proposé dans un champ à sélectionner
      el.lienSecours.hidden = false;
      el.lienChamp.value = lien;
      el.lienChamp.focus(); el.lienChamp.select();
      toast('Copiez le lien affiché sous les boutons', 'info');
    });
  }

  function demanderRecommencer(bouton) {
    var libelle = q('[data-recommencer-libelle]', bouton);
    if (bouton.classList.contains('est-a-confirmer')) { recommencer(); return; }
    bouton.classList.add('est-a-confirmer');
    if (libelle) libelle.textContent = 'Confirmer' + NBSP + '?';
    clearTimeout(bouton._minuterie);
    bouton._minuterie = setTimeout(function () { reinitialiserBouton(bouton); }, 3500);
  }
  function reinitialiserBouton(bouton) {
    bouton.classList.remove('est-a-confirmer');
    var libelle = q('[data-recommencer-libelle]', bouton);
    if (libelle && libelle._origine) libelle.textContent = libelle._origine;
  }
  qq('[data-recommencer-libelle]', racine).forEach(function (n) { n._origine = n.textContent; });
  function recommencer() {
    qq('[data-recommencer]', racine).forEach(function (b) { clearTimeout(b._minuterie); reinitialiserBouton(b); });
    etat.config = configVierge();
    etat.etapeMax = 0;
    try { localStorage.removeItem(CLE_STOCKAGE); } catch (err) { /* stockage indisponible */ }
    if (el.restauration) el.restauration.hidden = true;
    remplir(el.astuce, '');
    qq('[data-erreur]', racine).forEach(function (b) { b.hidden = true; });
    if (el.formulaireDevis) {
      el.formulaireDevis.reset(); el.formulaireDevis.classList.remove('est-envoye');
      qq('.est-invalide', el.formulaireDevis).forEach(function (x) { x.classList.remove('est-invalide'); });
      qq('[aria-invalid]', el.formulaireDevis).forEach(function (x) { x.removeAttribute('aria-invalid'); });
    }
    if (el.lienSecours) el.lienSecours.hidden = true;
    if (carte.instance && carte.instance.effacer) { try { carte.instance.effacer(); } catch (e) { /* sans incidence */ } }
    basculerRecap(false);
    ecrireFormulaire();
    adapterAuType();
    construirePrereglages();
    afficherEtape('evenement', { force: true });
    toast('Nouvelle estimation, vos réponses sont effacées', 'info');
  }

  /* ------------------------------------------------------------------
     18. Sauvegarde locale (sur cet appareil uniquement)
     ------------------------------------------------------------------ */
  var ANCIENNES_ETAPES = [null, 'evenement', 'lieu', 'horaires', 'missions', 'resultat']; // numérotation de la version 2
  function sauvegarder() {
    try {
      if (!etat.config.evenement) { localStorage.removeItem(CLE_STOCKAGE); return; }
      localStorage.setItem(CLE_STOCKAGE, JSON.stringify({ version: 3, config: etat.config, etape: etat.etape, etapeMax: etat.etapeMax, enregistre: Date.now() }));
    } catch (err) { /* navigation privée ou stockage plein : sans incidence */ }
  }
  function charger() {
    try {
      var brut = JSON.parse(localStorage.getItem(CLE_STOCKAGE) || 'null');
      if (!brut || !brut.config || !EVENEMENTS[brut.config.evenement]) return null;
      var etape, etapeMax;
      if (brut.version >= 3) {
        etape = ETAPES.indexOf(brut.etape) >= 0 ? brut.etape : 'evenement';
        etapeMax = borne(parseInt(brut.etapeMax, 10) || 0, 0, ETAPES.length - 1);
      } else {
        etape = ANCIENNES_ETAPES[borne(parseInt(brut.etape, 10) || 1, 1, 5)];
        etapeMax = rang(ANCIENNES_ETAPES[borne(parseInt(brut.etapeMax, 10) || 1, 1, 5)]);
      }
      return { config: assainir(brut.config), etape: etape, etapeMax: Math.max(etapeMax, rang(etape)) };
    } catch (err) { return null; }
  }

  /* ------------------------------------------------------------------
     19. Repères chiffrés de la section « Comment nous calculons »
     (lus dans le moteur : ils suivent toute recalibration)
     ------------------------------------------------------------------ */
  function remplirReperes() {
    var reperes = {};
    var t = CONFIG.taux && CONFIG.taux.agent, enc = CONFIG.encadrement, maj = CONFIG.majorations, a = CONFIG.acces, tva = 1 + CONFIG.tva;
    if (t && enc) reperes.agents = [
      'Agent de sécurité événementielle ' + fourchette(t.bas, t.haut) + NBSP + 'HT de l’heure, soit ' + fourchette(Math.round(t.bas * tva), Math.round(t.haut * tva)) + NBSP + 'TTC',
      'Un chef d’équipe dès ' + enc.chefEquipeDes + ' agents, un responsable de dispositif dès ' + enc.coordinateurDes
    ];
    if (maj) reperes.horaires = [
      'Nuit de ' + heureCourte(CONFIG.debutNuit * 60) + ' à ' + heureCourte(CONFIG.finNuit * 60) + ' +' + pourcent(maj.nuit) + ', dimanche +' + pourcent(maj.dimanche) + ', jour férié +' + pourcent(maj.ferie),
      'Vacation minimale de ' + CONFIG.minimumHeuresVacation + NBSP + 'h par agent'
    ];
    var profils = Object.keys(PROFILS).filter(function (k) { return PROFILS[k].agentsPour100 > 0; });
    if (profils.length > 1) {
      profils.sort(function (x, y) { return PROFILS[x].agentsPour100 - PROFILS[y].agentsPour100; });
      var bas = PROFILS[profils[0]], haut = PROFILS[profils[profils.length - 1]];
      reperes.public = ['De 1 agent pour ' + nombre(Math.round(100 / bas.agentsPour100)) + ' personnes, ' + minuscule(bas.libelle) + ', à 1 agent pour ' + nombre(Math.round(100 / haut.agentsPour100)) + ', ' + minuscule(haut.libelle) + ', avant service d’alcool'];
    }
    if (a && a.debitFile) reperes.acces = ['Une file de contrôle accueille environ ' + nombre(a.debitFile) + ' personnes par heure, ' + nombre(a.debitFilePalpation) + ' avec palpations'];
    var z0 = CONFIG.deplacement[ZONES[0]];
    if (z0 && z0.aide) reperes.deplacements = [z0.libelle + ', ' + minuscule(z0.aide), 'Ailleurs, forfait par agent et par jour, ou aller et retour selon la distance'];
    qq('[data-repere]').forEach(function (p) {
      var lignes = reperes[p.getAttribute('data-repere')];
      if (!lignes) return;
      p.innerHTML = '<strong>Repère</strong>' + lignes.map(function (l) { return '<span>' + echapper(l) + '</span>'; }).join('');
      p.hidden = false;
    });
  }

  /* ------------------------------------------------------------------
     20. Évènements
     ------------------------------------------------------------------ */
  el.assistant.addEventListener('input', surSaisie);
  el.assistant.addEventListener('change', surSaisie);
  // Entrée dans un champ de saisie : étape suivante (comme l'envoi d'un formulaire)
  el.assistant.addEventListener('keydown', function (e) {
    var cible = e.target;
    if (e.key !== 'Enter' || e.defaultPrevented || e.isComposing || dansCarte(cible)) return;
    if (cible.tagName !== 'INPUT' || !/^(text|number|date|time)$/.test(cible.type)) return;
    e.preventDefault();
    cible.dispatchEvent(new Event('change', { bubbles: true }));
    suivante();
  });

  racine.addEventListener('click', function (e) {
    var cible = e.target;
    if (dansCarte(cible)) return;
    var pas = cible.closest('[data-pas]');
    if (pas) {
      var input = q('input', pas.closest('.estim-compteur'));
      var b = bornesDe(input), v = (parseInt(input.value, 10) || b.min) + (+pas.getAttribute('data-pas'));
      if (v < b.min || v > b.max) return;
      input.value = v;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    var preregle = cible.closest('.estim-prereglage');
    if (preregle) {
      etat.config.debut = preregle.getAttribute('data-debut');
      etat.config.fin = preregle.getAttribute('data-fin');
      el.debut.value = etat.config.debut; el.fin.value = etat.config.fin;
      if (!q('[data-erreur="horaires"]', racine).hidden) valider('horaires');
      planifierMaj();
      return;
    }
    var cadre = cible.closest('[data-cadre]');
    if (cadre) {
      var c = etat.config;
      c.lieu = cadre.getAttribute('data-cadre'); c.cadreManuel = true; c.cadreAuto = false;
      cocher('lieu', c.lieu);
      planifierMaj();
      var segmentChoisi = champs('lieu').filter(function (r) { return r.checked; })[0];
      if (segmentChoisi) segmentChoisi.focus();
      return;
    }
    var aller = cible.closest('[data-aller]');
    if (aller) { if (!aller.disabled) allerA(aller.getAttribute('data-aller')); return; }
    if (cible.closest('[data-precedent]')) { precedente(); return; }
    if (cible.closest('[data-suivant]')) { suivante(); return; }
    var recommencerBtn = cible.closest('[data-recommencer]');
    if (recommencerBtn) { demanderRecommencer(recommencerBtn); return; }
    if (cible.closest('[data-recommencer-direct]')) { recommencer(); return; }
    if (cible.closest('[data-fermer-restauration]')) { el.restauration.hidden = true; return; }
    if (cible.closest('[data-retirer-lieu]')) { retirerLieu(true); return; }
    if (cible.closest('[data-recap-bascule]')) { basculerRecap(); return; }
    if (cible.closest('[data-imprimer]')) { rendreImpression(); window.print(); return; }
    var copier = cible.closest('[data-copier-lien]');
    if (copier) { copierLien(copier); return; }
    if (cible.closest('[data-aller-devis]')) basculerRecap(false);
  });
  if (el.voile) el.voile.addEventListener('click', function () { basculerRecap(false); });
  // Liens vers l'estimateur depuis la page même (en-tête, menu et barre mobiles, méthode) :
  // retour à l'étape en cours, sans rechargement ni passage sous l'en-tête collant
  document.addEventListener('click', function (e) {
    var lien = e.target.closest ? e.target.closest('a[href="estimateur.html"], a[href="#estimateur"]') : null;
    if (!lien || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    basculerRecap(false);
    defilerEtFocaliser(etat.etape);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && el.recap.classList.contains('est-ouvert')) { basculerRecap(false); el.bascule.focus(); }
  });
  window.addEventListener('beforeprint', rendreImpression);
  var minuterieRedim = null;
  window.addEventListener('resize', function () {
    clearTimeout(minuterieRedim);
    minuterieRedim = setTimeout(function () {
      mesurerEntete();
      if (etat.etape === 'horaires') rendreFrise(dernier, etat.config);
      if (etat.etape === 'lieu' && carte.instance && carte.instance.redimensionner) { try { carte.instance.redimensionner(); } catch (err) { /* sans incidence */ } }
    }, 150);
  });

  /* ------------------------------------------------------------------
     21. Initialisation : adresse (accueil ou lien partagé), sinon sauvegarde
     ------------------------------------------------------------------ */
  mesurerEntete();
  construireChoix();
  remplirReperes();
  var depuisUrl = lireUrl();
  var restaure = depuisUrl ? null : charger();
  var cible = 'evenement', messageDate = null;
  if (depuisUrl) {
    etat.config = depuisUrl.config; etat.etapeMax = depuisUrl.etapeMax; cible = depuisUrl.etape;
    nettoyerUrl();
  } else if (restaure) {
    etat.config = restaure.config; etat.etapeMax = restaure.etapeMax; cible = restaure.etape;
    if (el.restauration) el.restauration.hidden = false;
  } else {
    etat.config = configVierge();
  }
  // Une date passée (estimation ancienne) est remplacée et signalée à l'étape Horaires
  if (etat.config.evenement && (!dateValide(etat.config.date) || etat.config.date < aujourdhui())) {
    etat.config.date = dateParDefaut();
    if (rang(cible) > rang('horaires')) { cible = 'horaires'; messageDate = 'La date indiquée était passée, une date à venir est proposée, à vérifier'; }
  }
  if (!etat.config.evenement) { cible = 'evenement'; etat.etapeMax = 0; }
  ecrireFormulaire();
  adapterAuType();
  construirePrereglages();
  // Étapes incomplètes : on s'arrête à la première à compléter
  if (rang(cible) > rang('horaires') && erreurHoraires()) cible = 'horaires';
  etat.etape = cible;
  afficherEtape(cible, { initial: true, force: true });
  if (messageDate) {
    q('[data-erreur="horaires"]', racine).hidden = false;
    texte(el.erreurTexteHoraires, messageDate);
  }
  // Arrivée depuis l'accueil ou par un lien partagé : la page s'ouvre sur l'estimateur
  if (depuisUrl && cible !== 'evenement') requestAnimationFrame(function () { defilerEtFocaliser(etat.etape, true); });
})();
