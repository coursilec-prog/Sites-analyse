# SKL Security — maquette de refonte

Proposition de refonte complète du site [skl-security.fr](https://www.skl-security.fr/), conçue par **Levan Olhesashvili**.

C'est une **maquette** :
- une fenêtre l'annonce à la première visite ;
- une pastille « Maquette — Levan Olhesashvili » reste visible ensuite ;
- les formulaires ne transmettent aucune donnée.

## Ouvrir la maquette

```bash
cd skl-security/maquette
python3 -m http.server 8000
# puis ouvrir http://localhost:8000
```

Le site est entièrement statique : HTML, CSS et JavaScript, sans dépendance, sans étape de compilation et sans service tiers.

Il se dépose tel quel sur n'importe quel hébergement : Vercel, Netlify, OVH, o2switch…

Ajouter `?capture=1` à une adresse masque la fenêtre « maquette » (utile pour les captures d'écran).

## Pages

| Fichier | Rôle |
|---|---|
| `index.html` | Accueil : vidéo, prestations, événements, mini-estimateur, méthode, engagements, zones, FAQ, contact |
| `prestations.html` | Les sept missions en détail : accueil sécurisé, contrôle d’accès, flux, surveillance, accompagnement VIP, secours, agents bilingues ; cadre légal et FAQ |
| `evenements.html` | Un dispositif type par événement : entreprise, inauguration, salon, culture et sport, étudiant, privé et mariage ; check-list imprimable de l’organisateur |
| `estimateur.html` | Estimateur de dispositif et de budget, en étapes, avec récapitulatif imprimable |
| `agence.html` | L'agence, sa posture, ses engagements et sa conformité |
| `recrutement.html` | Candidature des agents, séparée du parcours client |
| `contact.html` | Coordonnées, horaires et formulaire qualifié |
| `mentions-legales.html`, `confidentialite.html` | Pages légales, rédigées pour SKL |
| `404.html` | Page d'erreur |

## Structure

```
skl-security/
├── README.md            ← ce fichier
├── PROPOSITION.md       ← proposition commerciale (texte complet)
├── proposition-skl-security.pdf ← la même, mise en page : 5 pages A4
├── proposition/         ← source HTML du PDF
├── captures/            ← captures d'écran pour présenter la maquette
├── GUIDE-DESIGN.md      ← design system : couleurs, typographie, composants, règles de contenu
├── gabarit-page.html    ← squelette d'une nouvelle page intérieure
└── maquette/
    ├── *.html
    ├── robots.txt, sitemap.xml
    └── assets/
        ├── css/style.css          ← design system commun
        ├── css/pages/*.css        ← styles propres à une page
        ├── js/main.js             ← fenêtre maquette, menu, onglets, formulaires, mini-estimateur
        ├── js/moteur-estimation.js← moteur de calcul (API window.SKLMoteur)
        ├── js/estimateur.js       ← interface de l'estimateur
        ├── img/, video/, fonts/
```

## L'estimateur

Le calcul se trouve dans `assets/js/moteur-estimation.js`, isolé de l'interface. Il peut être testé sans navigateur :

```bash
node -e "require('./skl-security/maquette/assets/js/moteur-estimation.js'); \
  console.log(SKLMoteur.estimationRapide({ evenement: 'soiree-entreprise', invites: 300, alcool: true }))"
```

**Ce qu'il prend en compte :**
- type d'événement, nombre d'invités, profil du public, alcool, lieu intérieur ou extérieur, mode d'accès ;
- missions : accueil sécurisé, contrôle d'accès, palpation, gestion des flux, surveillance des biens ;
- accompagnement VIP, agents bilingues, agents féminins pour les palpations ;
- surveillance de nuit du site (montage et démontage).

**Comment il calcule :**
- un repère d'agents pour 100 personnes selon le public (sur invitation, professionnel, grand public, festif), majoré si l'alcool est servi ou si l'événement est en plein air ;
- les files de contrôle à l'entrée, dimensionnées sur l'heure de pointe : 2 agents par file, 3 avec palpations, dont une femme et un homme. On retient le plus élevé des deux calculs ;
- l'encadrement est automatique : un chef d'équipe à partir de 5 agents, puis un par tranche de 10 ; un responsable de dispositif à partir de 20 agents ou au-delà de 1 500 personnes ;
- chaque vacation est découpée au quart d'heure ;
- il applique les majorations de la convention collective de la prévention-sécurité : nuit de 21 h à 6 h (+10 %), dimanche (+10 %, cumulable), jour férié et 1er mai (+100 %), avec le calcul de Pâques, de l'Ascension et de la Pentecôte ;
- il applique aussi la vacation minimale de 6 h, la relève au-delà de 12 h, la mise en place, l'urgence (+15 % à moins de 72 h, +30 % à moins de 24 h, sur la main-d'œuvre seulement), les déplacements et l'hébergement.

Les repères de calcul viennent de grilles publiques de concurrents et de guides professionnels. Contrôlé sur des budgets publiés, le moteur retombe dans leurs fourchettes, un peu sous les prix parisiens :

| Cas | Estimateur | Repère publié |
|---|---|---|
| Gala de 500 personnes | 1 420 € HT | 1 300 à 1 500 € |
| Concert de 1 500 personnes | 5 210 € HT | 5 000 à 5 600 € |
| Salon de 2 jours | 1 830 € HT | 1 400 à 2 100 € |

**Ce qu'il affiche :**
- une fourchette HT et TTC ;
- un niveau de dispositif ;
- les notes réglementaires utiles : palpations, manifestations de plus de 300 ou 1 500 personnes, poste de secours (réservé aux associations agréées), voie publique, sécurité incendie, vacation minimale, jour férié.

**Tous les tarifs sont réunis dans l'objet `CONFIG`**, en tête de fichier. SKL doit les valider avant la mise en ligne : les valeurs actuelles sont des moyennes de marché, pas la grille de SKL.

## Proposition commerciale

- `PROPOSITION.md` : le texte complet (audit du site actuel, refonte, estimateur, investissement).
- `proposition-skl-security.pdf` : la version mise en page, 5 pages A4, prête à envoyer.
- `captures/` : captures de la maquette sur ordinateur et sur mobile.
- `proposition/` : la source du PDF. Pour la modifier puis régénérer le PDF :
  1. lancer `python3 -m http.server 8001` dans `skl-security/proposition` ;
  2. ouvrir http://localhost:8001 dans Chrome ;
  3. Imprimer, puis « Enregistrer au format PDF », marges « Aucune », « Graphiques d'arrière-plan » coché.

Le prix (11 900 € HT), les options et le calendrier sont des propositions : à ajuster avant l'envoi.

## Avant la mise en ligne

1. **Retirer la fenêtre et la pastille « maquette »** : bloc `maquette` dans `assets/js/main.js` et styles `.maquette-modal` et `.pastille-maquette`.
2. **Brancher les formulaires** (contact, estimateur, recrutement). Aujourd'hui, ils portent l'attribut `data-demo` et n'envoient rien. Options :
   - une fonction serverless qui envoie un e-mail ;
   - un service RGPD hébergé en Europe.
3. **Faire valider par SKL :**
   - la grille tarifaire de l'estimateur ;
   - l'affichage public des repères chiffrés de la page Estimateur (par exemple 25 à 35 € HT de l'heure pour un agent) : à garder ou à masquer ;
   - les intitulés « accueil sécurisé » et « accompagnement VIP » au regard de l'autorisation CNAPS ;
   - le délai de rappel annoncé ;
   - les étapes de la méthode ;
   - les langues réellement proposées par les agents bilingues ;
   - la tenue décrite sur la page L'agence (« costume sombre ») ;
   - les mentions légales à compléter : forme juridique, capital, RCS, TVA intracommunautaire, hébergeur ;
   - la politique de confidentialité : prestataire de messagerie, transferts hors Union européenne, durées de conservation (3 ans pour les prospects, 2 ans pour les candidatures) ;
   - la taille maximale des pièces jointes du recrutement (5 Mo).
4. **Ouvrir l'indexation :**
   - remplacer `robots.txt` (voir le commentaire dans le fichier) ;
   - vérifier `sitemap.xml` ;
   - déclarer le site dans la Search Console.
5. **Référencement local :**
   - compléter la fiche Google Business Profile, avec le même nom, la même adresse et le même téléphone que le site ;
   - collecter de vrais avis clients.
6. **Version anglaise** native (balises `hreflang`) : à la place de Google Traduction.

## Crédits

- **Conception, design et intégration :** Levan Olhesashvili.
- **Photos, vidéo et logo :** SKL Security, depuis le site actuel. La vidéo a été recompressée et les images converties en WebP.
- **Polices :**
  - Cormorant Garamond (SIL Open Font License 1.1) ;
  - Manrope (SIL Open Font License 1.1).
  - Elles sont hébergées localement.
- **Icônes :** dessins Lucide (licence ISC).
