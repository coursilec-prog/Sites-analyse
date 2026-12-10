# Maquette du Groupe GCM

Proposition de refonte du site gcm-tp.fr pour le Groupe GCM (Bouxwiller, Bas Rhin) : GCM TP, GCM Démolition et GCM Environnement.
Le logo, les couleurs (#17744d, #373c42, #f9f9f7) et les polices (Dosis, Raleway) sont ceux du site actuel.

Lien de démonstration : https://gcm-maquette.vercel.app (non référencé par les moteurs de recherche)

## Pages

| Page | Contenu |
|---|---|
| `index.html` | Accueil : film du chantier de Schiltigheim, trois sociétés, boucle des matériaux, simulation express, réalisations, zone d'intervention avec temps de route, engagements, carrières |
| `estimer.html` | Estimateur de chantier sur la carte : parcelle, bâtiment, surfaces dessinées, postes de travaux, fourchette, planning, démarches |
| `travaux-publics.html` | GCM TP : terrassement, VRD, assainissement, transport |
| `demolition.html` | GCM Démolition : désamiantage, démolition, déconstruction, dépollution |
| `environnement.html` | GCM Environnement : concassage, revalorisation, matériaux recyclés, location d'engins |
| `groupe.html` | Histoire, valeurs, engagements et certifications |
| `realisations.html` | Réalisations filtrables par société, film, visionneuse |
| `recrutement.html` | Offres d'emploi, candidature spontanée, temps de trajet jusqu'au siège |
| `contact.html` | Coordonnées, formulaire orienté selon la demande, zone d'intervention |
| `mentions-legales.html`, `404.html` | Mentions légales et page introuvable |

## Fonctions communes

- recherche rapide dans tout le site : bouton loupe de l'en tête, touche `/` ou `Ctrl K`, recherche sans accents, navigation au clavier
- transitions douces entre les pages (navigateurs compatibles), en tête fixe pendant la transition
- menu des métiers en panneau, menu mobile plein écran
- fenêtre « Maquette de démonstration » à la première visite et pastille « Maquette » pour la rouvrir
- `?capture=1` fige la page (sans fenêtre, sans animation, images chargées) pour les captures d'écran
- données publiques sans clé : Géoplateforme de l'IGN (adresses, itinéraires, parcelles, bâtiments, photos aériennes), fonds OpenFreeMap

## Travailler sur la maquette

```sh
python3 gcm/outils/serveur.py            # aperçu sur http://localhost:8780
python3 gcm/outils/construire.py         # recopie en tête, pied et icônes dans chaque page, versionne CSS et JS
python3 gcm/outils/verifier.py           # rédaction, structure, liens, ancres, images : rien ne doit rester signalé
```

Les règles de rédaction, la charte, les composants et les photos sont décrits dans `GUIDE-DESIGN.md`.

## Publier une nouvelle version

1. committer et pousser la maquette
2. reporter le hash du commit dans `VERSION` de `demo/preparer.sh`, committer et pousser
3. déployer le projet Vercel `gcm-maquette` avec `demo/vercel.json` et `demo/preparer.sh` (sans framework, commande `sh preparer.sh`, sortie `public`)

`preparer.sh` télécharge `gcm/maquette` à la version indiquée, ajoute `noindex`, rend absolue l'adresse de l'image de partage et écrit `robots.txt`.

## Points à faire valider par GCM

À compléter
