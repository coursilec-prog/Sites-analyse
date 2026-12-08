# SKL Security, guide du design system V2

Maquette de refonte conçue par **Levan Olhesashvili**. Ce guide sert à toute personne (ou agent) qui crée ou refait une page. La V2 reprend l’identité réelle de SKL relevée sur skl-security.fr : Montserrat partout, noir, blanc et or, angles droits, filets or de 1 px, aplats sans dégradé.

Référence visuelle : `maquette/index.html` (accueil) et `maquette/404.html`. Squelette à copier : `gabarit-page.html`.

## Arborescence

```
skl-security/
├── GUIDE-DESIGN.md          ← ce fichier
├── gabarit-page.html        ← squelette d’une page intérieure V2 (blocs communs exacts)
└── maquette/                ← le site statique
    ├── index.html, 404.html ← pages refaites en V2 (références)
    ├── prestations.html, evenements.html, agence.html, recrutement.html, contact.html,
    │   mentions-legales.html, confidentialite.html ← blocs communs V2, contenu V1 en attente de refonte
    ├── estimateur.html      ← géré à part (estimateur.css, estimateur.js)
    └── assets/
        ├── css/style.css    ← design system commun
        ├── css/pages/*.css  ← styles propres à une page, chargés après style.css
        ├── css/plan.css     ← module carte (chargé par plan.js, ne pas lier soi même)
        ├── js/main.js       ← scripts communs
        ├── js/moteur-estimation.js ← moteur de calcul (window.SKLMoteur)
        ├── js/plan.js       ← module carte (window.SKLPlan)
        ├── fonts/           ← Montserrat variable, Cormorant 700
        ├── img/, video/, data/, vendor/
```

## Règles de construction

1. Partir de `gabarit-page.html` : le copier dans `maquette/`, puis remplacer titre, meta description, canonical, fil d’Ariane, héros et contenu. Mettre `aria-current="page"` sur le lien de la page, dans la navigation principale et dans le menu mobile.
2. Ne pas modifier depuis une page `style.css`, `main.js`, `index.html` ni le gabarit. Un besoin propre à une page va dans `assets/css/pages/<page>.css`, avec des classes préfixées par la page (`.presta-…`, `.agence-…`).
3. Les blocs communs (en-tête, menu mobile, pied de page, barre mobile) sont identiques sur toutes les pages, au `aria-current` près. Les copier tels quels depuis le gabarit, sans les retoucher page par page.
4. Une page intérieure commence par `.hero-page` (fil d’Ariane, h1, chapô, actions) et se termine par `.cta-final` avant le pied de page. Un seul `h1` par page.
5. Fonds : noir (`section--noir`) et clair (`section--blanc`, `section--gris`) en alternance franche. Pas deux fonds noirs d’affilée, sauf `cta-final` suivi du pied de page.
6. Mises en page variées : une section ne reprend pas le modèle de la précédente. Composer avec les listes à filets, colonnes asymétriques, mosaïques de photos, grands aplats noirs. Éviter la suite sur titre, titre, chapô, grille de cartes.
7. Aucun sur-titre au dessus des titres de section. Le titre porte seul la section (partie légère et partie grasse).
8. Mouvement : survols courts (150 ms) et ce qui sert l’usage. Aucune apparition au défilement : la classe `reveal` de la V1 est neutralisée, ne plus l’ajouter.
9. Formulaires : démonstrations (`<form class="formulaire" data-demo novalidate>`), un bloc `.formulaire__succes` dit qu’aucune donnée n’est envoyée. Libellés au dessus des champs, cibles tactiles d’au moins 44 px.
10. Aucune ressource externe au chargement : pas de CDN, pas de Google Fonts, pas de traceur. Seule exception : le module carte, qui charge MapLibre (local) puis les fonds OpenFreeMap et les services IGN quand une carte s’affiche.
11. Accessibilité : repères `header`, `nav`, `main`, `footer`, focus visible (fourni par style.css), contraste AA, `alt` utile sur les images de contenu et `alt=""` sur les images décoratives, `prefers-reduced-motion` respecté.

## Règles de rédaction (bloquantes)

