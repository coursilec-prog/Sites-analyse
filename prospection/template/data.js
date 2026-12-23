// Données d'aperçu du modèle. Pour chaque prospect, scripts/3-maquettes.js écrit un data.js avec ses vraies infos.
window.PROSPECT = {
  nom: "Votre Entreprise",
  ville: "Montpellier",
  adresse: "Adresse de l'entreprise",
  telephone: "04 00 00 00 00",
  telephone_intl: "",
  note: 4.9,
  nb_avis: "XX",
  maps: "",
  logo: null,
  photos: [],
  avis: [
    { auteur: "Client 1", note: 5, texte: "Ici s'affiche un vrai avis Google du prospect, récupéré automatiquement avec le nom de son auteur.", quand: "Exemple" },
    { auteur: "Client 2", note: 5, texte: "Les trois avis les plus détaillés (4 ou 5 étoiles) sont sélectionnés pour la maquette.", quand: "Exemple" },
    { auteur: "Client 3", note: 5, texte: "Si le prospect n'a pas d'avis Google, cette section disparaît d'elle-même.", quand: "Exemple" }
  ],
  accent: "#b9875a",
  auteur: "ton nom"
};
