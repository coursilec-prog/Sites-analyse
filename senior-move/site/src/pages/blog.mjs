// Conseils : la liste et l'article
// Le client n'a qu'un seul article réel (30 décembre 2025), repris en entier
// Ponctuation réécrite : aucun point, aucun tiret, aucun emoji (voir DESIGN.md)
import { site } from '../site.mjs';
import { img, icon, mark, btn, tag, ctaBand } from '../lib.mjs';

const post = {
  href: '/blog/sport-apres-50-ans',
  title: 'Sport après 50 ans : comment rester en forme sans se blesser',
  date: '30 décembre 2025',
  iso: '2025-12-30',
  read: '3 min de lecture',
  author: 'Alex Steineur',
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

const meta = (cls = '') =>
  `<p class="label ${cls}"><time datetime="${post.iso}">${post.date}</time> / ${post.read}</p>`;

const author = (cls = '') => `
<p class="by ${cls}">
  <span class="by__pic">${img('coach', { alt: '', sizes: '64px', pos: '50% 12%' })}</span>
  <span class="by__txt"><b>${post.author}</b><span>Coach sportif Senior Move</span></span>
</p>`;

/* ------------------------------------------------------------------ */
/* Liste                                                              */
/* ------------------------------------------------------------------ */

const listHead = () => `
<section class="phead bhead">
  <div class="phead__card">
    <div class="phead__in wrap">
      ${tag('Conseils')}
      <h1 class="phead__t">Bien bouger<br>après 50 ans</h1>
      <p class="phead__lead">Les conseils de votre coach pour rester en forme, préserver votre santé et garder votre autonomie</p>
    </div>
    <div class="bhead__lanes" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></div>
    <p class="bhead__ghost" aria-hidden="true">conseils</p>
  </div>
</section>`;

const featured = () => `
<section class="feat sec">
  <div class="wrap">
    <a class="feat__card" href="${post.href}" data-reveal>
      <figure class="feat__img cut">
        ${img('blog', { alt: 'Un senior s’étire contre une rambarde avant sa séance', sizes: '(max-width: 900px) 100vw, 56vw', lazy: false, pos: '30% 50%' })}
        <figcaption class="feat__flag"><i></i>À la une</figcaption>
      </figure>
      <div class="feat__b">
        ${meta('mute')}
        <h2 class="feat__t">${post.title}</h2>
        <p class="feat__p">${post.excerpt}</p>
        ${author()}
        <span class="btn btn--dark feat__go"><span class="btn__label">Lire l’article</span><span class="btn__dot">${icon('up', 20)}</span></span>
      </div>
    </a>
  </div>
</section>`;

const summary = () => `
<section class="plan dark sec">
  <div class="wrap plan__in">
    <div class="plan__head">
      ${tag('Au sommaire')}
      <h2 class="h2" data-reveal>Sept repères<br>pour bouger<br>sans se blesser</h2>
      <p class="lead" data-reveal>Chaque partie de l’article se lit en quelques instants<br>Choisissez votre couloir</p>
      <div data-reveal>${btn('Lire depuis le début', post.href, { variant: 'light' })}</div>
    </div>
    <ol class="plan__list">
      ${post.parts
        .map(
          (p, i) => `
      <li data-reveal style="--i:${i % 4}"><a class="plan__row" href="${post.href}#${p.id}"><span class="plan__n num" aria-hidden="true">${i + 1}</span><span class="plan__t">${p.t}</span><i>${icon('arrow', 22)}</i></a></li>`,
        )
        .join('')}
    </ol>
  </div>
</section>`;

const ask = () => `
<section class="ask sec">
  <div class="wrap ask__in">
    <figure class="ask__photo cut-a" data-reveal="zoom">
      ${img('coach', { alt: 'Alexandre Steineur, coach sportif Senior Move', sizes: '(max-width: 900px) 70vw, 30vw', pos: '50% 18%' })}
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
/* Article                                                            */
/* ------------------------------------------------------------------ */

const checks = (items) => `<ul class="checks">${items.map((t) => `<li><span class="checks__i">${icon('check', 18)}</span><span>${t}</span></li>`).join('')}</ul>`;
const dots = (items) => `<ul class="dots">${items.map((t) => `<li>${t}</li>`).join('')}</ul>`;
const key = (html, { label = 'À retenir', warn = false } = {}) =>
  warn
    ? `<aside class="key key--warn" data-notch><p class="key__l"><span class="tag__s" aria-hidden="true">//</span> ${label}</p><p class="key__t">${html}</p></aside>`
    : `<aside class="key"><p class="key__l"><span class="tag__s" aria-hidden="true">//</span> ${label}</p><p class="key__t">${html}</p></aside>`;
const h2 = (i) => {
  const p = post.parts[i];
  return `<h2 class="art__h" id="${p.id}"><span class="art__n num" aria-hidden="true">0${i + 1}</span>${p.t}</h2>`;
};
const fig = (name, alt, caption, { pos = '', cut = 'cut' } = {}) => `
<figure class="fig" data-reveal>
  <div class="fig__img ${cut}">${img(name, { alt, sizes: '(max-width: 800px) 100vw, 680px', pos })}</div>
  <figcaption><span class="tag__s" aria-hidden="true">//</span> ${caption}</figcaption>
</figure>`;

const articleHead = () => `
<section class="ahead">
  <div class="ahead__card">
    <div class="ahead__lanes" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
    <div class="ahead__in wrap">
      <div class="ahead__copy">
        <a class="ahead__back" href="/blog">${icon('arrow', 18)}<span>Tous les conseils</span></a>
        <h1 class="ahead__t">Sport après 50 ans : comment rester en forme <em>sans se blesser</em></h1>
        <div class="ahead__meta">
          ${author('by--light')}
          <ul class="ahead__chips">
            <li class="chip"><time datetime="${post.iso}">${post.date}</time></li>
            <li class="chip">${icon('clock', 18)}${post.read}</li>
          </ul>
        </div>
      </div>
      <figure class="ahead__photo cut-a">
        ${img('blog', { alt: 'Un senior s’étire contre une rambarde avant sa séance', sizes: '(max-width: 900px) 100vw, 42vw', lazy: false, pos: '28% 50%' })}
      </figure>
    </div>
  </div>
</section>`;

const toc = () => `
<nav class="toc" aria-label="Sommaire de l’article">
  <p class="label">Au sommaire</p>
  <ol>
    ${post.parts.map((p, i) => `<li><a href="#${p.id}" data-toc><span class="num" aria-hidden="true">0${i + 1}</span>${p.s}</a></li>`).join('')}
  </ol>
  <p class="toc__run" aria-hidden="true"><i></i>${mark()}</p>
</nav>`;

const tocMobile = () => `
<details class="tocm">
  <summary><span class="label">Au sommaire</span><span class="tocm__c">7 parties</span>${icon('plus', 22)}</summary>
  <ol>
    ${post.parts.map((p, i) => `<li><a href="#${p.id}"><span class="num" aria-hidden="true">0${i + 1}</span>${p.t}</a></li>`).join('')}
  </ol>
</details>`;

const sideCta = () => `
<aside class="side" aria-label="Séance découverte">
  <div class="side__card">
    <p class="label">Pour faire connaissance</p>
    <p class="side__t">Séance découverte</p>
    <p class="side__free num">Offerte</p>
    <p class="side__d">Sans engagement, chez vous, à Dieppe, Rouen et leurs alentours</p>
    ${btn('Réserver', '/seance-decouverte', { variant: 'track', cls: 'btn--sm' })}
    <a class="side__tel" href="${site.phoneHref}">${icon('phone', 18)}<span class="num">${site.phone}</span></a>
    ${mark('side__mark')}
  </div>
</aside>`;

const midCta = () => `
<aside class="mid" data-reveal>
  <div class="mid__lanes" aria-hidden="true"><i></i><i></i><i></i><i></i></div>
  <p class="label">Séance découverte offerte</p>
  <p class="mid__t">Envie d’essayer avec un coach à vos côtés ?</p>
  <p class="mid__p">Senior Move vous propose une séance découverte gratuite à domicile, sans engagement</p>
  ${btn('Réserver ma séance découverte', '/seance-decouverte', { variant: 'track' })}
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
      pos: '50% 40%',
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
    <div class="trio__img">${img(x.img, { alt: x.alt, sizes: '(max-width: 620px) 100vw, 260px', pos: x.pos })}</div>
    <div class="trio__b">
      <p class="trio__n num" aria-hidden="true">${i + 1}</p>
      <h3 class="trio__t">${x.t}</h3>
      ${dots(x.li)}
    </div>
  </li>`,
    )
    .join('')}