S’appliquent à tout texte visible : titres, boutons, libellés, placeholders, messages d’erreur, textes générés en JavaScript, `<title>`, meta description.

- Aucun point « . », même en fin de paragraphe ou de bouton. Phrases courtes, une idée par bloc. Deux idées : deux paragraphes, ou une virgule, ou « et ».
- Aucun tiret : ni « — », ni « – », ni « - » isolé, ni mot composé évitable (« sur mesure », « adresse mail », « liste de contrôle », « Auvergne Rhône Alpes »). Pas d’inversion à trait d’union dans les questions (« Vous travaillez aussi pour les particuliers ? » plutôt que « Travaillez-vous… »). Fourchettes : « de 350 à 480 € HT », « de 19 h à 2 h ». Horaires : « 24h/24 et 7j/7 ».
- Aucun point médian « · », aucune puce « • », aucun « … ».
- Exceptions : `contact@skl-security.fr`, le domaine, `AUT-069-2123-07-01-2024-094183`, les URL. Dans le pied de page, le numéro est dans `<span class="insecable">` pour ne pas se couper.
- Formules interdites : « codes du luxe », « à la hauteur », « n’hésitez pas », « en toute sérénité », « partenaire de confiance », « inoubliable », « sans compromis », « au cœur de », « incontournable », « l’excellence », « véritable », « expérience unique », « savoir faire unique », « nous mettons tout en œuvre », « de A à Z ». Pas de triade d’adjectifs, pas de slogan en deux temps avec deux points (seule exception : la signature réelle « Votre sérénité : notre mission », classe `.devise`), pas de question rhétorique.
- Ton : sobre, factuel, concret, vouvoiement. Une vraie société de sécurité qui parle à des organisateurs.
- Typographie française : espace insécable avant `: ; ? !` (`&nbsp;`), guillemets « », apostrophe ’, `&nbsp;` dans les nombres (`5&nbsp;000`) et entre un nombre et son unité.
- Particuliers : prix TTC. Professionnels : prix HT.

Faits utilisables : SKL Security, 254 rue Vendôme 69003 Lyon, SIREN 980 440 960, autorisation CNAPS n° AUT-069-2123-07-01-2024-094183, 07 44 53 92 50 (`tel:+33744539250`), contact@skl-security.fr, joignables 24h/24 et 7j/7, Lyon et toute la France, particuliers et professionnels, devis gratuit, agents titulaires de la carte professionnelle, agents bilingues sur demande. Missions : accueil, orientation et renseignement des visiteurs ; contrôle des accès et filtrage ; gestion des flux ; surveillance des personnes, des biens et des lieux ; accompagnement VIP ; secours et assistance aux personnes ; agents bilingues. Ne jamais inventer de chiffres, clients, avis, labels ou années d’expérience.

CNAPS : jamais « protection rapprochée », « garde du corps », « rapproché(e) », « escorte », « hôtesse », « police », « patrouille », « brigade », « milice ». L’accompagnement VIP est une présence de sécurité discrète sur le lieu de l’événement. Les postes de secours (DPS) relèvent des associations agréées : SKL se coordonne avec elles. Le pied de page de chaque page porte le numéro d’autorisation et la phrase « L’autorisation d’exercice délivrée par le CNAPS ne confère aucune prérogative de puissance publique à l’entreprise ou aux personnes qui en bénéficient » (sans point final), ainsi que la signature « Maquette conçue par Levan Olhesashvili ».

## Jetons (variables CSS de style.css)

