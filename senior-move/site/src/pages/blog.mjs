// Conseils : la une et l'article
// Le client n'a qu'un seul article réel (30 décembre 2025), repris en entier
// Ponctuation réécrite : aucun point, aucun tiret, aucun emoji (voir DESIGN.md)
// Mouvement : tout passe par le moteur commun (data-split, data-reveal="wipe", data-parallax, window.SM)
import { site } from '../site.mjs';
import { img, icon, mark, btn, tag, pulse, stadium, ctaBand } from '../lib.mjs';

const post = {
  href: '/blog/sport-apres-50-ans',
  title: 'Sport après 50 ans : comment rester en forme sans se blesser',
  date: '30 décembre 2025',
  iso: '2025-12-30',
  read: '3 min de lecture',
  author: site.coach, // « Alexandre Steineur » partout (le blog actuel écrit « Alex »)
  excerpt: 'L’activité physique adaptée est l’un des meilleurs alliés du bien vieillir, à condition d’être bien encadrée et progressive',
  parts: [
    { id: 'essentiel', t: 'Pourquoi rester actif après 50 ans devient essentiel', s: 'Rester actif' },
    { id: 'bienfaits', t: 'Les bienfaits du sport après 50 ans pour la santé', s: 'Les bienfaits' },
    { id: 'sans-se-blesser', t: 'Comment faire du sport après 50 ans sans se blesser', s: 'Sans se blesser' },
    { id: 'exercices', t: 'Quels exercices privilégier après 50 ans ?', s: 'Quels exercices ?' },
    { id: 'a-domicile', t: 'Faire du sport à domicile à Dieppe et Rouen quand on est senior', s: 'Le sport à domicile' },
    { id: 'senior-move', t: 'Senior Move : un coaching sportif senior adapté après 50 ans', s: 'Senior Move' },
    { id: 'conclusion', t: 'Il n’est jamais trop tard pour rester en forme', s: 'Conclusion' },
  ],
};
const total = String(post.parts.length).padStart(2, '0');
const n2 = (i) => String(i + 1).padStart(2, '0');

/** Ajoute le parallaxe du moteur commun à une image (dans un cadre à overflow: hidden) */
const par = (html, k = 0.07) => html.replace('<img', `<img data-parallax="${k}"`);

const author = (cls = '') => `
<p class="by ${cls}">
  <span class="by__pic">${img('coach', { alt: '', sizes: '64px', pos: '50% 12%' })}</span>
  <span class="by__txt"><b>${post.author}</b><span>Coach sportif Senior Move</span></span>
</p>`;

/* ------------------------------------------------------------------ */
/* Les conseils : la une d'un magazine, courte                        */
/* ------------------------------------------------------------------ */

const cover = () => `
<section class="cover">
  <div class="cover__card">
    <div class="cover__media">${img('poids', { alt: 'Un senior souriant lève les bras après sa séance sur une passerelle', sizes: '100vw', lazy: false, pos: '50% 18%' })}</div>
    <div class="cover__in wrap">
      <div class="cover__copy">
        ${tag('Conseils', 'cover__tag')}
        <h1 class="cover__t h1" data-split>Bien bouger<br>après 50 ans</h1>
        <p class="cover__lead">Les conseils de votre coach pour rester en forme, préserver votre santé et garder votre autonomie</p>
      </div>
      <a class="une" href="${post.href}">
        <div class="une__a">
          <p class="une__flag"><i data-loop></i>À la une<span><time datetime="${post.iso}">${post.date}</time> / ${post.read}</span></p>
          <h2 class="une__t">${post.title}</h2>
        </div>
        <div class="une__b">
          <p class="une__p">${post.excerpt}</p>
          <div class="une__foot">
            ${author('by--light')}
            <span class="btn btn--light une__go"><span class="btn__label">Lire l’article</span><span class="btn__dot">${icon('up', 20)}</span></span>
          </div>
        </div>
      </a>
    </div>
  </div>
</section>`;

