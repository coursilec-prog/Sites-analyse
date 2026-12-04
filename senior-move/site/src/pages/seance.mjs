// Séance découverte : la page de conversion
// Idée directrice : le départ. Le formulaire est un dossard « 01 » qui se pose, trois voyants s'allument, puis on part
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
        <h1 class="sh__t" data-split>Votre première<br>séance est <br class="sh__br"><em>offerte</em></h1>
        <p class="sh__lead" data-reveal style="--i:1">Sans engagement, chez vous<span>, pour découvrir le coaching sportif et parler de vos objectifs</span></p>
        <div class="sh__direct" data-reveal style="--i:2">
          <div class="sh__coach">
            <span class="sh__face">${img('coach', { alt: 'Alexandre Steineur, coach sportif Senior Move', sizes: '80px', pos: '50% 8%' })}</span>
            <p><b>${site.coach}</b><span>Coach sportif diplômé depuis 2017</span></p>
          </div>
          <div class="sh__call">
            <p class="label">Vous préférez appeler ?</p>
            <a class="sh__tel" href="${site.phoneHref}">${icon('phone', 26)}<b class="num">${site.phone}</b></a>
            <p class="sh__zone">${icon('pin', 20)}${site.zone}</p>
          </div>
        </div>
      </div>
      <div class="sh__form" data-bib>
        <div class="bib__band" aria-hidden="true"><i></i>${mark()}<span>Senior Move</span><i></i></div>
        <div class="bib__head">
          <p class="bib__n num" aria-hidden="true">01</p>
          <div>
            <h2 class="bib__t">Je réserve ma séance découverte</h2>
            <p class="bib__p"><span>Remplissez ce formulaire, </span>votre coach vous rappelle rapidement<span> pour échanger et prendre rendez vous</span></p>
          </div>
        </div>
        <ol class="go" data-go aria-hidden="true">
          <li data-f="nom"><i>${icon('check', 14)}</i>Nom</li>
          <li data-f="tel"><i>${icon('check', 14)}</i>Téléphone</li>
          <li data-f="ville"><i>${icon('check', 14)}</i>Ville</li>
          <li class="go__end"><span>Partez</span></li>
        </ol>
        ${form({ id: 'form-seance', mode: 'seance', submit: 'Réserver ma séance offerte' })}
        <i class="bib__pin" aria-hidden="true"></i><i class="bib__pin" aria-hidden="true"></i>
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
        <h2 class="h2" data-split>Trois étapes jusqu’à votre première séance</h2>
      </div>
      <p class="lead mute" data-reveal>Vous remplissez le formulaire, votre coach s’occupe du reste</p>
    </div>
    <ol class="ss__list" data-scrub data-scrub-start="0.8" data-scrub-end="0.55">
      ${steps
        .map(
          (s, i) => `
      <li class="ss__step" style="--s:${(i / 3).toFixed(3)}">
        <div class="ss__lane" aria-hidden="true"><span class="ss__fill"></span><b class="num">${s.n}</b></div>
        <figure class="ss__pic" data-reveal="zoom" style="--i:${i}"><span class="media">${img(stepPics[i].img, { alt: stepPics[i].alt, sizes: '(max-width: 800px) 100vw, 32vw', pos: stepPics[i].pos })}</span></figure>
        <div class="ss__b">
          <h3 class="ss__t">${s.title}</h3>
          <p class="ss__p">${br(s.text)}</p>
        </div>
      </li>`,
        )
        .join('')}
    </ol>
  </div>
</section>`;

const board = () => `
<section class="sb night sec">
  <div class="wrap sb__in">
    <figure class="sb__pic cut" data-reveal="wipe">
      <span class="media">${img('duo', { alt: 'Le coach montre le geste, mains levées, à son client qui tient deux haltères légers', sizes: '(max-width: 900px) 100vw, 42vw', pos: '50% 30%' }).replace('<img', '<img data-parallax="0.05"')}</span>
      <figcaption class="glass">Offerte et sans engagement</figcaption>
    </figure>
    <div class="sb__body">
      ${tag('Ce qui vous attend')}
      <h2 class="h2" data-split>Une séance pour faire connaissance</h2>
      <ul class="sb__list">
        <li><p class="sb__k num" data-split>Offerte</p><p class="sb__p" data-reveal>La séance découverte ne vous coûte rien</p></li>
        <li><p class="sb__k num" data-split>Libre</p><p class="sb__p" data-reveal>Elle est sans engagement et vous permet de découvrir le coaching sportif</p></li>
        <li><p class="sb__k num" data-split>Chez vous</p><p class="sb__p" data-reveal>Votre coach se déplace à votre domicile avec l’équipement nécessaire</p></li>
        <li><p class="sb__k num" data-split>Pour vous</p><p class="sb__p" data-reveal>Vos besoins et vos objectifs guident la séance</p></li>
      </ul>
      <div class="sb__zone" data-reveal>
        <p class="sb__where">${icon('pin', 26)}<span>${site.zone}</span></p>
        <p class="sb__ask">Un doute sur votre commune ? <a class="link" href="${site.phoneHref}">Appelez le ${site.phone}</a></p>
      </div>
    </div>
  </div>
</section>`;

const next = () => `
<section class="sn sec">
  <div class="wrap sn__in">
    <div class="sn__a" data-notch data-reveal>
      <div class="sn__a-in">
        ${tag('Et après ?')}
        <h2 class="sn__t" data-split>Si vous continuez, vos séances sont à moitié prix</h2>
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
    <h2 class="cta__t" data-split>À vos marques, prêts, réservez</h2>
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