| Variable | Valeur | Usage |
|---|---|---|
| `--or` | #d3a148 | couleur de marque : filets, boutons, icônes, accents sur noir |
| `--or-texte` | #8a6421 | petit texte doré sur fond clair (AA) |
| `--noir` | #000000 | fonds sombres |
| `--anthracite` | #222222 | second fond sombre, surfaces sur noir |
| `--blanc` | #ffffff | fond clair |
| `--gris-clair` | #f9f9f9 | second fond clair |
| `--ardoise` | #30353b | titres et texte sur clair |
| `--gris-sur-noir` | #a5a5a5 | petits textes sur noir |
| `--ligne-claire` | rgba(48, 53, 59, 0.16) | filets sur clair |
| `--ligne-sombre` / `--ligne-sombre-2` | blanc à 16 % / 30 % | filets sur noir |
| `--bord-champ` / `--bord-champ-sombre` | ardoise à 55 % / blanc à 45 % | contours de champ (contraste 3:1) |
| `--vert`, `--rouge`, `--rouge-sur-noir` | #2f7d55, #b4413a, #ff8a80 | états de formulaire |
| `--police` | Montserrat | tout le texte |
| `--police-marque` | Cormorant 700 | uniquement le nom « SKL SECURITY » (`.nom-marque`) |
| `--conteneur` / `--conteneur-etroit` | 1240 px / 860 px | largeurs utiles |
| `--gouttiere` | 20 à 40 px | marges latérales |
| `--section` | 72 à 136 px | marge verticale des sections |
| `--hauteur-entete` | 80 px (64 px sous 1100 px) | en-tête collant |
| `--hauteur-faits` | 6,5 rem | bandeau de faits sous le héros d’accueil |
| `--transition` | 150 ms ease-out | survols |

Couleurs de contexte : les composants lisent `--c-titre`, `--c-texte`, `--c-texte-doux`, `--c-ligne`, `--c-accent`, `--c-bord-champ`, `--c-erreur`, `--focus`. Valeurs claires par défaut, inversées dans les blocs sombres (`.section--noir`, `.section--anthracite`, `.hero`, `.hero-page`, `.cta-final`, `.pied`, `.entete`, `.menu-mobile`, `.barre-mobile`, `.maquette-modal`, `.mini-estimateur__resultat`, `.zones__carte`, `.formulaire--sombre`, `.theme-sombre`). Pour un nouveau bloc noir, ajouter `.theme-sombre` ; pour un bloc clair dans un bloc noir, `.theme-clair`.

Anciennes variables V1 (`--noir-2`, `--ivoire`, `--encre`, `--gris`, `--or-clair`, `--or-degrade`, `--police-titre`, `--rayon`, `--ombre`…) : conservées et reliées aux nouvelles valeurs pour les feuilles `pages/*.css` en attente de refonte. Ne pas les employer dans une page refaite.

## Typographie

- Montserrat variable (100 à 900), auto hébergée, préchargée : `<link rel="preload" href="assets/fonts/montserrat-latin.woff2" as="font" type="font/woff2" crossorigin>`.
- Titres en capitales, graisses mêlées : partie légère (300) puis partie grasse (`<strong>`, 700). Exemple : `<h2 class="titre-l">Le déroulé <strong>d’une mission</strong></h2>`. Jamais d’italique, jamais de point final.
- `.titre-xl` (h1, 32 à 60 px), `.titre-l` (h2, 26 à 42 px), `.titre-m` (20 à 26 px), `.titre-s` (16 px, 600, interlettrage 0,12 em).
- `.hero__titre strong` passe à la ligne : `<h1 class="titre-xl hero__titre">Sécurité événementielle <strong>à Lyon et partout en France</strong></h1>`.
- `.chapo` : texte d’introduction (17 à 19 px). Texte courant 16 à 17 px, interlignage 1,65, couleur ardoise sur clair.
- `.libelle` : petite étiquette en capitales (12 px, 600) pour un champ, une colonne, une donnée. Jamais au dessus d’un titre de section.
- `.devise` : signature « Votre sérénité&nbsp;: notre mission » en or, 600, interlettrage 3 px à 36 px. Une fois par page au plus (pied de page).
- `.nom-marque` : le nom « SKL Security » écrit en texte (Cormorant 700, capitales espacées).
- `.lien` (lien souligné dans un texte), `.mention` (petit texte), `.petit`, `.texte-or`, `.texte-centre`, `.insecable`, `.sr-only`.

## Composants (style.css)

