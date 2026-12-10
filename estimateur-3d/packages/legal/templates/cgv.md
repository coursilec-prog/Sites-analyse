> **BROUILLON : à faire relire par un juriste avant tout usage. Ne constitue pas un avis juridique.**

**Champs à compléter**

- [À COMPLÉTER : nom et prénom de l'éditeur, tels qu'inscrits au registre géorgien]
- [À COMPLÉTER : nom exact du registre géorgien et numéro d'identification de l'éditeur]
- [À COMPLÉTER : adresse professionnelle complète de l'éditeur]
- [À COMPLÉTER : email de contact de l'éditeur]
- [À COMPLÉTER : tarif des mises à jour et des interventions après livraison]
- [À COMPLÉTER : mention de facture relative à la TVA, validée par un comptable]
- [À COMPLÉTER : moyen de paiement exact et coordonnées bancaires]
- [À COMPLÉTER : délai de paiement, pénalités de retard et indemnité de recouvrement]
- [À COMPLÉTER : délai de livraison, ou renvoi au bon de commande]
- [À COMPLÉTER : modalités et délai d'acceptation de la livraison]
- [À COMPLÉTER : délai retenu, entre 60 et 90 jours]
- [À COMPLÉTER : clause de limitation de responsabilité, à rédiger par le juriste]
- [À COMPLÉTER : droit applicable]
- [À COMPLÉTER : tribunal compétent]

**Variables injectées** : `documentDate`

**Points ouverts**

- Contenu de l'offre et exclusions : proposition (J) du brief, à faire valider par l'éditeur avant toute publication (question 21).
- TVA : autoliquidation par le client, relevée le 10/12/2026 au BOFiP (BOI-TVA-DECLA-10-10-20, § 140). Mention de facture et cas de la franchise en base à confirmer par un comptable (question 3).
- Paiement : virement sur facture, les prestataires de paiement par carte envisagés n'ouvrant pas de compte à une entreprise géorgienne. Moyen exact à fixer (question 11).
- Délais de paiement et pénalités applicables à un prestataire géorgien : non tranchés (question 18).
- Rétractation des professionnels de 5 salariés ou moins : voir `information-retractation.md` (question 18).
- Délai de livraison : aucun délai n'est promis tant que l'éditeur ne l'a pas fixé (question 21).
- Statut de l'expression « estimation indicative » : aucune définition légale trouvée (question 5).

---

# Conditions générales de vente : Estimateur 3D Premium

Version du {{documentDate}}.

## 1. Vendeur

L'« Estimateur 3D Premium » est vendu par [À COMPLÉTER : nom et prénom de l'éditeur, tels qu'inscrits au registre géorgien], entrepreneur individuel établi en Géorgie, inscrit au [À COMPLÉTER : nom exact du registre géorgien et numéro d'identification de l'éditeur], [À COMPLÉTER : adresse professionnelle complète de l'éditeur] (« l'éditeur »). Contact : [À COMPLÉTER : email de contact de l'éditeur].

## 2. Clients concernés

Ces conditions s'appliquent aux professionnels établis en France (artisans, entreprises du bâtiment et de l'aménagement, agences immobilières) qui commandent l'outil pour leur activité. Elles ne s'adressent pas aux consommateurs.

## 3. Contenu de l'offre

- un estimateur pour un métier, aux couleurs du client, avec une scène 3D paramétrique du produit (une carte pour l'immobilier) ;
- la grille de prix du client, calibrée comme indiqué à l'article 7 ;
- une fourchette TTC, sa ventilation, une comparaison de trois variantes, un PDF « Estimation budgétaire » et un mode présentation pour les rendez-vous ;
- l'envoi des demandes par email structuré, avec protection contre les envois automatisés ; en option, un webhook ou une feuille Google Sheets ;
- un kit légal (mentions de l'outil, textes de consentement, notice d'information, brouillons de documents) ;
- l'installation sur un sous-domaine du client et l'intégration à son site existant ;
- une fiche de remise, puis un rapport d'usage et un audit du site sept jours après la livraison.

## 4. Ce qui n'est pas compris

- la maintenance et les mises à jour de la grille de prix, des barèmes d'aides ou des textes après la livraison ;
- une intégration sur mesure à un CRM ;
- l'hébergement, qui relève du client (article 8) ;
- toute validation juridique : les documents du kit légal sont des brouillons.

Ces prestations sont facturées à part : [À COMPLÉTER : tarif des mises à jour et des interventions après livraison].

## 5. Prix, TVA et paiement

- **Prix** : 945 € HT, en un paiement unique. Aucun abonnement.
- **TVA** : l'éditeur est établi hors de l'Union européenne. Sa facture est émise sans TVA et c'est le client qui doit déclarer la TVA française à 20 % sur cette prestation (autoliquidation).
  - Un client qui récupère la TVA la déclare et la déduit sur la même déclaration.
  - Un client en franchise en base de TVA doit lui aussi déclarer et payer cette TVA, sans pouvoir la déduire : la prestation lui coûte alors 1 134 € (945 € + 189 € de TVA). Il doit demander un numéro de TVA intracommunautaire à son service des impôts des entreprises.
  - Ces règles sont à confirmer par votre comptable avant la commande.
- **Mention sur la facture** : [À COMPLÉTER : mention de facture relative à la TVA, validée par un comptable].
- **Paiement** : par virement bancaire, sur facture. [À COMPLÉTER : moyen de paiement exact et coordonnées bancaires]. Aucun paiement par carte n'est proposé.
- **Retard de paiement** : [À COMPLÉTER : délai de paiement, pénalités de retard et indemnité de recouvrement].

## 6. Commande et éléments fournis par le client

La commande est formée par l'acceptation écrite de la proposition de l'éditeur, qui renvoie aux présentes conditions, à la licence d'utilisation et à la clause de sous-traitance des données.

Le client fournit, et en répond :

- sa grille de prix et trois de ses devis réels, après en avoir retiré les données personnelles de ses propres clients ;
- ses contenus (logo, couleurs, textes, photos) et ses informations légales (SIRET, assurance, qualifications réellement détenues) ;
- un compte Cloudflare et un compte Brevo ou Resend, qu'il crée lui-même à son nom ;
- l'accès à la gestion DNS de son domaine, le temps de l'installation.

## 7. Calibrage de la grille

L'éditeur règle la grille de façon que l'estimation produite pour chacun des trois devis réels fournis s'écarte d'au plus 15 % du montant de ce devis. Ce résultat est constaté à la livraison, sur ces trois devis seulement : il ne vaut pas engagement sur d'autres projets.

## 8. Hébergement

- L'outil est installé sur le compte Cloudflare du client, sur le plan gratuit. Le client est titulaire de ce compte, en est responsable et accepte lui-même les conditions de Cloudflare et celles de Brevo ou de Resend.
- L'éditeur n'héberge pas l'outil et ne prend aucun engagement de disponibilité ou de niveau de service sur l'hébergement.
- Cloudflare peut modifier ou arrêter son offre gratuite. Le déplacement de l'outil ou le passage à une offre payante est alors à la charge du client et fait l'objet d'une prestation séparée.

## 9. Livraison et remise

1. Le client crée son compte Cloudflare et donne à l'éditeur un accès temporaire : un jeton d'API limité à Cloudflare Pages, qu'il crée lui-même, ou à défaut une invitation sur son compte.
2. L'éditeur installe l'outil, branche le sous-domaine et l'envoi des demandes.
3. Trois demandes fictives sont testées de bout en bout avec le client.
4. L'éditeur remet la fiche de remise, puis son accès au compte est retiré (jeton révoqué ou invitation supprimée) et ce retrait est confirmé par écrit. Si le rapport prévu sept jours après la livraison a besoin des statistiques du compte, l'accès est conservé jusqu'à ce rapport.

Délai : [À COMPLÉTER : délai de livraison, ou renvoi au bon de commande]. Acceptation : [À COMPLÉTER : modalités et délai d'acceptation de la livraison].

## 10. Après la livraison

Toute intervention ultérieure (grille, barème d'aides, texte, correction demandée par le client) est une nouvelle prestation, facturée à part, avec un nouvel accès temporaire au compte du client. Les barèmes d'aides et les mentions affichés par l'outil sont datés : après la livraison, leur mise à jour relève du client.

## 11. Crédit sur une refonte de site

Si le client signe avec l'éditeur une refonte de son site dans un délai de [À COMPLÉTER : délai retenu, entre 60 et 90 jours] après la livraison, 50 % du prix de l'estimateur, soit 472,50 € HT, sont déduits du prix de cette refonte.

## 12. Nature de l'outil et responsabilité du client

- L'outil produit des estimations indicatives et non contractuelles. Il ne produit ni offre ni devis : seul un devis écrit et signé par le client l'engage envers ses propres clients.
- Le client reste seul responsable de ses prix, de ses devis, des taux de TVA et des aides qu'il annonce, des mentions obligatoires de son activité et du traitement des demandes qu'il reçoit.
- Les mentions et bandeaux verrouillés de l'outil ne peuvent pas être retirés.
- L'éditeur ne promet aucun nombre de demandes, aucun chiffre d'affaires ni aucun résultat commercial.
- Le kit légal est composé de brouillons à faire relire par un professionnel du droit. Il ne constitue pas un avis juridique et l'éditeur ne s'engage pas sur le respect de la réglementation par le client.

## 13. Propriété intellectuelle et données personnelles

Le moteur reste la propriété de l'éditeur ; le client reçoit la licence décrite dans le document « Licence d'utilisation » et garde la propriété de ses contenus. Le client est responsable du traitement des demandes reçues ; l'éditeur n'est sous-traitant que pendant ses périodes d'accès, dans les conditions de la « Clause de sous-traitance des données ».

## 14. Rétractation

Voir le document « Information sur le droit de rétractation », qui ne s'applique que si les conditions prévues par la loi sont réunies.

## 15. Responsabilité, droit applicable et litiges

[À COMPLÉTER : clause de limitation de responsabilité, à rédiger par le juriste]

Droit applicable : [À COMPLÉTER : droit applicable]. Tribunal compétent : [À COMPLÉTER : tribunal compétent].
