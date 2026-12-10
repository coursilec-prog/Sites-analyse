# @e3d/lead

Pages Function `POST /api/lead` : reçoit la demande de contact de l'estimateur, la vérifie et la livre à l'entreprise.

Règle absolue : `{ ok: true }` n'est renvoyé qu'après acceptation de l'email par le canal principal. Tout le reste est une erreur explicite, jamais un faux succès.

## Contenu

| Fichier | Rôle |
| --- | --- |
| `functions/api/lead.ts` | Fichier d'entrée Pages Functions, à copier tel quel dans `functions/api/lead.ts` du projet Pages. Il importe `@e3d/lead`. |
| `src/handler.ts` | `handleLead(request, env, ctx?)` et `createPagesHandlers()`. |
| `src/env.ts` | `Env` typé et `resolveConfig(env)`. |
| `src/validate.ts` | Validation stricte de `LeadSubmission` (contrat de `@e3d/core`), sans dépendance. |
| `src/recompute.ts` | Lecture de `e3d-estimator.json` et recalcul du lead côté serveur (`checkLead`). |
| `src/adapters/` | `LeadAdapter` : `BrevoAdapter`, `ResendAdapter`, `CfEmailAdapter`, `WebhookAdapter`, `SheetsAdapter`. |
| `src/templates.ts`, `src/email-document.ts` | Emails texte et HTML. L'échappement HTML est fait en un seul endroit (`email-document.ts`). |
| `src/headers.ts` | `buildHeadersFile(config, options?)` pour `_headers`, `buildPagesVariables(config)`. |
| `examples/submission.example.json` | Corps de requête fictif pour les essais en développement. |

## Chaîne de traitement

Dans cet ordre. Chaque étape qui échoue arrête tout : aucun appel au canal d'envoi.

| Étape | Échec | Réponse |
| --- | --- | --- |
| Configuration lue dans l'environnement | variable manquante ou invalide | 500 `server` |
| Méthode | ni `POST` ni `OPTIONS` | 405 `invalid`, en-tête `Allow` |
| `Origin` dans `ALLOWED_ORIGINS` (égalité stricte) | absente ou étrangère | 403 `forbidden` |
| `Content-Type: application/json` | autre | 415 `invalid` |
| Taille ≤ 32 Ko, mesurée sur les octets lus | trop gros | 413 `invalid` |
| JSON | illisible | 400 `invalid` |
| Honeypot `hp` vide | rempli | 400 `spam` |
| `elapsedMs` ≥ 3000 | trop rapide | 400 `spam` |
| Jeton Turnstile présent | absent | 403 `forbidden` |
| `siteverify` avec l'IP du visiteur | refusé | 403 `forbidden` |
| | Cloudflare injoignable | 503 `server` |
| Hôte où le défi a été résolu (`hostname` de `siteverify`) parmi ceux d'`ALLOWED_ORIGINS`, c'est-à-dire `domain.host` | autre ou absent | 403 `forbidden` |
| Validation du payload | invalide | 400 `invalid` |
| Recalcul avec les données de la page (`e3d-estimator.json`) | données absentes ou réponses refusées | valeurs du navigateur livrées, marquées « non vérifié », note dans l'email ; sans effet sur la réponse |
| Webhook et Google Sheet (facultatifs, en parallèle) | échec | noté dans l'email, sans effet sur la réponse |
| Email à l'entreprise (canal principal) | échec | 502 `delivery-failed` |
| Confirmation au prospect (option) | échec | sans effet sur la réponse |
| | | 200 `{ ok: true, reference }` |

