# Antoine Gandois — Audit & maquette de refonte

Mission : moderniser antoinegandois.fr (Wix) autour du positionnement personal branding / média —
podcast « Assurance en coulisses », newsletter « Le Débrief d'Antoine », offres de collaboration.

## Livrables

| Livrable | Emplacement |
|---|---|
| **Rapport « Gandois Améliorations »** (PDF, 10 pages, 9 volets) | `rapport/gandois-ameliorations.pdf` |
| Source HTML du rapport (imprimable A4) | `rapport/gandois-ameliorations.html` |
| **Maquette de refonte** (one-page, responsive) | `maquette/` — en ligne : https://antoine-gandois-mockup.vercel.app/ |
| Captures de la maquette (desktop / mobile) | `maquette-captures/` |
| Annexes d'analyse (4 rapports détaillés) | `analyse/` |
| Captures du site actuel (9 pages × desktop + mobile) | `analyse/captures-site-actuel/` |

## Structure du rapport (format « Améliorations »)

1. Le verdict — chiffres du diagnostic + 3 priorités absolues
2. Diagnostic page par page (faits vérifiés)
3. Les fuites de conversion — 6 moments où le site perd l'auditeur
4. Le niveau du marché — benchmark vs C. Mignaux, Marketing Square, GDIY
5. L'opportunité — 6 leviers chiffrés
6. Les 8 chantiers priorisés (01–06 actionnables sans quitter Wix)
7. La vision — home en 12 blocs + pages /podcast et /travailler-avec-moi
8. La roadmap — 3 phases (jours 1–30, 30–60, 60–90)

## Maquette — direction artistique

Design system dérivé de la pochette du podcast : sable poudré `#EAE2D8` · bleu ardoise `#4C6C8C` ·
encre marine `#17242F` ; typographies Instrument Serif (display) + Instrument Sans.
Sections : hero avec preuve d'autorité + mini-player flottant, barre de chiffres, logos,
player du dernier épisode + 3 épisodes, capture newsletter native, à propos, 3 offres,
témoignages, articles, communauté, footer éditorial. Photos réelles du client (`maquette/assets/`).

Redéploiement : `maquette/` est un site statique (aucun build) — déployable tel quel
sur Vercel/Netlify.
