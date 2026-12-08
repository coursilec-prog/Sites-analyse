/* ==========================================================================
   SKL Security — page « Contact »
   Compléments du formulaire de devis (démonstration : aucun envoi).
   La validation commune reste celle de main.js.
   1. Champ « Société » proposé aux seuls professionnels
   2. Date de l’événement : pas de date passée dans le calendrier
   ========================================================================== */
(function () {
  'use strict';

  var form = document.querySelector('form[data-devis]');
  if (!form) return;

  /* 1. Société : affichée pour un profil professionnel uniquement */
  var societe = form.querySelector('[data-champ-societe]');
  function majProfil() {
    var coche = form.querySelector('input[name="profil"]:checked');
    var pro = !coche || coche.value === 'professionnel';
    if (!societe) return;
    societe.hidden = !pro;
    var champ = societe.querySelector('input');
    if (champ) champ.disabled = !pro;
  }
  Array.prototype.forEach.call(form.querySelectorAll('input[name="profil"]'), function (radio) {
    radio.addEventListener('change', majProfil);
  });
  majProfil();

  /* 2. Date : à partir d’aujourd’hui */
  var date = form.querySelector('input[type="date"]');
  if (date) {
    var j = new Date();
    var deux = function (n) { return (n < 10 ? '0' : '') + n; };
    date.min = j.getFullYear() + '-' + deux(j.getMonth() + 1) + '-' + deux(j.getDate());
  }
})();
