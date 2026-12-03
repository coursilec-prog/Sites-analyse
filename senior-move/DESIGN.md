# Senior Move : spec de design unique

Tous les intervenants lisent ce fichier avant d'écrire une ligne. L'étalon de qualité est la page d'accueil (`site/src/pages/home.mjs`, `site/assets/css/pages/home.css`).

## 1. Le brief

- **Client** : Alexandre Steineur, coach sportif, marque SENIOR MOVE, Dieppe et Rouen.
- **Sa demande** : moderniser son site vitrine Wix, donner plus envie, « faire moins IA », développer le coaching pour les particuliers **et les établissements**.
- **Référence fournie** : maquette « Strikely, Sports Facilities Website » (`analyse/reference-pinterest.jpg`). On reprend ses codes : carte héros arrondie pleine photo, très grand titre en grotesque serrée, mot fantôme géant en bas du héros, pastilles de verre, grand mot seul (« FOMO » devient « 50 % »), cartes à coins coupés avec contour pointillé, rangées de pilules, raccourcis flottants.
- **Public** : des seniors (50 ans et plus) et leurs proches, puis des directeurs d'établissement. Donc gros textes, forts contrastes, grandes zones tactiles, téléphone toujours visible.

## 2. Règle éditoriale absolue

**Aucun point (.) et aucun tiret (- – —) dans les textes affichés.** Le build liste les violations (`node build.mjs`).

- Une idée par ligne : on remplace le point par un retour à la ligne (`<br>`) ou un nouveau paragraphe.
- Pas de mots composés à trait d'union : « rendez vous », « Seine Maritime », « mail » (pas e-mail), on reformule le reste (« bien être » devient « forme », « santé »).
- Pas d'heures ni de montants décimaux avec un point. Téléphone écrit `06 23 21 18 85`.
- Autorisés : virgule, deux points, point d'interrogation, barre oblique, apostrophe, %, €.
- Seules exceptions : l'adresse `contact@seniormove.fr` et les pages juridiques (mentions légales, CGV) reprises telles quelles (`legal: true` sur la page).
- Pas d'emoji, pas de lorem ipsum, **aucun chiffre ni fait inventé** : tout vient de `analyse/CONTENT.md` ou de `site/src/site.mjs`. Un texte d'accompagnement rédigé par nous reste descriptif et vérifiable.
- Ton : vouvoiement, phrases courtes, concret, chaleureux, jamais infantilisant.

## 3. Typographie

| Usage | Police | Réglages |
|---|---|---|
| Titres et texte | **Switzer** (auto hébergée) | titres 600, interlettrage de −0,045em à −0,03em, interligne 0,92 à 1 |
| Chiffres, étiquettes, bandeaux | **Barlow Condensed** (proche du logo) | 600 ou 700, capitales, interlettrage +0,06em à +0,09em pour les étiquettes |

Classes : `.h1` `.h2` `.h3` `.lead` `.label` `.num` `.tag` `.mute`. Corps à 18 px minimum (1.125rem). **Jamais de texte sous 16 px** (1rem), étiquettes comprises. Toute zone cliquable fait au moins 44 px de côté (`node tools/small.cjs <chemin>` liste les écarts).

## 4. Couleurs (jetons CSS, ne pas en ajouter)

| Jeton | Valeur | Usage |
|---|---|---|
| `--green` | `#263726` | vert de la marque, mesuré sur le site actuel |
| `--night` | `#131c16` | fonds très sombres, texte sur orange |
| `--paper` / `--paper-2` | `#f4f1ea` / `#e9e4d8` | fonds clairs |
| `--ink` / `--mute` | `#141c17` / `#55615a` | textes sur clair |
| `--mute-d` | `#b9c6bb` | texte secondaire sur vert |
| `--track` / `--track-2` | `#ea6338` / `#f5894f` | orange « piste d'athlétisme », aplats et pastilles (texte `--night` dessus) |
| `#bd4925` | | orange foncé pour le **texte** sur fond clair et pour les aplats portant du texte blanc |

Contraste AA obligatoire. Blanc sur `--track` interdit pour du petit texte.

## 5. Formes et composants (dans `base.css`)

