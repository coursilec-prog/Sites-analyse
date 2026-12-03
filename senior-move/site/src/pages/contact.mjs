// Contact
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

const hero = () => `
<section class="ch">
  <div class="wrap ch__in">
    <div class="ch__copy">
      ${tag('Contact', 'ch__tag')}
      <h1 class="ch__t">Une question ?<br>Votre coach<br>vous répond</h1>
      <p class="ch__lead">Poser vos questions, mieux comprendre l’avance immédiate, réserver votre séance ou en savoir plus sur les offres : on vous recontacte rapidement</p>
      <ul class="cl">
        <li>
          <a class="cl__row" href="${site.phoneHref}">
            <span class="cl__n num" aria-hidden="true">1</span>
            <span class="cl__b"><span class="cl__k">Téléphone</span><b class="cl__v num">${site.phone}</b></span>
            <i class="cl__go">${icon('phone', 22)}</i>
          </a>
        </li>
        <li>
          <a class="cl__row" href="mailto:${site.email}">
            <span class="cl__n num" aria-hidden="true">2</span>
            <span class="cl__b"><span class="cl__k">Mail</span><b class="cl__v cl__v--txt">${site.email}</b></span>
            <i class="cl__go">${icon('mail', 22)}</i>
          </a>
        </li>
        <li>
          <a class="cl__row" href="${site.instagram}" target="_blank" rel="noopener">
            <span class="cl__n num" aria-hidden="true">3</span>
            <span class="cl__b"><span class="cl__k">Instagram</span><b class="cl__v cl__v--txt">Suivre Senior Move</b></span>
            <i class="cl__go">${icon('insta', 22)}</i>
          </a>
        </li>
        <li>
          <div class="cl__row cl__row--plain">
            <span class="cl__n num" aria-hidden="true">4</span>
            <span class="cl__b"><span class="cl__k">Secteur</span><b class="cl__v cl__v--txt">${site.zone}</b></span>
            <i class="cl__go">${icon('pin', 22)}</i>
          </div>
        </li>
      </ul>
    </div>
    <div class="ch__card dark">
      ${mark('ch__mark')}
      <p class="label">Écrire à Senior Move</p>
      <p class="ch__card-t">Votre message</p>
      ${form({ id: 'form-contact', mode: 'contact', submit: 'Envoyer mon message', dark: true })}
    </div>
  </div>
</section>`;

const questionsBlock = () => `
<section class="cf sec" id="questions">
  <div class="wrap cf__in">
    <div class="cf__head">
      ${tag('Questions fréquentes')}
      <h2 class="h2" data-reveal>Les réponses avant d’appeler</h2>
      <figure class="cf__pic"><span class="cut">${img('pause', { alt: 'Un senior boit de l’eau, assis après son effort', sizes: '(max-width: 900px) 100vw, 34vw', pos: '70% 40%' })}</span></figure>
    </div>
    <div class="cf__list" data-reveal>
      ${faq(questions)}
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
    body: [hero(), questionsBlock(), ctaBand()].join('\n'),
  },
];
