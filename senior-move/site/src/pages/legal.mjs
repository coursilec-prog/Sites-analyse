// Pages utilitaires : mentions légales, CGV, crédits, page 404
// Mentions légales, CGV et crédits : textes repris du site actuel, ponctuation normale (legal: true)
// Corrections apportées : voir les commentaires « Correction » ci dessous
import { readFileSync } from 'node:fs';
import { site, offers } from '../site.mjs';
import { img, icon, mark, btn, tag, pageHead, esc, images } from '../lib.mjs';

const credits = JSON.parse(readFileSync(new URL('../data/credits.json', import.meta.url), 'utf8'));

const mail = `<a href="mailto:${site.email}">${site.email}</a>`;
const www = 'www.seniormove.fr'; // Correction : le site actuel cite « www.senior-move.fr »
const address = '6 Chemin du Pont à l’Oie, 49150 Baugé-en-Anjou';
const n2 = (i) => String(i + 1).padStart(2, '0');

/** Gabarit commun aux pages juridiques : sommaire collant (replié sur téléphone) et articles numérotés */
const legalBody = ({ intro = '', sections, also, unit = 'rubriques' }) => {
  const items = (attr) => sections.map((s, i) => `<li><a href="#${s.id}" ${attr}><span class="num" aria-hidden="true">${n2(i)}</span>${s.t}</a></li>`).join('');
  const more = also.map((a) => `<li><a class="link" href="${a.href}">${a.label} ${icon('arrow', 18)}</a></li>`).join('');
  return `
<div class="lg wrap" data-spy>
  <nav class="lg__toc" aria-label="Sommaire">
    <p class="label">Sommaire</p>
    <ol>
      ${items('data-spy-a')}
    </ol>
    <p class="label lg__also-l">Voir aussi</p>
    <ul class="lg__also">
      ${more}
    </ul>
  </nav>
  <div class="lg__body">
    <details class="lg__fold" data-fold>
      <summary><span class="label">Sommaire</span><span class="lg__fold-c">${sections.length} ${unit}</span>${icon('plus', 22)}</summary>
      <ol>
        ${items('')}
      </ol>
    </details>
    ${intro ? `<div class="lg__intro prose">${intro}</div>` : ''}
    ${sections
      .map(
        (s, i) => `
    <section class="lg__s" id="${s.id}">
      <h2 class="lg__h"><span class="num" aria-hidden="true">${n2(i)}</span>${s.t}</h2>
      <div class="prose">${s.html}</div>
    </section>`,
      )
      .join('')}
    <footer class="lg__end">
      <p class="lg__help">Une question sur ces informations ? <a class="link" href="/contact">Écrire à Senior Move ${icon('arrow', 18)}</a></p>
      <ul class="lg__more" aria-label="Voir aussi">
        ${more}
        <li><a class="link lg__up" href="#contenu">Haut de page ${icon('arrow', 18)}</a></li>
      </ul>
    </footer>
  </div>
</div>`;
};

