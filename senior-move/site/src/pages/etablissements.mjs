// Établissements : offre de séances collectives (sur devis, à construire avec chaque structure)
// Règle de vérité : aucun tarif, aucune durée, aucune taille de groupe, aucun témoignage
// Idée directrice : le relais. L'offre se lit en une minute, le témoin passe de l'échange au devis puis à la séance
import { site } from '../site.mjs';
import { img, icon, mark, btn, tag, marquee, form, pulse, stadium } from '../lib.mjs';

const kinds = [
  {
    t: 'Résidences seniors',
    p: 'Une activité physique proposée à vos résidents sur leur lieu de vie, sans qu’ils aient à se déplacer',
    img: 'groupe-1',
    alt: 'Deux participantes lèvent des haltères légers pendant une séance collective',
    pos: '62% 30%',
  },
  {
    t: 'EHPAD',
    p: 'Des exercices doux et progressifs, dans le respect du rythme de chacun',
    img: 'groupe-4',
    alt: 'Des seniors s’étirent sur des tapis pendant une séance collective',
    pos: '70% 30%',
  },
  {
    t: 'Résidences autonomie',
    p: 'Équilibre, souplesse et mobilité : des séances pensées pour rester autonome',
    img: 'groupe-3',
    alt: 'Un groupe de seniors travaille avec des bandes élastiques',
    pos: '50% 40%',
  },
  {
    t: 'Associations et clubs de retraités',
    p: 'Une séance collective à proposer à vos adhérents, dans vos locaux',
    img: 'groupe-2',
    alt: 'Des participantes concentrées pendant un exercice avec haltères',
    pos: '70% 30%',
  },
];

const contents = [
  { t: 'Renforcement musculaire doux', p: 'Des mouvements simples pour entretenir la force utile aux gestes du quotidien' },
  { t: 'Équilibre et prévention des chutes', p: 'Des exercices d’équilibre guidés pas à pas, en toute sécurité' },
  { t: 'Souplesse et mobilité', p: 'Des étirements et un travail de mobilité, sans jamais forcer' },
  { t: 'Poids du corps ou petit matériel', p: 'Votre coach se déplace avec le matériel nécessaire à la séance' },
];

const setup = [
  { n: '1', t: 'Premier échange', p: 'Vous nous présentez votre établissement, votre public et vos attentes, par téléphone ou par le formulaire' },
  { n: '2', t: 'Proposition sur mesure', p: 'Format, rythme et contenu des séances : tout se construit avec vous<br>Vous recevez un devis' },
  { n: '3', t: 'Séances dans vos murs', p: 'Votre coach se déplace dans votre établissement avec le matériel et anime les séances' },
];

// L'offre en cinq lignes, lisible dès le premier écran
const brief = [
  ['Tarif', 'Sur devis'],
  ['Format', 'À construire ensemble'],
  ['Lieu', 'Dans vos murs'],
  ['Matériel', 'Apporté par le coach'],
  ['Secteur', site.zone],
];

/** Image dans un cadre qui se dévoile (le cadre porte data-reveal="wipe"), avec un léger parallaxe */
const media = (name, opt, k = 0) => `<span class="media">${img(name, opt).replace('<img', k ? `<img data-parallax="${k}"` : '<img')}</span>`;

const stamp = () => `
<div class="stamp" aria-hidden="true" data-stamp>
  <div class="stamp__in" data-loop>
    <svg viewBox="0 0 120 120"><defs><path id="stamp-c" d="M60 60m-45 0a45 45 0 1 1 90 0a45 45 0 1 1-90 0"/></defs><text><textPath href="#stamp-c" textLength="278">SUR DEVIS  //  À CONSTRUIRE ENSEMBLE  //</textPath></text></svg>
  </div>
  ${mark()}
</div>`;

