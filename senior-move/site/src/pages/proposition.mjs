// Page de présentation de la refonte, destinée au client (hors menu, non indexée)
// Les chiffres « avant » viennent de analyse/audit.json (mesures du 3 décembre 2026 sur seniormove.fr)
// Les chiffres « après » viennent de src/data/mesures.json (node tools/measure.cjs, même méthode)
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { pageHead, tag, btn, icon, esc, mark, pulse } from '../lib.mjs';

const read = (rel) => {
  const f = fileURLToPath(new URL(rel, import.meta.url));
  return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : {};
};
const m = read('../data/mesures.json');
const fr = (n) => String(n).replace('.', ',');
const has = (v) => v !== undefined && v !== null;

// [libellé, avant, après, précision]
const score = [
  ['Vraies photos', '1 sur 13', 'Toutes', 'Fini les images générées par IA'],
  has(m.lh_performance) && ['Note de performance sur téléphone', '64 sur 100', `${m.lh_performance} sur 100`, 'Mesure Lighthouse, réseau 4G lent simulé'],
  has(m.lh_interactif_s) && ['Attente avant de pouvoir agir', '8,3 s', `${fr(m.lh_interactif_s)} s`, 'Mesure Lighthouse, même téléphone simulé'],
  ['Texte de moins de 16 px sur téléphone', '97 %', has(m.part_texte_sous_16px) ? `${m.part_texte_sous_16px} %` : '0 %', 'Lisible sans lunettes, sans zoomer'],
  ['Boutons trop petits pour le doigt', '17 sur 26', has(m.cibles_sous_44px) ? `${m.cibles_sous_44px} sur ${m.elements_cliquables}` : '0', 'Repère de 44 px recommandé sur téléphone'],
  ['Liens pour appeler depuis un ordinateur', '0', has(m.liens_tel_bureau) ? String(m.liens_tel_bureau) : '6', 'Votre numéro, cliquable partout'],
  ['Page pour les établissements', '0', '1', 'Le second marché que vous visez'],
  ['Tarifs qui se contredisent', '3', '0', 'Entre l’accueil et les conditions de vente'],
  ['Fautes relevées', '22', '0', 'Dont « agrée » au lieu de « agréé »'],
  ['Titre principal sur l’accueil', '0', has(m.h1) ? String(m.h1) : '1', 'Le repère numéro un pour Google'],
  has(m.lh_requetes) && ['Fichiers chargés pour afficher l’accueil', '179', String(m.lh_requetes), 'Moins de fichiers, un site plus vif'],
  has(m.lh_poids_mo) && ['Poids de l’accueil au chargement', '1,55 Mo', `${fr(m.lh_poids_mo)} Mo`, 'Moins de données, même sur un petit forfait'],
].filter(Boolean);

const changes = [
  ['De vraies photos', 'Des personnes réelles, en mouvement, dehors\nVotre portrait reste, les images générées disparaissent'],
  ['Une voix humaine', 'Des phrases courtes, vos mots, vos prix\nAucun point, aucun tiret, aucune formule toute faite'],
  ['Le sport dans le mouvement', 'Votre logo qui se trace, des couloirs de piste, un damier d’arrivée, un tableau d’affichage, un chrono à moitié plein pour les 50 %'],
  ['Pensé pour le téléphone', 'Gros textes, grands boutons, votre numéro et la séance offerte toujours sous le pouce'],
  ['Le moitié prix expliqué', 'L’avance immédiate racontée simplement, avec les prix avant et après, et vos agréments en preuve'],
  ['Une porte pour les établissements', 'Une page dédiée aux résidences, EHPAD et associations, avec son propre formulaire'],
];

const links = [
  ['Accueil', '/'],
  ['Avance immédiate', '/avance-immediate'],
  ['Établissements', '/etablissements'],
  ['Séance découverte', '/seance-decouverte'],
  ['Contact', '/contact'],
  ['Conseils', '/blog'],
  ['Un article', '/blog/sport-apres-50-ans'],
  ['Mentions légales', '/mentions-legales'],
  ['Conditions de vente', '/cgv'],
  ['Crédits photos', '/credits'],
];