Le corps des réponses suit `LeadResponse` de `@e3d/core`. Toutes portent `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, `Vary: Origin` et, pour une origine autorisée seulement, `Access-Control-Allow-Origin`.

Points à connaître :

- Le webhook et la Sheet passent avant l'email, pour que leur échec soit écrit dans l'email à l'entreprise (« Transmission à vos outils »). Conséquence : si l'email échoue ensuite, la réponse est 502 alors que le webhook ou la Sheet ont pu recevoir la demande. Le visiteur qui réessaie crée alors un doublon avec une autre référence.
- Durée maximale dans le pire cas : Turnstile 5 s, lecture de `e3d-estimator.json` 2 s, webhook 3 × 2,5 s + 1 s d'attente, Sheet 6 s (en parallèle du webhook), email 8 s. Côté navigateur, prévoir un délai d'attente d'au moins 30 s avant d'afficher l'échec.
- Si le canal refuse la requête elle-même (400, 413, 415, 422), l'email est renvoyé une fois sans pièce jointe, avec une note. Une panne (5xx, délai dépassé, réseau) n'est pas rejouée : réponse 502.
- La référence a la forme `EST-AAMMJJ-XXXXXX` (date UTC de réception et suffixe aléatoire). Elle ne contient et ne dérive d'aucune donnée personnelle.
- La preuve de consentement livrée contient `receipt.ipHash` = SHA-256 hexadécimal de `IP_SALT + ":" + ip`. L'IP en clair n'est envoyée qu'à Cloudflare (`siteverify`). Pour vérifier une IP connue : `printf '%s:%s' "$IP_SALT" "$IP" | sha256sum`.
- Journalisation : une ligne JSON par requête, `{ evt, ref, code, status, ms }` plus des codes techniques (canal, code HTTP amont, chemin du champ invalide, noms de variables manquantes, `recomputed` pour une demande livrée). Jamais de valeur saisie, d'adresse, de numéro, d'IP ni de message d'erreur d'un service tiers.
- Pas de limitation de débit : Turnstile, le honeypot et le délai de saisie sont les seules barrières.

## Variables et secrets

Les destinataires et les origines viennent de l'environnement, jamais de la requête.

| Nom | Type | Obligatoire | Contenu |
| --- | --- | --- | --- |
| `TURNSTILE_SECRET_KEY` | secret | oui | Clé secrète du widget Turnstile. |
| `LEAD_CHANNEL` | variable | oui | `brevo`, `resend` ou `cf-email`. |
| `BREVO_API_KEY` | secret | si `brevo` | Clé API Brevo du compte du client. |
| `RESEND_API_KEY` | secret | si `resend` | Clé API Resend du compte du client. |
| `SEND_EMAIL` | binding `send_email` | si `cf-email` | Voir « Canal cf-email ». |
| `LEAD_RECIPIENTS` | variable | oui | Adresses de l'entreprise, séparées par des virgules (10 au plus). |
| `LEAD_FROM` | variable | oui | Expéditeur validé dans le canal : `adresse@domaine` ou `Nom <adresse@domaine>`. Les réponses du prospect à l'email de confirmation arrivent ici. |
| `COMPANY_NAME` | variable | oui | Nom commercial, affiché dans les emails. |
| `COMPANY_PHONE` | variable | non | Téléphone de l'entreprise, affiché dans la confirmation au prospect. |
| `ALLOWED_ORIGINS` | variable | oui | Origines exactes autorisées, séparées par des virgules : `https://estimation.client.fr`. |
| `IP_SALT` | secret | recommandé | Sel de l'empreinte d'IP. Absent : la demande est livrée sans empreinte, avec un avertissement dans l'email. |
| `WEBHOOK_URL` | variable | non | URL https du webhook. |
| `WEBHOOK_SECRET` | secret | si webhook | Clé HMAC. Sans elle le webhook est désactivé, avec un avertissement dans l'email. |
| `SHEET_URL` | secret | non | URL de l'application web Apps Script. À traiter comme un secret : qui la connaît peut écrire dans la feuille. |
| `CONFIRMATION_TO_PROSPECT` | variable | non | `true` pour envoyer la confirmation au prospect. Elle ne part que si la page publiée l'annonce aussi (`leads.confirmationToProspect`, d'où `buildPagesVariables` tire cette variable) et si le serveur a recalculé la demande. |
| `ASSETS` | binding fourni par Pages | — | Fichiers statiques du même déploiement. La Function y lit `e3d-estimator.json`. Rien à configurer. |

`buildPagesVariables(config)` produit les variables en clair à partir d'un `ClientConfig` et la liste des secrets à poser.
`LEAD_FROM` n'est pas dans `ClientConfig` : il s'ajoute avec `buildPagesVariables(config, { leadFrom })`.

Secrets (idéalement saisis par le client pendant la visio, le prestataire ne voit pas la valeur) :

