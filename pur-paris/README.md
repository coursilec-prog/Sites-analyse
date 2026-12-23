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
- **Mon rendez vous.** Le bouton « + » de chaque tarif compose un rendez vous qui suit le visiteur de page en page. Le panneau cherche un soin dans toute la carte, propose les options de l'univers choisi, compte les séances d'une cure, applique les avantages annoncés par PUR, estime le total et la durée, note la maison, le jour et le moment souhaités, puis envoie le tout par WhatsApp, par courriel ou ouvre l'agenda en ligne. Chaque soin choisi y figure avec sa photo, sa famille, son nom et son prix ; un soin retiré se reprend d'un geste ; sans soin, le panneau ouvre sur les huit univers de la maison.
- **Les avantages calculés.** 20 % de remise à partir de 3 zones d'épilation, 6e séance offerte en corps et minceur, option à 20 € offerte avec un soin du visage, supplément quatre mains proposé quand manucure et beauté des pieds sont réunies, carte de soins conseillée selon le total.
- **Deux maisons, un seul parcours.** Tout bouton « Réserver » demande d'abord la maison, puis ouvre le bon agenda.
- **Une ouverture pensée pour le téléphone.** Le portrait est recadré sur le visage, le titre et les deux boutons se posent dessous, rien n'est coupé.
- **Un mouvement discret.** L'image d'ouverture se pose, le titre monte mot à mot, les blocs et les images apparaissent au défilement, les pages s'enchaînent en fondu. Tout s'efface si le visiteur a demandé moins d'animations.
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

### Les avantages appliqués par le rendez vous

Le panneau « Mon rendez vous » calcule des remises à partir de phrases publiées sur le site actuel. Leur périmètre exact est à confirmer :

| Règle appliquée | Phrase d'origine | À préciser |
| --- | --- | --- |
| 20 % sur les zones d'épilation dès 3 zones | « 20 % de remise à partir de 3 zones » | Vaut elle pour la cire, le sucre et la lumière pulsée, et quand les méthodes sont mélangées |
| Une séance offerte par lot de 6 en corps et minceur | « 5 séances achetées, la 6e offerte » | Soins concernés, les massages du corps sont ils inclus |
| 20 € déduits pour une option à 20 € avec un soin du visage | « Une option à 20 € offerte avec un soin du visage » | Offre permanente ou du moment |
| Simple rappel, sans déduction | « Une extension de cils, l'épilation des sourcils offerte » | Soin des sourcils concerné |
| Carte de soins conseillée selon le total | Cartes créditées d'un montant supérieur à leur prix | Rien, les montants sont ceux de la carte |

Les durées ne sont publiées que pour le visage et le corps : pour les autres soins le panneau annonce une durée « confirmée par la maison » ou « et plus ».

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

Tous les tarifs sont dans `maquette/assets/data/tarifs.json`. Les pages ne contiennent aucun prix écrit à la main. Le script écrit aussi `catalogue.json`, la liste à plat que le rendez vous utilise pour sa recherche et ses calculs.

Chaque soin du catalogue porte le nom d'une photo. Les règles sont dans `IMAGES`, en tête de la partie catalogue de `construire.py` : pour chaque univers, la première règle qui correspond au groupe et au nom du soin donne la photo, et une règle peut en donner plusieurs pour que deux soins voisins ne se ressemblent pas. Les vignettes au format 4:5 sont fabriquées par `outils/vignettes.py` dans `maquette/assets/img/vignettes/`.

```bash
python3 outils/construire.py     # réécrit les cartes de soins, l'en tête, le pied et le catalogue
python3 outils/vignettes.py      # à relancer quand une photo ou une règle d'image change
python3 outils/verifier.py       # rédaction, liens, ancres, images, cartes à jour
```

`construire.py` ajoute aussi à chaque feuille de style et à chaque script l'empreinte de son contenu (`style.css?v=…`) : un fichier modifié change d'adresse, et le navigateur d'un visiteur ne garde pas l'ancienne version.

L'en tête, le panneau des soins, le menu mobile et le pied de page sont dans `outils/fragments/` : on modifie le fragment, on relance `construire.py`, toutes les pages suivent.

## Le lien de démonstration

Le dossier `demo/` contient ce que Vercel exécute : `preparer.sh` télécharge `maquette/` depuis ce dépôt à une version précise, ajoute l'interdiction de référencement et rend absolue l'adresse de l'image d'aperçu ; `vercel.json` ajoute l'entête HTTP `X-Robots-Tag` et le relais de la police.

Pour publier une nouvelle version : pousser les changements, mettre le nouvel identifiant de version dans `demo/preparer.sh`, redéployer le projet Vercel `pur-paris-maquette`.
