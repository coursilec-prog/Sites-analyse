// Avance immédiate du crédit d'impôt
// Tout le contenu vient de la page actuelle seniormove.fr/avance-immediate et de site.mjs
import { site, offers } from '../site.mjs';
import { img, icon, mark, btn, tag, faq, ctaBand } from '../lib.mjs';

const URSSAF = 'https://www.particulier.urssaf.fr';

/* Icônes propres à la page, dans le même trait que celles de lib.mjs */
const ICO = {
  list: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>',
  doc: '<path d="M7 3h7l4 4v14H7Z"/><path d="M14 3v4h4M10 12h5M10 16h5"/>',
  gauge: '<path d="M4 17a8 8 0 1 1 16 0"/><path d="m12 17 4-6"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/>',
  ext: '<path d="M14 5h5v5M19 5l-8 8M11 6H6a1 1 0 0 0-1 1v11a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-5"/>',
};
const ico = (name, size = 24) =>
  `<svg class="i" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICO[name]}</svg>`;

/* Image avec parallaxe du moteur commun (dans un cadre à overflow: hidden) */
const drift = (html, k) => html.replace('<img', `<img data-parallax="${k}"`);

/* Montants du simulateur : uniquement les tarifs de site.mjs */
const rows = offers.map((o) => {
  const total = o.packFull ?? o.full;
  const you = o.pack ?? o.price;
  return {
    id: o.id,
    title: o.title,
    sessions: o.sessions,
    total,
    you,
    urssaf: total - you,
    kind: o.pack ? 'Prix du pack' : 'Prix de la séance',
    line: `Soit ${o.price} € la séance au lieu de ${o.full} €`,
  };
});
const ex = rows.find((r) => r.id === 'progression');
const say = (r) => `${r.title}, ${r.sessions} : ${r.kind.toLowerCase()} ${r.total} €, l’Urssaf règle ${r.urssaf} €, vous réglez ${r.you} €`;

/* Anneau partagé en deux : la moitié de l'Urssaf à gauche, la vôtre à droite
   Chaque demi arc tourne derrière un cache : on n'anime que transform */
const ring = () => `
<svg class="halo" viewBox="0 0 120 120" aria-hidden="true">
  <defs>
    <clipPath id="halo-l"><rect x="-10" y="-10" width="69.2" height="140"/></clipPath>
    <clipPath id="halo-r"><rect x="60.8" y="-10" width="69.2" height="140"/></clipPath>
  </defs>
  <circle class="halo__bg" cx="60" cy="60" r="50"/>
  <g clip-path="url(#halo-l)"><path class="halo__u" d="M60 10A50 50 0 0 0 60 110"/></g>
  <g clip-path="url(#halo-r)"><path class="halo__y" d="M60 10A50 50 0 0 1 60 110"/></g>
</svg>`;

const hero = () => `
<section class="phead phead--img avh">
  <div class="phead__card avh__card">
    <div class="phead__media avh__media">${drift(img('geste', { alt: 'Le coach guide le geste d’un senior pendant un exercice pour les épaules', sizes: '100vw', lazy: false, pos: '66% 22%' }), '0.07')}</div>
    <div class="phead__in wrap avh__in">
      <div class="avh__copy">
        ${tag('L’avance immédiate du crédit d’impôt', 'avh__tag')}
        <h1 class="phead__t avh__t" data-split>Le coaching sportif<br><span class="avh__half">à moitié prix</span></h1>
        <p class="phead__lead avh__lead"><span class="avh__sap">Senior Move est agréé Services à la personne<br></span>L’Urssaf règle directement la moitié de chaque séance à domicile</p>
        <div class="avh__cta">
          ${btn('Calculer mon tarif', '#simulateur', { variant: 'light', ic: 'arrow' })}
          <a class="avh__more" href="#etapes">Voir les 5 étapes ${icon('arrow', 20)}</a>
        </div>
      </div>
      <aside class="tkt" aria-label="Exemple avec le ${ex.title}">
        <p class="tkt__h"><span class="label">Exemple</span><b>${ex.title}</b></p>
        <dl class="tkt__dl">
          <div class="tkt__full"><dt>${ex.kind}, ${ex.sessions}</dt><dd>${ex.total} €</dd></div>
          <div class="tkt__half tkt__half--u"><dt>L’Urssaf règle</dt><dd>${ex.urssaf} €</dd></div>
          <div class="tkt__half tkt__half--y"><dt>Vous réglez</dt><dd>${ex.you} €</dd></div>
        </dl>
      </aside>
    </div>
  </div>
</section>`;

