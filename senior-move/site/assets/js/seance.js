/* Séance découverte : sur téléphone, la barre d'action ramène au formulaire de la page */
(() => {
  const go = document.querySelector('.bar__go');
  if (!go) return;
  go.setAttribute('href', '#reserver');
  if (go.firstChild && go.firstChild.nodeType === 3) go.firstChild.textContent = 'Réserver ';
})();
