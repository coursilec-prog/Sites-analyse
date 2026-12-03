# Audit du site actuel — www.seniormove.fr

Site Wix de SENIOR MOVE (Alexandre Steineur, coaching sportif à domicile pour seniors, Dieppe / Rouen).
Mesures du 3 décembre 2026 sur les 8 pages publiques du site.

## En bref

Le site ne souffre pas d'un problème technique grave : il est en HTTPS, toutes ses pages répondent, et Lighthouse lui donne 100/100 en SEO et 97/100 en accessibilité. Ses faiblesses sont ailleurs, et elles touchent directement la confiance et la prise de contact :

1. **Les tarifs se contredisent** entre l'accueil et les CGV, sur les 3 offres payantes (écart de 5 à 50 €).
2. **Les mentions légales contiennent des erreurs visibles** : un nom de domaine qui n'existe pas, une adresse e-mail qui n'appartient pas à l'entreprise, une phrase de brouillon, aucun bandeau cookies alors qu'un lecteur YouTube charge des traceurs publicitaires.
3. **12 photos d'illustration sur 13 sont générées par IA**, dont 2 le déclarent dans leurs propres métadonnées. La seule vraie photo est le portrait du coach.
4. **Sur téléphone, 85 % du texte de l'accueil est en 13 px ou moins**, et les libellés des boutons font 6 à 9 px. Le public visé a plus de 50 ans.
5. **Lighthouse mobile donne 64/100 en performance** : 4,0 s pour afficher l'élément principal, 8,3 s avant que la page réagisse, 93 fichiers JavaScript.
6. **Aucun avis client, aucune FAQ, aucune offre pour les établissements**, alors que c'est la cible à développer.

Point d'honnêteté pour le pitch : une refonte ne fera pas « monter » les scores SEO et accessibilité de Lighthouse, ils sont déjà au maximum ou presque. Les gains mesurables sont sur la performance, la lisibilité mobile, la structure des titres et le contenu.

## Méthode

| Outil | Réglage | Usage |
|---|---|---|
| Lighthouse 13.7.0 | mobile, 4G lente simulée, processeur ralenti ×4, Moto G Power émulé | 3 passes sur l'accueil, 2 sur `/avance-immediate` |
| axe-core 4.14.1 | injecté via Playwright, profil iPhone 13, règle `target-size` activée | 8 pages |
| Playwright / Chromium | profil iPhone 13 (390 × 664 px) et bureau 1440 × 900, cache vide | DOM, réseau, captures, contraste |
| curl | une requête par URL | statuts HTTP, robots.txt, sitemap |
| Lecture | texte rendu des 8 pages, examen des images | fautes, contradictions, manques |

Chaque chiffre porte sa source entre crochets : [lighthouse], [axe], [playwright], [curl], [lecture]. Les mêmes valeurs sont dans `audit.json`. Mo = 1 000 000 octets. Les tailles sont en px CSS sauf mention « affichés ».

Pages auditées : `/`, `/avance-immediate`, `/contact`, `/séance-découverte`, `/cgv`, `/mentions-légales`, `/blog`, `/post/sport-après-50-ans-comment-rester-en-forme-sans-se-blesser`.

---

## Impact critique — confiance et conformité

### 1. Trois tarifs sur trois diffèrent entre l'accueil et les CGV

Pages : `/` (section « Nos offres ») et `/cgv` (article 3). [lecture]

| Offre | Accueil, prix payé | Accueil, prix plein | CGV, prix payé | CGV, prix plein | Écart sur le prix payé |
|---|---|---|---|---|---|
| Séance à l'unité | 40 € | 80 € | 35 € | 70 € | +5 € |
| Pack Forme, 5 séances | 175 € (35 €/séance) | 350 € | 150 € | 300 € (60 €/séance) | +25 € |
| Pack Progression, 10 séances | 300 € (30 €/séance) | 600 € | 250 € | 500 € (50 €/séance) | +50 € |

La page `/avance-immediate` reprend le chiffre de l'accueil : « le Pack Progression à 600 € […] vous ne payerez que 300 € ». Les CGV sont le document contractuel : un client peut exiger le prix qui y figure.

### 2. Mentions légales et CGV : erreurs factuelles et manques

Page : `/mentions-légales`, sauf mention contraire.

