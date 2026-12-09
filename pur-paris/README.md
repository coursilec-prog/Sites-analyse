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

## Points à faire valider par PUR

La maquette reprend ce que PUR publie aujourd'hui. Plusieurs informations se contredisent sur leur site actuel ou n'y figurent pas : elles sont à confirmer avec eux avant toute mise en ligne.

### Des prix différents selon les pages du site actuel

La maquette suit la carte de leur page d'accueil (`tarifs.json`). Leurs pages de soins affichent parfois un autre prix :

| Soin | Page d'accueil (repris) | Page de soin |
| --- | --- | --- |
| Coloration des racines | 105 à 125 € | 120 à 160 € |
| Coloration entière | 115 à 150 € | 130 à 180 € |
| Balayage | 145 à 290 € | 150 à 400 € |
| Dépose de gel | 20 € en supplément | 40 € |
| Beauté des pieds, vernis classique | 65 € | 70 € |
| Microneedling | 140 € | 115 € ou 135 € |
| Nettoyage profond et peeling | 150 € | 140 € |
| Massage profond lifting | 130 € | 135 € |
| Masque alginate, massage manuel (options visage) | 45 € | 20 € |
| Oxygen Gun | 25 € | 20 € |
| VelaShape | 60, 75 et 95 € | 75, 90 et 115 € |
| Lipolaser | 60 et 100 € | 50 et 80 € |
| Cire, demi bras | 20 € | 25 € |
| Sucre, maillot échancré | 30 € | 50 € |

Les forfaits « Pour lui » n'apparaissent que sur la page d'accueil, et quelques soins présents sur les pages de détail manquent dans la carte d'accueil.

### Des règles qui se contredisent

- **Annulation.** Leur page de questions annonce 24 h, le bandeau et les conditions de vente 48 h. La maquette retient 48 h.
- **Retard de plus de 15 min.** Les questions parlent d'un soin écourté ou reporté, les conditions de vente d'une annulation sans remboursement. La maquette cite chaque règle à sa place.

### Ce qui reste à confirmer

- **Carte cadeau.** Aucun lien d'achat dédié n'a été trouvé : les boutons « Offrir » ouvrent l'agenda Kalendes de chaque maison.
- **Mentions légales.** L'hébergeur, la forme juridique et le médiateur de la consommation ne figurent pas sur le site actuel.
- **Soins peu décrits.** Gainage, AirTouch, Tapis Rouge, Retinol Accelerator, Exosomes, Oxygen, 5 Layers et EMS sont à la carte sans description : la maquette les liste avec leur prix, sans texte inventé.
- **Durées et fréquences.** Tenue du semi permanent, nombre de séances de lumière pulsée, rythme des cures minceur : formulations prudentes, à relire.
- **Vocabulaire.** « Épilation définitive » et « laser » pour de la lumière pulsée, « liposuccion non chirurgicale » : termes repris de leur site, à valider.

### Laissé de côté

Le blog (20 articles), la boutique, les versions anglaise et russe (annoncées par une fenêtre) et la promotion datée de leur page d'accueil.

## Limites connues

- Le plan de la page Maisons charge son fond de carte chez OpenFreeMap. S'il ne répond pas, la page affiche les deux adresses et les liens d'itinéraire.
- L'image d'ouverture de la page Épilation n'existe pas en plus grand que 1024 px chez PUR : elle est un peu agrandie sur les très grands écrans.
- La photo de l'enveloppe cadeau porte une phrase en anglais, d'origine.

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
