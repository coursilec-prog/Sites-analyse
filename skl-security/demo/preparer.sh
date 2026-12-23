#!/bin/sh
# Lien de démonstration de la maquette SKL Security, publié sur Vercel
#
# Vercel lance ce script à chaque déploiement (voir vercel.json) :
# 1. il télécharge le dossier skl-security/maquette du dépôt public, à la version VERSION
# 2. il donne une adresse complète à l'image d'aperçu, pour que WhatsApp, iMessage
#    ou LinkedIn l'affichent sous le lien
# 3. il fait pointer les adresses canoniques vers le lien de démonstration
# 4. il remplace robots.txt : les robots d'aperçu peuvent lire les pages, les moteurs
#    de recherche ne les indexent pas (balise et en-tête noindex)
#
# Le dossier maquette du dépôt reste tel quel, prêt pour la mise en production.
set -eu

DEPOT="coursilec-prog/sites-analyse"
VERSION="${VERSION:-9a108110b9a30136481ed5f1810be6d68c0b4a52}"
DOMAINE="${VERCEL_PROJECT_PRODUCTION_URL:-skl-security-maquette.vercel.app}"

rm -rf public
mkdir -p public
curl -fsSL "https://codeload.github.com/$DEPOT/tar.gz/$VERSION" \
  | tar -xz -C public --strip-components=3 --wildcards "*/skl-security/maquette/*"
test -f public/index.html

for page in public/*.html; do
  grep -q '<meta name="robots"' "$page" \
    || sed -i "s#<meta charset=\"utf-8\">#<meta charset=\"utf-8\">\n  <meta name=\"robots\" content=\"noindex, nofollow\">#" "$page"
  sed -i \
    -e "s#<meta property=\"og:image\" content=\"assets/#<meta property=\"og:image\" content=\"https://$DOMAINE/assets/#" \
    -e "s#<link rel=\"canonical\" href=\"https://www.skl-security.fr/#<link rel=\"canonical\" href=\"https://$DOMAINE/#" \
    "$page"
done

cat > public/robots.txt <<'ROBOTS'
# Lien de démonstration : pages lisibles par les aperçus de liens, non indexées
User-agent: *
Allow: /
ROBOTS

echo "Maquette prête pour https://$DOMAINE ($(find public -type f | wc -l) fichiers)"
