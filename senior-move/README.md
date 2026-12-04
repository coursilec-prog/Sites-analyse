# Senior Move : refonte du site seniormove.fr

Dossier complet de la refonte proposée à Alexandre Steineur, coach sportif pour seniors à Dieppe et Rouen.

- **Maquette en ligne** : https://senior-move.vercel.app (non indexée)
- **Page à envoyer au client** : https://senior-move.vercel.app/proposition
- **Site actuel** : https://www.seniormove.fr (Wix)

## Ce que contient ce dossier

| Chemin | Contenu |
|---|---|
| `analyse/AUDIT.md` | audit chiffré du site actuel (performance, mobile, référencement, accessibilité, contenus), 8 pages mesurées le 3 décembre 2026 |
| `analyse/audit.json` | toutes les mesures, avec leur source |
| `analyse/CONTENT.md` | tout le contenu réel du site actuel, page par page, et les 18 contradictions à faire arbitrer |
| `analyse/BRAND.md` | identité actuelle (logo, couleurs, polices, photos, ton) et direction artistique retenue |
| `analyse/STRATEGY.md` | objectifs, publics, parcours, arborescence, redirections |
| `analyse/captures-site-actuel/` | captures du site Wix, ordinateur et téléphone |
| `analyse/reference-pinterest.jpg` | la référence de style fournie |
| `DESIGN.md` | la spec de design unique (règles, jetons, composants, mouvement) |
| `site/` | le générateur statique et tout le code de la maquette |

## Le site

Générateur statique sans aucune dépendance (Node 18 ou plus).

```
cd site
node build.mjs              # construit dist/
node tools/serve.mjs 4180   # aperçu local
node tools/links.mjs        # liens internes, ancres et fichiers
node tools/qa.cjs           # toutes les pages de 360 à 1920 px : débordement, erreurs, apparitions, titres, tailles
node tools/measure.cjs      # mesures du nouvel accueil, même méthode que l'audit
```

Pages : accueil, avance immédiate, établissements, séance découverte, contact, conseils et un article, mentions légales, conditions de vente, crédits photos, 404, proposition.

### Règles tenues par le build

- Aucun point et aucun tiret dans les textes affichés (`SM_STRICT=1 node build.mjs` échoue à la moindre entorse). Exceptions assumées : l'adresse mail et les pages juridiques.
- Aucun texte sous 16 px, aucune zone cliquable sous 44 px.
- Aucun contenu inventé : tout vient de `analyse/CONTENT.md`. Ce qui a dû être rédigé (page établissements, descriptions des coachings) est signalé au client dans `/proposition`.
- `noindex` partout et `robots.txt` fermé tant que la maquette n'a pas remplacé le site.

### Images

Les images du site actuel sont générées par IA (12 sur 13). Elles ne sont pas reprises. La maquette utilise le vrai portrait du coach, les logos officiels et des photos réelles sous licence CC0, listées dans `site/src/data/credits.json` et sur la page `/credits`.

### Déploiement

Projet Vercel `senior-move`. Le déploiement construit le site depuis un commit public de ce dépôt :

```
node tools/deploy.mjs <sha complet du commit>   # écrit .cache/deploy.json (vercel.json + build.sh)
```

Ces deux fichiers sont ensuite envoyés à Vercel. Les anciennes adresses du site Wix (avec accents, articles `/post/…`) sont redirigées en 308.

## Résultats mesurés

Accueil, téléphone simulé, Lighthouse 13.7 (médiane de 3 passes), même méthode pour les deux sites.

| Mesure | Site actuel | Maquette |
|---|---|---|
| Performance | 64 sur 100 | 99 sur 100 |
| Plus grand élément affiché (LCP) | 4,0 s | 1,4 s |
| Temps avant interactivité | 8,3 s | 2,0 s |
| Blocage du fil principal (TBT) | 998 ms | 96 ms |
| Requêtes au chargement | 179 | 22 |
| Poids au chargement | 1,55 Mo | 0,42 Mo |
| Titre `h1` sur l'accueil | 0 | 1 |
| Texte sous 16 px sur téléphone | 97 % | 0 % |
| Zones cliquables sous 44 px | 17 sur 26 | 0 sur 47 |
| Liens d'appel sur ordinateur | 0 | 6 |

Contrôles passés avant livraison : 12 pages sur 7 largeurs (360 à 1920 px) sans débordement, sans erreur console, sans image cassée, sans apparition bloquée ; 0 lien interne cassé ; 18 tests de comportement (menu, bascule des tarifs, volets, formulaires, comparateur, page 404) en local et en production. La note SEO Lighthouse de la maquette est volontairement basse (66) : elle est fermée à l'indexation.

## Avant la mise en ligne réelle

1. Faire arbitrer les tarifs (accueil ou conditions de vente) et les autres contradictions.
2. Remplacer les photos libres de droits par une vraie séance photo.
3. Brancher les formulaires (aujourd'hui en démonstration, aucun envoi).
4. Compléter les mentions légales (SIRET, hébergeur, diplôme, carte professionnelle).
5. Retirer le `noindex`, ouvrir `robots.txt`, ajouter les données structurées d'entreprise locale, basculer le nom de domaine.
