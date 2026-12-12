# @e3d/embed

Intégration de l'estimateur dans le site existant du client : un script `embed.js` qui injecte une iframe auto-dimensionnée, et le code côté estimateur qui lui transmet sa hauteur.

Le texte SEO (H1, FAQ, zones servies) reste en natif sur la page hôte. L'iframe ne porte que le calcul.

## Contenu

| Fichier | Rôle |
| --- | --- |
| `src/embed.ts` | Script pour le site hôte. Construit en `dist/embed.js` (IIFE autonome, ASCII, nom stable). |
| `src/child.ts` | Côté estimateur : `initEmbedChild`, `emitEmbedEvent`, `isEmbedded`. |
| `src/protocol.ts` | Messages et vérifications partagés (origines, bornes de hauteur, événements). |

```sh
pnpm --filter @e3d/embed build      # dist/embed.js
pnpm --filter @e3d/embed typecheck
pnpm --filter @e3d/embed test       # build, tests unitaires, test Playwright à deux origines
```

`dist/embed.js` pèse 2 142 octets, 1 128 octets en gzip. Il est à copier à la racine du projet Pages, pour être servi à `https://estimation.client.fr/embed.js` avec un cache court (`buildHeadersFile` de `@e3d/lead` pose `max-age=300`).

## Côté site hôte

```html
<div id="estimateur"></div>
<script src="https://estimation.client.fr/embed.js" data-target="#estimateur" async></script>
```

| Attribut | Défaut | Rôle |
| --- | --- | --- |
| `data-target` | `#estimateur` | Sélecteur CSS de l'élément qui reçoit l'iframe. |
| `data-min-height` | `600` | Hauteur minimale en pixels (100 à 20 000). |
| `data-title` | `Estimateur de prix en ligne` | Attribut `title` de l'iframe, lu par les lecteurs d'écran. |

Comportement :

- l'iframe pointe vers `<origine du script>/?embed=1`, avec `loading="lazy"`, largeur 100 %, sans bordure ;
- l'origine est déduite de l'URL du script (`document.currentScript`) : le script doit être une balise `<script src>` classique, pas un module ;
- inclus deux fois pour la même cible, il n'injecte qu'une iframe ;
- si la cible est absente, la page n'est pas cassée : un seul avertissement dans la console ;
- la hauteur ne change que sur un message `{ type: 'e3d:resize', height }` venant de l'origine exacte de l'iframe et de la fenêtre de cette iframe (`event.source`), avec une hauteur numérique, finie, positive, bornée entre la hauteur minimale et 20 000 px. Tout autre message est ignoré ;
- si le redimensionnement ne fonctionne pas (parent non autorisé, script bloqué), l'iframe garde sa hauteur minimale et défile à l'intérieur.

Événements facultatifs pour l'analytics du site hôte, sans donnée personnelle, relayés en `CustomEvent` sur l'élément cible (ils remontent dans le DOM) :

```js
document.querySelector('#estimateur').addEventListener('e3d:step', (event) => {
  console.log(event.detail); // par exemple { step: 'dimensions', index: 2 }
});
document.querySelector('#estimateur').addEventListener('e3d:lead-sent', () => {
  // conversion
});
```

## Côté estimateur

```ts
import { emitEmbedEvent, initEmbedChild } from '@e3d/embed';

// Le plus tôt possible dans le point d'entrée de l'app.
initEmbedChild({ allowedParentOrigins: config.domain.embedOrigins });

emitEmbedEvent('e3d:step', { step: 'dimensions', index: 2 });
emitEmbedEvent('e3d:lead-sent', { trade: 'pergola' });
```

