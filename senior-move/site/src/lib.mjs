// Helpers et mise en page commune
import { readFileSync } from 'node:fs';
import { site, nav } from './site.mjs';

const here = new URL('.', import.meta.url);
const json = (f) => JSON.parse(readFileSync(new URL(`./data/${f}`, here), 'utf8'));
export const logo = json('logo.json');
export const images = json('images.json');
export const map76 = json('map76.json');

export const esc = (s = '') =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Sauts de ligne du texte source rendus en <br> */
export const br = (s = '') => esc(s).replace(/\n/g, '<br>');

/** Image responsive (WebP, largeurs générées par tools/build-assets.py) */
export function img(name, { alt = '', sizes = '100vw', cls = '', lazy = true, pos = '' } = {}) {
  const m = images[name];
  if (!m) throw new Error(`Image inconnue : ${name}`);
  const srcset = m.widths.map((w) => `/assets/img/${name}-${w}.webp ${w}w`).join(', ');
  const big = m.widths[m.widths.length - 1];
  const single = m.widths.length === 1 && !/-\d+$/.test(name) && ['sap', 'urssaf', 'impots', 'synthese-urssaf'].includes(name);
  const src = single ? `/assets/img/${name}.webp` : `/assets/img/${name}-${big}.webp`;
  return `<img${cls ? ` class="${cls}"` : ''} src="${src}"${single ? '' : ` srcset="${srcset}" sizes="${sizes}"`} width="${m.w}" height="${m.h}" alt="${esc(alt)}"${lazy ? ' loading="lazy" decoding="async"' : ' fetchpriority="high"'}${pos ? ` style="object-position:${pos}"` : ''}>`;
}

const ICONS = {
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  up: '<path d="M7 17 17 7M9 7h8v8"/>',
  phone: '<path d="M6.6 3h2.6l1.3 4-1.9 1.6a13 13 0 0 0 6.8 6.8l1.6-1.9 4 1.3v2.6A2.6 2.6 0 0 1 18.4 20 15.4 15.4 0 0 1 4 5.6 2.6 2.6 0 0 1 6.6 3Z"/>',
  menu: '<path d="M4 8h16M4 16h16"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.4a2.5 2.5 0 1 1 3.6 2.3c-.8.4-1.2 1-1.2 1.9M12 17v.2"/>',
  chevrons: '<path d="m6 7 5 5-5 5M13 7l5 5-5 5"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="m4 7 8 6 8-6"/>',
  pin: '<path d="M12 21s7-6.1 7-11.5A7 7 0 0 0 5 9.5C5 14.9 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/>',
  home: '<path d="M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1Z"/>',
  insta: '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><path d="M17.3 6.7v.1"/>',
  clock: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9.5 2.5h5M12 2.5V5"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.7a3.5 3.5 0 0 1 0 6.6M18 14.2a6.5 6.5 0 0 1 3.5 5.8"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
};
export const icon = (name, size = 22) =>
  `<svg class="i" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;

/** Symbole du logo, tracé en un seul trait (animable) */
export const mark = (cls = '') =>
  `<svg class="mark ${cls}" viewBox="0 0 186 126" aria-hidden="true"><path d="${logo.mark}" fill="none" stroke="currentColor" stroke-width="11.6" stroke-linejoin="round" pathLength="1"/></svg>`;

export const wordmark = (cls = '') =>
  `<svg class="wordmark ${cls}" viewBox="0 0 ${logo.wordW} ${logo.wordH}" aria-hidden="true" fill="currentColor"><path d="${logo.senior}"/><path d="${logo.move}"/></svg>`;

export const brand = () =>
  `<a class="brand" href="/" aria-label="Senior Move, retour à l’accueil">${mark()}${wordmark()}</a>`;

/** Bouton pilule avec pastille fléchée */
export function btn(label, href, { variant = 'dark', ic = 'up', cls = '', attrs = '' } = {}) {
  return `<a class="btn btn--${variant} ${cls}" href="${href}" ${attrs}><span class="btn__label">${esc(label)}</span><span class="btn__dot">${icon(ic, 20)}</span></a>`;
}

/** Marqueur de section façon « // » */
export const tag = (label, cls = '') => `<p class="tag ${cls}"><span class="tag__s" aria-hidden="true">//</span> ${esc(label)}</p>`;

