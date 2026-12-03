// Données du site Senior Move
// Tout vient du site actuel seniormove.fr (voir analyse/CONTENT.md)
// Règle éditoriale : aucun point ni tiret dans les textes affichés

export const site = {
  name: 'Senior Move',
  baseline: 'Coaching sportif à domicile pour les seniors',
  zone: 'Dieppe, Rouen et leurs alentours',
  phone: '06 23 21 18 85',
  phoneHref: 'tel:+33623211885',
  email: 'contact@seniormove.fr',
  instagram: 'https://www.instagram.com/seniormove.fr',
  sap: 'SAP831574702',
  coach: 'Alexandre Steineur',
};

export const nav = [
  { href: '/#coachings', label: 'Coachings' },
  { href: '/#offres', label: 'Offres' },
  { href: '/avance-immediate', label: 'Avance immédiate' },
  { href: '/etablissements', label: 'Établissements' },
  { href: '/blog', label: 'Conseils' },
  { href: '/contact', label: 'Contact' },
];

export const coachings = [
  {
    id: 'remise-en-forme',
    n: '01',
    title: 'Remise en forme',
    text: 'Retrouver du souffle, de la force et de l’énergie pour tous les gestes du quotidien',
    points: ['Renforcement musculaire doux', 'Cardio progressif', 'Séances avec le poids du corps ou du petit matériel'],
    img: 'forme',
    pos: '60% 30%',
  },
  {
    id: 'perte-de-poids',
    n: '02',
    title: 'Perte de poids',
    text: 'Des séances régulières et progressives pour retrouver et garder votre poids de forme',
    points: ['Un rythme qui respecte votre corps', 'Des objectifs réalistes', 'Un suivi séance après séance'],
    img: 'poids',
    pos: '58% 25%',
  },
  {
    id: 'prevention-sante',
    n: '03',
    title: 'Prévention santé',
    text: 'Équilibre, souplesse et mobilité pour prévenir les chutes, soulager les douleurs et rester autonome',
    points: ['Travail de l’équilibre', 'Étirements et mobilité', 'Prévention des chutes'],
    img: 'sante',
    pos: '55% 25%',
  },
  {
    id: 'suivi-post-kine',
    n: '04',
    title: 'Suivi post kiné',
    text: 'Prendre le relais après la rééducation pour consolider vos progrès en toute sécurité',
    points: ['Reprise en douceur', 'Exercices contrôlés', 'Progression à votre rythme'],
    img: 'appui',
    pos: '42% 40%',
  },
];

export const steps = [
  {
    n: '1',
    title: 'Réservez',
    text: 'Vous réservez votre séance découverte\nElle est offerte et sans engagement',
  },
  {
    n: '2',
    title: 'Expliquez',
    text: 'Votre coach vous rappelle rapidement pour comprendre vos besoins et vos objectifs\nVous fixez ensemble le premier rendez vous',
  },
  {
    n: '3',
    title: 'Commencez',
    text: 'Votre coach se déplace chez vous avec le matériel pour une séance pensée pour vous',
  },
];

export const forWho = [
  'Vous voulez rester en forme, perdre du poids ou améliorer votre santé physique',
  'Vous avez besoin d’une activité physique à votre rythme, selon vos besoins',
  'Vous souhaitez un corps sans douleurs et garder toute votre autonomie',
];

export const strengths = [
  { k: 'Un spécialiste', t: 'Un coach sportif spécialiste des séances et du suivi de l’activité physique des seniors' },
  { k: 'Des cours sur mesure', t: 'Des cours pensés pour les seniors qui souhaitent rester en forme et améliorer leur santé physique' },
  { k: 'Chez vous', t: 'Votre coach se déplace à votre domicile avec l’équipement nécessaire, à Dieppe, Rouen et leurs alentours' },
  { k: 'Moitié prix', t: 'Des tarifs avantageux grâce à l’avance immédiate du crédit d’impôt' },
];

// Tarifs de la page d'accueil du site actuel
// (les CGV actuelles affichent d'autres montants : point à faire arbitrer par le client)
export const offers = [
  { id: 'unite', title: 'À l’unité', sessions: '1 séance', price: 40, full: 80, pack: null, packFull: null },
  { id: 'forme', title: 'Pack Forme', sessions: '5 séances', price: 35, full: 70, pack: 175, packFull: 350 },
  { id: 'progression', title: 'Pack Progression', sessions: '10 séances', price: 30, full: 60, pack: 300, packFull: 600 },
];

export const facts = [
  { v: 50, suffix: ' ans', label: 'Un coaching pensé pour les seniors dès 50 ans' },
  { v: 2017, suffix: '', label: 'Coach sportif diplômé depuis 2017', plain: true },
  { v: 8, suffix: ' ans', label: 'De coaching à domicile à Paris' },
  { v: 50, suffix: ' %', label: 'De réduction immédiate sur chaque séance à domicile' },
];

export const cities = ['Dieppe et ses alentours', 'Rouen et ses alentours', 'Une autre ville de Seine Maritime'];
