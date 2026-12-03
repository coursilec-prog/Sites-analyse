// Séance découverte : la page de conversion (formulaire visible sans défiler sur ordinateur)
import { site, steps, offers } from '../site.mjs';
import { img, icon, mark, btn, tag, form, br } from '../lib.mjs';

const best = offers[offers.length - 1]; // Pack Progression : le tarif à la séance le plus bas

const stepPics = [
  { img: 'etirement', alt: 'Un senior souriant étire son bras avant de commencer', pos: '50% 30%' },
  { img: 'bilan', alt: 'Le coach et son client font le point sur une tablette', pos: '50% 30%' },
  { img: 'geste', alt: 'Le coach guide le geste de son client pendant un exercice avec haltères', pos: '50% 30%' },
];

const hero = () => `
<section class="sh" id="reserver">
  <div class="sh__card">
    <div class="sh__lanes" aria-hidden="true"></div>
    <div class="sh__in wrap">
      <div class="sh__copy">
        ${tag('Séance découverte', 'sh__tag')}
        <h1 class="sh__t">Votre première<br>séance est<br><em>offerte</em></h1>
        <p class="sh__lead">Sans engagement, chez vous, pour découvrir le coaching sportif et parler de vos objectifs</p>
        <ul class="sh__ticks">
          <li><i>${icon('check', 16)}</i>Offerte</li>
          <li><i>${icon('check', 16)}</i>Sans engagement</li>
          <li><i>${icon('check', 16)}</i>À domicile, avec le matériel</li>
        </ul>
        <div class="sh__direct">
          <div>
            <p class="label">Vous préférez appeler ?</p>
            <a class="sh__tel" href="${site.phoneHref}">${icon('phone', 26)}<b class="num">${site.phone}</b></a>
            <p class="sh__zone">${icon('pin', 20)}${site.zone}</p>
          </div>
          <div class="bib" aria-hidden="true">
            <i></i><i></i><i></i><i></i>
            <p class="bib__top">${mark()}Senior Move</p>
            <p class="bib__n num">01</p>
            <p class="bib__b">Première séance offerte</p>
          </div>
        </div>
      </div>
      <div class="sh__form">
        <p class="label">Je réserve ma séance découverte</p>
        <p class="sh__form-p">Remplissez ce formulaire, votre coach vous rappelle rapidement pour échanger et prendre rendez vous</p>
        ${form({ id: 'form-seance', mode: 'seance', submit: 'Réserver ma séance offerte' })}
      </div>
    </div>
  </div>
</section>`;

const how = () => `
<section class="ss sec" id="etapes">
  <div class="wrap">
    <div class="shead">
      <div>
        ${tag('Comment ça marche')}
        <h2 class="h2" data-reveal>Trois étapes jusqu’à votre première séance</h2>
      </div>
      <p class="lead mute" data-reveal>Vous remplissez le formulaire, votre coach s’occupe du reste</p>
    </div>
    <ol class="ss__list">
      ${steps
        .map(
          (s, i) => `
      <li class="ss__step" data-reveal style="--i:${i}">
        <div class="ss__head"><span class="ss__n num" aria-hidden="true">${s.n}</span><h3 class="ss__t">${s.title}</h3></div>
        <figure class="ss__pic cut${i % 2 ? '-a' : ''}">${img(stepPics[i].img, { alt: stepPics[i].alt, sizes: '(max-width: 800px) 100vw, 32vw', pos: stepPics[i].pos })}</figure>
        <p class="ss__p">${br(s.text)}</p>
      </li>`,
        )
        .join('')}
    </ol>
  </div>
</section>`;

const board = () => `
<section class="sb night sec">
  <div class="wrap">
    <div class="sb__head">
      ${tag('Ce qui vous attend')}
      <h2 class="h2" data-reveal>Une séance pour faire connaissance</h2>
    </div>
    <ul class="sb__grid">
      <li data-reveal><p class="sb__k num">Offerte</p><p class="sb__p">La séance découverte ne vous coûte rien</p></li>
      <li data-reveal style="--i:1"><p class="sb__k num">Libre</p><p class="sb__p">Elle est sans engagement et vous permet de découvrir le coaching sportif</p></li>
      <li data-reveal style="--i:2"><p class="sb__k num">Chez vous</p><p class="sb__p">Votre coach se déplace à votre domicile avec l’équipement nécessaire</p></li>
      <li data-reveal style="--i:3"><p class="sb__k num">Pour vous</p><p class="sb__p">Vos besoins et vos objectifs guident la séance</p></li>
    </ul>
    <div class="sb__zone" data-reveal>
      <p class="sb__where">${icon('pin', 26)}<span>${site.zone}</span></p>
      <p class="sb__ask">Un doute sur votre commune ? <a class="link" href="${site.phoneHref}">Appelez le ${site.phone}</a></p>
    </div>
  </div>
</section>`;

const next = () => `
<section class="sn sec">
  <div class="wrap sn__in">
    <div class="sn__a" data-notch data-reveal>
      <div class="sn__a-in">
        ${tag('Et après ?')}
        <h2 class="sn__t">Si vous continuez, vos séances sont à moitié prix</h2>
        <p class="mute">Senior Move est agréé Services à la personne<br>Grâce à l’avance immédiate du crédit d’impôt, l’Urssaf règle directement la moitié de chaque séance, sous conditions d’éligibilité</p>
        <a class="link" href="/avance-immediate">Comprendre l’avance immédiate ${icon('arrow', 18)}</a>
      </div>
    </div>
    <a class="sn__b" href="/#offres" data-reveal style="--i:1">
      <p class="label">${best.title}, ${best.sessions}</p>
      <p class="sn__price"><b class="num" data-count="${best.price}">${best.price}</b><span><i>€</i>la séance</span></p>
      <p class="sn__was">au lieu de ${best.full} € grâce à l’avance immédiate</p>
      <span class="sn__go">Voir toutes les offres <i>${icon('up', 20)}</i></span>
    </a>
  </div>
</section>`;

const end = () => `
<section class="cta">
  <div class="wrap cta__in">
    <div class="cta__lanes" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
    <h2 class="cta__t" data-reveal>À vos marques, prêts, réservez</h2>
    <p class="cta__p" data-reveal>Votre coach vous rappelle rapidement pour fixer votre premier rendez vous</p>
    <div class="cta__act" data-reveal>
      ${btn('Réserver ma séance offerte', '#reserver', { variant: 'track' })}
      <a class="cta__tel" href="${site.phoneHref}">${icon('phone', 22)} ${site.phone}</a>
    </div>
  </div>
</section>`;

export const pages = () => [
  {
    path: '/seance-decouverte',
    theme: 'paper',
    title: 'Séance découverte offerte et sans engagement, Senior Move à Dieppe et Rouen',
    description:
      'Réservez votre séance découverte de coaching sportif à domicile : elle est offerte et sans engagement, votre coach vous rappelle rapidement et se déplace chez vous avec le matériel, à Dieppe, Rouen et leurs alentours',
    css: ['seance'],
    js: ['seance'],
    body: [hero(), how(), board(), next(), end()].join('\n'),
  },
];
