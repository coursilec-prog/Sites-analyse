# Guide de conception, maquette du Groupe GCM

Maquette statique du futur site du Groupe GCM (gcm-tp.fr) : travaux publics, démolition, environnement, Bouxwiller (Bas Rhin).
Tout est dans `gcm/maquette/`. Aperçu local : `python3 gcm/outils/serveur.py` puis http://localhost:8780

Lire d'abord `gcm/maquette/index.html` (l'accueil, la référence de ton et de mise en page), `gcm/gabarit-page.html`
(squelette d'une page intérieure) et `gcm/maquette/assets/css/style.css` (toutes les classes communes).

## 1. Règles de rédaction, sans exception

Le client a demandé un site qui ne « fasse pas IA ». Dans tout le texte visible, y compris `alt`, `title`, `aria-label`,
`placeholder`, `<title>`, `meta description` et `og:` :

- aucun point « . » : un paragraphe est une seule phrase sans point final ; plusieurs idées = plusieurs `<p>`, ou des virgules et deux points
- aucun tiret : ni « - » ni « – » ni « — » ; les mots composés s'écrivent avec une espace : « Bas Rhin », « rendez vous », « sous traitance », « au delà », « Saint Dié »
- aucun « … », « • » ou « · » : pour séparer des éléments, utiliser la classe `.liste-points` (les repères sont dessinés en CSS)
- les adresses e-mail, les noms de domaine et les liens gardent leurs points (gcmtp@gcmtp.fr)
- numéros de téléphone avec des espaces : 03 88 70 71 64
- pas de formules creuses (« Découvrez », « Plongez », « Notre expertise à votre service », « Bien plus qu'un… », « N'hésitez pas »), pas de superlatifs gratuits, pas d'émojis
- ton : direct, concret, technique, celui d'une entreprise de travaux publics alsacienne sérieuse ; des noms d'engins, des épaisseurs, des tonnes, des étapes réelles
- ne rien inventer qui engage l'entreprise : pas de chiffre d'affaires, pas de nom de client, pas de nom de chantier autre que Schiltigheim, pas de taille de parc d'engins chiffrée, pas d'horaires d'ouverture ; quand une donnée manque, formuler sans elle ou la signaler dans le README comme « à faire valider »
- les apostrophes s'écrivent ' dans le code, `construire.py` les transforme en ’ et pose les espaces insécables

`python3 gcm/outils/verifier.py` signale toute faute de rédaction, de structure, de lien, d'ancre ou d'image : une page n'est finie que s'il ne signale rien.

## 2. Ce que l'on ne modifie pas

Ces fichiers sont communs et tenus par le chef de projet : `assets/css/style.css`, `assets/js/main.js`, `outils/fragments/*`,
`outils/construire.py`, `outils/verifier.py`, `index.html`, `assets/js/accueil.js`, `assets/js/zone.js`.
S'il manque un composant commun, l'écrire dans la feuille de style de ses pages, avec des classes préfixées par le nom de la page ou du module.
Ne pas copier les règles de style.css : les réutiliser.

Chaque page commence par les repères `<!-- tete -->`, `<!-- entete -->`, `<!-- pied -->` du gabarit, laissés vides :
`python3 gcm/outils/construire.py` y recopie l'en tête, le menu, le pied, le sprite d'icônes, et versionne les CSS et JS.
Lancer `construire.py` après chaque modification de page, de CSS ou de JS.

## 3. Charte

Couleurs (variables CSS) : `--vert #17744d` (couleur du logo, boutons, accents), `--vert-fonce #115c3c` (survol, texte vert sur clair),
`--vert-profond #0d3a27` (sections vertes), `--vert-lumiere #8fd3b0` (accents sur fond sombre), `--vert-clair #e5efe9`, `--vert-pale #f1f6f3`,
`--anthracite #373c42` (titres, texte), `--nuit #1f2327` (sections sombres, pied), `--papier #f9f9f7` (fond), `--sable #f2f1ec`, `--blanc`,
`--alerte #b4462f`, `--ambre #c98a12`, `--texte-doux #5f656b`, `--ligne` (filets).

Polices : Dosis (titres, en capitales espacées, chiffres) et Raleway (texte, chiffres alignés activés). Petits rayons (4 px).
Motif propre à la marque : le coin coupé à 45° des chevrons du C (`.coupe`), les courbes de niveau (`assets/img/courbes.svg`), les repères carrés tournés.

Typographie : `.titre-xxl` (ouverture), `.titre-xl` (h1 des pages), `.titre-section` (h2), `.titre-l`, `.titre-m`, `.titre-s` (h3, h4),
`.surtitre` (petit libellé vert au dessus des titres), `.chapo` (paragraphe d'introduction), `.texte` (bloc de texte courant), `.petit`, `.discret`, `.nombre`.
Dans un titre, `<em>` passe la fin du titre en vert : `Trois sociétés, <em>un seul interlocuteur</em>`.

Mise en page : `.conteneur` (1320 px), `.conteneur--large` (1560 px, celui de l'accueil), `.conteneur--etroit`, `.section` (marges verticales),
`.section--blanc`, `.section--sable`, `.section--sombre`, `.section--anthracite`, `.section--vert`, `.entete-section`, `.entete-section--large`
(titre à gauche, chapo à droite), `.entete-section--centre`, `.grille-2/3/4`.

Composants : `.bouton` (+ `--petit`, `--grand`, `--clair`, `--contour`, `--fantome`, `--sombre`, `--bloc`), `.boutons`, `.lien-fleche`, `.lien`,
`.pastille` (+ `--contour`, `--sombre`, `--alerte`, `--clair`), `.carte`, `.carte__icone`, `.image` (+ `--4-3`, `--3-2`, `--16-9`, `--4-5`, `--carre`),
`.liste-coches`, `.liste-filets`, `.liste-points`, `.chiffre__valeur`, `.chiffre__texte`, `.accordeon` (details/summary), `.bandeau`,
`.champ`, `.champ__label`, `.champ__aide`, `.saisie`, `.formulaire`, `.formulaire__ligne`, `.choix` + `.choix__boite`, `.curseur` (range, variable `--p`),
`.segments` (boutons avec aria-pressed), `.rond` (bouton rond fléché), `.lockup` (monogramme + nom de société), `.citation`, `.certifs` + `.certif`.

Pages intérieures : `.ouverture` (photo sombre, `body data-entete="sur-image"`) ou `.ouverture--simple` (fond clair, `body` sans data-entete),
`.ouverture__chiffres`, `.fil` (fil d'Ariane), `.sommaire` + `.sommaire__liste` (ancres collantes), `.duo` (+ `--inverse`), `.duo__texte`, `.duo__media`,
`.duo__legende`, `.etapes` + `.etape`, `.encart` (+ `--alerte`, `--ambre`) avec `.encart__titre`, `.tableau` (+ `.tableau-defile`), `.galerie` +
`.galerie__item` (+ `--large`, `--moitie`), `.prestations` + `.prestation`.

Animations : `data-revele` (apparition, variantes `gauche`, `droite`, `zoom`, délai par `style="--d:.1s"`), `data-image-revele` sur un `.image`,
`data-compteur="180"` (compteur), `data-defileur` (piste horizontale) avec `data-defileur-prec` et `data-defileur-suiv` dans un parent `data-defileur-bloc`,
`video[data-ambiance]` (vidéo muette en boucle, pause hors écran) et `[data-video-pause]`. Tout est figé avec `?capture=1` et pour qui réduit les animations.

## 4. Icônes et logo

Sprite inclus dans chaque page : `<svg class="icone" aria-hidden="true"><use href="#i-NOM"/></svg>`.
Noms : fleche, fleche-gauche, externe, chevron, telephone, mail, lieu, horloge, plus, moins, croix, coche, info, alerte, lecture, pause,
telecharger, imprimer, lien, utilisateur, calendrier, camion, pelle, recyclage, bouclier, calque, cible, polygone, regle, batiment, feuille,
euro, poids, nuage, route, grille, plein-ecran, recherche, cle, casque, goutte, tuyau, partager. `.icone--fleche` glisse au survol d'un bouton.

Logo vectoriel (reconstruit à l'identique) : `<svg viewBox="0 0 253.65 100"><use href="#logo-gcm"/></svg>` prend la couleur du texte.
Fichiers : `assets/img/logo-gcm.svg` (vert), `logo-gcm-blanc.svg`, `logo-gcm-anthracite.svg`, `favicon.svg`.
Bloc société : `<span class="lockup"><svg class="lockup__logo" viewBox="0 0 253.65 100" aria-hidden="true"><use href="#logo-gcm"/></svg><span class="lockup__nom">Démolition</span></span>`

## 5. Photos (assets/img/photos, chacune en grand et en -640)

Toujours `width` et `height` réels, `alt` descriptif sans point, `loading="lazy"` hors écran, `srcset` avec les deux tailles.
Grand format : largeur indiquée ; version -640 : 640 px de large.

| fichier | grand | sujet |
|---|---|---|
| implantation-gps | 1600x900 | technicien GCM, station totale robotisée sur trépied, terrassement en plaine |
| releve-topographique | 1600x900 | noir et blanc, géomètre en gilet GCM, rue de village |
| godet-demolition | 1600x900 | noir et blanc, godet de pelle déversant des gravats |
| plateforme-concassage | 1600x900 | chargeuse, concasseur et stocks au bord d'un plan d'eau |
| crible-granulats | 1600x900 | crible mobile sur tas de granulats, ciel sombre |
| camion-granulats | 1600x900 | camion benne GCM et tas de granulats |
| siege-bouxwiller | 1600x900 | siège du groupe à Bouxwiller, façade jaune et grise, enseigne GCM |
| pose-canalisation | 1600x1069 | ouvrier GCM guidant une canalisation dans une tranchée blindée |
| regards-assainissement | 1600x1069 | pelle et ouvriers, regards d'assainissement en champ |
| tri-gravats | 821x695 | pelle jaune triant des gravats de démolition |
| demolition-hangar | 821x695 | pelle CAT démolissant un hangar à charpente métallique |
| zone-confinee | 821x695 | zone confinée de désamiantage, cloisons et balisage |
| chargement-semi | 821x695 | pelle Liebherr chargeant un camion bleu |
| voirie-centre-ancien | 821x695 | rue de centre ancien en travaux, bordures posées |
| demolition-pelle-rouge | 821x695 | pelle rouge de démolition, ouvrier en orange, gravats |
| demolition-grande-hauteur | 821x695 | pelle à grande hauteur rouge grignotant un immeuble |
| tri-manuel | 821x695 | ouvrier en gilet orange triant à la main dans les gravats |
| tranchee-buse | 821x695 | tranchée blindée, pose d'une buse béton |
| terrassement-regards | 821x695 | pelle en champ, regards béton, ouvriers |
| pose-bordures | 821x695 | mains gantées posant une bordure béton |
| cabine-pelle | 821x695 | conducteur dans la cabine d'une pelle Liebherr |
| descente-tuyau | 821x695 | canalisation descendue dans une tranchée, ouvrier GCM |
| tranchee-blindee | 821x695 | blindage de tranchée vu d'en bas, pelle au fond |
| camion-benne-gcm | 821x695 | camion benne blanc et bleu aux couleurs GCM |
| concasseur-mobile | 821x695 | concasseur mobile et pelle sur stock de gravats |
| cisaille-ferrailles | 821x695 | cisaille de démolition, ferrailles et béton |
| bras-pelle-gcm | 821x695 | bras de pelle jaune avec l'autocollant GCM, ciel bleu |
| operateur-desamiantage | 821x695 | opérateur en combinaison et masque retirant un matériau |
| immeuble-grignote | 821x695 | pelle à grande hauteur, immeuble à moitié démoli |
| pelle-terrassement | 960x721 | pelle Liebherr en terrassement, conducteur en cabine |
| concasseur-ciel | 960x721 | concasseur sur tas de granulats, ciel bleu |
| pelle-demolition-beton | 960x721 | pelle rouge Liebherr sur dalles de béton démolies |
| chantier-reseaux | 900x620 | chantier de réseaux, pelle jaune et ouvriers |
| criblage-ciel | 900x620 | crible et stocks de granulats recyclés, ciel bleu |
| pince-beton | 900x620 | pelle CAT avec pince de démolition sur béton |

Film : `assets/video/schiltigheim-film.mp4` (960x540, 50 s, démolition de l'ancien Simply Market à Schiltigheim, vue de drone,
pelle à grande hauteur rouge), boucle muette `schiltigheim-boucle.mp4` (1280x720, 18 s), affiches `assets/img/schiltigheim-affiche.webp` (1280x720)
et `schiltigheim-affiche-640.webp`. Texture : `assets/img/courbes.svg`. Carte fixe : `assets/img/zone-apercu.webp` (1600x833).

## 6. Scripts

`main.js` (chargé par le pied) expose `window.GCM` : `nombre(n, decimales)` (espaces insécables), `euros(n)`, `arrondiCommercial(n)`,
`icone(nom)`, `cree(balise, classe, texte)`, `fenetre(id, titre, html)` + `ouvrir(f)` / `fermer(f)` (fenêtre modale), `capture`, `reduit`.
Les scripts de page se placent après `<!-- /pied -->` avec `defer` ; s'ils démarrent avant main.js, écouter l'évènement `gcm:pret` sur document.
JavaScript sans dépendance (ES5 ou ES2017 simple), pas de bibliothèque externe hors MapLibre déjà fournie dans `assets/vendor/maplibre/`.
Aucune donnée n'est envoyée : les formulaires ouvrent un courriel prérempli (`mailto:`) ou affichent une confirmation de démonstration.
Le texte produit par les scripts suit les mêmes règles de rédaction (pas de point, pas de tiret).

## 7. L'entreprise (faits à utiliser, rien d'autre)

- SAS GCM, capital 217 500 €, TVA FR88398322248, Route d'Obermodern 67330 Bouxwiller (Bas Rhin), président GM GESTION SARL, hébergeur OVH
- téléphone 03 88 70 71 64, fax 03 88 70 77 71, gcmtp@gcmtp.fr, recrutement@gcmtp.fr
- fondé en 1994 par Georges Metzger, 180 collaborateurs, bureau d'études intégré « de la conception à la réalisation »
- GCM TP : travaux publics et transports, terrassement, voirie et réseaux divers (VRD), assainissement, transport, depuis 1994
- GCM Démolition : désamiantage, démolition, déconstruction, dépollution des sols ; bâtiments industriels, militaires et résidentiels
- GCM Environnement : concassage, revalorisation de matériaux inertes, location d'engins ; démarche environnementale certifiée JM Certification
- clients : entreprises générales, promoteurs immobiliers, collectivités locales (communes, Région, Eurométropole de Strasbourg), sociétés industrielles
- valeurs : « Tenir nos promesses, assumer nos responsabilités et gérer nos projets avec pragmatisme » ; qualité : « Fournir des services conformes aux attentes de nos clients dans le respect du choix, du conseil et de la qualité » ; compétence : « Proposer une prestation allant de la conception à la réalisation d'un projet grâce à la polyvalence de nos équipes » ; « Répondre à l'exigence de nos clients dans les standards du marché »
- certifications : ISO 9001, ISO 14001, ISO 45001, ISO 26000, MASE, Qualibat 1112 (démolition), Qualibat 1552 (traitement de l'amiante), badge Made in Alsace
- chantier réel nommé : démolition de l'ancien Simply Market à Schiltigheim (le film)
- offres (CDI temps plein, Bas Rhin) : conducteur d'engins guidage GPS H/F (pelle 25 à 30 t, CACES R482 catégorie B1, terrassement et VRD, RTT, véhicule, primes de déplacement, repas et heures supplémentaires, du lundi au vendredi) ; mécanicien H/F (atelier et chantier, engins de TP, BEP, Bac Pro ou BTS, véhicule de service et téléphone, repas et heures supplémentaires) ; opérateur de désamiantage H/F, urgent (formation SS3 obligatoire, débutant accepté avec une expérience du BTP, permis B, convention collective du Bâtiment, indemnités de petits et grands déplacements, panier, prime de congés payés, heures supplémentaires)
- repères réglementaires : repérage amiante avant travaux obligatoire pour les bâtiments dont le permis de construire est antérieur au 1er juillet 1997 ; plan de retrait transmis un mois avant le début des travaux à l'inspection du travail, à la CARSAT et à l'OPPBTP ; déclaration de projet de travaux et déclaration d'intention de commencement de travaux (DT et DICT) avant tout chantier près des réseaux ; permis de démolir selon la commune ; diagnostic produits, équipements, matériaux et déchets (PEMD) avant la démolition d'un bâtiment de plus de 1 000 m² de surface de plancher

## 8. Ancres attendues par l'accueil, l'en tête et le pied

- travaux-publics.html : terrassement, vrd, assainissement, transport
- demolition.html : desamiantage, demolition, deconstruction, depollution
- environnement.html : concassage, revalorisation, materiaux, location
- groupe.html : engagements (et idéalement histoire, valeurs)
- realisations.html : schiltigheim, reseaux, grande-hauteur, concassage, voirie, desamiantage, terrassement
- recrutement.html : conducteur-engins, mecanicien, operateur-desamiantage, candidature
- estimer.html lit les paramètres `?travaux=demolition|terrassement|voirie&surface=1200` envoyés par la simulation de l'accueil

## 9. Contrôles avant de rendre

1. `python3 gcm/outils/construire.py` puis `python3 gcm/outils/verifier.py page.html` : rien à signaler
2. captures Playwright à 1440x900 et 393x760, avec et sans `?capture=1`, relues une à une
   (`node /tmp/claude-0/s/700760771518/scratchpad/gcm/outils/capture.js URL sortie.png largeur hauteur plein`)
3. aucune erreur dans la console, aucun débordement horizontal sur mobile, cibles tactiles de 44 px, contrastes lisibles
4. un seul h1 par page, titres dans l'ordre, `alt` sur chaque image, `label` sur chaque champ, navigation au clavier possible
