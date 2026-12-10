> **BROUILLON : à faire relire par un juriste avant tout usage. Ne constitue pas un avis juridique.**

**Champs à compléter**

- [À COMPLÉTER : garder cette ligne seulement si une feuille Google Sheets reçoit les demandes]
- [À COMPLÉTER : garder cette ligne seulement si un webhook transmet les demandes, et nommer l'outil destinataire]
- [À COMPLÉTER : garanties de transfert hors de l'Union européenne prévues par chaque prestataire, à relever dans leurs conditions]
- [À COMPLÉTER : autres traitements de l'entreprise à décrire, le cas échéant]

**Variables injectées** : `documentDate`, `clientName`, `clientLegalName`, `clientSiret`, `clientAddress`, `clientEmail`, `estimatorHost`, `retentionMonths`, `emailProvider`

**Points ouverts**

- Ce gabarit ne couvre que l'estimateur. L'entreprise est responsable de traitement et doit décrire ses autres traitements (site, devis, facturation).
- Base légale : le formulaire recueille un consentement par cases à cocher. Le choix entre consentement et mesures précontractuelles pour le recontact reste à valider.
- Durée de conservation de la preuve d'un accord téléphonique : au moins 3 ans selon la CNIL (page lue le 10/12/2026), à confirmer.
- Traceurs : aucun traceur dans l'estimateur par défaut selon le brief. Le statut du dispositif anti-spam au regard des règles sur les traceurs est à confirmer.
- Lieu de traitement des données par chaque prestataire : non vérifié.

---

# Politique de confidentialité de l'estimateur {{clientName}}

Mise à jour du {{documentDate}}. Cette page concerne l'estimateur en ligne disponible sur {{estimatorHost}}.

## Qui est responsable de vos données ?

{{clientLegalName}}, SIRET {{clientSiret}}, {{clientAddress}}. Contact : {{clientEmail}}.

## Quelles données, et pourquoi ?

| Données | Finalité | Base légale |
| --- | --- | --- |
| Réponses saisies dans l'estimateur, estimation affichée, prénom, nom, email ou téléphone, message | Répondre à votre demande d'estimation et vous recontacter à ce sujet | Votre consentement (case du formulaire) |
| Numéro de téléphone | Vous appeler au sujet de votre projet, si vous avez coché la case prévue | Votre consentement, ou votre demande de rappel |
| Adresse email | Vous envoyer nos actualités, si vous avez coché la case prévue | Votre consentement |
| Texte accepté, date et heure de vos choix | Garder la preuve de vos choix | Intérêt légitime de l'entreprise à justifier de votre accord |
| Données techniques du navigateur | Protéger le formulaire contre les envois automatisés | Intérêt légitime de l'entreprise à sécuriser son formulaire |

Un prénom et un moyen de contact sont nécessaires pour vous répondre. Vous pouvez voir votre estimation sans accepter d'être appelé(e). Un indice de priorité est calculé automatiquement à partir de vos réponses ; il sert seulement à organiser le traitement des demandes.

## Combien de temps ?

Vos données sont conservées {{retentionMonths}} mois au plus après votre demande, puis supprimées. La preuve d'un accord téléphonique peut être conservée plus longtemps, pendant la durée exigée par la réglementation. Si vous devenez client, les données utiles au contrat sont conservées pendant la relation commerciale et les durées prévues par la loi.

## Qui y a accès ?

- {{clientName}} : les personnes chargées de répondre aux demandes.
- Nos prestataires techniques, qui agissent pour notre compte :
  - Cloudflare : hébergement de l'estimateur et protection du formulaire ;
  - {{emailProvider}} : acheminement des emails ;
  - Google : feuille de calcul où les demandes sont copiées. [À COMPLÉTER : garder cette ligne seulement si une feuille Google Sheets reçoit les demandes]
  - [À COMPLÉTER : garder cette ligne seulement si un webhook transmet les demandes, et nommer l'outil destinataire]
- Le prestataire qui a installé l'estimateur, uniquement pendant une intervention de maintenance que nous lui commandons.

Vos données ne sont ni vendues, ni louées, ni communiquées à d'autres entreprises pour leur propre usage.

## Transferts hors de l'Union européenne

Certains de ces prestataires peuvent traiter des données en dehors de l'Union européenne. [À COMPLÉTER : garanties de transfert hors de l'Union européenne prévues par chaque prestataire, à relever dans leurs conditions]

## Traceurs

L'estimateur n'utilise aucun traceur publicitaire.

## Vos droits

Vous pouvez demander l'accès à vos données, leur rectification, leur effacement, la limitation de leur traitement ou leur portabilité, vous opposer à leur traitement et retirer votre consentement à tout moment, en écrivant à {{clientEmail}}. Si vous estimez, après nous avoir contactés, que vos droits ne sont pas respectés, vous pouvez adresser une réclamation à la CNIL (www.cnil.fr).

## Autres traitements

[À COMPLÉTER : autres traitements de l'entreprise à décrire, le cas échéant]