```sh
wrangler pages secret put TURNSTILE_SECRET_KEY --project-name <projet>
wrangler pages secret put BREVO_API_KEY --project-name <projet>      # ou RESEND_API_KEY
wrangler pages secret put IP_SALT --project-name <projet>            # valeur : openssl rand -hex 32
wrangler pages secret put WEBHOOK_SECRET --project-name <projet>     # si webhook
wrangler pages secret put SHEET_URL --project-name <projet>          # si Google Sheet
```

Variables en clair : section `[vars]` du `wrangler.toml` du projet Pages, ou tableau de bord du projet. Aucun secret, aucune vraie clé dans le dépôt : `.dev.vars` et `.env*` sont ignorés par git.

## Recalcul côté serveur

Le build de l'estimateur écrit `e3d-estimator.json` à la racine du site : `{ format, template, client }`, c'est-à-dire le template du métier et la configuration publique du client, les mêmes données que la page (ni destinataires, ni webhook, ni Sheet). La Function le lit par la liaison `ASSETS` de Pages : ce sont toujours les données du déploiement qui a servi la page, même quand plusieurs clients sont construits à la suite. Le nom est réservé : un fichier du dossier `public/` du client ne peut pas le remplacer.

Pour chaque demande valide :

- les réponses du parcours (`project.inputs`) sont validées contre le template (`validateJourney`), puis `buildLead` de `@e3d/core` recalcule fourchette, détail, mentions, score, priorité, récapitulatif, zone et avertissements ; l'heure de création reste celle du navigateur, `receipt.receivedAt` porte celle du serveur ;
- ce sont ces valeurs qui partent dans l'email, la pièce jointe, le webhook et la Sheet, avec `receipt.recomputed: true` ;
- un écart avec ce qu'a envoyé le navigateur (fourchette, score ou priorité, avertissements, version du formulaire, client, métier) devient une note dans « Notes du serveur » ; ces notes ne citent que des montants, des scores et des phrases fixes, jamais un texte envoyé par le navigateur ;
- les preuves de consentement reçues sont comparées au texte et à la version du formulaire déployé (`verifyConsentProof` de `@e3d/legal`). Un écart est signalé dans l'email, la demande est quand même livrée : le texte affiché est public, un robot peut le recopier à l'identique, donc un refus ne prouverait rien ; il ferait en revanche perdre une vraie demande envoyée par une page restée ouverte pendant une mise à jour.

Si le fichier manque, est illisible ou tarde (plus de 2 s), ou si les réponses ne passent pas la validation : les valeurs du navigateur sont livrées telles quelles, `receipt.recomputed: false`, l'email l'indique (« Estimation envoyée par le navigateur, non vérifiée », score « non vérifié », « Avertissements du navigateur ») et aucune confirmation n'est envoyée.

Taille de la Function avec ce recalcul (mesurée avec esbuild, minifiée) : environ 115 Ko, 40 Ko gzip, contre 35 Ko et 13 Ko avant.

Email à l'entreprise : « Avertissements de l'estimation » (calculés par le serveur) ou « Avertissements du navigateur » (non recalculés), et « Notes du serveur » à part (configuration, écarts, preuves de consentement, pièce jointe refusée).

### Confirmation au prospect

Désactivée par défaut. Elle part vers une adresse saisie par le visiteur, donc rien de ce qu'il a tapé n'y figure :

- formule « Bonjour, » sans prénom ;
- récapitulatif limité aux valeurs fermées (options, nombres, oui ou non, code postal), avec les libellés du template : ni adresse, ni message ;
- fourchette et mentions recalculées par le serveur, mention « indicative et non contractuelle » ;
- lien « Revoir mon estimation » : `https://<domain.host>/` suivi du hash recalculé par `buildShareHash`, jamais l'adresse de page envoyée par le navigateur.

Elle n'est envoyée que si `CONFIRMATION_TO_PROSPECT` est activé, que la page publiée l'annonce (`leads.confirmationToProspect`), que le serveur a recalculé la demande et que le prospect a laissé une adresse. Sinon, une note le dit dans l'email à l'entreprise. L'interface suit le même réglage : bouton « Recevoir cette estimation » quand la confirmation est activée, « Être recontacté » sinon.

## En-têtes (`_headers`)

```ts
import { buildHeadersFile } from '@e3d/lead';

const content = buildHeadersFile(config, { robots: 'noindex' }); // robots : démos uniquement
```