/* Montant en tambours de chiffres : le texte reste lisible sans JS */
const amt = (key, value) =>
  `<span class="sr" data-sim-sr="${key}">${value} €</span><span class="amt" aria-hidden="true"><span class="roll" data-roll="${key}">${value}</span><span class="amt__e"><small>€</small></span></span>`;

const sim = () => `
<section class="sim" id="simulateur">
  <div class="sim__card night">
    <div class="wrap" data-sim>
      <div class="shead sim__head">
        <div>
          ${tag('Le simulateur')}
          <h2 class="h2" data-split>L’Urssaf règle une moitié<br>Vous réglez l’autre</h2>
        </div>
        <p class="lead mute" data-reveal>Choisissez une offre et regardez ce qui reste vraiment à votre charge</p>
      </div>
      <fieldset class="pick" data-reveal>
        <legend class="sr">Choisissez une offre</legend>
        <span class="pick__thumb" aria-hidden="true"></span>
        ${rows
          .map(
            (r) => `
        <label class="pick__o">
          <input type="radio" name="offre" value="${r.id}" data-total="${r.total}" data-urssaf="${r.urssaf}" data-you="${r.you}" data-kind="${r.kind}" data-sessions="${r.sessions}" data-line="${r.line}" data-say="${say(r)}"${r.id === ex.id ? ' checked' : ''}>
          <span class="pick__b"><span class="pick__dot" aria-hidden="true"></span><span class="pick__t">${r.title}</span><span class="pick__s">${r.sessions}</span></span>
        </label>`,
          )
          .join('')}
      </fieldset>
      <div class="sb" data-reveal>
        <div class="sb__part sb__part--u">
          <p class="sb__k">L’Urssaf règle</p>
          <p class="sb__v num">${amt('urssaf', ex.urssaf)}</p>
          <p class="sb__d">La moitié, prise en charge directement</p>
        </div>
        <div class="sb__ring">
          ${ring()}
          <p class="sb__c">
            <span class="sb__ck" data-sim-kind>${ex.kind}</span>
            <span class="sb__cv num">${amt('total', ex.total)}</span>
            <span class="sb__cs" data-sim-sessions>${ex.sessions}</span>
          </p>
        </div>
        <div class="sb__part sb__part--y">
          <p class="sb__k">Vous réglez</p>
          <p class="sb__v num">${amt('you', ex.you)}</p>
          <p class="sb__d" data-sim-line>${ex.line}</p>
        </div>
      </div>
      <p class="sr" role="status" aria-live="polite" data-sim-say></p>
      <div class="sim__foot" data-reveal>
        <ul class="sim__ok">
          <li>${icon('check', 20)}Un service gratuit et facultatif</li>
          <li>${icon('check', 20)}Des séances à domicile, en individuel ou en famille</li>
          <li>${icon('check', 20)}Une réduction appliquée automatiquement sur vos factures</li>
        </ul>
        ${btn('Réserver ma séance offerte', '/seance-decouverte', { variant: 'track' })}
      </div>
    </div>
  </div>
</section>`;

/* Le principe, en une phrase, et les trois organismes qui le garantissent */
const seals = [
  { img: 'sap', alt: 'Logo Services à la personne', k: 'Agréé Services à la personne', t: `Numéro ${site.sap}` },
  { img: 'urssaf', alt: 'Logo de l’Urssaf', k: 'Un dispositif de l’Urssaf', t: 'Elle règle directement la moitié de vos séances' },
  { img: 'impots', alt: 'Logo de la Direction générale des Finances publiques', k: 'Et des Finances publiques', t: 'C’est votre crédit d’impôt de 50 %, sans attendre' },
];

const seal = () => `
<section class="seal" id="principe">
  <div class="wrap seal__in">
    <div class="seal__say">
      <p class="seal__big num" data-reveal><span class="sr">50 %</span><span aria-hidden="true"><b data-count="50" data-dur="1100">50</b><small>%</small></span></p>
      <p class="lead seal__p" data-reveal>Grâce au dispositif Avance immédiate, mis en place par l’Urssaf et la Direction générale des Finances publiques, vous profitez tout de suite de votre avantage fiscal : 50 % de réduction sur le montant de vos séances de coaching</p>
    </div>
    <ul class="seal__list">
      ${seals
        .map(
          (s, i) => `
      <li class="stamp" data-reveal style="--i:${i * 2}">
        <span class="stamp__logo">${img(s.img, { alt: s.alt })}</span>
        <p><b>${s.k}</b><span>${s.t}</span></p>
      </li>`,
        )
        .join('')}
    </ul>
  </div>
</section>`;