const dl = (rows) => `<dl class="lg__dl">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;

/* ------------------------------------------------------------------ */
/* Mentions légales                                                   */
/* ------------------------------------------------------------------ */

const mentions = () =>
  legalBody({
    intro: `<p>Conformément aux dispositions des articles 6-III et 19 de la loi n° 2004-575 du 21 juin 2004 pour la Confiance dans l’économie numérique (LCEN), il est porté à la connaissance des utilisateurs et visiteurs du site ${www} les présentes mentions légales.</p>`,
    also: [
      { href: '/cgv', label: 'Conditions générales de vente' },
      { href: '/credits', label: 'Crédits photo' },
    ],
    sections: [
      {
        id: 'editeur',
        t: 'Éditeur du site',
        html: `
        ${dl([
          ['Dénomination', 'Senior Move'],
          ['Statut juridique', 'Entreprise Individuelle'],
          ['Numéro Service à la Personne', site.sap],
          ['Adresse du siège social', `${address}, France`],
          ['Adresse e-mail', mail],
        ])}
        <p>Le responsable de la publication est une personne physique.</p>`,
      },
      {
        id: 'hebergeur',
        t: 'Hébergeur',
        // Correction : le nouveau site ne sera plus hébergé par Wix
        html: `<p class="lg__todo">Hébergeur : à compléter à la mise en ligne du nouveau site</p>`,
      },
      {
        id: 'propriete',
        t: 'Propriété intellectuelle',
        html: `
        <p>L’ensemble des éléments présents sur le site, notamment les textes, images, graphismes, logo, icônes, sons, logiciels, ainsi que leur mise en forme, sont la propriété exclusive de Senior Move, sauf mentions contraires.</p>
        <p>Toute reproduction, représentation, modification, publication, adaptation de tout ou partie des éléments du site, quel que soit le moyen ou le procédé utilisé, est interdite, sauf autorisation écrite préalable de Senior Move.</p>
        <p>Toute exploitation non autorisée du site ou de l’un quelconque des éléments qu’il contient sera considérée comme constitutive d’une contrefaçon et poursuivie conformément aux articles L.335-2 et suivants du Code de la propriété intellectuelle.</p>`,
      },
      {
        id: 'donnees',
        t: 'Données personnelles',
        // Correction : « seniormove@contact.com » devient l'adresse réelle du site
        html: `
        <p>Les données personnelles collectées via le formulaire de contact sont strictement destinées à un usage interne, dans le but de répondre aux demandes formulées par l’utilisateur.</p>
        <p>Conformément au Règlement Général sur la Protection des Données (RGPD) n° 2016/679, vous disposez d’un droit d’accès, de rectification, d’opposition, de suppression et de portabilité de vos données personnelles.</p>
        <p>Vous pouvez exercer ces droits en adressant votre demande à : ${mail}</p>
        <p>Aucune donnée personnelle n’est cédée à des tiers sans votre consentement.</p>`,
      },
      {
        id: 'cookies',
        t: 'Cookies',
        // Correction : parenthèse de travail « (à mettre en place si nécessaire) » retirée
        html: `
        <p>Le site ${www} peut être amené à utiliser des cookies pour améliorer l’expérience utilisateur, assurer le bon fonctionnement du site et effectuer des mesures d’audience anonymes.</p>
        <p>L’utilisateur peut refuser l’enregistrement de cookies en configurant les paramètres de son navigateur internet, ou via un bandeau de gestion des cookies.</p>`,
      },
      {
        id: 'loi',
        t: 'Loi applicable',
        html: `<p>Le site est régi par le droit français. Tout litige relatif à son utilisation sera soumis à la compétence exclusive des juridictions françaises.</p>`,
      },
    ],
  });

/* ------------------------------------------------------------------ */
/* Conditions générales de vente                                      */
/* ------------------------------------------------------------------ */

// Correction : montants alignés sur ceux de la page d'accueil (offers, site.mjs)
// Chaque cellule sépare le montant de sa précision : sur téléphone, le montant passe en grand
const priceRows = () => {
  const [unit, ...packs] = offers;
  const cell = (v, s = '') => `<span class="lg__v">${v}</span>${s ? ` <span class="lg__x">${s}</span>` : ''}`;
  const rows = [
    ['Séance découverte', cell('Offerte'), cell('Offerte')],
    ['Séance à l’unité', cell(`${unit.full} €`), cell(`${unit.price} €`, 'avec l’AI*')],
    ...packs.map((o) => [`Pack ${o.title.replace('Pack ', '')} (${o.sessions})`, cell(`${o.packFull} €`, `(${o.full} €/séance)`), cell(`${o.pack} €`, 'avec l’AI*')]),
  ];
  return `
<div class="lg__prices">
  <table>
    <thead><tr><th scope="col">Offre</th><th scope="col">Tarif</th><th scope="col">Avec l’avance immédiate</th></tr></thead>
    <tbody>
      ${rows.map((r) => `<tr><th scope="row">${r[0]}</th><td data-l="Tarif">${r[1]}</td><td class="lg__ai" data-l="Avec l’avance immédiate">${r[2]}</td></tr>`).join('')}
    </tbody>
  </table>
