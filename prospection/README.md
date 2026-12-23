# Machine de prospection — installateurs de pergolas & vérandas

Chaque semaine, la machine :

1. **Trouve** les installateurs sur Google Maps dans ~70 villes de France (API Google Places).
2. **Garde** ceux qui ont de bons avis (note ≥ 4, au moins 8 avis) : ils ont du travail et de quoi payer.
3. **Audite** leur site dans un vrai navigateur, sur téléphone et sur ordinateur : mobile, HTTPS, bouton devis,
   téléphone cliquable, photos de chantiers, avis mis en avant, site daté, description Google, vitesse (Google PageSpeed).
4. **Note** chaque site de 0 à 100 (plus c'est haut, plus la refonte est justifiée) et retient les 20 meilleurs prospects.
5. **Génère une maquette premium** de leur futur site avec leur nom, leur ville, leur téléphone, leurs photos et
   leurs vrais avis Google (`maquettes/<entreprise>/`).
6. **Rédige 3 e-mails** personnalisés (J0, J+3, J+7) avec les constats de l'audit, le lien de la maquette
   et un lien WhatsApp pour répondre.

Toi, tu relis, tu importes le fichier dans ton outil d'envoi, et tu prends les appels.

> **Envoi et réponses automatiques :** Sellbird (voir `../sellbird-config/INSTALLATION.md`) peut prendre en
> charge la recherche, l'envoi et les réponses. Cette machine sert alors à **générer la maquette** des
> prospects qui disent oui.

## Avant le premier lot

| À faire | Où |
|---|---|
| Ajouter la clé Google Places (« Places API (New) » activée) | Menu de l'environnement Claude → Modifier → Secrets réseau : hôte `places.googleapis.com`, en-tête `X-Goog-Api-Key` |
| (Optionnel) Clé pour la vitesse Google PageSpeed | Même endroit : hôte `www.googleapis.com`, en-tête `X-Goog-Api-Key` (« PageSpeed Insights API » activée) |
| Remplir ton identité : prénom, nom, site, numéro WhatsApp au format 336…, e-mail | `config.json` → `expediteur` |
| Créer un domaine secondaire pour l'envoi (ex. `prenom-webdesign.fr`) et le chauffer 2 à 3 semaines | Chez ton registrar + ton outil d'envoi |
| Choisir l'URL des maquettes (projet Vercel) | `config.json` → `maquettes.url_base` |

## Lancer

```bash
cd prospection
npm run lot                                   # lot complet
npm run lot -- --villes "Nîmes,Avignon"       # test sur 2 villes
npm run lot:sans-sourcing                     # réutilise les prospects déjà trouvés
npm run audit -- https://un-site.fr           # auditer un seul site
```

Ou simplement demander à Claude : « lance la machine » (skill `.claude/skills/prospection-btp`).

## Ce que produit un lot (`data/lots/AAAA-MM-JJ/`)

| Fichier | Contenu |
|---|---|
| `rapport.md` | Les prospects retenus : note Google, score, e-mail trouvé, lien maquette |
| `emails.md` | Les 3 e-mails de chaque prospect, à relire |
| `import-envoi.csv` | À importer dans lemlist / Brevo / La Growth Machine (colonnes `objet_1`, `message_1`…) |
| `a-appeler.csv` | Installateurs bien notés **sans site** : à appeler directement |

## La liste France (`data/liste-france.csv`)

Tous les installateurs indépendants de pergolas et vérandas trouvés en France, avec leur site, triés du site
le plus faible (meilleur prospect) au plus solide. S'ouvre directement dans Excel ou Google Sheets.

| Colonne | Ce que c'est |
|---|---|
| `nom`, `site`, `ville`, `departement`, `region` | Qui et où |
| `pertinence` | « pergola / véranda / store » = cœur de cible ; « menuiserie / alu » = à vérifier |
| `note_google`, `nb_avis`, `telephone` | Quand ils sont connus (annuaire) |
| `score_opportunite` | 0 à 100 : plus c'est haut, plus le site a besoin d'une refonte |
| `constats` | Ce que l'audit a relevé (mobile, devis, téléphone, photos, HTTPS…) |
| `email_trouve` | Adresse trouvée sur le site |
| `a_verifier` | Appartenance possible à un réseau, ou entreprise de grande taille |

`data/liste-france-top.csv` : les meilleurs prospects pour commencer (pergola, véranda ou store, site faible
avec un score ≥ 40, ou site perdu). `data/a-appeler-annuaire.csv` : installateurs bien notés **sans site**
ou avec seulement une page Facebook (à appeler).

Sources : 8 agents de recherche (un par grande région) et l'annuaire public pergola-france.fr, parcouru en
entier (19 189 fiches). Sont écartés : enseignes nationales, franchises et réseaux, magasins, fabricants,
annuaires, entreprises notées moins de 4/5 ou avec moins de 8 avis.

Pour la mettre à jour :

```bash
node scripts/annuaire-pergola.js <dossier> --reprendre      # continue l'exploration de l'annuaire
NODE_USE_ENV_PROXY=1 node scripts/liste-web.js <dossier> --paralleles 10 --sans-pagespeed
```

`<dossier>` contient des fichiers JSON (une liste d'entreprises chacun : `nom`, `site`, `ville`,
`departement`, `activites`). Les sites déjà audités ne sont pas refaits.

## Règles

- **Jamais de démarchage à froid par WhatsApp, SMS, LinkedIn ou Malt** : comptes bannis.
  WhatsApp sert de bouton de réponse (le prospect écrit en premier).
- E-mails B2B uniquement : liés au métier du destinataire, identité claire, « STOP » respecté immédiatement.
- Une entreprise contactée n'est jamais recontactée par un lot suivant (`data/deja-contactes.json`).

## Réglages (`config.json`)

- `requetes` / `villes` : ce qu'on cherche et où. Pour changer de niche (piscinistes, couvreurs…), changer les requêtes,
  et adapter les textes du modèle (`template/index.html`) et des e-mails (`scripts/4-emails.js`).
- `filtres` : note et nombre d'avis minimum, réseaux et franchises à exclure.
- `lot_hebdo` : nombre de prospects par lot (20 conseillé au début, pour la délivrabilité).