- Hors mode embed (`?embed=1` dans une iframe), `initEmbedChild` ne fait rien.
- En mode embed : `data-embed="1"` est posé sur `<html>`, `height: auto` est forcé sur `<html>` et `<body>`, et la hauteur du document est envoyée à chaque changement (`ResizeObserver`).
- La hauteur n'est envoyée qu'à une origine présente dans `allowedParentOrigins`, jamais à `'*'`. Une entrée est une origine exacte (`https://www.client.fr`) ou le seul joker d'hôte accepté, `https://*.filesusr.com` (cadre de l'élément HTML de Wix, qui n'est pas un suffixe public), comme dans `frame-ancestors`. Tout autre joker (`https://*.com`, `https://*.co.uk`, `https://*.pages.dev`, même `https://*.client.fr`) ne correspond à rien : lister les origines exactes. La même liste alimente la CSP (`buildHeadersFile`), qui refuse ces jokers au build.
- L'origine du parent vient de `location.ancestorOrigins`, à défaut du référent, à défaut du message `e3d:hello` que `embed.js` envoie à son iframe. Tant qu'aucune origine autorisée n'est connue, rien n'est envoyé.
- `emitEmbedEvent` ne garde que des valeurs simples (texte de 80 caractères au plus, nombre, booléen) et supprime tout texte qui ressemble à une adresse email ou à un numéro de téléphone. Ne jamais y mettre de donnée du prospect.
- L'app ne doit pas utiliser de hauteur en `100vh` en mode embed (sélecteur `html[data-embed]`) : dans une iframe auto-dimensionnée, une telle mise en page ne peut plus rétrécir.

## Extraits d'intégration par plateforme

Aucune de ces intégrations n'a été essayée sur un vrai site : le test automatique utilise des pages locales. Pour chaque site, le domaine de la page hôte doit figurer dans `domain.embedOrigins` de la config du client, sinon le navigateur refuse d'afficher l'iframe (`frame-ancestors`).

### WordPress : bloc « HTML personnalisé »

```html
<div id="estimateur"></div>
<script src="https://estimation.client.fr/embed.js" data-target="#estimateur" async></script>
```

Certains rôles (auteur, contributeur) et certaines extensions de sécurité retirent les balises `<script>` à l'enregistrement : vérifier la page publiée.

### Webflow : élément « Code Embed »

Même extrait. Le Code Embed demande un plan payant et accepte 50 000 caractères au plus. Le script ne s'exécute que sur le site publié, pas dans le Designer.

### Shopify : section « Custom Liquid »

```liquid
<div id="estimateur"></div>
<script src="https://estimation.client.fr/embed.js" data-target="#estimateur" async></script>
```

### Wix et Wix Studio : élément « HTML iFrame »

Ajouter > Intégrer du code > Intégrer du HTML, mode « Code » :

```html
<div id="estimateur"></div>
<script src="https://estimation.client.fr/embed.js" data-target="#estimateur" data-min-height="900" async></script>
```

À relever par test sur le site du client :

- Wix place ce code dans son propre cadre, servi depuis un domaine intermédiaire. L'estimateur a alors deux ancêtres : ce cadre et le site. Les deux doivent être dans `domain.embedOrigins` (par exemple `https://*.filesusr.com` et `https://www.client.fr`), valeur exacte à lire dans la console du navigateur.
- La taille de l'élément Wix est fixée dans l'éditeur : `embed.js` redimensionne son iframe, pas le cadre de Wix. Donner à l'élément une hauteur suffisante pour l'étape la plus longue.
- Variante sans script : mode « Adresse du site web » avec `https://estimation.client.fr/?embed=1`. Hauteur fixe, défilement dans le cadre.
- Le Custom Element de Wix demande un plan Premium avec domaine connecté et sans publicité Wix.

### Repli : simple bouton vers le sous-domaine

Pour Jimdo Website Builder, les sites loués sans accès au code, ou tout site où l'iframe pose problème :

```html
<a href="https://estimation.client.fr/" target="_blank" rel="noopener">Estimer mon projet en ligne</a>
```

Sur un constructeur de site, utiliser le bouton natif de la plateforme avec cette adresse.

## Tests

- `tests/protocol.test.ts` : validation des messages, bornes de hauteur, origines exactes et jokers.
- `tests/child.test.ts` : `initEmbedChild` et `emitEmbedEvent` sur une fenêtre simulée ; aucun envoi vers une origine non autorisée ni vers `'*'`.
- `tests/embed.e2e.test.ts` : Chromium réel (Playwright), page hôte sur `127.0.0.1:5321`, estimateur sur `127.0.0.1:5322`, origine tierce sur `127.0.0.1:5323`. Il exécute `dist/embed.js` et le vrai code enfant, et prouve que l'iframe est injectée, que sa hauteur suit le contenu quand il grandit et rétrécit, et qu'un message forgé depuis une autre origine ou une autre fenêtre est ignoré.

Non vérifié : Firefox et Safari, vrais sites Wix, WordPress, Webflow et Shopify, comportement de Turnstile dans l'iframe.
