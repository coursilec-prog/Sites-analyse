# SKL Security, maquette de refonte

Proposition de refonte complète du site [skl-security.fr](https://www.skl-security.fr/), conçue par **Levan Olhesashvili**

C’est une **maquette** : une fenêtre l’annonce à la première visite, une pastille « Maquette » reste ensuite visible en bas de l’écran, et les formulaires ne transmettent aucune donnée

## Ouvrir la maquette

```bash
cd skl-security/maquette
python3 -m http.server 8000
# puis ouvrir http://localhost:8000
```

Le site est statique, en HTML, CSS et JavaScript, sans étape de compilation : il se dépose tel quel sur n’importe quel hébergement

Les cartes ont besoin d’une connexion pour leurs fonds et la recherche d’adresses, sans connexion chaque carte affiche un repli lisible : l’adresse, les zones dessinées ou le champ de recherche seul

Ajouter `?capture=1` à une adresse masque la fenêtre « maquette », pratique pour les captures d’écran

## Le lien de démonstration

La maquette est en ligne sur **https://skl-security-maquette.vercel.app**, dans le projet Vercel `skl-security-maquette`

| | |
|---|---|
| Contenu | Le dossier `maquette` du dépôt, à la version notée dans `demo/preparer.sh` |
| Différences | L’image d’aperçu a une adresse complète pour que WhatsApp, iMessage ou LinkedIn l’affichent sous le lien, et les adresses canoniques pointent vers le lien de démonstration |
| Moteurs de recherche | Aucune page n’est indexée : balise `robots` et entête HTTP `X-Robots-Tag` en `noindex` |

Pour publier une nouvelle version : pousser les changements, reporter l’identifiant du commit dans `VERSION` en haut de `demo/preparer.sh`, puis lancer `npx vercel --prod` depuis le dossier `skl-security/demo` et choisir le projet `skl-security-maquette`

Vercel lance alors `preparer.sh`, qui télécharge la maquette depuis le dépôt GitHub public : si le dépôt passe en privé, le lien actuel reste en ligne mais un nouveau déploiement échouera

## La charte

| | |
|---|---|
| Typographie | Montserrat pour tout le site, Cormorant 700 réservé au nom « SKL SECURITY », comme sur le logo |
| Couleurs | L’or `#d3a148`, l’or foncé `#8a6421` pour le texte sur fond clair, le noir `#000`, l’anthracite `#222`, l’ardoise `#30353b`, le gris clair `#f9f9f9` et le gris `#a5a5a5` |
| Formes | Angles droits, filets d’or de 1 px, séparateurs verticaux fins, titres en capitales qui alternent maigre et gras |
| Rédaction | Vouvoiement, vocabulaire du métier, aucun point final ni tiret dans les textes, aucune formule creuse |

Le détail se trouve dans `GUIDE-DESIGN.md`, et `gabarit-page.html` sert de squelette à toute nouvelle page

## Pages

| Fichier | Contenu |
|---|---|
| `index.html` | Accueil : vidéo, devise, missions, événements, premier chiffrage en trois questions, déroulé d’une mission, carte des zones d’intervention, questions fréquentes |
| `prestations.html` | Les sept missions en détail et le cadre légal expliqué simplement |
| `evenements.html` | Un dispositif type par événement, du séminaire au mariage, et la liste de contrôle de l’organisateur |
| `estimateur.html` | L’estimateur en six étapes, avec la carte du lieu et un récapitulatif imprimable |
| `agence.html` | La manière de travailler de l’agence, ses engagements et son autorisation |
| `recrutement.html` | La candidature des agents, séparée du parcours client |
| `contact.html` | Le plan d’accès à l’agence, les coordonnées et la demande de devis guidée |
| `mentions-legales.html`, `confidentialite.html` | Les pages légales, rédigées pour SKL Security |
| `404.html` | La page d’erreur |

## Organisation des fichiers

| Emplacement | Rôle |
|---|---|
| `README.md` | Ce fichier |
| `PROPOSITION.md` | Le texte complet de la proposition commerciale |
| `proposition-skl-security.pdf` | La même proposition mise en page, 6 pages A4 |
| `proposition/` | La source HTML du PDF |
| `captures/` | Les captures d’écran pour présenter la maquette |
| `demo/` | Le lien de démonstration : la configuration Vercel et le script qui prépare la copie en ligne |
| `GUIDE-DESIGN.md`, `gabarit-page.html` | La charte détaillée et le squelette de page |
| `maquette/*.html` | Les pages du site |
| `maquette/assets/css/style.css` | Les styles communs à toutes les pages |
| `maquette/assets/css/pages/` | Les styles propres à une page |
| `maquette/assets/css/plan.css` | Les styles des cartes |
| `maquette/assets/js/main.js` | Fenêtre « maquette », menu, barre mobile, vidéo, onglets, formulaires, premier chiffrage de l’accueil |
| `maquette/assets/js/moteur-estimation.js` | Le moteur de calcul de l’estimateur, `window.SKLMoteur` |
| `maquette/assets/js/estimateur.js` | L’interface de l’estimateur |
| `maquette/assets/js/plan.js` | Le module des cartes, `window.SKLPlan` |
| `maquette/assets/js/prestations.js`, `evenements.js`, `contact.js`, `recrutement.js` | Les scripts propres à une page |
| `maquette/assets/data/` | Les lieux d’événements connus et les zones de trajet des cartes |
| `maquette/assets/vendor/maplibre/` | MapLibre GL JS, servi depuis le site |
| `maquette/assets/fonts/`, `img/`, `video/` | Polices, photos, logo et vidéo de SKL Security |

## L’estimateur

Six étapes : l’événement, le lieu sur la carte, le public, les horaires, les missions, puis l’estimation

Le calcul se trouve dans `assets/js/moteur-estimation.js`, séparé de l’interface, et se teste sans navigateur :

```bash
node -e "require('./skl-security/maquette/assets/js/moteur-estimation.js'); \
  console.log(SKLMoteur.estimationRapide({ evenement: 'soiree-entreprise', invites: 300, alcool: true }))"
```

**Ce qu’il prend en compte**

| | |
|---|---|
| L’événement | Type, nombre d’invités, profil du public, alcool, lieu intérieur ou extérieur, nombre d’entrées |
| Le lieu | Adresse choisie sur la carte, distance et temps de route depuis la rue Vendôme, zone de déplacement déduite automatiquement |
| Les missions | Accueil sécurisé, contrôle d’accès, palpations, gestion des flux, surveillance des biens, accompagnement VIP, agents bilingues, surveillance de nuit du site |

**Comment il calcule**

| | |
|---|---|
| Les effectifs | Un repère d’agents pour 100 personnes selon le public, majoré si l’alcool est servi ou si l’événement est en plein air, comparé aux files de contrôle nécessaires à l’heure de pointe, le plus élevé des deux est retenu |
| Les files d’entrée | 2 agents par file, 3 avec palpations dont une femme et un homme |
| L’encadrement | Un chef d’équipe à partir de 5 agents puis un par tranche de 10, un responsable de dispositif à partir de 20 agents ou au delà de 1 500 personnes |
| Les heures | Découpées au quart d’heure, vacation minimale de 6 h, relève au delà de 12 h, mise en place avant l’ouverture |
| Les majorations | Convention collective de la prévention et de la sécurité : nuit de 21 h à 6 h (+10 %), dimanche (+10 %, cumulable), jour férié et 1er mai (+100 %), avec le calcul de Pâques, de l’Ascension et de la Pentecôte |
| L’urgence | +15 % à moins de 72 h, +30 % à moins de 24 h, sur la main d’œuvre seulement |
| Le déplacement | Selon la zone : Lyon et Métropole inclus, forfaits pour le Rhône, la région et le reste de la France, hébergement si nécessaire |

Contrôlé sur des budgets publiés par la profession, le moteur retombe dans leurs fourchettes, un peu sous les prix parisiens :

| Cas | Estimateur | Repère publié |
|---|---|---|
| Gala de 500 personnes | 1 420 € HT | 1 300 à 1 500 € |
| Concert de 1 500 personnes | 5 210 € HT | 5 000 à 5 600 € |
| Salon de 2 jours | 1 830 € HT | 1 400 à 2 100 € |

**Tous les tarifs sont réunis dans l’objet `CONFIG`**, en tête du fichier : SKL Security doit les valider avant la mise en ligne, les valeurs actuelles sont des moyennes de marché et non sa grille

Un résultat peut s’ouvrir directement par lien, par exemple `estimateur.html?evenement=sport-culture&invites=1500&profil=festif&alcool=1&zone=lyon&date=2027-01-16&debut=18:00&fin=03:00&etape=5`

## Les cartes

Les trois cartes du site passent par le même module, `assets/js/plan.js` :

| Mode | Où | Ce qu’il fait |
|---|---|---|
| `lieu` | Estimateur | Recherche d’adresses et de lieux connus, fiche du lieu, plan, vue satellite et relief, itinéraire et temps de route depuis la rue Vendôme, zone de déplacement |
| `zones` | Accueil | Les temps de trajet depuis Lyon, de la Métropole à toute la région, sur un fond sombre |
| `adresse` | Contact | Le siège rue Vendôme en plan, en satellite ou en relief, et l’itinéraire ouvert dans Google Maps, Apple Plans ou Waze |

Une carte s’ajoute sans JavaScript :

```html
<div class="plan" data-plan="adresse" data-theme="clair" aria-label="Plan d’accès à l’agence"></div>
```

Les options, les événements `plan:lieu` et `plan:etat` et la fonction `SKLPlan.creer` sont décrits en tête de `plan.js`

**Les services utilisés**

| Service | Rôle | Conditions |
|---|---|---|
| MapLibre GL JS 6 | Affichage des cartes, servi depuis le site | Licence BSD à 3 clauses |
| OpenFreeMap | Fonds de carte, données OpenStreetMap | Gratuit, sans clé ni cookie, usage commercial autorisé, sans garantie de disponibilité |
| IGN, Géoplateforme | Recherche d’adresses, adresse d’un point, itinéraire en voiture, vues aériennes | Service public gratuit, sans clé, données sous Licence Ouverte Etalab |

Aucune carte ne se charge tant qu’elle n’approche pas de l’écran, et aucun de ces services ne pose de cookie

Les mentions de source s’affichent dans chaque carte et doivent y rester

**Les zones de déplacement**

| Zone | Communes |
|---|---|
| Lyon et Métropole | Les communes de la Métropole de Lyon, arrondissements compris |
| Rhône | Le reste du département du Rhône |
| Auvergne Rhône Alpes | L’Ain, l’Allier, l’Ardèche, le Cantal, la Drôme, l’Isère, la Loire, la Haute Loire, le Puy de Dôme, la Savoie et la Haute Savoie |
| France | Partout ailleurs |

## La proposition commerciale

`PROPOSITION.md` contient le texte complet : constat sur le site actuel, refonte, estimateur, carte interactive, performance, investissement

`proposition-skl-security.pdf` est la version mise en page, 6 pages A4 prêtes à envoyer

Pour modifier le PDF, lancer `python3 -m http.server 8001` dans `skl-security/proposition`, ouvrir http://localhost:8001 dans Chrome, puis Imprimer et « Enregistrer au format PDF », marges « Aucune » et « Graphiques d’arrière plan » coché

Le prix de 11 900 € HT, les options et le calendrier sont des propositions à ajuster avant l’envoi

## Avant la mise en ligne

| Étape | À faire |
|---|---|
| 1 | Retirer la fenêtre et la pastille « maquette » : partie 2 de `assets/js/main.js`, styles `.maquette-modal` et `.pastille-maquette` |
| 2 | Brancher les formulaires du contact, de l’estimateur et du recrutement, qui portent aujourd’hui l’attribut `data-demo` et n’envoient rien, vers une fonction serverless ou un service hébergé en Europe |
| 3 | Faire valider par SKL Security la grille tarifaire de l’estimateur, les intitulés au regard de l’autorisation CNAPS, le délai de rappel annoncé, les langues des agents bilingues, la tenue décrite, les moments de la frise des prestations et la phrase « Un même interlocuteur suit votre événement » de la page L’agence |
| 4 | Compléter les mentions légales, aux endroits marqués « À compléter » : forme juridique, capital, RCS, TVA intracommunautaire, hébergeur, médiateur de la consommation, crédits des photos, et confirmer le nom de la directrice de la publication |
| 5 | Compléter la politique de confidentialité : prestataires d’envoi des formulaires et de messagerie, durées de conservation |
| 6 | Cartes : garder les mentions de source, et pour une garantie de disponibilité, héberger ses propres fonds de carte ou passer à un fournisseur payant, seul `plan.js` change |
| 7 | Ouvrir l’indexation : remplacer `robots.txt` (voir le commentaire du fichier), vérifier `sitemap.xml`, déclarer le site dans la Search Console |
| 8 | Référencement local : fiche Google Business Profile avec le même nom, la même adresse et le même téléphone que le site, vrais avis clients |
| 9 | Version anglaise native avec balises `hreflang`, à la place de Google Traduction |

## Crédits

| | |
|---|---|
| Conception, design et intégration | Levan Olhesashvili |
| Photos, vidéo et logo | SKL Security, depuis le site actuel, vidéo recompressée et images converties en WebP |
| Polices | Montserrat et Cormorant, sous licence SIL Open Font License (textes joints dans `assets/fonts`), hébergées avec le site |
| Icônes | Tracés Lucide, licence ISC |
| Cartes | MapLibre GL JS (licence BSD à 3 clauses), OpenFreeMap et OpenMapTiles, données © contributeurs OpenStreetMap (ODbL), IGN Géoplateforme (Licence Ouverte Etalab) |
