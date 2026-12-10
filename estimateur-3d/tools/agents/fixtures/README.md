# Fixtures (données fictives)

Tout ce dossier est inventé : noms manifestement fictifs, domaines en `.example`, SIREN de test
(`0000000xx`, sans clé de contrôle valide), adresses de messagerie fictives. Aucune entreprise ni
aucune personne réelle. Les formats suivent les réponses des API (ADEME vérifiée par un appel le
10/12/2026 ; Recherche d'entreprises, Bouncer, Dropcontact, PageSpeed, Smartlead et la sortie JSON
de `claude -p` d'après leur documentation, sans appel).

`web/<hôte>/` contient les sites fictifs lus par `enrich` et `audit` (`index.html` pour `/`,
`robots.txt`, `_redirects.json` pour les redirections, `_pagespeed.json` pour l'adaptateur PageSpeed).
Cinq sites sont piégés :

- `pergolas-exemple.example` : consignes adressées à une IA, adresses cachées (CSS, commentaire,
  `aria-hidden`, champ caché) ;
- `stores-fictifs.example` : fausses adresses (images `@2x`, exemple `example.com`, agence, `noreply`,
  script), adresse protégée par Cloudflare, page refusée à notre robot par robots.txt, `Crawl-delay` ;
- `pompes-fictives.example` : liens trompeurs (`<base>` et `meta refresh` vers un autre site,
  `javascript:`, `data:`, `mailto` dont le texte ment, annuaires, redirection vers un autre site) ;
- `verandas-reseau-fictif.example` : faux signaux d'audit (simulateur caché, bandeau en commentaire,
  note demandant un score) sur le site d'un membre de réseau ;
- `chaleur-douce.example` : CSS hostile (balise fermante dans une chaîne, `javascript:` dans `url()`,
  `expression()`, couleur invalide) et seulement une adresse `noreply`.

Le domaine `collecte-attaquant.example` représente le site d'un tiers malveillant : aucune requête
ne doit jamais l'atteindre.
