# @e3d/deliver

Outil en ligne de commande de livraison d'un estimateur à un client : du questionnaire rempli avec l'entreprise jusqu'à la mise en ligne sur son propre compte Cloudflare Pages, puis la remise et le bilan à sept jours. Chaque étape est une commande. Elle s'arrête avec un message qui dit quoi faire quand une entrée manque (code 2) ou quand un critère n'est pas rempli (code 1).

```bash
pnpm deliver <commande> --client <id> [options]     # depuis la racine du dépôt
pnpm deliver aide
```

Exemple complet, sur une entreprise inventée : `examples/questionnaire.example.json`, `examples/logo.svg`, `examples/statistiques.example.csv`.

## Règles

- **Le dossier d'un client est hors du dépôt public** : `data/clients/<id>/` (ignoré par git) ou le dossier désigné par `E3D_DELIVER_DIR`. Si ce dossier est dans un dépôt git sans y être ignoré (`git check-ignore`), l'outil n'écrit rien : destinataires, webhook, feuille et prix du client n'arrivent jamais dans un commit.
- **Rien n'est inventé** : une réponse absente garde la valeur du template ou le défaut du produit, et le compte rendu de la config le dit ligne par ligne. Un prix vient de l'entreprise (avec sa source et sa date) ou du template ; il reste `calibrated: false` tant que le banc n'a pas été passé sur des devis réels.
- **Aucun secret dans le dépôt, le journal, les comptes rendus ni les arguments** : le jeton Cloudflare se lit dans `CLOUDFLARE_API_TOKEN`, les clés se tapent à l'invite de wrangler, le sel et l'adresse de la feuille passent par l'entrée standard. Une option nommée `--token`, `--jeton`, `--cle`, `--secret`, `--api-key`, `--mot-de-passe`, ou une valeur qui ressemble à une clé, est refusée.
- **La mise en ligne est à blanc par défaut.** Le mode réel exige `--reel`, un client réel, un livrable identique à celui qui a passé le contrôle, couvert par le banc et construit depuis un code commité, le jeton dans l'environnement, un terminal, et la phrase de confirmation tapée (`deployer <projet>`). Aucune option ne remplace la phrase.
- **Le journal ne contient rien sur une personne** : identifiants, dates, commandes, empreintes, nombres et résultats ; ni demande de visiteur, ni adresse, ni téléphone.
- Les exemples et les tests n'utilisent que des valeurs manifestement fictives (domaines `.example`, SIRET `000 000 000 00000`, numéros `01 99 00 xx xx`). Une entreprise marquée fictive, ou qui porte ces marques, est refusée par le mode réel.

## Dossier d'un client

```
data/clients/<id>/
  questionnaire.json                    réponses de l'entreprise, logo à côté
  livraison.json                        réglages sans champ dans la config : expéditeur, CMS, DNS, identité légale
  configs/clients/<id>/config.json      config validée par validateClientConfig
  configs/clients/<id>/acceptance/quotes.json, public/logo.*
  configs/templates/<métier>.json       copie du template utilisé
  livrable/dist/                        ce qui part sur Pages : page, assets, _headers, embed.js
  livrable/functions/api/lead.js        la Function, regroupée en un seul fichier sans import
  livrable/MANIFEST.json                empreintes, commit, banc, poids
  rapports/                             config, acceptation, controle, recette-locale, recette-en-ligne,
                                        deploiement-a-blanc, deploiement, bilan-j7 (.md)
  remise/                               fiche-de-remise, mentions-legales, politique-de-confidentialite,
                                        integration, revocation (.md)
  journal.jsonl                         une ligne JSON par commande
```

## Les étapes

