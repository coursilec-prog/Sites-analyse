// Contact
// Idée directrice : les quatre couloirs. Quatre façons de joindre Senior Move, posées sur une piste, le numéro se compose
import { site, offers } from '../site.mjs';
import { img, icon, mark, tag, form, faq, ctaBand } from '../lib.mjs';

const [unit, pack5, pack10] = offers;

const questions = [
  {
    q: 'Combien coûte une séance ?',
    a: `<p>À l’unité, la séance est à ${unit.price} € au lieu de ${unit.full} € grâce à l’avance immédiate</p>
<p>${pack5.title}, ${pack5.sessions} : ${pack5.price} € la séance, soit ${pack5.pack} € au lieu de ${pack5.packFull} €</p>
<p>${pack10.title}, ${pack10.sessions} : ${pack10.price} € la séance, soit ${pack10.pack} € au lieu de ${pack10.packFull} €</p>
<p><a href="/#offres">Voir les offres</a></p>`,
  },
  {
    q: 'La séance découverte est vraiment offerte ?',
    a: `<p>Oui, elle est offerte et sans engagement<br>Elle vous permet de découvrir le coaching sportif</p>
<p><a href="/seance-decouverte">Réserver ma séance découverte</a></p>`,
  },
  {
    q: 'Où intervient Senior Move ?',
    a: `<p>À votre domicile, à Dieppe, Rouen et leurs alentours</p>
<p>Un doute sur votre commune ? <a href="${site.phoneHref}">Appelez le ${site.phone}</a></p>`,
  },
  {
    q: 'Quel matériel prévoir ?',
    a: `<p>Aucun<br>Votre coach se déplace chez vous avec l’équipement nécessaire</p>`,
  },
  {
    q: 'Comment profiter de la réduction de 50 % ?',
    a: `<p>Senior Move est agréé Services à la personne<br>Grâce à l’avance immédiate du crédit d’impôt, l’Urssaf règle directement la moitié de chaque séance à domicile, sous conditions d’éligibilité</p>
<p><a href="/avance-immediate">Comprendre l’avance immédiate</a></p>`,
  },
  {
    q: 'Vous représentez un établissement ou une association ?',
    a: `<p>Senior Move anime aussi des séances collectives dans vos murs, sur devis</p>
<p><a href="/etablissements">Découvrir l’offre établissements</a></p>`,
  },
];

const lane = ({ href = '', k, v, ic, ext = false }) => {
  const inner = `<span class="cl__b"><span class="cl__k">${k}</span><b class="cl__v">${v}</b></span><i class="cl__go">${icon(ic, 22)}</i>`;
  return href
    ? `<li><a class="cl__row" href="${href}"${ext ? ' target="_blank" rel="noopener"' : ''}>${inner}</a></li>`
    : `<li><div class="cl__row cl__row--plain">${inner}</div></li>`;
};

const hero = () => `
<section class="ch">
  <div class="wrap ch__in">
    <div class="ch__copy">
      ${tag('Contact', 'ch__tag')}
      <h1 class="ch__t" data-split>Une question ?<br>Votre coach<br>vous répond</h1>
      <p class="ch__lead">Poser vos questions, mieux comprendre l’avance immédiate, réserver votre séance ou en savoir plus sur les offres : on vous recontacte rapidement</p>
      <ul class="cl">
        <li>
          <a class="cl__row cl__row--tel" href="${site.phoneHref}">
            <span class="cl__b"><span class="cl__k">Téléphone</span><b class="cl__tel num" data-split>${site.phone}</b></span>
            <i class="cl__go">${icon('phone', 26)}</i>
          </a>
        </li>
        ${lane({ href: `mailto:${site.email}`, k: 'Mail', v: site.email, ic: 'mail' })}
        ${lane({ href: site.instagram, k: 'Instagram', v: 'Suivre Senior Move', ic: 'insta', ext: true })}
        ${lane({ k: 'Secteur', v: site.zone, ic: 'pin' })}
      </ul>
    </div>
    <div class="ch__card dark">
      ${mark('ch__mark')}
      <div class="ch__card-head">
        <p class="label">Écrire à Senior Move</p>
        <h2 class="ch__card-t">Votre message</h2>
      </div>
      ${form({ id: 'form-contact', mode: 'contact', submit: 'Envoyer mon message', dark: true })}
    </div>
  </div>
</section>`;

const questionsBlock = () => `
<section class="cf sec" id="questions">
  <div class="wrap cf__in">
    <div class="cf__head">
      ${tag('Questions fréquentes')}
      <h2 class="h2" data-split>Les réponses avant d’appeler</h2>
      <figure class="cf__pic cut" data-reveal="wipe"><span class="media">${img('pause', { alt: 'Un senior boit de l’eau, assis après son effort', sizes: '(max-width: 900px) 100vw, 34vw', pos: '70% 40%' }).replace('<img', '<img data-parallax="0.05"')}</span></figure>
    </div>
    <div class="cf__list" data-reveal>
      ${faq(questions).replace('<details>', '<details open>')}
      <p class="cf__more">Une autre question ? <a class="link" href="${site.phoneHref}">Appelez le ${site.phone} ${icon('arrow', 18)}</a></p>
    </div>
  </div>
</section>`;

export const pages = () => [
  {
    path: '/contact',
    theme: 'plain',
    title: 'Contact, Senior Move, coaching sportif à domicile à Dieppe et Rouen',
    description:
      'Posez vos questions à Senior Move, réservez votre séance découverte ou renseignez vous sur l’avance immédiate : téléphone 06 23 21 18 85, mail contact@seniormove.fr, on vous recontacte rapidement',
    css: ['contact'],
    js: ['contact'],
    body: [hero(), questionsBlock(), ctaBand()].join('\n'),
  },
];