Mise en page :
- `.conteneur`, `.conteneur--etroit` ;
- `.section` + `.section--blanc`, `.section--gris`, `.section--noir`, `.section--anthracite` ; option `.section--serree` ;
- `.grille-2`, `.grille-3`, `.grille-4` ; `.split`, `.split--large-texte`, `.split--inverse` ;
- `.flux` : bloc de texte libre (titre, paragraphes, boutons) avec un espacement régulier, par exemple dans une colonne de `.split` ;
- `.entete-section` (titre seul), `.entete-section--duo` (titre à gauche, texte court et `.btn--lien` à droite), `.entete-section--centre` (à réserver aux pages courtes).

Boutons et téléphone :
- `.btn` (52 px, capitales 13 px, 600, interlettrage 0,14 em, angles droits) + `.btn--or` (principal, fond or, texte noir), `.btn--contour` (contour or, sur noir), `.btn--contour-sombre` (contour noir, sur clair), `.btn--noir` (plein noir, sur clair), `.btn--lien` (lien d’action souligné) ; tailles `.btn--grand` (60 px), `.btn--plein` ; `.groupe-btn` ;
- flèche : `<svg class="icone icone--fleche" aria-hidden="true"><use href="#i-fleche"/></svg>` ;
- `.tel-cadre` > `.tel-cadre__numero` + `.tel-cadre__info` : le téléphone dans un cadre or, à côté de l’action principale ; `.tel-cadre--plein` en pleine largeur ;
- `.entete__tel` (en-tête), `.pied__tel` (pied), `.cta-final__tel` (grand numéro en or du bandeau final).

Héros :
- accueil : `.hero` > `.hero__media` (vidéo) + `.hero__contenu` > `.hero__titre`, `.hero__accroche`, `.hero__actions` ; suivi de `.bandeau-faits` > `.bandeau-faits__liste` > `.bandeau-faits__item` (faits séparés par des filets or verticaux) ;
- pages intérieures : `.hero-page` (+ `.hero-page__media` pour une photo voilée), `.fil-ariane` ;
- page d’erreur : `.page-erreur`, `.page-erreur__grille`.

Composants éditoriaux :
- `.liste-filets` : liste ouverte par un filet or, éléments séparés par un filet fin ;
- `.liste-missions__item` > `.liste-missions__nom` (h3 avec lien, toute la ligne cliquable), `.liste-missions__texte`, `.liste-missions__fleche` ; dans `.missions__grille` (`.missions__intro` collante à gauche) ;
- `.liste-points` : sur `.liste-filets`, chaque `li` porte un `h3` en capitales à gauche et un `p` à droite (empilés sous 720 px) ;
- `.liste-liens` : liens en capitales avec flèche, sur `.liste-filets` ;
- `.mosaique` > `.mosaique__item` (`--large` 6 colonnes sur 2 rangs, `--haute` 3 colonnes sur 2 rangs, `--large-basse` 6 colonnes) > `.mosaique__lien` > `img` + `.mosaique__legende` > `.mosaique__nom`, `.mosaique__detail` (légende en aplat noir dans l’angle, or au survol) ; `img.cadrage-scene` recadre une photo vers le haut ;
- `.deroule__etapes` (`<ol>`, trois colonnes séparées par des filets or verticaux, sans numéros) > `.deroule__etape` > `.deroule__titre` + `.deroule__liste` ;
- `.zones__grille` > `.zones__carte` (cadre de carte, repli statique `.zones__repli` avec `.zones__anneau--1..3`, `.zones__point`, `.zones__repere`) + `.zones__texte` > `.zones__liste`, `.zones__adresse` ;
- `.faq` > `details` > `summary` + `.faq__reponse` ; mise en page `.faq-accueil__grille`, `.faq-accueil__intro`, `.faq-accueil__contact`.

Formulaires :
- `.formulaire` (deux colonnes), `.formulaire--sombre` ; `.champ`, `.champ--plein`, `.champ__erreur`, `.requis`, `.facultatif` ;
- `.choix` (radios ou cases en segments carrés dans un `fieldset`), `.case`, `.interrupteur` (+ `.interrupteur__piste`, `.interrupteur--clair`), `.curseur` (`input type="range"`, variable `--pct`, `.curseur--clair`) ;
- `.formulaire__pied`, `.formulaire__succes`.

