"""Images du comparateur de /proposition.
python3 tools/prop-images.py <dossier des captures apres-*.png>
Lit aussi ../analyse/captures-site-actuel/ pour les captures du site actuel."""
import sys, os
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
here = os.path.dirname(os.path.abspath(__file__))
src = sys.argv[1]
old = os.path.join(here, '..', '..', 'analyse', 'captures-site-actuel')
out = os.path.join(here, '..', 'assets', 'img', 'prop')
os.makedirs(out, exist_ok=True)

jobs = [
    (os.path.join(old, 'home.jpg'), 'avant-bureau', 1000),
    (os.path.join(old, 'mobile-accueil.jpg'), 'avant-mobile', 640),
    (os.path.join(src, 'apres-bureau.png'), 'apres-bureau', 1200),
    (os.path.join(src, 'apres-mobile.png'), 'apres-mobile', 640),
]
for path, name, width in jobs:
    im = Image.open(path).convert('RGB')
    w, h = im.size
    width = min(width, w)
    nh = round(h * width / w)
    if nh > 16000:  # limite du format WebP
        width = int(width * 16000 / nh)
        nh = round(h * width / w)
    im = im.resize((width, nh), Image.LANCZOS)
    f = os.path.join(out, name + '.webp')
    im.save(f, 'WEBP', quality=72, method=6)
    print(name, im.size, os.path.getsize(f) // 1024, 'Ko')