/* Le sommaire de l'article, sur deux colonnes : sept couloirs et la ligne de départ */
const summary = () => `
<section class="plan sec">
  <div class="wrap">
    <div class="shead">
      <div>
        ${tag('Au sommaire')}
        <h2 class="h2" data-split>Sept repères pour bouger sans se blesser</h2>
      </div>
      <p class="lead mute" data-reveal>Chaque partie se lit en quelques instants<br>Choisissez votre couloir</p>
    </div>
    <ol class="plan__list">
      ${post.parts
        .map(
          (p, i) => `
      <li data-reveal style="--i:${i % 2}"><a class="plan__row" href="${post.href}#${p.id}"><span class="plan__n num" aria-hidden="true">${i + 1}</span><span class="plan__t">${p.t}</span><i>${icon('arrow', 22)}</i></a></li>`,
        )
        .join('')}
      <li class="plan__start" data-reveal style="--i:1"><a class="plan__row plan__row--go" href="${post.href}"><span class="plan__n" aria-hidden="true">${mark()}</span><span class="plan__t">Lire depuis le début</span><i>${icon('up', 22)}</i></a></li>
    </ol>
  </div>
</section>`;

const ask = () => `
<section class="ask sec">
  <div class="wrap ask__in">
    <figure class="ask__photo cut-a" data-reveal="wipe">
      <div class="media">${img('coach', { alt: 'Alexandre Steineur, coach sportif Senior Move', sizes: '(max-width: 900px) 90vw, 34vw', pos: '50% 18%' })}</div>
    </figure>
    <div class="ask__card" data-notch data-reveal>
      ${tag('Votre coach vous répond')}
      <h2 class="h2">Une question<br>pour le coach ?</h2>
      <p class="lead mute">Une douleur, une reprise après une longue pause, un doute sur un exercice : posez votre question à ${site.coach}</p>
      <div class="ask__act">
        ${btn('Poser ma question', '/contact')}
        <a class="ask__tel" href="${site.phoneHref}">${icon('phone', 22)}<span class="num">${site.phone}</span></a>
      </div>
    </div>
  </div>
</section>`;

/* ------------------------------------------------------------------ */
/* L'article : une course de fond en sept parties                     */
/* Le texte du client est repris mot pour mot ; seul le rendu varie   */
/* (phrases, liste simple, deux colonnes, coches, pastilles, grandes  */
/* lignes) pour que la lecture ne ressemble pas à une suite de listes */
/* ------------------------------------------------------------------ */

const ul = (cls, items) => `<ul class="${cls}">${items.map((t) => `<li>${t}</li>`).join('')}</ul>`;
const plain = (items) => ul('plain', items);
const cols = (items) => ul('plain plain--2', items);
const pills = (items) => ul('pills', items);
const checks = (items) => `<ul class="checks">${items.map((t) => `<li><span class="checks__i">${icon('check', 18)}</span><span>${t}</span></li>`).join('')}</ul>`;
const lines = (items) => `<ul class="lines">${items.map((t, i) => `<li data-reveal style="--i:${i}"><b class="num" aria-hidden="true">${i + 1}</b><span>${t}</span></li>`).join('')}</ul>`;
/** Grande phrase, sans cadre */
const say = (html) => `<p class="art__say" data-reveal>${html}</p>`;
/** Le seul encadré de l'article */
const warn = (html) => `<aside class="key cut" data-reveal><p class="key__l"><span aria-hidden="true">//</span> Attention</p><p class="key__t">${html}</p></aside>`;

/** En tête de partie : numéro du tour, ligne qui se trace, titre mot à mot */
const h2 = (i) => {
  const p = post.parts[i];
  return `
      <p class="art__lap" aria-hidden="true" data-reveal="draw"><b class="num">${n2(i)}</b><i></i><span class="num">sur ${total}</span></p>
      <p class="art__ghost num" aria-hidden="true">${n2(i)}</p>
      <h2 class="art__h" id="${p.id}" data-split>${p.t}</h2>`;
};