- `Content-Security-Policy` avec `frame-ancestors 'self'` plus `config.domain.embedOrigins`, rien d'autre. Une entrée peut être une origine (`https://www.client.fr`) ou le seul joker d'hôte accepté, `https://*.filesusr.com` (cadre intermédiaire de l'élément HTML de Wix, à relever par test ; `filesusr.com` n'est pas dans la liste des suffixes publics, relevé le 10/12/2026). Tout autre joker fait échouer le build : un joker sur un suffixe public (`*.com`, `*.co.uk`, `*.pages.dev`) laisserait n'importe quel site encadrer l'estimateur.
- `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`.
- `Strict-Transport-Security: max-age=31536000`, sans `includeSubDomains` : l'estimateur peut être servi sur le domaine principal du client, dont les sous-domaines ne doivent pas être forcés en HTTPS à son insu.
- `Permissions-Policy` : caméra, micro, géolocalisation, paiement et USB refusés (rien ne s'en sert ; le plein écran reste permis pour le mode présentation).
- `/assets/*` : `Cache-Control: public, max-age=31536000, immutable` (chemins réglables avec `hashedAssetPaths`).
- `/embed.js` : cache court, 300 s par défaut (`embedMaxAge`).
- `X-Robots-Tag` seulement si `robots` est fourni.
- La CSP par défaut autorise l'application elle-même, Turnstile (`https://challenges.cloudflare.com`), les images `data:` et `blob:`, les styles en ligne, les workers `blob:` et, si `analytics` vaut `cf-web-analytics`, Cloudflare Web Analytics. Toute autre source (API d'adresse, WebAssembly…) s'ajoute avec `extraCsp`. Cette CSP n'a pas encore été essayée avec l'application : à valider avec `wrangler pages dev` sur le build réel.
- La fonction lève une erreur sur une valeur qui casserait ou élargirait un en-tête.
- `_headers` ne s'applique pas aux réponses des Functions : `handleLead` pose ses propres en-têtes.

## Clés de test Turnstile

Clés factices officielles, relevées le 10/12/2026 dans la documentation Cloudflare (Turnstile > Troubleshooting > Testing). Ce ne sont pas des secrets. Elles fonctionnent sur tout domaine, `localhost` compris.

| Clé de site | Comportement |
| --- | --- |
| `1x00000000000000000000AA` | réussit toujours, widget visible |
| `2x00000000000000000000AB` | échoue toujours, widget visible |
| `1x00000000000000000000BB` | réussit toujours, widget invisible |
| `2x00000000000000000000BB` | échoue toujours, widget invisible |
| `3x00000000000000000000FF` | force un défi interactif |

| Clé secrète | Comportement |
| --- | --- |
| `1x0000000000000000000000000000000AA` | la validation réussit toujours |
| `2x0000000000000000000000000000000AA` | la validation échoue toujours |
| `3x0000000000000000000000000000000AA` | erreur « jeton déjà utilisé » (`timeout-or-duplicate`) |

Les clés de site de test produisent le jeton `XXXX.DUMMY.TOKEN.XXXX`. Une clé secrète de test n'accepte que ce jeton ; une clé secrète réelle le refuse. Ne jamais laisser une clé de test en production : elle accepte n'importe qui. Avec une clé secrète de test, la fonction transmet toujours la demande à l'entreprise, avec un avertissement dans l'email, mais n'envoie jamais de confirmation au prospect. `siteverify` renvoie alors toujours l'hôte `example.com` : le contrôle de l'hôte est sauté avec ces clés, et seulement avec elles.

## Développement local

Fichier `.dev.vars` à la racine du projet Pages (ignoré par git), avec des valeurs de test :

```ini
TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA
LEAD_CHANNEL=brevo
BREVO_API_KEY=<clé d'un compte Brevo de test>
LEAD_RECIPIENTS=<adresse de test>
LEAD_FROM=<expéditeur validé dans Brevo>
COMPANY_NAME=Entreprise de test
ALLOWED_ORIGINS=http://127.0.0.1:8788
IP_SALT=sel-local
```

```sh
wrangler pages dev <dossier du build> --port 8788
curl -i -X POST http://127.0.0.1:8788/api/lead \
  -H 'Origin: http://127.0.0.1:8788' -H 'Content-Type: application/json' \
  --data-binary @packages/lead/examples/submission.example.json
```