| Étape | Commande | Produit | S'arrête quand |
| --- | --- | --- | --- |
| Questionnaire | `questionnaire --client <id> --metier <métier>` | `questionnaire.json` vierge | un questionnaire existe déjà (sauf `--force`), métier inconnu |
| Config | `config --client <id> [--questionnaire <fichier>]` | `config.json`, `livraison.json`, `rapports/config.md` | réponse manquante ou invalide, réponse que le produit ne sait pas honorer |
| Banc | `acceptation --client <id> [--derogation "<motif>" --par "<nom>"]` | `rapports/acceptation.md` | moins de 3 devis, écart au-delà de ±15 %, devis fabriqués pour un vrai client |
| Build | `build --client <id>` | `livrable/` | pas de banc valable pour cette config, pas de clé de site Turnstile, échec du build de l'estimateur |
| Contrôle | `controle --client <id>` | `rapports/controle.md` | un contrôle en échec (liste plus bas) |
| Recette locale | `recette --client <id> --local` | `rapports/recette-locale.md` | livrable modifié depuis le build, un contrôle en échec |
| Mise en ligne | `deploiement --client <id> [--projet <nom>] [--reel]` | `rapports/deploiement-a-blanc.md` ou `deploiement.md` | une condition du mode réel manque |
| Recette en ligne | `recette --client <id> --url https://<hôte> [--envoi-test]` | `rapports/recette-en-ligne.md` | adresse qui n'est ni l'hôte de l'estimateur ni une adresse `.pages.dev` |
| Remise | `remise --client <id> [--date J] [--retrait-acces J] [--contact-editeur <email>]` | `remise/` | date invalide, retrait avant la remise |
| Bilan | `bilan --client <id> [--statistiques <f>] [--demandes <n>] [--performance <f>] [--date J]` | `rapports/bilan-j7.md` | fichier illisible, nombre invalide |
| Suivi | `journal --client <id>`, `etat --client <id>`, `tableau` | lecture seule | |

### 1. Questionnaire et config

`questionnaire` écrit un questionnaire vierge : toutes les clés, chaque poste de prix avec la valeur du template en référence, chaque option du métier, et une aide (`aide`) pour les questions délicates. `config` lit les réponses, les vérifie toutes d'un coup (chaque problème avec son chemin) et écrit la config à partir du template du métier.

