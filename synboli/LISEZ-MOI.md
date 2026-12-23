# Synboli, code de la maquette

Le site, le tableau de bord et les scripts qui les assemblent

## Voir la maquette sur son ordinateur

Il faut Python 3, déjà présent sur Mac et Linux

```
python3 outils/serveur.py
```

Puis ouvrir http://localhost:8790 pour le site en anglais, http://localhost:8790/fr/ pour le français et http://localhost:8790/dashboard/ pour le tableau de bord

Les pages ne s'ouvrent pas par double clic : les scènes en 3D et les données ont besoin d'une adresse http

## Les dossiers

| Dossier | Contenu |
| --- | --- |
| `maquette/` | Le site publié, pages anglaises à la racine |
| `maquette/fr/` | Les pages françaises, produites par les scripts, à ne pas modifier à la main |
| `maquette/dashboard/` | Le tableau de bord |
| `maquette/assets/css` et `js` | Les styles et les scripts, un fichier par sujet |
| `maquette/assets/vendor/` | Les bibliothèques : Three.js, GSAP et Lenis |
| `outils/` | L'assemblage des pages, la traduction, les contrôles |
| `demo/` | La préparation de la version à mettre en ligne |

## Changer un texte

1. Le texte anglais se change dans `maquette/<page>.html`, ou dans `outils/fragments/` pour l'en tête et le pied de page
2. Le texte français se change dans `outils/traductions/<page>.json`, ou dans `commun.json` quand il sert sur plusieurs pages
3. Relancer l'assemblage, puis le contrôle

```
python3 outils/construire.py
python3 outils/verifier.py
```

## Les couleurs et les thèmes

Les couleurs de la charte sont des variables au début de `maquette/assets/css/style.css`, d'abord le thème clair, puis le thème sombre

Le site et le tableau de bord s'ouvrent en clair, et chaque visiteur garde son choix sur son appareil

| Adresse | Effet |
| --- | --- |
| `?theme=clair` ou `?theme=sombre` | Force un thème |
| `?capture=1` | Fige les animations et masque la fenêtre d'accueil, pour les captures d'écran |

## Les scènes en 3D

`assets/js/socle3d.js` tient ce qui est commun à toutes les scènes : chargement à l'approche, pause hors de l'écran, qualité adaptée à l'appareil, image fixe si la 3D n'est pas disponible

L'ouverture de l'accueil est dans `scene3d.js` et `galaxie3d.js`

## Le tableau de bord

Dans la maquette, tout est enregistré dans le navigateur de la personne qui l'essaie : rien n'est envoyé, et le bouton de remise à zéro rend les données d'exemple

Pour le vrai site, le fichier `assets/js/magasin.js` est le seul à relier à une base de données

## Mettre en ligne

```
cd demo
sh preparer.sh
```

Le site compressé est alors dans `demo/public/`, à déposer chez n'importe quel hébergeur de fichiers, avec `vercel.json` pour Vercel. Il faut Node installé

Le lien de démonstration demande aux moteurs de recherche de ne pas le référencer : pour le vrai site, retirer `X-Robots-Tag` de `vercel.json` et la ligne `robots` de `preparer.sh`
