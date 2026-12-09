# PUR Maison de beauté : maquette de refonte

Proposition de refonte du site [pur-paris.com](https://pur-paris.com), institut de beauté et salon de coiffure à Paris (Étoile, Paris 17 et Saint Germain, Paris 6).

Maquette conçue par **Levan Olhesashvili**.

## Voir la maquette

Lien de démonstration : **https://pur-paris-maquette.vercel.app**

Le lien n'est pas référencé par Google. Une fenêtre « Maquette de démonstration » s'ouvre à la première visite et une pastille « Maquette » reste en bas de l'écran.

En local, avec la police de PUR :

```bash
python3 outils/serveur.py        # puis ouvrir http://localhost:8000
```

## Ce qui a été repris du site actuel

| Élément | Source |
| --- | --- |
| Typographie | Geometria, graisses 300, 400 et 500, comme sur pur-paris.com |
| Couleurs | Noir, blanc et gris du site actuel, aucune couleur ajoutée |
| Logo | Mot PUR redessiné en vectoriel d'après leur logo, avec la ligne « Maison de beauté » |
| Tarifs | Les 167 lignes de la carte publiée sur leur page d'accueil, plus les cartes avec un crédit |
| Textes | Réécrits à partir de leurs pages de soins, sans rien inventer |
| Photos | Leurs propres images, recadrées et allégées |
| Réservation | Les boutons ouvrent leur agenda Kalendes, un par maison |
| Contacts | Téléphones, WhatsApp, courriel, Instagram, plans Google Maps |

## Les pages

| Page | Contenu |
| --- | --- |
| `index.html` | Accueil : la maison, les huit univers, un extrait de la carte, quatre mains, offres, adresses, questions, Instagram, rappel |
| `mains-et-pieds.html`, `regard.html`, `coiffure.html`, `visage.html`, `corps-et-minceur.html`, `epilation.html`, `homme.html`, `forfaits.html` | Une page par univers, avec ses soins expliqués et ses tarifs |
| `tarifs.html` | Toute la carte sur une page, avec recherche, navigation par univers et impression |
| `maisons.html` | Les deux adresses, plan, horaires, accès, politique de réservation |
| `offrir.html` | Cartes cadeaux |
| `conditions.html` | Mentions légales et conditions de vente |
| `404.html` | Page introuvable |

## Ce que la maquette apporte

- **Les tarifs au centre.** Chaque page de soin montre ses prix, et la page Tarifs réunit toute la carte, avec une recherche.
- **Ma sélection.** Le bouton « + » de chaque tarif compose un rendez vous : total et durée estimés, puis envoi par WhatsApp à la maison choisie ou ouverture de l'agenda en ligne. La sélection suit le visiteur de page en page.
- **Deux maisons, un seul parcours.** Tout bouton « Réserver » demande d'abord la maison, puis ouvre le bon agenda.
- **Mobile d'abord.** Barre fixe Réserver, Appeler, WhatsApp, menu plein écran, cartes de tarifs lisibles au pouce.
- **Rédaction.** Aucun point, aucun tiret, aucune formule creuse dans le texte du site.

## La police Geometria

Geometria est une police sous licence commerciale (Brownfox). PUR l'utilise déjà sur son site, mais ses fichiers n'ont pas à circuler : ils ne sont **pas** dans ce dépôt.

- Sur le lien de démonstration et en local, les trois fichiers sont relayés depuis pur-paris.com (`demo/vercel.json` et `outils/serveur.py`).
- Si le relais ne répond pas, le site s'affiche en Montserrat (licence libre OFL, fichier dans `maquette/assets/fonts/`).
- À la mise en ligne chez PUR, le site utilisera leurs propres fichiers, avec leur licence.

## Modifier un prix ou un soin

Tous les tarifs sont dans `maquette/assets/data/tarifs.json`. Les pages ne contiennent aucun prix écrit à la main.

```bash
python3 outils/construire.py     # réécrit les cartes de soins, l'en tête et le pied dans toutes les pages
python3 outils/verifier.py       # rédaction, liens, ancres, images, cartes à jour
```

L'en tête, le panneau des soins, le menu mobile et le pied de page sont dans `outils/fragments/` : on modifie le fragment, on relance `construire.py`, toutes les pages suivent.

## Le lien de démonstration

Le dossier `demo/` contient ce que Vercel exécute : `preparer.sh` télécharge `maquette/` depuis ce dépôt à une version précise, ajoute l'interdiction de référencement et rend absolue l'adresse de l'image d'aperçu ; `vercel.json` ajoute l'entête HTTP `X-Robots-Tag` et le relais de la police.

Pour publier une nouvelle version : pousser les changements, mettre le nouvel identifiant de version dans `demo/preparer.sh`, redéployer le projet Vercel `pur-paris-maquette`.