| Constat | Preuve | Source |
|---|---|---|
| Le site cité n'est pas le bon | « utilisateurs et visiteurs du site www.senior-move.fr », répété dans la rubrique Cookies. Les deux occurrences sont des liens cliquables. | [lecture] |
| Ce domaine n'existe pas | `senior-move.fr` : réponse NXDOMAIN de l'AFNIC. Le domaine n'est pas enregistré, n'importe qui peut l'acheter. | [curl] |
| L'e-mail RGPD n'appartient pas à l'entreprise | « Vous pouvez exercer ces droits en adressant votre demande à : seniormove@contact.com ». Le domaine `contact.com` est celui d'un tiers ; l'adresse du site est `contact@seniormove.fr`. | [lecture] |
| Phrase de brouillon publiée | « ou via un bandeau de gestion des cookies (à mettre en place si nécessaire) » | [lecture] |
| Aucun bandeau cookies | 0 bandeau de consentement affiché sur les 8 pages | [playwright] |
| Traceurs publicitaires chargés sans consentement | `/avance-immediate` intègre un lecteur YouTube : 17 requêtes vers 7 domaines Google, dont `static.doubleclick.net` et `googleads.g.doubleclick.net` | [playwright] |
| Responsable de publication non nommé | « Le responsable de la publication est une personne physique. » Aucun nom, aucun numéro de téléphone. | [lecture] |
| Aucun SIRET | Seul le numéro « SAP831574702 » figure, dans les mentions légales et les CGV | [lecture] |
| Siège hors zone d'activité | « 6 Chemin du Pont à l'Oie, 49150 Baugé-en-Anjou » (Maine-et-Loire), pour une activité annoncée à Dieppe et Rouen (Seine-Maritime) | [lecture] |
| Numérotation incohérente | « Éditeur du site » sans numéro, puis « 2. Hébergeur », puis rubriques sans numéro | [lecture] |
| Faute dans le titre des CGV | « CONDITIONS GÉNÉRALE DE VENTE » (`/cgv`) | [lecture] |
| CGV : ni rétractation ni médiation | 0 occurrence de « rétractation », « médiateur », « médiation » | [lecture] |
| Liens d'appel parasites sur mobile | Le numéro de la loi (« 2004-575 ») et le code postal de l'hébergeur (« 6350671 ») sont transformés en liens `tel:` | [playwright] |

Les points juridiques (SIRET, nom du responsable, rétractation, médiation, consentement cookies) sont à faire valider par le client ou son conseil : l'audit constate leur absence du texte, il ne tranche pas l'obligation.

### 3. Douze photos d'illustration sur treize sont générées par IA

Pages : toutes. [lecture] pour l'examen visuel, [playwright] pour les fichiers.

Le site utilise 21 images uniques : 13 photos et 8 logos ou pictogrammes.

| Niveau de preuve | Nombre | Images |
|---|---|---|
| Prouvé par les métadonnées | 2 | Deux images de fond utilisées sur `/cgv` et `/mentions-légales`. Les fichiers PNG d'origine (1536 × 1024, 2,8 et 2,9 Mo) contiennent un manifeste C2PA qui nomme « ChatGPT », « GPT-4o », « OpenAI » et le type « trainedAlgorithmicMedia ». Leur texte alternatif est le nom du fichier : « ChatGPT Image 22 juin 2025 à 16_22_37.png » et « ChatGPT Image 22 juin 2025 à 17_02_18.png ». |
| Très probable, par examen visuel | 10 | Accueil : 2 diapositives du bandeau, « Remise en forme », « Santé », « Pour qui ? », « Perte de Poids Dieppe ». Autres pages : bandeaux de `/avance-immediate`, `/contact` et `/cgv`, image de l'article de blog. Même teinte jaune, même salon beige à moulures, même parquet que les 2 images prouvées. 6 font 1536 px de large, comme les 2 images prouvées. L'image « Perte de Poids Dieppe » de l'accueil montre la même scène, recadrée, que l'une des 2 images prouvées. |
| Photo réelle | 1 | Portrait d'Alexandre Steineur (« COACH SPORTIF DIEPPE_edited_edited.jpg », 1475 × 2385) |

Conséquence visible : le « coach » représenté change d'une image à l'autre (un brun barbu en t-shirt blanc, un brun en t-shirt noir, un blond, une femme blonde). Aucun n'est Alexandre Steineur. Aucune photo ne montre une vraie séance ni un vrai client.