/* Les 5 étapes du schéma officiel de l'Urssaf, recomposées en parcours */
const laps = [
  {
    word: 'Départ',
    k: 'Inscription',
    t: 'Senior Move vous inscrit',
    p: 'Senior Move vous inscrit au service<br>Vous recevez un <b>mail pour activer votre compte</b> en ligne',
  },
  {
    word: 'Chaque mois',
    k: 'Demande de paiement',
    t: 'La réduction est déjà déduite',
    p: 'Senior Move émet une demande de paiement pour les séances réalisées<br><b>L’avance immédiate est automatiquement déduite</b>',
  },
  {
    word: 'Mail ou SMS',
    k: 'Notification',
    t: 'L’Urssaf vous prévient',
    p: 'L’Urssaf vous envoie une <b>notification par mail ou SMS</b> pour vous informer de la demande de paiement',
  },
  {
    chrono: true,
    k: 'Validation',
    t: 'Vous validez en ligne',
    p: 'Vous avez <b>48 h pour vérifier et valider</b> la demande en ligne<br>Au delà, elle est automatiquement validée<br><b>2 jours après validation</b>, l’Urssaf prélève le montant sur votre compte bancaire',
  },
  {
    word: 'Arrivée',
    flag: true,
    k: 'Paiement',
    t: 'L’Urssaf règle Senior Move',
    p: 'L’Urssaf verse la totalité de la prestation à Senior Move<br>Votre <b>déclaration de revenus est déjà remplie</b>, vérifiez simplement l’exactitude des informations',
  },
];

const chrono = () => `
<div class="chrono">
  <svg viewBox="0 0 120 134" aria-hidden="true">
    <path class="chrono__top" d="M50 4h20M60 4v12M96 26l8-8"/>
    <circle class="chrono__bg" cx="60" cy="74" r="50"/>
    <circle class="chrono__on" cx="60" cy="74" r="50"/>
    <path class="chrono__tick" d="M60 30v7M104 74h-7M60 118v-7M16 74h7"/>
    <path class="chrono__hand" d="M60 74V40"/>
    <circle class="chrono__pin" cx="60" cy="74" r="5"/>
  </svg>
  <p class="chrono__v num">48<small>h</small></p>
</div>`;

const run = () => `
<section class="run sec" id="etapes">
  <div class="wrap">
    <div class="shead">
      <div>
        ${tag('Le parcours')}
        <h2 class="h2" data-split>5 étapes, du départ<br>à l’arrivée</h2>
      </div>
      <p class="lead mute" data-reveal>Une fois votre compte activé, le paiement de vos séances se fait en quelques clics</p>
    </div>
    <div class="lap" data-lap data-scrub data-scrub-start="0.6" data-scrub-end="0.6">
      <div class="lap__lane" aria-hidden="true">
        <i class="lap__fill"></i>
        <i class="lap__dash"></i>
        <i class="lap__end"></i>
      </div>
      <div class="lap__run" aria-hidden="true"><span class="lap__ball">${mark()}</span></div>
      <ol class="lap__list">
        ${laps
          .map(
            (s, i) => `
        <li class="stp${s.chrono ? ' stp--chrono' : ''}">
          <span class="stp__n num" aria-hidden="true">${i + 1}</span>
          <div class="stp__side" aria-hidden="true">
            ${s.chrono ? chrono() : `<p class="stp__w" data-w="${s.word}">${s.word}</p>`}
            ${s.flag ? '<i class="stp__flag"></i>' : ''}
          </div>
          <article class="stp__card" data-reveal>
            <p class="label stp__k"><span>Étape ${i + 1}</span> / ${s.k}</p>
            <h3 class="stp__t">${s.t}</h3>
            <p class="stp__p">${s.p}</p>
          </article>
        </li>`,
          )
          .join('')}
      </ol>
    </div>
  </div>
</section>`;

const conditions = [
  { t: 'Résider en France' },
  { t: 'Avoir déjà effectué une déclaration de revenus' },
  { t: 'Être à jour de vos obligations fiscales et sociales', d: 'Impôt sur le revenu et cotisations' },
  { t: 'Ne pas recevoir d’aide financière d’un tiers', d: 'Comme l’APA, la PCH ou des chèques CESU préfinancés' },
];

