#!/bin/sh
# Prépare le lien de démonstration de la maquette Synboli sur Vercel
#
# La maquette est prise dans le dossier voisin quand il est là, sinon dans le dépôt GitHub
# à une version précise. Elle est ensuite adaptée : le lien ne doit pas être référencé
# par Google, et l'image d'aperçu (WhatsApp, iMessage, LinkedIn) doit porter une adresse complète
#
# Sur son ordinateur : cd demo, puis sh preparer.sh, le site prêt à publier est dans demo/public
set -eu

DEPOT="coursilec-prog/sites-analyse"
VERSION="${VERSION:-806b7ad9f1b7e48ed222f2914e3b00ab3db9c1f3}"
DOMAINE="${VERCEL_PROJECT_PRODUCTION_URL:-synboli-maquette.vercel.app}"

rm -rf public
mkdir -p public
if [ -d ../maquette ]; then
  cp -R ../maquette/. public/
else
  curl -fsSL "https://codeload.github.com/$DEPOT/tar.gz/$VERSION" \
    | tar -xz -C public --strip-components=3 --wildcards "*/synboli/maquette/*"
fi
test -f public/index.html
test -f public/dashboard/index.html

for page in public/*.html public/fr/*.html public/dashboard/*.html; do
  [ -f "$page" ] || continue
  sed -i "s#<meta property=\"og:image\" content=\"\.\./assets/#<meta property=\"og:image\" content=\"assets/#" "$page"
  grep -q '<meta name="robots"' "$page" \
    || sed -i "s#<meta charset=\"utf-8\">#<meta charset=\"utf-8\">\n<meta name=\"robots\" content=\"noindex, nofollow\">#" "$page"
  grep -q 'twitter:card' "$page" \
    || sed -i "s#<meta property=\"og:image\" content=\"\(assets/img/partage[a-z-]*\.jpg\)\">#<meta property=\"og:image\" content=\"\1\">\n<meta property=\"og:image:width\" content=\"1200\">\n<meta property=\"og:image:height\" content=\"630\">\n<meta name=\"twitter:card\" content=\"summary_large_image\">#" "$page"
  sed -i "s#<meta property=\"og:image\" content=\"assets/#<meta property=\"og:image\" content=\"https://$DOMAINE/assets/#" "$page"
done

# Les commentaires de travail ne partent pas en ligne
node -e 'const f=require("fs");for(const d of ["public","public/fr","public/dashboard"])if(f.existsSync(d))for(const n of f.readdirSync(d))if(n.endsWith(".html")){const p=d+"/"+n;f.writeFileSync(p,f.readFileSync(p,"utf8").replace(/[ \t]*<!--[\s\S]*?-->\n?/g,""))}'

# Le code publié est compressé : plus léger à charger, sans commentaires de travail
find public -type f \( -name '*.js' -o -name '*.css' \) ! -path '*/vendor/*' ! -name '*.min.*' > fichiers.txt
xargs npx --yes esbuild@0.24.2 --minify --charset=utf8 --target=es2020,safari15 --log-level=error --allow-overwrite --outbase=public --outdir=public < fichiers.txt
rm fichiers.txt

# La page introuvable peut s'afficher à n'importe quelle adresse : ses liens partent de la racine
if [ -f public/404.html ]; then
  grep -q '<base ' public/404.html \
    || sed -i 's#<meta charset="utf-8">#<meta charset="utf-8">\n<base href="/">#' public/404.html
fi

printf 'User-agent: *\nAllow: /\n' > public/robots.txt
echo "Maquette Synboli prête : $(ls public/*.html | wc -l) pages, version $VERSION, domaine $DOMAINE"
