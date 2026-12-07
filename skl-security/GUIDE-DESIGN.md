# SKL Security — guide du design system (maquette de refonte)

Maquette conçue par **Levan Olhesashvili**. Ce guide sert à toute personne (ou agent) qui ajoute une page.

## Arborescence

```
skl-security/
├── GUIDE-DESIGN.md          ← ce fichier
├── gabarit-page.html        ← squelette d'une page intérieure (en-tête + pied identiques à l'accueil)
└── maquette/                ← le site (statique, ouvrable tel quel)
    ├── index.html           ← accueil (référence visuelle — ne pas modifier sans raison)
    ├── prestations.html, evenements.html, estimateur.html, agence.html,
    │   recrutement.html, contact.html, mentions-legales.html, confidentialite.html
    └── assets/
        ├── css/style.css    ← design system commun (NE PAS MODIFIER depuis une page)
        ├── css/pages/*.css  ← styles propres à une page (un fichier par page, si besoin)
        ├── js/main.js       ← scripts communs (popup maquette, menu, onglets, formulaires démo…)
        ├── js/moteur-estimation.js ← moteur de calcul de l'estimateur (API window.SKLMoteur)
        ├── js/*.js          ← scripts propres à une page
        ├── img/, video/, fonts/
```

## Règles de construction

