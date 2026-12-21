# Visualisations génératives Synboli (polymere.js)

Fichiers :

- `maquette/assets/js/polymere.js` : les quatre visuels, sans dépendance, chargé en `defer`
- `maquette/assets/css/polymere.css` : tailles par défaut, repères textuels, styles SVG (boucle, chaîne)
- `notes/demo-polymere.html` : page de démonstration (servir `synboli/` puis ouvrir `/notes/demo-polymere.html`, ajouter `?capture=1` pour l'état figé)

```html
<link rel="stylesheet" href="assets/css/polymere.css">
<script src="assets/js/polymere.js" defer></script>
```

Le script monte tout seul chaque `[data-polymere]` présent au chargement. Le JS n'écrit aucun texte rédigé. Il ne dessine que des chiffres de graduation (0 à 100) et des numéros (01 à 04). Les libellés d'axes et de cibles sont lus dans les enfants `[data-repere]` fournis par la page, en anglais, sans point ni tiret, comme le reste du site.

## 1. Champ (ouverture de l'accueil, canvas)

```html
<div class="polymere polymere--champ" data-polymere="champ" aria-hidden="true">
  <span data-repere="x">Glass transition</span>
  <span data-repere="y">Tensile modulus</span>
  <span data-repere="legende">Illustration</span>      <!-- facultatif -->
  <span data-repere="cible">Candidate A</span>         <!-- facultatif, 0 à 3 -->
</div>
```

- Il remplit son conteneur. Par défaut il prend `width:100%`, `height:100%` et `min-height:320px`. Il est prévu pour environ 720×900 sur ordinateur et 390×420 sur téléphone.
- Le nombre de candidats est de 420 à 1200 selon la surface, soit la moitié sur téléphone.
- Le cycle dure 12 s :
  1. nuage qui respire ;
  2. front de balayage, les non-cibles s'estompent ;
  3. zone cible en pointillés qui se resserre, et les retenus se lient en chaînes ;
  4. 3 finales carmin (2 en compact), avec mire et ligne d'annotation numérotée ;
  5. retour au nuage.
- Avec un pointeur fin, la zone suit le pointeur avec inertie et les points proches s'écartent. L'écoute se fait sur `el.closest('section') || el`. Sur écran tactile, le cycle tourne seul.
- `data-repere="cible"` : textes des étiquettes d'annotation, dans l'ordre de haut en bas. Ces éléments sont masqués en CSS et dessinés dans le canvas. Sans eux, les étiquettes sont `01`, `02`, `03`.
- `data-graine` (facultatif, 7 par défaut) donne un autre tirage, toujours reproductible.

## 2. Boucle (section sombre, SVG)

```html
<div class="boucle__bloc" data-boucle-bloc data-actif="1">
  <div class="polymere polymere--boucle" data-polymere="boucle" aria-hidden="true"></div>
  <ol>
    <li data-boucle-etape="1">…</li>
    <li data-boucle-etape="2">…</li>
    <li data-boucle-etape="3">…</li>
    <li data-boucle-etape="4">…</li>
  </ol>
</div>
```

- Le visuel comporte quatre nœuds à pictogrammes de 1,5 px : base de données, graphe de nœuds, fiole et usine. Les trois premiers forment une boucle parcourue par une particule, avec un retour en pointillés de 3 vers 1. Le nœud 4 est en sortie, à droite de 3.
- Taille par défaut : `width:100%`, `max-width:520px`, `aspect-ratio:1`. Il tient en 340×340.
- Le visuel se dessine à l'entrée dans l'écran, quand 30 % est visible, puis la particule part.
- Les couleurs supposent un fond nuit (#0f171b). Elles sont lues dans `--nuit-texte` et `--acier-clair`, avec des valeurs de secours.

## 3. Espace (piloté par le défilement, canvas, fond clair)

```html
<div class="espace__bloc" data-espace-bloc>
  <div class="espace__visuel">  <!-- position: sticky, fourni par la page -->
    <div class="polymere polymere--espace" data-polymere="espace" aria-hidden="true">
      <span data-repere="x">Property A</span>
      <span data-repere="y">Property B</span>
      <span data-repere="legende">Illustration</span>
    </div>
  </div>
  <ol>
    <li data-espace-etape="1">…</li>   <!-- nuage virtuel dense -->
    <li data-espace-etape="2">…</li>   <!-- prédiction et classement, deux axes, front de Pareto, zone cible -->
    <li data-espace-etape="3">…</li>   <!-- quelques candidats synthétisés et testés : carrés encre, dont 3 carmin -->
    <li data-espace-etape="4">…</li>   <!-- retour d'expérience : flèches, le nuage se rapproche de la cible -->
  </ol>
</div>
```

- Les transitions sont continues avec le défilement. Chaque étape a un plateau stable autour de son centre.
- Taille par défaut : `width:100%`, `aspect-ratio:1`. Le collant (`sticky`) et la mise en page sont à la charge de la page. `notes/demo-polymere.html` montre un exemple qui marche à 1440 et à 390.
- `data-etape="1..4"` sur l'élément `.polymere--espace` force un état fixe, sans suivi du défilement. Cela sert pour une vignette ou une capture.
- `data-graine` est facultatif (5 par défaut).

## 4. Chaîne (séparateur ou carte, SVG)

```html
<div class="polymere polymere--chaine" data-polymere="chaine"
     data-maillons="14" data-graine="3" aria-hidden="true"></div>
```

| Attribut | Effet |
|---|---|
| `data-maillons` | Nombre de liaisons, de 3 à 80 (14 par défaut). Il est réduit tout seul si la largeur manque. |
| `data-graine` | Tirage déterministe : même graine, même dessin. |
| `data-ton="sombre"` | Traits acier clair, pour fond nuit. |
| `data-accent="1"` | Un atome carmin. À garder pour une ou deux chaînes par page. |
| `data-alignement="gauche"` | Aligne la chaîne à gauche. Par défaut elle est centrée. |

- La hauteur se règle en CSS, de 48 à 96 px (72 par défaut). L'échelle de la chaîne suit la hauteur.
- La chaîne se trace de gauche à droite à l'entrée dans l'écran, et se reconstruit au redimensionnement.

## Repères textuels `[data-repere]`

Les repères sont des enfants de `.polymere--champ` et `.polymere--espace`. Ils sont placés en CSS grâce aux variables que le script pose sur l'élément : `--pr-gauche`, `--pr-haut`, `--pr-droite` et `--pr-bas` (les marges du cadre du graphique).

- `x` : en bas à droite, au dessus de l'axe, suivi d'un filet.
- `y` : au dessus du cadre, aligné sur l'axe vertical.
- `legende` : au dessus du cadre, à droite.
- `cible` : non affiché, lu par le canvas du champ.

Style : mono 500 11px, capitales, interlettrage .1em, couleur `--texte-doux`. Sous 480 px de côté, le script pose `.est-compact` sur l'élément : les marges sont plus serrées et les repères passent en 10px.

## Étapes et événements (boucle, espace)

- La ligne de lecture est le centre de l'écran. Si le visuel est empilé au dessus des étapes (téléphone, visuel collant en haut), la ligne devient le milieu de la partie visible sous le visuel. Le texte actif reste donc lisible.
- L'étape la plus proche de cette ligne reçoit `est-actif`, et le bloc reçoit `data-actif="n"`.
- À chaque changement, le bloc émet `polymere:etape`, avec `event.detail.etape` égal au numéro de l'étape.
- Sans défilement, et en capture, l'étape 1 est active et tout est dessiné.

## Mouvement réduit et capture

L'état figé s'applique si `prefers-reduced-motion: reduce` est actif, si `html.capture` est présent ou si `?capture=1` est dans l'URL. Dans ce cas, chaque visuel dessine directement son plus bel état final, sans animation :

- champ : phase des finales annotées ;
- boucle : tous les tracés, particule posée ;
- espace : suivant l'étape active ;
- chaîne : entièrement tracée.

Le script pose alors la classe `est-fige`, qui coupe toutes les transitions.

## API

```js
Polymere.monter(el)    // monte un élément [data-polymere] ajouté après le chargement
Polymere.demonter(el)  // arrête et retire le visuel (observateurs, canvas ou SVG)
Polymere.mesures       // temps par image par type : { champ: { images, moyenne, max }, … } en ms
```

## Performances et robustesse

- Une seule horloge `requestAnimationFrame` sert tous les visuels.
- Un IntersectionObserver et un ResizeObserver sont partagés entre les visuels. Le rendu se met en pause hors écran et quand l'onglet est caché.
- La densité de pixels est plafonnée à 2. Les traits sont calés sur les demi pixels.
- Les points sont regroupés par style et par niveau d'opacité, soit une dizaine de tracés par image. Les axes du champ sont mis en cache hors écran.
- Temps mesurés sur Chromium sans écran (moyenne et maximum, en ms) : voir le compte rendu de vérification. Ils sont tous très en dessous des 16,7 ms d'une image à 60 im/s.

## Points à faire valider

- Les noms d'axes (`Glass transition`, `Tensile modulus`, `Property A`, `Property B`) sont des exemples fournis par la page. Les graduations de 0 à 100 sont illustratives et sans unité. Aucun chiffre n'est présenté comme un résultat, et chaque figure doit porter la mention `Illustration`.
- Le carmin est limité à 2 ou 3 finales dans le champ, à 3 carrés dans l'espace, au nœud actif de la boucle et à un atome par chaîne `data-accent`.
