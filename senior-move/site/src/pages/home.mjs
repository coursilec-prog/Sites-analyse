// Accueil
import { site, coachings, steps, forWho, offers, facts } from '../site.mjs';
import { img, icon, mark, btn, tag, marquee, form, br, pulse, stadium, images, map76 } from '../lib.mjs';

/** Image dont la translation suit le défilement (moteur commun) */
const par = (html, k = '0.1') => html.replace('<img', `<img data-parallax="${k}"`);

/** Mots d'un titre déjà découpés, comme le fait le moteur pour data-split (sert au titre du héros, animé dès le premier affichage) */
const words = (lines) => {
  let n = 0;
  return lines
    .map((l) => l.split(' ').map((w) => `<span class="w"><span class="w__i" style="--w:${n++}">${w}</span></span>`).join(' '))
    .join('<br>');
};

/** Tambour de chiffres façon tableau d'affichage : une colonne par chiffre */
const DIGITS = '0\n1\n2\n3\n4\n5\n6\n7\n8\n9';
const reel = (value, { turn = false, cls = '' } = {}) =>
  `<span class="reel${cls ? ` ${cls}` : ''}" aria-hidden="true">${String(value)
    .split('')
    .map((d, n) => `<span class="reel__c" style="--d:${d};--n:${n}"><span class="reel__s">${turn ? `${DIGITS}\n${DIGITS}` : DIGITS}</span></span>`)
    .join('')}</span>`;

/** Prix à volet : l'ancien prix sort, le nouveau entre, sans valeur intermédiaire */
const flip = (a, b) => `<span class="flip num" aria-hidden="true"><span class="flip__s">${a}\n${b}</span></span>`;

/** Deux libellés superposés : celui du mode de tarif en cours est affiché, l'autre garde sa place */
const both = (half, full) => `<span data-when="half">${half}</span><span data-when="full">${full}</span>`;

const sapLogo = (alt = 'Services à la personne') =>
  `<img src="/assets/img/sap.webp" width="${images.sap.w}" height="${images.sap.h}" alt="${alt}" loading="lazy" decoding="async">`;

/** Cadrage des photos des volets, ouverts en grand format paysage */
const focus = { 'prevention-sante': '56% 5%', 'suivi-post-kine': '42% 34%' };

const hero = () => `
<script>try{if(sessionStorage.getItem('sm'))document.documentElement.classList.add('seen');else sessionStorage.setItem('sm','1')}catch(e){}</script>
<div class="intro" aria-hidden="true">${mark('intro__mark')}</div>
<script>(function(){var r=document.documentElement;if(r.classList.contains('seen'))return;var off=function(){r.classList.add('intro-off')};['pointerdown','keydown','wheel','touchstart'].forEach(function(e){addEventListener(e,off,{once:true,passive:true})})})()</script>

<section class="hero">
  <div class="hero__card">
    <div class="hero__media">${img('hero', { alt: 'Un coach sportif guide un senior souriant pendant un exercice avec une kettlebell', sizes: '100vw', lazy: false })}</div>
    <div class="hero__in wrap">
      <div class="hero__copy">
        ${tag('Coaching sportif à domicile dès 50 ans', 'hero__tag')}
        <h1 class="hero__t h1">${words(['La forme', 'n’a pas d’âge'])}</h1>
        <p class="hero__lead">Votre coach vient chez vous, à Dieppe, Rouen et leurs alentours, pour des séances pensées pour vous et réglées à moitié prix</p>
        <div class="hero__cta">
          ${btn('Réserver ma séance offerte', '/seance-decouverte', { variant: 'light' })}
          <a class="hero__tel" href="${site.phoneHref}" aria-label="Appeler le ${site.phone}">${icon('phone', 20)}<span>${site.phone}</span></a>
        </div>
      </div>
      <div class="hero__side">
        <a class="hero__sap glass" href="/avance-immediate">
          ${sapLogo('Logo Services à la personne').replace(' loading="lazy" decoding="async"', '')}
          <span><strong>Agréé Services à la personne</strong>Vos séances à moitié prix grâce à l’avance immédiate</span>
        </a>
        <ul class="hero__chips">
          ${coachings.map((c, i) => `<li style="--n:${i}"><a class="chip" href="/#${c.id}">${c.title}</a></li>`).join('')}
        </ul>
      </div>
    </div>
    <p class="hero__ghost" aria-hidden="true" data-scrub data-scrub-start="0.7" data-scrub-end="-0.4"><span>seniormove</span></p>
    <a class="hero__ball" href="#moitie" aria-label="Découvrir la suite"><i></i></a>
  </div>
</section>`;