Mini estimateur (accueil) : `.mini-estimateur[data-mini-estimateur]` > `.mini-estimateur__saisie` (`.segments` > `.segment`, `.champ-invites[data-invites-champ]`, `.curseur[data-invites-curseur]`, `.graduations` > `[data-graduation]`, interrupteur `name="alcool"`) + `.mini-estimateur__resultat` (`[data-sortie-total]`, `[data-sortie-unite]`, `[data-sortie-composition]`, `[data-sortie-niveau]`, `[data-sortie-budget]`, `[data-sortie-base]`, `[data-lien-estimateur]`, `[data-annonce]`). `data-si-resultat` et `data-sans-resultat` règlent l’affichage avant et après calcul. Le calcul vient de `SKLMoteur.estimationRapide({ evenement, invites, alcool })` ; le libellé brut du moteur n’est jamais affiché.

Bandeau final et pied : `.cta-final` (+ `.cta-final__media`, `.cta-final__grille`, `.cta-final__texte`, `.cta-final__tel`, `.cta-final__info`, `.cta-final__actions`) ; `.pied` (+ `__entete`, `__logo`, `__colonnes`, `__titre`, `__liste`, `__tel`, `__recrutement`, `__legal`, `__bas`, `__copyright`), `.signature`, `.signature__nom`.

Fenêtre maquette : `.maquette-modal` et `.pastille-maquette` sont créées par main.js. Rien à écrire dans les pages.

Compatibilité V1 (section 13 de style.css) : `.eyebrow`, `.carte`, `.carte-photo`, `.media-cadre`, `.liste-check`, `.citation`, `.faits`, `.tag`, `.badges-confiance`, `.onglets`, `.panneau`, `.etapes`, `.contact`, `.tel-fort`, `.bande-recrutement`, `.certificat`, `.zones-visuel`, `.zone`, `.bandeau-legal` restent stylées pour les pages V1. Elles sont alignées sur l’identité (aplats, angles droits, pas de numéros) mais ne doivent pas servir dans une page refaite, sauf `.onglets` et `.panneau` (accessibles) et `.liste-check` sur une liste d’exigences.

## Blocs communs

Le balisage exact de l’en-tête, du menu mobile, du pied de page et de la barre mobile est dans `gabarit-page.html` (commentaires « bloc commun »). Il est identique dans toutes les pages du dossier `maquette/` sauf `estimateur.html`, qui garde pour l’instant le bandeau légal, l’en-tête et le pied de page de la V1 (style.css les prend toujours en charge, classes `.bandeau-legal`, `.pied__haut`, `.pied__marque`, `.pied__devise`, `.pied__contact`). Pour l’aligner, remplacer ces blocs par ceux du gabarit.

En résumé :
- En-tête `header.entete` : logo (`alt="SKL Security, accueil"`), `nav.nav-principale` (Prestations, Événements, L’agence, Recrutement, Contact), `a.entete__tel` (numéro en or, réduit à une icône sous 1180 px), `a.btn.btn--or.entete__cta` « Estimer mon dispositif » (masqué sous 640 px), `button.bouton-menu`. L’en-tête est transparent sur le héros et devient noir au défilement (`.entete--opaque`, géré par main.js).
- Menu mobile `div.menu-mobile#menu-mobile` : liens en capitales séparés par des filets, action principale et `.tel-cadre--plein`.
- Pied `footer.pied` : logo et devise, colonnes Contact, Prestations, SKL Security, Rejoindre nos équipes, bloc légal (numéro CNAPS, phrase L612-14, SIREN et adresse), bas de page (année, liens légaux, signature).
- Barre mobile `nav.barre-mobile` (sous 720 px, visible après 480 px de défilement) : « Appeler » et « Estimer mon dispositif ».

Scripts en fin de `body` : `assets/js/main.js` (toujours, en `defer`), `assets/js/moteur-estimation.js` avant main.js si la page calcule, `assets/js/plan.js` si la page contient une carte.

## Comportements de main.js

