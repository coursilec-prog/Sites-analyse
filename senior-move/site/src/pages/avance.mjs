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

/* Anneau partagé en deux : la moitié de l'Urssaf à gauche, la vôtre à droite */
const ring = (cls = '') => `
<svg class="halo ${cls}" viewBox="0 0 120 120" aria-hidden="true">
  <circle class="halo__bg" cx="60" cy="60" r="50"/>
  <circle class="halo__u" cx="60" cy="60" r="50" pathLength="100" transform="matrix(-1 0 0 1 120 0) rotate(-90 60 60)"/>
  <circle class="halo__y" cx="60" cy="60" r="50" pathLength="100" transform="rotate(-90 60 60)"/>
</svg>`;

const hero = () => `
<section class="phead phead--img avh">
  <div class="phead__card avh__card">
    <div class="phead__media avh__media">${img('geste', { alt: 'Le coach guide le geste d’un senior pendant un exercice pour les épaules', sizes: '100vw', lazy: false, pos: '66% 22%' })}</div>
    <div class="phead__in wrap avh__in">
      <div class="avh__copy">
        ${tag('L’avance immédiate du crédit d’impôt')}
        <h1 class="phead__t avh__t"><span>Le coaching</span> <span>sportif</span> <span class="avh__half">à moitié prix</span></h1>
        <p class="phead__lead">Senior Move est agréé Services à la personne<br>L’Urssaf règle directement la moitié de chaque séance à domicile</p>
        <div class="avh__cta">
          ${btn('Calculer mon tarif', '#simulateur', { variant: 'light', ic: 'arrow' })}
          <a class="avh__more" href="#etapes">Voir les 5 étapes ${icon('arrow', 20)}</a>
        </div>
      </div>
      <aside class="tkt" aria-label="Exemple avec le ${ex.title}">
        <div class="tkt__h">
          <p><span class="label">Exemple</span><b>${ex.title}</b></p>
          ${ring('halo--sm')}
        </div>
        <dl>
          <div class="tkt__r"><dt>${ex.kind}, ${ex.sessions}</dt><dd>${ex.total} €</dd></div>
          <div class="tkt__r"><dt>Réglé par l’Urssaf</dt><dd>${ex.urssaf} €</dd></div>
          <div class="tkt__r tkt__r--you"><dt>Vous réglez</dt><dd>${ex.you} €</dd></div>
        </dl>
      </aside>
    </div>
  </div>
</section>`;

const why = () => `
<section class="why sec" id="principe">
  <div class="wrap">
    <div class="shead">
      <div>
        ${tag('Le principe')}
        <h2 class="h2" data-reveal>L’Urssaf règle une moitié<br>Vous réglez l’autre</h2>
      </div>
      <p class="lead mute" data-reveal>Grâce au dispositif Avance immédiate, mis en place par l’Urssaf et la Direction générale des Finances publiques, vous profitez tout de suite de votre avantage fiscal : 50 % de réduction sur le montant de vos séances de coaching</p>
    </div>
    <div class="split" data-reveal>
      <div class="split__h split__h--a">
        <p class="split__v num"><span class="sr">50 %</span><span aria-hidden="true"><b data-count="50">50</b><small>%</small></span></p>
        <div><p class="split__k">Réglés par l’Urssaf</p><p class="split__t">L’Urssaf prend directement en charge cette moitié</p></div>
      </div>
      <div class="split__h split__h--b">
        <p class="split__v num"><span class="sr">50 %</span><span aria-hidden="true"><b data-count="50">50</b><small>%</small></span></p>
        <div><p class="split__k">Réglés par vous</p><p class="split__t">Senior Move applique automatiquement la réduction sur vos factures</p></div>
      </div>
      <p class="split__seam" aria-hidden="true">Moitié / Moitié</p>
    </div>
    <ul class="trust">
      <li data-reveal>
        <span class="trust__logo">${img('sap', { alt: 'Logo Services à la personne' })}</span>
        <p><b>Agréé Services à la personne</b><span>Numéro ${site.sap}</span></p>
      </li>
      <li data-reveal style="--i:1">
        <span class="trust__logo">${img('urssaf', { alt: 'Logo de l’Urssaf' })}</span>
        <p><b>Un dispositif de l’Urssaf</b><span>Elle règle directement la moitié de vos séances</span></p>
      </li>
      <li data-reveal style="--i:2">
        <span class="trust__logo">${img('impots', { alt: 'Logo de la Direction générale des Finances publiques' })}</span>
        <p><b>Et des Finances publiques</b><span>C’est votre crédit d’impôt de 50 %, sans attendre</span></p>
      </li>
    </ul>
  </div>
</section>`;

const digits = (key, value) => `<span class="roll" data-roll="${key}">${value}</span>`;

