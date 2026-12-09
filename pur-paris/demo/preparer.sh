#!/bin/sh
# Prépare le lien de démonstration de la maquette PUR sur Vercel
#
# La maquette est lue dans le dépôt GitHub à une version précise, puis adaptée :
# le lien ne doit pas être référencé par Google, et l'image d'aperçu
# (WhatsApp, iMessage) doit porter une adresse complète
#
# Pour publier une nouvelle version : changer VERSION, puis redéployer
set -eu

DEPOT="coursilec-prog/sites-analyse"
VERSION="${VERSION:-8099711193439811d0ffffd4b2edc7a78cc8a297}"
DOMAINE="${VERCEL_PROJECT_PRODUCTION_URL:-pur-paris-maquette.vercel.app}"

rm -rf public
mkdir -p public
curl -fsSL "https://codeload.github.com/$DEPOT/tar.gz/$VERSION" \
  | tar -xz -C public --strip-components=3 --wildcards "*/pur-paris/maquette/*"
test -f public/index.html

for page in public/*.html; do
  grep -q '<meta name="robots"' "$page" \
    || sed -i "s#<meta charset=\"utf-8\">#<meta charset=\"utf-8\">\n  <meta name=\"robots\" content=\"noindex, nofollow\">#" "$page"
  sed -i "s#<meta property=\"og:image\" content=\"assets/#<meta property=\"og:image\" content=\"https://$DOMAINE/assets/#" "$page"
done

# La page introuvable peut s'afficher à n'importe quelle adresse : ses liens partent de la racine
grep -q '<base ' public/404.html \
  || sed -i 's#<meta charset="utf-8">#<meta charset="utf-8">\n  <base href="/">#' public/404.html

printf 'User-agent: *\nAllow: /\n' > public/robots.txt
echo "Maquette PUR prête : $(ls public/*.html | wc -l) pages, version $VERSION, domaine $DOMAINE"
