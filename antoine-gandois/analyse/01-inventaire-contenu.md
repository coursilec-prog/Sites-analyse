# Annexe 01 — Inventaire contenu & structure — antoinegandois.fr

> Analyse du 01/09/2026 · Plateforme actuelle : Wix · Sert de base au plan de redirections 301.

## Arborescence complète

```
www.antoinegandois.fr
├── /                          Accueil
├── /à-propos                  À propos (parcours, valeurs)
├── /ledebriefdantoine         Newsletter « Le Débrief d'Antoine » (présentation)
├── /articlesledebriefdantoine Articles newsletter (liste filtrée)
├── /assurance-en-coulisses    Podcast (présentation — page la plus riche)
├── /les-episodes              Épisodes (liste filtrée)
├── /media                     Médias / presse
├── /boite-a-outils-assurance  Boîte à outils (ressources)
├── /contact                   Contact (Tally + Calendly)
├── /search                    Recherche Wix
├── /articles                  Blog complet (58 posts, 2 catégories, 21 tags, pagination /page/2..5)
│   └── /post/{slug}           58 articles
├── /blog-feed.xml             RSS
└── /_files/ugd/…pdf           Mentions légales + politique de confidentialité (PDF)
```

## Navigation actuelle (10 items)

ACCUEIL · À PROPOS · NEWSLETTER (/ledebriefdantoine) · ARTICLES (/articlesledebriefdantoine) ·
ASSURANCE EN COULISSES · ÉPISODES · MÉDIAS · BOÎTE À OUTILS · CONTACT · Recherche

Footer : Mentions légales (PDF) · Politique de confidentialité (PDF) · Podcast · Newsletter (lien LinkedIn) · Presse.
Header : icônes Malt + LinkedIn.

## Contenus clés par page

- **Accueil** — hero « Spécialisé dans le reporting prudentiel et comptable… », bloc podcast
  (« Le podcast qui révèle les coulisses du monde de l'assurance »), bloc newsletter
  (« L'essentiel de l'assurance, décrypté »). CTA unique « En savoir plus ». **Aucun H1.**
- **À propos** — parcours (Master CCA La Sorbonne–Paris-Nord, 7 ans à la Carac), 6 soft skills,
  indispensables (surf, escalade, running, marathon de Paris 2024 en 4 h 37), bloc « Travaillons
  ensemble 🚀 » en bas de page. 2 H1.
- **Newsletter** — promesse, formats signatures (« L'Assurance en deux mots », « L'Interview »),
  sponsor UBPartner, sponsoring/booking, témoignages. Abonnement 100 % LinkedIn.
- **Podcast** — 12 sections : promesse, backstages, dernier épisode (player lazy-load),
  témoignages (Little Actuary, Futur Growth Consulting), vidéos YouTube, plateformes (Apple,
  Spotify, YouTube, Deezer, Amazon), prochain live (périmé : 18/08/2026), Club des auditeurs
  (WhatsApp), « Ils ont participé » (France Assureurs…), sponsoring.
  E-mail : assurance.coulisses.podcast@gmail.com.
- **Médias** — Talents de l'assurance 2026 (catégorie jeune), AFGES (webinaires), ZoomAssurance,
  Neuilly Journal, ROAM, Minalea, Emargence, Sage. Présentés en liste de liens bruts.
- **Boîte à outils** — 5 sections : veille réglementaire (EIOPA, ACPR, France Assureurs…),
  création de contenu (Riverside, Canva…), networking, formations, livres.
- **Contact** — aucun formulaire natif : lien Tally (https://tally.so/r/mJedMR) + popup Calendly
  (https://calendly.com/antoine-gandois/30min). 2 H1.

## Intégrations externes

| Outil | Usage |
|---|---|
| Tally | Formulaire unique (contact, booking, sponsoring) |
| Calendly | RDV 30 min |
| LinkedIn Newsletter | Abonnement (aucune capture e-mail propriétaire) |
| WhatsApp | Club privé des auditeurs |
| YouTube / Spotify | Embeds (bloqués si cookies marketing refusés) |

## Réseaux et plateformes

LinkedIn perso + page podcast · Malt · YouTube @Assuranceencoulisses · Apple Podcasts (id1768239908)
· Spotify (1GFo6XWeCeNlKHhSFNOnvn) · Deezer (1001233321) · Amazon Music · Instagram · TikTok · Reddit.

## Inventaire des URLs pour les redirections 301

Pages (11) : `/`, `/à-propos`, `/ledebriefdantoine`, `/articlesledebriefdantoine`, `/articles`,
`/assurance-en-coulisses`, `/les-episodes`, `/media`, `/boite-a-outils-assurance`, `/contact`, `/search`.

Catégories (2) + pagination (4) + tags (21) : voir sitemaps (`pages-sitemap.xml`, `blog-posts.xml`).

Articles : **58 URLs `/post/…`** (slugs accentués → prévoir aussi les formes percent-encoded).
Doublon quasi systématique : fiche « Épisode #N » + article SEO « #N titre » pour chaque épisode.
Slug défectueux : `/post/_test` (article « ORPS : du changement en vue pour 2025 »).

Fichiers : 2 PDF légaux (`/_files/ugd/1cec1f_…pdf`) + `/blog-feed.xml`.

## Manques et incohérences relevés

1. Aucun H1 sur l'accueil ; 2 H1 sur /contact et /à-propos.
2. 3 pages quasi dupliquées autour de la newsletter (metas identiques).
3. Menu « ARTICLES » pointe vers /articlesledebriefdantoine alors que le blog est /articles.
4. Pages légales en PDF (hébergeur cité : Wix — à mettre à jour).
5. Aucune capture e-mail propriétaire ; contact 100 % externalisé.
6. Adresse personnelle publiée dans les PDF légaux (à reconsidérer).
7. Aucune page « Services / Offres » malgré 4 offres réelles.
8. Fautes : « Veille réglementaires », « Newsleter », « que tu y met », « Euorpéen ».
9. Contenu périmé : « prochain live » daté 18/08/2026.
10. Pas de schéma PodcastSeries/Episode, pas de 404 personnalisée, pas de fil d'Ariane.