const hero = () => `
<section class="eh">
  <div class="eh__card">
    <div class="eh__lanes" aria-hidden="true"></div>
    <div class="eh__in wrap">
      <div class="eh__copy">
        ${tag('Établissements et associations', 'eh__tag')}
        <h1 class="eh__t" data-split>Faites bouger<br>vos résidents</h1>
        <p class="eh__lead" data-reveal style="--i:2">Senior Move anime des séances collectives d’activité physique dans votre établissement, à Dieppe, Rouen et leurs alentours</p>
        <div class="eh__cta" data-reveal style="--i:3">
          ${btn('Demander un devis', '#devis', { variant: 'light' })}
          <a class="eh__tel" href="${site.phoneHref}">${icon('phone', 20)}<span>${site.phone}</span></a>
        </div>
      </div>
      <div class="eh__pics">
        <figure class="eh__main cut" data-reveal="wipe" style="--i:1">${media('groupe-3', { alt: 'Séance collective : un groupe de seniors étire des bandes élastiques, bras levés', sizes: '(max-width: 900px) 100vw, 46vw', lazy: false, pos: '46% 40%' }, 0.05)}</figure>
        <div class="eh__small" data-parallax="-0.07"><figure class="cut" data-reveal="wipe" style="--i:5">${media('groupe-1', { alt: 'Deux participantes souriantes avec des haltères légers', sizes: '(max-width: 900px) 44vw, 20vw', lazy: false, pos: '66% 30%' })}</figure></div>
        ${stamp()}
      </div>
    </div>
    <div class="eh__foot wrap">
      <dl class="eh__brief">
        ${brief.map(([k, v], i) => `<div data-reveal style="--i:${4 + i}"><dt>${k}</dt><dd>${v}</dd></div>`).join('')}
      </dl>
    </div>
  </div>
</section>`;

const who = () => `
<section class="ew sec" id="pour-qui">
  <div class="wrap">
    <div class="shead">
      <div>
        ${tag('Pour qui')}
        <h2 class="h2" data-split>Partout où les seniors vivent et se retrouvent</h2>
      </div>
      <p class="lead mute" data-reveal>Direction, animation, bureau d’association : l’offre se construit avec vous, selon votre public et vos locaux</p>
    </div>
    <ol class="ew__list">
      ${kinds
        .map(
          (k, i) => `
      <li class="ew__row">
        <span class="ew__n num" aria-hidden="true">0${i + 1}</span>
        <h3 class="ew__t" data-reveal="left">${k.t}</h3>
        <p class="ew__p" data-reveal style="--i:1">${k.p}</p>
        <span class="ew__pic cut${i % 2 ? '-a' : ''}" data-reveal="wipe" style="--i:1">${media(k.img, { alt: k.alt, sizes: '(max-width: 800px) 40vw, 300px', pos: k.pos })}</span>
      </li>`,
        )
        .join('')}
    </ol>
    <div class="ew__more" data-notch data-reveal>
      <div>
        <p class="ew__more-t">Votre structure n’est pas dans la liste ?</p>
        <p class="mute">Présentez votre public et vos locaux, nous regardons ensemble ce qui est possible</p>
      </div>
      <div class="ew__more-act">
        <a class="ew__more-tel" href="${site.phoneHref}">${icon('phone', 22)}<b class="num">${site.phone}</b></a>
        ${btn('Demander un devis', '#devis', { cls: 'btn--sm' })}
      </div>
    </div>
  </div>
</section>`;