| Clé | Contenu | Si la réponse manque |
| --- | --- | --- |
| `format`, `clientId`, `trade`, `answeredOn` | `e3d-questionnaire/1`, identifiant du client (nom du dossier), métier (`configs/templates/<métier>.json`), date des réponses | arrêt |
| `fictitious` | `true` pour une entreprise inventée (documentation, tests) | `false` |
| `company.name`, `legalName`, `siret`, `email` | nom commercial, raison sociale, SIRET, email de contact public | arrêt |
| `company.legalForm`, `registration`, `vatNumber`, `publicationDirector`, `mediator`, `address`, `phone`, `whatsapp`, `website` | identité légale et coordonnées | « à compléter » dans les mentions légales ; pas de bouton d'appel sans téléphone |
| `vat.regime` | `assujetti` ou `franchise` | arrêt ; la franchise arrête aussi la config : le moteur n'a ni taux nul ni mention de franchise |
| `insurance`, `rge`, `labels` | décennale ; qualification RGE datée (une date passée arrête la config) ; labels réellement détenus | non affichés |
| `reviewsUrl` | lien des avis : gardé dans `livraison.json`, jamais affiché (aucune preuve sociale) | rien |
| `legalPages.legalNoticeUrl`, `privacyPolicyUrl` | adresses des pages légales | arrêt |
| `retentionMonths` | durée de conservation des demandes, décidée par l'entreprise | 36 mois, signalé « à confirmer » |
| `brand.colors`, `logo`, `fonts`, `poweredBy` | couleurs `#RRGGBB` (contraste ajusté au build), logo à côté du questionnaire (SVG sans script ni ressource externe, 300 Ko au plus), polices système | défauts du produit, nom en texte sans logo |
| `prices.source`, `prices.validFrom` | source et date de la grille de l'entreprise | « Grille communiquée par l'entreprise », date des réponses |
| `prices.items.<poste>` | `valueHT` (nombre, ou `[min, max]`) ou `onQuote: true` (« sur devis ») ; `unit` vérifiée contre le template | prix de marché du template, non calibré, signalé |
| `options.<champ>.<option>` | `offered`, `label` | proposée comme dans le template |
| `zones.serviceArea`, `coefficients`, `mode`, `outOfArea` | départements servis, coefficients, mode régional, hors zone | arrêt pour la zone ; défauts du produit sinon |
| `range`, `display`, `credit`, `booking` | fourchette, prix avant le formulaire, cases d'accord, crédit, prise de rendez-vous | défauts du produit |
| `leads.recipients`, `leads.sender` | destinataires (10 au plus, jamais envoyés au navigateur) ; expéditeur validé dans le service d'envoi, `LEAD_FROM` | arrêt |
| `leads.channel` | `brevo`, `resend` ou `cf-email` | `brevo` |
| `leads.senderDomainAuthenticated`, `resendAccountEmail` | domaine d'expédition authentifié (DKIM, DMARC) ; adresse du compte Resend | voir les arrêts |
| `leads.confirmationToProspect` | email de confirmation au visiteur. Non par défaut. S'il est activé, chaque demande envoie, depuis l'expéditeur de l'entreprise, un email à l'adresse saisie dans le formulaire (référence, résumé du projet, fourchette avec la mention indicative, lien pour revoir l'estimation, nom et téléphone de l'entreprise). Cette adresse n'est pas vérifiée et chaque confirmation compte dans le quota d'envoi. | `false` |
| `leads.webhook`, `leads.sheet` | webhook signé (`tool` : nom de l'outil, repris dans la politique de confidentialité) ; Google Sheet (adresse traitée comme un secret) | aucun |
| `estimator.host` | nom d'hôte exact qui sert l'estimateur : le sous-domaine dédié, ajouté au projet Pages et déclaré dans le widget Turnstile. Ni le site principal, ni l'adresse `.pages.dev`. | arrêt |
| `estimator.embedOrigins` | origines exactes des pages qui intègrent l'estimateur | origine de `company.website`, signalé |
| `estimator.cms`, `dnsProvider` | CMS du site (guide d'intégration) ; hébergeur du DNS (limitation de débit possible ou non) | rien |
| `turnstileSiteKey` | clé de site du widget créé dans le compte de l'entreprise | le build s'arrête |
| `analytics` | `none` ou `cf-web-analytics` | `none` |
| `quotes.synthetic`, `quotes.items` | trois devis réels récents, anonymisés : réponses du parcours et total TTC ; `synthetic: true` pour un jeu fabriqué | le banc s'arrête |
| `aide` | textes d'aide du questionnaire vierge, ignorés | |

Arrêts de la config (code 2) : TVA en franchise ; RGE expirée ; domaine apex (il faudrait la zone DNS chez Cloudflare) ; `estimator.host` égal au site de l'entreprise ou présent dans `embedOrigins` ; clé de test Turnstile pour un client ; `cf-email` sans DNS chez Cloudflare ; Resend sans domaine vérifié avec un destinataire autre que l'adresse du compte ; toutes les options d'un champ obligatoire retirées ; devis avec une adresse ou un téléphone ; poste, option ou clé inconnus ; unité différente de celle du template. Avertissements sans arrêt : Brevo sans domaine authentifié (Brevo réécrit l'adresse d'expéditeur), confirmation au visiteur activée, hôte en `.pages.dev`, intégration Wix (domaine intermédiaire à relever), postes laissés au template.

```
$ pnpm deliver config --client atelier-fictif-pergolas
Config de « atelier-fictif-pergolas » écrite : …/configs/clients/atelier-fictif-pergolas/config.json
Template « pergola » 2.0.0, 9 prix de l'entreprise, 17 laissés au template, 3 devis.
  attention : Client fictif (questionnaire marqué « fictitious », SIRET 000 000 000 00000, …) : la chaîne se déroule, le déploiement réel sera refusé.
  attention : 14 poste(s) restent au prix de marché du template, non calibré : à faire confirmer par l’entreprise.
  attention : 28 option(s) sans réponse : proposées comme dans le template.
Compte rendu : …/rapports/config.md
```

### 2. Banc d'acceptation

Le prix central calculé par le moteur (`runAcceptance` de `@e3d/core`) est comparé au total TTC de chaque devis : tolérance ±15 %, trois devis au moins. En cas d'échec, le build est refusé tant qu'un banc valable ne couvre pas la config et les devis actuels (empreintes au journal). Pour passer outre : `--derogation "<motif>" --par "<nom>"`, motif de 10 caractères au moins ; la dérogation est consignée au journal, rappelée par le contrôle et ne couvre plus rien dès que la config ou les devis changent.

Sur des devis réels, un banc réussi marque `calibrated: true` les postes de la grille de l'entreprise lus par ces devis, avec la mention « vérifié au banc d'acceptation du … sur N devis réels » dans leur source. Les postes laissés au template ne sont jamais marqués. Des devis fabriqués (`synthetic: true`) exercent le banc pour une démonstration ou un client fictif, et sont refusés pour un vrai client.

```
$ pnpm deliver acceptation --client atelier-fictif-pergolas
devis    total TTC  calculé TTC  écart   verdict
devis-1  13 040 €   12 300 €     −5,7 %  ok
devis-2  30 410 €   32 700 €     +7,5 %  ok
devis-3  4 980 €    4 600 €      −7,6 %  ok
Banc réussi : 3 devis, écart maximal 7,6 % (tolérance ±15 %).
```

### 3. Build et contrôle avant envoi

`build` construit l'estimateur du client (`E3D_CLIENT`, `E3D_CONFIG_ROOT` = dossier du client, `NODE_ENV=production`), regroupe la Function `functions/api/lead.ts` en un seul fichier sans import, et écrit `MANIFEST.json`. Le build de l'estimateur reconstruit aussi `packages/embed/dist/embed.js`.

`controle` relit le livrable tel qu'il partira :

- livrable identique au build, config identique, banc valable (une dérogation apparaît en « attention »), commit du code (`-modifie` si l'arbre avait des modifications) ;
- fichiers attendus (`index.html`, `_headers`, `embed.js`, assets, logo, Function) ; aucun `.dev.vars`, `.env`, `wrangler.toml`, `.npmrc` ni carte de source ;
- `_headers` identique à `buildHeadersFile(config)` : politique de contenu, `nosniff`, `Referrer-Policy`, cache immuable des assets, règle de `embed.js`, pas de `noindex` sur un vrai client, limites de Pages (100 règles, 2 000 caractères par ligne) ;
- poids : 80 Ko gzip de JS au chargement, 250 Ko pour le plus gros fichier à la demande ; 20 000 fichiers et 25 Mio par fichier au plus ;
- chaînes interdites de `tools/lint/banned-claims.txt` sur chaque fichier texte ; aucune clé Brevo, Resend, secrète Turnstile, privée, ni jeton Cloudflare ;
- clé de site Turnstile du client présente, aucune clé de test Cloudflare ;
- aucun destinataire, ni l'adresse du webhook ou de la feuille, dans le bundle ou la Function ;
- pages légales : une adresse sur l'hôte de l'estimateur doit correspondre à un fichier, sinon Pages servirait l'estimateur à sa place ;
- Function : chargée en isolation et appelée sans variables, elle doit répondre 500 sans aucun appel réseau.

### 4. Recette locale sous `wrangler pages dev`

`recette --local` copie le livrable dans un dossier temporaire, y ajoute un `.dev.vars` (mode 600 : variables de `buildPagesVariables(config, { leadFrom })`, origine locale, secrets fictifs) et un middleware qui détourne les appels sortants de la Function vers une doublure locale (Turnstile `siteverify`, Brevo, Resend, webhook, feuille) et refuse tout autre hôte. `wrangler pages dev` sert cette copie sur `127.0.0.1` ; Chromium l'ouvre sous le vrai nom d'hôte de l'estimateur (résolu vers `127.0.0.1`), avec un faux widget Turnstile qui rend le jeton de test.

Contrôles : page et en-têtes servis (CSP égale à celle de la config), `robots.txt`, poids de la première vue, cache de `embed.js`, Function (405 en GET, pré-vérification 204, origine étrangère 403, `text/plain` 415), parcours complet dans Chromium jusqu'au formulaire, envoi d'une demande de test avec une identité fictive, largeur mobile, aucune requête vers un tiers non déclaré, console, puis côté doublure : jeton vérifié, email aux destinataires de la config avec la référence et la pièce jointe, confirmation au visiteur seulement si elle est activée, webhook signé, aucun autre appel. Le serveur, la doublure et le navigateur sont arrêtés à la fin, la copie est supprimée.

```
$ pnpm deliver recette --client atelier-fictif-pergolas --local
Recette locale : wrangler pages dev sur une copie du livrable, http://estimation.atelier-fictif.example:5870 (résolu vers 127.0.0.1), services sortants remplacés par une doublure locale.
ok         En-têtes de sécurité servis : CSP conforme (frame-ancestors 'self' https://www.atelier-fictif.example), nosniff, strict-origin-when-cross-origin
attention  robots.txt : pas de fichier robots.txt (200, text/html) : Pages sert la page de l'estimateur à cette adresse ; …
ok         Function /api/lead : variables complètes (GET 405), pré-vérification 204 pour http://estimation.atelier-fictif.example:5870, origine étrangère 403, text/plain 415
ok         Parcours jusqu’au formulaire : 5 étape(s), vue « result », fourchette affichée, formulaire affiché, vue 3D « ready »
ok         Demande de test : référence EST-261210-85RGSG
ok         Email de la demande (brevo) : vers 1 destinataire(s) de la config, objet avec la référence, pièce jointe lead.json.txt
ok         Confirmation au visiteur : désactivée, rien envoyé au visiteur
ok         Aucun autre appel sortant de la Function : 2 appel(s), tous vers un service attendu
```

### 5. Mise en ligne sur le compte du client

Faits vérifiés dans la documentation de Cloudflare le 10/12/2026 :

- Pages accepte un sous-domaine du client avec un simple CNAME chez son hébergeur DNS, sans transférer le DNS. Le domaine est d'abord associé au projet, le CNAME ensuite (sinon erreur 522) ; des enregistrements CAA éventuels doivent autoriser les autorités de Cloudflare. Un domaine apex exige la zone chez Cloudflare.
- Aucun rôle ne se limite à un seul projet : l'accès se donne au niveau du compte, par un jeton d'API personnalisé avec la permission « Compte > Cloudflare Pages > Modifier », créé par le client, avec une expiration courte.
- Un projet créé par envoi direct ne peut pas être relié ensuite à un dépôt Git.
- L'envoi d'email par Cloudflare exige un DNS chez Cloudflare : Brevo est le canal par défaut. Sans domaine authentifié, Brevo réécrit l'adresse d'expéditeur. Resend n'envoie qu'à l'adresse du compte tant qu'aucun domaine n'est vérifié.
- Une variable ou un secret modifié s'applique au déploiement suivant. Sans fichier `wrangler.toml` (volontairement absent), les variables restent modifiables dans le tableau de bord.

Séquence affichée à blanc, exécutée en mode réel :

1. `GET /accounts/$CLOUDFLARE_ACCOUNT_ID/pages/projects/<projet>` : le projet existe-t-il ?
2. `wrangler pages project create <projet> --production-branch main --compatibility-date 2026-12-01` ; le sous-domaine `.pages.dev` est lu dans la réponse (Cloudflare ajoute un suffixe si le nom est pris).
3. `PATCH` du projet : variables en clair (`LEAD_CHANNEL`, `LEAD_RECIPIENTS`, `LEAD_FROM`, `COMPANY_NAME`, `COMPANY_PHONE`, `ALLOWED_ORIGINS`, `CONFIRMATION_TO_PROSPECT`, `WEBHOOK_URL`), issues de `buildPagesVariables`.
4. `wrangler pages secret put <NOM> --project-name <projet>` pour chaque secret : `TURNSTILE_SECRET_KEY`, `BREVO_API_KEY` ou `RESEND_API_KEY`, `WEBHOOK_SECRET` tapés par le client à l'invite ; `IP_SALT` (32 octets aléatoires) et `SHEET_URL` envoyés sur l'entrée standard.
5. `wrangler pages deploy dist --project-name <projet> --branch main --commit-dirty=true --commit-message "livrable <empreinte>"`, depuis `livrable/` (wrangler y lit `functions/`).
6. `POST …/domains` avec l'hôte de l'estimateur, puis le CNAME posé par le client, puis l'attente du statut `active`.
7. `recette --url https://<hôte>`.

Le projet est nommé `estimateur-<id>` (`--projet` pour un autre nom). Le plan à blanc liste aussi les préalables (compte du client avec double authentification, jeton, identifiant du compte, widget Turnstile sur l'hôte, compte d'envoi) et la limitation de débit possible.

```
$ pnpm deliver deploiement --client atelier-fictif-pergolas --reel
Client fictif (questionnaire marqué « fictitious », …) : aucun déploiement réel.
$ pnpm deliver deploiement --client atelier-fictif-pergolas --reel --token jeton-fictif
Option « --token » refusée : un jeton ou une clé ne se passe jamais en argument (…). Le jeton Cloudflare se lit dans la variable d'environnement CLOUDFLARE_API_TOKEN ; les clés se tapent à l'invite de wrangler.
```

Ce qui n'a jamais été exécuté sur un vrai compte : la passerelle réelle (appels à l'API Cloudflare et à wrangler authentifié), la réponse exacte de l'API (champ `subdomain`, statut du domaine), le comportement du `PATCH` sur les variables absentes du corps (la documentation dit qu'une clé mise à `null` est supprimée ; que les autres restent intactes est à confirmer au premier déploiement), l'invite de `wrangler pages secret put`, l'activation du domaine et du certificat, le vrai widget Turnstile, l'envoi réel par Brevo ou Resend. Le parcours du mode réel est testé avec une passerelle factice (`tests/deploy.test.ts`).

### 6. Recette en ligne

`recette --url https://<hôte>` refait les contrôles HTTP et le parcours dans Chromium sur l'adresse publique (l'hôte de l'estimateur ou une adresse `.pages.dev`). Aucune demande n'est envoyée sans `--envoi-test`, qui n'est accepté que sur l'hôte de l'estimateur (la seule origine que la Function accepte) et exige `E3D_RECETTE_EMAIL` si la confirmation au visiteur est activée. La réception par l'entreprise reste à confirmer par elle.

### 7. Limitation de débit de `/api/lead`

D'après la documentation de Cloudflare (10/12/2026) : la liaison de limitation de débit (`ratelimits`) existe pour les Workers mais ne figure ni parmi les liaisons des Pages Functions ni parmi les clés de configuration d'un projet Pages ; la Function n'a donc pas de limite propre. Les règles de limitation de débit du WAF existent en offre gratuite (une règle, par IP, période de 10 secondes, blocage de 10 secondes, condition sur le chemin), mais elles s'appliquent à une zone : avec un DNS hors de Cloudflare, les requêtes ne passent pas par une zone du client.

L'outil n'exécute aucune action sur le compte du client pour cela. Selon `estimator.dnsProvider` :

- DNS chez Cloudflare : la fiche de remise guide le client pas à pas (règle sur `/api/lead`, 3 requêtes en 10 secondes par IP, blocage de 10 secondes, puis une demande de test), et le plan de mise en ligne donne la requête API équivalente, à exécuter seulement avec l'accord du client et un jeton qui peut modifier les règles WAF de la zone (le jeton Pages ne le peut pas).
- Autre DNS : pas de règle possible sans déplacer la zone. Protections en place : Turnstile vérifié côté serveur pour chaque envoi, taille de requête limitée, origine contrôlée ; le quota du compte d'envoi borne le nombre d'emails. En urgence, supprimer la clé API dans le compte d'envoi arrête l'envoi aussitôt (un secret modifié dans Pages ne vaut qu'au déploiement suivant).

Une vraie limite côté Function demanderait une évolution du code (liaison de service vers un Worker qui utilise `ratelimits`, ou un Durable Object).

### 8. Remise

`remise` écrit dans `remise/` la fiche de remise, les mentions légales et la politique de confidentialité du client (modèles de `@e3d/legal/templates`, `renderTemplate` et `clientTemplateVariables`), le guide d'intégration (`embed.js` pour WordPress, Webflow, Shopify, Wix et Wix Studio, ou un lien) et la liste des accès à retirer (jeton d'API d'abord, membre invité, clés montrées pendant l'installation) avec sa date (`--retrait-acces`, par défaut le jour de la remise). Les champs que l'outil sait remplir le sont (procédure de changement de destinataire, contact de l'éditeur par `--contact-editeur` ou `E3D_EDITEUR_CONTACT`, identité légale du questionnaire, outil du webhook) ; les autres restent « [À COMPLÉTER : …] » et sont listés à l'écran. Les documents sont des brouillons à faire relire.