/** Photo en grand : le cadre se dévoile, l'image glisse légèrement avec le défilement */
const fig = (name, alt, caption, { pos = '', cut = 'cut' } = {}) => `
<figure class="fig">
  <div class="fig__img ${cut}" data-reveal="wipe"><div class="media">${par(img(name, { alt, sizes: '(max-width: 1099px) 100vw, 980px', pos }))}</div></div>
  <figcaption><span class="tag__s" aria-hidden="true">//</span> ${caption}</figcaption>
</figure>`;

const articleHead = () => `
<section class="ahead">
  <div class="ahead__card">
    <div class="ahead__lanes" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
    <div class="ahead__in wrap">
      <div class="ahead__copy">
        <a class="ahead__back" href="/blog">${icon('arrow', 18)}<span>Tous les conseils</span></a>
        <h1 class="ahead__t" data-split>Sport après 50 ans : comment rester en forme <em>sans se blesser</em></h1>
        <div class="ahead__meta">
          ${author('by--light')}
          <ul class="ahead__chips">
            <li class="chip"><time datetime="${post.iso}">${post.date}</time></li>
            <li class="chip ahead__read">${icon('clock', 18)}${post.read}</li>
          </ul>
        </div>
      </div>
      <div class="ahead__lap" aria-hidden="true">
        ${stadium()}
        <p><b class="num">3 min</b><span>de lecture</span></p>
      </div>
    </div>
  </div>
  <figure class="ahead__photo wrap">
    <div class="ahead__frame cut-a" data-reveal="wipe"><div class="media">${par(img('blog', { alt: 'Un senior s’étire contre une rambarde avant sa séance', sizes: '(max-width: 1400px) 96vw, 1320px', lazy: false, pos: '28% 50%' }), 0.05)}</div></div>
  </figure>
</section>`;

/* Sommaire en piste : le symbole avance de partie en partie (blog.js) */
const toc = () => `
<nav class="toc" aria-label="Sommaire de l’article">
  <p class="label">Au sommaire</p>
  <div class="toc__track">
    <span class="toc__rail" aria-hidden="true"><i></i></span>
    <span class="toc__run" aria-hidden="true">${mark()}</span>
    <ol>
      ${post.parts.map((p, i) => `<li><a href="#${p.id}" data-toc><span class="num" aria-hidden="true">${n2(i)}</span>${p.s}</a></li>`).join('')}
    </ol>
  </div>
  <a class="toc__all" href="/blog">${icon('arrow', 18)}<span>Tous les conseils</span></a>
</nav>`;

const tocMobile = () => `
<details class="tocm" data-tocm>
  <summary>
    <span class="tocm__m" aria-hidden="true">${mark()}</span>
    <span class="tocm__l"><span class="label" data-tocm-k>Au sommaire</span><span class="tocm__c" data-tocm-t>7 parties</span></span>
    ${icon('plus', 22)}
  </summary>
  <ol>
    ${post.parts.map((p, i) => `<li><a href="#${p.id}" data-tocm-a><span class="num" aria-hidden="true">${n2(i)}</span>${p.s}</a></li>`).join('')}
  </ol>
</details>`;

/* Une seule invitation, discrète, au milieu de la lecture */
const midCta = () => `
<aside class="mid" data-notch data-reveal>
  <div class="mid__b">
    <p class="label">Séance découverte offerte</p>
    <p class="mid__t">Envie d’essayer avec un coach à vos côtés ?</p>
  </div>
  ${btn('Réserver ma séance découverte', '/seance-decouverte')}
</aside>`;