const sim = () => `
<section class="sim" id="simulateur">
  <div class="sim__card night">
    <div class="wrap" data-sim>
      <div class="shead sim__head">
        <div>
          ${tag('Le simulateur')}
          <h2 class="h2" data-reveal>Faites le calcul</h2>
        </div>
        <p class="lead mute" data-reveal>Choisissez une offre et regardez ce qui reste vraiment à votre charge</p>
      </div>
      <fieldset class="pick" data-reveal>
        <legend class="sr">Choisissez une offre</legend>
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
          <p class="sb__v num"><span class="sr" data-sim-sr="urssaf">${ex.urssaf} €</span><span aria-hidden="true">${digits('urssaf', ex.urssaf)}<small>€</small></span></p>
          <p class="sb__d">La moitié, prise en charge directement</p>
        </div>
        <div class="sb__ring">
          ${ring()}
          <p class="sb__c">
            <span class="sb__ck" data-sim-kind>${ex.kind}</span>
            <span class="sb__cv num"><span class="sr" data-sim-sr="total">${ex.total} €</span><span aria-hidden="true">${digits('total', ex.total)}<small>€</small></span></span>
            <span class="sb__cs" data-sim-sessions>${ex.sessions}</span>
          </p>
        </div>
        <div class="sb__part sb__part--y">
          <p class="sb__k">Vous réglez</p>
          <p class="sb__v num"><span class="sr" data-sim-sr="you">${ex.you} €</span><span aria-hidden="true">${digits('you', ex.you)}<small>€</small></span></p>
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
    <circle class="chrono__p" cx="60" cy="74" r="50" pathLength="100" transform="rotate(-90 60 74)"/>
    <path class="chrono__hand" d="M60 74V36"/>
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
        <h2 class="h2" data-reveal>5 étapes, du départ<br>à l’arrivée</h2>
      </div>
      <p class="lead mute" data-reveal>Une fois votre compte activé, le paiement de vos séances se fait en quelques clics</p>
    </div>
    <div class="lap" data-lap data-scrub data-scrub-start="0.6" data-scrub-end="0.6">
      <div class="lap__lane" aria-hidden="true">
        <i class="lap__fill"></i>
        <i class="lap__dash"></i>
        <i class="lap__end"></i>
        <span class="lap__ball">${mark()}</span>
      </div>
      <ol class="lap__list">
        ${laps
          .map(
            (s, i) => `
        <li class="stp${s.chrono ? ' stp--chrono' : ''}">
          <span class="stp__n num" aria-hidden="true">${i + 1}</span>
          <div class="stp__side" aria-hidden="true">
            ${s.chrono ? chrono() : `<p class="stp__w">${s.word}</p>`}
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
      <h2 class="h2" data-reveal>Qui peut<br>en profiter ?</h2>
      <p class="lead mute" data-reveal>Pour profiter de l’avance immédiate du crédit d’impôt, vous devez remplir ces ${conditions.length} conditions</p>
      <div class="elig__photo" data-reveal="zoom">
        <figure class="cut">${img('etirement', { alt: 'Un senior souriant étire son bras avant sa séance', sizes: '(max-width: 900px) 100vw, 38vw', pos: '50% 30%' })}</figure>
      </div>
    </div>
    <div class="chk" data-chk data-reveal>
      <div class="chk__top">
        <p class="label">Faites le point, cochez chaque ligne</p>
        <p class="chk__n num" aria-hidden="true"><b data-chk-n>0</b><span>/</span>${conditions.length}</p>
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
      <h2 class="h2" data-reveal>Senior Move<br>s’occupe de tout</h2>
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
    <div class="phone" data-reveal="zoom">
      <div class="phone__scr">
        <div class="phone__top">
          <span class="phone__logo">${img('urssaf', { alt: 'Urssaf' })}</span>
          <h3 class="phone__t">Votre espace personnel vous permet de</h3>
        </div>
        <ul class="phone__list">
          <li><span class="phone__i phone__i--on">${icon('check', 24)}</span><p>Valider les demandes de paiement envoyées par Senior Move</p></li>
          <li><span class="phone__i">${ico('list')}</span><p>Suivre l’historique de vos paiements auprès de tous vos prestataires</p></li>
          <li><span class="phone__i">${ico('doc')}</span><p>Accéder à un récapitulatif annuel de vos dépenses</p></li>
          <li><span class="phone__i">${ico('gauge')}</span><p>Suivre en temps réel l’utilisation de votre crédit d’impôt</p></li>
        </ul>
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
        <h2 class="h2" data-reveal>Les avantages de<br>l’avance immédiate</h2>
      </div>
      <p class="lead mute" data-reveal>Profitez du coaching sportif Senior Move à domicile tout en réduisant vos impôts</p>
    </div>
    <ul class="bibs">
      <li class="bibs__pic" data-reveal="zoom">
        <figure class="cut-a">${img('pause', { alt: 'Un senior se désaltère après sa séance', sizes: '(max-width: 700px) 100vw, (max-width: 1100px) 50vw, 25vw', pos: '70% 40%' })}</figure>
      </li>
      ${[
        'Des démarches simplifiées pour profiter de votre crédit d’impôt',
        'Des prix attractifs dès votre première séance',
        'Le paiement de vos séances en quelques clics',
      ]
        .map(
          (t, i) => `
      <li class="bib" data-reveal style="--i:${i + 1}">
        <p class="bib__top">${mark()}<span class="label">Avantage</span></p>
        <p class="bib__n num" aria-hidden="true">${i + 1}</p>
        <p class="bib__t">${t}</p>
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
      <h2 class="h2" data-reveal>Vos questions,<br>nos réponses</h2>
      <p class="lead mute" data-reveal>En cas de question, contactez nous</p>
      <div class="qa__act" data-reveal>
        ${btn('Posez nous vos questions', '/contact')}
        <a class="qa__tel" href="${site.phoneHref}">${icon('phone', 22)}<span>${site.phone}</span></a>
      </div>
    </div>
    <div class="qa__list" data-reveal>${faq(questions)}</div>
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
    body: [hero(), why(), sim(), run(), elig(), space(), perks(), qa(), ctaBand()].join('\n'),
  },
];
