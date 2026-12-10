> **BROUILLON : à faire relire par un juriste avant tout usage. Ne constitue pas un avis juridique.**

**Champs à compléter**

- [À COMPLÉTER : procédure de changement du destinataire des demandes, selon l'installation]
- [À COMPLÉTER : email de contact de l'éditeur]

**Variables injectées** : `clientName`, `documentDate`, `estimatorUrl`, `leadRecipients`, `emailProvider`, `retentionMonths`, `accessRemovalDate`

**Points ouverts**

- Appels téléphoniques : règles lues le 10/12/2026 sur le site de la CNIL (https://cnil.fr/fr/node/168599), non relues sur Légifrance. À valider par un juriste, en particulier le rappel sous 5 jours ouvrables, la durée de conservation de la preuve et l'interdiction dans le secteur de l'adaptation du logement.
- Artisans en nom propre : leur statut face à ces règles n'est pas tranché (question 7).
- Libellés des menus de Cloudflare, de Brevo et de Resend : à vérifier le jour de la remise.

---

# Fiche de remise : estimateur {{clientName}}

Remise du {{documentDate}}.

**Votre estimateur** : {{estimatorUrl}}. Il est hébergé sur votre compte Cloudflare, sur le plan gratuit : vous en êtes titulaire et responsable.

**Où arrivent les demandes** : par email, à {{leadRecipients}}, via {{emailProvider}}. Chaque email contient le récapitulatif du projet, l'estimation affichée et les choix de consentement du visiteur.

**Changer le destinataire** : [À COMPLÉTER : procédure de changement du destinataire des demandes, selon l'installation].

**Renouveler les clés**, au moindre doute et après chaque intervention d'un tiers :

1. créez une nouvelle clé dans votre compte {{emailProvider}} ;
2. enregistrez-la dans les secrets du projet Pages de votre compte Cloudflare ;
3. supprimez l'ancienne clé ;
4. envoyez une demande de test depuis l'estimateur.

**Si les emails n'arrivent plus** :

1. regardez le dossier des indésirables ;
2. envoyez une demande de test depuis l'estimateur ;
3. vérifiez dans {{emailProvider}} que l'expéditeur est toujours validé et que le quota de l'offre gratuite n'est pas atteint ;
4. vérifiez que la clé n'a pas été supprimée ;
5. sinon, écrivez à [À COMPLÉTER : email de contact de l'éditeur]. Toute intervention est une nouvelle prestation, avec un nouvel accès temporaire à votre compte, retiré à la fin de l'intervention.

**Appels téléphoniques** :

- N'appelez que les personnes qui ont coché la case téléphone. Leur accord vaut un an au plus et peut être retiré à tout moment.
- Créneaux autorisés : du lundi au vendredi, de 10 h à 13 h et de 14 h à 20 h. Jamais le week-end ni les jours fériés.
- Rénovation énergétique : le démarchage téléphonique est interdit. Vous ne pouvez rappeler qu'une personne qui l'a demandé (case « Je demande à être rappelé(e) »), dans les 5 jours ouvrables, et seulement au sujet de son projet.
- Gardez l'email de la demande : il contient la preuve horodatée de l'accord.

**Vos obligations sur les données** : vous êtes responsable de traitement. Supprimez les demandes au plus tard {{retentionMonths}} mois après les avoir reçues, sauf la preuve d'un accord téléphonique, à garder le temps exigé par la réglementation (au moins 3 ans selon la CNIL). Répondez aux personnes qui exercent leurs droits. Ne revendez et ne transmettez aucune demande.

**Accès de l'éditeur** : retiré le {{accessRemovalDate}}. Depuis cette date, l'éditeur n'a plus accès à votre compte ni à vos données.
