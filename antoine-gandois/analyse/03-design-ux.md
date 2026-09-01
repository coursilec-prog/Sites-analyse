# Annexe 03 — Analyse design & UX — antoinegandois.fr

> Analyse du 01/09/2026 · 9 pages en desktop (1440 px) et mobile (390 px) · 18 captures dans `captures-site-actuel/`.

## Charte graphique actuelle

| Rôle | Code | Observation |
|---|---|---|
| Bleu principal (boutons, badges) | #0B409C | Bleu roi identitaire |
| Bleu-gris secondaire | #4B6285 | |
| Jaune accent | #FDBE34 | Newsletter, surlignages |
| Beige (section podcast) | #E6DACE | Reprend la pochette |
| Bleu glacier (fonds newsletter) | #EBF9FD | |
| Liens navigateur par défaut | #0000EE | 51 occurrences non stylées sur l'accueil |
| Bleus parasites | #0050FF, #116DFF, #35465C, #20455E | |

**6 à 8 bleus cohabitent.** Typographies : Poppins SemiBold (titres, 30–50 px selon les pages —
aucune échelle cohérente), Avenir LT, Futura LT (nav 12 px), + League Spartan/Montserrat/Arial =
5-6 familles. Text-shadows sur titres, surlignages « Stabilo » systématiques, ombres lourdes,
gélules bombées : effets datés.

## Constats page par page (voir captures)

- **Accueil** : hero clair mais titre en `<p>` (pas de H1), CTA unique « En savoir plus » (vague),
  gros vide à l'emplacement de l'embed vidéo, **ordre des blocs cassé en mobile** (la question
  arrive avant l'identité).
- **À propos** : hero banque d'images (gratte-ciels) hors sujet, texte justifié gris peu lisible,
  double emploi avec Contact.
- **Newsletter** : très textuelle, grande zone vide (embed), carrousel « confiance » avec 1 seul logo.
- **Articles newsletter** : vignettes majoritairement identiques → grille illisible ;
  **mobile : 15 236 px de haut** sans pagination.
- **Podcast** : la page la plus vendeuse mais 7 342 px, 3-4 fonds différents, zones d'embeds vides,
  CTA concurrents.
- **Épisodes** : la meilleure page (vraies vignettes par invité) ; nuage de 20+ tags non hiérarchisé.
- **Médias** : hero guitare hors sujet, embed Spotify tronqué, listes de liens bruts.
- **Boîte à outils** : ~20 gélules identiques « Découvrir » — monotone.
- **Contact** : ni formulaire ni Calendly embarqués (liens sortants) ; **page servie en layout
  desktop 980 px sur mobile**.

## Problèmes UX majeurs

1. Aucun routage des 3 audiences (clients, auditeurs, sponsors) dès le hero ; CTA unique vague.
2. Conversion éclatée sur 3 pages et 3 canaux (Tally, Calendly, LinkedIn) avec friction (liens sortants).
3. Contenu cœur (écoute) **dépendant de l'acceptation des cookies marketing**.
4. Pages doublons qui se cannibalisent (Newsletter/Articles, Podcast/Épisodes, À propos/Contact).
5. Carrousels à 1 élément qui cachent la preuve sociale.
6. Contrastes faibles (blanc/beige, jaune/blanc), nav 12 px, cibles tactiles trop petites.

## Forces à conserver

Positionnement éditorial limpide ; vraies photos studio de qualité ; vraies pochettes par invité ;
preuves réelles (France Assureurs, UBPartner, Talents de l'assurance 2026) ; embryon de palette
exploitable (bleu + jaune + beige) ; page Épisodes bien structurée.

## Recommandations

- Palette resserrée à 4 couleurs, 2 typographies, échelle typographique stricte, suppression
  des text-shadows/surlignages/ombres lourdes ; capitaliser sur l'identité de la pochette.
- Passer de 9 à ~6 pages (fusion Podcast+Épisodes, Newsletter+Articles, Contact unifié).
- 1 objectif et 1 CTA primaire par écran ; Calendly et formulaire **embarqués** ;
  players indépendants du consentement marketing ; bandeau cookies discret.
- Mobile-first : ordre des blocs contrôlé, pagination/« charger plus », corps ≥ 16 px,
  cibles ≥ 44 px, header avec CTA permanent.