</div>`;
};

const cgv = () =>
  legalBody({
    unit: 'articles',
    also: [
      { href: '/mentions-legales', label: 'Mentions légales' },
      { href: '/avance-immediate', label: 'Comprendre l’avance immédiate' },
    ],
    sections: [
      {
        id: 'informations',
        t: 'Informations légales',
        html: dl([
          ['Nom commercial', 'SENIOR MOVE'],
          ['Forme juridique', 'Entreprise Individuelle'],
          ['N° SAP', site.sap],
          ['Adresse', address],
          ['Contact', mail],
        ]),
      },
      {
        id: 'services',
        t: 'Description des services',
        html: `
        <p>SENIOR MOVE propose des séances de coaching personnalisées pour les seniors de 50 ans et plus.</p>
        <p>Les prestations sont réalisées en présentiel, au domicile du client.</p>`,
      },
      {
        id: 'tarifs',
        t: 'Offres et tarifs',
        html: `
        <p>Les tarifs sont exprimés en euros toutes taxes comprises (TTC). L’entreprise n’est pas assujettie à la TVA (article 293 B du CGI).</p>
        <p>Voici les offres :</p>
        ${priceRows()}
        <p class="lg__star">* Avance immédiate (AI) : possibilité de bénéficier du crédit d’impôt instantané de 50 % via le service de l’Urssaf (sous conditions d’éligibilité).</p>
        <p>Le client accepte de transmettre les informations nécessaires pour en bénéficier.</p>`,
      },
      {
        id: 'commande',
        t: 'Commande et modalités de paiement',
        html: `
        <p>La commande est confirmée après un échange personnalisé et une validation orale ou écrite.</p>
        <p>Le règlement s’effectue par virement bancaire, avant la réalisation des séances.</p>
        <p>Les forfaits (packs) doivent être réglés en totalité à la commande.</p>`,
      },
      {
        id: 'annulation',
        t: 'Annulation / Report',
        html: `
        <p>Toute annulation ou demande de report de séance doit être notifiée au moins 24 heures à l’avance auprès du coach.</p>
        <p>En cas d’annulation ou de modification moins de 24 heures avant l’horaire prévu, la séance est facturée en totalité et non remboursable.</p>
        <p>En cas d’absence injustifiée ou de non-présentation, la séance est également due dans son intégralité.</p>
        <p>Le respect de ce délai permet une meilleure organisation et garantit la qualité des services proposés à l’ensemble des clients.</p>`,
      },
      {
        id: 'responsabilite',
        t: 'Responsabilité',
        html: `<p>Le coaching proposé ne remplace pas un suivi médical ou psychologique. Le client demeure seul responsable de ses décisions et de sa santé.</p>`,
      },
      {
        id: 'donnees',
        t: 'Données personnelles',
        html: `
        <p>Les données personnelles sont utilisées uniquement dans le cadre de la relation client et conformément au RGPD.</p>
        <p>Le client peut demander leur consultation, modification ou suppression à tout moment.</p>`,
      },
      {
        id: 'litiges',
        t: 'Droit applicable et litiges',
        html: `
        <p>Les présentes CGV sont régies par le droit français.</p>
        <p>En cas de litige, une solution amiable sera recherchée.</p>
        <p>À défaut, les juridictions compétentes seront celles du domicile du professionnel.</p>`,
      },
    ],
  });

/* ------------------------------------------------------------------ */
/* Crédits                                                            */
/* ------------------------------------------------------------------ */

// Planche contact : les photos sont regroupées par auteur, source et licence, numérotées dans l'ordre du fichier
const groups = [];
credits.forEach((c, i) => {
  const k = `${c.auteur}|${c.source}|${c.licence}`;
  let g = groups.find((x) => x.k === k);
  if (!g) groups.push((g = { k, auteur: c.auteur, source: c.source, licence: c.licence, items: [] }));
  g.items.push({ ...c, n: i + 1 });
});

const frame = (c, i) => `
<li data-reveal style="--i:${i % 5}">
  <a class="cs__f" href="${esc(c.url)}" target="_blank" rel="noopener">
    <span class="cs__img">${images[c.image] ? img(c.image, { alt: '', sizes: '(max-width: 620px) 46vw, 240px', pos: ['sante', 'coach'].includes(c.image) ? '50% 16%' : '' }) : ''}</span>
    <span class="cs__cap"><b class="num" aria-hidden="true">${String(c.n).padStart(2, '0')}</b><span class="cs__t">${esc(c.titre)}</span>${icon('up', 18)}</span>
    <span class="sr">Photo ${c.n}, voir la source (nouvel onglet)</span>
  </a>
