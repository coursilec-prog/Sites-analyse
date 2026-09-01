# Annexe 02 — Audit technique & SEO — antoinegandois.fr

> Audit du 01/09/2026 (HTML brut, en-têtes HTTP, sitemaps, recherche web).

## Stack technique

| Élément | Constat |
|---|---|
| CMS | **Wix** (moteur Thunderbolt) |
| Hébergement/CDN | Infra Wix, CDN Fastly, HTTP/2 + HTTP/3, Brotli |
| JS | React 18.3.1, Lodash, polyfills, Sentry — bundles Wix massifs |
| Apps Wix | Blog, Podcast Player, Bookings, Video, CMS, Site Search, Old Wix Forms (legacy), ShoutOut, Spotify Player, Schema/Google SEO, Usercentrics (CMP) |
| Polices | ~8 familles chargées (League Spartan, Montserrat, Poppins, Avenir LT, Proxima Nova, Futura, DIN Next, Helvetica Neue) |
| Analytics | **Aucun** GA4/GTM/pixel — seulement stats Wix internes |
| TLS | TLS 1.3 valide (Google Trust Services, exp. 05/11/2026) |

## En-têtes & sécurité

- Redirections 301 http→https et non-www→www propres ; canonique = https://www.antoinegandois.fr ✅
- HSTS présent mais sans `includeSubDomains`/`preload` ⚠️
- Absents : CSP, X-Frame-Options, Referrer-Policy, Permissions-Policy (non paramétrable sur Wix) ⚠️

## SEO on-page — synthèse par page

| Page | Title | H1 |
|---|---|---|
| / | Antoine Gandois \| Reporting & Podcast Assurance | ❌ aucun (structure H4→H6) |
| /assurance-en-coulisses | …LE PODCAST (meta en Unicode stylisé 𝗔𝘀𝘀… illisible pour Google) | ✅ 1 |
| /à-propos | À PROPOS | ⚠️ 2 H1 |
| /articles, /les-episodes, /articlesledebriefdantoine | metas dupliquées ×3 | ❌ aucun |
| /contact | meta faible | ⚠️ 2 H1 |
| /media, /boite-a-outils-assurance | corrects | ✅ 1 |
| /post/… (58) | titres éditoriaux propres, corps H2/H3 structuré + FAQ | ⚠️ 2 H1 sur l'article testé |

Autres : canonicals ✅ partout ; robots.txt + sitemap index ✅ ; JSON-LD présent mais
`inLanguage: fr-CA` ⚠️, pas de PodcastSeries/PodcastEpisode/BlogPosting/Person détaillé ;
`twitter:card=summary` (non large) ; URLs accentuées (`/à-propos`) et slugs sans tirets ;
titles « marque d'abord » en MAJUSCULES.

## Performance

- HTML : **725 Ko (accueil) à 1,1 Mo** par page (400 Ko de scripts/JSON + 246 Ko de CSS inline) — incompressible sur Wix.
- 11 scripts externes au chargement + dizaines de chunks : TBT/INP mobiles dégradés.
- Bon point : images servies en **AVIF** avec srcset ; og:image trop lourde (2500×1330, ~200 Ko).

## Accessibilité & RGPD

- ✅ lang="fr", alt sur les images, CMP Usercentrics, peu de trackers.
- ❌ Hiérarchie de titres cassée ; pages légales en PDF ; formulaire sur app Wix legacy.
- ⚠️ Players bloqués tant que les cookies marketing ne sont pas acceptés.

## Problèmes par gravité

| Gravité | Problème |
|---|---|
| 🔴 | Pas de H1 accueil + doubles H1 + hiérarchie Hn incohérente |
| 🔴 | HTML 725 Ko–1,1 Mo, JS Wix massif → Core Web Vitals mobiles dégradés |
| 🔴 | 3 pages quasi dupliquées (newsletter) → cannibalisation |
| 🟠 | Meta en Unicode stylisé ; JSON-LD fr-CA, schémas podcast absents |
| 🟠 | URLs accentuées, slugs incohérents ; pages légales PDF ; formulaire legacy |
| 🟡 | Pas de CSP ; twitter:card non large ; aucune analytics ; ~8 polices |

## Recommandations refonte

**Stack cible** : Option A (recommandée) Astro ou Next.js + CMS headless, déployé Vercel/Netlify —
Core Web Vitals excellents, JSON-LD sur mesure. Option B : WordPress + thème léger + hébergeur FR.

**Checklist de migration SEO :**
1. Exporter l'inventaire d'URLs (11 pages + 58 posts + tags/catégories) et les positions Search Console.
2. Table de **redirections 301 exhaustive** une à une (y compris formes percent-encoded, PDFs légaux, blog-feed.xml).
3. Conserver www.antoinegandois.fr en canonique ; HSTS avec includeSubDomains + preload.
4. Titles « Mot-clé | Antoine Gandois », metas sans Unicode ; og:image 1200×630 WebP ; summary_large_image.
5. JSON-LD : Person (sameAs LinkedIn/YouTube/Malt), PodcastSeries + PodcastEpisode, BlogPosting, inLanguage fr-FR.
6. Crawl complet post-migration (zéro 404, ≤ 1 saut de redirection), surveillance Search Console 4–8 semaines.
7. GA4/Matomo + CMP + suivi conversions ; objectif Lighthouse mobile > 90.
