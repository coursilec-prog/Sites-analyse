# Fixtures (données fictives)

Tout ce dossier est inventé : noms manifestement fictifs, domaines en `.example`, SIREN de test
(`0000000xx`, sans clé de contrôle valide), adresses de messagerie fictives. Aucune entreprise ni
aucune personne réelle. Les formats suivent les réponses des API (ADEME vérifiée par un appel le
10/12/2026 ; Recherche d'entreprises, Bouncer, Dropcontact, PageSpeed, Smartlead et la sortie JSON
de `claude -p` d'après leur documentation, sans appel).

`web/` contient les pages des sites fictifs lues par `enrich`, `audit` et `demo`, dont cinq pages
piégées (`web/pieges/`) : injection de consignes, fausses adresses, liens trompeurs, faux signaux
d'audit, CSS hostile.