const elig = () => `
<section class="elig sec" id="conditions">
  <div class="wrap elig__in">
    <div class="elig__head">
      ${tag('Pour qui')}
      <h2 class="h2" data-split>Qui peut<br>en profiter ?</h2>
      <p class="lead mute" data-reveal>Pour profiter de l’avance immédiate du crédit d’impôt, vous devez remplir ces ${conditions.length} conditions</p>
      <div class="elig__photo" data-reveal="wipe">
        <div class="media"><figure class="cut">${drift(img('etirement', { alt: 'Un senior souriant étire son bras avant sa séance', sizes: '(max-width: 900px) 100vw, 38vw', pos: '50% 30%' }), '0.08')}</figure></div>
      </div>
    </div>
    <div class="chk" data-chk data-reveal>
      <div class="chk__top">
        <p class="label">Faites le point, cochez chaque ligne</p>
        <p class="chk__n num" aria-hidden="true"><span class="chk__d"><span class="chk__ds" data-chk-n>${conditions.map((_, i) => `<i>${i}</i>`).join('')}<i>${conditions.length}</i></span></span><span class="chk__sl">/</span>${conditions.length}</p>
      </div>
      <div class="chk__bar" aria-hidden="true">${conditions.map(() => '<i></i>').join('')}</div>
      <ul class="chk__list">
        ${conditions
          .map(
            (c) => `
        <li><label class="chk__row">
          <input type="checkbox">
          <span class="chk__box" aria-hidden="true">${icon('check', 28)}</span>
          <span class="chk__txt"><b>${c.t}</b>${c.d ? `<span>${c.d}</span>` : ''}</span>
        </label></li>`,
          )
          .join('')}
      </ul>
      <div class="chk__out" role="status" aria-live="polite">
        <p class="chk__wait" data-chk-wait>Si vous êtes éligible et que vous acceptez ce service, Senior Move vous inscrit</p>
        <div class="chk__done" data-chk-done hidden>
          <i class="chk__flag" aria-hidden="true"></i>
          <p><b>Les ${conditions.length} conditions sont réunies</b><span>Si vous acceptez ce service, Senior Move vous inscrit</span></p>
          ${btn('Réserver ma séance offerte', '/seance-decouverte', { variant: 'dark', cls: 'btn--sm' })}
        </div>
      </div>
    </div>
  </div>
</section>`;

const space = () => `
<section class="space dark sec" id="espace">
  <div class="wrap space__in">
    <div class="space__body">
      ${tag('L’inscription')}
      <h2 class="h2" data-split>Senior Move<br>s’occupe de tout</h2>
      <ol class="join">
        <li data-reveal><span class="num" aria-hidden="true">1</span><p><b>Senior Move vous inscrit</b>Via une interface sécurisée de l’Urssaf</p></li>
        <li data-reveal style="--i:1"><span class="num" aria-hidden="true">2</span><p><b>L’Urssaf vérifie</b>En lien avec l’administration fiscale, qu’un numéro fiscal unique est bien associé à votre état civil et que vous avez déjà effectué une déclaration de revenus</p></li>
        <li data-reveal style="--i:2"><span class="num" aria-hidden="true">3</span><p><b>Vous activez votre compte</b>Vous recevez un mail de l’Urssaf qui vous invite à activer votre compte personnel</p></li>
      </ol>
      <div class="space__act" data-reveal>
        <a class="btn btn--light" href="${URSSAF}" target="_blank" rel="noopener"><span class="btn__label">Mon espace particulier Urssaf</span><span class="btn__dot">${ico('ext', 20)}</span></a>
        <p class="space__note">${ico('lock', 20)}Le site de l’Urssaf s’ouvre dans un nouvel onglet</p>
      </div>
    </div>
    <div class="space__phone" data-parallax="0.06">
      <div class="phone" data-reveal="zoom">
        <div class="phone__scr">
          <div class="phone__top">
            <span class="phone__logo">${img('urssaf', { alt: 'Urssaf' })}</span>
            <h3 class="phone__t">Votre espace personnel vous permet de</h3>
          </div>
          <ul class="phone__list">
            <li><span class="phone__i phone__i--on">${icon('check', 24)}<i class="phone__ping" data-loop></i></span><p>Valider les demandes de paiement envoyées par Senior Move</p></li>
            <li><span class="phone__i">${ico('list')}</span><p>Suivre l’historique de vos paiements auprès de tous vos prestataires</p></li>
            <li><span class="phone__i">${ico('doc')}</span><p>Accéder à un récapitulatif annuel de vos dépenses</p></li>
            <li><span class="phone__i">${ico('gauge')}</span><p>Suivre en temps réel l’utilisation de votre crédit d’impôt</p></li>
          </ul>
        </div>
      </div>
    </div>
  </div>
</section>`;