</ol>`;
};

const articleBody = () => `
<div class="art wrap" data-scrub data-scrub-start="0.5" data-scrub-end="0.5">
  ${toc()}

  <article class="art__body">
    ${tocMobile()}

    <div class="art__intro">
      <p>Passé 50 ans, beaucoup de personnes souhaitent <strong>rester actives</strong>, préserver leur santé et garder leur autonomie</p>
      <p class="art__q">Pourtant, une question revient souvent : comment faire du sport après 50 ans sans risquer de se blesser ?</p>
      <p>Bonne nouvelle : <strong>l’activité physique adaptée est l’un des meilleurs alliés du bien vieillir</strong>, à condition d’être bien encadrée et progressive</p>
      <p>Dans cet article, nous vous expliquons <strong>comment rester en forme après 50 ans en toute sécurité</strong>, notamment à <strong>Dieppe, Rouen et en Seine Maritime</strong></p>
    </div>

    <section class="art__s" data-part="essentiel">
      ${h2(0)}
      <p>Avec l’âge, le corps évolue naturellement :</p>
      ${dots(['Perte progressive de masse musculaire', 'Diminution de la souplesse', 'Équilibre parfois moins stable', 'Douleurs articulaires plus fréquentes'])}
      ${key('<strong>Arrêter de bouger aggrave ces phénomènes</strong>, alors que <strong>le sport adapté permet de les ralentir fortement</strong>')}
      <p>Les seniors actifs qui pratiquent une activité physique régulière constatent :</p>
      ${checks(['Plus d’énergie au quotidien', 'Moins de douleurs chroniques', 'Une meilleure mobilité', 'Une plus grande autonomie dans la vie de tous les jours'])}
    </section>

    <section class="art__s" data-part="bienfaits">
      ${h2(1)}
      <p>Faire du sport après 50 ans ne sert pas à « performer », mais à <strong>préserver sa santé</strong></p>
      <h3 class="art__h3">Les bénéfices principaux</h3>
      ${checks([
        'Amélioration de la santé cardiovasculaire',
        'Renforcement des muscles et des os',
        'Prévention des chutes grâce au travail de l’équilibre',
        'Réduction du stress et amélioration du sommeil',
        'Maintien du poids de forme',
      ])}
      ${key('<strong>Même une activité modérée</strong>, pratiquée régulièrement, a un impact très positif sur la prévention santé chez les seniors')}
    </section>

    <section class="art__s" data-part="sans-se-blesser">
      ${h2(2)}
      <p>La clé est simple : <strong>adapter l’activité à votre âge, votre condition physique et vos éventuelles douleurs</strong></p>
      <h3 class="art__h3">Les bonnes pratiques</h3>
      ${checks([
        'Commencer progressivement',
        'Privilégier des exercices doux et contrôlés',
        'Respecter les temps de récupération',
        'Éviter les mouvements brusques ou mal maîtrisés',
        'Être à l’écoute de son corps',
      ])}
      ${fig('pause', 'Un senior boit de l’eau, assis, pendant une pause', 'Respecter les temps de récupération', { pos: '60% 40%' })}
      ${key('Beaucoup de blessures chez les seniors surviennent lorsqu’on suit <strong>des programmes non adaptés</strong>, pensés pour des personnes plus jeunes', { label: 'Attention', warn: true })}
    </section>

    ${midCta()}

    <section class="art__s" data-part="exercices">
      ${h2(3)}
      <p>Pour rester en forme après 50 ans, il est conseillé de combiner :</p>
      ${trio()}
      ${key('Ces exercices sont <strong>parfaitement adaptés au sport à domicile pour seniors</strong>, surtout lorsqu’ils sont encadrés par un professionnel')}
    </section>

    <section class="art__s" data-part="a-domicile">
      ${h2(4)}
      <p>De plus en plus de seniors choisissent le <strong>sport à domicile</strong>, et ce n’est pas un hasard</p>
      <h3 class="art__h3">Les avantages du sport à domicile</h3>
      ${checks(['Pas de déplacement', 'Environnement rassurant', 'Séances personnalisées', 'Rythme respecté', 'Moins de risques de blessure'])}
      <p>À <strong>Dieppe, Rouen et leurs alentours</strong>, le coaching sportif senior à domicile est une solution idéale pour <strong>reprendre le sport en toute confiance</strong></p>
    </section>

    <section class="art__s" data-part="senior-move">
      ${h2(5)}
      ${fig('geste', 'Le coach guide le geste de son client pendant un exercice', 'Chaque séance est encadrée par un coach formé aux spécificités des seniors', { pos: '50% 30%', cut: 'cut-a' })}
      <div class="duo">
        <div>
          <p>Chez <strong>Senior Move</strong>, nous sommes spécialisés dans :</p>
          ${dots(['Le <strong>sport après 50 ans</strong>', 'La <strong>remise en forme senior</strong>', 'La <strong>prévention santé</strong>', 'Le <strong>coaching sportif à domicile pour seniors</strong>'])}
        </div>
        <div>
          <p>Chaque séance est :</p>
          ${checks(['Adaptée à votre niveau', 'Personnalisée selon vos objectifs', 'Encadrée par un coach formé aux spécificités des seniors'])}
        </div>
      </div>
      <p class="art__pin">${icon('pin', 24)}<span>Nous intervenons à <strong>Dieppe, Rouen et dans leurs alentours</strong></span></p>
    </section>

    <section class="art__s art__s--end" data-part="conclusion">
      <p class="tag"><span class="tag__s" aria-hidden="true">//</span> Conclusion</p>
      ${h2(6)}
      <p>Reprendre le sport après 50 ans est <strong>l’un des meilleurs investissements pour votre santé</strong></p>
      <p>Avec un accompagnement adapté, il est tout à fait possible de :</p>
      ${checks(['Retrouver de l’énergie', 'Renforcer son corps', 'Prévenir les douleurs', 'Rester autonome longtemps'])}
      ${fig('plage', 'Un couple de seniors marche main dans la main au bord de la mer', 'Rester autonome longtemps', { pos: '50% 60%' })}
    </section>

    <footer class="sign">
      <p class="sign__q" data-reveal>Prenez soin de votre forme, aujourd’hui et pour les années à venir</p>
      <div class="sign__row" data-reveal>
        ${author()}
        <a class="link" href="/blog">Tous les conseils ${icon('arrow', 20)}</a>
      </div>
    </footer>
  </article>

  ${sideCta()}
</div>`;

export const pages = () => [
  {
    path: '/blog',
    theme: 'paper',
    title: 'Conseils pour bien bouger après 50 ans, Senior Move',
    description: 'Les conseils de votre coach sportif Senior Move pour rester en forme après 50 ans, sans se blesser, à Dieppe, Rouen et leurs alentours',
    css: ['blog'],
    body: [listHead(), featured(), summary(), ask(), ctaBand()].join('\n'),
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