</li>`;

const creditsBody = () => `
<div class="cr wrap">
  <section class="cr__s" id="photos">
    <div class="cr__head">
      <h2 class="lg__h"><span class="num" aria-hidden="true">01</span>Photos</h2>
      <p class="cr__n"><b class="num">${credits.length}</b> photos, toutes créditées</p>
    </div>
    <div class="cs">
      ${groups
        .map(
          (g) => `
      <div class="cs__g">
        <div class="cs__gh">
          <h3 class="cs__src">${esc(g.auteur)} / ${esc(g.source)}</h3>
          <p class="cs__lic">${esc(g.licence)}</p>
          <p class="cs__cnt"><b class="num">${g.items.length}</b> ${g.items.length > 1 ? 'photos' : 'photo'}</p>
        </div>
        <ol class="cs__grid">
          ${g.items.map(frame).join('')}
        </ol>
      </div>`,
        )
        .join('')}
    </div>
  </section>

  <section class="cr__s" id="polices">
    <h2 class="lg__h"><span class="num" aria-hidden="true">02</span>Polices</h2>
    <ul class="cr__fonts">
      <li>
        <p class="cr__aa cr__aa--switzer" aria-hidden="true">Aa</p>
        <div><h3 class="cr__t">Switzer</h3><p class="cr__by">Par Indian Type Foundry, distribuée par Fontshare</p><p class="cr__lic">Titres et textes</p></div>
      </li>
      <li>
        <p class="cr__aa cr__aa--barlow" aria-hidden="true">50</p>
        <div><h3 class="cr__t">Barlow Condensed</h3><p class="cr__by">Par Jeremy Tribby, sous licence SIL Open Font License</p><p class="cr__lic">Chiffres et étiquettes</p></div>
      </li>
    </ul>
  </section>

  <section class="cr__s" id="logos">
    <h2 class="lg__h"><span class="num" aria-hidden="true">03</span>Logos officiels</h2>
    <div class="cr__logos">
      <ul>
        <li>${img('sap', { alt: 'Logo Services à la personne' })}</li>
        <li>${img('urssaf', { alt: 'Logo Urssaf' })}</li>
        <li>${img('impots', { alt: 'Logo Finances publiques' })}</li>
      </ul>
      <p class="prose">Les logos Services à la personne, Urssaf et Finances publiques restent la propriété de leurs titulaires.</p>
    </div>
  </section>

  <footer class="lg__end">
    <p class="lg__help">Une question sur ces informations ? <a class="link" href="/contact">Écrire à Senior Move ${icon('arrow', 18)}</a></p>
    <ul class="lg__more" aria-label="Voir aussi">
      <li><a class="link" href="/mentions-legales">Mentions légales ${icon('arrow', 18)}</a></li>
      <li><a class="link" href="/cgv">Conditions générales de vente ${icon('arrow', 18)}</a></li>
      <li><a class="link lg__up" href="#contenu">Haut de page ${icon('arrow', 18)}</a></li>
    </ul>
  </footer>
</div>`;

/* ------------------------------------------------------------------ */
/* Page 404 : le faux départ                                          */
/* ------------------------------------------------------------------ */

const notFound = () => `
<section class="nf">
  <div class="nf__card" data-tilt>
    <div class="nf__lanes" aria-hidden="true"><i><b>1</b></i><i><b>2</b></i><i><b>3</b></i><i><b>4</b></i><i><b>5</b></i></div>
    <p class="nf__ghost" aria-hidden="true">404</p>
    <div class="nf__run" aria-hidden="true" data-loop>${mark('nf__mark')}</div>
    <div class="nf__in wrap">
      ${tag('Erreur 404')}
      <h1 class="nf__t h1" data-split>Faux départ</h1>
      <p class="nf__lead">Cette page est sortie de la piste : elle n’existe pas ou elle a changé d’adresse<br>On reprend ensemble sur la ligne de départ</p>
      <div class="nf__act">
        ${btn('Retour à l’accueil', '/', { variant: 'light' })}
        <a class="nf__tel" href="${site.phoneHref}">${icon('phone', 22)}<span class="num">${site.phone}</span></a>
      </div>
      <ul class="nf__links" aria-label="Pages utiles">
        <li><a class="chip" href="/seance-decouverte">Séance découverte offerte</a></li>
        <li><a class="chip" href="/blog">Conseils</a></li>
        <li><a class="chip" href="/contact">Contact</a></li>
      </ul>
    </div>
  </div>
</section>`;

export const pages = () => [
  {
    path: '/mentions-legales',
    theme: 'plain',
    legal: true,
    title: 'Mentions légales, Senior Move',
    description: 'Mentions légales du site Senior Move, coaching sportif à domicile pour les seniors à Dieppe et Rouen',
    css: ['legal'],
    js: ['legal'],
    body: [pageHead({ kicker: 'Informations', title: 'Mentions légales', lead: `Éditeur, hébergeur, propriété intellectuelle, données personnelles et cookies du site ${www}` }), mentions()].join('\n'),
  },
  {
    path: '/cgv',
    theme: 'plain',
    legal: true,
    title: 'Conditions générales de vente, Senior Move',
    description: 'Conditions générales de vente des séances de coaching sportif à domicile Senior Move',
    css: ['legal'],
    js: ['legal'],
    body: [pageHead({ kicker: 'Informations', title: 'Conditions générales de vente', lead: 'Services, offres et tarifs, commande, paiement, annulation et report des séances Senior Move' }), cgv()].join('\n'),
  },
  {
    path: '/credits',
    theme: 'plain',
    legal: true,
    title: 'Crédits, Senior Move',
    description: 'Crédits des photos, des polices et des logos utilisés sur le site Senior Move',
    css: ['legal'],
    body: [pageHead({ kicker: 'Informations', title: 'Crédits', lead: 'Les photos, les polices et les logos utilisés sur ce site, avec leurs auteurs et leurs licences' }), creditsBody()].join('\n'),
  },
  {
    path: '/404',
    theme: 'paper',
    title: 'Page introuvable, Senior Move',
    description: 'Cette page n’existe pas ou a changé d’adresse',
    css: ['legal'],
    body: notFound(),
  },
];