/** Bandeau défilant */
export function marquee(words, cls = '') {
  const row = words.map((w) => `<span>${esc(w)}</span>${mark()}`).join('');
  return `<div class="marquee ${cls}" aria-hidden="true"><div class="marquee__row">${row}${row}</div></div>`;
}

/** Formulaire commun (démo : validation et écran de confirmation, sans envoi réel) */
export function form({ id, mode = 'contact', submit = 'Envoyer ma demande', dark = false }) {
  const f = (name, label, type = 'text', extra = '', wide = false) =>
    `<label class="field${wide ? ' field--wide' : ''}"><span class="field__l">${label}</span><input class="field__i" type="${type}" name="${name}" ${extra}></label>`;
  return `
<form class="form${dark ? ' form--dark' : ''}" id="${id}" data-form novalidate>
  <div class="form__grid">
    ${f('nom', 'Nom et prénom', 'text', 'autocomplete="name" required data-need="Indiquez votre nom"')}
    ${f('tel', 'Téléphone', 'tel', 'autocomplete="tel" inputmode="tel" required data-need="Indiquez votre numéro pour être rappelé"')}
    ${f('mail', 'Adresse mail', 'email', 'autocomplete="email"')}
    <label class="field"><span class="field__l">Ville</span>
      <select class="field__i" name="ville" required data-need="Choisissez votre secteur">
        <option value="" selected disabled>Choisir</option>
        <option>Dieppe et ses alentours</option>
        <option>Rouen et ses alentours</option>
        <option>Une autre ville</option>
      </select>
    </label>
    ${mode === 'etablissement' ? f('structure', 'Nom de votre établissement', 'text', 'autocomplete="organization" required data-need="Indiquez le nom de votre établissement"', true) : ''}
    ${mode === 'contact' ? f('objet', 'Objet de votre message', 'text', '', true) : ''}
    <label class="field field--wide"><span class="field__l">${mode === 'seance' ? 'Vos objectifs, vos disponibilités' : 'Votre message'}</span><textarea class="field__i" name="message" rows="4"></textarea></label>
  </div>
  <p class="form__err" role="alert" hidden>${mode === 'etablissement' ? 'Merci d’indiquer votre nom, votre téléphone, votre ville et le nom de votre établissement' : 'Merci d’indiquer votre nom, votre téléphone et votre ville'}</p>
  <div class="form__foot">
    <button class="btn btn--track" type="submit"><span class="btn__label">${esc(submit)}</span><span class="btn__dot">${icon('up', 20)}</span></button>
    <p class="form__note">Vos coordonnées servent uniquement à vous répondre</p>
  </div>
  <div class="form__ok" role="status" tabindex="-1" hidden>
    ${mark('mark--draw')}
    <p class="form__ok-t">Merci, c’est bien reçu</p>
    <p>${{ seance: 'Votre coach vous rappelle rapidement pour échanger et fixer votre premier rendez vous', etablissement: 'Votre coach vous rappelle rapidement pour parler de votre établissement et préparer votre devis', contact: 'Votre coach vous répond rapidement' }[mode] || 'Votre coach vous répond rapidement'}</p>
  </div>
</form>`;
}

/** Battement de cœur qui se trace (séparateur) */
export const pulse = (cls = '') =>
  `<svg class="pulse ${cls}" viewBox="0 0 600 56" preserveAspectRatio="none" aria-hidden="true" data-reveal="draw"><path pathLength="1" d="M0 30h214l12-14 14 30 18-44 20 58 14-30h34l10-9 10 9h254"/></svg>`;

/** Piste ovale avec un coureur qui fait ses tours (ornement) */
export const stadium = (cls = '') =>
  `<svg class="stadium ${cls}" viewBox="0 0 240 140" aria-hidden="true" data-loop><rect class="stadium__l" x="10" y="10" width="220" height="120" rx="60"/><rect class="stadium__l" x="24" y="24" width="192" height="92" rx="46"/><rect class="stadium__l" x="38" y="38" width="164" height="64" rx="32"/><circle class="stadium__r" r="6"/></svg>`;