### 4. Le lien Facebook mène à la page de Wix

Page : `/contact`, version bureau. [playwright]

L'icône Facebook pointe vers `https://www.facebook.com/wix`, le lien par défaut du modèle Wix. L'icône Instagram pointe vers `https://www.instagram.com/seniormove.fr?igsh=MWVyN3R2YzVyNGo5aA==` : le compte répond (HTTP 200) mais l'adresse contient un identifiant de partage personnel. Sur mobile, les deux icônes sont absentes de la page : 0 lien vers un réseau social.

### 5. Aucune preuve sociale, aucune offre pour les établissements

Pages : toutes. [lecture], comptage sur le texte des 8 pages.

| Contenu attendu | Occurrences |
|---|---|
| « avis », « témoignage » | 0 |
| « FAQ », « questions fréquentes » | 0 |
| « EHPAD », « résidence », « établissement », « collectif », « groupe » | 0 |
| Durée d'une séance (« minutes », « durée ») | 0 |
| Intitulé du diplôme, carte professionnelle, assurance | 0 |
| Liste de communes, carte, rayon en km | 0 |
| Lien vers une fiche Google | 0 |

Le diplôme est évoqué sans être nommé : « Diplômé depuis 2017 ». La zone est décrite par « Dieppe, Rouen et leurs alentours » sur l'accueil et « Dieppe, Rouen et en Seine-Maritime » dans l'article de blog. Le client veut développer la cible des EHPAD et résidences seniors : le site n'en dit pas un mot.

---

## Impact fort — mobile, performance, parcours

### 6. Sur téléphone, le texte et les boutons sont trop petits pour le public visé

Page : `/`, profil iPhone 13. [playwright]

| Mesure | Valeur |
|---|---|
| Balise viewport | `width=320, user-scalable=yes` |
| Largeur de mise en page | 320 px fixes, agrandis ×1,22 sur un écran de 390 px |
| Défilement horizontal | aucun |
| Hauteur de page | 6 865 px, soit 8 367 px affichés et 12,6 hauteurs d'écran |
| Texte en 13 px ou moins | 85 % des caractères visibles (2 744 sur 3 224). 13 px correspondent à 15,8 px affichés, 12 px à 14,6 px. |
| Texte sous 16 px | 97 % |
| Libellés des boutons d'action | 6 à 9 px, soit 7 à 11 px affichés, sur 7 boutons |
| Éléments cliquables | 26 |
| Cibles dont un côté fait moins de 44 px affichés | 17, soit 65 % |
| Cibles dont un côté fait moins de 24 px (seuil WCAG 2.2) | 8 |

Exemples : le bouton du bandeau « JE RÉSERVE MA SÉANCE DÉCOUVERTE » a un libellé de 6 px ; « JE VEUX COMMENCER », 7 px ; les quatre « RÉSERVER », 9 px. Le lien d'appel « 06.23.21.18.85 » mesure 86 × 16 px (105 × 20 affichés). Les points du carrousel font 6 × 6 px.

Autres constats sur mobile :

- L'en-tête ne contient que le logo et le menu : pas de bouton de réservation, pas de numéro.
- Le seul lien d'appel est en pied de page, après toute la page.
- Le texte courant utilise les polices déclarées « poppins-extralight » et « lato-light », des graisses fines.
- Le zoom reste autorisé, ce qui est un bon point.

Le site n'est pas responsive : Wix sert une version mobile distincte selon le user-agent. Sans user-agent mobile, une fenêtre de 390 px reçoit la mise en page bureau, large de 1 103 px (capture de reconnaissance). Le rendu sur tablette n'a pas été testé.

Capture : `captures-site-actuel/mobile-accueil.jpg`.

### 7. Performance mobile : 64/100, pénalisée par le JavaScript

Pages : `/` et `/avance-immediate`. [lighthouse]