- Rayons `--r` 14 px, `--r-lg` 28 px, `--r-pill`. Cartes de prix : `border-radius: 6px 44px 6px 44px` (clin d'œil aux cartes du site actuel).
- Coins coupés : classes `.cut` et `.cut-a` (variable `--cut`). Contour pointillé : attribut `data-notch` (dessiné en JS).
- `.btn` + variantes `--light` `--dark` (défaut) `--track` `--ghost` `--sm` : pilule avec pastille fléchée qui pivote. Helper `btn(label, href, { variant })`.
- `.chip`, `.glass` (verre avec repli opaque), `.tag` (marqueur `//` orange), `.link`, `.marquee`, `.prose`, `.form` (helper `form()`), `.phead` (helper `pageHead()`), `.cta` (helper `ctaBand()`), `.faq` (helper `faq([{ q, a }])`), `.shead` (en tête de section à deux colonnes).
- En tête flottant en pilule de verre, menu plein écran, raccourcis flottants à gauche (à partir de 1500 px), barre d'action fixe en bas sur téléphone.

## 6. Mouvement : le vocabulaire du sport

- **Le symbole du logo se trace** d'un seul trait (`mark('mark--draw')`).
- **La piste** : couloirs numérotés, lignes blanches, damier d'arrivée, remplissage lié au défilement (`data-scrub` expose `--p` de 0 à 1).
- **Le tableau d'affichage** : chiffres Barlow qui comptent (`data-count="50"`).
- **Le chrono** : anneau à moitié rempli pour l'avance immédiate.
- **La balle qui rebondit**, le bandeau défilant, la carte avec impulsions sur Dieppe et Rouen.
- Apparitions : `data-reveal` (variantes `left`, `zoom`), décalage avec `style="--i:1"`. **Ne jamais mettre `clip-path` sur l'élément observé.**
- Sobre, rapide, jamais gratuit. `prefers-reduced-motion` respecté partout.

## 7. Images

- Le site actuel n'a que des images générées par IA (sauf le portrait d'Alexandre). **On ne les reprend pas** : c'est précisément ce qui « fait IA ».
- On utilise de vraies photos sous licence CC0 (une série cohérente coach + senior, et des séances collectives), listées dans `site/src/data/credits.json`. Helper `img(nom, { alt, sizes, pos })`.
- Photos disponibles : `hero` `duo` `kine` `sante` `forme` `poids` `bilan` `geste` `pause` `etirement` `final` `pompes` `appui` `groupe-1` à `groupe-4` `plage` `blog` `coach`, logos `sap` `urssaf` `impots`, schéma `synthese-urssaf`.
- À terme : une vraie séance photo d'Alexandre avec ses clients (point à proposer au client).

## 8. Qualité exigée

- 0 débordement horizontal de 360 à 1920 px (`node tools/overflow.cjs <chemin> <largeur>`).
- 0 erreur console, 0 image cassée, 0 lien interne cassé, 0 élément `[data-reveal]` resté masqué après un défilement réel (`node tools/shot.cjs <chemin> <dossier> <largeur> <hauteur>`).
- Zones tactiles de 44 px minimum, focus visible, `alt` sur toutes les images, un seul `h1` par page, hiérarchie de titres propre.
- On **regarde** les captures à 1440 et à 390 px avant de dire que c'est fini.

## 9. Organisation technique

```
site/
├── build.mjs            node build.mjs  (SM_OUT=dossier pour une sortie isolée)
├── src/site.mjs         données : coordonnées, navigation, coachings, étapes, offres
├── src/lib.mjs          helpers (img, icon, mark, btn, tag, marquee, form, pageHead, ctaBand) et gabarit
├── src/data/*.json      logo, images, carte, crédits
├── src/pages/*.mjs      1 module par rubrique : export const pages = () => [{ path, title, description, body, css, js, theme, legal }]
├── assets/css/base.css  système de design (propriétaire unique)
├── assets/css/pages/    styles par rubrique
├── assets/js/main.js    interactions communes (propriétaire unique)
└── tools/               serve.mjs, shot.cjs, overflow.cjs, build-assets.py
```

`theme` : `photo` (en tête blanc posé sur une photo, accueil), `paper` (défaut, avec `pageHead()` sombre), `plain` (page sans bandeau sombre).
