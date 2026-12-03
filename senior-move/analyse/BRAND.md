# Senior Move : identité actuelle et direction artistique retenue

Relevé fait sur seniormove.fr (Wix) le 3 décembre 2026, à partir du code servi et des captures de `captures-site-actuel/`.

## 1. Ce que la marque possède déjà

| Élément | Relevé | Ce qu'on en fait |
|---|---|---|
| **Nom** | SENIOR MOVE, écrit en capitales, « SENIOR » maigre et « MOVE » gras | conservé tel quel, redessiné en vectoriel (`site/src/data/logo.json`) |
| **Symbole** | une silhouette en mouvement tracée d'un seul trait continu, sans remplissage | c'est le meilleur actif de la marque : on le garde, et on l'anime (il se trace à l'écran comme une foulée) |
| **Couleur** | un seul vert très sombre `#263726` (54 occurrences dans le code de l'accueil), du blanc, des gris `#8f8f8f` `#e2e2e2` | le vert devient le socle, on lui ajoute un papier chaud et un orange « piste d'athlétisme » pour l'action |
| **Polices** | Lato Light et Lato pour presque tout, Poppins pour quelques titres, DIN Next Light par endroits, Helvetica dans les formulaires : quatre familles | deux familles seulement : Switzer (titres et texte) et Barlow Condensed (chiffres, étiquettes), cette dernière très proche du dessin du logo |
| **Formes** | cartes de prix aux angles asymétriques (deux coins très arrondis, deux coins presque droits) | repris comme signature des cartes d'offres (`6px 44px 6px 44px`) |
| **Logos de confiance** | Services à la personne, Urssaf, impots.gouv | conservés et mis en avant, ce sont de vraies preuves |
| **Photos** | une seule vraie photo : le portrait d'Alexandre. Toutes les autres images sont générées par IA (fichiers nommés « ChatGPT Image… », peaux lisses, mains et décors approximatifs) | portrait conservé. Images IA retirées : c'est exactement ce que le client appelle « faire IA » |
| **Ton** | vouvoiement, phrases courtes, beaucoup de capitales, promesse forte sur le prix (« moitié prix ») | même promesse, mêmes mots, sans capitales criées, sans fautes |

## 2. Ce qui donne l'impression « fait par une IA » aujourd'hui

1. **Les images** : visages trop lisses, lumière de studio partout, aucune photo prise sur le terrain.
2. **La ponctuation et le rythme** des textes : phrases calibrées, listes à puces symétriques, tirets, formules passe partout (« adapté à vos besoins et à votre rythme »).
3. **La mise en page** : blocs centrés empilés, mêmes marges partout, aucune hiérarchie (tous les titres de l'accueil sont des `h6`, il n'y a pas de `h1`).
4. **Les restes de gabarit** : lien Facebook qui pointe vers la page de Wix, mention « (à mettre en place si nécessaire) » dans les mentions légales, adresse `seniormove@contact.com`.
5. **L'absence de matière propre au métier** : rien n'évoque le sport, le mouvement, le terrain, Dieppe ou Rouen.

## 3. Direction artistique retenue

**Idée directrice : la piste.** Un coach, un couloir, une ligne de départ, une ligne d'arrivée. Tout le vocabulaire visuel vient du sport et sert le propos (avancer à son rythme, être accompagné).

- **Référence fournie par le client** (`reference-pinterest.jpg`, maquette « Strikely ») : carte héros arrondie pleine photo, très grand titre en grotesque serrée, mot fantôme géant, pastilles de verre, grand mot seul, cartes à coins coupés et contour pointillé, pilules, raccourcis flottants. Tous ces codes sont repris, avec les couleurs et le logo de Senior Move.
- **Couleurs** : vert de la marque `#263726`, nuit `#131c16`, papier `#f4f1ea`, orange piste `#ea6338` (et `#bd4925` pour le texte). Le vert reste dominant, l'orange est réservé à l'action et aux chiffres clés.
- **Typographie** : très grands titres serrés (Switzer 600), chiffres de tableau d'affichage (Barlow Condensed 700), corps à 18 px minimum pour un public de plus de 50 ans.
- **Mouvement** : le logo qui se trace, les couloirs de piste qui se remplissent au défilement, le damier d'arrivée, les compteurs, l'anneau de chrono à moitié plein pour les 50 %, la balle qui rebondit, la carte de Seine Maritime avec ses deux impulsions. Rien de gratuit, tout s'efface si le visiteur a demandé moins d'animations.
- **Photos** : une série cohérente de vraies photos (coach et senior en extérieur, séances collectives), libres de droits (CC0), créditées page `/credits`. À remplacer dès que possible par une séance photo d'Alexandre avec ses clients.
- **Écriture** : aucun point, aucun tiret. Une idée par ligne. Des mots simples. Le prix et le téléphone toujours visibles.

Le détail d'exécution (jetons, composants, règles) est dans `../DESIGN.md`.
