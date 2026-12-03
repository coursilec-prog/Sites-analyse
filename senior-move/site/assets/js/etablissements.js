/* Établissements : sur téléphone, la barre d'action mène au devis plutôt qu'à la séance des particuliers */
(() => {
  const go = document.querySelector('.bar__go');
  if (!go) return;
  go.setAttribute('href', '#devis');
  if (go.firstChild && go.firstChild.nodeType === 3) go.firstChild.textContent = 'Demander un devis ';
})();
