#!/usr/bin/env python3
"""Contrôle les pages de la maquette Synboli (site en anglais)

    python3 outils/verifier.py                toutes les pages
    python3 outils/verifier.py index.html    seulement les pages nommées

Ce qui est vérifié
    rédaction   aucun point, aucun tiret, aucun point de suspension ni puce dans le texte visible,
                aucune des formules creuses typiques des textes écrits par une IA
                (les adresses de courriel, les noms de domaine et les liens sont admis)
                le texte des fichiers assets/data/*.json est contrôlé de la même façon
    structure   lang="en", un seul h1, un titre et une description, les trois repères communs
    liens       chaque lien interne mène à une page qui existe, chaque ancre à un identifiant qui existe
                (le lien de langue fr/<page> est admis si <page> existe, tant que le dossier fr/ n'est pas produit)
    images      chaque image existe, porte ses dimensions et un texte de remplacement
    à jour      les parties communes et les empreintes des fichiers sont à jour (construire.py --verifier)
"""
import json
import re
import subprocess
import sys
from html.parser import HTMLParser
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent / 'maquette'
INTERDITS = {'.': 'point', '-': 'tiret', '–': 'tiret', '—': 'tiret', '‐': 'tiret', '‑': 'tiret', '−': 'tiret',
             '…': 'points de suspension', '•': 'puce', '·': 'point médian'}
ADMIS = re.compile(r'[\w.+-]+@[\w-]+(\.[\w-]+)+|https?://\S+|\b[\w-]+\.(com|fr|org|net|app|eu|io|ai|gouv\.fr)\b|@[\w.]+', re.I)
FORMULES = re.compile(r"\b(revolution\w*|cutting edge|groundbreaking|unlock\w*|harness\w*|seamless\w*|empower\w*|game chang\w*|"
                      r"unleash\w*|delv\w*|elevat\w*|landscape|journey|deep dive|dive into|supercharg\w*|transformative|synerg\w*|"
                      r"leverag\w*|world class|state of the art|next level|paradigm|tapestry|realm|embark\w*|holistic|"
                      r"look no further|whether you|it's not just|more than just|in today's|navigate the|testament|"
                      r"unparalleled|unrivalled|unrivaled|best in class|one stop|rest assured|we pride ourselves)\b", re.I)
# « Discover » est le nom d'une des deux offres (cahier des charges) : le mot seul est admis ; l'injonction reste refusée
# (« Discover our… », « Discover how… »), comme en tête de bouton
DECOUVREZ = re.compile(r'\bDiscover\s+(our|how|what|why|more|new|your|all|the|a|an)\b')
ATTRIBUTS_LUS = ('alt', 'title', 'aria-label', 'placeholder', 'data-nom', 'data-detail', 'data-legende', 'data-texte')


class Lecteur(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.textes, self.ids, self.liens, self.images = [], set(), [], []
        self.h1 = 0
        self.titre = self.description = self.langue = ''
        self.ignore = 0
        self.dans_titre = False

    def handle_starttag(self, balise, attrs):
        a = dict(attrs)
        if balise == 'html':
            self.langue = a.get('lang', '')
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

    def handle_startendtag(self, balise, attrs):
        self.handle_starttag(balise, attrs)
        if balise in ('script', 'style'):
            self.ignore -= 1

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


def redaction(texte):
    """Renvoie la première faute de rédaction trouvée dans un texte, ou rien"""
    nettoye = ADMIS.sub('', texte)
    for signe, nom in INTERDITS.items():
        if signe in nettoye:
            return nom
    m = FORMULES.search(nettoye) or DECOUVREZ.search(nettoye)
    if m:
        return f'formule « {m.group(0)} »'
    return None


def controler(page, lecteurs):
    l = lecteurs[page.name]
    source = page.read_text(encoding='utf-8')
    soucis = []
    for texte, ligne, origine in l.textes:
        faute = redaction(texte)
        if faute:
            extrait = ' '.join(texte.split())[:90]
            soucis.append(f'ligne {ligne}  rédaction  {faute} dans {origine} : « {extrait} »')
    if l.langue != 'en':
        soucis.append('structure  <html lang="en"> attendu')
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
        if cible.startswith('fr/') and not (RACINE / 'fr').exists() and (RACINE / cible[3:]).exists():
            continue  # version française : même page dans fr/, dossier produit après la version anglaise
        if not (RACINE / cible).exists():
            soucis.append(f'ligne {ligne}  liens  page absente : {href}')
            continue
        if ancre and '=' not in ancre and cible.endswith('.html'):  # un hash avec = porte un état (constructeur), pas une ancre
            if cible not in lecteurs:
                lecteurs[cible] = lire(RACINE / cible)
            if ancre not in lecteurs[cible].ids:
                soucis.append(f'ligne {ligne}  liens  ancre absente : {href}')
    for a, ligne in l.images:
        src = a.get('src', '')
        if not src.startswith('http') and not (RACINE / src.split('?')[0]).exists():
            soucis.append(f'ligne {ligne}  images  fichier absent : {src}')
        if not a.get('width') or not a.get('height'):
            soucis.append(f'ligne {ligne}  images  dimensions absentes : {src}')
        if 'alt' not in a:
            soucis.append(f'ligne {ligne}  images  attribut alt absent : {src}')
    return soucis


CLES_TECHNIQUES = re.compile(r'^(id|cle|key|slug|href|url|lien|src|image|img|icone|icon|offre|offer|type|couleur|color|code|ref|page)$', re.I)


def textes_json(valeur, chemin=''):
    """Parcourt un fichier de données et renvoie les textes destinés à être affichés"""
    if isinstance(valeur, dict):
        for cle, v in valeur.items():
            if isinstance(v, str) and CLES_TECHNIQUES.match(cle):
                continue
            yield from textes_json(v, f'{chemin}.{cle}' if chemin else cle)
    elif isinstance(valeur, list):
        for i, v in enumerate(valeur):
            yield from textes_json(v, f'{chemin}[{i}]')
    elif isinstance(valeur, str) and ' ' in valeur.strip() or isinstance(valeur, str) and valeur[:1].isupper():
        yield chemin, valeur


def controler_donnees():
    soucis = []
    for fichier in sorted((RACINE / 'assets' / 'data').glob('*.json')):
        try:
            donnees = json.loads(fichier.read_text(encoding='utf-8'))
        except ValueError as e:
            soucis.append(f'{fichier.name}  json illisible : {e}')
            continue
        for chemin, texte in textes_json(donnees):
            faute = redaction(texte)
            if faute:
                soucis.append(f'{fichier.name}  {chemin}  rédaction  {faute} : « {texte[:90]} »')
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
    donnees = controler_donnees()
    total += len(donnees)
    print(f'{"assets/data/*.json":26s} {"rien à signaler" if not donnees else str(len(donnees)) + " à corriger"}')
    for s in donnees:
        print('   ', s)
    construit = subprocess.run([sys.executable, str(Path(__file__).with_name('construire.py')), '--verifier', *choisies],
                               capture_output=True, text=True)
    print(construit.stdout.strip())
    sys.exit(1 if total or construit.returncode else 0)