| Indicateur | Accueil, médiane de 3 passes | Les 3 passes | `/avance-immediate`, 2 passes | Seuil « bon » |
|---|---|---|---|---|
| Performance | **64** | 64 / 72 / 64 | 67 / 73 | 90 |
| Accessibilité | 97 | 97 / 97 / 97 | 97 / 97 | |
| Bonnes pratiques | 100 | 100 / 100 / 100 | 100 / 100 | |
| SEO | 100 | 100 / 100 / 100 | 100 / 100 | |
| Premier affichage (FCP) | 1,9 s | 1,90 / 1,81 / 1,90 | 1,6 / 1,7 | 1,8 s |
| Élément principal (LCP) | **4,0 s** | 4,01 / 2,98 / 4,00 | 4,5 / 3,1 | 2,5 s |
| Décalage visuel (CLS) | 0 | 0 / 0 / 0 | 0 / 0 | 0,1 |
| Blocage (TBT) | **998 ms** | 1 005 / 986 / 998 | 663 / 835 | 200 ms |
| Page interactive (TTI) | **8,3 s** | 8,30 / 7,96 / 8,33 | 8,0 / 8,7 | 3,8 s |
| Poids transféré | 1,55 Mo | stable | 1,53 Mo | |
| Requêtes | 179 | stable | 173 | |

Le poids vient du code de Wix, pas des images :

| Poste, accueil | Valeur | Source |
|---|---|---|
| Fichiers JavaScript | 93 | [lighthouse] |
| JavaScript transféré / décompressé | 0,69 Mo / 2,85 Mo | [lighthouse] |
| HTML transféré / décompressé | 0,16 Mo / 0,89 Mo | [lighthouse] |
| Travail du processeur | 5,2 s, dont 2,5 s d'exécution de scripts | [lighthouse] |
| Images, page entièrement défilée | 0,21 Mo en 14 requêtes, au format AVIF | [playwright] |
| Poids total, page entièrement défilée | 2,32 Mo en 193 requêtes | [playwright] |
| Domaines contactés | 7, dont 6 tiers (infrastructure Wix et Sentry) | [playwright] |
| Requêtes de télémétrie Wix | 29 par chargement | [playwright] |

Sur `/avance-immediate`, le lecteur YouTube ajoute 1,16 Mo et porte la page à 3,22 Mo, 196 requêtes et 14 domaines une fois défilée. [playwright]

À titre de comparaison, sans bridage et depuis un centre de données, l'élément principal de l'accueil s'affiche en 0,9 s. [playwright] Ce chiffre ne représente pas un téléphone réel ; c'est Lighthouse qui simule un mobile moyen sur une 4G lente.

### 8. Le parcours de réservation manque de cohérence

Page : `/`. [playwright] pour les liens, [lecture] pour le parcours.

L'accueil compte 8 boutons d'action, avec 4 libellés et 2 destinations :

| Libellé | Emplacement | Destination |
|---|---|---|
| JE RÉSERVE MA SÉANCE DÉCOUVERTE | bandeau | `/contact` |
| JE RÉSERVE MA SÉANCE DÉCOUVERTE | « Comment ça marche ? » | `/séance-découverte` |
| JE VEUX COMMENCER | « Nos coachings » | `/contact` |
| RÉSERVER | offre « Séance découverte » | `/séance-découverte` |
| RÉSERVER (×3) | offres payantes | `/contact` |
| DEMARRER LE COACHING | présentation du coach | `/contact` |

Le même libellé mène à deux pages différentes. Les deux pages d'arrivée sont deux formulaires presque identiques : `/séance-découverte` a 5 champs obligatoires (nom, téléphone, e-mail, ville, message), `/contact` en a 6 (les mêmes, plus l'objet). Un troisième formulaire figure en bas de l'accueil.

Réserver demande 2 clics et 5 champs obligatoires. Aucun créneau n'est proposé et le site n'annonce aucun délai de réponse chiffré : il promet seulement « Un coach […] vous recontacte rapidement ».

Autres incohérences :

- Sur la version bureau, le numéro de téléphone n'est pas cliquable (0 lien `tel:`).
- Le menu diffère selon l'appareil. Bureau : Accueil, Nos coachings, Nos offres, Avance immédiate, Contact, et le bouton « Séance découverte offerte ». Mobile : Accueil, Avance immédiate, Contact, Séance découverte, Blog.
- Le bandeau d'accueil est un carrousel de 3 diapositives au texte différent. Trois captures successives ont montré trois états différents. Aucun bouton pause.
- La promesse « Profitez d'une réduction de - 50% sur toutes les séances à domicile » figure sur l'accueil sans mention des conditions d'éligibilité, qui ne sont détaillées que sur `/avance-immediate`.

### 9. Sept pages sur huit n'ont pas de titre H1

Pages : toutes. [playwright]

