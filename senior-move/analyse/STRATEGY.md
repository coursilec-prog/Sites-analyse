# Senior Move : stratégie du nouveau site

## 1. La demande

> « J'aimerais développer mon activité de coaching sportif spécial sénior, pour les particuliers et établissement. J'ai déjà un site internet que j'avais fait en autonomie, et j'aimerais le moderniser et l'adapter au mieux pour que ce site vitrine donne plus envie et fasse moins IA. »

Trois objectifs, dans l'ordre :

1. **Donner envie** : un site qui ressemble à un coach sportif, pas à un gabarit.
2. **Faire moins IA** : vraies photos, vraie voix, pas de formules ni de ponctuation « de robot ».
3. **Ouvrir un second marché** : les établissements (résidences seniors, EHPAD, associations, entreprises), absents du site actuel.

## 2. Les publics et ce qu'ils cherchent

| Public | Sa question | Réponse du site |
|---|---|---|
| Senior de 50 ans et plus | « Est ce pour moi, combien ça coûte, est ce sérieux ? » | accueil : promesse, 4 coachings, prix avec et sans avance immédiate, agrément, séance offerte |
| Enfant ou proche d'un senior | « Puis je lui offrir ça en confiance ? » | coach identifié (portrait, parcours depuis 2017), déroulé en 3 étapes, zone d'intervention, téléphone |
| Directeur d'établissement | « Proposez vous des séances collectives chez nous ? » | page `/etablissements` dédiée, formulaire adapté (structure, effectif, fréquence) |
| Personne qui sort de kiné | « Qui prend le relais ? » | coaching « Suivi post kiné » et « Prévention santé » |

## 3. Le parcours

- **Une action principale partout** : réserver la séance découverte offerte (bouton dans l'en tête, barre fixe en bas sur téléphone, fin de chaque page).
- **Une action de repli** : appeler le `06 23 21 18 85` (lien cliquable partout).
- **L'argument décisif en deuxième écran** : « 50 % », l'avance immédiate, avec l'agrément Services à la personne. La page `/avance-immediate` lève toutes les objections (qui y a droit, comment ça marche, combien ça coûte vraiment).
- **Les prix affichés sans détour**, avec un interrupteur « avec / sans avance immédiate ».

## 4. Arborescence

| Nouvelle page | Ancienne URL Wix | Rôle |
|---|---|---|
| `/` | `/` | tout comprendre en un défilement |
| `/avance-immediate` | `/avance-immediate` | expliquer le moitié prix |
| `/etablissements` | (n'existait pas) | second marché demandé par le client |
| `/seance-decouverte` | `/séance-découverte` (redirigée) | réserver la séance offerte |
| `/contact` | `/contact` | écrire ou appeler |
| `/blog` et `/blog/sport-apres-50-ans` | `/blog` et `/post/…` (redirigées) | conseils, référencement local |
| `/mentions-legales`, `/cgv` | `/mentions-légales` (redirigée), `/cgv` | obligations légales, reprises et corrigées |
| `/credits` | (n'existait pas) | sources des photos |
| `/proposition` | (hors menu) | page de présentation de la refonte pour le client |

Toutes les anciennes adresses sont redirigées, aucune ne tombe dans le vide.

## 5. Référencement local (à activer à la mise en ligne)

- Un seul `h1` par page et une vraie hiérarchie (l'accueil actuel n'a que des `h6`).
- Titres et descriptions qui nomment le métier et la zone : coaching sportif senior à domicile, Dieppe, Rouen, Seine Maritime.
- Page établissements pour capter les recherches « activité physique adaptée EHPAD / résidence seniors ».
- La maquette est volontairement **non indexée** (`noindex`, `robots.txt`). On lève ce verrou le jour de la bascule du nom de domaine.

## 6. Ce que le site ne fait pas (volontairement)

- Aucun chiffre, avis ou témoignage inventé. Le site actuel n'en a pas, la maquette non plus : c'est le premier contenu à collecter auprès du client.
- Les formulaires sont en démonstration (validation et confirmation à l'écran, aucun envoi). Le branchement se fait à la signature.
- Pas de prise de rendez vous en ligne ni de paiement : hors périmètre d'un site vitrine, à proposer en option.