const todo = [
  ['Vos tarifs', 'L’accueil annonce 40, 35 et 30 € la séance après avance immédiate\nVos conditions de vente annoncent 35 € et des packs à 150 et 250 €\nLa maquette suit l’accueil : quel est le bon tarif ?'],
  ['Vos photos', 'La maquette utilise de vraies photos libres de droits\nL’idéal : une séance photo d’une heure avec deux ou trois de vos clients'],
  ['La page établissements', 'Les textes ont été écrits pour la maquette\nPublics, formats et tarifs sont à préciser avec vous'],
  ['Vos informations légales', 'Numéro SIRET, intitulé du diplôme, carte professionnelle\nLes mentions actuelles citent une adresse de site et un mail qui n’existent pas'],
  ['Les avis de vos clients', 'Il n’y en a aucun sur le site actuel\nTrois ou quatre témoignages réels changeraient tout'],
  ['Vos formulaires', 'Ils sont en démonstration dans la maquette\nOù voulez vous recevoir les demandes : mail, SMS, agenda en ligne ?'],
  ['Vos réseaux', 'Instagram est relié\nLe lien Facebook du site actuel mène à la page de Wix'],
];

const steps = [
  ['Vous réagissez', 'Parcourez la maquette sur votre téléphone puis sur votre ordinateur\nNotez ce qui vous plaît et ce qui vous gêne'],
  ['On ajuste', 'Vos tarifs, vos textes, vos photos, vos informations légales\nBranchement des formulaires et du référencement local'],
  ['On bascule', 'Le nouveau site remplace l’ancien sur votre nom de domaine\nLes anciennes adresses sont redirigées, rien n’est perdu'],
];

const lines = (s) => s.split('\n').map((l) => `<span>${esc(l)}</span>`).join('');

const frame = (kind, when, name, alt) => `
<figure class="ba__f ba__f--${when}">
  <figcaption class="ba__cap"><span class="label">${when === 'avant' ? 'Avant' : 'Après'}</span><span>${when === 'avant' ? 'Votre site aujourd’hui' : 'La maquette'}</span></figcaption>
  <div class="ba__dev ba__dev--${kind}">
    <div class="ba__bar" aria-hidden="true"><i></i><i></i><i></i></div>
    <div class="ba__win" tabindex="0" data-ba-win${when === 'apres' ? ' data-ba-lead' : ''} aria-label="${esc(alt)}, faites défiler"><img src="/assets/img/prop/${name}.webp" alt="${esc(alt)}" loading="lazy" decoding="async"></div>
  </div>
</figure>`;

const compare = () => `
<section class="sec ba" id="avant-apres" data-ba>
  <div class="wrap">
    <div class="shead">
      <div>
        ${tag('Avant, après')}
        <h2 class="h2" data-split>Le même coach, un tout autre site</h2>
      </div>
      <p class="lead mute" data-reveal>Faites défiler dans un cadre, l’autre suit<br>Même contenu, mêmes prix, même logo</p>
    </div>
    <div class="ba__tabs" role="tablist" aria-label="Choisir l’écran">
      <button type="button" role="tab" id="ba-t-bureau" aria-selected="true" aria-controls="ba-bureau" data-ba-tab="bureau">Ordinateur</button>
      <button type="button" role="tab" id="ba-t-mobile" aria-selected="false" aria-controls="ba-mobile" data-ba-tab="mobile" tabindex="-1">Téléphone</button>
    </div>
    <div class="ba__views" data-reveal>
    <div class="ba__grid" id="ba-bureau" role="tabpanel" aria-labelledby="ba-t-bureau" data-ba-view="bureau">
      ${frame('bureau', 'avant', 'avant-bureau', 'Capture de l’accueil actuel sur ordinateur')}
      ${frame('bureau', 'apres', 'apres-bureau', 'Capture du nouvel accueil sur ordinateur')}
    </div>
    <div class="ba__grid ba__grid--mobile" id="ba-mobile" role="tabpanel" aria-labelledby="ba-t-mobile" data-ba-view="mobile" hidden>
      ${frame('mobile', 'avant', 'avant-mobile', 'Capture de l’accueil actuel sur téléphone')}
      ${frame('mobile', 'apres', 'apres-mobile', 'Capture du nouvel accueil sur téléphone')}
    </div>
    </div>
  </div>
</section>`;

const board = () => `
<section class="sec dark board" id="mesures">
  <div class="wrap">
    <div class="shead">
      <div>
        ${tag('Le tableau d’affichage')}
        <h2 class="h2" data-split>Ce que disent les mesures</h2>
      </div>
      <p class="lead" data-reveal>Votre site a été mesuré page par page le 3 décembre 2026<br>La maquette a été mesurée de la même façon</p>
    </div>
    ${pulse('board__pulse')}
    <div class="board__t" role="table" aria-label="Mesures avant et après">
      <div class="board__h" role="row"><span role="columnheader">Mesure</span><span role="columnheader">Avant</span><span role="columnheader">Après</span></div>
      ${score.map(([l, a, b, note], i) => `
      <div class="board__r" role="row" data-reveal style="--i:${i % 4}">
        <p class="board__l" role="cell"><strong>${esc(l)}</strong><span>${esc(note)}</span></p>
        <p class="board__a num" role="cell"><span>${esc(a)}</span></p>
        <p class="board__b num" role="cell"><span>${esc(b)}</span></p>
      </div>`).join('')}
    </div>
  </div>
</section>`;

