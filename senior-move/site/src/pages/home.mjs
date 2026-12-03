// Accueil
import { site, coachings, steps, forWho, offers } from '../site.mjs';
import { img, icon, mark, btn, tag, marquee, form, br, esc, map76 } from '../lib.mjs';

const hero = () => `
<script>try{if(sessionStorage.getItem('sm'))document.documentElement.classList.add('seen');else sessionStorage.setItem('sm','1')}catch(e){}</script>
<div class="intro" aria-hidden="true">${mark('intro__mark')}</div>

<section class="hero">
  <div class="hero__card">
    <div class="hero__media">${img('hero', { alt: 'Un coach sportif guide un senior souriant pendant un exercice avec une kettlebell', sizes: '100vw', lazy: false })}</div>
    <div class="hero__in wrap">
      <div class="hero__copy">
        ${tag('Coaching sportif à domicile dès 50 ans', 'hero__tag')}
        <h1 class="hero__t h1"><span class="ln"><span>La forme</span></span><span class="ln"><span>n’a pas d’âge</span></span></h1>
        <p class="hero__lead">Votre coach vient chez vous, à Dieppe, Rouen et leurs alentours, pour des séances pensées pour vous et réglées à moitié prix</p>
        <div class="hero__cta">
          ${btn('Réserver ma séance offerte', '/seance-decouverte', { variant: 'light' })}
          <a class="hero__tel" href="${site.phoneHref}">${icon('phone', 20)}<span>${site.phone}</span></a>
        </div>
      </div>
      <div class="hero__side">
        <a class="hero__sap glass" href="/avance-immediate">
          <img src="/assets/img/sap.webp" width="800" height="589" alt="Logo Services à la personne">
          <span><strong>Agréé Services à la personne</strong>Vos séances à moitié prix grâce à l’avance immédiate</span>
        </a>
        <ul class="hero__chips">
          ${coachings.map((c) => `<li><a class="chip" href="/#${c.id}">${c.title}</a></li>`).join('')}
        </ul>
      </div>
    </div>
    <p class="hero__loc"><span class="tag__s" aria-hidden="true">//</span> Dieppe / Rouen / Seine Maritime</p>
    <p class="hero__ghost" aria-hidden="true" data-scrub data-scrub-start="1" data-scrub-end="-0.4">seniormove</p>
    <a class="hero__ball" href="#moitie" aria-label="Découvrir la suite"><i></i></a>
  </div>
</section>`;

const half = () => `
<section class="half sec" id="moitie">
  <div class="wrap">
    <div class="half__head">
      <div class="half__badge" data-reveal>
        <img src="/assets/img/sap.webp" width="800" height="589" alt="Services à la personne" loading="lazy">
      </div>
      <p class="half__big" data-reveal><span class="sr">50 % de réduction immédiate</span><span aria-hidden="true"><b data-count="50" data-dur="1800">50</b><i>%</i></span></p>
    </div>
    <div class="half__row">
      <p class="half__say" data-reveal><span class="tag__s" aria-hidden="true">//</span> Senior Move est agréé Services à la personne</p>
      <a class="half__link" href="/avance-immediate" data-reveal>Vos séances à domicile à moitié prix ${icon('arrow', 26)}</a>
    </div>
    <div class="half__grid">
      <div class="half__note" data-notch data-reveal>
        <p>Grâce à l’avance immédiate du crédit d’impôt, l’Urssaf règle directement la moitié de chaque séance<br>Vous ne payez que l’autre moitié</p>
      </div>
      <figure class="half__photo cut-a" data-reveal style="--i:1">
        ${img('duo', { alt: 'Le coach et son client souriants pendant une séance avec des haltères', sizes: '(max-width: 800px) 100vw, 66vw', pos: '50% 24%' })}
        <figcaption>À votre rythme, en toute sécurité</figcaption>
      </figure>
      <a class="pill" href="/seance-decouverte" data-reveal><span>Dieppe ${icon('arrow', 18)}</span><span><i class="pill__dot"></i>À domicile</span></a>
      <a class="pill" href="/seance-decouverte" data-reveal style="--i:1"><span>Rouen ${icon('arrow', 18)}</span><span>À domicile</span></a>
      <div class="pill pill--cta" data-reveal style="--i:2">
        <a class="book" href="/seance-decouverte"><span>Séance offerte</span><i>${icon('chevrons', 18)}</i></a>
      </div>
    </div>
  </div>
</section>`;