const half = () => `
<section class="half sec" id="moitie">
  <div class="wrap">
    <div class="half__head">
      <div class="chrono" data-reveal="draw">
        <svg viewBox="0 0 200 216" aria-hidden="true">
          <rect class="chrono__c" x="88" y="2" width="24" height="15" rx="5"/>
          <rect class="chrono__c" x="95" y="14" width="10" height="12"/>
          <rect class="chrono__c" x="155" y="32" width="20" height="12" rx="4" transform="rotate(42 165 38)"/>
          <circle class="chrono__bg" cx="100" cy="116" r="86"/>
          <circle class="chrono__t" cx="100" cy="116" r="72" pathLength="60"/>
          <circle class="chrono__v" cx="100" cy="116" r="86" pathLength="100" transform="rotate(-90 100 116)"/>
          <g class="chrono__h"><circle cx="100" cy="30" r="10"/></g>
        </svg>
        ${sapLogo()}
      </div>
      <p class="half__key" data-split>L’Urssaf règle directement la moitié de chaque séance<br><span>Vous ne payez que l’autre moitié</span></p>
      <p class="half__big" data-reveal="draw"><span class="sr">50 % de réduction immédiate</span><span class="half__mask" aria-hidden="true"><span class="half__rise"><b>50</b><i>%</i></span></span></p>
    </div>
    <div class="half__row">
      <p class="half__say" data-reveal><span class="tag__s" aria-hidden="true">//</span> Senior Move est agréé Services à la personne</p>
      <a class="half__link" href="/avance-immediate" data-reveal style="--i:1">Vos séances à domicile à moitié prix ${icon('arrow', 26)}</a>
    </div>
    <div class="half__grid">
      <div class="half__note" data-notch data-reveal>
        <p class="label">Une séance à domicile</p>
        <div class="split" aria-hidden="true"><span class="split__a">Réglée par l’Urssaf</span><span class="split__b">Réglée par vous</span></div>
        <p>Grâce à l’avance immédiate du crédit d’impôt</p>
      </div>
      <figure class="half__photo cut-a" data-reveal="wipe" style="--i:1">
        <div class="media">${par(img('duo', { alt: 'Le coach et son client souriants pendant une séance avec des haltères', sizes: '(max-width: 800px) 100vw, 66vw', pos: '50% 24%' }), '0.08')}</div>
        <figcaption>À votre rythme, en toute sécurité</figcaption>
      </figure>
    </div>
  </div>
</section>`;

