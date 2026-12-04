#!/usr/bin/env python3
"""Prépare les images du site (WebP, plusieurs largeurs) à partir des sources.
Usage : python3 tools/build-assets.py <dossier_photos_960> <dossier_photos_x2> <dossier_assets_client>
Les sources ne sont pas versionnées (voir src/data/credits.json pour leur origine et leur licence).
"""
import sys, os, json
from PIL import Image, ImageOps

full, x2, client = sys.argv[1:4]
out = os.path.join(os.path.dirname(__file__), '..', 'assets', 'img')
os.makedirs(out, exist_ok=True)

# nom -> (id source, recadrage optionnel en fractions x0,y0,x1,y1)
PHOTOS = {
    'hero': (119, None), 'duo': (121, None), 'sante': (64, None), 'forme': (52, None),
    'poids': (0, None), 'bilan': (69, None), 'geste': (62, None), 'pause': (125, None),
    'etirement': (56, None), 'final': (72, None), 'pompes': (126, None), 'appui': (51, None),
    'groupe-1': (137, None), 'groupe-2': (43, None), 'groupe-3': (138, None), 'groupe-4': (67, None),
    'plage': (76, None), 'blog': (123, None),
}
WIDTHS = [640, 1100, 1920]
meta = {}
made = set()
for name, (pid, crop) in PHOTOS.items():
    src = os.path.join(x2, f'{pid}-x2.jpg')
    if not os.path.exists(src):
        src = os.path.join(full, f'{pid}.jpg')
    im = Image.open(src).convert('RGB')
    if crop:
        w, h = im.size
        im = im.crop((int(crop[0]*w), int(crop[1]*h), int(crop[2]*w), int(crop[3]*h)))
    meta[name] = {'w': im.width, 'h': im.height, 'widths': []}
    for wd in sorted(set(min(w_, im.width) for w_ in WIDTHS)):
        r = im if wd >= im.width else im.resize((wd, round(im.height * wd / im.width)), Image.LANCZOS)
        r.save(os.path.join(out, f'{name}-{r.width}.webp'), 'WEBP', quality=80, method=6)
        made.add(f'{name}-{r.width}.webp')
        meta[name]['widths'].append(r.width)

# portrait du coach (photo du client)
im = ImageOps.exif_transpose(Image.open(os.path.join(client, 'coach.jpg'))).convert('RGB')
meta['coach'] = {'w': im.width, 'h': im.height, 'widths': []}
for wd in [520, 900]:
    r = im.resize((wd, round(im.height * wd / im.width)), Image.LANCZOS)
    r.save(os.path.join(out, f'coach-{wd}.webp'), 'WEBP', quality=82, method=6)
    made.add(f'coach-{wd}.webp')
    meta['coach']['widths'].append(wd)

# logos officiels fournis par le client
for src, name, wd in [('sap.webp', 'sap', 360), ('urssaf.webp', 'urssaf', 520), ('impots.webp', 'impots', 420), ('synthese-ai.webp', 'synthese-urssaf', 1600)]:
    im = Image.open(os.path.join(client, src))
    im = im.convert('RGBA') if im.mode in ('RGBA', 'LA', 'P') else im.convert('RGB')
    if im.width > wd:
        im = im.resize((wd, round(im.height * wd / im.width)), Image.LANCZOS)
    im.save(os.path.join(out, f'{name}.webp'), 'WEBP', quality=86, method=6)
    made.add(f'{name}.webp')
    meta[name] = {'w': im.width, 'h': im.height, 'widths': [im.width]}

# on retire les anciennes déclinaisons qui ne sont plus produites (le sous dossier prop/ n'est pas concerné)
for f in os.listdir(out):
    if f.endswith('.webp') and f not in made:
        os.remove(os.path.join(out, f))
        print('retiré', f)

json.dump(meta, open(os.path.join(os.path.dirname(__file__), '..', 'src', 'data', 'images.json'), 'w'), indent=1)
print(json.dumps({k: v['widths'] for k, v in meta.items()}))
