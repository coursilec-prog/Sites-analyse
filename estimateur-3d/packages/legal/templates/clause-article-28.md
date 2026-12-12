> **BROUILLON : à faire relire par un juriste avant tout usage. Ne constitue pas un avis juridique.**

**Champs à compléter**

- [À COMPLÉTER : nom et prénom de l'éditeur, tels qu'inscrits au registre géorgien]
- [À COMPLÉTER : nom exact du registre géorgien et numéro d'identification de l'éditeur]
- [À COMPLÉTER : délai de notification d'une violation de données]
- [À COMPLÉTER : mécanisme de transfert retenu pour la Géorgie, après avis du juriste]

**Variables injectées** : `documentDate`, `clientLegalName`, `clientSiret`

**Points ouverts**

- Géorgie : aucune décision d'adéquation. Un accès au compte du client depuis la Géorgie est-il un transfert, même sans lecture d'une demande ? Faut-il des clauses contractuelles types (décision 2021/914) ? Non tranché (question 17).
- Application du RGPD à l'éditeur malgré son établissement géorgien (article 3(2)) : inférence du brief, à confirmer.
- Liste complète des mentions exigées par l'article 28 : à contrôler par le juriste.
- Outils d'IA utilisés par l'éditeur pour la configuration et le déploiement : vérifier qu'ils ne reçoivent aucune demande réelle. Sinon, ils seraient des sous-traitants ultérieurs à déclarer.
- Preuve du consentement avec adresse IP hachée et salée : choix de conception (J), à valider.
- Accès conservé jusqu'au rapport remis sept jours après la livraison : ajustement (J) du brief.

---

# Clause de sous-traitance des données (article 28 du RGPD)

Version du {{documentDate}}.

Entre {{clientLegalName}}, SIRET {{clientSiret}} (« le client », responsable de traitement), et [À COMPLÉTER : nom et prénom de l'éditeur, tels qu'inscrits au registre géorgien], inscrit au [À COMPLÉTER : nom exact du registre géorgien et numéro d'identification de l'éditeur] (« l'éditeur », sous-traitant).

## 1. Rôles

- Le client est responsable du traitement des demandes reçues par l'estimateur.
- L'éditeur n'est sous-traitant que pendant ses fenêtres d'accès au compte du client : l'installation, puis chaque intervention de maintenance commandée. En dehors de ces fenêtres, il n'a aucun accès aux données.
- Cloudflare, Brevo ou Resend et, s'il est utilisé, Google sont choisis par le client, qui accepte directement leurs conditions de traitement des données. Ils ne sont pas des sous-traitants de l'éditeur.

## 2. Objet, nature et finalité

Installer, configurer, tester et maintenir l'estimateur et l'envoi des demandes, sur les comptes du client.

## 3. Durée

La clause s'applique pendant chaque fenêtre d'accès, de l'ouverture d'un accès de l'éditeur au compte du client (jeton d'API ou invitation) jusqu'au retrait de cet accès. La première fenêtre se termine à la date de retrait inscrite sur la fiche de remise.

## 4. Données et personnes concernées

- Données : identité, coordonnées, description du projet, estimation affichée et choix de consentement des personnes qui envoient une demande.
- Personnes concernées : les prospects et clients du client.

## 5. Principe : l'éditeur ne lit aucune demande réelle

- L'éditeur ne stocke aucune demande et n'en garde aucune copie.
- L'outil n'écrit aucune donnée personnelle dans ses journaux.
- Les tests sont faits avec des données fictives.
- Les clés d'envoi des emails sont créées par le client et enregistrées comme secrets chiffrés de son compte.

## 6. Engagements de l'éditeur

- n'agir que sur instruction écrite du client ;
- garder confidentielle toute donnée à laquelle il aurait accès ;
- ne confier aucun traitement de demandes à un autre prestataire sans l'accord écrit préalable du client ;
- protéger son accès (authentification à deux facteurs, poste de travail verrouillé) et ne placer aucun secret du client dans un dépôt de code ;
- aider le client à répondre aux personnes qui exercent leurs droits, dans la limite de ce que ses accès permettent ;
- prévenir le client de toute violation de données dont il a connaissance, dans un délai de [À COMPLÉTER : délai de notification d'une violation de données] ;
- fournir au client les informations nécessaires pour vérifier le respect de cette clause.

## 7. Fin d'une fenêtre d'accès

- L'éditeur supprime toute donnée qu'il détiendrait encore.
- L'éditeur se retire du compte, ou le client le retire. Ce retrait est confirmé par écrit, avec sa date : à partir de cette date, l'éditeur n'a plus accès aux données.
- Toute intervention ultérieure est une nouvelle prestation, avec un nouvel accès temporaire.

## 8. Accès depuis la Géorgie

L'éditeur intervient depuis la Géorgie, pays qui ne bénéficie pas d'une décision d'adéquation de la Commission européenne. Mécanisme retenu : [À COMPLÉTER : mécanisme de transfert retenu pour la Géorgie, après avis du juriste].