const coaching = () => `
<section class="coach sec" id="coachings">
  <div class="wrap">
    <div class="shead">
      <div>
        ${tag('Nos coachings')}
        <h2 class="h2" data-split>Chaque séance<br>est pensée pour vous</h2>
      </div>
      <p class="lead mute" data-reveal>Les cours proposés sont toujours personnalisés selon votre profil, vos objectifs et vos besoins</p>
    </div>
  </div>
  <div class="panels" data-panels data-reveal>
    ${coachings
      .map(
        (c, i) => `
    <article class="panel${i === 0 ? ' is-on' : ''}" id="${c.id}" tabindex="0" style="--k:${i}">
      <div class="panel__in">
        <div class="panel__img">${img(c.img, { alt: `Coaching ${c.title} avec Senior Move`, sizes: '(max-width: 900px) 86vw, 70vw', pos: focus[c.id] || c.pos || '' })}</div>
        <p class="panel__n num" aria-hidden="true">${c.n}</p>
        <p class="panel__side" aria-hidden="true">${c.title}</p>
        <div class="panel__body">
          <h3 class="panel__t">${c.title}</h3>
          <p class="panel__p">${c.text}</p>
          <ul class="panel__ul">${c.points.map((p) => `<li>${icon('check', 18)}${p}</li>`).join('')}</ul>
        </div>
      </div>
    </article>`,
      )
      .join('')}
  </div>
  <div class="wrap pnav" data-panels-nav>
    <p class="pnav__c num"><span class="sr">Coaching </span><b data-panels-cur>01</b> / 0${coachings.length}</p>
    <div class="pnav__bar" aria-hidden="true"><i data-panels-bar></i></div>
    <button class="pnav__b pnav__b--prev" type="button" data-panels-go="-1" aria-label="Coaching précédent" disabled>${icon('arrow', 22)}</button>
    <button class="pnav__b" type="button" data-panels-go="1" aria-label="Coaching suivant">${icon('arrow', 22)}</button>
  </div>
  <div class="wrap who" id="pour-qui">
    <div class="who__head">
      ${tag('Pour qui')}
      <h2 class="h2" data-split>Pour vous,<br>dès 50 ans</h2>
      <div class="who__go" data-reveal>${btn('Je veux commencer', '/seance-decouverte')}</div>
    </div>
    <ul class="who__list">
      ${forWho.map((t, i) => `<li data-reveal style="--i:${i}"><span class="tick">${icon('check', 22)}</span><p>${t}</p></li>`).join('')}
    </ul>
  </div>
</section>`;

const method = () => `
<section class="how dark sec" id="methode">
  <div class="wrap how__in">
    <div class="how__head">
      ${tag('Comment ça marche')}
      <h2 class="h2" data-split>À vos marques,<br>prêts, bougez</h2>
    </div>
    <div class="track" data-reveal="draw" data-scrub data-scrub-start="0.9" data-scrub-end="0.36">
      <div class="track__flood" aria-hidden="true"></div>
      <div class="track__lane" aria-hidden="true"><span class="track__run"><span class="track__mark">${mark()}</span></span></div>
      <ol class="track__legs">
        ${steps
          .map(
            (s, i) => `
        <li class="leg" style="--s:${[-0.2, 0.3, 0.63][i]}">
          <span class="leg__n num" aria-hidden="true">${s.n}</span>
          <h3 class="leg__t"><span class="sr">Étape ${s.n} : </span>${s.title}</h3>
          <p>${br(s.text)}</p>
        </li>`,
          )
          .join('')}
      </ol>
      <div class="track__end" aria-hidden="true"></div>
    </div>
    <div class="how__cta" data-reveal>
      ${btn('Je réserve ma séance découverte', '/seance-decouverte', { variant: 'light' })}
    </div>
  </div>
</section>`;

const ring = () =>
  `<svg class="ring" viewBox="0 0 64 70" aria-hidden="true"><rect class="ring__c" x="28" y="0" width="8" height="7" rx="2"/><circle cx="32" cy="38" r="26" class="ring__bg"/><circle cx="32" cy="38" r="26" class="ring__v" pathLength="100" transform="rotate(-90 32 38)"/><path class="ring__h" d="M32 38V21"/><circle class="ring__c" cx="32" cy="38" r="3.4"/></svg>`;