const trio = () => {
  const items = [
    {
      t: 'Le renforcement musculaire doux',
      img: 'pompes',
      alt: 'Un senior souriant fait des pompes',
      pos: '50% 60%',
      li: ['Cuisses, dos, bras, sangle abdominale', 'Exercices avec le poids du corps ou du petit matériel'],
    },
    {
      t: 'La souplesse et la mobilité',
      img: 'etirement',
      alt: 'Un senior étire son bras devant lui',
      pos: '42% 40%',
      li: ['Étirements doux', 'Pilates ou yoga adaptés aux seniors'],
    },
    {
      t: 'L’équilibre',
      img: 'sante',
      alt: 'Exercice d’équilibre sur une jambe, guidé par le coach',
      pos: '50% 22%',
      li: ['Travail de stabilité', 'Prévention des chutes'],
    },
  ];
  return `
<ol class="trio">
  ${items
    .map(
      (x, i) => `
  <li class="trio__c" data-reveal style="--i:${i}">
    <div class="trio__img">${img(x.img, { alt: x.alt, sizes: '(max-width: 620px) 100vw, (max-width: 899px) 40vw, 320px', pos: x.pos })}<p class="trio__n num" aria-hidden="true">${i + 1}</p></div>
    <div class="trio__b">
      <h3 class="trio__t">${x.t}</h3>
      ${x.li.map((t) => `<p>${t}</p>`).join('')}
    </div>
  </li>`,
    )
    .join('')}
</ol>`;
};

