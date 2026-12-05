// Outils partagés par les scripts de la machine de prospection.
const fs = require('fs');
const path = require('path');

const RACINE = path.resolve(__dirname, '..', '..');
const DATA = path.join(RACINE, 'data');

const chemins = {
  racine: RACINE,
  data: DATA,
  config: path.join(RACINE, 'config.json'),
  leads: path.join(DATA, 'leads.json'),           // tous les prospects trouvés (cumulé)
  audits: path.join(DATA, 'audits.json'),         // résultats d'audit par id
  contactes: path.join(DATA, 'deja-contactes.json'),
  captures: path.join(DATA, 'captures'),
  maquettes: path.join(RACINE, 'maquettes'),
  lots: path.join(DATA, 'lots'),
  template: path.join(RACINE, 'template'),
};

function lireJSON(fichier, defaut) {
  try { return JSON.parse(fs.readFileSync(fichier, 'utf8')); }
  catch { return defaut; }
}

function ecrireJSON(fichier, donnees) {
  fs.mkdirSync(path.dirname(fichier), { recursive: true });
  fs.writeFileSync(fichier, JSON.stringify(donnees, null, 2) + '\n');
}

function config() {
  return lireJSON(chemins.config, {});
}

function slug(texte) {
  return String(texte || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/&/g, ' et ')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

function aujourdhui() {
  return new Date().toISOString().slice(0, 10);
}

const pause = (ms) => new Promise((r) => setTimeout(r, ms));

// Extrait la ville d'une adresse Google du type "12 Rue X, 34000 Montpellier, France".
function villeDepuisAdresse(adresse) {
  const m = String(adresse || '').match(/\b\d{5}\s+([^,]+)/);
  return m ? m[1].trim() : '';
}

module.exports = { chemins, lireJSON, ecrireJSON, config, slug, aujourdhui, pause, villeDepuisAdresse };
