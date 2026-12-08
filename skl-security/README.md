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
- les ratios d'agents dépendent de l'événement et du public ;
- l'encadrement est automatique : un chef d'équipe à partir de 5 agents, un responsable de dispositif à partir de 30 ;
- chaque vacation est découpée au quart d'heure ;
- il applique les majorations de nuit, de dimanche et de jour férié, dont le lundi de Pâques et le 1er mai ;
- il applique aussi la vacation minimale, la mise en place, le délai d'urgence, les déplacements et l'hébergement.

**Ce qu'il affiche :**
- une fourchette HT et TTC ;
- un niveau de dispositif ;
- les notes réglementaires utiles : déclaration en mairie, palpation, accès PMR.

**Tous les tarifs sont réunis dans l'objet `CONFIG`**, en tête de fichier. SKL doit les valider avant la mise en ligne : les valeurs actuelles sont des moyennes de marché, pas la grille de SKL.

## Avant la mise en ligne

1. **Retirer la fenêtre et la pastille « maquette »** : bloc `maquette` dans `assets/js/main.js` et styles `.maquette-modal` et `.pastille-maquette`.
2. **Brancher les formulaires** (contact, estimateur, recrutement). Aujourd'hui, ils portent l'attribut `data-demo` et n'envoient rien. Options :
   - une fonction serverless qui envoie un e-mail ;
   - un service RGPD hébergé en Europe.
3. **Faire valider par SKL :**
   - la grille tarifaire de l'estimateur ;
   - les intitulés « accueil sécurisé » et « accompagnement VIP » au regard de l'autorisation CNAPS ;
   - le délai de rappel annoncé ;
   - les étapes de la méthode ;
   - l'hébergeur à citer dans les mentions légales.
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