En local `CF-Connecting-IP` peut manquer : l'empreinte d'IP est alors absente et l'email le signale.

Le dossier du build contient `e3d-estimator.json` : `wrangler pages dev` le sert par `ASSETS` comme en production. Le corps d'exemple ne vient d'aucune page réelle : il est livré non recalculé, avec une note. Pour voir le recalcul, envoyer une demande depuis la page servie.

## Test des 3 leads de bout en bout

À faire avec le client, sur le projet Pages déployé, avec des données fictives uniquement (prénom « Test », domaine en `.example` sauf l'adresse de réception du test). Les envois passent par le vrai formulaire : en production le jeton Turnstile ne peut pas être fabriqué.

Avant de commencer : `wrangler pages deployment tail --project-name <projet>` dans un terminal, pour lire les journaux.

1. Lead complet. Email, téléphone mobile, message, projet dans la zone. Attendu :
   - écran de succès avec une référence `EST-…` ;
   - email reçu par chaque destinataire, objet « Nouvelle demande · <métier> · priorité … · <référence> », même référence qu'à l'écran ;
   - boutons « Appeler », « WhatsApp », « Répondre par e-mail » fonctionnels sur téléphone ;
   - pièce jointe présente (`lead.json`, ou `lead.json.txt` avec Brevo) et lisible, avec `receipt.ipHash` rempli et aucune IP en clair ;
   - aucune ligne « Estimation non recalculée » dans les notes du serveur, et `"recomputed":true` dans la ligne de journal (sinon `e3d-estimator.json` n'est pas lu : vérifier qu'il est servi à la racine du site) ;
   - si activés : ligne dans la Google Sheet, réception du webhook avec signature valide et `receipt.recomputed: true`, confirmation reçue par le prospect, sans prénom, avec le récapitulatif, la mention « indicative et non contractuelle » et un lien « Revoir mon estimation » qui rouvre la même configuration.
2. Lead minimal. Téléphone seul, sans email ni message, code postal hors zone. Attendu : succès, email reçu, « Dans votre zone d'intervention : non », aucune confirmation au prospect.
3. Lead avec caractères spéciaux. Prénom `Test <b>&"é`, message sur plusieurs lignes avec `<script>alert(1)</script>`. Attendu : succès, texte affiché tel quel dans l'email, rien d'interprété.

Puis l'échec simulé, obligatoire :

4. Remplacer la clé du canal par une valeur invalide (`wrangler pages secret put BREVO_API_KEY`, puis redéployer), envoyer un lead. Attendu : message d'échec à l'écran, aucune référence, aucun email, ligne `"code":"delivery-failed"` avec `"primary":"http-401"` dans les journaux. Remettre la vraie clé, redéployer, renvoyer un lead et vérifier qu'il arrive.
5. Relire les journaux des cinq envois : aucune adresse, aucun numéro, aucun nom.

Si un email n'arrive pas alors que la réponse est 200 : le canal l'a accepté puis l'a perdu ou classé (indésirables, expéditeur non validé, DKIM/DMARC). Vérifier le journal d'envoi dans Brevo ou Resend. La Function ne voit pas les rebonds.

## Webhook

`POST` JSON `{ "event": "lead.created", "reference": "…", "lead": { … } }`, avec :

- `X-E3D-Signature: sha256=<hex>` : HMAC SHA-256 du corps brut, clé `WEBHOOK_SECRET` ;
- `X-E3D-Reference` : la référence, à utiliser pour dédoublonner ;
- `X-E3D-Attempt` : 1 à 3.

Trois tentatives au plus (attentes de 250 ms puis 750 ms) sur erreur réseau, délai dépassé, 5xx, 408, 425 ou 429. Un autre 4xx ou une redirection est un échec définitif. Le corps est identique d'une tentative à l'autre.

Vérification côté récepteur (Node) :

```js
import { createHmac, timingSafeEqual } from 'node:crypto';

const expected = 'sha256=' + createHmac('sha256', process.env.WEBHOOK_SECRET).update(rawBody).digest('hex');
const valid = expected.length === signature.length && timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
```

Zapier et Make ne vérifient pas une signature sans étape de code : à défaut, garder l'URL du webhook secrète.

## Google Sheet (Apps Script)

`SheetsAdapter` envoie `{ "reference": "…", "row": { … } }`. `row` est un objet plat aux clés stables (`reference`, `receivedAt`, `trade`, `priority`, `score`, `firstName`, `lastName`, `phone`, `email`, `postcode`, `inServiceArea`, `estimateLowTTC`, `estimateHighTTC`, `summary`, `message`, `consentRecontactAt`, `consentPhone`, `consentNewsletter`, `ipHash`, `recomputed`). `recomputed` vaut `false` quand la Function n'a pas pu recalculer l'estimation : les montants de la ligne sont alors ceux du navigateur. Une nouvelle clé s'ajoute toujours en fin de ligne ; sur une feuille créée avant son ajout, écrivez son nom en tête de la nouvelle colonne. Les cellules qui commencent par `=`, `+`, `-` ou `@` sont préfixées d'une apostrophe pour ne pas être lues comme des formules.

L'écriture n'est comptée comme réussie que si le script répond le JSON `{ "ok": true }`. Script minimal, non exécuté dans ce dépôt, à valider sur un compte de test :

```js
function doPost(e) {
  const data = JSON.parse(e.postData.contents);
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
  if (sheet.getLastRow() === 0) sheet.appendRow(Object.keys(data.row));
  sheet.appendRow(Object.keys(data.row).map((key) => data.row[key]));
  return ContentService.createTextOutput(JSON.stringify({ ok: true })).setMimeType(ContentService.MimeType.JSON);
}
```

Déploiement : « Application web », exécutée en tant que le propriétaire, accès « Tout le monde ».

## Canaux d'envoi

- Brevo (`POST https://api.brevo.com/v3/smtp/email`, en-tête `api-key`). L'API n'accepte pas l'extension `.json` en pièce jointe (liste relevée le 10/12/2026 sur la page de référence) : la pièce jointe part sous le nom `lead.json.txt`, contenu identique.
- Resend (`POST https://api.resend.com/emails`, `Authorization: Bearer`). Pièce jointe `lead.json`.
- `cf-email` : voir ci-dessous.

Un 2xx du canal signifie « accepté pour envoi », pas « arrivé en boîte de réception ».

Domaine d'envoi (faits vérifiés par ailleurs pendant le projet, non rejoués dans ce dépôt) :

- Brevo sans domaine authentifié : l'envoi part quand même, mais Brevo réécrit l'expéditeur en `nom@<id>.t-sender-sib.com`. Authentifier le domaine du client (DKIM, DMARC) pour garder `LEAD_FROM` tel quel.
- Resend sans domaine vérifié : l'envoi n'est possible que vers l'adresse du compte Resend. Vérifier le domaine avant de mettre d'autres destinataires dans `LEAD_RECIPIENTS`.
- Envoi natif Cloudflare : il exige que le DNS du domaine soit chez Cloudflare. `CfEmailAdapter` reste donc hors standard.

### Canal cf-email

`CfEmailAdapter` appelle `env.SEND_EMAIL.send({ from, to, subject, text, html, replyTo, attachments })`, l'API structurée décrite sur la page « Email Sending Workers API » de la documentation Cloudflare (lue le 10/12/2026). Rien de cela n'a été exécuté sur un compte réel. À vérifier avant tout usage chez un client :

- le binding `send_email` peut-il être déclaré sur un projet Pages (la documentation le montre pour un Worker) ;
- le domaine expéditeur doit être intégré à Email Service (sinon `E_SENDER_DOMAIN_NOT_AVAILABLE`) ;
- selon le plan, les destinataires doivent être des adresses vérifiées (sinon `E_RECIPIENT_PLAN_RESTRICTED` ou `E_RECIPIENT_NOT_ALLOWED`) ;
- l'intégration du domaine ne doit pas modifier les enregistrements MX de la messagerie du client ;
- forme réelle des erreurs levées (l'adaptateur ne journalise que `error.code` s'il a la forme `E_…`) ;
- acceptation d'une pièce jointe `application/json`.

## Tests

```sh
pnpm --filter @e3d/lead typecheck
pnpm --filter @e3d/lead test
```

Vitest, Node 22, `Request` et `Response` natifs, réseau simulé : aucun appel réel à Brevo, Resend ou Turnstile. Les données de test sont fictives (domaines `.example`, numéros des plages réservées à la fiction, IP de documentation).