const session = () => `
<section class="es dark sec" id="seance">
  <div class="wrap">
    <div class="es__top">
      <div class="es__intro">
        ${tag('Dans une séance')}
        <h2 class="h2" data-split>Une activité physique douce et encadrée</h2>
        <p class="lead mute" data-reveal>Les séances sont animées par un coach sportif diplômé, spécialisé dans l’accompagnement des seniors</p>
        <div class="es__rules" data-reveal style="--i:1">
          <p class="label">Les principes</p>
          <ul>
            <li>${icon('check', 20)}Progressivité</li>
            <li>${icon('check', 20)}Respect du rythme de chacun</li>
            <li>${icon('check', 20)}Un contenu construit avec vous</li>
          </ul>
        </div>
      </div>
      <figure class="es__photo cut" data-reveal="wipe">
        ${media('groupe-4', { alt: 'Des seniors assis sur des tapis s’étirent vers leurs pieds pendant une séance collective', sizes: '(max-width: 900px) 100vw, 46vw', pos: '64% 40%' }, 0.05)}
        <figcaption class="glass">Chacun avance à son rythme</figcaption>
      </figure>
    </div>
    ${pulse('es__pulse')}
    <ol class="es__cards">
      ${contents
        .map(
          (c, i) => `
      <li data-reveal style="--i:${i}">
        <div class="es__card" data-tilt>
          <p class="es__n num" aria-hidden="true">0${i + 1}</p>
          <h3 class="es__t">${c.t}</h3>
          <p class="es__p">${c.p}</p>
        </div>
      </li>`,
        )
        .join('')}
    </ol>
  </div>
</section>`;

const pic = (name, pos) => `<span class="eb__pic" aria-hidden="true">${img(name, { alt: '', sizes: '200px', pos })}</span>`;

const benefits = () => `
<section class="eb sec" id="benefices">
  <div class="wrap">
    ${tag('Pour vos résidents')}
    <h2 class="eb__say" data-read data-scrub data-scrub-start="0.82" data-scrub-end="0.5">Des séances pour <b>entretenir sa force</b> ${pic('groupe-2', '72% 30%')}, <b>travailler son équilibre</b> ${pic('sante', '50% 22%')}, <b>garder souplesse et mobilité</b> ${pic('groupe-4', '70% 40%')} et <b>partager un moment en groupe</b> ${pic('groupe-3', '46% 46%')}</h2>
    <ul class="eb__cols">
      <li data-reveal>
        <h3 class="eb__k">Au quotidien</h3>
        <p>Des exercices tournés vers la force et l’énergie utiles aux gestes de tous les jours</p>
      </li>
      <li data-reveal style="--i:1">
        <h3 class="eb__k">En confiance</h3>
        <p>Un cadre sécurisant et une progression douce, pour que chacun participe à son rythme</p>
      </li>
      <li data-reveal style="--i:2">
        <h3 class="eb__k">Ensemble</h3>
        <p>Un rendez vous collectif dans votre établissement, qui donne envie de bouger</p>
      </li>
    </ul>
    <p class="eb__note" data-reveal><span class="tag__s" aria-hidden="true">//</span><span>Les séances d’activité physique ne remplacent pas un suivi médical</span></p>
  </div>
</section>`;

const steps3 = () => `
<section class="em sec" id="mise-en-place">
  <div class="wrap">
    <div class="em__head">
      ${tag('Mise en place')}
      <h2 class="h2" data-split>Trois temps pour démarrer</h2>
      <p class="lead mute" data-reveal>Pas de formule toute faite : chaque intervention se prépare avec vous</p>
    </div>
    <div class="em__track" data-scrub data-scrub-start="0.8" data-scrub-end="0.5">
      <div class="em__baton" aria-hidden="true"><i></i></div>
      <ol class="em__steps">
        ${setup
          .map(
            (s, i) => `
        <li class="em__step" style="--s:${(i / 3).toFixed(3)}">
          <div class="em__lane" aria-hidden="true"><span class="em__fill"></span><b class="num">${s.n}</b></div>
          <div class="em__b">
            <h3 class="em__t">${s.t}</h3>
            <p>${s.p}</p>
          </div>
        </li>`,
          )
          .join('')}
      </ol>
    </div>
    <div class="em__cta" data-reveal>
      ${btn('Demander un devis', '#devis')}
      <p class="mute">Tarif sur devis, selon votre projet</p>
    </div>
  </div>
</section>`;