const coaching = () => `
<section class="coach sec" id="coachings">
  <div class="wrap">
    <div class="shead">
      <div>
        ${tag('Nos coachings')}
        <h2 class="h2" data-reveal>Chaque séance<br>est pensée pour vous</h2>
      </div>
      <p class="lead mute" data-reveal>Les cours proposés sont toujours personnalisés selon votre profil, vos objectifs et vos besoins</p>
    </div>
  </div>
  <div class="panels" data-panels>
    ${coachings
      .map(
        (c, i) => `
    <article class="panel${i === 0 ? ' is-on' : ''}" id="${c.id}" tabindex="0">
      <div class="panel__img">${img(c.img, { alt: `Coaching ${c.title} avec Senior Move`, sizes: '(max-width: 900px) 86vw, 46vw', pos: c.pos || '' })}</div>
      <p class="panel__n num">${c.n}</p>
      <p class="panel__side" aria-hidden="true">${c.title}</p>
      <div class="panel__body">
        <h3 class="panel__t">${c.title}</h3>
        <p class="panel__p">${c.text}</p>
        <ul class="panel__ul">${c.points.map((p) => `<li>${icon('check', 18)}${p}</li>`).join('')}</ul>
      </div>
    </article>`,
      )
      .join('')}
  </div>
  <div class="wrap coach__foot" data-reveal>
    ${btn('Je veux commencer', '/seance-decouverte')}
    <p class="mute">Remise en forme, perte de poids, prévention santé ou suivi post kiné, on en parle pendant votre séance découverte</p>
  </div>
</section>`;

const method = () => `
<section class="how dark sec" id="methode">
  <div class="wrap how__in">
    <div class="how__head">
      ${tag('Comment ça marche')}
      <h2 class="h2" data-reveal>À vos marques,<br>prêts, bougez</h2>
      <figure class="how__photo cut" data-reveal>
        ${img('bilan', { alt: 'Le coach et son client font le point sur une tablette', sizes: '(max-width: 900px) 100vw, 36vw' })}
      </figure>
    </div>
    <ol class="track" data-scrub data-scrub-start="0.8" data-scrub-end="0.45">
      ${steps
        .map(
          (s, i) => `
      <li class="lane-row" style="--s:${(i / 3).toFixed(3)}">
        <span class="lane-row__fill" aria-hidden="true"></span>
        <span class="lane-row__n num" aria-hidden="true">${s.n}</span>
        <div class="lane-row__b">
          <h3 class="lane-row__t">${s.title}</h3>
          <p>${br(s.text)}</p>
        </div>
      </li>`,
        )
        .join('')}
      <li class="track__end" aria-hidden="true">${mark()}</li>
    </ol>
    <div class="how__cta" data-reveal>
      ${btn('Je réserve ma séance découverte', '/seance-decouverte', { variant: 'light' })}
    </div>
  </div>
</section>`;

const who = () => `
<section class="who sec" id="pour-qui">
  <div class="wrap who__in">
    <figure class="who__photo cut" data-reveal="zoom">
      ${img('sante', { alt: 'Exercice d’équilibre sur une jambe, guidé par le coach', sizes: '(max-width: 900px) 100vw, 40vw' })}
      <figcaption class="glass">Équilibre, souplesse, mobilité</figcaption>
    </figure>
    <div class="who__body">
      ${tag('Pour qui')}
      <h2 class="h2" data-reveal>Pour vous,<br>dès 50 ans</h2>
      <ul class="who__list">
        ${forWho.map((t, i) => `<li data-reveal style="--i:${i}"><span class="tick">${icon('check', 22)}</span><p>${t}</p></li>`).join('')}
      </ul>
    </div>
  </div>
  <div class="wrap">
    <ul class="board">
      <li data-reveal><p class="board__v num"><b data-count="50">50</b><small>ans</small></p><p class="board__k">Dès 50 ans</p><p class="board__t">Des cours pensés pour les seniors qui souhaitent rester en forme et améliorer leur santé physique</p></li>
      <li data-reveal style="--i:1"><p class="board__v num"><b>2017</b></p><p class="board__k">Un spécialiste</p><p class="board__t">Un coach sportif diplômé, spécialiste des séances et du suivi de l’activité physique des seniors</p></li>
      <li data-reveal style="--i:2"><p class="board__v num"><b data-count="100">100</b><small>%</small></p><p class="board__k">À domicile</p><p class="board__t">Votre coach se déplace chez vous avec l’équipement nécessaire, à Dieppe, Rouen et leurs alentours</p></li>
      <li data-reveal style="--i:3"><p class="board__v num"><b data-count="50">50</b><small>%</small></p><p class="board__k">Moitié prix</p><p class="board__t">Des tarifs avantageux grâce à l’avance immédiate du crédit d’impôt</p></li>
    </ul>
  </div>
</section>`;