/** Questions fréquentes : faq([{ q, a }]) où a est du HTML */
export function faq(items) {
  return `<div class="faq">${items.map((x) => `<details><summary>${esc(x.q)}${icon('plus', 22)}</summary><div class="faq__a">${x.a}</div></details>`).join('')}</div>`;
}

/** Typographie française : espaces insécables et apostrophes */
export function typo(html) {
  let skip = 0;
  return html
    .split(/(<[^>]+>)/)
    .map((part) => {
      if (part.startsWith('<')) {
        if (/^<(script|style)/i.test(part)) skip++;
        if (/^<\/(script|style)/i.test(part)) skip--;
        return part;
      }
      if (skip > 0) return part;
      return part
        .replace(/'/g, '’')
        .replace(/ ([:;!?»])/g, ' $1')
        .replace(/« /g, '« ')
        .replace(/(\d) (€|%|ans|séances?|min|h|s|km|px|ms|Ko|Mo)(?![a-zà-ÿ])/g, '$1 $2');
    })
    .join('');
}

const header = (path) => `
<header class="top" data-top>
  <div class="top__bar">
    ${brand()}
    <nav class="top__nav" aria-label="Navigation principale">
      ${nav.map((n) => `<a href="${n.href}"${path === n.href ? ' aria-current="page"' : ''}>${n.label}</a>`).join('')}
    </nav>
    <div class="top__act">
      <a class="top__tel" href="${site.phoneHref}" aria-label="Appeler le ${site.phone}">${icon('phone', 18)}<span>${site.phone}</span></a>
      <a class="btn btn--light btn--sm top__cta" href="/seance-decouverte"><span class="btn__label">Séance offerte</span><span class="btn__dot">${icon('up', 18)}</span></a>
      <button class="top__burger" type="button" aria-label="Ouvrir le menu" aria-expanded="false" aria-controls="menu" data-menu-open>${icon('menu', 24)}</button>
    </div>
  </div>
</header>

<div class="menu" id="menu" data-menu hidden>
  <div class="menu__in">
    <div class="menu__head">
      ${brand()}
      <button class="menu__close" type="button" aria-label="Fermer le menu" data-menu-close>${icon('close', 26)}</button>
    </div>
    <nav class="menu__nav" aria-label="Menu">
      <a href="/"><span>00</span>Accueil</a>
      ${nav.map((n, i) => `<a href="${n.href}"><span>0${i + 1}</span>${n.label}</a>`).join('')}
    </nav>
    <div class="menu__foot">
      ${btn('Réserver ma séance offerte', '/seance-decouverte', { variant: 'track' })}
      <a class="menu__tel" href="${site.phoneHref}">${icon('phone', 20)} ${site.phone}</a>
      <p>${site.zone}</p>
    </div>
  </div>
</div>

<aside class="dock" aria-label="Raccourcis" data-dock>
  <button type="button" class="dock__b dock__b--menu" data-menu-open aria-label="Ouvrir le menu">${icon('menu', 20)}<span class="dock__t">Menu</span></button>
  <a class="dock__b" href="${site.phoneHref}" aria-label="Appeler le ${site.phone}">${icon('phone', 20)}<span class="dock__t">${site.phone}</span></a>
  <a class="dock__b" href="/contact" aria-label="Poser une question">${icon('help', 20)}<span class="dock__t">Une question ?</span></a>
  <a class="dock__b dock__b--go" href="/seance-decouverte" aria-label="Réserver ma séance découverte offerte">${icon('chevrons', 20)}<span class="dock__t">Séance offerte</span></a>
</aside>`;

const footer = () => `
<footer class="foot">
  <div class="wrap">
    <div class="foot__top">
      <div class="foot__brand">
        ${mark('foot__mark')}
        <p class="foot__say">Le coaching sportif à domicile, pour les seniors dès 50 ans</p>
        <p class="foot__zone">${site.zone}</p>
      </div>
      <div class="foot__col">
        <p class="label">Nous joindre</p>
        <a class="foot__big" href="${site.phoneHref}">${site.phone}</a>
        <a class="foot__mail" href="mailto:${site.email}">${site.email}</a>
        <a class="foot__soc" href="${site.instagram}" rel="noopener" target="_blank">${icon('insta', 20)} Instagram</a>
      </div>
      <div class="foot__col">
        <p class="label">Le site</p>
        <a href="/#coachings">Nos coachings</a>
        <a href="/#offres">Nos offres</a>
        <a href="/avance-immediate">Avance immédiate</a>
        <a href="/etablissements">Établissements</a>
        <a href="/blog">Conseils</a>
        <a href="/seance-decouverte">Séance découverte</a>
      </div>
      <div class="foot__col">
        <p class="label">Informations</p>
        <a href="/mentions-legales">Mentions légales</a>
        <a href="/cgv">Conditions de vente</a>
        <a href="/credits">Crédits photo</a>
        <p class="foot__sap"><img src="/assets/img/sap.webp" width="${images.sap.w}" height="${images.sap.h}" alt="Services à la personne" loading="lazy"><span>Agréé Services à la personne<br>${site.sap}</span></p>
      </div>
    </div>
  </div>
  <div class="foot__word" aria-hidden="true">${wordmark()}</div>
  <div class="wrap foot__base">
    <p>© ${new Date().getFullYear()} Senior Move</p>
    <p>Maquette de refonte, non référencée</p>
  </div>
</footer>

<div class="bar" data-bar>
  <a class="bar__tel" href="${site.phoneHref}">${icon('phone', 20)} Appeler</a>
  <a class="bar__go" href="/seance-decouverte">Séance offerte ${icon('up', 20)}</a>
</div>`;

/** Gabarit de page complet */
export function layout({ path, title, description, body, css = [], js = [], theme = 'paper', bodyClass = '' }) {
  const html = `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="robots" content="noindex, nofollow">
<meta name="theme-color" content="#263726">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:type" content="website">
<meta property="og:image" content="/assets/img/hero-1100.webp">
<script>document.documentElement.classList.add('js')</script>
<script type="speculationrules">{"prefetch":[{"where":{"and":[{"href_matches":"/*"},{"not":{"href_matches":"/assets/*"}}]},"eagerness":"moderate"}]}</script>
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link rel="preload" href="/assets/fonts/switzer-600.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/switzer-400.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/css/base.css">
${css.map((c) => `<link rel="stylesheet" href="/assets/css/pages/${c}.css">`).join('\n')}
</head>
<body class="t-${theme} ${bodyClass}">
<a class="skip" href="#contenu">Aller au contenu</a>
<div class="lane" aria-hidden="true"><i data-lane></i></div>
${header(path)}
<main id="contenu">
${body}
</main>
${footer()}
<script src="/assets/js/main.js" defer></script>
${js.map((j) => `<script src="/assets/js/${j}.js" defer></script>`).join('\n')}
</body>
</html>`;
  return typo(html);
}

/** En-tête de page intérieure */
export function pageHead({ kicker, title, lead = '', image = null, alt = '', pos = '', actions = '' }) {
  return `
<section class="phead${image ? ' phead--img' : ''}">
  <div class="phead__card">
    ${image ? `<div class="phead__media">${img(image, { alt, sizes: '100vw', lazy: false, pos })}</div>` : ''}
    <div class="phead__in wrap">
      ${tag(kicker)}
      <h1 class="phead__t" data-split>${title}</h1>
      ${lead ? `<p class="phead__lead">${lead}</p>` : ''}
      ${actions ? `<div class="phead__act">${actions}</div>` : ''}
    </div>
  </div>
</section>`;
}

/** Bloc d'appel à l'action de fin de page */
export function ctaBand({ title = 'Votre première séance est offerte', text = 'Sans engagement, chez vous, pour faire connaissance et parler de vos objectifs' } = {}) {
  return `
<section class="cta">
  <div class="wrap cta__in">
    <div class="cta__lanes" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
    <h2 class="cta__t" data-split>${title}</h2>
    <p class="cta__p" data-reveal>${text}</p>
    <div class="cta__act" data-reveal>
      ${btn('Réserver ma séance découverte', '/seance-decouverte', { variant: 'track' })}
      <a class="cta__tel" href="${site.phoneHref}">${icon('phone', 22)} ${site.phone}</a>
    </div>
  </div>
</section>`;
}