| Page | H1 | H2 | H3 | H4 | H5 | H6 | Premier titre de la page |
|---|---|---|---|---|---|---|---|
| `/` | 0 | 2 | 9 | 0 | 0 | 45 | H6 |
| `/avance-immediate` | 0 | 6 | 11 | 0 | 0 | 0 | H3, avant les H2 |
| `/contact` | 0 | 0 | 13 | 0 | 0 | 0 | H3 |
| `/séance-découverte` | 0 | 0 | 9 | 1 | 1 | 0 | H4 |
| `/cgv` | 0 | 2 | 19 | 0 | 0 | 0 | H3 |
| `/mentions-légales` | 0 | 2 | 22 | 0 | 0 | 0 | H3, et 6 titres vides |
| `/blog` | 0 | 1 | 9 | 0 | 0 | 0 | H2 |
| Article de blog | 1 | 8 | 15 | 0 | 0 | 0 | H1, structure correcte |

Sur l'accueil, 45 titres sur 56 sont des H6. Les chiffres « 1 », « 2 », « 3 », les prix (« 40€ ») et des paragraphes entiers, dont toute la biographie du coach, sont balisés comme des titres. Sur les 8 pages, le pied de page ajoute 9 H3 : le numéro de téléphone, l'adresse e-mail et les liens légaux sont des « titres ». Un moteur de recherche ou un lecteur d'écran ne peut pas en déduire le plan de la page.

Lighthouse ne contrôle pas la présence d'un H1, d'où son score SEO de 100.

### 10. Référencement local : les signaux manquent

[playwright] pour les balises, [curl] pour le sitemap, [lecture] pour le reste.

| Page | Title (caractères) | Meta description (caractères) | Données structurées | og:image | Indexable |
|---|---|---|---|---|---|
| `/` | 82 | 150 | WebSite | non | oui |
| `/avance-immediate` | 90 | 146 | aucune | non | oui |
| `/contact` | 62 | 149 | aucune | non | oui |
| `/séance-découverte` | 31 | **absente** | aucune | non | oui |
| `/cgv` | 17 | 189 | aucune | non | noindex |
| `/mentions-légales` | 30 | 196 | aucune | non | noindex |
| `/blog` | 18 | **absente** | aucune | non | oui |
| Article de blog | 61 | 164 | BlogPosting | oui | oui |

- **Aucune donnée structurée LocalBusiness** sur les 8 pages. Google ne reçoit ni adresse, ni zone, ni téléphone, ni horaires, ni tarifs sous forme exploitable.
- **Ni Dieppe ni Rouen dans le title ou la meta description de l'accueil.** Title : « Accueil | SENIOR MOVE - Coaching sportif à domicile pour seniors de plus de 50 ans » (82 caractères, commence par « Accueil »). Les deux villes n'apparaissent que 2 fois chacune dans le texte de la page.
- **Pas d'image de partage sur 7 pages sur 8** : un lien envoyé par WhatsApp ou Facebook s'affiche sans visuel.
- **Trois URL contiennent des accents** : `/séance-découverte`, `/mentions-légales` et l'article. Une fois copiées, elles deviennent `/s%C3%A9ance-d%C3%A9couverte`.
- **Blog** : 1 seul article, daté du 30 décembre 2025, soit 11 mois sans publication. Le lien « Blog » n'existe que dans le menu mobile. L'article est absent du sitemap, qui ne déclare que 5 URL. La page porte des libellés en anglais (« All Posts », « Post ») et l'auteur est « Alex Steineur » alors que l'accueil écrit « Alexandre Steineur ».
- **Pages pauvres en texte** : `/contact` 75 mots, `/séance-découverte` 58 mots, menus et pied de page compris.

Ce qui est en place : balise canonique sur les 8 pages, `lang="fr"`, robots.txt et sitemap valides, redirections vers `https://www.seniormove.fr` correctes, CGV et mentions légales en noindex.

---

## Impact moyen — rédaction, accessibilité, liens

### 11. Vingt-deux fautes ou coquilles

[lecture], citations exactes. Décompte par occurrence.