const articleBody = () => `
<div class="art wrap" data-art>
  ${toc()}

  <article class="art__body">
    ${tocMobile()}

    <div class="art__intro">
      <p>Passé 50 ans, beaucoup de personnes souhaitent rester actives, préserver leur santé et garder leur autonomie</p>
      <p class="art__q">Pourtant, une question revient souvent : comment faire du sport après 50 ans sans risquer de se blesser ?</p>
      <p>Bonne nouvelle : l’activité physique adaptée est l’un des meilleurs alliés du bien vieillir, à condition d’être bien encadrée et progressive</p>
      <p>Dans cet article, nous vous expliquons comment rester en forme après 50 ans en toute sécurité, notamment à Dieppe, Rouen et en Seine Maritime</p>
    </div>

    <section class="art__s" data-part>
      ${h2(0)}
      <p>Avec l’âge, le corps évolue naturellement : perte progressive de masse musculaire, diminution de la souplesse, équilibre parfois moins stable, douleurs articulaires plus fréquentes</p>
      <p class="art__em">Arrêter de bouger aggrave ces phénomènes, alors que le sport adapté permet de les ralentir fortement</p>
      <p>Les seniors actifs qui pratiquent une activité physique régulière constatent :</p>
      ${plain(['Plus d’énergie au quotidien', 'Moins de douleurs chroniques', 'Une meilleure mobilité', 'Une plus grande autonomie dans la vie de tous les jours'])}
    </section>

    <section class="art__s" data-part>
      ${h2(1)}
      <p>Faire du sport après 50 ans ne sert pas à « performer », mais à préserver sa santé</p>
      <h3 class="art__h3">Les bénéfices principaux</h3>
      ${cols([
        'Amélioration de la santé cardiovasculaire',
        'Renforcement des muscles et des os',
        'Prévention des chutes grâce au travail de l’équilibre',
        'Réduction du stress et amélioration du sommeil',
        'Maintien du poids de forme',
      ])}
      ${say('Même une activité modérée, pratiquée régulièrement, a un impact très positif sur la prévention santé chez les seniors')}
    </section>

    <section class="art__s" data-part>
      ${h2(2)}
      <p>La clé est simple : adapter l’activité à votre âge, votre condition physique et vos éventuelles douleurs</p>
      <h3 class="art__h3">Les bonnes pratiques</h3>
      ${checks([
        'Commencer progressivement',
        'Privilégier des exercices doux et contrôlés',
        'Respecter les temps de récupération',
        'Éviter les mouvements brusques ou mal maîtrisés',
        'Être à l’écoute de son corps',
      ])}
      ${fig('pause', 'Un senior boit de l’eau, assis, pendant une pause', 'Respecter les temps de récupération', { pos: '60% 40%' })}
      ${warn('Beaucoup de blessures chez les seniors surviennent lorsqu’on suit des programmes non adaptés, pensés pour des personnes plus jeunes')}
    </section>

    ${midCta()}

    <section class="art__s" data-part>
      ${h2(3)}
      <p>Pour rester en forme après 50 ans, il est conseillé de combiner :</p>
      ${trio()}
      <p>Ces exercices sont parfaitement adaptés au sport à domicile pour seniors, surtout lorsqu’ils sont encadrés par un professionnel</p>
    </section>

    <section class="art__s" data-part>
      ${h2(4)}
      <p>De plus en plus de seniors choisissent le sport à domicile, et ce n’est pas un hasard</p>
      <h3 class="art__h3">Les avantages du sport à domicile</h3>
      ${pills(['Pas de déplacement', 'Environnement rassurant', 'Séances personnalisées', 'Rythme respecté', 'Moins de risques de blessure'])}
      <p>À Dieppe, Rouen et leurs alentours, le coaching sportif senior à domicile est une solution idéale pour reprendre le sport en toute confiance</p>
    </section>

    <section class="art__s" data-part>
      ${h2(5)}
      ${fig('geste', 'Le coach guide le geste de son client pendant un exercice', 'Chaque séance est encadrée par un coach formé aux spécificités des seniors', { pos: '50% 30%', cut: 'cut-a' })}
      <p>Chez Senior Move, nous sommes spécialisés dans : le sport après 50 ans, la remise en forme senior, la prévention santé, le coaching sportif à domicile pour seniors</p>
      <p>Chaque séance est :</p>
      ${plain(['Adaptée à votre niveau', 'Personnalisée selon vos objectifs', 'Encadrée par un coach formé aux spécificités des seniors'])}
      <p class="art__pin">${icon('pin', 24)}<span>Nous intervenons à Dieppe, Rouen et dans leurs alentours</span></p>
    </section>

    <section class="art__s art__s--end" data-part>
      <p class="tag art__endtag"><span class="tag__s" aria-hidden="true">//</span> Conclusion</p>
      ${h2(6)}
      <p>Reprendre le sport après 50 ans est l’un des meilleurs investissements pour votre santé</p>
      <p>Avec un accompagnement adapté, il est tout à fait possible de :</p>
      ${lines(['Retrouver de l’énergie', 'Renforcer son corps', 'Prévenir les douleurs', 'Rester autonome longtemps'])}
      ${fig('plage', 'Un couple de seniors marche main dans la main au bord de la mer', 'Rester autonome longtemps', { pos: '50% 60%' })}
    </section>

    <footer class="sign">
      <div class="sign__pulse" aria-hidden="true">${pulse()}</div>
      <p class="sign__q" data-split>Prenez soin de votre forme, aujourd’hui et pour les années à venir</p>
      <div class="sign__row" data-reveal>
        ${author()}
        <div class="sign__links">
          <a class="link sign__top" href="#contenu">Revenir au début ${icon('arrow', 20)}</a>
          <a class="link" href="/blog">Tous les conseils ${icon('arrow', 20)}</a>
        </div>
      </div>
    </footer>
  </article>
</div>`;

export const pages = () => [
  {
    path: '/blog',
    theme: 'paper',
    title: 'Conseils pour bien bouger après 50 ans, Senior Move',
    description: 'Les conseils de votre coach sportif Senior Move pour rester en forme après 50 ans, sans se blesser, à Dieppe, Rouen et leurs alentours',
    css: ['blog'],
    body: [cover(), summary(), ask(), ctaBand()].join('\n'),
  },
  {
    path: post.href,
    theme: 'paper',
    title: 'Sport après 50 ans : comment rester en forme sans se blesser, Senior Move',
    description: 'Passé 50 ans, comment faire du sport sans risquer de se blesser ? Les conseils de Senior Move pour rester en forme en toute sécurité, à Dieppe, Rouen et en Seine Maritime',
    css: ['blog'],
    js: ['blog'],
    body: [
      articleHead(),
      articleBody(),
      ctaBand({ title: 'Vous souhaitez essayer sans engagement ?', text: 'Senior Move vous propose une séance découverte gratuite à domicile' }),
    ].join('\n'),
  },
];
