# Guide de conception, maquette Synboli

Maquette statique de la refonte de synboli.com : deeptech bordelaise, IA et chimie du bore brevetée pour découvrir de nouveaux polymères.
Direction artistique : « instrument scientifique éditorial ». Clair, précis, calme, très typographique, comme un carnet de laboratoire mis en page par un studio suisse.

Tout le site est dans `synboli/maquette/` (HTML, CSS et JS à la main, sans framework, sans CDN).
Aperçu local : `python3 synboli/outils/serveur.py 87xx`, puis `http://localhost:87xx/`. Prends un port à toi.

À lire avant d'écrire une page :

1. `maquette/index.html` : l'accueil. C'est la référence de ton, de rythme et de mise en page.
2. `gabarit-page.html` : le squelette d'une page intérieure, avec tous les composants de `pages.css` en situation.
3. `maquette/assets/css/style.css` : toutes les classes communes. Le sommaire est en tête du fichier.
4. Le brief (`brief.md`), sections 1 et 2 : les règles de rédaction et la liste fermée des faits.

---

## 0. Plan du site (architecture du cahier des charges)

| Entrée du menu | Pages | Remarques |
|---|---|---|
| Offers (panneau) | `perform.html`, `discover.html` | Les deux offres, toujours dans cet ordre et sans numéro. Comparatif : `perform.html#compare` |
| Technology | `technology.html` | |
| Applications (panneau) | `energy.html`, `water.html`, `agriculture.html`, `construction.html`, `pharma.html`, `cosmetics.html` | Toujours dans cet ordre. Le mot « Industries » n'est plus employé |
| Company | `company.html` | Équipe, investisseurs (`#investors`), partenaires (`#partners`), dernières actualités (`#news`) |
| News | `news.html` | Registre daté (une entrée par fait public, `id` par entrée), filtre par type, inscription (`#newsletter`) |
| Careers, Contact | `careers.html`, `contact.html` | Le formulaire porte le champ « I am interested in » (Perform, Discover, Other) |
| Bouton | `challenge.html` | Constructeur de défi : Application, Use case, Properties, Constraints, puis offre conseillée : le point de départ `s=data` mène à Perform, `s=spec` à Discover |
| Pied | `legal.html` (« Legal notice »), `privacy.html`, `404.html` | |

**Les deux offres** (« Two ways to work with us ») : c'est le besoin du visiteur qui mène à l'offre

| | Perform | Discover |
|---|---|---|
| Besoin | Améliorer un produit avec ses propres données de R&D | Une spécification qu'aucun matériau actuel n'atteint |
| Ce que fait Synboli | Transforme les données en un modèle qui dit quels essais mener, et lesquels écarter | Conçoit, valide et livre le polymère qualifié |
| Où | Données et essais restent chez le client, IA seule, aucun nouveau matériau | Conception, synthèse et essais au laboratoire de Synboli, chimie du bore brevetée quand elle aide |
| Livré | Base de données, modèle entraîné, logiciel | Un polymère validé, jusqu'à 1 kg |
| Durée | Aucune durée annoncée | Échantillons testés en 2 à 3 mois, polymère optimisé en 6 à 9 mois |

N'attribue jamais à Perform des échantillons, une synthèse, une durée ou une montée en échelle.
Couleurs et pictogrammes : pose `.ton-perform` ou `.ton-discover` sur le bloc, puis `.sceau` pour le pictogramme (`#i-perform`, `#i-discover`) ; les règles ne citent que `--offre` et ses dérivés.

Vocabulaire : « Applications » pour les six domaines, « use cases » pour ce qu'une page Application détaille et pour l'étape 2 du constructeur.
Bascule de langue « EN / FR » dans l'en tête et le menu mobile : FR pointe vers `fr/<même page>` (`construire.py` remplace `{page}`).

**Modèle d'une page Application** (les six pages suivent le même, classes `ind-` de `industries.css`, interactions dans `industries.js`) :

1. Ouverture : fil d'Ariane Home, Applications, nom ; surtitre numéroté ; h1 ; chapô ; ligne de repère `ind-priorite` (« Priority in 2026 », « Aim », « Open field ») ;
   boutons « Describe … challenge » (`challenge.html#i=<id>&e=2`) et « See the use cases » ; figure (photo ou `.plaque` du dossier de presse) ; faits (use cases, familles)