1. **Partir de `gabarit-page.html`** : copier le fichier dans `maquette/`, puis remplacer le titre, la meta description, le canonical, le fil d'Ariane, le héros et le contenu. Mettre `aria-current="page"` sur le bon lien de navigation (et seulement celui-là).
2. **Ne jamais modifier** `assets/css/style.css`, `assets/js/main.js`, `index.html` ou le gabarit. Un besoin de style spécifique va dans `assets/css/pages/<page>.css`, chargé **après** `style.css`.
3. Classes et variables CSS existantes d'abord. Nouvelles classes : nommage français, en kebab-case, préfixées par le nom de la page (`.presta-…`, `.agence-…`).
4. Chaque page intérieure commence par `.hero-page` (avec fil d'Ariane) et se termine par `.cta-final`, avant le pied de page.
5. Alterner les fonds de section : `section--blanc`, `section--ivoire`, `section--ivoire-2`, `section--sombre`, `section--sombre-2`. Jamais deux sombres d'affilée, sauf le `cta-final` qui suit une section claire.
6. Ajouter `reveal` (et `reveal--delai-1..4`) sur les blocs pour l'apparition au défilement.
7. Les formulaires sont **des démonstrations** : `<form class="formulaire" data-demo novalidate>` avec un bloc `.formulaire__succes` qui précise « Maquette : aucune donnée n'a été envoyée ». Aucun envoi réseau, aucun service tiers.
8. Aucune ressource externe : pas de CDN, pas de Google Fonts, pas de carte Google Maps intégrée, pas de traceur. Tout est local.

## Règles de contenu (impératives)

**Faits vérifiés et utilisables** :
- SKL Security, société de sécurité privée, siège au 254 rue Vendome, 69003 Lyon ;
- SIREN 980 440 960 ; gérante : Sheriane Ouaouicha (mentions légales uniquement) ;
- autorisation d'exercer n° AUT-069-2123-07-01-2024-094183, délivrée par le CNAPS ;
- mention obligatoire (art. L612-14 CSI) : « L'autorisation d'exercice ne confère aucune prérogative de puissance publique à l'entreprise ou aux personnes qui en bénéficient. » ;
- tous les agents sont titulaires de la carte professionnelle (CNAPS) et à jour de leurs qualifications ;
- disponibles 24h/24 et 7j/7 ; Lyon, Rhône-Alpes et toute la France ; particuliers et professionnels ; devis gratuit ;
- téléphone 07 44 53 92 50 (`tel:+33744539250`) ; e-mail contact@skl-security.fr ;
- prestations :
  - accueil, orientation et renseignement des visiteurs ;
  - contrôle des accès et filtrage ;
  - gestion des flux ;
  - surveillance des personnes, des biens et des lieux ;
  - accompagnement VIP ;
  - secours et assistance à personnes ;
  - agents bilingues sur demande ;
- événements : soirée d'entreprise, inauguration, manifestation sportive ou culturelle, salon professionnel, congrès, soirée étudiante, soirée privée ;
- valeurs :
  - professionnalisme : savoir-faire et savoir-être adaptés aux codes du luxe ;
  - efficacité, réactivité, discrétion ;
  - rigueur et respect de la déontologie ;
  - accompagnement en amont ;
- recrutement : candidature avec CV et copie de la carte professionnelle, par e-mail.

**Interdits** :
- inventer des chiffres (années d'expérience, nombre d'événements, de clients, d'agents), des références clients, des logos, des avis ou témoignages, des labels ou certifications ;
- affirmer des prestations non listées comme acquises (SSIAP, cynophile, vidéosurveillance, transport de fonds…). On peut les mentionner seulement comme « bon à savoir » réglementaire ;
- un ton anxiogène : on rassure, on ne fait pas peur.
- **CNAPS** : jamais « protection rapprochée », « garde du corps » ni « rapproché(e) ». La protection physique des personnes est une activité distincte, soumise à une autorisation spécifique et non cumulable. L'accompagnement VIP se décrit comme une présence de sécurité discrète pendant l'événement. L'accueil se présente toujours comme une mission de sécurité (filtrage, contrôle, orientation), jamais comme de l'hôtesse d'accueil. On écrit « sécurité des personnes et des biens » plutôt que « protection des personnes ».

**Ton** :
- vouvoiement, phrases nettes et élégantes ;
- vocabulaire du luxe et du service (discrétion, courtoisie, exigence, sérénité, sur-mesure) ;
- rassurant et concret : qui, quoi, comment.

**Typographie française** :
- espace insécable avant `: ; ? !` (`&nbsp;`) ;
- guillemets « » ;
- apostrophe typographique ’ ;
- « 24h/24 – 7j/7 ».

## Jetons (variables CSS)

Couleurs :

| Variable | Valeur | Usage |
|---|---|---|
| `--noir` | #0b0b0d | fond sombre |
| `--noir-2` / `--noir-3` | #121215 / #19191d | surfaces |
| `--ivoire` / `--ivoire-2` | #f7f4ee / #efe9df | fonds clairs chauds |
| `--encre` / `--texte` | #16171b / #2c2e34 | texte |
| `--gris` / `--gris-sombre` | #5d6068 / #a3a5ac | texte secondaire, sur clair et sur sombre |
| `--or` | #d3a148 | or de la marque, sur fond sombre |
| `--or-clair` | — | — |
| `--or-texte` | #8a6421 | or lisible sur fond clair |
| `--or-degrade` | dégradé | boutons, filets |

Polices :
- `--police-titre` : Cormorant Garamond (titres, citations, chiffres) ;
- `--police-texte` : Manrope (texte, interface).

## Composants disponibles (style.css)

Mise en page :
- `.conteneur` (option `.conteneur--etroit`) ;
- `.section` + fond ; option `.section--serree` ;
- `.filigrane` : emblème en filigrane, sur les sections sombres ;
- `.grille-2`, `.grille-3`, `.grille-4` ;
- `.split` (deux colonnes), `.split--inverse`, `.split--large-texte`.

Titres :
- `.eyebrow` (sur-titre doré avec filet) ;
- `.titre-xl` (h1), `.titre-l` (h2), `.titre-m`, `.titre-s` ; `<em>` = accent doré en italique ;
- `.chapo` (texte d'introduction).

En-têtes de section :
- `.entete-section` ;
- `.entete-section--centre` ;
- `.entete-section--duo` : titre à gauche, chapô à droite.

Boutons :
- `.btn` + `.btn--or` (action principale), `.btn--contour` (sur sombre), `.btn--contour-sombre` (sur clair), `.btn--noir`, `.btn--lien` ;
- tailles : `.btn--grand`, `.btn--plein` ;
- `.groupe-btn` ;
- flèche animée : `<svg class="icone icone--fleche"><use href="#i-fleche"/></svg>`.

Cartes :
- `.carte` (sur clair) ou `.carte carte--sombre` ;
- `.carte__numero`, `.carte__icone`, `.carte__titre`, `.carte__texte`, `.carte__lien` ;
- `.carte-photo` (image `<img>` + titre en bas).

Listes et citations :
- `.liste-check` (puces dorées) ;
- `.citation` (blockquote serif italique).

Faits et badges :
- `.faits` > `.fait` > `.fait__valeur` + `.fait__label` (faits réels uniquement) ;
- `.tag` (pastille) ;
- `.badges-confiance` > `.badge` (bandeau de 4 garanties).

Médias :
- `.media-cadre` (image avec cadre doré décalé), option `.media-cadre--gauche` ;
- `.media-cadre__legende`.

Interactifs :
- `.onglets` + `role="tablist"` / `role="tab"` / `role="tabpanel"` (géré par main.js) ;
- `.panneau` ;
- `.etapes` > `.etape` (méthode numérotée automatiquement, sur `<ol>`) ;
- `.faq` > `details` > `summary` + `.faq__reponse`.

Formulaires :
- `.formulaire` (2 colonnes), `.formulaire--sombre` ;
- `.champ`, `.champ--plein`, `.champ__erreur`, `.requis` ;
- `.choix` (pastilles radio ou checkbox dans un `fieldset`) ;
- `.case` (case à cocher) ;
- `.interrupteur` ;
- `.curseur` (input range, variable `--pct`) ;
- `.formulaire__pied`, `.formulaire__succes`.

Bandeaux et contact :
- `.contact`, `.contact__coord`, `.contact__ligne`, `.contact__carte` ;
- `.cta-final` (+ `.cta-final__media`) ;
- `.bande-recrutement` ;
- `.certificat` : numéro d'autorisation CNAPS.

Utilitaires : `.texte-or`, `.texte-centre`, `.mention`, `.petit`, `.sr-only`.

## Icônes

Sprite injecté par main.js. Utilisation : `<svg class="icone" aria-hidden="true"><use href="#i-NOM"/></svg>`.

Noms disponibles :
- `bouclier`, `check` ;
- `fleche`, `fleche-bas`, `chevron` ;
- `tel`, `mail`, `lieu`, `horloge`, `carte-pro`, `utilisateurs`, `utilisateur` ;
- `oeil`, `controle`, `flux`, `accueil`, `vip`, `secours`, `langues`, `calendrier` ;
- `entreprise`, `verre`, `trophee`, `diplome`, `ciseaux`, `salon`, `musique`, `eclat` ;
- `lune`, `radio`, `euro`, `imprimer`, `info`, `alerte` ;
- `plus`, `moins`, `fermer`, `menu` ;
- `document`, `cadenas`, `etoile`, `mallette`, `envoyer`, `voiture`, `boussole`, `cible`, `poignee`, `sablier`.

## Images (assets/img)

| Fichier | Taille | Sujet |
|---|---|---|
| agents-dos.webp | 1200×1014 | deux agents en costume, de dos, hall d'événement |
| agents-hall-salon.webp | 1280×720 | agents dans un grand hall (salons, congrès) |
| agent-accueil-cordon.webp | 500×415 | agent ouvrant un cordon rouge (accueil, VIP, inauguration) |
| agent-concert.webp | 800×533 | agent « Sécurité privée » de dos face à une scène |
| concert-foule.webp | 905×922 | foule de concert, confettis |
| agent-showroom-luxe.webp | 900×1134 | agent dans un showroom automobile de prestige |
| embleme-skl.webp / .png | 325×240 | emblème doré seul (fond transparent) |
| logo-skl-security.webp | 765×299 | logo complet, version pour fond sombre |
| logo-skl-security-sombre.webp | 765×299 | logo complet, version pour fond clair |
| og-skl-security.jpg | 1200×675 | image de partage |

Vidéo : `assets/video/hero.webm` et `hero.mp4`, poster `hero-poster.jpg`.

## Identifiants d'événements (liens vers l'estimateur)

`estimateur.html?evenement=ID&invites=N&alcool=0|1`, où ID vaut l'une des valeurs suivantes :
- `soiree-entreprise`
- `inauguration`
- `salon-congres`
- `sport-culture`
- `soiree-etudiante`
- `soiree-privee`
- `vip`
- `surveillance-site`

## Contrôle qualité avant de rendre une page

- `node /tmp/claude-0/s/700760771518/scratchpad/skl/outils/capture.js "http://127.0.0.1:8765/<page>.html?capture=1" <sortie.png> 1440 900` (ordinateur) et `… 390 844` (mobile). Le paramètre `capture=1` masque la popup « maquette ».
- Aucune erreur dans la console, aucun débordement horizontal sur mobile, aucun lien mort.
- Un seul `h1` ; une hiérarchie h2/h3 cohérente ; `alt` pertinent sur les images de contenu (`alt=""` si décoratives).