const coach = () => `
<section class="ec" id="intervenant">
  <div class="wrap">
    <div class="ec__card night">
      <figure class="ec__photo" data-reveal="wipe">${media('coach', { alt: 'Alexandre Steineur, coach sportif Senior Move', sizes: '(max-width: 900px) 100vw, 36vw', pos: '50% 10%' })}</figure>
      <div class="ec__body">
        ${tag('Votre intervenant')}
        <h2 class="h2" data-split>Alexandre<br>Steineur</h2>
        <div class="ec__txt">
          <p data-reveal>Coach sportif diplômé depuis 2017, Alexandre s’est spécialisé dans l’accompagnement des seniors dès 50 ans</p>
          <p data-reveal>Pendant 8 ans, il a travaillé à Paris, en coaching à domicile, avec des clients aux profils variés, tant en âge qu’en niveau sportif<br>Il intervient aujourd’hui à Dieppe, Rouen et leurs alentours</p>
        </div>
        <ul class="ec__stats">
          <li data-reveal><b class="num">2017</b><span>Diplômé coach sportif</span></li>
          <li data-reveal style="--i:1"><b class="num"><span data-count="8">8</span> ans</b><span>De coaching à domicile à Paris</span></li>
          <li data-reveal style="--i:2"><b class="num"><span data-count="50">50</span> ans</b><span>Spécialiste des seniors dès 50 ans</span></li>
        </ul>
        <div data-reveal>${btn('Découvrir son parcours', '/#coach', { variant: 'light' })}</div>
      </div>
    </div>
  </div>
</section>`;

const quote = () => `
<section class="ed sec" id="devis">
  <div class="wrap ed__in">
    <div class="ed__info">
      ${tag('Demande de devis')}
      <h2 class="h2" data-split>Parlons de votre établissement</h2>
      <p class="lead mute" data-reveal>Chaque structure est différente : le format, le rythme et le tarif se définissent ensemble<br>Décrivez votre projet, votre coach vous rappelle rapidement</p>
      <div class="ed__direct" data-reveal>
        <p class="label mute">Vous préférez en parler de vive voix ?</p>
        <a class="ed__tel" href="${site.phoneHref}">${icon('phone', 30)}<b class="num">${site.phone}</b></a>
        <a class="ed__mail" href="mailto:${site.email}">${icon('mail', 22)}<span>${site.email}</span></a>
      </div>
      ${stadium('ed__stadium')}
    </div>
    <div class="ed__card" data-reveal>
      <div class="ed__card-head">
        <p class="label">Votre demande de devis</p>
        <p class="ed__card-p mute">Quelques lignes suffisent pour un premier échange</p>
      </div>
      ${form({ id: 'form-etablissement', mode: 'etablissement', submit: 'Demander un devis' })}
    </div>
  </div>
  <div class="wrap">
    <p class="ed__alt" data-reveal>Vous êtes un particulier ? <a class="link" href="/">Découvrir le coaching à domicile ${icon('arrow', 18)}</a></p>
  </div>
</section>`;

export const pages = () => [
  {
    path: '/etablissements',
    theme: 'paper',
    title: 'Séances collectives pour résidences seniors, EHPAD et associations, Senior Move à Dieppe et Rouen',
    description:
      'Résidences seniors, EHPAD, résidences autonomie, associations et clubs de retraités : Senior Move anime des séances collectives d’activité physique dans vos murs, à Dieppe, Rouen et leurs alentours, sur devis',
    css: ['etablissements'],
    js: ['etablissements'],
    body: [
      hero(),
      who(),
      session(),
      marquee(['Renforcement doux', 'Équilibre', 'Souplesse', 'Mobilité', 'Progressivité', 'À son rythme'], 'eb__marquee'),
      benefits(),
      steps3(),
      coach(),
      quote(),
    ].join('\n'),
  },
];