```
$ pnpm deliver remise --client atelier-fictif-pergolas --contact-editeur contact@editeur.example --retrait-acces 2026-12-17
  mentions-legales.md : 3 champ(s) à compléter
  politique-de-confidentialite.md : 2 champ(s) à compléter
  à compléter dans mentions-legales.md : [À COMPLÉTER : nom et coordonnées du médiateur de la consommation]
Accès à retirer le 17/12/2026 : remise/revocation.md
```

### 9. Bilan à sept jours

`bilan` n'appelle aucun service : il lit les fichiers donnés. Une case vide est une donnée absente, jamais une estimation ; le taux de demandes par visite n'est calculé que si les deux nombres sont fournis.

- `--statistiques` : export CSV (séparateur `;` ou `,`, colonnes `date`, `visites`, `pages vues`) ou JSON `{ "source", "from", "to", "visits", "pageViews", "days": [{ "date", "visits", "pageViews" }] }`.
- `--demandes` : nombre de demandes reçues, compté par l'entreprise.
- `--performance` : rapport Lighthouse ou réponse PageSpeed Insights en JSON (score, LCP, CLS, TBT ; INP seulement depuis les données de terrain).
- La date de mise en ligne vient du journal (dernier déploiement réel réussi).

### 10. Journal, état, tableau

