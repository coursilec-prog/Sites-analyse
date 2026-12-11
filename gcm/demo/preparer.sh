#!/bin/sh
# Prépare le lien de démonstration de la maquette du Groupe GCM sur Vercel
#
# La maquette est lue dans le dépôt GitHub à une version précise, puis adaptée :
# le lien ne doit pas être référencé par Google, et l'image d'aperçu
# (WhatsApp, iMessage, LinkedIn) doit porter une adresse complète
#
# Pour publier une nouvelle version : changer VERSION, puis redéployer
set -eu

DEPOT="coursilec-prog/sites-analyse"
VERSION="${VERSION:-ac2b852a05e2618ecd631169940415079bbf09f4}"
DOMAINE="${VERCEL_PROJECT_PRODUCTION_URL:-gcm-maquette.vercel.app}"

rm -rf public
mkdir -p public
curl -fsSL "https://codeload.github.com/$DEPOT/tar.gz/$VERSION" \
  | tar -xz -C public --strip-components=3 --wildcards "*/gcm/maquette/*"
test -f public/index.html

for page in public/*.html; do
  grep -q '<meta name="robots"' "$page" \
    || sed -i "s#<meta charset=\"utf-8\">#<meta charset=\"utf-8\">\n<meta name=\"robots\" content=\"noindex, nofollow\">#" "$page"
  grep -q 'twitter:card' "$page" \
    || sed -i "s#<meta property=\"og:image\" content=\"assets/img/partage.jpg\">#<meta property=\"og:image\" content=\"assets/img/partage.jpg\">\n<meta property=\"og:image:width\" content=\"1200\">\n<meta property=\"og:image:height\" content=\"630\">\n<meta name=\"twitter:card\" content=\"summary_large_image\">#" "$page"
  sed -i "s#<meta property=\"og:image\" content=\"assets/#<meta property=\"og:image\" content=\"https://$DOMAINE/assets/#" "$page"
done

# La page introuvable peut s'afficher à n'importe quelle adresse : ses liens partent de la racine
if [ -f public/404.html ]; then
  grep -q '<base ' public/404.html \
    || sed -i 's#<meta charset="utf-8">#<meta charset="utf-8">\n<base href="/">#' public/404.html
fi

printf 'User-agent: *\nAllow: /\n' > public/robots.txt
echo "Maquette GCM prête : $(ls public/*.html | wc -l) pages, version $VERSION, domaine $DOMAINE"
