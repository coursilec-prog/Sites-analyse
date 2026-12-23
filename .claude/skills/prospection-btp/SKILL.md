---
name: prospection-btp
description: Lancer un lot hebdomadaire de la machine de prospection webdesign pour les installateurs BTP (pergolas, vérandas…) — sourcing Google Places, audit automatique des sites, maquettes personnalisées, séquence de 3 e-mails. À utiliser quand l'utilisateur demande de « lancer la machine », « faire un lot », « trouver des prospects » ou « préparer les e-mails de la semaine ».
---

# Machine de prospection BTP

Code dans `prospection/` (voir `prospection/README.md`). Niche, villes, filtres et identité
de l'expéditeur sont dans `prospection/config.json`.

## Lancer un lot

1. Vérifier que `config.json` → `expediteur` est rempli (pas de « À REMPLIR »). Sinon, demander les infos à l'utilisateur avant d'écrire des e-mails.
2. Depuis `prospection/` : `npm run lot` (ou `npm run lot -- --villes "Nîmes,Avignon"` pour un test).
   - La clé Google Places est injectée par le proxy (secret réseau `places.googleapis.com`, en-tête `X-Goog-Api-Key`). Si l'API répond 403 / clé invalide : dire à l'utilisateur de l'ajouter dans les réglages de l'environnement, ne jamais lui demander de la coller dans le chat.
   - `npm run lot:sans-sourcing` réutilise `data/leads.json` (pas d'appel Google).
3. Regarder 2 ou 3 maquettes générées dans `maquettes/` (captures Playwright) avant de les déployer.
4. Déployer le dossier `maquettes/` sur Vercel (un seul projet, un sous-dossier par prospect) et vérifier que `config.json` → `maquettes.url_base` correspond à l'URL du projet ; sinon corriger puis relancer `npm run lot:sans-sourcing` pour régénérer les liens.
5. Résumer le lot à l'utilisateur : nombre de prospects, top 5 (nom, ville, note, score), chemin de `data/lots/<date>/emails.md` et `import-envoi.csv`.

## Règles à ne jamais enfreindre

- **Aucun envoi automatique sans accord explicite** de l'utilisateur pour ce lot (ou une autorisation durable écrite par lui).
- **Pas de prospection à froid par WhatsApp, SMS, LinkedIn ou Malt** : risque de bannissement des comptes. WhatsApp sert uniquement de lien de réponse dans les e-mails (le prospect écrit en premier).
- E-mails B2B uniquement, liés à l'activité du destinataire, avec l'identité de l'expéditeur et la mention « STOP ». Toute réponse « STOP » : ajouter l'entreprise à `data/deja-contactes.json` avec `"stop": true`.
- Ne jamais inventer de chiffres sur le prospect : les constats viennent de l'audit, la vitesse n'est citée que si elle vient de Google PageSpeed.
- Ne jamais recontacter une entreprise déjà présente dans `data/deja-contactes.json`.