const pricing = () => `
<section class="offers sec" id="offres">
  <div class="wrap">
    <div class="shead">
      <div>
        ${tag('Nos offres')}
        <h2 class="h2" data-split>Des séances<br>à moitié prix</h2>
      </div>
      <div class="offers__intro" data-reveal>
        <p class="lead mute">Senior Move est agréé Services à la personne, vous profitez donc de l’avance immédiate du crédit d’impôt</p>
        <div class="switch" role="group" aria-label="Afficher les tarifs">
          <button type="button" class="is-on" data-price-mode="half" aria-pressed="true">Avec l’avance immédiate</button>
          <button type="button" data-price-mode="full" aria-pressed="false">Sans</button>
        </div>
      </div>
    </div>
    <div class="offers__grid" data-offers data-mode="half">
      <div class="offers__cell" data-reveal>
        <article class="offer offer--free" data-tilt>
          <p class="label">Pour faire connaissance</p>
          <h3 class="offer__t">Séance découverte</h3>
          <p class="offer__free num">Offerte</p>
          <p class="offer__d">Sans engagement, chez vous, pour découvrir le coaching sportif et parler de vos objectifs</p>
          ${btn('Réserver', '/seance-decouverte', { variant: 'track' })}
          ${mark('offer__mark')}
        </article>
      </div>
      ${offers
        .map(
          (o, i) => `
      <div class="offers__cell" data-reveal style="--i:${i + 1}">
        <article class="offer" data-tilt>
          <div class="offer__top">
            <div><h3 class="offer__t">${o.title}</h3><p class="label mute">${o.sessions}</p></div>
            ${ring()}
          </div>
          <p class="offer__price"><b class="sr" data-half="${o.price}" data-full="${o.full}">${o.price}</b>${flip(o.price, o.full)}<span class="offer__u"><i>€</i>la séance</span></p>
          <p class="offer__was">${both(`au lieu de ${o.full} € grâce à l’avance immédiate`, 'tarif sans avance immédiate')}</p>
          ${
            o.pack
              ? `<p class="offer__pack">${both(`Soit le pack à ${o.pack} € au lieu de ${o.packFull} €`, `Soit le pack à ${o.packFull} €`)}</p>`
              : `<p class="offer__pack">Idéal pour une séance ponctuelle</p>`
          }
          ${btn('Réserver', '/seance-decouverte', { variant: 'dark', cls: 'btn--sm' })}
        </article>
      </div>`,
        )
        .join('')}
    </div>
    <p class="offers__note" data-reveal>Avance immédiate du crédit d’impôt sous conditions d’éligibilité <a class="link" href="/avance-immediate">Comprendre l’avance immédiate ${icon('arrow', 18)}</a></p>
  </div>
</section>`;

const groups = [
  ['groupe-1', 'Séance collective avec haltères légers', '50% 30%'],
  ['groupe-2', 'Groupe de seniors en plein exercice', '60% 30%'],
  ['groupe-3', 'Exercice avec des bandes élastiques pendant une séance collective', '60% 40%'],
  ['groupe-4', 'Étirements au sol pendant une séance collective', '50% 40%'],
];

const places = () => `
<section class="org dark sec" id="etablissements">
  <div class="wrap org__top">
    <div class="org__head">
      ${tag('Établissements')}
      <h2 class="h2" data-split>Des séances collectives dans vos murs</h2>
    </div>
    <div class="org__body">
      <p class="lead" data-reveal>Résidences seniors, EHPAD, résidences autonomie, associations : Senior Move anime des séances d’activité physique pensées pour vos résidents et vos adhérents</p>
      <ul class="org__tags" data-reveal style="--i:1">
        <li>Résidences seniors</li><li>EHPAD</li><li>Résidences autonomie</li><li>Associations</li>
      </ul>
      <div class="org__go" data-reveal style="--i:2">
        ${btn('Découvrir l’offre établissements', '/etablissements', { variant: 'light' })}
        <span class="org__oval" aria-hidden="true">${stadium()}</span>
      </div>
    </div>
  </div>
  <div class="org__strip" data-scrub data-scrub-start="1" data-scrub-end="0">
    <div class="org__row">
      ${groups
        .map(
          ([n, alt, pos], i) =>
            `<figure class="${i % 2 ? 'cut' : 'cut-a'}" data-reveal="wipe" style="--i:${i}"><div class="media">${img(n, { alt, sizes: '(max-width: 900px) 60vw, 32vw', pos })}</div></figure>`,
        )
        .join('')}
    </div>
  </div>
</section>`;

