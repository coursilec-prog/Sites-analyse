/* ==========================================================================
   SKL Security — estimateur de devis (estimateur.html)
   Maquette de refonte — conception : Levan Olhesashvili

   Assistant en cinq étapes, récapitulatif en direct, résultat détaillé,
   version imprimable et lien de partage.
   Aucun montant, taux, seuil ni règle de calcul n'est écrit ici : tout est lu
   dans le moteur partagé (window.SKLMoteur, assets/js/moteur-estimation.js),
   que SKL Security peut recalibrer sans toucher à cette interface.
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
    if (zoneTypes) zoneTypes.outerHTML = '<p class="estim-erreur" role="alert">L’estimateur est momentanément indisponible. Appelez-nous au <a href="tel:+33744539250">07&nbsp;44&nbsp;53&nbsp;92&nbsp;50</a>, 24h/24 – 7j/7.</p>';
    return;
  }

  var CONFIG = M.CONFIG;
  var EVENEMENTS = M.EVENEMENTS;
  var PROFILS = M.PROFILS_PUBLIC || {};
  var TYPES = Object.keys(EVENEMENTS);
  var ZONES = Object.keys(CONFIG.deplacement);
  var medias = {
    mouvementReduit: window.matchMedia('(prefers-reduced-motion: reduce)'),
    mobile: window.matchMedia('(max-width: 1079px)')
  };
  function reduit() { return medias.mouvementReduit.matches; }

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
  function icone(nom) { return '<svg class="icone" aria-hidden="true"><use href="#i-' + nom + '"/></svg>'; }
  function borne(n, min, max) { return Math.min(max, Math.max(min, n)); }
  function pluriel(n, singulier, plurielTexte) { return nombre(n) + ' ' + (n > 1 ? plurielTexte : singulier); }
  function capitaliser(t) { return t ? t.charAt(0).toUpperCase() + t.slice(1) : t; }
  /* Remplace le contenu d'un nœud seulement s'il a changé (évite de relancer les animations) */
  function remplir(noeud, html) {
    if (!noeud || noeud._html === html) return false;
    noeud._html = html; noeud.innerHTML = html; return true;
  }
  function relancer(noeud, classe) {
    noeud.classList.remove(classe); void noeud.offsetWidth; noeud.classList.add(classe);
  }

  var NF = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 });
  var PCT = new Intl.NumberFormat('fr-FR', { style: 'percent', maximumFractionDigits: 0 });
  var F_DATE = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  var F_DATE_SANS_ANNEE = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
  var F_DATE_COURTE = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  var F_JOUR = new Intl.DateTimeFormat('fr-FR', { weekday: 'short', timeZone: 'UTC' });
  var F_JOUR_MOIS = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

  // Intl sépare les milliers par une espace fine insécable (U+202F). Dans la
  // police du texte (Manrope), elle ne mesure que 0,1 em et « 1 000 » se lit
  // « 1000 » : le texte courant utilise donc l'espace insécable ordinaire.
  // Les grands compteurs, composés dans la police de titre, gardent l'espace fine.
  function insecable(t) { return t.replace(/\u202F/g, '\u00A0'); }
  function nombre(n) { return insecable(NF.format(n)); }
  function chiffreFin(n) { return NF.format(n); }
  function euros(n) { return nombre(n) + ' €'; }
  function pourcent(x) { return insecable(PCT.format(x)); }
  function fourchette(a, b) { return a === b ? euros(a) : nombre(a) + ' – ' + euros(b); }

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
     comme l'aperçu de la page d'accueil (moteur : prochainSamedi). */
  function dateParDefaut() {
    var d = new Date(); d.setDate(d.getDate() + 21);
    while (d.getDay() !== 6) d.setDate(d.getDate() + 1);
    return isoLocal(d);
  }

  /* Heures : « 19 h 00 », « 21 h », durées « 6 h 30 » ou « 30 min » */
  function minutesDe(hhmm) { var m = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(hhmm || ''); return m ? (+m[1]) * 60 + (+m[2]) : null; }
  function versHhmm(min) { min = ((min % 1440) + 1440) % 1440; return String(Math.floor(min / 60)).padStart(2, '0') + ':' + String(min % 60).padStart(2, '0'); }
  function formaterHeure(hhmm) {
    var m = minutesDe(hhmm); if (m === null) return '';
    return Math.floor(m / 60) + ' h ' + String(m % 60).padStart(2, '0');
  }
  function heureCourte(min) {
    min = ((min % 1440) + 1440) % 1440;
    var h = Math.floor(min / 60), mm = min % 60;
    return h + ' h' + (mm ? ' ' + String(mm).padStart(2, '0') : '');
  }
  function formaterDuree(heures) {
    var total = Math.round(heures * 60), h = Math.floor(total / 60), m = total % 60;
    if (!h) return m + ' min';
    return h + ' h' + (m ? ' ' + String(m).padStart(2, '0') : '');
  }
  function plageHoraire(c) { return formaterHeure(c.debut) + ' – ' + formaterHeure(c.fin); }

  function ferieDe(iso) {
    var liste = typeof M.joursFeries === 'function' ? M.joursFeries(+iso.slice(0, 4)) : [];
    for (var i = 0; i < liste.length; i++) if (liste[i].date === iso) return liste[i];
    return null;
  }

  /* ------------------------------------------------------------------
     2. Référentiels d'interface (textes uniquement, aucun chiffre tarifaire)
     ------------------------------------------------------------------ */
  var TYPES_UI = {
    'soiree-entreprise': { icone: 'entreprise', texte: 'Séminaire, convention, soirée de fin d’année.' },
    'inauguration':      { icone: 'ciseaux',    texte: 'Lancement, vernissage, ouverture d’un lieu.' },
    'salon-congres':     { icone: 'salon',      texte: 'Stands, conférences, flux de visiteurs.' },
    'sport-culture':     { icone: 'musique',    texte: 'Concert, spectacle, rencontre sportive.' },
    'soiree-etudiante':  { icone: 'diplome',    texte: 'Gala, soirée d’école ou d’association.' },
    'soiree-privee':     { icone: 'verre',      texte: 'Mariage, anniversaire, réception privée.' },
    'vip':               { icone: 'vip',        texte: 'Une présence de sécurité discrète auprès de vos personnalités.' },
    'surveillance-site': { icone: 'oeil',       texte: 'Lieu fermé, chantier, matériel, de jour comme de nuit.' }
  };
  /* Type de client : les prix sont affichés TTC d'abord pour un particulier (information du consommateur) */
  var CLIENTS = [
    { valeur: 'professionnel', libelle: 'Professionnel', icone: 'mallette', aide: 'Entreprise, association, collectivité : prix affichés HT.' },
    { valeur: 'particulier', libelle: 'Particulier', icone: 'utilisateur', aide: 'Mariage, anniversaire, réception : prix affichés TTC.' }
  ];
  var CLIENT_SUGGERE = { 'soiree-privee': 'particulier' }; // suggestion tant que le visiteur n'a pas choisi lui-même
  var PROFILS_UI = {
    'invitation':    { icone: 'mail',         aide: 'Invités connus, accès sur liste ou sur invitation.' },
    'professionnel': { icone: 'mallette',     aide: 'Visiteurs accrédités, exposants, congressistes.' },
    'grand-public':  { icone: 'utilisateurs', aide: 'Billetterie ouverte, public non identifié.' },
    'festif':        { icone: 'musique',      aide: 'Ambiance de fête, public jeune ou nombreux.' }
  };
  var LIEUX = [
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
    { valeur: 'costume', libelle: 'Costume sombre', aide: 'Élégant et discret, pour les réceptions.' },
    { valeur: 'siglee', libelle: 'Tenue siglée', aide: 'Identification immédiate par le public.' },
    { valeur: 'conseil', libelle: 'À définir ensemble', aide: 'Selon le lieu et votre image.' }
  ];
  /* Préréglages d'horaires (en plus des horaires types du moteur) */
  var PREREGLAGES = [
    { libelle: 'Journée', debut: '09:00', fin: '18:00' },
    { libelle: 'Soirée', debut: '19:00', fin: '00:00' },
    { libelle: 'Soirée tardive', debut: '21:00', fin: '03:00' },
    { libelle: 'Nuit complète', debut: '20:00', fin: '06:00' }
  ];
  var TEXTES_ETAPE_2 = {
    standard: { label: 'Public & lieu', titre: 'Votre public <em>et votre lieu.</em>', intro: 'Le nombre de personnes et leur profil déterminent le repère de surveillance ; l’heure de pointe des arrivées, le nombre de files de contrôle à l’entrée.' },
    vip: { label: 'Personnalités', titre: 'Vos personnalités <em>et le lieu.</em>', intro: 'Indiquez le nombre de personnalités et le niveau de présence souhaité : nous prévoyons une présence de sécurité discrète, pendant toute la durée de l’événement.' },
    site: { label: 'Lieu', titre: 'Le lieu <em>à surveiller.</em>', intro: 'Indiquez le nombre d’agents souhaité et la nature du site : nous affinerons ensemble le dispositif lors de l’échange préalable.' }
  };
  var NOTES_TYPE = {
    vip: 'Pour un accompagnement VIP, l’équipe est dimensionnée à l’étape 2 (personnalités et niveau de présence). Vous pouvez y ajouter des agents bilingues.',
    site: 'Pour une surveillance de lieu, l’effectif est celui indiqué à l’étape 2. Vous pouvez y ajouter des agents bilingues.'
  };
  var OPTIONS = ['palpation', 'accueil', 'flux', 'biens', 'optVip', 'optBilingues', 'optNuit'];
  var OPTIONS_LIBELLES = {
    palpation: 'Filtrage renforcé', accueil: 'Accueil sécurisé & orientation', flux: 'Gestion des flux et des files',
    biens: 'Surveillance des biens', optVip: 'Accompagnement VIP', optBilingues: 'Agents bilingues', optNuit: 'Surveillance de nuit'
  };
  var OPTIONS_URL = { palpation: 'filtrage', accueil: 'accueil', flux: 'flux', biens: 'biens', optVip: 'vip', optBilingues: 'bilingues', optNuit: 'nuit' };
  var SEUIL_GROUPE = 12;      // au-delà, les silhouettes d'un même rôle sont regroupées par dix
  var TAILLE_GROUPE = 10;
  var CLE_STOCKAGE = 'skl-estimation';

  /* Niveaux de présence VIP : lus dans le moteur (libellés conformes au périmètre d'activité) */
  var NIVEAUX_VIP = M.NIVEAUX_VIP || (function () {
    function agents(code) { return M.calculer({ evenement: 'vip', vip: 1, invites: 0, vipNiveau: code }).equipe.vip; }
    return {
      discret: { libelle: 'Présence discrète', texte: '', agentsParPersonnalite: agents('discret') },
      renforce: { libelle: 'Présence renforcée', texte: '', agentsParPersonnalite: agents('renforce') }
    };
  })();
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
  function iconeNote(titre) {
    var t = (titre || '').toLowerCase();
    if (/palpation/.test(t)) return 'controle';
    if (/spectateur|rassemblement/.test(t)) return 'utilisateurs';
    if (/déclaration/.test(t)) return 'document';
    if (/secours/.test(t)) return 'secours';
    if (/voie publique/.test(t)) return 'lieu';
    if (/alcool/.test(t)) return 'verre';
    if (/vacation|relève/.test(t)) return 'horloge';
    if (/férié/.test(t)) return 'calendrier';
    if (/incendie/.test(t)) return 'bouclier';
    return 'info';
  }

  /* ------------------------------------------------------------------
     3. Éléments de la page
     ------------------------------------------------------------------ */
  var el = {
    principal: q('[data-principal]', racine),
    assistant: q('[data-assistant]', racine),
    etapes: qq('.estim-etapes__bouton', racine),
    progression: q('[data-progression]', racine),
    restauration: q('[data-restauration]', racine),
    types: q('[data-types]', racine),
    astuce: q('[data-astuce]', racine),
    clients: q('[data-clients]', racine),
    labelEtape2: q('[data-label-etape-2]', racine),
    titre2: q('[data-titre-2]', racine),
    intro2: q('[data-intro-2]', racine),
    invites: q('#estim-invites'),
    curseur: q('#estim-invites-curseur'),
    graduations: q('[data-graduations]', racine),
    aideInvites: q('[data-aide-invites]', racine),
    profils: q('[data-profils]', racine),
    lieux: q('[data-lieux]', racine),
    aideAcces: q('[data-aide-acces]', racine),
    sites: q('[data-sites]', racine),
    zones: q('[data-zones]', racine),
    ville: q('#estim-ville'),
    aideZone: q('[data-aide-zone]', racine),
    date: q('#estim-date'),
    dateLettres: q('[data-date-lettres]', racine),
    debut: q('#estim-debut'),
    fin: q('#estim-fin'),
    prereglages: q('[data-prereglages]', racine),
    erreurTexte3: q('[data-erreur-texte]', racine),
    detection: q('[data-detection]', racine),
    friseResume: q('[data-frise-resume]', racine),
    frise: q('[data-frise]', racine),
    legendeNuit: q('[data-legende-nuit]', racine),
    noteType: q('[data-note-type]', racine),
    tenues: q('[data-tenues]', racine),
    aideVipOption: q('[data-aide-vip-option]', racine),
    libelleSuivant: q('[data-suivant-libelle]', racine),
    // Résultat
    resResume: q('[data-res-resume]', racine),
    resBadge: q('[data-res-badge]', racine),
    resNiveau: q('[data-res-niveau]', racine),
    resJauge: q('[data-res-jauge]', racine),
    resNiveauTexte: q('[data-res-niveau-texte]', racine),
    resTotal: q('[data-res-total]', racine),
    resPictos: q('[data-res-pictos]', racine),
    resComposition: q('[data-res-composition]', racine),
    resHeures: q('[data-res-heures]', racine),
    resMin: q('[data-compteur-res="min"]', racine),
    resMax: q('[data-compteur-res="max"]', racine),
    resFourchette: q('.estim-fourchette', racine),
    resUnite: q('[data-res-unite]', racine),
    resBudgetSr: q('[data-res-budget-sr]', racine),
    resTypique: q('[data-res-typique]', racine),
    resAutreLabel: q('[data-res-autre-label]', racine),
    resAutre: q('[data-res-autre]', racine),
    resPuces: q('[data-res-puces]', racine),
    resRaisons: q('[data-res-raisons]', racine),
    resDemande: q('[data-res-demande]', racine),
    resTableau: q('[data-res-tableau]', racine),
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
    recapIcone: q('[data-recap-icone]', racine),
    recapType: q('[data-recap-type]', racine),
    recapMeta: q('[data-recap-meta]', racine),
    recapQuand: q('[data-recap-quand]', racine),
    recapTotal: q('[data-recap-total]', racine),
    recapPictos: q('[data-recap-pictos]', racine),
    recapEquipe: q('[data-recap-equipe]', racine),
    recapJauge: q('[data-recap-jauge]', racine),
    recapNiveau: q('[data-recap-niveau]', racine),
    recapBudget: q('.estim-recap__budget', racine),
    recapFourchette: q('.estim-recap__fourchette', racine),
    recapMin: q('[data-compteur-recap="min"]', racine),
    recapMax: q('[data-compteur-recap="max"]', racine),
    recapUnite: q('[data-recap-unite]', racine),
    recapBudgetSr: q('[data-recap-budget-sr]', racine),
    recapTtc: q('[data-recap-ttc]', racine),
    recapHeures: q('[data-recap-heures]', racine),
    recapPuces: q('[data-recap-puces]', racine),
    annonce: q('[data-annonce]', racine),
    // Hors du configurateur
    voile: q('[data-voile]'),
    toast: q('[data-toast]'),
    impression: q('[data-impression]'),
    section: q('#estimateur'),
    conversion: q('#estim-devis')
  };
  function panneau(n) { return q('[data-panneau="' + n + '"]', racine); }
  function champ(nom) { return q('[name="' + nom + '"]', el.assistant); }
  function bornesDe(input) { return { min: +input.min, max: +input.max }; }
  var BORNES = {};
  ['invites', 'acces', 'vipNombre', 'agentsSite', 'jours', 'bilingues', 'nuits', 'agentsNuit'].forEach(function (nom) {
    var c = champ(nom); if (c) BORNES[nom] = bornesDe(c);
  });

  /* ------------------------------------------------------------------
     4. État de l'estimation
     ------------------------------------------------------------------ */
  function configVierge() {
    var ref = EVENEMENTS[TYPES[0]];
    return {
      evenement: null,
      client: CLIENTS[0].valeur, clientManuel: false,
      invites: borne(ref.invites || BORNES.invites.min, BORNES.invites.min, BORNES.invites.max),
      profilPublic: PROFILS[ref.public] ? ref.public : Object.keys(PROFILS_UI)[0],
      alcool: !!ref.alcool, lieu: LIEUX[0].valeur, acces: BORNES.acces.min,
      zone: ZONES[0], ville: '',
      vipNombre: BORNES.vipNombre.min, vipNiveau: CODES_VIP[0],
      agentsSite: BORNES.agentsSite.min, typeSite: SITES[0].valeur,
      date: dateParDefaut(), debut: ref.debut, fin: ref.fin, jours: BORNES.jours.min,
      palpation: false, accueil: false, flux: false, biens: false,
      optVip: false, optBilingues: false, bilingues: BORNES.bilingues.min,
      optNuit: false, nuits: BORNES.nuits.min, agentsNuit: BORNES.agentsNuit.min,
      tenue: TENUES[0].valeur
    };
  }
  var etat = { config: configVierge(), etape: 1, etapeMax: 1 };
  var dernier = null;          // dernier résultat du moteur
  var resultatsVus = false;    // l'écran de résultat a déjà été affiché (compteurs animés depuis zéro)

  /* Contrôle et nettoyage d'une configuration venant du stockage ou d'une adresse */
  // « base » fournit les valeurs de repli (par défaut, une configuration vierge ;
  // pour une adresse venue de l'accueil, les valeurs types de l'événement).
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
    if (valeurConnue(LIEUX, brut.lieu)) c.lieu = brut.lieu;
    c.acces = entier(brut.acces, BORNES.acces, c.acces);
    if (CONFIG.deplacement[brut.zone]) c.zone = brut.zone;
    if (typeof brut.ville === 'string') c.ville = brut.ville.replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 80);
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
      lieu: standard ? c.lieu : LIEUX[0].valeur,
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
      if (window.console) console.warn('Estimateur : calcul impossible', e);
      return null;
    }
  }
  /* Prix : HT d'abord pour un professionnel, TTC d'abord pour un particulier */
  function particulier() { return etat.config.client === 'particulier'; }
  function prix(r) {
    var ttc = particulier();
    return { principal: ttc ? r.ttc : r.ht, secondaire: ttc ? r.ht : r.ttc, unite: ttc ? 'TTC' : 'HT', uniteSecondaire: ttc ? 'HT' : 'TTC' };
  }

  /* ------------------------------------------------------------------
     6. Construction des choix (à partir du moteur)
     ------------------------------------------------------------------ */
  function tuile(nom, valeur, titre, aide, ic) {
    return '<label class="estim-tuile"><input type="radio" name="' + nom + '" value="' + echapper(valeur) + '">' +
      '<span class="estim-tuile__corps"><span class="estim-tuile__titre">' + (ic ? icone(ic) : '') + echapper(titre) + '</span>' +
      (aide ? '<span class="estim-tuile__aide">' + echapper(aide) + '</span>' : '') + '</span></label>';
  }
  function pastille(nom, valeur, libelle) {
    return '<label><input type="radio" name="' + nom + '" value="' + echapper(valeur) + '"><span>' + echapper(libelle) + '</span></label>';
  }
  function construireChoix() {
    // Étape 1 : types d'événements (libellés et horaires types du moteur)
    el.types.innerHTML = TYPES.map(function (cle, i) {
      var ev = EVENEMENTS[cle], ui = TYPES_UI[cle] || { icone: 'bouclier', texte: '' };
      var meta = [];
      if (ev.invites > 0) meta.push('≈ ' + pluriel(ev.invites, 'invité', 'invités'));
      meta.push(heureCourte(minutesDe(ev.debut)) + ' – ' + heureCourte(minutesDe(ev.fin)));
      return '<label class="estim-type" style="--i:' + i + '">' +
        '<input type="radio" name="evenement" value="' + cle + '">' +
        '<span class="estim-type__carte">' +
          '<span class="estim-type__icone" aria-hidden="true">' + icone(ui.icone) + '</span>' +
          '<span class="estim-type__titre">' + echapper(ev.libelle) + '</span>' +
          (ui.texte ? '<span class="estim-type__texte">' + echapper(ui.texte) + '</span>' : '') +
          '<span class="estim-type__meta"><span class="sr-only">Valeurs types : </span>' + meta.join(' · ') + '</span>' +
          '<span class="estim-type__coche" aria-hidden="true">' + icone('check') + '</span>' +
        '</span></label>';
    }).join('');
    el.clients.innerHTML = CLIENTS.map(function (c) { return tuile('client', c.valeur, c.libelle, c.aide, c.icone); }).join('');
    // Étape 2
    el.profils.innerHTML = Object.keys(PROFILS_UI).filter(function (k) { return PROFILS[k]; }).map(function (k) {
      return tuile('profilPublic', k, PROFILS[k].libelle, PROFILS_UI[k].aide, PROFILS_UI[k].icone);
    }).join('');
    el.lieux.innerHTML = LIEUX.map(function (l) { return pastille('lieu', l.valeur, l.libelle); }).join('');
    el.sites.innerHTML = SITES.map(function (s) { return pastille('typeSite', s.valeur, s.libelle); }).join('');
    el.zones.innerHTML = ZONES.map(function (z) { return '<option value="' + z + '">' + echapper(CONFIG.deplacement[z].libelle) + '</option>'; }).join('');
    qq('[data-niveaux-vip]', racine).forEach(function (conteneur) {
      var nom = conteneur.getAttribute('data-niveaux-vip');
      conteneur.innerHTML = CODES_VIP.map(function (code) {
        var n = NIVEAUX_VIP[code];
        if (conteneur.classList.contains('estim-tuiles')) {
          var aide = n.texte || pluriel(n.agentsParPersonnalite, 'agent', 'agents') + ' par personnalité.';
          return tuile(nom, code, n.libelle, aide, code === CODES_VIP[0] ? 'utilisateur' : 'utilisateurs');
        }
        return pastille(nom, code, n.libelle);
      }).join('');
    });
    // Graduations du curseur d'invités (échelle logarithmique)
    var b = BORNES.invites, marques = [b.min];
    [100, 500, 2000].forEach(function (v) { if (v > b.min * 2 && v < b.max / 2) marques.push(v); });
    marques.push(b.max);
    el.graduations.innerHTML = marques.map(function (v) {
      return '<span style="left:' + (invitesVersCurseur(v) / 10).toFixed(2) + '%">' + nombre(v) + '</span>';
    }).join('');
    // Étape 3 : légende de la frise
    el.legendeNuit.textContent = 'Heures de nuit (' + heureCourte(CONFIG.debutNuit * 60) + ' – ' + heureCourte(CONFIG.finNuit * 60) + ')';
    el.date.min = aujourdhui();
    el.date.max = dateMax();
    // Étape 4 : tenues
    el.tenues.innerHTML = TENUES.map(function (t) { return tuile('tenue', t.valeur, t.libelle, t.aide); }).join('');
  }
  function construirePrereglages() {
    var ev = EVENEMENTS[etat.config.evenement || TYPES[0]];
    var liste = [{ libelle: 'Horaires types', debut: ev.debut, fin: ev.fin }];
    PREREGLAGES.forEach(function (p) { if (p.debut !== ev.debut || p.fin !== ev.fin) liste.push(p); });
    remplir(el.prereglages, liste.map(function (p) {
      return '<button type="button" class="estim-prereglage" data-debut="' + p.debut + '" data-fin="' + p.fin + '" aria-pressed="false">' +
        echapper(p.libelle) + ' <small>' + heureCourte(minutesDe(p.debut)) + ' – ' + heureCourte(minutesDe(p.fin)) + '</small></button>';
    }).join(''));
    majPrereglages();
  }
  function majPrereglages() {
    var c = etat.config;
    qq('.estim-prereglage', el.prereglages).forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-debut') === c.debut && b.getAttribute('data-fin') === c.fin));
    });
  }

  /* Curseur logarithmique : 20 → 10 000 invités sur 0 → 1 000 */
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
    el.curseur.setAttribute('aria-valuetext', pluriel(n, 'invité', 'invités'));
  }

  /* ------------------------------------------------------------------
     7. Formulaire ↔ état
     ------------------------------------------------------------------ */
  function cocher(nom, valeur) { qq('[name="' + nom + '"]', el.assistant).forEach(function (r) { r.checked = r.value === valeur; }); }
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
    el.invites.value = c.invites; majCurseur();
    cocher('profilPublic', c.profilPublic);
    cocher('lieu', c.lieu);
    champ('acces').value = c.acces;
    champ('alcool').checked = c.alcool;
    qq('[name="vipNombre"]', el.assistant).forEach(function (i) { i.value = c.vipNombre; });
    cocher('vipNiveau', c.vipNiveau); cocher('vipNiveauOption', c.vipNiveau);
    champ('agentsSite').value = c.agentsSite;
    cocher('typeSite', c.typeSite);
    el.zones.value = c.zone;
    el.ville.value = c.ville;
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
    bloc.classList.toggle('est-coche', !!etat.config[nom]);
    var reglages = q('[data-reglages]', bloc);
    if (reglages) reglages.hidden = !etat.config[nom];
  }

  var COMPTEURS = { acces: 1, vipNombre: 1, agentsSite: 1, jours: 1, bilingues: 1, nuits: 1, agentsNuit: 1 };
  function surSaisie(e) {
    var cible = e.target, nom = cible.name, c = etat.config;
    if (!nom || !el.assistant.contains(cible)) return;
    var valide = e.type === 'change';
    if (nom === 'evenement') { if (cible.checked) choisirType(cible.value, true); return; }
    if (nom === 'client') { if (cible.checked) { c.client = cible.value; c.clientManuel = true; } }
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
      if (nom === 'vipNombre') qq('[name="vipNombre"]', el.assistant).forEach(function (i) { if (i !== cible) { i.value = v; majCompteur(i); } });
    }
    else if (nom === 'vipNiveau' || nom === 'vipNiveauOption') {
      if (!cible.checked) return;
      c.vipNiveau = cible.value; cocher('vipNiveau', c.vipNiveau); cocher('vipNiveauOption', c.vipNiveau);
    }
    else if (OPTIONS.indexOf(nom) >= 0) { c[nom] = cible.checked; majOption(nom); }
    else if (nom === 'alcool') c.alcool = cible.checked;
    else if (nom === 'profilPublic' || nom === 'lieu' || nom === 'typeSite' || nom === 'tenue') { if (cible.checked) c[nom] = cible.value; }
    else if (nom === 'zone') { if (CONFIG.deplacement[cible.value]) c.zone = cible.value; }
    else if (nom === 'ville') c.ville = cible.value.replace(/[\u0000-\u001f<>]/g, '').slice(0, 80);
    else if (nom === 'date') { c.date = cible.value; }
    else if (nom === 'debut' || nom === 'fin') { if (minutesDe(cible.value) !== null) c[nom] = cible.value; else if (!valide) return; }
    else return;
    if (etat.etape === 3 && !q('[data-erreur="3"]', racine).hidden) valider(3);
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
      ecrireFormulaire();
      if (parVisiteur) {
        remplir(el.astuce, icone('eclat') + '<span><strong>Horaires types pré-remplis</strong> : ' + plageHoraire(c) + ', modifiables à l’étape 3.</span>');
      }
    }
    q('[data-erreur="1"]', racine).hidden = true;
    adapterAuType();
    construirePrereglages();
    planifierMaj();
  }

  /* Adapte les étapes 2 et 4 au format choisi (public, VIP, surveillance de site) */
  function adapterAuType() {
    var c = etat.config, cat = categorie(c.evenement);
    qq('[data-pour]', racine).forEach(function (b) { b.hidden = b.getAttribute('data-pour') !== cat; });
    qq('[data-pour-options]', racine).forEach(function (b) { b.hidden = b.getAttribute('data-pour-options') !== cat; });
    var t = TEXTES_ETAPE_2[cat];
    el.labelEtape2.textContent = t.label;
    el.titre2.innerHTML = t.titre;
    el.intro2.textContent = t.intro;
    if (NOTES_TYPE[cat]) { el.noteType.hidden = false; remplir(el.noteType, icone('info') + '<span>' + echapper(NOTES_TYPE[cat]) + '</span>'); }
    else el.noteType.hidden = true;
    var ev = c.evenement ? EVENEMENTS[c.evenement] : null;
    var pointe = ev && ev.partPointe && CONFIG.acces && ev.partPointe !== CONFIG.acces.partPointe;
    el.aideInvites.textContent = pointe
      ? 'La fréquentation totale attendue. Les arrivées étant étalées, l’entrée est dimensionnée sur environ ' + pourcent(ev.partPointe) + ' du public à l’heure de pointe.'
      : 'Le nombre total de personnes attendues sur le lieu.';
  }

  /* ------------------------------------------------------------------
     8. Mise à jour (regroupée sur une image d'animation)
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
    majDefilementRecap();
    if (etat.etape === 2) rendreEtape2(dernier);
    if (etat.etape === 3) rendreEtape3(dernier);
    if (etat.etape === 4) rendreEtape4(dernier);
    if (etat.etape === 5) rendreResultat(dernier);
    sauvegarder();
  }

  /* ------------------------------------------------------------------
     9. Navigation entre les étapes
     ------------------------------------------------------------------ */
  function erreurHoraires() {
    var c = etat.config;
    if (!dateValide(c.date)) return { texte: 'Indiquez la date de votre événement.', champ: el.date };
    if (c.date < aujourdhui()) return { texte: 'Cette date est passée : choisissez une date à venir.', champ: el.date };
    if (c.date > dateMax()) return { texte: 'Choisissez une date dans les trois prochaines années.', champ: el.date };
    if (minutesDe(el.debut.value) === null) return { texte: 'Indiquez l’heure de début.', champ: el.debut };
    if (minutesDe(el.fin.value) === null) return { texte: 'Indiquez l’heure de fin.', champ: el.fin };
    var r = calculSur(c);
    if (r && r.delaiHeures !== null && r.delaiHeures < 0) return { texte: 'Cet horaire de début est déjà passé : choisissez un horaire à venir.', champ: el.debut };
    return null;
  }
  function valider(n, focaliser) {
    if (n === 1) {
      var ok = !!etat.config.evenement;
      q('[data-erreur="1"]', racine).hidden = ok;
      if (!ok && focaliser) { var premier = q('[name="evenement"]', el.assistant); if (premier) premier.focus(); }
      return ok;
    }
    if (n === 3) {
      var err = erreurHoraires(), bloc = q('[data-erreur="3"]', racine);
      bloc.hidden = !err;
      if (err) { el.erreurTexte3.textContent = err.texte; if (focaliser) err.champ.focus(); }
      return !err;
    }
    return true;
  }

  var minuterie = null;
  function allerA(n, options) {
    options = options || {};
    n = borne(n, 1, 5);
    if (n === etat.etape && !options.force) return;
    if (n > etat.etape) {
      // En avançant, chaque étape franchie doit être complète
      for (var i = 1; i < n; i++) {
        if (!valider(i)) {
          if (i !== etat.etape) afficherEtape(i, { apres: function () { valider(i, true); } });
          else valider(i, true);
          return;
        }
      }
    }
    afficherEtape(n, options);
  }
  function afficherEtape(n, options) {
    options = options || {};
    var avant = etat.etape, sens = n >= avant ? 1 : -1;
    var ancien = panneau(avant), nouveau = panneau(n);
    etat.etape = n;
    etat.etapeMax = Math.max(etat.etapeMax, n);
    if (el.restauration && !options.initial) el.restauration.hidden = true;
    majIndicateur();
    majTout();
    if (minuterie) { clearTimeout(minuterie); minuterie = null; }
    qq('[data-panneau]', racine).forEach(function (p) {
      p.classList.remove('est-sortant', 'est-sortant--retour');
      if (p !== ancien && p !== nouveau) p.hidden = true;
    });
    function basculer() {
      if (ancien && ancien !== nouveau) { ancien.hidden = true; ancien.classList.remove('est-sortant', 'est-sortant--retour', 'est-entrant', 'est-entrant--retour'); }
      racine.setAttribute('data-etape', String(n));
      nouveau.hidden = false;
      nouveau.classList.remove('est-entrant', 'est-entrant--retour');
      if (!options.initial && !reduit()) { void nouveau.offsetWidth; nouveau.classList.add(sens > 0 ? 'est-entrant' : 'est-entrant--retour'); }
      if (n === 3) rendreEtape3(dernier); // la frise a besoin de sa largeur réelle
      if (!options.initial) defilerEtFocaliser(n);
      if (options.apres) options.apres();
    }
    if (options.initial || reduit() || !ancien || ancien === nouveau || ancien.hidden) { basculer(); return; }
    ancien.classList.add(sens > 0 ? 'est-sortant' : 'est-sortant--retour');
    minuterie = setTimeout(basculer, 180);
  }
  function defilerEtFocaliser(n, instantane) {
    var entete = q('.entete'), hauteur = entete ? entete.getBoundingClientRect().height : 84;
    var cible = el.principal.getBoundingClientRect().top + window.pageYOffset - hauteur - 16;
    if (Math.abs(window.pageYOffset - cible) > 24) window.scrollTo({ top: cible, behavior: reduit() || instantane ? 'auto' : 'smooth' });
    var titre = q('#estim-titre-' + n);
    if (!titre) return;
    // À l'ouverture de la page, le focus est posé sans anneau visible : le visiteur
    // n'a encore rien fait ; la touche Tab repart néanmoins de l'étape affichée.
    if (instantane) {
      titre.classList.add('est-sans-anneau');
      titre.addEventListener('blur', function retirer() { titre.classList.remove('est-sans-anneau'); titre.removeEventListener('blur', retirer); });
    }
    try { titre.focus({ preventScroll: true }); } catch (e) { titre.focus(); }
  }
  function majIndicateur() {
    el.etapes.forEach(function (b) {
      var i = +b.getAttribute('data-aller');
      var courante = i === etat.etape, faite = !courante && i <= etat.etapeMax;
      b.classList.toggle('est-courante', courante);
      b.classList.toggle('est-faite', faite);
      b.disabled = i > etat.etapeMax;
      if (courante) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
      var sr = q('[data-etat-etape]', b);
      if (sr) sr.textContent = courante ? ' (étape en cours)' : faite ? ' (déjà renseignée)' : ' (à venir)';
    });
    el.progression.style.setProperty('--progression', String((etat.etape - 1) / 4));
    el.libelleSuivant.textContent = etat.etape === 4 ? 'Voir mon estimation' : 'Continuer';
  }

  /* ------------------------------------------------------------------
     10. Rendu des étapes 2 à 4
     ------------------------------------------------------------------ */
  function rendreEtape2(r) {
    var c = etat.config, cat = categorie(c.evenement);
    if (cat === 'standard') {
      el.aideAcces.textContent = 'Chaque entrée compte au moins une file de contrôle.' +
        (r && r.equipe.files ? ' Pour ' + pluriel(c.invites, 'invité', 'invités') + ', nous prévoyons ' + pluriel(r.equipe.files, 'file', 'files') + ' à l’heure de pointe.' : '');
    }
    var z = CONFIG.deplacement[c.zone];
    el.aideZone.textContent = z && z.aide ? z.aide : '';
  }

  /* Ce que l'analyse de la vacation révèle (nuit, dimanche, férié, urgence…) */
  function detecter(r, c) {
    var liste = [];
    if (!r) return liste;
    var maj = CONFIG.majorations;
    var d0 = minutesDe(c.debut), d1 = minutesDe(c.fin);
    if (r.urgence) {
      var forte = CONFIG.delaiUrgenceForteHeures && r.delaiHeures < CONFIG.delaiUrgenceForteHeures;
      var delai = forte ? CONFIG.delaiUrgenceForteHeures : CONFIG.delaiUrgenceHeures;
      var taux = r.urgenceTaux || maj.urgence;
      liste.push({ icone: 'sablier', classe: 'express', mini: true, titre: 'Mobilisation express',
        texte: 'Début dans moins de ' + delai + ' h : +' + pourcent(taux) + ' sur la main-d’œuvre.', court: 'Express +' + pourcent(taux) });
    }
    if (d0 !== null && d1 !== null && d1 <= d0) {
      liste.push({ icone: 'horloge', titre: 'Passage de minuit',
        texte: 'Fin le ' + formaterDate(decalerIso(c.date, 1), F_DATE_SANS_ANNEE) + ' à ' + formaterHeure(c.fin) + '.', court: 'Passage de minuit' });
    }
    if (r.heures.nuit > 0) {
      liste.push({ icone: 'lune', mini: true, titre: formaterDuree(r.heures.nuit / r.jours) + ' de nuit' + (r.jours > 1 ? ' par jour' : ''),
        texte: 'Entre ' + heureCourte(CONFIG.debutNuit * 60) + ' et ' + heureCourte(CONFIG.finNuit * 60) + ' : heures majorées de ' + pourcent(maj.nuit) + '.', court: 'Nuit +' + pourcent(maj.nuit) });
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
        titre: dimanches.length > 1 ? dimanches.length + ' dimanches' : capitaliser(formaterDate(dimanches[0], F_DATE_SANS_ANNEE)),
        texte: formaterDuree(r.heures.dimanche) + ' majorées de ' + pourcent(maj.dimanche) + (cumul ? ', en plus du jour férié' : '') + '.',
        court: 'Dimanche +' + pourcent(maj.dimanche) });
    }
    feries.forEach(function (f) {
      var premierMai = f.iso.slice(5) === '05-01';
      var part = premierMai ? maj.premierMai : maj.ferie;
      liste.push({ icone: 'calendrier', mini: true, classe: 'express',
        titre: (premierMai ? '1er mai' : 'Jour férié') + ' : ' + f.nom,
        texte: capitaliser(formaterDate(f.iso, F_DATE_SANS_ANNEE)) + ' : heures majorées de ' + pourcent(part) + '.',
        court: (premierMai ? '1er mai' : f.nom) + ' +' + pourcent(part) });
    });
    if (r.heures.complement > 0) {
      liste.push({ icone: 'horloge', titre: 'Vacation minimale de ' + CONFIG.minimumHeuresVacation + ' h',
        texte: formaterDuree(r.heures.reellesParVacation) + ' de présence, facturées ' + CONFIG.minimumHeuresVacation + ' h par agent (convention collective).', court: 'Minimum ' + CONFIG.minimumHeuresVacation + ' h' });
    }
    if (r.releve) {
      liste.push({ icone: 'utilisateurs', titre: 'Relève des équipes',
        texte: 'Au-delà de ' + CONFIG.dureeMaxVacation + ' h, deux agents se succèdent sur chaque poste.', court: 'Relève' });
    }
    if (r.jours > 1) {
      liste.push({ icone: 'calendrier', classe: 'neutre', titre: r.jours + ' jours consécutifs',
        texte: 'Du ' + formaterDate(c.date, F_DATE_SANS_ANNEE) + ' au ' + formaterDate(decalerIso(c.date, r.jours - 1), F_DATE_SANS_ANNEE) + '.', court: r.jours + ' jours' });
    }
    if (!r.urgence && !r.heures.nuit && !r.heures.dimanche && !r.heures.ferie && !r.heures.premierMai) {
      liste.push({ icone: 'check', classe: 'neutre', mini: true, titre: 'Aucune majoration horaire',
        texte: 'Ni nuit, ni dimanche, ni jour férié : tarif de base.', court: 'Sans majoration' });
    }
    return liste;
  }
  function pucesHtml(liste, compactes) {
    return liste.map(function (p, i) {
      return '<li class="estim-puce' + (p.classe ? ' estim-puce--' + p.classe : '') + '" style="--i:' + i + '">' +
        '<span class="estim-puce__icone" aria-hidden="true">' + icone(p.icone) + '</span>' +
        '<span><strong>' + echapper(compactes ? p.court : p.titre) + '</strong>' +
        (compactes ? '' : '<span class="estim-puce__texte">' + echapper(p.texte) + '</span>') + '</span></li>';
    }).join('');
  }

  function rendreEtape3(r) {
    var c = etat.config;
    el.dateLettres.textContent = dateValide(c.date) ? formaterDate(c.date) : '';
    majPrereglages();
    remplir(el.detection, pucesHtml(detecter(r, c), false));
    rendreFrise(r, c);
  }

  /* Frise horaire : mise en place, prestation, plages de nuit et changement de jour */
  function rendreFrise(r, c) {
    var d0 = minutesDe(c.debut), d1 = minutesDe(c.fin);
    if (!r || d0 === null || d1 === null || !dateValide(c.date)) { remplir(el.frise, ''); el.friseResume.textContent = ''; return; }
    var mep = Math.round((r.heures.miseEnPlace || 0) * 60);
    var S = d0, E = d1 <= d0 ? d1 + 1440 : d1, A = S - mep;
    // Fenêtre : heures pleines, une heure de marge de part et d'autre, 8 h au minimum
    var W0 = Math.floor((A - 60) / 60) * 60, W1 = Math.ceil((E + 60) / 60) * 60;
    if (W1 - W0 < 480) { var manque = 480 - (W1 - W0); W0 -= Math.floor(manque / 120) * 60; W1 = W0 + 480; }
    var L = W1 - W0;
    function pos(m) { return ((m - W0) / L * 100).toFixed(3) + '%'; }
    function larg(a, b) { return ((b - a) / L * 100).toFixed(3) + '%'; }

    var jours = '', j0 = Math.floor(W0 / 1440), j1 = Math.floor((W1 - 1) / 1440);
    for (var j = j0; j <= j1; j++) {
      var a = Math.max(W0, j * 1440), b = Math.min(W1, (j + 1) * 1440), part = (b - a) / L;
      var iso = decalerIso(c.date, j), f = ferieDe(iso), dim = dateUtc(iso).getUTCDay() === 0;
      var lib = part > 0.3 ? formaterDate(iso, F_DATE_COURTE) + (f ? ' · ' + f.nom : '') : part > 0.1 ? formaterDate(iso, F_JOUR) : '';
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
    piste += '<span class="estim-frise__vacation' + ((E - S) / L < 0.3 ? ' est-etroit' : '') + (mep > 0 ? '' : ' est-seule') + '" style="left:' + pos(S) + ';width:' + larg(S, E) + '">' +
      '<span>' + formaterHeure(c.debut) + '</span><span>' + formaterHeure(c.fin) + '</span></span>';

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
    el.frise.setAttribute('aria-label', 'Frise horaire : ' + (mep ? 'mise en place à ' + formaterHeure(versHhmm(A)) + ', ' : '') +
      'prestation de ' + formaterHeure(c.debut) + ' à ' + formaterHeure(c.fin) + (E > 1440 ? ' le lendemain' : '') +
      (nuitParJour ? ', dont ' + formaterDuree(nuitParJour) + ' en heures de nuit' : '') + '.');
    var legendeMep = q('.estim-frise__pastille--mep', racine);
    if (legendeMep) legendeMep.parentNode.hidden = !mep;
    el.friseResume.textContent = formaterDuree(r.heures.reellesParVacation) + ' de présence ' + parQui(r) +
      (mep ? ', mise en place incluse' : '') +
      (r.heures.complement > 0 ? ' · facturées ' + CONFIG.minimumHeuresVacation + ' h' : '') +
      (r.jours > 1 ? ' · × ' + r.jours + ' jours' : '');
  }

  /* Impact de chaque option : le moteur calcule l'estimation avec et sans */
  function rendreEtape4(r) {
    var c = etat.config;
    var niveau = NIVEAUX_VIP[c.vipNiveau];
    if (el.aideVipOption && niveau) {
      el.aideVipOption.textContent = pluriel(niveau.agentsParPersonnalite, 'agent', 'agents') + ' par personnalité, soit ' + pluriel(niveau.agentsParPersonnalite * c.vipNombre, 'agent', 'agents') + ' au total.';
    }
    if (!r) return;
    OPTIONS.forEach(function (nom) {
      var bloc = q('[data-option="' + nom + '"]', el.assistant);
      if (!bloc || bloc.hidden) return;
      var avec = Object.assign({}, c), sans = Object.assign({}, c);
      avec[nom] = true; sans[nom] = false;
      var ra = calculSur(avec), rs = calculSur(sans), sortie = q('[data-impact]', bloc);
      if (!ra || !rs || !sortie) return;
      var dAgents = (ra.equipe.total + ra.equipe.rondiers) - (rs.equipe.total + rs.equipe.rondiers);
      var pa = prix(ra), ps = prix(rs), dPrix = pa.principal.typ - ps.principal.typ;
      var morceaux = [];
      if (dAgents > 0) morceaux.push('+' + pluriel(dAgents, nom === 'optNuit' ? 'agent de nuit' : 'agent', nom === 'optNuit' ? 'agents de nuit' : 'agents'));
      if (dPrix > 0) morceaux.push('≈ +' + euros(dPrix) + ' ' + pa.unite);
      var texte = morceaux.length ? morceaux.join(' · ') : 'Couvert par l’effectif prévu';
      remplir(sortie, echapper((c[nom] ? 'Inclus : ' : '') + texte));
    });
  }

  /* ------------------------------------------------------------------
     11. Équipe : textes et pictogrammes
     ------------------------------------------------------------------ */
  var SILHOUETTE = '<svg aria-hidden="true" focusable="false"><use href="#estim-silhouette"/></svg>';
  function unitesEquipe(e) {
    var roles = [
      { role: 'coordinateur', n: e.coordinateurs, marque: 'radio' },
      { role: 'chef', n: e.chefsEquipe, marque: 'etoile' },
      { role: 'agent', n: e.agents, marque: null },
      { role: 'vip', n: e.vip, marque: 'vip' },
      { role: 'nuit', n: e.rondiers, marque: 'lune' }
    ];
    var unites = [];
    roles.forEach(function (r) {
      var n = r.n || 0, groupes = n > SEUIL_GROUPE ? Math.floor(n / TAILLE_GROUPE) : 0, reste = n - groupes * TAILLE_GROUPE;
      for (var g = 0; g < groupes; g++) unites.push({ role: r.role, marque: r.marque, groupe: TAILLE_GROUPE, cle: r.role + '-g' + g });
      for (var i = 0; i < reste; i++) unites.push({ role: r.role, marque: r.marque, groupe: 0, cle: r.role + '-' + i });
    });
    return unites;
  }
  function pictoHtml(u, entrant, rang) {
    var contenu = u.groupe ? SILHOUETTE + SILHOUETTE + SILHOUETTE + '<b>×' + u.groupe + '</b>' : SILHOUETTE;
    if (u.marque) contenu += '<span class="estim-picto__marque">' + icone(u.marque) + '</span>';
    return '<span class="estim-picto estim-picto--' + u.role + (u.groupe ? ' estim-picto--groupe' : '') + (entrant ? ' est-entrant' : '') + '"' +
      (entrant ? ' style="animation-delay:' + Math.min(rang * 35, 420) + 'ms"' : '') + '>' + contenu + '</span>';
  }
  function rendrePictos(conteneur, unites) {
    var avant = conteneur._cles || {}, apres = {}, rang = 0;
    var html = unites.map(function (u) {
      apres[u.cle] = true;
      var entrant = !avant[u.cle] && !reduit();
      return pictoHtml(u, entrant, entrant ? rang++ : 0);
    }).join('');
    conteneur._cles = apres;
    conteneur.innerHTML = html;
  }
  function pictosFantomes(conteneur) {
    conteneur._cles = {};
    remplir(conteneur, [0, 1, 2].map(function () { return '<span class="estim-picto estim-picto--fantome">' + SILHOUETTE + '</span>'; }).join(''));
  }
  function effectif(e) { return e.total + (e.rondiers || 0); }
  function libellesEquipe(e, cat) {
    var parts = [];
    if (e.agents) parts.push(pluriel(e.agents, cat === 'site' ? 'agent de surveillance' : 'agent de sécurité', cat === 'site' ? 'agents de surveillance' : 'agents de sécurité'));
    if (e.chefsEquipe) parts.push(pluriel(e.chefsEquipe, 'chef d’équipe', 'chefs d’équipe'));
    if (e.coordinateurs) parts.push(pluriel(e.coordinateurs, 'responsable de dispositif', 'responsables de dispositif'));
    if (e.vip) parts.push(pluriel(e.vip, 'agent d’accompagnement VIP', 'agents d’accompagnement VIP'));
    if (e.rondiers) parts.push(pluriel(e.rondiers, 'agent de nuit', 'agents de nuit'));
    var dont = [];
    if (e.feminins) dont.push(pluriel(e.feminins, 'agente', 'agentes') + ' pour les palpations');
    if (e.bilingues) dont.push(pluriel(e.bilingues, 'agent bilingue', 'agents bilingues'));
    return parts.join(', ') + (dont.length ? ', dont ' + dont.join(' et ') : '') + '.';
  }
  function compositionHtml(r, c) {
    var e = r.equipe, cat = categorie(c.evenement), lignes = [];
    function ligne(role, marque, n, sing, plur, dont) {
      return '<li>' + pictoHtml({ role: role, marque: marque, groupe: 0 }, false, 0) +
        '<span><strong>' + nombre(n) + '</strong> ' + (n > 1 ? plur : sing) + (dont ? '<span class="estim-composition__dont">' + dont + '</span>' : '') + '</span></li>';
    }
    if (e.agents) lignes.push(ligne('agent', null, e.agents, cat === 'site' ? 'agent de surveillance' : 'agent de sécurité', cat === 'site' ? 'agents de surveillance' : 'agents de sécurité',
      e.feminins ? 'dont ' + pluriel(e.feminins, 'agente', 'agentes') + ' pour les palpations' : (e.files ? pluriel(e.files, 'file', 'files') + ' de contrôle à l’entrée' : '')));
    if (e.chefsEquipe) lignes.push(ligne('chef', 'etoile', e.chefsEquipe, 'chef d’équipe', 'chefs d’équipe', 'Coordination des postes'));
    if (e.coordinateurs) lignes.push(ligne('coordinateur', 'radio', e.coordinateurs, 'responsable de dispositif', 'responsables de dispositif', 'Votre interlocuteur unique le jour J'));
    if (e.vip) {
      var nv = NIVEAUX_VIP[c.vipNiveau];
      lignes.push(ligne('vip', 'vip', e.vip, 'agent d’accompagnement VIP', 'agents d’accompagnement VIP', (nv ? nv.libelle + ' · ' : '') + pluriel(c.vipNombre, 'personnalité', 'personnalités')));
    }
    if (e.rondiers) lignes.push(ligne('nuit', 'lune', e.rondiers, 'agent de surveillance de nuit', 'agents de surveillance de nuit', pluriel(c.nuits, 'nuit', 'nuits') + ' de montage / démontage'));
    if (e.bilingues) lignes.push('<li><span class="estim-composition__puce" aria-hidden="true">' + icone('langues') + '</span><span>dont <strong>' + nombre(e.bilingues) + '</strong> ' + (e.bilingues > 1 ? 'agents bilingues' : 'agent bilingue') + '</span></li>');
    if (r.releve) lignes.push('<li><span class="estim-composition__puce" aria-hidden="true">' + icone('utilisateurs') + '</span><span>Relève organisée : deux agents se succèdent sur chaque poste</span></li>');
    return lignes.join('');
  }
  function rangNiveau(r) { return r ? ({ essentiel: 1, renforce: 2, haute: 3 }[r.niveau.code] || 1) : 0; }
  function resumePublic(c) {
    var cat = categorie(c.evenement), z = CONFIG.deplacement[c.zone];
    var morceaux = [];
    if (cat === 'standard') {
      morceaux.push(pluriel(c.invites, 'invité', 'invités'));
      if (PROFILS[c.profilPublic]) morceaux.push(PROFILS[c.profilPublic].libelle.toLowerCase());
      if (c.alcool) morceaux.push('avec alcool');
    } else if (cat === 'vip') {
      morceaux.push(pluriel(c.vipNombre, 'personnalité', 'personnalités'));
      if (NIVEAUX_VIP[c.vipNiveau]) morceaux.push(NIVEAUX_VIP[c.vipNiveau].libelle.toLowerCase());
    } else {
      morceaux.push(libelleDe(SITES, c.typeSite));
    }
    if (z) morceaux.push(z.libelle);
    return morceaux.join(' · ');
  }
  function texteQuand(c) {
    return capitaliser(formaterDate(c.date)) + ' · ' + formaterHeure(c.debut) + ' → ' + formaterHeure(c.fin) + (c.jours > 1 ? ' · ' + c.jours + ' jours' : '');
  }
  // Au-delà de la durée maximale d'une vacation, deux agents se relaient :
  // la durée de présence s'entend alors par poste, et non par agent.
  function parQui(r) { return r.releve ? 'par poste, en relève' : 'par agent'; }
  function texteHeures(r) {
    var h = r.heures;
    return formaterDuree(h.reellesParVacation) + ' de présence ' + parQui(r) + (r.jours > 1 ? ' et par jour' : '') +
      (h.complement > 0 ? ', facturées ' + CONFIG.minimumHeuresVacation + ' h' : '') + '.';
  }

  /* ------------------------------------------------------------------
     12. Récapitulatif en direct
     ------------------------------------------------------------------ */
  function animerCompteur(noeud, cible) {
    if (!noeud) return;
    var depart = typeof noeud._valeur === 'number' ? noeud._valeur : 0;
    if (noeud._raf) { cancelAnimationFrame(noeud._raf); noeud._raf = null; }
    noeud._valeur = cible;
    if (reduit() || depart === cible || document.hidden) { noeud.textContent = chiffreFin(cible); return; }
    var t0 = null, duree = 650;
    function pas(t) {
      if (t0 === null) t0 = t;
      var p = Math.min(1, (t - t0) / duree), e = 1 - Math.pow(1 - p, 3);
      noeud.textContent = chiffreFin(p < 1 ? Math.round((depart + (cible - depart) * e) / 10) * 10 : cible);
      noeud._raf = p < 1 ? requestAnimationFrame(pas) : null;
    }
    noeud._raf = requestAnimationFrame(pas);
  }
  var derniereAnnonce = '', minuterieAnnonce = null;
  function annoncer(texte) {
    if (texte === derniereAnnonce) return;
    derniereAnnonce = texte;
    clearTimeout(minuterieAnnonce);
    minuterieAnnonce = setTimeout(function () { el.annonce.textContent = texte; }, 900);
  }

  function rendreRecap(r) {
    var c = etat.config, vide = !r;
    racine.classList.toggle('est-vide', vide);
    var ui = c.evenement && TYPES_UI[c.evenement] ? TYPES_UI[c.evenement].icone : 'bouclier';
    if (el.recapIcone.getAttribute('data-icone') !== ui) {
      var premiere = !el.recapIcone.hasAttribute('data-icone');
      el.recapIcone.setAttribute('data-icone', ui);
      el.recapIcone.innerHTML = icone(ui);
      if (!premiere && !reduit()) relancer(el.recapIcone, 'est-change');
    }
    el.recapType.textContent = c.evenement ? EVENEMENTS[c.evenement].libelle : 'Votre événement';
    el.recapMeta.textContent = c.evenement ? resumePublic(c) : 'Choisissez un type d’événement pour démarrer.';
    var quandVisible = !vide && etat.etapeMax >= 3 && dateValide(c.date);
    el.recapQuand.hidden = !quandVisible;
    if (quandVisible) remplir(el.recapQuand, icone('calendrier') + '<span>' + echapper(texteQuand(c)) + '</span>');

    if (vide) {
      el.recapTotal.innerHTML = '';
      pictosFantomes(el.recapPictos);
      el.recapEquipe.textContent = 'Votre équipe apparaîtra ici.';
      el.recapJauge.setAttribute('data-rang', '0');
      el.recapNiveau.textContent = '—';
      [el.recapMin, el.recapMax].forEach(function (n) { if (n._raf) cancelAnimationFrame(n._raf); n._raf = null; n._valeur = 0; n.textContent = '—'; });
      el.recapUnite.textContent = '€ ' + (particulier() ? 'TTC' : 'HT');
      el.recapBudgetSr.textContent = 'Budget non encore estimé.';
      el.recapTtc.textContent = '';
      el.recapHeures.textContent = '—';
      remplir(el.recapPuces, '');
      el.barreAgents.textContent = 'Votre estimation';
      el.barreBudget.textContent = 'Choisissez votre événement';
      return;
    }
    var e = r.equipe, cat = categorie(c.evenement), p = prix(r), n = effectif(e);
    el.recapTotal.innerHTML = nombre(n) + ' <small>' + (n > 1 ? 'agents' : 'agent') + '</small>';
    rendrePictos(el.recapPictos, unitesEquipe(e));
    el.recapEquipe.textContent = capitaliser(libellesEquipe(e, cat));
    el.recapJauge.setAttribute('data-rang', String(rangNiveau(r)));
    el.recapNiveau.textContent = 'Dispositif ' + r.niveau.libelle.toLowerCase();
    var change = el.recapMin._valeur !== p.principal.min || el.recapMax._valeur !== p.principal.max || el.recapUnite.textContent.indexOf(p.unite) < 0;
    animerCompteur(el.recapMin, p.principal.min);
    animerCompteur(el.recapMax, p.principal.max);
    el.recapUnite.textContent = '€ ' + p.unite;
    el.recapFourchette.classList.toggle('est-long', p.principal.max >= 100000);
    if (change && !reduit()) relancer(el.recapBudget, 'est-maj');
    el.recapBudgetSr.textContent = 'Budget estimé entre ' + euros(p.principal.min) + ' et ' + euros(p.principal.max) + ' ' + p.unite + '.';
    el.recapTtc.innerHTML = 'Soit <strong>' + fourchette(p.secondaire.min, p.secondaire.max) + ' ' + p.uniteSecondaire + '</strong> · typique ' + euros(p.principal.typ) + ' ' + p.unite;
    el.recapHeures.textContent = texteHeures(r);
    remplir(el.recapPuces, pucesHtml(detecter(r, c).filter(function (x) { return x.mini; }), true));
    el.barreAgents.textContent = 'Dispositif ' + r.niveau.libelle.toLowerCase();
    el.barreBudget.innerHTML = pluriel(n, 'agent', 'agents') + ' · <b>' + fourchette(p.principal.min, p.principal.max) + ' ' + p.unite + '</b>';
    annoncer('Estimation mise à jour : ' + pluriel(n, 'agent', 'agents') + ', de ' + euros(p.principal.min) + ' à ' + euros(p.principal.max) + ' ' + p.unite + '.');
  }

  // Sur ordinateur, le récapitulatif collant défile à l'intérieur de son cadre
  // lorsqu'il dépasse la hauteur de l'écran : un fondu en bas signale alors
  // la suite du contenu, et disparaît une fois le bas atteint.
  function majDefilementRecap() {
    var a = el.recap;
    if (!a) return;
    var defilable = a.scrollHeight > a.clientHeight + 2;
    a.classList.toggle('est-defilable', defilable);
    a.classList.toggle('est-fin', !defilable || a.scrollTop + a.clientHeight >= a.scrollHeight - 2);
  }

  /* ------------------------------------------------------------------
     13. Écran de résultat (étape 5)
     ------------------------------------------------------------------ */
  function lignesDemande(c, r) {
    var cat = categorie(c.evenement), z = CONFIG.deplacement[c.zone], lignes = [];
    lignes.push({ dt: 'Événement', dd: EVENEMENTS[c.evenement].libelle, etape: 1 });
    lignes.push({ dt: 'Vous êtes', dd: libelleDe(CLIENTS, c.client) + (particulier() ? ' · prix TTC' : ' · prix HT'), etape: 1 });
    if (cat === 'standard') {
      lignes.push({ dt: 'Public', dd: pluriel(c.invites, 'invité', 'invités') + ' · ' + (PROFILS[c.profilPublic] ? PROFILS[c.profilPublic].libelle.toLowerCase() : '') + (c.alcool ? ' · avec alcool' : ' · sans alcool'), etape: 2 });
      lignes.push({ dt: 'Lieu', dd: libelleDe(LIEUX, c.lieu) + ' · ' + pluriel(c.acces, 'entrée', 'entrées'), etape: 2 });
    } else if (cat === 'vip') {
      lignes.push({ dt: 'Personnalités', dd: pluriel(c.vipNombre, 'personnalité', 'personnalités') + (NIVEAUX_VIP[c.vipNiveau] ? ' · ' + NIVEAUX_VIP[c.vipNiveau].libelle.toLowerCase() : ''), etape: 2 });
    } else {
      lignes.push({ dt: 'Site', dd: libelleDe(SITES, c.typeSite) + ' · ' + pluriel(c.agentsSite, 'agent', 'agents'), etape: 2 });
    }
    lignes.push({ dt: 'Zone', dd: (z ? z.libelle : '') + (c.ville ? ' · ' + c.ville : ''), etape: 2 });
    lignes.push({ dt: 'Date', dd: capitaliser(formaterDate(c.date)) + (c.jours > 1 ? ' · ' + c.jours + ' jours' : ''), etape: 3 });
    lignes.push({ dt: 'Horaires', dd: formaterHeure(c.debut) + ' → ' + formaterHeure(c.fin) + (minutesDe(c.fin) <= minutesDe(c.debut) ? ' (le lendemain)' : ''), etape: 3 });
    var opts = OPTIONS.filter(function (o) {
      var bloc = q('[data-option="' + o + '"]', el.assistant);
      return c[o] && bloc && !bloc.hidden;
    }).map(function (o) { return OPTIONS_LIBELLES[o]; });
    lignes.push({ dt: 'Options', dd: opts.length ? opts.join(', ') : 'Aucune', etape: 4 });
    lignes.push({ dt: 'Tenue', dd: libelleDe(TENUES, c.tenue), etape: 4 });
    return lignes;
  }

  /* Tableau « Détail du calcul » à partir des lignes du moteur */
  var GROUPES = [
    { type: 'poste', titre: 'Personnel' },
    { type: 'majoration', titre: 'Majorations' },
    { type: 'option', titre: 'Options' },
    { type: 'frais', titre: 'Déplacement et hébergement' }
  ];
  function tableauHtml(r) {
    var p = prix(r), corps = '';
    GROUPES.forEach(function (g) {
      var lignes = r.lignes.filter(function (l) { return l.type === g.type; });
      if (!lignes.length) return;
      corps += '<tr class="estim-tableau__groupe"><th colspan="5" scope="colgroup">' + g.titre + '</th></tr>';
      lignes.forEach(function (l) {
        var qte = l.quantite != null ? nombre(l.quantite) : '';
        var heures = l.heures != null ? formaterDuree(l.heures) : '';
        var base = l.type === 'poste' && l.taux != null ? euros(l.taux) + '/h'
          : l.type === 'option' && CONFIG.supplementBilingue ? '+' + euros(CONFIG.supplementBilingue.typ) + '/h' : '';
        var resume = [qte && heures ? qte + ' × ' + heures : qte ? qte + ' pers.' : '', base].filter(Boolean).join(' · ');
        corps += '<tr>' +
          '<td class="estim-tableau__libelle">' + echapper(l.libelle) +
            (l.detail ? '<small>' + echapper(l.detail) + '</small>' : '') +
            (resume ? '<span class="estim-tableau__mobile">' + echapper(resume) + '</span>' : '') + '</td>' +
          '<td class="num" data-col="qte">' + qte + '</td>' +
          '<td class="num" data-col="heures">' + heures + '</td>' +
          '<td class="num" data-col="base">' + base + '</td>' +
          '<td class="num" data-col="montant">' + fourchette(Math.round(l.bas), Math.round(l.haut)) + '</td></tr>';
      });
    });
    var tva = { min: r.ttc.min - r.ht.min, max: r.ttc.max - r.ht.max };
    var pied =
      '<tr class="estim-tableau__total' + (particulier() ? '' : ' est-principal') + '"><th scope="row" colspan="4">Total estimé HT</th><td class="num">' + fourchette(r.ht.min, r.ht.max) + '</td></tr>' +
      '<tr class="estim-tableau__tva"><th scope="row" colspan="4">TVA (' + pourcent(CONFIG.tva) + ')</th><td class="num">' + fourchette(tva.min, tva.max) + '</td></tr>' +
      '<tr class="estim-tableau__ttc' + (particulier() ? ' est-principal' : '') + '"><th scope="row" colspan="4">Total estimé TTC</th><td class="num">' + fourchette(r.ttc.min, r.ttc.max) + '</td></tr>';
    return '<table class="estim-tableau"><caption class="sr-only">Détail du calcul de l’estimation, fourchette basse et haute</caption>' +
      '<thead><tr><th scope="col">Poste</th><th scope="col" class="num">Qté</th><th scope="col" class="num">Heures / pers.</th><th scope="col" class="num">Taux</th><th scope="col" class="num">Montant HT</th></tr></thead>' +
      '<tbody>' + corps + '</tbody><tfoot>' + pied + '</tfoot></table>' +
      '<p class="estim-tableau__note">Montants hors taxes, fourchette basse – haute selon le profil des agents retenus ; taux horaires typiques. Totaux arrondis à la dizaine d’euros' + (p.unite === 'TTC' ? ' ; prix affichés TTC pour un particulier.' : '.') + '</p>';
  }

  function rendreResultat(r) {
    if (!r) return;
    var c = etat.config, e = r.equipe, cat = categorie(c.evenement), p = prix(r), n = effectif(e);
    var z = CONFIG.deplacement[c.zone];
    var resume = [EVENEMENTS[c.evenement].libelle];
    if (cat === 'standard') resume.push(pluriel(c.invites, 'invité', 'invités'));
    else if (cat === 'vip') resume.push(pluriel(c.vipNombre, 'personnalité', 'personnalités'));
    else resume.push(libelleDe(SITES, c.typeSite));
    resume.push(formaterDate(c.date) + (c.jours > 1 ? ' (' + c.jours + ' jours)' : ''));
    resume.push(plageHoraire(c));
    if (z) resume.push(z.libelle + (c.ville ? ', ' + c.ville : ''));
    remplir(el.resResume, resume.map(function (t, i) { return '<span>' + (i === 0 ? '<strong>' + echapper(t) + '</strong>' : echapper(t)) + '</span>'; }).join(''));

    el.resBadge.classList.toggle('estim-badge--haute', r.niveau.code === 'haute');
    el.resNiveau.textContent = 'Dispositif ' + r.niveau.libelle.toLowerCase();
    el.resJauge.setAttribute('data-rang', String(rangNiveau(r)));
    el.resNiveauTexte.textContent = r.niveau.texte;
    el.resTotal.innerHTML = nombre(n) + ' <small>' + (n > 1 ? 'agents' : 'agent') + '</small>';
    rendrePictos(el.resPictos, unitesEquipe(e));
    remplir(el.resComposition, compositionHtml(r, c));
    remplir(el.resHeures, icone('horloge') + '<span><strong>' + formaterDuree(r.heures.reellesParVacation) + '</strong> de présence ' + parQui(r) + (r.jours > 1 ? ' et par jour, sur ' + r.jours + ' jours' : '') +
      (r.heures.miseEnPlace ? ', mise en place incluse' : '') + ' · ' + formaterHeure(c.debut) + ' → ' + formaterHeure(c.fin) +
      (r.heures.complement > 0 ? ' · facturées ' + CONFIG.minimumHeuresVacation + ' h (vacation minimale)' : '') +
      (r.heures.nuit ? ' · dont ' + formaterDuree(r.heures.nuit / r.jours) + ' de nuit' : '') + '</span>');

    if (!resultatsVus) { el.resMin._valeur = 0; el.resMax._valeur = 0; resultatsVus = true; }
    animerCompteur(el.resMin, p.principal.min);
    animerCompteur(el.resMax, p.principal.max);
    el.resUnite.textContent = '€ ' + p.unite;
    el.resFourchette.classList.toggle('est-long', p.principal.max >= 100000);
    el.resBudgetSr.textContent = 'Budget estimé entre ' + euros(p.principal.min) + ' et ' + euros(p.principal.max) + ' ' + p.unite + '.';
    el.resTypique.textContent = euros(p.principal.typ) + ' ' + p.unite;
    el.resAutreLabel.textContent = particulier() ? 'Soit, hors taxes' : 'Soit, toutes taxes comprises';
    el.resAutre.textContent = fourchette(p.secondaire.min, p.secondaire.max) + ' ' + p.uniteSecondaire;
    remplir(el.resPuces, pucesHtml(detecter(r, c).filter(function (x) { return x.mini; }), true));

    remplir(el.resRaisons, r.equipe.raisons.map(function (t) { return '<li>' + echapper(t) + '</li>'; }).join(''));
    remplir(el.resDemande, lignesDemande(c, r).map(function (l) {
      return '<div><dt>' + l.dt + '</dt><dd>' + echapper(l.dd) + '</dd><button type="button" class="estim-modifier" data-aller="' + l.etape + '" aria-label="Modifier : ' + echapper(l.dt.toLowerCase()) + '">Modifier</button></div>';
    }).join(''));
    remplir(el.resTableau, tableauHtml(r));
    el.resNotesBloc.hidden = !r.notes.length;
    remplir(el.resNotes, r.notes.map(function (nt) {
      return '<article class="estim-note"><span class="estim-note__icone" aria-hidden="true">' + icone(iconeNote(nt.titre)) + '</span>' +
        '<h4 class="estim-note__titre">' + echapper(nt.titre) + '</h4><p class="estim-note__texte">' + echapper(nt.texte) + '</p></article>';
    }).join(''));

    // Pièce jointe visuelle et champ caché du formulaire de demande
    el.pjTitre.textContent = 'Estimation · ' + EVENEMENTS[c.evenement].libelle;
    el.pjDetail.textContent = 'Dispositif ' + r.niveau.libelle.toLowerCase() + ' · ' + pluriel(n, 'agent', 'agents') + ' · ' + formaterDate(c.date, F_DATE_SANS_ANNEE);
    el.pjMontant.innerHTML = fourchette(p.principal.min, p.principal.max) + ' <small>' + p.unite + '</small>';
    el.champEstimation.value = texteEstimation(r);
  }
  function texteEstimation(r) {
    var c = etat.config, p = prix(r);
    return [
      'Estimation SKL Security — ' + EVENEMENTS[c.evenement].libelle,
      resumePublic(c),
      capitaliser(formaterDate(c.date)) + ', ' + formaterHeure(c.debut) + ' → ' + formaterHeure(c.fin) + (c.jours > 1 ? ', ' + c.jours + ' jours' : ''),
      capitaliser(libellesEquipe(r.equipe, categorie(c.evenement))),
      'Budget estimé : ' + fourchette(p.principal.min, p.principal.max) + ' ' + p.unite + ' (soit ' + fourchette(p.secondaire.min, p.secondaire.max) + ' ' + p.uniteSecondaire + ')',
      'Lien : ' + lienEstimation()
    ].join('\n');
  }

  /* ------------------------------------------------------------------
     14. Version imprimable (seule l'estimation s'imprime)
     ------------------------------------------------------------------ */
  function rendreImpression() {
    var r = dernier || calculSur(etat.config), c = etat.config;
    var maintenant = new Date();
    var horodatage = 'Établie le ' + F_JOUR_MOIS.format(maintenant).replace(/^1 /, '1er ') + ' à ' + maintenant.getHours() + ' h ' + String(maintenant.getMinutes()).padStart(2, '0');
    var tete = '<header class="estim-imp__tete"><img src="assets/img/logo-skl-security-sombre.webp" alt="SKL Security" width="765" height="299">' +
      '<div class="estim-imp__doc"><p class="estim-imp__doc-titre">Estimation indicative</p><p>' + horodatage + '</p><p>skl-security.fr</p></div></header>';
    var pied = '<footer class="estim-imp__pied">' +
      '<p class="estim-imp__mention">Estimation indicative et non contractuelle, établie selon les usages de la profession ; le devis définitif est établi après échange avec nos équipes.</p>' +
      '<p>SKL Security · 254 rue Vendôme, 69003 Lyon · 07 44 53 92 50 · contact@skl-security.fr · 24h/24 – 7j/7</p>' +
      '<p class="estim-imp__legal">Autorisation d’exercer n° AUT-069-2123-07-01-2024-094183 délivrée par le CNAPS</p>' +
      '<p class="estim-imp__legal">L’autorisation d’exercice ne confère aucune prérogative de puissance publique à l’entreprise ou aux personnes qui en bénéficient (art. L612-14 CSI)</p>' +
      '<p class="estim-imp__signature">Maquette — Levan Olhesashvili</p></footer>';
    if (!r) {
      el.impression.innerHTML = tete + '<p class="estim-imp__titre">Aucune estimation en cours</p><p class="estim-imp__sous-titre">Rendez-vous sur skl-security.fr pour estimer votre dispositif, ou appelez-nous au 07 44 53 92 50.</p>' + pied;
      return;
    }
    var e = r.equipe, cat = categorie(c.evenement), p = prix(r), n = effectif(e);
    var membres = [];
    if (e.agents) membres.push(pluriel(e.agents, cat === 'site' ? 'agent de surveillance' : 'agent de sécurité', cat === 'site' ? 'agents de surveillance' : 'agents de sécurité') + (e.feminins ? ', dont ' + pluriel(e.feminins, 'agente', 'agentes') + ' pour les palpations' : ''));
    if (e.chefsEquipe) membres.push(pluriel(e.chefsEquipe, 'chef d’équipe', 'chefs d’équipe'));
    if (e.coordinateurs) membres.push(pluriel(e.coordinateurs, 'responsable de dispositif', 'responsables de dispositif'));
    if (e.vip) membres.push(pluriel(e.vip, 'agent d’accompagnement VIP', 'agents d’accompagnement VIP') + (NIVEAUX_VIP[c.vipNiveau] ? ' (' + NIVEAUX_VIP[c.vipNiveau].libelle.toLowerCase() + ')' : ''));
    if (e.rondiers) membres.push(pluriel(e.rondiers, 'agent de surveillance de nuit', 'agents de surveillance de nuit') + ', ' + pluriel(c.nuits, 'nuit', 'nuits'));
    if (e.bilingues) membres.push('dont ' + pluriel(e.bilingues, 'agent bilingue', 'agents bilingues'));
    var demande = lignesDemande(c, r).map(function (l) { return '<div><dt>' + l.dt + '</dt><dd>' + echapper(l.dd) + '</dd></div>'; }).join('');
    var notesHtml = r.notes.map(function (nt) { return '<div class="estim-imp__note"><strong>' + echapper(nt.titre) + '</strong><p>' + echapper(nt.texte) + '</p></div>'; }).join('');
    el.impression.innerHTML = tete +
      '<p class="estim-imp__titre">' + echapper(EVENEMENTS[c.evenement].libelle) + '</p>' +
      '<p class="estim-imp__sous-titre">' + echapper(resumePublic(c)) + ' · ' + echapper(texteQuand(c)) + '</p>' +
      '<div class="estim-imp__grille">' +
        '<section class="estim-imp__boite"><h2 class="estim-imp__h">Équipe recommandée · ' + pluriel(n, 'agent', 'agents') + '</h2>' +
          '<ul class="estim-imp__liste">' + membres.map(function (m) { return '<li>' + echapper(capitaliser(m)) + '</li>'; }).join('') + '</ul>' +
          '<p><strong>Dispositif ' + echapper(r.niveau.libelle.toLowerCase()) + '</strong> — ' + echapper(r.niveau.texte) + '</p></section>' +
        '<section class="estim-imp__boite estim-imp__boite--budget"><h2 class="estim-imp__h">Budget estimé</h2>' +
          '<p class="estim-imp__fourchette">' + fourchette(p.principal.min, p.principal.max) + ' <small>' + p.unite + '</small></p>' +
          '<p>Montant typique : ' + euros(p.principal.typ) + ' ' + p.unite + '</p>' +
          '<p>Soit ' + fourchette(p.secondaire.min, p.secondaire.max) + ' ' + p.uniteSecondaire + (p.unite === 'HT' ? ' (TVA ' + pourcent(CONFIG.tva) + ')' : '') + '</p>' +
          '<p>' + echapper(texteHeures(r)) + '</p></section>' +
      '</div>' +
      '<section class="estim-imp__section"><h2 class="estim-imp__h">Votre demande</h2><dl class="estim-imp__demande">' + demande + '</dl></section>' +
      '<section class="estim-imp__section estim-imp__section--tableau"><h2 class="estim-imp__h">Détail du calcul</h2>' + tableauHtml(r) + '</section>' +
      (notesHtml ? '<section class="estim-imp__section"><h2 class="estim-imp__h">Bon à savoir</h2><div class="estim-imp__notes">' + notesHtml + '</div></section>' : '') +
      pied;
  }

  /* ------------------------------------------------------------------
     15. Récapitulatif mobile (barre collante dépliable)
     ------------------------------------------------------------------ */
  function basculerRecap(ouvrir) {
    if (ouvrir === undefined) ouvrir = !el.recap.classList.contains('est-ouvert');
    if (ouvrir && !medias.mobile.matches) ouvrir = false;
    el.recap.classList.toggle('est-ouvert', ouvrir);
    el.bascule.setAttribute('aria-expanded', String(ouvrir));
    el.barreLibelle.textContent = ouvrir ? 'Fermer' : 'Détails';
    el.voile.hidden = !ouvrir;
    document.body.classList.toggle('estim-recap-ouvert', ouvrir);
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
  var surChangementMedia = function () { if (!medias.mobile.matches) basculerRecap(false); if (etat.etape === 3) rendreEtape3(dernier); };
  if (medias.mobile.addEventListener) medias.mobile.addEventListener('change', surChangementMedia);
  else if (medias.mobile.addListener) medias.mobile.addListener(surChangementMedia);

  /* ------------------------------------------------------------------
     16. Messages, lien de partage, impression, recommencer
     ------------------------------------------------------------------ */
  var minuterieToast = null;
  function toast(texte, nomIcone) {
    el.toast.innerHTML = icone(nomIcone || 'check') + '<span>' + echapper(texte) + '</span>';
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
    }
    if (cat === 'vip' || (cat === 'standard' && c.optVip)) { p.set('personnalites', c.vipNombre); p.set('niveau', c.vipNiveau); }
    if (cat === 'site') { p.set('agents', c.agentsSite); p.set('site', c.typeSite); }
    p.set('zone', c.zone);
    if (c.ville) p.set('ville', c.ville);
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
  function lireUrl() {
    var p = new URLSearchParams(location.search);
    var type = p.get('evenement');
    if (!EVENEMENTS[type]) return null;
    var c = configVierge();
    etat.config = c;
    choisirType(type, false);
    var complet = p.has('date') || p.get('etape') === '5';
    var brut = Object.assign({}, c);
    if (p.has('client')) { brut.client = p.get('client'); brut.clientManuel = true; }
    if (p.has('invites')) brut.invites = p.get('invites');
    if (p.has('alcool')) brut.alcool = p.get('alcool');
    if (p.has('profil')) brut.profilPublic = p.get('profil');
    if (p.has('lieu')) brut.lieu = p.get('lieu');
    if (p.has('entrees')) brut.acces = p.get('entrees');
    if (p.has('personnalites')) brut.vipNombre = p.get('personnalites');
    if (p.has('niveau')) brut.vipNiveau = p.get('niveau');
    if (p.has('agents')) brut.agentsSite = p.get('agents');
    if (p.has('site')) brut.typeSite = p.get('site');
    ['zone', 'ville', 'date', 'debut', 'fin', 'jours', 'bilingues', 'nuits', 'agentsNuit', 'tenue'].forEach(function (k) { if (p.has(k)) brut[k] = p.get(k); });
    if (p.has('options')) {
      var liste = p.get('options').split(',');
      OPTIONS.forEach(function (o) { brut[o] = liste.indexOf(OPTIONS_URL[o]) >= 0; });
    }
    var config = assainir(brut, c);
    config.evenement = type;
    // Date illisible dans le lien : vidée, pour être remplacée et signalée à l'étape 3
    if (p.has('date') && !dateValide(p.get('date'))) config.date = '';
    return { config: config, etape: complet ? 5 : 2, etapeMax: complet ? 5 : 2 };
  }
  function nettoyerUrl() {
    if (!window.history || !history.replaceState) return;
    var p = new URLSearchParams(location.search), garder = new URLSearchParams();
    if (p.get('capture') === '1') garder.set('capture', '1');
    var requete = garder.toString();
    history.replaceState(null, '', location.pathname + (requete ? '?' + requete : '') + location.hash);
  }

  function copierTexte(texte) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(texte);
    return new Promise(function (ok, ko) {
      var zone = document.createElement('textarea');
      zone.value = texte; zone.setAttribute('readonly', '');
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
    var libelle = q('[data-copier-libelle]', bouton), aide = q('[data-copier-aide]', bouton), use = q('[data-copier-icone] use', bouton);
    copierTexte(lien).then(function () {
      bouton.classList.add('est-copie');
      if (use) use.setAttribute('href', '#i-check');
      libelle.textContent = 'Lien copié';
      aide.textContent = 'Collez-le dans un e-mail ou un message';
      toast('Le lien de votre estimation est copié.');
      clearTimeout(bouton._minuterie);
      bouton._minuterie = setTimeout(function () {
        bouton.classList.remove('est-copie');
        if (use) use.setAttribute('href', '#estim-lien');
        libelle.textContent = 'Copier le lien de cette estimation';
        aide.textContent = 'Pour la retrouver ou la transmettre';
      }, 2800);
    }, function () {
      // Copie impossible : le lien est proposé dans un champ à sélectionner
      el.lienSecours.hidden = false;
      el.lienChamp.value = lien;
      el.lienChamp.focus(); el.lienChamp.select();
      toast('Copiez le lien affiché sous les boutons.', 'info');
    });
  }

  function demanderRecommencer(bouton) {
    var libelle = q('[data-recommencer-libelle]', bouton);
    if (bouton.classList.contains('est-a-confirmer')) { recommencer(); return; }
    bouton.classList.add('est-a-confirmer');
    if (libelle) libelle.textContent = 'Confirmer ?';
    clearTimeout(bouton._minuterie);
    bouton._minuterie = setTimeout(function () { reinitialiserBouton(bouton); }, 3500);
  }
  function reinitialiserBouton(bouton) {
    bouton.classList.remove('est-a-confirmer');
    var libelle = q('[data-recommencer-libelle]', bouton);
    if (libelle) libelle.textContent = 'Recommencer';
  }
  function recommencer() {
    qq('[data-recommencer]', racine).forEach(function (b) { clearTimeout(b._minuterie); reinitialiserBouton(b); });
    etat.config = configVierge();
    etat.etapeMax = 1;
    resultatsVus = false;
    try { localStorage.removeItem(CLE_STOCKAGE); } catch (err) { /* stockage indisponible */ }
    if (el.restauration) el.restauration.hidden = true;
    remplir(el.astuce, '');
    qq('[data-erreur]', racine).forEach(function (b) { b.hidden = true; });
    if (el.formulaireDevis) { el.formulaireDevis.reset(); el.formulaireDevis.classList.remove('est-envoye'); qq('.est-invalide', el.formulaireDevis).forEach(function (x) { x.classList.remove('est-invalide'); }); }
    if (el.lienSecours) el.lienSecours.hidden = true;
    basculerRecap(false);
    ecrireFormulaire();
    adapterAuType();
    construirePrereglages();
    afficherEtape(1, { force: true });
    toast('Nouvelle estimation : vos réponses ont été effacées.', 'info');
  }

  /* ------------------------------------------------------------------
     17. Sauvegarde locale (sur cet appareil uniquement)
     ------------------------------------------------------------------ */
  function sauvegarder() {
    try {
      if (!etat.config.evenement) { localStorage.removeItem(CLE_STOCKAGE); return; }
      localStorage.setItem(CLE_STOCKAGE, JSON.stringify({ version: 2, config: etat.config, etape: etat.etape, etapeMax: etat.etapeMax, enregistre: Date.now() }));
    } catch (err) { /* navigation privée ou stockage plein : sans incidence */ }
  }
  function charger() {
    try {
      var brut = JSON.parse(localStorage.getItem(CLE_STOCKAGE) || 'null');
      if (!brut || !brut.config || !EVENEMENTS[brut.config.evenement]) return null;
      return { config: assainir(brut.config), etape: borne(parseInt(brut.etape, 10) || 1, 1, 5), etapeMax: borne(parseInt(brut.etapeMax, 10) || 1, 1, 5) };
    } catch (err) { return null; }
  }

  /* ------------------------------------------------------------------
     18. Repères chiffrés de la section « Ce qui fait varier un devis »
     (lus dans le moteur : ils suivent toute recalibration)
     ------------------------------------------------------------------ */
  function remplirReperes() {
    var reperes = {};
    var t = CONFIG.taux && CONFIG.taux.agent, enc = CONFIG.encadrement, maj = CONFIG.majorations, a = CONFIG.acces, tva = 1 + CONFIG.tva;
    if (t && enc) reperes.agents = 'Agent de sécurité événementielle : ' + nombre(t.bas) + ' à ' + euros(t.haut) + ' HT de l’heure (' + nombre(Math.round(t.bas * tva)) + ' à ' + euros(Math.round(t.haut * tva)) + ' TTC). Un chef d’équipe dès ' + enc.chefEquipeDes + ' agents, un responsable de dispositif dès ' + enc.coordinateurDes + '.';
    if (maj) reperes.horaires = 'Nuit (' + heureCourte(CONFIG.debutNuit * 60) + ' – ' + heureCourte(CONFIG.finNuit * 60) + ') +' + pourcent(maj.nuit) + ', dimanche +' + pourcent(maj.dimanche) + ', jour férié +' + pourcent(maj.ferie) + '. Vacation minimale de ' + CONFIG.minimumHeuresVacation + ' h par agent.';
    var profils = Object.keys(PROFILS).filter(function (k) { return PROFILS[k].agentsPour100 > 0; });
    if (profils.length > 1) {
      profils.sort(function (x, y) { return PROFILS[x].agentsPour100 - PROFILS[y].agentsPour100; });
      var bas = PROFILS[profils[0]], haut = PROFILS[profils[profils.length - 1]];
      reperes.public = 'De 1 agent pour ' + nombre(Math.round(100 / bas.agentsPour100)) + ' personnes (' + bas.libelle.toLowerCase() + ') à 1 agent pour ' + nombre(Math.round(100 / haut.agentsPour100)) + ' (' + haut.libelle.toLowerCase() + '), avant service d’alcool.';
    }
    if (a && a.debitFile) reperes.acces = 'Une file de contrôle accueille environ ' + nombre(a.debitFile) + ' personnes par heure, ' + nombre(a.debitFilePalpation) + ' avec palpations.';
    var z0 = CONFIG.deplacement[ZONES[0]];
    if (z0 && z0.aide) reperes.deplacements = z0.libelle + ' : ' + z0.aide.charAt(0).toLowerCase() + z0.aide.slice(1) + ' Ailleurs, forfait par agent ou aller-retour selon la distance.';
    qq('[data-repere]').forEach(function (p) {
      var texte = reperes[p.getAttribute('data-repere')];
      if (!texte) return;
      p.innerHTML = '<strong>Repère</strong>' + echapper(texte);
      p.hidden = false;
    });
  }

  /* ------------------------------------------------------------------
     19. Évènements
     ------------------------------------------------------------------ */
  el.assistant.addEventListener('input', surSaisie);
  el.assistant.addEventListener('change', surSaisie);
  el.assistant.addEventListener('submit', function (e) { e.preventDefault(); allerA(etat.etape + 1); });

  racine.addEventListener('click', function (e) {
    var cible = e.target;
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
      if (!q('[data-erreur="3"]', racine).hidden) valider(3);
      planifierMaj();
      return;
    }
    var aller = cible.closest('[data-aller]');
    if (aller) { if (!aller.disabled) allerA(+aller.getAttribute('data-aller')); return; }
    if (cible.closest('[data-precedent]')) { allerA(etat.etape - 1); return; }
    var recommencerBtn = cible.closest('[data-recommencer]');
    if (recommencerBtn) { demanderRecommencer(recommencerBtn); return; }
    if (cible.closest('[data-recommencer-direct]')) { recommencer(); return; }
    if (cible.closest('[data-fermer-restauration]')) { el.restauration.hidden = true; return; }
    if (cible.closest('[data-recap-bascule]')) { basculerRecap(); return; }
    if (cible.closest('[data-imprimer]')) { rendreImpression(); window.print(); return; }
    var copier = cible.closest('[data-copier-lien]');
    if (copier) { copierLien(copier); return; }
    if (cible.closest('[data-aller-devis]')) basculerRecap(false);
  });
  if (el.voile) el.voile.addEventListener('click', function () { basculerRecap(false); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && el.recap.classList.contains('est-ouvert')) { basculerRecap(false); el.bascule.focus(); }
  });
  window.addEventListener('beforeprint', rendreImpression);
  var minuterieRedim = null;
  window.addEventListener('resize', function () {
    clearTimeout(minuterieRedim);
    minuterieRedim = setTimeout(function () { if (etat.etape === 3) rendreFrise(dernier, etat.config); majDefilementRecap(); }, 150);
  });
  el.recap.addEventListener('scroll', majDefilementRecap, { passive: true });

  /* ------------------------------------------------------------------
     20. Initialisation : adresse (accueil ou lien partagé), sinon sauvegarde
     ------------------------------------------------------------------ */
  construireChoix();
  remplirReperes();
  var depuisUrl = lireUrl();
  var restaure = depuisUrl ? null : charger();
  var cible = 1, messageDate = null;
  if (depuisUrl) {
    etat.config = depuisUrl.config; etat.etapeMax = depuisUrl.etapeMax; cible = depuisUrl.etape;
    nettoyerUrl();
  } else if (restaure) {
    etat.config = restaure.config; etat.etapeMax = Math.max(restaure.etapeMax, restaure.etape); cible = restaure.etape;
    if (el.restauration) el.restauration.hidden = false;
  } else {
    etat.config = configVierge();
  }
  // Une date passée (estimation ancienne) est remplacée et signalée à l'étape 3
  if (etat.config.evenement && (!dateValide(etat.config.date) || etat.config.date < aujourdhui())) {
    etat.config.date = dateParDefaut();
    if (cible > 3) { cible = 3; messageDate = 'La date indiquée étant passée, nous l’avons remplacée par une date à venir : vérifiez-la.'; }
  }
  if (!etat.config.evenement) { cible = 1; etat.etapeMax = 1; }
  etat.etape = cible;
  ecrireFormulaire();
  adapterAuType();
  construirePrereglages();
  // Étapes incomplètes : on s'arrête à la première à compléter
  if (cible > 3 && erreurHoraires()) cible = 3;
  etat.etape = 0;
  afficherEtape(cible, { initial: true, force: true });
  if (messageDate) {
    q('[data-erreur="3"]', racine).hidden = false;
    el.erreurTexte3.textContent = messageDate;
  }
  // Arrivée depuis l'accueil ou par un lien partagé : le visiteur poursuit son
  // estimation, la page s'ouvre donc directement sur le configurateur.
  if (depuisUrl && cible > 1) requestAnimationFrame(function () { defilerEtFocaliser(etat.etape, true); });
})();