| Page | Citation | Correction |
|---|---|---|
| Menu, 8 pages | « AVANCE IMMEDIATE » | IMMÉDIATE |
| `/` | « SENIOR MOVE est agrée Service à la Personne. » | agréé |
| `/` | « SENIOR MOVE est agrée service à la personne et vous permets donc de bénéficier » | agréé, permet (2 fautes) |
| `/` | « COMMENT CA MARCHE ? » | ÇA |
| `/` | « Vous fixerez le premier rendez vous. » | rendez-vous |
| `/` | « Un coach sportif spécialiste dans les séances et le suivi » | spécialisé dans |
| `/` | « une activité physique personnalisé en forme & santé » | personnalisée ; fin de phrase incompréhensible |
| `/` | « SUIVI POST KINE » (diapositive 2), écrit « KINÉ » ailleurs | KINÉ |
| `/` | « DEMARRER LE COACHING » | DÉMARRER |
| `/` | « Posez moi vos questions » | Posez-moi |
| `/avance-immediate` | « SENIOR MOVE est agrée Service à la Personne. » | agréé |
| `/avance-immediate` | « Des démarches simplifiées pour profitez de votre crédit d'impôt. » | profiter |
| `/avance-immediate` | « En cas de question, contactez nous. » | contactez-nous |
| `/avance-immediate` | « POSEZ NOUS VOS QUESTIONS » | POSEZ-NOUS |
| `/contact` | « On vous recontacte rapidemment. » | rapidement |
| `/contact` | « Remplissez le formulaire ci dessous » | ci-dessous |
| `/séance-découverte` | « un coach vous recontacte rapidemment » | rapidement |
| `/cgv` | « CONDITIONS GÉNÉRALE DE VENTE » | GÉNÉRALES |
| `/cgv` | « Posez nous vos questions » | Posez-nous |
| `/mentions-légales` | « Posez nous vos questions » | Posez-nous |
| Article de blog | « Nous intervenons à Dieppe, Rouen et dans leurs alentours.. » | un seul point |

« Agrée » apparaît 3 fois, dont une dans la première phrase sous le bandeau d'accueil. La formule « réduction de - 50% » (accueil) cumule le mot et le signe.

Le site hésite aussi entre « je » et « nous » : « Posez moi vos questions » sur l'accueil, « Posez nous vos questions » sur les CGV, « Un coach spécialiste SENIOR MOVE vous recontacte » alors que la biographie est écrite à la première personne.

### 12. Accessibilité : peu de violations automatiques, des défauts d'usage réels

| Mesure, 8 pages, profil iPhone 13 | Valeur | Source |
|---|---|---|
| Éléments en violation | 42 | [axe] |
| Gravité critique / sérieuse / modérée / mineure | 0 / 42 / 0 / 0 | [axe] |
| Cibles tactiles trop petites (WCAG 2.5.8) | 40, soit 5 par page | [axe] |
| Contraste insuffisant (WCAG 1.4.3) | 2 : étiquette blanche sur bleu `#71a0bf`, ratio 2,8 pour 4,5 requis, sur `/blog` et l'article | [axe] |
| Éléments à vérifier à la main | 25, dont 15 contrastes de texte posé sur une photo | [axe] |

Les 5 cibles trop petites sont les mêmes partout, dans le pied de page : téléphone (86 × 16), e-mail (129 × 16), « Mentions légales », « Avance immédiate / Crédit d'impôt », « C.G.V. » (19 px de haut).

Contraste des textes sur photo, mesuré sur la capture de l'accueil mobile (texte blanc, 13 px gras, 4,5 requis) [playwright] :

| Texte | Ratio médian | Part du fond sous le seuil |
|---|---|---|
| SUIVI POST KINÉ | 3,3 | 77 % |
| PRÉVENTION SANTÉ | 3,5 | 66 % |
| REMISE EN FORME | 4,7 | 48 % |

Défauts qu'un outil automatique ne signale pas [playwright] :

- Aucun champ de formulaire n'a d'étiquette visible : l'intitulé est un texte indicatif qui disparaît à la saisie.
- `autocomplete="off"` sur le nom, le téléphone et l'e-mail : le navigateur ne peut pas préremplir.
- 10 images uniques sur 21 ont pour texte alternatif un nom de fichier, par exemple « COACH SPORTIF DIEPPE_edited_edited.jpg » ou « Coach sportif Senior Move.avif ». Le logo de l'en-tête est décrit « MOVE SENIOR noir » sur les 8 pages.
- Le bouton d'inscription à la newsletter a pour seul nom « > ».
- Le carrousel du bandeau n'a pas de bouton pause.