const ring = () =>
  `<svg class="ring" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="26" class="ring__bg"/><circle cx="32" cy="32" r="26" class="ring__v" pathLength="100"/></svg>`;

const pricing = () => `
<section class="offers sec" id="offres">
  <div class="wrap">
    <div class="shead">
      <div>
        ${tag('Nos offres')}
        <h2 class="h2" data-reveal>Des séances<br>à moitié prix</h2>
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
      <article class="offer offer--free" data-reveal>
        <p class="label">Pour faire connaissance</p>
        <h3 class="offer__t">Séance découverte</h3>
        <p class="offer__free num">Offerte</p>
        <p class="offer__d">Sans engagement, chez vous, pour découvrir le coaching sportif et parler de vos objectifs</p>
        ${btn('Réserver', '/seance-decouverte', { variant: 'track' })}
        ${mark('offer__mark')}
      </article>
      ${offers
        .map(
          (o, i) => `
      <article class="offer" data-reveal style="--i:${i + 1}">
        <div class="offer__top">
          <div><h3 class="offer__t">${o.title}</h3><p class="label mute">${o.sessions}</p></div>
          ${ring()}
        </div>
        <p class="offer__price"><b class="num" data-half="${o.price}" data-full="${o.full}">${o.price}</b><span><i>€</i>la séance</span></p>
        <p class="offer__was" data-half-txt="au lieu de ${o.full} € grâce à l’avance immédiate" data-full-txt="tarif sans avance immédiate">au lieu de ${o.full} € grâce à l’avance immédiate</p>
        ${
          o.pack
            ? `<p class="offer__pack" data-half-txt="Soit le pack à ${o.pack} € au lieu de ${o.packFull} €" data-full-txt="Soit le pack à ${o.packFull} €">Soit le pack à ${o.pack} € au lieu de ${o.packFull} €</p>`
            : `<p class="offer__pack">Idéal pour une séance ponctuelle</p>`
        }
        ${btn('Réserver', '/seance-decouverte', { variant: 'dark', cls: 'btn--sm' })}
      </article>`,
        )
        .join('')}
    </div>
    <p class="offers__note" data-reveal>Avance immédiate du crédit d’impôt sous conditions d’éligibilité <a class="link" href="/avance-immediate">Comprendre l’avance immédiate ${icon('arrow', 18)}</a></p>
  </div>
</section>`;

const places = () => `
<section class="org dark sec" id="etablissements">
  <div class="wrap org__in">
    <div class="org__pics">
      <figure class="cut-a" data-reveal>${img('groupe-1', { alt: 'Séance collective avec haltères légers', sizes: '(max-width: 900px) 60vw, 30vw' })}</figure>
      <figure class="cut" data-reveal style="--i:1">${img('groupe-2', { alt: 'Groupe de seniors en plein exercice', sizes: '(max-width: 900px) 60vw, 26vw' })}</figure>
    </div>
    <div class="org__body">
      ${tag('Établissements')}
      <h2 class="h2" data-reveal>Des séances collectives dans vos murs</h2>
      <p class="lead" data-reveal>Résidences seniors, EHPAD, résidences autonomie, associations : Senior Move anime des séances d’activité physique pensées pour vos résidents et vos adhérents</p>
      <ul class="org__tags" data-reveal>
        <li>Résidences seniors</li><li>EHPAD</li><li>Résidences autonomie</li><li>Associations</li>
      </ul>
      <div data-reveal>${btn('Découvrir l’offre établissements', '/etablissements', { variant: 'light' })}</div>
    </div>
  </div>
</section>`;

const about = () => `
<section class="me sec" id="coach">
  <div class="wrap me__in">
    <div class="me__body">
      ${tag('Votre coach')}
      <h2 class="h2" data-reveal>Alexandre<br>Steineur</h2>
      <div class="me__txt">
        <p data-reveal>Diplômé depuis 2017, je me suis spécialisé dans les séances et l’accompagnement individualisé des seniors qui, dès 50 ans, souhaitent une activité physique personnalisée, forme et santé</p>
        <p data-reveal>Pendant 8 ans, j’ai travaillé à Paris, en coaching à domicile, avec des clients aux profils variés, tant en âge qu’en niveau sportif</p>
        <p data-reveal>Remise en forme, perte de poids ou prévention santé, chaque parcours est unique<br>Mais tous ont un point commun : grâce à un programme adapté et un suivi personnalisé, mes clients ont réussi à progresser durablement</p>
      </div>
      <blockquote class="me__quote" data-reveal>Mon objectif : vous accompagner pour atteindre vos résultats, en toute sécurité et avec plaisir</blockquote>
      <div data-reveal>${btn('Démarrer le coaching', '/seance-decouverte')}</div>
    </div>
    <div class="me__side">
      <figure class="me__photo cut-a" data-reveal="zoom">
        ${img('coach', { alt: 'Alexandre Steineur, coach sportif Senior Move', sizes: '(max-width: 900px) 100vw, 38vw' })}
      </figure>
      <ul class="me__stats">
        <li data-reveal><b class="num">2017</b><span>Diplômé coach sportif</span></li>
        <li data-reveal style="--i:1"><b class="num"><span data-count="8">8</span> ans</b><span>De coaching à domicile à Paris</span></li>
      </ul>
    </div>
  </div>
</section>`;