2. Use cases (`#use-cases`) : liste et détail, quatre au moins, chacun avec familles de polymères, « Our approach » (ou « Open question » tant que rien n'est publié), propriétés visées, lien vers le constructeur
3. Approche : les deux innovations, la note de laboratoire, puis « Two ways to work with us » (Perform et Discover appliquées à l'application, bloc `ind-offre`)
4. Galerie « In this application » : deux figures légendées
5. Bandeau d'appel vers le constructeur, puis `nav.suite` « Previous application » et « Next application »

Les pages d'offre (classes `sol-` et `off-`, styles dans `offres.css`, visuels dans `offres.js`) suivent aussi un modèle commun : ouverture avec le visuel propre à l'offre (plan d'essais `data-plan`, spécification `data-cible`), pour qui, étapes et livrables, calendrier (Discover seulement), qui fait quoi, comparatif, premiers pas, renvoi vers l'autre offre.
Les données du constructeur (`assets/data/challenge.json`) portent les mêmes applications, use cases, familles et propriétés que les pages : modifie les deux ensemble.

---

## 1. Fichiers : qui fait quoi

| Fichier | Rôle | On le modifie ? |
|---|---|---|
| `assets/css/style.css` | Socle commun : variables, typographie, grille, composants, en tête, pied | Non : on réutilise ses classes |
| `assets/css/pages.css` | Composants des pages intérieures (section 7 de ce guide) | Non : on réutilise ses classes |
| `assets/css/sombre.css`, `assets/js/theme.js` | Thème sombre : variables redéfinies et rares exceptions, bascule entre les deux thèmes | Non |
| `assets/js/main.js` | En tête, panneaux Offers et Applications, menu mobile, fenêtre de maquette, apparitions, sommaire | Non |
| `assets/css/architecture.css`, `assets/js/architecture.js` | Chargés partout : en tête à sept entrées, bascule de langue, panneau des offres, lettre d'information (`.infolettre`, `data-infolettre`), actualités (`.actu`, `.actu-carte`, `data-actus`), marque `.a-completer` | Non |
| `outils/fragments/tete.html`, `entete.html`, `pied.html` | Parties communes recopiées par `construire.py` | Non |
| `index.html`, `assets/css/accueil.css`, `assets/js/accueil.js` | Accueil | Non |
| `assets/css/polymere.css`, `assets/js/polymere.js` | Visuels génératifs (voir `notes/polymere.md`) | Non |
| `challenge.html`, `challenge.css`, `challenge.js`, `challenge.json` | Constructeur de défi | Non |
| `assets/css/<page>.css`, `assets/js/<page>.js` | Ce qui est propre à ta page | Oui |

S'il manque un composant, écris le dans la feuille de ta page, avec des classes préfixées par le nom de la page
(`.techno-…`, `.solutions-…`). Ne recopie jamais une règle de `style.css` ou de `pages.css` : ajoute une classe à côté.
Si le manque est commun à plusieurs pages, signale le au lieu de dupliquer.

---

## 2. Squelette d'une page

Copie `gabarit-page.html` dans `maquette/` sous le nom de la page. Garde les trois repères vides et supprime les blocs inutiles.

```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<title>Page title | Synboli</title>
<meta name="description" content="Une phrase de 140 à 160 caractères, sans point final">
<meta property="og:title" content="Page title | Synboli">
<meta property="og:description" content="Une phrase plus courte">
<meta property="og:type" content="website">
<meta property="og:locale" content="en_GB">
<meta property="og:image" content="assets/img/partage.jpg">
<!-- tete --><!-- /tete -->
<link rel="stylesheet" href="assets/css/pages.css">
<link rel="stylesheet" href="assets/css/mapage.css">          <!-- si besoin -->
</head>
<body>                                                          <!-- <body data-sans-appel> masque l'appel final du pied -->
<!-- entete --><!-- /entete -->
<main id="content">
  … sections …
</main>
<!-- pied --><!-- /pied -->
<script src="assets/js/mapage.js" defer></script>              <!-- scripts de page : après le pied, toujours defer -->
</body>
</html>
```

- `<!-- tete -->` ajoute l'icône, la police préchargée, `style.css` et le petit script qui pose `.js`, et `.capture` si l'URL contient `?capture=1`.
- `<!-- entete -->` ajoute le lien d'évitement « Skip to content » vers `#content`, l'en tête, les panneaux Offers et Applications et le menu mobile.
- `<!-- pied -->` ajoute l'appel final, le pied nuit, la fenêtre de maquette, la pastille « Mockup », le sprite d'icônes et `main.js`.
- Le contenu principal est **toujours** `<main id="content">`, un seul par page.
- Une page a **un seul** `h1`, et ses titres se suivent dans l'ordre. Chaque `<section>` porte `aria-labelledby` vers son titre.
  Une section sans titre visible reçoit un titre `.visuellement-cache`.
- Titre de page : `Nom de la page | Synboli`. L'accueil est la seule exception.

Après chaque modification d'une page, d'une CSS ou d'un JS :

```bash
python3 synboli/outils/construire.py mapage.html    # remplit les repères, apostrophes ’, espaces insécables, ?v=empreinte
python3 synboli/outils/verifier.py mapage.html      # une page n'est finie que s'il ne signale rien
```

`construire.py` pose aussi `aria-current="page"` sur les liens des parties communes qui mènent à la page en cours (navigation, panneaux, menu mobile, pied).
Dans le corps de ta page, c'est à toi de le poser (fil d'Ariane, carte de la page dans `.industries-grille`).
Sur les six pages d'application, il marque aussi le bouton Applications avec un point carmin, et le bouton Offers sur les deux pages d'offre.

---

## 3. Rédaction, sans exception

Le site est en **anglais**. Ces règles valent pour tout le texte visible, et aussi pour `alt`, `title`, `aria-label`, `placeholder`,
`<title>`, `meta description`, `og:` et les textes de `assets/data/*.json`. `verifier.py` lit aussi les attributs `data-nom`, `data-detail`, `data-legende` et `data-texte`.

- **Aucun point.** Un paragraphe est une seule phrase, sans point final. Deux idées font deux `<p>`, ou une virgule, ou deux points.
- **Aucun tiret**, d'aucune sorte : « AI driven », « in silico », « time to market », « scale up », « fine tuned », « 2 to 3 months ».
- **Aucun** « … », « • » ou « · ». Pour séparer des éléments, utilise une liste : ses repères sont dessinés en CSS (`.liste-reperes`, `.liste-ligne`).
- **Aucun nombre décimal** : « 2 to 3 months », jamais « 2.5 ». Écris « €3,500,000 », jamais « €3.5M ».
- Les e-mails, les noms de domaine et les liens gardent leurs points : contact@synboli.com, jobs@synboli.com.
- Majuscule seulement en tête de titre (sentence case). Pas d'émoji, pas de point d'exclamation.
- Formules refusées par `verifier.py` : revolutionize, cutting edge, groundbreaking, unlock, harness, seamless, empower, game changer,
  unleash, delve, elevate, landscape, journey, deep dive, dive into, supercharge, transformative, synergy, leverage, world class,
  state of the art, next level, paradigm, tapestry, realm, embark, holistic, unparalleled, unrivalled, best in class, one stop,
  rest assured, we pride ourselves, look no further, navigate the, testament. Refusés aussi : « Discover » en tête de bouton,
  « Whether you », « It's not just », « More than just », « In today's ».
- Ton : celui d'un laboratoire sérieux. Des phrases courtes et concrètes, des verbes précis (design, synthesise, test, screen, predict, scale up),
  des noms de familles de polymères, de propriétés et d'applications réelles. L'accueil écrit à l'anglaise (synthesise, specialised) : garde cette orthographe.
- Apostrophe : écris `'` dans le code. `construire.py` la transforme en ’ et pose les espaces insécables (2 to 3 months, 50 g).
- **Faits : la liste fermée du brief, rien d'autre.** Pas de chiffre d'affaires, de nombre de brevets, de nombre de polymères criblés,
  de taux de réussite, de gain chiffré, de client, de citation, de témoignage, de partenaire industriel nommé.
  Le capital ne figure que dans les mentions légales. Une donnée qui manque se contourne, et se signale dans ton rapport comme « à faire valider ».
- Le texte visible est dans le HTML ou dans `assets/data/*.json`, **jamais écrit en dur dans le JS**.
  Un texte que le JS doit afficher se met dans un `<template>`, un attribut `data-…` ou un JSON.

---

## 4. Charte

### Couleurs

Palette officielle de Synboli : anthracite `#363537`, blanc, gris chaud `#625D5D`, gris clair `#D6D5D7`, acier `#759AAB`, carmin `#9F2436`,
cuivre `#D49C6A`, sable `#E4D7C5`, vert `#005348`, bleu nuit `#272836`. Tout le reste en est dérivé.

Les variables sont définies dans `style.css` (thème clair) et redéfinies dans `sombre.css` (thème sombre). Une couleur en dur ne s'adapte pas au thème : passe toujours par une variable.

| Variable | Clair | Sombre | Usage |
|---|---|---|---|
| `--encre` | `#272836` | `#f2f2f4` | Texte principal, titres, boutons pleins, filets forts |
| `--acier` | `#759aab` | `#759aab` | Bleu du logo : traits, points, aplats. **Jamais** pour du petit texte |
| `--acier-fonce` | `#4a6d7d` | `#a3c0cd` | Surtitres, liens, petit texte bleu (AA) |
| `--acier-profond` | `#1e3540` | `#cfdfe6` | Survol des boutons |
| `--papier` / `--givre` / `--brume` | `#f9f9f9` / `#f3f6f7` / `#e8eef1` | `#272836` / `#22232f` / `#363849` | Fond de page, fonds de section |
| `--surface` (et `--blanc`) / `--surface-2` | `#ffffff` / `#f3f6f7` | `#2f3141` / `#393b4d` | Cartes et champs, puis blocs posés sur une carte |
| `--carmin` | `#9f2436` | `#e8808c` | Texte d'alerte et accent **rare** |
| `--carmin-point` / `--carmin-plein` | `#9f2436` | `#e23e57` / `#9f2436` | Points, filets et nœuds / aplat sous un pictogramme blanc |
| `--texte-doux` / `--texte-pale` | `#625d5d` / `#706d73` | `#b9b8c0` / `#a5a4ae` | Texte secondaire, légendes / textes d'aide des champs |
| `--ligne` / `--ligne-forte` / `--ligne-tres` | encre à 13 %, 26 % et 6 % | encre à 13 %, 27 % et 6 % | Filets |
| `--champ-bord` | `#8a8c96` | `#7f8193` | Bord des champs et des cases (3:1) |
| `--nuit`, `--nuit-texte`, `--nuit-doux`, `--nuit-ligne` | `#272836`… | `#1b1c27`… | Sections nuit et pied, sombres dans les deux thèmes |
| `--craie`, `--acier-clair` | `#ffffff`, `#a9c3cf` | identiques | Blanc et accent sur les zones nuit |
| `--perform`, `--perform-fond`, `--perform-texte` | `#d49c6a`, `#f1e8db`, `#7d4f27` | `#d49c6a`, `#44372f`, `#e9c5a1` | Offre Perform : traits, blocs, texte |
| `--discover`, `--discover-fond`, `--discover-texte` | `#005348`, `#e2eeeb`, `#005348` | `#62b6a2`, `#1b3a3b`, `#a5d8cb` | Offre Discover : traits, blocs, texte |

Pour une transparence, utilise le triplet : `rgba(var(--encre-rgb), .12)`. `--blanc` est une surface, il fonce avec le thème : pour un blanc qui reste blanc, prends `--craie`.

**Thème clair ou sombre** : `<html data-theme="clair|sombre">`, posé avant le premier rendu par `outils/fragments/tete.html`, puis géré par `assets/js/theme.js`
(`SynboliTheme.appliquer(theme)`, bouton `data-theme-bascule`, événement `synboli:theme` sur `document`). Un visuel dessiné en JavaScript lit ses couleurs
dans les variables et se repeint à cet événement. Pour vérifier une page : `?theme=sombre&capture=1`.

Jetons utiles : `--marge` (marges latérales), `--gouttiere` (24 px), `--rayon` (6 px), `--pilule`, `--courbe` (cubic-bezier(.2,.7,.2,1)),
`--duree` (.7 s), `--entete-h` (76 px, 64 px sous 1080 px), `--section-y`, `--ombre-douce`.

Interdits visuels : dégradés violets ou néon, lueurs, cerveaux, robots, réseaux lumineux, glassmorphism, icônes remplies,
ombres lourdes, grands rayons sur les grands blocs, longs paragraphes centrés.

### Typographie

Figtree pour tout le texte, IBM Plex Mono (`.mono`) pour les étiquettes techniques : surtitres, numéros, légendes, unités, axes.

| Classe | Usage |
|---|---|
| `.titre-ouverture` | h1 de l'accueil uniquement |
| `.titre-page` | h1 d'une page intérieure |
| `.titre-section` | h2 d'une section |
| `.titre-l`, `.titre-m`, `.titre-s` | h2 secondaires, h3, h4 |
| `.chapo` | Paragraphe d'introduction (34em max) |
| `.texte` | Bloc de texte courant : `<div class="texte"><p>…</p><p>…</p></div>` |
| `.doux`, `.petit`, `.mono` | Texte secondaire, petit texte, étiquette mono en capitales |
| `.surtitre` + `.surtitre__num` | Libellé au dessus d'un titre : `<p class="surtitre"><span class="surtitre__num">03</span>Technology</p>` |
| `.legende` + `.legende__num` | Légende de figure : `<figcaption class="legende"><span class="legende__num">FIG 02</span><span>Caption</span></figcaption>` |

Dans un grand titre, `<em>` passe la seconde moitié en gris doux, ou en acier clair sur fond nuit :
`<h2 class="titre-section">From years <em>to months</em></h2>`. Ce procédé se garde pour les titres de section et la déclaration.

---

## 5. Grille et sections

```html
<section class="section section--givre" aria-labelledby="t-offres">
  <div class="conteneur conteneur--large">
    <div class="entete-section">
      <div class="entete-section__titre">
        <p class="surtitre"><span class="surtitre__num">02</span>Solutions</p>
        <h2 class="titre-section" id="t-offres">Two ways <em>to work with us</em></h2>
      </div>
      <div class="entete-section__texte"><p class="doux">Phrase d'introduction alignée en bas du titre</p></div>
    </div>
    …
  </div>
</section>
```

- **Conteneur** : utilise `.conteneur.conteneur--large` (1440 px), comme l'en tête et le pied, pour que tout s'aligne.
  `.conteneur` (1280 px) et `.conteneur--etroit` (860 px, pour la prose) existent aussi.
- **Grille** `.grille` : 4 colonnes sur téléphone, 12 dès 900 px. `.col-N` donne la largeur et `.debut-N` la colonne de départ.
  `.grille-2`, `.grille-3` et `.grille-4` donnent des colonnes égales.
- **Sections** : `.section` (papier), `--blanc`, `--givre`, `--brume`, `--nuit`. `--serree` réduit les marges et `--filet` pose un filet en haut.
  Pas deux fonds identiques à la suite (sinon, `--filet`). **Une seule section nuit par page au plus**, pour le moment fort.
- `.entete-section` place le titre à gauche (6 colonnes) et le texte à droite (5 colonnes). `.entete-section--pile` les empile.
- `.filet` et `.filet--fort` : filet horizontal seul. `.reperes` pose une croix fine à chaque coin d'une figure, comme sur un plan
  (`.reperes--nuit` sur fond sombre).

---

## 6. Composants communs (`style.css`)

**Boutons et liens**

```html
<div class="boutons">
  <a class="bouton" href="challenge.html">Submit a material challenge<svg class="icone icone--fleche" aria-hidden="true"><use href="#i-arrow"/></svg></a>
  <a class="bouton bouton--contour" href="technology.html">See the technology</a>
</div>
<a class="lien-fleche" href="perform.html">How Perform works<svg class="icone icone--fleche" aria-hidden="true"><use href="#i-arrow"/></svg></a>
<a class="lien" href="mailto:contact@synboli.com">contact@synboli.com</a>
```

Variantes : `.bouton--petit`, `--bloc` (pleine largeur), `--clair` et `--contour-clair` (sur fond sombre ; dans `.section--nuit`, c'est automatique).
`<a>` sert à naviguer, `<button type="button">` à agir. Un seul bouton plein par bloc. Les verbes sont précis : « Start the challenge builder », pas « Learn more ».

**Pastilles** : `<ul class="pastilles"><li class="pastille">Water resistant</li></ul>`. Variantes : `--pleine`, `--point` (point carmin, pour une priorité), `--nuit`.

**Cartes**

```html
<article class="carte carte--lien">
  <div class="carte__haut"><p class="carte__num">Offer 01</p><span class="pictogramme"><svg class="icone" aria-hidden="true"><use href="#i-flask"/></svg></span></div>
  <h3 class="titre-m">Polymer sample synthesis and testing</h3>
  <p class="carte__texte">Une phrase</p>
  <div class="carte__pied"><a class="carte__lien lien-fleche" href="perform.html">How it works<svg class="icone icone--fleche" aria-hidden="true"><use href="#i-arrow"/></svg></a></div>
</article>
```

Avec `.carte--lien`, toute la carte devient cliquable grâce à son `.carte__lien`, et l'anneau de focus entoure la carte.

**Listes** : `.liste-reperes` (petit anneau, comme un maillon de chaîne), `.liste-coches`, `.liste-filets` (lignes à filets),
`.liste-ligne` (en ligne, séparées par un filet vertical). Jamais de caractère de puce.

**Fiche technique** : un `<dl class="specs">` dont chaque ligne est `<div class="specs__ligne"><dt>Polymer family</dt><dd>Acrylics</dd></div>`.
`<p class="specs__titre"><span>Lab note 2026</span><span>Illustration</span></p>` se place juste avant. `.specs--mono` passe les valeurs en mono.

**Accordéons**

```html
<div class="accordeons">
  <details class="accordeon">
    <summary><span class="accordeon__num">01</span><span>Question in sentence case</span></summary>
    <div class="accordeon__corps"><p>Réponse</p></div>
  </details>
</div>
```

**Formulaires** : `.formulaire` > `.formulaire__ligne` (deux champs côte à côte dès 640 px) > `.champ` >
`<label class="champ__label" for="…">`, puis `.saisie` (sur un input, un select ou un textarea), puis `.champ__aide` ou `.champ__erreur`.
Pour une case ou un bouton radio : `<label class="choix"><input type="checkbox">Texte</label>`. Chaque champ a son `<label>`.
Un champ en erreur reçoit `aria-invalid="true"` et `aria-describedby` vers son message. Les formulaires n'envoient rien (maquette) : contact ouvre un `mailto:` prérempli.

**Postes** (carrières) : voir la section j de l'accueil. `.postes__entete` est la ligne d'en tête, `ul.postes` contient des `a.poste` faits de
`.poste__titre`, `.poste__infos` (trois `<span>`) et `.poste__fleche`.

**Figures et photos** : voir la section 9.

---

## 7. Composants des pages intérieures (`pages.css`)

Tous ces composants sont montrés en situation dans `gabarit-page.html`.

| Composant | Classe | À quoi il sert |
|---|---|---|
| Ouverture de page | `.ouverture-page`, `--visuel` | Le premier écran : fil d'Ariane, surtitre, h1, chapo, boutons, figure ou faits à droite |
| Fil d'Ariane | `nav.fil` > `ol` | `<li aria-current="page">` pour la page en cours. Le séparateur est dessiné en CSS |
| Trame | `.trame` | Fines colonnes de la grille en fond, effacées en haut et en bas. Premier enfant d'un bloc positionné |
| Faits clés | `dl.faits` > `.fait` (dt, dd) | Rangée de faits **de la liste fermée**. `style="--colonnes:3"` pour 3 colonnes |
| Sommaire | `.avec-sommaire` > `nav.sommaire[data-sommaire]` + `.avec-sommaire__corps` | Pages longues. Collant à gauche sur ordinateur, rangée de pilules sur téléphone. `main.js` marque la partie lue |
| Colonne latérale | `.avec-aside` > `.avec-aside__corps` + `.avec-aside__aside` | Texte sur 7 colonnes et colonne collante à droite (contact, coordonnées) |
| Duo | `.duo` > `.duo__texte` + `.duo__figure`, `--inverse`, `--haut` | Texte et figure côte à côte. `.duo + .duo` s'espace tout seul |
| Cadre de visuel | `.cadre-visuel`, `--carre`, `--chaine` | Accueille un `[data-polymere]`. Fond pointillé de repli tant que le script n'a pas dessiné |
| Étapes reliées | `ol.etapes` > `li.etape` (`.etape__noeud`, `__num`, `__titre`, `__texte`) | Étapes en chaîne de nœuds, verticales sur téléphone. `style="--n:3"`, `.etape--retenue` pour un nœud carmin |
| Use cases | `.applications` > `.applications__entete` + `article.application` | Use cases d'une application : nom et phrase, familles de polymères, propriétés visées |
| Tableau | `.tableau-defile` > `table.tableau` | Vraie table, avec défilement et ombres de bord sur téléphone. `.nombre`, `.tableau__accent` |
| Encart | `.encart`, `--trait`, `--nuit` + `.encart__titre` | Note de laboratoire, précision, renvoi |
| Déclaration | `.declaration` | Grande phrase éditoriale (« AI predicts, <em>our lab delivers</em> ») |
| Grille des applications | `ul.industries-grille` > `a.industrie-carte` | Les six applications. Sur une page d'application, pose `aria-current="page"` sur la carte de la page : elle s'efface |
| Personnes | `ul.personnes` > `li.personne` + `.monogramme` | Fondateurs : **aucune photo**, monogramme dans un double anneau |
| Coordonnées | `dl.coordonnees` | Adresse, e-mails, LinkedIn |
| Bandeau d'appel | `.bandeau`, `--nuit` + `.bandeau__titre` | Appel dans la page (« Describe a cosmetics challenge ») avant le pied |
| Suite de lecture | `nav.suite` > `a.suite__lien--precedent` et `--suivant` | Page précédente et page suivante en très grand. Les applications s'enchaînent dans l'ordre du menu |
| Prose | `.prose` | Mentions légales : h2 à filet, h3, listes à anneaux, `dl` en fiche |
| Page d'erreur | `.erreur` > `.erreur__grille` > `.erreur__code` + `.erreur__texte` | `404.html` : code en grands chiffres mono au trait |

Ouverture de page type :

```html
<section class="ouverture-page" aria-labelledby="titre-page">
  <div class="trame" aria-hidden="true"></div>
  <div class="conteneur conteneur--large ouverture-page__grille">
    <nav class="fil" aria-label="Breadcrumb"><ol><li><a href="index.html">Home</a></li><li aria-current="page">Technology</li></ol></nav>
    <div class="ouverture-page__texte">
      <p class="surtitre">Technology</p>
      <h1 class="titre-page" id="titre-page">Patented chemistry, <em>specialised AI</em></h1>
      <p class="chapo">Une phrase d'introduction</p>
      <div class="boutons">…</div>
    </div>
    <div class="ouverture-page__aside"> <!-- faits, encart ou figure --> </div>
  </div>
</section>
```

L'ouverture de page apparaît d'elle même au chargement (montée douce). N'y ajoute pas `data-revele`.

Ancres attendues par d'autres pages : `perform.html#compare` (panneau Offers),
`index.html#offers` et `index.html#applications` (fils d'Ariane), `news.html#<id de l'entrée>` et `news.html#newsletter` (accueil, société).
Le défilement vers une ancre tient compte de l'en tête collant (`scroll-padding-top` sur `html`).

---

## 8. Icônes

Le sprite est dans le pied (`pied.html`). Les icônes sont dessinées au trait de 1,5 px sur une grille de 24, sans remplissage.

```html
<svg class="icone" aria-hidden="true"><use href="#i-flask"/></svg>
```

Icônes disponibles : `i-arrow`, `i-arrow-up-right`, `i-chevron`, `i-plus`, `i-minus`, `i-close`, `i-check`, `i-mail`, `i-pin`, `i-linkedin`,
`i-copy`, `i-link`, `i-print`, `i-download`, `i-flask` (laboratoire, synthèse), `i-database` (données), `i-model` (graphe de nœuds, IA),
`i-factory` (industrialisation), `i-molecule`, `i-clock`, `i-filter`, `i-target`, `i-layers`, `i-shield`, `i-chain`, `i-loop`.

- Taille : `.icone` prend 1,25 em. Fixe une taille en px dans ton composant si besoin, sans toucher à l'épaisseur du trait.
- `.icone--fleche` avance de 4 px au survol d'un `.bouton` ou d'un `.lien-fleche`, et `.icone--diagonale` part en diagonale (lien externe, avec `i-arrow-up-right`).
- Dans un cercle : `<span class="pictogramme"><svg class="icone" …></svg></span>` (48 px).
- Une icône décorative porte `aria-hidden="true"`. Un bouton qui n'a qu'une icône porte un `aria-label`.
- Pas d'étincelle, pas de cerveau, pas d'icône remplie. Une icône qui manque se dessine dans le même style (trait 1,5, bouts ronds),
  en SVG dans la page, et se signale pour un ajout au sprite.

---

## 9. Photos et logos

Les photos du site actuel (`assets/img/photos/*.webp`) sont des images générées, presque toutes de **640 × 319 px**.
**Ces 640 × 319 ont des coins arrondis et gris, d'environ 36 px, dans l'image elle même.**
Trois photos sont carrées et sans coins : `laboratoire-chimistes` et `laboratoire-equipe` (596 × 596), `modelisation-ecran` (564 × 556).

- Une photo est toujours dans `.photo`, qui la recadre net (rapport 3/2 par défaut, `--4-3`, `--carre`, `--16-9`) et l'agrandit
  légèrement (`scale(1.06)`, `1.1` en 16/9) pour faire sortir les coins gris du cadre. Ne mets jamais un `<img>` de photo nu,
  et ne dépasse pas un rapport de 16/9 : plus large, les coins réapparaissent.
- Jamais plus de **560 px** de large à l'écran (c'est le `max-width` de `.photo`), jamais en plein écran, jamais en fond.
- Toujours les vraies dimensions (`width="640" height="319"` le plus souvent, voir `sources/images.txt`), un `alt` précis (ce que montre l'image, sans point), et `loading="lazy" decoding="async"`
  hors du premier écran. Une photo décorative ou doublée d'un texte (vignette dans un lien) porte `alt=""`.
- Une légende mono l'accompagne quand elle illustre un propos : `<figure class="figure"><div class="photo">…</div><figcaption class="legende">…</figcaption></figure>`.
- Les grands moments visuels sont portés par les visuels génératifs et la typographie, pas par les photos.

```html
<figure class="figure">
  <div class="photo photo--4-3"><img src="assets/img/photos/creme-solaire.webp" width="640" height="319" alt="Sunscreen spray bottle against a blurred beach" loading="lazy" decoding="async"></div>
  <figcaption class="legende"><span class="legende__num">FIG 02</span><span>Sunscreen sprays rely on film forming polymers</span></figcaption>
</figure>
```

Ouvre toujours l'image avant d'écrire son `alt` : décris ce qu'elle montre vraiment.

**Logos des partenaires** (`assets/img/partenaires/*.webp`) :
- sur fond clair, en niveaux de gris, opacité .7 et `mix-blend-mode: multiply`, puis en couleur au survol (voir `.partenaire` dans `accueil.css`) ;
- sur fond nuit, inversés en clair (voir `.pied__logos`).

Pas de logo pour Aquiti, Wind, Bpifrance, Falling Walls et Polymeris : on les cite en texte (voir la rangée `.jalons` de l'accueil).

---

## 10. Mouvement

Le mouvement est utile et calme. Rien ne doit gêner la lecture.

| Attribut | Effet |
|---|---|
| `data-revele` | Le bloc monte de 20 px et apparaît (0,7 s) quand il entre dans l'écran |
| `data-revele="fondu"` | Apparition sans déplacement (figures, photos) |
| `data-revele="trait"` | Un filet qui se dessine de gauche à droite |
| `style="--d:.1s"` | Décale l'apparition, pour échelonner 2 à 4 blocs voisins |

- Mets `data-revele` sur des **blocs** (une colonne de texte, une figure, une carte), pas sur chaque paragraphe ni sur les titres d'ouverture.
- `main.js` pose `.est-visible` une seule fois. Tu peux t'en servir dans ta CSS pour animer l'intérieur d'un bloc :
  `.js .mon-bloc.est-visible .barre { transform: none; }`.
- Survols : soulignement qui glisse (`.lien-fleche`), flèche qui avance, point carmin qui apparaît. Durées de 0,25 à 0,6 s, courbe `var(--courbe)`.
- Des nombres qui défilent seulement pour des nombres réels (2 to 3, 6 to 9). Jamais de lettres animées une à une, de parallaxe lourde ou de curseur personnalisé.
- **Capture et mouvement réduit.** Avec `?capture=1` (classe `.capture` sur `<html>`) ou `prefers-reduced-motion`, tout est à l'état final, tout de suite.
  Pas de fenêtre de maquette en capture. Toute animation que tu ajoutes doit respecter les deux :
  `.js:not(.capture) .x { animation: … }` ou `.capture .x { transition: none; }`, et teste `window.Synboli.capture` et `window.Synboli.reduit` en JS.

---

## 11. Visuels génératifs (`polymere.js`)

Le contrat complet est dans `notes/polymere.md`, avec une démo dans `notes/demo-polymere.html`. En résumé :

- Charge `assets/css/polymere.css` dans le `<head>` et `assets/js/polymere.js` (defer) après le pied. Le script monte tout seul chaque `[data-polymere]`.
- Quatre visuels : `champ` (accueil, fond clair), `boucle` (quatre nœuds, **fond nuit seulement**), `espace` (piloté par le défilement,
  **fond clair seulement** : sa zone cible est un aplat brume), `chaine` (séparateur, `data-ton="sombre"` sur fond nuit).
  `data-etape="1..4"` fige l'espace sur une étape quand il n'est pas piloté par des `[data-espace-etape]`.
- Les libellés d'axes viennent de la page : `<span data-repere="x">Glass transition</span>`, `<span data-repere="y">Tensile modulus</span>`.
- Le script ne fixe pas la mise en page : place le visuel dans un `.cadre-visuel` (pages intérieures). Celui ci donne la taille,
  garde un fond pointillé tant que rien n'est dessiné, et retire ses croix `.reperes` dès que le visuel a monté son dessin
  (`:has(.polymere__toile, .polymere__svg)`).

```html
<figure class="figure">
  <div class="cadre-visuel cadre-visuel--carre reperes">
    <div class="polymere polymere--espace" data-polymere="espace" data-etape="2" aria-hidden="true">
      <span data-repere="x">Property A</span><span data-repere="y">Property B</span>
    </div>
  </div>
  <figcaption class="legende"><span class="legende__num">FIG 02</span><span>Candidates ranked by predicted properties, illustration</span></figcaption>
</figure>
```

- **Chaque visuel est une illustration** : sa légende le dit (« …, illustration »), et aucun chiffre n'y est présenté comme un résultat.
- Le carmin reste rare : 2 ou 3 candidats retenus au plus, un seul atome par chaîne avec `data-accent="1"`.
- Un visuel génératif par écran au plus. Une page intérieure en compte un ou deux.

---

## 12. En tête, pied, fenêtre de maquette, JS commun

- **En tête** : collant. Il est transparent en haut de page, puis papier translucide avec un filet dès qu'on défile (`.est-defile`).
  Les boutons Offers et Applications (`data-mega`, panneau nommé par `aria-controls`) ouvrent chacun leur panneau, un seul à la fois : au survol avec une souris, au clic, au clavier.
  Échap le ferme et rend le focus. Sous 1080 px, le burger ouvre un menu plein écran qui garde le focus.
- **Pied** : appel final « Have a material challenge? » sur fond papier, puis pied nuit (navigation, coordonnées, lettre d'information, soutiens, « Legal notice » et « Privacy », signature).
  Le formulaire de la lettre n'envoie rien : `architecture.js` affiche le message de confirmation écrit dans le HTML.
  `<body data-sans-appel>` masque l'appel final : c'est utile sur `contact.html` et `challenge.html`, ou si ta page finit déjà par un `.bandeau`.
- **Fenêtre « Demonstration mockup »** : elle s'ouvre à la première visite de la session, et la pastille « Mockup » la rouvre. Rien de tout cela en capture.
- **API** : `main.js` expose `window.Synboli = { capture, reduit, survolFin, focusables, pieger, fermerMenu, fermerMega, ouvrirFenetre }`
  et émet `synboli:pret` sur `document`. Un script de page se lance ainsi :

```js
(function () {
  'use strict';
  function demarrer() { var S = window.Synboli || {}; /* … */ }
  if (window.Synboli) demarrer(); else document.addEventListener('synboli:pret', demarrer, { once: true });
})();
```

---

## 13. Accessibilité (AA)

- Focus visible partout : anneau de 2 px acier foncé, décalé de 3 px (déjà dans le socle, ne le retire jamais).
- Cibles tactiles d'au moins 44 px. Tout fonctionne au clavier.
- `aria-expanded` et `aria-controls` sur ce qui ouvre ou ferme quelque chose. `aria-current="page"` est posé par `construire.py` dans les parties communes, et à la main dans le corps de la page.
- Une table a ses `<th scope="col">` et `<th scope="row">`. Si elle défile, son enveloppe porte `role="region"`, un `aria-label` et `tabindex="0"`.
- Contraste : `--acier` n'est jamais une couleur de petit texte sur fond clair, utilise `--acier-fonce`.
- `.visuellement-cache` cache un texte à l'écran et le garde pour les lecteurs d'écran.

---

## 14. Avant de rendre la main

1. `construire.py` puis `verifier.py` sur tes pages : **rien à signaler**. Seules exceptions admises : les liens vers des pages pas encore écrites par un autre agent.
2. Captures Playwright à 1440 × 900 et 390 × 844, en pleine page avec `?capture=1`, après un défilement complet pour charger les images.
   Lance Chromium avec `args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader']` si la page a un visuel génératif.
   **Regarde chaque capture** et corrige ce qui n'est pas parfait : alignements, veuves dans les titres, photos mal recadrées, espaces vides.
3. Aucune erreur dans la console, et aucun débordement horizontal (`document.documentElement.scrollWidth <= innerWidth`, à 390 px aussi).
4. Vérifie aussi 768 px : c'est là que les grilles changent.
5. Pas de commit git, et tu ne touches qu'à tes fichiers.