const perks = () => `
<section class="perks sec" id="avantages">
  <div class="wrap">
    <div class="shead">
      <div>
        ${tag('Les avantages')}
        <h2 class="h2" data-split>Les avantages de<br>l’avance immédiate</h2>
      </div>
      <p class="lead mute" data-reveal>Profitez du coaching sportif Senior Move à domicile tout en réduisant vos impôts</p>
    </div>
    <ul class="bibs">
      <li class="bibs__pic" data-reveal="wipe">
        <div class="media"><figure class="cut-a">${drift(img('pause', { alt: 'Un senior se désaltère après sa séance', sizes: '(max-width: 700px) 100vw, (max-width: 1100px) 50vw, 25vw', pos: '70% 40%' }), '0.06')}</figure></div>
      </li>
      ${[
        'Des démarches simplifiées pour profiter de votre crédit d’impôt',
        'Des prix attractifs dès votre première séance',
        'Le paiement de vos séances en quelques clics',
      ]
        .map(
          (t, i) => `
      <li class="bibs__it" data-reveal style="--i:${i + 1}">
        <div class="bib" data-tilt>
          <p class="bib__top">${mark()}<span class="label">Avantage</span></p>
          <p class="bib__n num" aria-hidden="true">${i + 1}</p>
          <p class="bib__t">${t}</p>
        </div>
      </li>`,
        )
        .join('')}
    </ul>
  </div>
</section>`;

const questions = [
  {
    q: 'Combien coûte le service Avance immédiate ?',
    a: '<p>Rien du tout : Avance immédiate est un service gratuit et facultatif</p><p>Il vous permet de profiter immédiatement de votre crédit d’impôt de 50 % lors du règlement de vos factures auprès de Senior Move</p>',
  },
  {
    q: 'Quelles séances sont concernées ?',
    a: `<p>Les séances de coaching sportif Senior Move qui ont lieu à domicile, en individuel ou en famille</p><p>Senior Move est agréé Services à la personne, sous le numéro ${site.sap}</p>`,
  },
  {
    q: 'Quel montant reste à ma charge ?',
    a: `<p>La moitié du montant de vos séances</p><p>Exemple avec le ${ex.title} à ${ex.total} € : vous ne réglez que ${ex.you} €, l’Urssaf prend directement en charge l’autre moitié</p><p>Senior Move applique automatiquement la réduction sur vos factures</p>`,
  },
  {
    q: 'Quelles aides ne sont pas compatibles ?',
    a: '<p>Pour profiter de l’avance immédiate, vous ne devez pas recevoir d’aide financière d’un tiers, comme l’APA, la PCH ou des chèques CESU préfinancés</p>',
  },
  {
    q: 'Comment se passe l’inscription ?',
    a: `<p>Senior Move vous inscrit via une interface sécurisée de l’Urssaf</p><p>L’Urssaf vérifie votre situation avec l’administration fiscale, puis vous envoie un mail pour activer votre compte sur <a href="${URSSAF}" target="_blank" rel="noopener">Mon espace particulier Urssaf</a></p>`,
  },
  {
    q: 'Quel délai pour valider une demande de paiement ?',
    a: '<p>Vous avez 48 h pour la vérifier et la valider en ligne</p><p>Au delà, la demande est automatiquement validée</p><p>2 jours après validation, l’Urssaf prélève le montant sur votre compte bancaire</p>',
  },
  {
    q: 'Et pour ma déclaration de revenus ?',
    a: '<p>Votre déclaration de revenus est déjà remplie</p><p>Il vous reste à vérifier l’exactitude des informations</p>',
  },
];

const qa = () => `
<section class="qa sec" id="questions">
  <div class="wrap qa__in">
    <div class="qa__head">
      ${tag('Questions fréquentes')}
      <h2 class="h2" data-split>Vos questions,<br>nos réponses</h2>
      <p class="lead mute" data-reveal>En cas de question, contactez nous</p>
      <div class="qa__act" data-reveal>
        ${btn('Posez nous vos questions', '/contact')}
        <a class="qa__tel" href="${site.phoneHref}">${icon('phone', 22)}<span>${site.phone}</span></a>
      </div>
    </div>
    <div class="qa__list" data-reveal data-qa>${faq(questions).replace('<details>', '<details open>')}</div>
  </div>
</section>`;

export const pages = () => [
  {
    path: '/avance-immediate',
    title: 'Avance immédiate du crédit d’impôt : le coaching sportif à moitié prix avec Senior Move',
    description:
      'Senior Move est agréé Services à la personne : grâce à l’avance immédiate du crédit d’impôt, l’Urssaf règle directement la moitié de vos séances de coaching sportif à domicile',
    css: ['avance'],
    js: ['avance'],
    body: [hero(), sim(), seal(), run(), elig(), space(), perks(), qa(), ctaBand()].join('\n'),
  },
];