- Sprite d’icônes injecté une fois : `<svg class="icone" aria-hidden="true"><use href="#i-NOM"/></svg>`.
- Fenêtre « maquette » à la première visite de la session (clé `skl-maquette-vue`), puis pastille après 560 px de défilement. `?capture=1` dans l’adresse empêche la fenêtre de s’ouvrir.
- En-tête opaque après 40 px, menu mobile (focus piégé, Échap), barre mobile, vidéo du héros en pause hors écran et figée si `prefers-reduced-motion`.
- Onglets `role="tablist"` (flèches, Début, Fin), formulaires `form[data-demo]` (validation, message de succès), mini estimateur `[data-mini-estimateur]`, année courante `[data-annee]`.

## Carte

Module `assets/js/plan.js` : `<div class="plan" data-plan="zones|adresse|lieu" data-theme="clair|sombre" aria-label="…"></div>`. Le préfixe de classes `plan` lui est réservé. Sur l’accueil, la carte est posée dans `.zones__carte`, qui lui donne sa taille (`.zones__carte > [data-plan]` remplit le cadre) et affiche le repli statique tant qu’elle n’est pas chargée. Ne pas styler l’intérieur de la carte depuis style.css.

## Icônes

Noms disponibles : `bouclier`, `check`, `fleche`, `fleche-bas`, `chevron`, `tel`, `mail`, `lieu`, `horloge`, `carte-pro`, `utilisateurs`, `utilisateur`, `oeil`, `controle`, `flux`, `accueil`, `vip`, `secours`, `langues`, `calendrier`, `entreprise`, `verre`, `trophee`, `diplome`, `ciseaux`, `salon`, `musique`, `eclat`, `lune`, `radio`, `euro`, `imprimer`, `info`, `alerte`, `plus`, `moins`, `fermer`, `menu`, `document`, `cadenas`, `etoile`, `mallette`, `envoyer`, `voiture`, `boussole`, `cible`, `poignee`, `sablier`. Pas d’icône dans un cercle, pas de grille d’icônes décoratives.

## Images (assets/img)

| Fichier | Taille | Sujet |
|---|---|---|
| agents-dos.webp | 1200×1014 | deux agents en costume, de dos, hall d’événement |
| agents-hall-salon.webp | 1280×720 | deux agents dans un grand hall (salons, congrès) |
| agent-accueil-cordon.webp | 500×415 | agent tenant un cordon (accueil, soirées privées) |
| agent-concert.webp | 800×533 | agente « Sécurité privée » de dos face à une scène |
| concert-foule.webp | 905×922 | foule de concert, confettis |
| agent-showroom-luxe.webp | 900×1134 | agent dans un showroom automobile |
| embleme-skl.webp | 325×240 | emblème doré seul |
| logo-skl-security.webp | 765×299 | logo pour fond sombre |
| logo-skl-security-sombre.webp | 765×299 | logo pour fond clair |
| og-skl-security.jpg | 1200×675 | image de partage |

Vidéo : `assets/video/hero.webm`, `hero.mp4`, poster `hero-poster.jpg`. Photos plein cadre, sans arrondi ni ombre ; le traitement sombre vient du voile noir uni des héros et de `filter: brightness()` dans la mosaïque.

## Identifiants d’événements (liens vers l’estimateur)

`estimateur.html?evenement=ID&invites=N&alcool=0|1` avec ID parmi `soiree-entreprise`, `inauguration`, `salon-congres`, `sport-culture`, `soiree-etudiante`, `soiree-privee`, `vip`, `surveillance-site`.

## Contrôle qualité avant de rendre une page

- `node /tmp/claude-0/s/700760771518/scratchpad/skl/outils/qa.js <dossier maquette> http://127.0.0.1:8765 "" page.html` : erreurs console, débordements à 1440 et 390 px, liens morts, h1 unique, mentions obligatoires, mots interdits.
- `node /tmp/claude-0/s/700760771518/scratchpad/skl/outils/qa-style.js <dossier maquette> http://127.0.0.1:8765 page.html` : doit afficher « Tout est conforme ».
- Captures Playwright à 1440×900, 1366×768 et iPhone 13, en ajoutant `?capture=1` à l’adresse. L’action principale et le téléphone doivent être visibles sans défilement.