const about = () => `
<section class="me sec" id="coach">
  <div class="wrap me__in">
    <div class="me__body">
      ${tag('Votre coach')}
      <h2 class="h2 me__t" data-split>Alexandre<br>Steineur</h2>
      <div class="me__txt">
        <p data-reveal>Diplômé depuis 2017, je me suis spécialisé dans les séances et l’accompagnement individualisé des seniors qui, dès 50 ans, souhaitent une activité physique personnalisée, forme et santé</p>
        <p data-reveal>Pendant 8 ans, j’ai travaillé à Paris, en coaching à domicile, avec des clients aux profils variés, tant en âge qu’en niveau sportif</p>
        <p data-reveal>Remise en forme, perte de poids ou prévention santé, chaque parcours est unique<br>Mais tous ont un point commun : grâce à un programme adapté et un suivi personnalisé, mes clients ont réussi à progresser durablement</p>
      </div>
      <div class="me__beat" aria-hidden="true">${pulse()}</div>
      <blockquote class="me__quote" data-split>Mon objectif : vous accompagner pour atteindre vos résultats, en toute sécurité et avec plaisir</blockquote>
      <div data-reveal>${btn('Démarrer le coaching', '/seance-decouverte')}</div>
    </div>
    <div class="me__side">
      <figure class="me__photo cut-a" data-reveal="wipe">
        <div class="media">${par(img('coach', { alt: 'Alexandre Steineur, coach sportif Senior Move', sizes: '(max-width: 900px) 100vw, 38vw', pos: '50% 12%' }), '0.08')}</div>
      </figure>
      <ul class="board" data-reveal="draw">
        <li style="--i:0"><p class="board__v"><span class="sr">${facts[1].v}</span>${reel(facts[1].v, { turn: true })}</p><p class="board__k">Coach sportif diplômé</p></li>
        <li style="--i:2"><p class="board__v"><span class="sr">${facts[2].v}${facts[2].suffix}</span>${reel(facts[2].v, { turn: true })}<small aria-hidden="true">${facts[2].suffix.trim()}</small></p><p class="board__k">${facts[2].label}</p></li>
      </ul>
    </div>
  </div>
</section>`;

const zone = () => {
  const c = map76.cities;
  const route = `M${c.Dieppe[0]} ${c.Dieppe[1]} Q${c.Dieppe[0] - 110} ${(c.Dieppe[1] + c.Rouen[1]) / 2} ${c.Rouen[0]} ${c.Rouen[1]}`;
  const dot = (name, main = false, dx = 16, dy = 6, anchor = 'start') =>
    `<g class="city${main ? ' city--main' : ''}" transform="translate(${c[name][0]} ${c[name][1]})">${main ? '<circle r="12" class="city__ping"/><circle r="12" class="city__ping city__ping--2"/>' : ''}<circle r="${main ? 9 : 4.5}" class="city__dot"/><text x="${dx}" y="${dy}" text-anchor="${anchor}">${name}</text></g>`;
  return `
<section class="zone night sec" id="zone">
  <div class="wrap zone__in">
    <div class="zone__body">
      ${tag('Zone d’intervention')}
      <h2 class="h2" data-split>Dieppe, Rouen<br>et leurs alentours</h2>
      <p class="lead mute" data-reveal>Votre coach se déplace à votre domicile avec l’équipement nécessaire<br>Vous n’avez rien à prévoir</p>
      <ul class="zone__list" data-reveal>
        <li>${icon('pin', 22)}<span><b>Dieppe</b> et ses alentours</span></li>
        <li>${icon('pin', 22)}<span><b>Rouen</b> et ses alentours</span></li>
      </ul>
      <p class="zone__ask" data-reveal>Un doute sur votre commune ? <a class="link" href="${site.phoneHref}">Appelez le ${site.phone}</a></p>
    </div>
    <div class="zone__map" data-reveal="zoom" data-loop>
      <svg viewBox="-20 -40 ${map76.w + 60} ${map76.h + 80}" role="img" aria-label="Carte de la Seine Maritime avec Dieppe et Rouen" data-scrub data-scrub-start="0.78" data-scrub-end="0.42">
        <path class="zone__shape" d="${map76.d}"/>
        <path class="zone__way" d="${route}"/>
        <path class="zone__link" d="${route}" pathLength="1"/>
        ${dot('Le Havre', false, 14, 5)}${dot('Fécamp', false, 14, 22)}${dot('Yvetot', false, 12, 5)}${dot('Neufchâtel en Bray', false, 12, 5)}${dot('Le Tréport', false, -12, 5, 'end')}
        ${dot('Dieppe', true, 24, 12)}${dot('Rouen', true, 24, 12)}
        <circle class="zone__go" r="11" style="offset-path:path('${route}')"/>
        <text class="zone__sea" x="150" y="80">La Manche</text>
      </svg>
    </div>
  </div>
</section>`;
};

