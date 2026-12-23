#!/usr/bin/env python3
"""Contrôle les pages de la maquette

    python3 outils/verifier.py                toutes les pages
    python3 outils/verifier.py index.html    seulement les pages nommées

Ce qui est vérifié
    rédaction   aucun point, aucun tiret, aucun point de suspension ni puce dans le texte visible
                (les adresses de courriel, les noms de domaine et les liens sont admis)
    structure   un seul h1, un titre et une description, les trois repères communs
    liens       chaque lien interne mène à une page qui existe, chaque ancre à un identifiant qui existe
    images      chaque image existe, porte ses dimensions et un texte de remplacement
    à jour      les parties communes et les empreintes des fichiers sont à jour (construire.py --verifier)
"""
import re
import subprocess
import sys
from html.parser import HTMLParser
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent / 'maquette'
INTERDITS = {'.': 'point', '-': 'tiret', '–': 'tiret', '—': 'tiret', '‐': 'tiret', '‑': 'tiret', '−': 'tiret',
             '…': 'points de suspension', '•': 'puce', '·': 'point médian'}
ADMIS = re.compile(r'[\w.+-]+@[\w-]+(\.[\w-]+)+|https?://\S+|\b[\w-]+\.(com|fr|org|net|app|eu)\b|@[\w.]+', re.I)
ATTRIBUTS_LUS = ('alt', 'title', 'aria-label', 'placeholder', 'data-nom', 'data-detail', 'data-legende')


class Lecteur(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.textes, self.ids, self.liens, self.images = [], set(), [], []
        self.h1 = 0
        self.titre = self.description = ''
        self.ignore = 0
        self.dans_titre = False

    def handle_starttag(self, balise, attrs):
        a = dict(attrs)
        if balise in ('script', 'style'):
            self.ignore += 1
        if balise == 'h1':
            self.h1 += 1
        if balise == 'title':
            self.dans_titre = True
        if a.get('id'):
            self.ids.add(a['id'])
        if balise == 'a' and a.get('href') is not None:
            self.liens.append((a['href'], self.getpos()[0]))
        if balise == 'img':
            self.images.append((a, self.getpos()[0]))
        if balise == 'meta' and a.get('name') == 'description':
            self.description = a.get('content', '')
        if balise == 'meta' and (a.get('name') == 'description' or a.get('property') in ('og:title', 'og:description')):
            self.textes.append((a.get('content', ''), self.getpos()[0], 'meta'))
        for nom in ATTRIBUTS_LUS:
            if a.get(nom):
                self.textes.append((a[nom], self.getpos()[0], nom))

    def handle_endtag(self, balise):
        if balise in ('script', 'style'):
            self.ignore -= 1
        if balise == 'title':
            self.dans_titre = False

    def handle_data(self, data):
        if self.ignore:
            return
        if self.dans_titre:
            self.titre += data
        if data.strip():
            self.textes.append((data, self.getpos()[0], 'texte'))


def lire(page):
    lecteur = Lecteur()
    lecteur.feed(page.read_text(encoding='utf-8'))
    return lecteur


def controler(page, lecteurs):
    l = lecteurs[page.name]
    source = page.read_text(encoding='utf-8')
    soucis = []
    for texte, ligne, origine in l.textes:
        nettoye = ADMIS.sub('', texte)
        for signe, nom in INTERDITS.items():
            if signe in nettoye:
                extrait = ' '.join(texte.split())[:90]
                soucis.append(f'ligne {ligne}  rédaction  {nom} dans {origine} : « {extrait} »')
                break
    if l.h1 != 1:
        soucis.append(f'structure  {l.h1} h1 au lieu de 1')
    if not l.titre.strip():
        soucis.append('structure  titre de page absent')
    if not l.description.strip():
        soucis.append('structure  description absente')
    for repere in ('tete', 'entete', 'pied'):
        if f'<!-- {repere} -->' not in source:
            soucis.append(f'structure  repère {repere} absent')
    for href, ligne in l.liens:
        if re.match(r'(https?:|mailto:|tel:)', href) or href == '#':
            continue
        fichier, _, ancre = href.partition('#')
        fichier = fichier.split('?')[0]
        cible = fichier or page.name
        if not (RACINE / cible).exists():
            soucis.append(f'ligne {ligne}  liens  page absente : {href}')
            continue
        if ancre and cible.endswith('.html'):
            if cible not in lecteurs:
                lecteurs[cible] = lire(RACINE / cible)
            if ancre not in lecteurs[cible].ids:
                soucis.append(f'ligne {ligne}  liens  ancre absente : {href}')
    for a, ligne in l.images:
        src = a.get('src', '')
        if not src.startswith('http') and not (RACINE / src).exists():
            soucis.append(f'ligne {ligne}  images  fichier absent : {src}')
        if not a.get('width') or not a.get('height'):
            soucis.append(f'ligne {ligne}  images  dimensions absentes : {src}')
        if 'alt' not in a:
            soucis.append(f'ligne {ligne}  images  attribut alt absent : {src}')
    return soucis


if __name__ == '__main__':
    choisies = [a for a in sys.argv[1:] if a.endswith('.html')]
    pages = [p for p in sorted(RACINE.glob('*.html')) if not choisies or p.name in choisies]
    lecteurs = {p.name: lire(p) for p in pages}
    total = 0
    for page in pages:
        soucis = controler(page, lecteurs)
        total += len(soucis)
        print(f'{page.name:26s} {"rien à signaler" if not soucis else str(len(soucis)) + " à corriger"}')
        for s in soucis:
            print('   ', s)
    construit = subprocess.run([sys.executable, str(Path(__file__).with_name('construire.py')), '--verifier', *choisies],
                               capture_output=True, text=True)
    print(construit.stdout.strip())
    sys.exit(1 if total or construit.returncode else 0)
