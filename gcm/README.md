# Maquette du Groupe GCM

Proposition de refonte du site gcm-tp.fr pour le Groupe GCM (Bouxwiller, Bas Rhin) : GCM TP, GCM Démolition et GCM Environnement.
Le logo, les couleurs (#17744d, #373c42, #f9f9f7) et les polices (Dosis, Raleway) sont ceux du site actuel.

Lien de démonstration : https://gcm-maquette.vercel.app (non référencé par les moteurs de recherche)

Visuel de présentation (site actuel et proposition, ordinateur et téléphone) : `avant-apres.jpg`

## Pages

| Page | Contenu |
|---|---|
| `index.html` | Accueil : ouverture en photographie de chantier, trois sociétés, boucle des matériaux en cinq fiches en relief, simulation express, réalisations, zone d'intervention avec temps de route, engagements, carrières |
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
- aucune photo recadrée sur téléphone et tablette : ouvertures en photo entière puis texte, figures et galeries au format réel de leurs photos, rails à une fiche entière par écran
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

Le détail page par page est dans `notes/estimateur.md`, `notes/metiers.md` et `notes/pages.md`. Seuls les faits publics du groupe sont écrits comme des faits : fiche société, coordonnées, 1994, Georges Metzger, 180 collaborateurs, trois sociétés, certifications affichées sur le site actuel, chantier de Schiltigheim, trois offres d'emploi. Tout le reste est à relire.

- **Prix et rendements** : la grille de l'estimateur et de la simulation de l'accueil (`maquette/assets/data/grille-estimation.json`) est une grille de démonstration, cohérente avec les ordres de grandeur du marché, mais aucun chiffre ne vient de GCM. Les deux pages lisent la même grille
- **Hypothèses des calculateurs** : densités et foisonnements, charges utiles des camions (18 t et 28 t), structures de chaussée types, CO2 évité par tonne recyclée, calendrier type de démolition en semaines
- **Catalogues** : matériaux recyclés réellement produits (coupures, densités, disponibilité), engins proposés à la location, catégories CACES, conduite avec ou sans conducteur. Les échantillons de granulats et les engins sont dessinés pour la maquette
- **Repères réglementaires** : amiante avant le 1er juillet 1997, plan de retrait un mois avant, PEMD au delà de 1 000 m², DT et DICT, permis de démolir, blindage au delà de 1,30 m. À relire par les responsables sécurité et réglementaire
- **Certifications** : société qui porte chaque certificat (ISO 9001, 14001, 45001, 26000, MASE, Qualibat 1112 et 1552), formulation pour ISO 26000 (norme sans certification au sens strict), intitulé exact de la démarche JM Certification, usage du badge Made in Alsace
- **Histoire** : années de création de GCM Démolition et de GCM Environnement pour dater la frise du groupe
- **Réalisations et photos** : fiche du chantier de Schiltigheim (année, surfaces, tonnages, maître d'ouvrage si sa citation est autorisée), société et légende de chaque série, photos originales en haute définition, droit à l'image des salariés, matériel de la photo d'implantation (station totale ou GPS)
- **Carrières** : missions et profils rédigés d'après l'intitulé des postes, pastille « Urgent », avantages, société de rattachement de chaque offre
- **Mentions légales** : nom du directeur de la publication, SIREN et RCS, hébergeur du nouveau site, crédits photos et film, retrait de la mention propre à la fenêtre de maquette
- **Formulaires** : ils préparent un courriel dans la messagerie du visiteur (gcmtp@gcmtp.fr, recrutement@gcmtp.fr) et n'envoient rien eux mêmes. Indiquer les adresses dédiées éventuelles et prévoir un envoi par serveur à la mise en ligne
- **Données publiques** : la BD TOPO de l'IGN donne l'emprise et la hauteur des bâtiments mais souvent pas les étages ni les sous sols, son année n'est pas celle du permis, et les temps de route sont calculés en voiture hors circulation
