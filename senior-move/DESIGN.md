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
| `#ad411d` | | orange foncé pour le **texte** sur fond clair et pour les aplats portant du texte blanc |

Contraste AA obligatoire. Blanc sur `--track` interdit pour du petit texte.

## 5. Formes et composants (dans `base.css`)

- Rayons `--r` 14 px, `--r-lg` 28 px, `--r-pill`. Cartes de prix : `border-radius: 6px 44px 6px 44px` (clin d'œil aux cartes du site actuel).
- Coins coupés : classes `.cut` et `.cut-a` (variable `--cut`). Contour pointillé : attribut `data-notch` (dessiné en JS).
- `.btn` + variantes `--light` `--dark` (défaut) `--track` `--ghost` `--sm` : pilule avec pastille fléchée qui pivote. Helper `btn(label, href, { variant })`.
- `.chip`, `.glass` (verre avec repli opaque), `.tag` (marqueur `//` orange), `.link`, `.marquee`, `.prose`, `.form` (helper `form()`), `.phead` (helper `pageHead()`), `.cta` (helper `ctaBand()`), `.faq` (helper `faq([{ q, a }])`), `.shead` (en tête de section à deux colonnes).
- En tête flottant en pilule de verre, menu plein écran, raccourcis flottants à gauche (à partir de 1500 px), barre d'action fixe en bas sur téléphone.

## 6. Mouvement : le vocabulaire du sport, un seul moteur

**Principe** : tout mouvement passe par le moteur de `assets/js/main.js` (une seule boucle `requestAnimationFrame` qui lit, lisse, puis écrit). Aucun script de page n'ajoute son propre écouteur de défilement. On n'anime que `transform`, `opacity` et `clip-path`. Jamais `top`, `left`, `width`, `height`, `margin`, ni de `filter: blur` animé.

### Ce que le moteur fournit (attributs HTML)

| Attribut | Effet |
|---|---|
| `data-reveal` (variantes `left`, `zoom`) | apparition douce, décalage avec `style="--i:1"` |
| `data-split` | titre dont les mots montent un à un derrière un cache (sur `h1`, `h2`, grandes phrases). Remplace `data-reveal` sur les titres. Préserve `<br>` et les `<span>` de couleur |
| `data-reveal="wipe"` | sur un cadre (`figure`, `div` avec `overflow: hidden`) : son enfant direct `img` se dévoile de bas en haut en se posant |
| `data-reveal="draw"` | pour un tracé SVG (`pulse()`), sans fondu |
| `data-parallax="0.12"` | translation lissée proportionnelle au défilement (variable `--py`). Sur une `img` dans un cadre à `overflow: hidden` (l'image est agrandie de 16 %). **Jamais sur un élément qui porte aussi `data-reveal`** |
| `data-scrub` (+ `data-scrub-start`, `data-scrub-end`) | expose `--p` de 0 à 1, **lissé**, pendant la traversée de l'écran. `data-scrub-raw` pour la valeur brute |
| `data-count="50"` | la valeur exacte monte derrière un cache. **Jamais de comptage** : aucun prix, aucun taux, aucun numéro faux ne s'affiche, même 200 ms |
| `data-tilt` | carte qui s'incline sous la souris (variables `--mx`, `--my` de −0,5 à 0,5), souris uniquement |
| `data-loop` | à poser sur tout élément animé en boucle : il est mis en pause hors écran (classe `is-off`) |
| `data-notch` | contour pointillé à coins coupés |
| `data-bar-away` | tant que ce bloc est à l'écran, la barre d'action mobile s'efface (automatique pour `form[data-form]` et `.cta`, et dès qu'un champ a le focus) |

Automatique partout : couloir de progression lissé, en tête en pilule (largeur fixe, seul le fond de verre change d'opacité), ancres dont seul le dernier écran est glissé, polices de repli réglées sur les métriques des vraies polices, menu qui s'ouvre en cercle depuis le bouton, rubrique en cours soulignée, boutons aimantés dont la flèche s'envole, bandeau défilant qui accélère avec le défilement, transitions entre pages (`@view-transition`), préchargement des pages au survol, formulaires guidés (message sous chaque champ, numéro mis en forme, coche).

### Pour les scripts de page : `window.SM`

```js
const { calm, fine, clamp, lerp, onFrame, track, wake, split, roll } = window.SM;
onFrame(({ y, v, vh, max }) => { /* appelé à chaque image active ; renvoyer true pour garder la boucle éveillée */ });
track(el);   // enregistre après coup un élément data-scrub ou data-parallax
wake();      // relance la boucle après un changement d'état
roll(el, 80); // change une valeur : l'ancienne sort par le haut, la nouvelle monte, sans valeur intermédiaire
```

`calm` vaut vrai si le visiteur a demandé moins d'animations : dans ce cas on affiche l'état final, sans mouvement. `fine` vaut vrai avec une souris.

### Le vocabulaire

- **Le symbole du logo se trace** d'un seul trait (`mark('mark--draw')`).
- **La piste** : couloirs numérotés, lignes blanches, damier d'arrivée, remplissage lié au défilement, **piste ovale avec un coureur** (`stadium()`).
- **Le tableau d'affichage** : chiffres Barlow qui comptent, tambours de chiffres.
- **Le chrono** : anneau à moitié rempli pour l'avance immédiate.
- **Le battement** : ligne de pouls qui se trace (`pulse()`), en séparateur.
- **La balle qui rebondit**, le bandeau défilant, la carte avec impulsions sur Dieppe et Rouen.

### Règles de qualité du mouvement

- Durées : 0,2 à 0,35 s pour un survol, 0,45 à 0,9 s pour une apparition, courbe `--ease-out`. Rien ne dépasse 1,8 s sauf un tracé.
- Une animation en boucle joue deux ou trois cycles puis se repose, ou porte `data-loop`.
- Une transition ne passe jamais par un état cassé : on ne fait pas varier en même temps la couleur du texte et celle de son fond.
- Une apparition ne retarde jamais la lecture : le texte principal d'un écran est lisible en moins de 0,6 s.
- **Ne jamais mettre `clip-path` ni `overflow: hidden` animé sur l'élément observé** (`data-reveal`), seulement sur un enfant.
- **Photo dévoilée** : dans un cadre `data-reveal="wipe"`, l'image est enveloppée dans `<span class="media">` (c'est l'enveloppe qui se dévoile). Une ou deux photos dévoilées par page, jamais de `filter` ni de `mix-blend-mode` sur une image qui bouge.
- **Contrôle au chargement** : `qa.cjs` mesure aussi le débordement avant tout défilement (un élément agrandi avant son apparition ne doit pas élargir la page).
- `node tools/fluid.cjs <chemin> <largeur>` : 0 tâche longue, 0 image au dessus de 50 ms, décalage cumulé sous 0,02.
- `prefers-reduced-motion` respecté partout (le moteur s'en charge pour ses propres effets, chaque page pour les siens).

## 7. Images

- Le site actuel n'a que des images générées par IA (sauf le portrait d'Alexandre). **On ne les reprend pas** : c'est précisément ce qui « fait IA ».
- On utilise de vraies photos sous licence CC0 (une série cohérente coach + senior, et des séances collectives), listées dans `site/src/data/credits.json`. Helper `img(nom, { alt, sizes, pos })`.
- Photos disponibles : `hero` `duo` `sante` `forme` `poids` `bilan` `geste` `pause` `etirement` `final` `pompes` `appui` `groupe-1` à `groupe-4` `plage` `blog` `coach`, logos `sap` `urssaf` `impots`, schéma `synthese-urssaf`.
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
├── src/lib.mjs          helpers (img, icon, mark, btn, tag, marquee, form, faq, pulse, stadium, pageHead, ctaBand) et gabarit
├── src/data/*.json      logo, images, carte, crédits
├── src/pages/*.mjs      1 module par rubrique : export const pages = () => [{ path, title, description, body, css, js, theme, legal }]
├── assets/css/base.css  système de design (propriétaire unique)
├── assets/css/pages/    styles par rubrique
├── assets/js/main.js    interactions communes (propriétaire unique)
└── tools/               serve.mjs, shot.cjs, overflow.cjs, small.cjs, qa.cjs, behave.cjs, fluid.cjs, links.mjs, measure.cjs
```

`theme` : `photo` (en tête blanc posé sur une photo, accueil), `paper` (défaut, avec `pageHead()` sombre), `plain` (page sans bandeau sombre).