const blog = () => `
<section class="news sec">
  <div class="wrap news__in">
    <div class="news__head">
      ${tag('Conseils')}
      <h2 class="h2" data-split>Bien bouger<br>après 50 ans</h2>
      <a class="link" href="/blog" data-reveal>Tous les conseils ${icon('arrow', 20)}</a>
    </div>
    <a class="post" href="/blog/sport-apres-50-ans">
      <figure class="post__img cut" data-reveal="wipe"><div class="media">${img('blog', { alt: 'Un senior s’étire contre une rambarde avant sa séance', sizes: '(max-width: 900px) 100vw, 30vw' })}</div></figure>
      <div class="post__b" data-reveal style="--i:1">
        <p class="label mute">30 décembre 2025 / 3 min de lecture</p>
        <h3 class="post__t">Sport après 50 ans : comment rester en forme sans se blesser</h3>
        <p class="mute">L’activité physique adaptée est l’un des meilleurs alliés du bien vieillir, à condition d’être bien encadrée et progressive</p>
        <span class="post__go">Lire l’article <i>${icon('up', 20)}</i></span>
      </div>
    </a>
  </div>
</section>`;

const contact = () => `
<section class="last night" id="contact">
  <div class="last__in">
    <div class="last__left">
      <div class="last__media">${par(img('final', { alt: 'Un senior souriant lève deux haltères', sizes: '(max-width: 900px) 100vw, 50vw', pos: '50% 30%' }), '0.07')}</div>
      <div class="last__copy">
        ${tag('Séance découverte')}
        <h2 class="last__t" data-split>Votre première séance est offerte</h2>
        <p class="lead" data-reveal>Posez vos questions et réservez votre première séance, votre coach vous rappelle rapidement</p>
        <div class="last__direct" data-reveal style="--i:1">
          <a href="${site.phoneHref}" aria-label="Appeler le ${site.phone}">${icon('phone', 22)}<b class="num">${site.phone}</b></a>
          <a href="mailto:${site.email}">${icon('mail', 22)}<span>${site.email}</span></a>
        </div>
      </div>
    </div>
    <div class="last__form">
      <p class="label">Réserver ou poser une question</p>
      ${form({ id: 'form-accueil', mode: 'contact', submit: 'Envoyer', dark: true })}
    </div>
  </div>
</section>`;

export const pages = () => [
  {
    path: '/',
    theme: 'photo',
    title: 'Senior Move, coaching sportif à domicile pour seniors à Dieppe et Rouen',
    description:
      'Retrouvez forme, énergie et confiance après 50 ans avec Senior Move : coaching sportif personnalisé à domicile, à Dieppe, Rouen et leurs alentours, à moitié prix grâce à l’avance immédiate',
    css: ['home'],
    js: ['home'],
    body: [
      hero(),
      half(),
      marquee(['Remise en forme', 'Perte de poids', 'Prévention santé', 'Suivi post kiné', 'Équilibre', 'Mobilité', 'Renforcement doux']),
      coaching(),
      method(),
      pricing(),
      places(),
      about(),
      zone(),
      blog(),
      contact(),
    ].join('\n'),
  },
];