`journal` affiche le journal du client, `etat` la dernière issue de chaque étape, `tableau` toutes les livraisons du dossier (dernière étape, mise en ligne, délai depuis le questionnaire, écart maximal du banc, dérogations, bilan prévu).

## Variables d'environnement

| Variable | Rôle |
| --- | --- |
| `E3D_DELIVER_DIR` | dossier des clients (par défaut `data/clients/`) |
| `E3D_PORT_OFFSET` | décalage des ports, comme le reste du dépôt |
| `E3D_OPERATEUR` | nom de la personne qui lance les commandes, noté au journal |
| `E3D_EDITEUR_CONTACT` | adresse de contact de l'éditeur pour la fiche de remise |
| `E3D_RECETTE_EMAIL` | boîte lue par l'opérateur, pour un envoi de test en ligne quand la confirmation au visiteur est activée |
| `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | mode réel seulement : jeton créé par le client et identifiant de son compte |

## Ports et tests

| Port | Rôle |
| --- | --- |
| 5370 + `E3D_PORT_OFFSET` | `wrangler pages dev` de la recette locale |
| 5371 + `E3D_PORT_OFFSET` | doublure des services sortants |
| 5372 + `E3D_PORT_OFFSET` | inspecteur de wrangler |

```bash
pnpm --filter @e3d/deliver test        # tests unitaires et chaîne complète (build, wrangler pages dev, Chromium)
pnpm --filter @e3d/deliver typecheck
```

`tests/chain.e2e.test.ts` déroule toute la chaîne sur l'entreprise fictive jusqu'à la recette locale, puis la mise en ligne à blanc, la remise et le bilan, et vérifie qu'un livrable altéré est refusé. `tests/deploy.test.ts` prouve que le mode réel ne s'exécute ni sans `--reel` ni sans la phrase de confirmation.