const zone = () => {
  const c = map76.cities;
  const dot = (name, main = false, dx = 16, dy = 6, anchor = 'start') =>
    `<g class="city${main ? ' city--main' : ''}" transform="translate(${c[name][0]} ${c[name][1]})">${main ? '<circle r="12" class="city__ping"/><circle r="12" class="city__ping city__ping--2"/>' : ''}<circle r="${main ? 9 : 4.5}" class="city__dot"/><text x="${dx}" y="${dy}" text-anchor="${anchor}">${name}</text></g>`;
  return `
<section class="zone night sec" id="zone">
  <div class="wrap zone__in">
    <div class="zone__body">
      ${tag('Zone d’intervention')}
      <h2 class="h2" data-reveal>Dieppe, Rouen<br>et leurs alentours</h2>
      <p class="lead mute" data-reveal>Votre coach se déplace à votre domicile avec l’équipement nécessaire<br>Vous n’avez rien à prévoir</p>
      <ul class="zone__list" data-reveal>
        <li>${icon('pin', 22)}<span><b>Dieppe</b> et ses alentours</span></li>
        <li>${icon('pin', 22)}<span><b>Rouen</b> et ses alentours</span></li>
      </ul>
      <p class="zone__ask" data-reveal>Un doute sur votre commune ? <a class="link" href="${site.phoneHref}">Appelez le ${site.phone}</a></p>
    </div>
    <div class="zone__map" data-reveal="zoom">
      <svg viewBox="-20 -40 ${map76.w + 60} ${map76.h + 80}" role="img" aria-label="Carte de la Seine Maritime avec Dieppe et Rouen">
        <path class="zone__shape" d="${map76.d}"/>
        <path class="zone__link" d="M${c.Dieppe[0]} ${c.Dieppe[1]} Q${c.Dieppe[0] - 110} ${(c.Dieppe[1] + c.Rouen[1]) / 2} ${c.Rouen[0]} ${c.Rouen[1]}" pathLength="1"/>
        ${dot('Le Havre', false, 14, 5)}${dot('Fécamp', false, 14, 22)}${dot('Yvetot', false, 12, 5)}${dot('Neufchâtel en Bray', false, 12, 5)}${dot('Le Tréport', false, -12, 5, 'end')}
        ${dot('Dieppe', true, 24, 12)}${dot('Rouen', true, 24, 12)}
        <text class="zone__sea" x="150" y="80">La Manche</text>
      </svg>
    </div>
  </div>
</section>`;
};

const blog = () => `
<section class="news sec">
  <div class="wrap">
    <div class="shead">
      <div>
        ${tag('Conseils')}
        <h2 class="h2" data-reveal>Bien bouger<br>après 50 ans</h2>
      </div>
      <a class="link" href="/blog" data-reveal>Tous les conseils ${icon('arrow', 20)}</a>
    </div>
    <a class="post" href="/blog/sport-apres-50-ans" data-reveal>
      <figure class="post__img cut">${img('blog', { alt: 'Un senior s’étire contre une rambarde avant sa séance', sizes: '(max-width: 900px) 100vw, 50vw' })}</figure>
      <div class="post__b">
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
      <div class="last__media">${img('final', { alt: 'Un senior souriant lève deux haltères', sizes: '(max-width: 900px) 100vw, 50vw', pos: '50% 30%' })}</div>
      <div class="last__copy">
        ${tag('Séance découverte')}
        <h2 class="last__t" data-reveal>Votre première séance est offerte</h2>
        <p class="lead" data-reveal>Posez vos questions et réservez votre première séance, votre coach vous rappelle rapidement</p>
        <div class="last__direct" data-reveal>
          <a href="${site.phoneHref}">${icon('phone', 22)}<b class="num">${site.phone}</b></a>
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
      who(),
      pricing(),
      places(),
      about(),
      zone(),
      blog(),
      contact(),
    ].join('\n'),
  },
];