Ce qui est en place : lien « Passer au contenu principal », langue déclarée, zoom autorisé, aucun décalage de mise en page.

### 13. Liens

| Lien | Page | Résultat | Source |
|---|---|---|---|
| 8 pages internes | toutes | HTTP 200 | [curl] |
| `http://seniormove.fr`, `https://seniormove.fr` | | redirigent vers `https://www.seniormove.fr/` | [curl] |
| `http://www.senior-move.fr/` (×2) | `/mentions-légales` | **domaine inexistant** | [curl] |
| `https://www.facebook.com/wix` | `/contact`, bureau | **mauvaise destination** | [playwright] |
| `mailto:seniormove@contact.com` | `/mentions-légales` | **adresse d'un tiers** | [lecture] |
| `tel:2004-575`, `tel:6350671` | `/mentions-légales`, mobile | **faux numéros** | [playwright] |
| Instagram `seniormove.fr` | `/contact`, bureau | HTTP 200, paramètre de partage à retirer | [curl] |
| `https://www.wix.com/` | `/mentions-légales` | HTTP 200 | [curl] |
| `https://particulier.urssaf.fr/` | `/avance-immediate` | non vérifié, voir limites | [curl] |
| URL inexistante de test | | HTTP 404, correct | [curl] |

Soit 5 liens erronés, pour 6 occurrences.

### 14. Images : bien servies, mal nommées

[playwright]

- Wix convertit et redimensionne tout en AVIF : la plus lourde image servie sur l'accueil mobile pèse 50 Ko. Les images ne sont pas la cause de la lenteur.
- Les originaux sont lourds : portrait du coach 2,9 Mo (JPEG 1475 × 2385), fonds « ChatGPT » 2,8 et 2,9 Mo (PNG), bandeau de `/avance-immediate` 1,7 Mo, image du blog 1,5 Mo. Le logo « Services à la personne », affiché en 57 × 41 px, pèse 212 Ko à l'origine.
- Noms révélateurs : « ChatGPT Image 22 juin 2025 à 16_22_37.png », « ChatGPT Image 22 juin 2025 à 17_02_18.png », « COACH SPORTIF DIEPPE_edited_edited.jpg », « Move - logo blanc_edited_edited.png », « MOVE SENIOR noir png.png ».

---

## Ce qui fonctionne et qu'il faut conserver

- HTTPS, redirections et page 404 corrects. [curl]
- Scores Lighthouse de 100 en SEO et bonnes pratiques, 97 en accessibilité. [lighthouse]
- Aucun décalage de mise en page (CLS 0). [lighthouse]
- Balise canonique, langue, sitemap, robots.txt en place. [playwright] [curl]
- Meta descriptions rédigées sur 6 pages sur 8. [playwright]
- Offre lisible : séance découverte offerte, 3 formules, avance immédiate de 50 %. [lecture]
- Page `/avance-immediate` pédagogique (458 mots) avec conditions d'éligibilité. [lecture]
- Article de blog bien structuré (1 H1, 7 H2 de contenu, 694 mots). [playwright]

---

## Limites de l'audit

- **Pas de données de terrain** : aucune mesure d'utilisateurs réels (Core Web Vitals de terrain, Search Console, Analytics). Les performances sont simulées par Lighthouse.
- **Lien URSSAF non vérifié** : `particulier.urssaf.fr` a réinitialisé la connexion depuis l'environnement d'audit. Cela ne prouve pas que le lien est cassé.
- **Compte Instagram** : l'adresse répond 200, mais l'existence et le contenu du compte n'ont pas été vérifiés sans connexion.
- **Sitemap des articles** : la requête sur `/blog-posts-sitemap.xml` a reçu une réponse HTTP 429 (limitation de débit). Les requêtes vers le site ont été arrêtées à ce moment. Le sitemap déclaré dans robots.txt ne liste pas l'article.
- **Envoi des formulaires non testé** : aucun message n'a été envoyé, pour ne pas polluer la boîte du client. Le message de confirmation et le délai de réponse réel sont inconnus.
- **Images IA** : 2 sont prouvées par leurs métadonnées, 10 relèvent d'un jugement visuel.
- **Positions dans Google et fiche d'établissement** : non mesurées.
- **Tablette et lecteur d'écran réel** : non testés.
- **Variabilité** : le score de performance a varié de 64 à 72 d'une passe à l'autre ; la médiane est retenue.
