# Sellbird — ton commercial automatique pour les installateurs de pergolas & vérandas

[Sellbird](https://github.com/ethanplusai/sellbird) (open source, environ 8 500 étoiles sur GitHub) tourne
sur **ton abonnement Claude**, sans facture d'API. Toutes les 15 minutes, il :

1. **trouve** les installateurs sur Google Maps, ville par ville ;
2. **lit leur site** gratuitement et relève ce qui cloche ;
3. **trouve le gérant** sur leur site (« fondé par », « gérant »…) et **vérifie son e-mail** ;
4. **écrit en français** une séquence de 3 e-mails courts qui proposent une **maquette gratuite** de leur
   future page d'accueil ;
5. **envoie** depuis ta boîte Gmail, en respectant une montée en charge progressive, les heures de bureau
   et les désinscriptions ;
6. **lit les réponses**, prépare tes réponses, et te signale qui a dit oui.

Ce dossier contient sa configuration pour ta cible (27 villes de France, e-mails en français, ton offre),
et un installateur.

## Où le faire tourner

Sellbird doit rester allumé pour travailler seul.

| Option | Pour qui | Passif ? |
|---|---|---|
| **Ton ordinateur** (Mac ou PC) | Pour démarrer et valider les premiers lots | Seulement quand l'ordinateur est allumé |
| **Un petit serveur Linux** (VPS, environ 5 €/mois) avec Docker | Une fois les premiers lots validés | **Oui, 24 h/24** |

## Ce qu'il te faut (et ce que ça coûte)

| Quoi | Pourquoi | Prix |
|---|---|---|
| Claude Pro ou Max + Claude Code connecté (`claude login`) | Le « cerveau » de Sellbird | Ton abonnement actuel |
| **Google Workspace sur un domaine secondaire** (ex. `prenom-studio.fr`) | La boîte d'envoi. Jamais ton domaine principal | ~7 €/mois + ~10 €/an de domaine |
| Un service de **chauffe de boîte mail** (warmup), 2 à 4 semaines avant d'envoyer | Pour ne pas tomber en spam | Sellbird recommande TrulyInbox (lien affilié de Sellbird : https://trulyinbox.com/?via=sellbird), 22 $/mois pour la connexion API |
| **Reoon** (vérification des e-mails) | Sans vérificateur, Sellbird n'envoie **rien** | Gratuit jusqu'à 600 vérifications/mois |
| **DataForSEO** (recherche Google Maps) | Trouver les installateurs | **1 $ offert** : couvre le premier passage complet (27 villes × 6 recherches ≈ 0,32 $). Ensuite 50 $ de dépôt minimum |
| Hunter (facultatif) | Trouver le gérant quand le site ne le nomme pas | 25 recherches/mois gratuites |

## Installation (environ 20 minutes)

```bash
# 1. Récupère ton dépôt (si ce n'est pas déjà fait) et lance l'installateur
git clone -b claude/festive-hamilton-mjb8l1 https://github.com/coursilec-prog/Sites-analyse.git
bash Sites-analyse/sellbird-config/installer.sh        # installe dans ~/sellbird
```

> Ne lance pas `sellbird train` : il remplacerait cette configuration par une version générée
> depuis un site web. Tout ce qu'il produit est déjà écrit ici, à la main, pour ta cible.

2. **Complète `~/sellbird/sellbird.local.yaml`** : tous les « À REMPLIR » (ton prénom, ta marque,
   l'adresse d'envoi, ton adresse postale professionnelle dans `compliance.postal_address`).
3. **Mets tes clés dans `~/sellbird/.env`** (chaque ligne y est expliquée) :
   `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `REOON_API_KEY`, `DATAFORSEO_LOGIN`, `DATAFORSEO_PASSWORD`.
   Ne colle jamais ces clés dans une conversation.
4. Connecte Gmail (une fenêtre de connexion Google s'ouvre) :
   ```bash
   cd ~/sellbird && source .venv/bin/activate
   sellbird gmail auth && sellbird gmail test
   ```
5. Vérifie ton domaine d'envoi (SPF, DKIM, DMARC, âge, listes noires) et la chauffe :
   ```bash
   sellbird warmup
   ```
   Le jour où la chauffe commence, mets la date dans `channels.email.warmup.start_date`.

## Premier lancement

```bash
# Les signaux gratuits (site, avis, contact, gérant…) + le rang Google Maps et la vérification e-mail
sellbird signals --confirm free
sellbird signals --confirm MAPS_RANK,EMAIL_STATUS

# Chercher les installateurs : d'abord l'estimation, puis le vrai passage plafonné à 1 $
sellbird discover --provider dataforseo_maps --estimate
sellbird discover --provider dataforseo_maps --max-spend 1.00

# Ouvrir le tableau de bord (lien privé affiché dans le terminal), puis lancer le moteur
sellbird dashboard
sellbird run
```

Dans le tableau de bord :

1. **Set up → Signals** : en bas, le *cohort builder*. Garde les entreprises avec **note Google ≥ 4** et
   **au moins 8 avis**, et un site web.
2. **Your company → Your offer** : vérifie l'offre (« une maquette gratuite de votre future page
   d'accueil, avec vos photos et vos avis Google, prête sous 48 h ») et clique **Use this offer**.
3. **Outbound → Waiting for you** : chaque jour, relis les e-mails et clique **Approve**.

## Passer en mode passif

Après **1 ou 2 lots validés à la main** et une boîte bien chauffée :

- **Set up → Sending and keys** : active l'**autopilot** (il faut taper `autopilot` pour confirmer).
  Sellbird envoie alors seul, dans la limite quotidienne, et garde quand même pour toi tout e-mail
  qui contient un lien inconnu ou un texte suspect.
- Mets-le sur un **serveur Linux avec Docker** pour qu'il tourne 24 h/24 (guide :
  `~/sellbird/docs/docker.md`, tableau de bord accessible par tunnel SSH).
- `sellbird connect` : ajoute Sellbird à Claude. Tu demandes ensuite simplement à Claude
  **« Qu'est-ce qui m'attend ? »** ou **« Qu'as-tu fait cette nuit ? »**.
- Arrêt d'urgence à tout moment : `sellbird sending pause`.

## Quand un prospect dit oui

Sellbird le marque « Said yes to your offer », coupe ses relances et prépare une réponse. Ensuite :

1. Dans ton dépôt `Sites-analyse`, demande à Claude : **« Génère la maquette pour [entreprise], [site] »**.
   La machine du dossier `prospection/` audite son site et crée sa maquette premium avec ses photos
   et ses avis.
2. La maquette est mise en ligne sur Vercel, et le lien va dans la réponse préparée par Sellbird.
3. Tu valides la réponse, puis tu prends l'appel de 15 minutes.

## Règles qui protègent tes comptes

- **LinkedIn reste désactivé** et on ne fait **jamais** de démarchage à froid sur WhatsApp ou Malt :
  bannissement assuré.
- E-mails B2B uniquement, liés au métier du destinataire, avec ton identité, ton adresse
  professionnelle et une phrase de désinscription en français (déjà configurée). Sellbird applique
  automatiquement les « non merci », « STOP », « désabonner »…
- Commence petit : 30 e-mails par jour au maximum (déjà réglé), puis monte à 50 si les résultats
  et la délivrabilité suivent.