const what = () => `
<section class="sec chg" id="changements">
  <div class="wrap">
    <div class="shead">
      <div>
        ${tag('Ce qui change')}
        <h2 class="h2" data-split>Plus envie, moins IA</h2>
      </div>
      <p class="lead mute" data-reveal>Vos deux demandes, prises au mot</p>
    </div>
    <ol class="chg__grid">
      ${changes.map(([t, p], i) => `
      <li class="chg__c" data-reveal data-tilt style="--i:${i % 3}">
        <span class="chg__n num" aria-hidden="true">0${i + 1}</span>
        <h3 class="h3">${esc(t)}</h3>
        <p class="chg__p">${lines(p)}</p>
      </li>`).join('')}
    </ol>
    <div class="chg__pages" data-reveal>
      <p class="label">Les pages à parcourir</p>
      <ul class="chg__links">
        ${links.map(([l, h]) => `<li><a class="chip chg__link" href="${h}">${esc(l)} ${icon('up', 18)}</a></li>`).join('')}
      </ul>
    </div>
  </div>
</section>`;

const validate = () => `
<section class="sec val" id="a-valider">
  <div class="wrap val__grid">
    <div class="val__head">
      ${tag('À valider ensemble')}
      <h2 class="h2" data-split>Sept points où vous seul avez la réponse</h2>
      <p class="lead mute" data-reveal>Rien n’a été inventé dans la maquette<br>Ce qui manque est listé ici</p>
      <p class="val__count" data-reveal aria-live="polite"><span class="num" data-val-n>0</span><span>sur ${todo.length} points réglés<br>Cochez au fil de notre échange</span></p>
    </div>
    <ul class="val__list">
      ${todo.map(([t, p], i) => `
      <li class="val__i" data-reveal style="--i:${i % 4}">
        <button class="val__box" type="button" aria-pressed="false" aria-label="${esc(t)} : marquer comme réglé" data-val><svg viewBox="0 0 24 24" aria-hidden="true"><path pathLength="1" d="m5 12.5 4.5 4.5L19 7.5"/></svg></button>
        <div><h3 class="h3">${esc(t)}</h3><p class="val__p">${lines(p)}</p></div>
      </li>`).join('')}
    </ul>
  </div>
</section>`;

const next = () => `
<section class="sec dark nxt" id="la-suite">
  <div class="wrap">
    <div class="shead">
      <div>
        ${tag('La suite')}
        <h2 class="h2" data-split>Trois foulées jusqu’à la ligne d’arrivée</h2>
      </div>
    </div>
    <div class="nxt__run" data-scrub data-scrub-start="0.9" data-scrub-end="0.3" aria-hidden="true"><span class="nxt__dot">${mark()}</span><i class="nxt__flag"></i></div>
    <ol class="nxt__lanes">
      ${steps.map(([t, p], i) => `
      <li class="nxt__lane" data-reveal="left" style="--i:${i}">
        <span class="nxt__n num" aria-hidden="true">${i + 1}</span>
        <h3 class="h3">${esc(t)}</h3>
        <p class="nxt__p">${lines(p)}</p>
      </li>`).join('')}
    </ol>
    <div class="nxt__end" data-reveal>
      <p class="nxt__q">Une question, une envie, un doute ?<br>Répondez simplement au message qui accompagnait ce lien</p>
      ${btn('Revoir la maquette', '/', { variant: 'track' })}
    </div>
  </div>
</section>`;

export const pages = () => [
  {
    path: '/proposition',
    title: 'Senior Move : proposition de refonte du site',
    description: 'La maquette du nouveau site Senior Move comparée au site actuel : captures avant et après, mesures, changements et points à valider',
    css: ['proposition'],
    js: ['proposition'],
    bodyClass: 'is-prop',
    body: [
      pageHead({
        kicker: 'Proposition de refonte',
        title: 'Votre site, version coach',
        lead: 'Alexandre, voici la maquette complète de votre nouveau site, construite à partir du vôtre : votre logo, votre vert, vos mots, vos prix',
        image: 'geste',
        alt: 'Un coach accompagne le geste d’une pratiquante en extérieur',
        actions: `${btn('Ouvrir la maquette', '/', { variant: 'track' })}<a class="link phead__more" href="#avant-apres">Voir l’avant et l’après</a>`,
      }),
      compare(),
      board(),
      what(),
      validate(),
      next(),
    ].join('\n'),
  },
];
