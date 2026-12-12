# Estimateur 3D

Un estimateur en ligne pour artisans : un parcours en étapes, une scène 3D qui suit les réponses, une fourchette de prix et une demande de contact. Une seule base de code, une config JSON par client, un build statique par client pour Cloudflare Pages.

## Démarrer

Node 22 et pnpm 10.

```bash
pnpm install
pnpm --filter @e3d/estimator dev                              # http://localhost:5331, démo pergola
E3D_CLIENT=demo-veranda pnpm --filter @e3d/estimator dev      # autre démo
```

En développement, `/api/lead` est simulé : succès par défaut, échec avec `?lead=fail`, lenteur avec `?lead=slow`.

## Vérifier

```bash
pnpm lint:claims    # chaînes interdites dans tout fichier servi
pnpm typecheck
pnpm test           # tests unitaires et parcours de bout en bout dans Chromium
pnpm build
```

Les tests de bout en bout utilisent Playwright 1.63.0 ; une fois : `pnpm --filter @e3d/embed exec playwright install chromium`.

## Construire pour un client

```bash
E3D_CLIENT=demo-pergola pnpm --filter @e3d/estimator build    # sortie : apps/estimator/dist
pnpm --filter @e3d/estimator size                             # budgets : 80 Ko gzip au chargement, 250 Ko pour la 3D
```

Le build valide la config et son template, et s'arrête si l'une des deux est invalide. `dist/` contient la page, les assets, `_headers` (politique de sécurité de contenu comprise), `embed.js`, `robots.txt` (aucun blocage : les démos sont exclues des moteurs par l'en-tête `noindex`) et `e3d-estimator.json` (template et configuration publique, relus par la Function pour recalculer chaque demande). La Function d'envoi des demandes est dans `apps/estimator/functions/api/lead.ts` ; ses variables sont décrites dans `packages/lead/README.md`.

Une config hors dépôt se désigne avec `E3D_CONFIG_ROOT=<dossier contenant configs/>`.

## Organisation

| Dossier | Rôle |
| --- | --- |
| `packages/core` | Moteur de prix en fonctions pures, parcours, TVA par ligne, urbanisme, offres, lien de partage, score, validation des configs. Un module par métier dans `src/trades/`. |
| `packages/scene3d` | Scènes Three.js par famille, chargées à la demande, avec repli 2D sans WebGL et description textuelle. |
| `packages/ui` | Composants Preact générés depuis le template : étapes, champs, résultat, formulaire, consentements. |
| `packages/lead` | Function Cloudflare Pages `POST /api/lead` et ses adaptateurs d'envoi. |
| `packages/embed` | Script d'intégration en iframe pour les sites tiers. |
| `packages/legal` | Mentions par métier, preuves de consentement, formulations interdites, gabarits de documents en brouillon. |
| `apps/estimator` | L'application livrée. |
| `apps/site` | Site de vente statique : config unique `site.config.ts`, démos en iframe, pages légales en brouillon ; le build de production est refusé tant qu'un point reste à décider (`pnpm --filter @e3d/site build:production` en donne la liste). |
| `configs/templates` | Un template par métier : étapes, champs, grille de prix par défaut, règles de TVA. |
| `configs/clients` | Une config par client : marque, zone, grille propre, options, destinataires. |
| `tools/lint` | Contrôle des chaînes interdites. |
| `tools/agents` | Chaîne de prospection B2B en jobs (`pnpm agents:run --help`), en simulation par défaut : aucun envoi, aucun service payant. Tableau de bord local : `pnpm dashboard`. |
| `tools/deliver` | Livraison d'un client : questionnaire, config, banc d'acceptation, build et contrôle, recette locale, mise en ligne (à blanc par défaut), remise, bilan à sept jours, journal. Voir `tools/deliver/README.md`. |
| `tools/dvf` | Ventes DVF (DGFiP) : téléchargement, nettoyage, agrégats par secteur pour l'estimation immobilière (`pnpm --filter @e3d/dvf dvf`). Les fichiers bruts restent dans `data/`, jamais versionné. |

Les JSON de `configs/` sont générés : `pnpm --filter @e3d/core configs:generate` après toute modification de `packages/core/scripts/templates/`.

## Règles du produit

- Une estimation n'est jamais un devis : fourchette, mention indicative, aucun engagement de prix.
- Chaque prix de grille porte sa source et sa date. Un poste sans source s'affiche « sur devis », jamais avec un prix inventé.
- La confirmation d'envoi ne s'affiche qu'après une réponse positive du serveur.
- Aucune donnée personnelle dans l'URL, le stockage du navigateur ou le lien de partage.
- Aucune preuve sociale qui ne soit pas vérifiable : ni avis, ni compteur, ni logo de client.
- Les gabarits de `packages/legal/templates` sont des brouillons à faire relire par un juriste.
