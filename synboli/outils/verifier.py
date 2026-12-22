#!/usr/bin/env python3
"""Contrôle les pages de la maquette Synboli, dans les deux langues (maquette/*.html et maquette/fr/*.html)

    python3 outils/verifier.py                toutes les pages
    python3 outils/verifier.py index.html    seulement les pages nommées, en anglais et en français

À lancer en dernier, après construire.py (qui appelle traduire.py)

Ce qui est vérifié
    rédaction   aucun point, aucun tiret, aucun point de suspension ni puce dans le texte visible,
                aucune des formules creuses typiques des textes écrits par une IA
                (les adresses de courriel, les noms de domaine et les liens sont admis)
                le texte des fichiers assets/data/*.json est contrôlé de la même façon
    français    en plus : apostrophes courbes, espace insécable avant : ; ? ! % € et dans les durées,
                aucun mot anglais oublié (les titres d'ouvrages et noms propres sont admis)
    attributs   chaque attribut data qui contient un texte est connu de traduire.py, donc traduit et relu
    structure   lang="en" ou "fr", un seul h1, un titre et une description, les trois repères communs, hreflang réciproques
    liens       chaque lien interne mène à une page qui existe, chaque ancre à un identifiant qui existe
    images      chaque image existe, porte ses dimensions et un texte de remplacement
    à jour      les parties communes et les empreintes des fichiers sont à jour (construire.py --verifier),
                la version française aussi, sans chaîne à traduire ni traduction orpheline (traduire.py --verifier)
"""
import html
import json
import re
import subprocess
import sys
from html.parser import HTMLParser
from pathlib import Path

import traduire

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
FORMULES_FR = re.compile(r"\b(révolution\w*|innovante?s?|clés? en main|au cœur d\w*|n'hésitez pas|sublim\w*|boost\w*|incontournables?|"
                         r"leaders?|à la pointe|de pointe|découvrez|plongez|réinvent\w*|holistique|synergies?|paradigme|"
                         r"sans couture|que vous soyez|bien plus qu\w*|dans un monde où|à l'ère d\w*|tirez parti|propuls\w*|"
                         r"libérez|optimisez|donnez vie|véritables?|passionnée?s?|excellence|inégalée?s?|hors norme|"
                         r"expertise reconnue|nouvelle dimension|faire la différence|solutions? innovantes?)\b", re.I)
# mots anglais qui trahissent un oubli dans une page française ; les titres et noms propres ci dessous sont retirés avant
ANGLAIS = re.compile(r'\b(the|and|with|of|for|from|our|your|we|you|is|are|to|by|this|that|which|an|all|new|see|start|polymers?|'
                     r'samples?|lab|loading|close|home|step|month|months|years|weeks|tested|testing|target|properties|challenge|offers?)\b', re.I)
TITRES_ANGLAIS = re.compile(r"Recent advances in the synthesis of borinic acid derivatives|Top 100 Science Start ups to Watch|"
                            r"The Execution Game|Tomorrow's Champions|Falling Walls( Venture)?|SIL Open Font License")
ATTRIBUTS_LUS = traduire.ATTRIBUTS   # attributs affichés ou lus à voix haute : une seule liste pour traduire et pour contrôler
# un attribut data qui contient une phrase, un modèle ({n}…) ou un mot écrit comme un texte finit à l'écran : il doit être dans cette liste
PHRASE = re.compile(r"[^\W\d_]{2,}[,:'’]?\s+[^\W\d_{]*[^\W\d_]|\{\w+\}|^[A-ZÀ-Ý][a-zà-ÿ]+$")


class Lecteur(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.textes, self.ids, self.liens, self.images, self.oublies = [], set(), [], [], []
        self.alternatives = {}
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
        if balise == 'link' and a.get('hreflang'):
            self.alternatives[a['hreflang']] = a.get('href', '')
        if balise == 'img':
            self.images.append((a, self.getpos()[0]))
        if balise == 'meta' and a.get('name') == 'description':
            self.description = a.get('content', '')
        if balise == 'meta' and (a.get('name') == 'description' or a.get('property') in ('og:title', 'og:description')):
            self.textes.append((a.get('content', ''), self.getpos()[0], 'meta'))
        for nom in ATTRIBUTS_LUS:
            if a.get(nom):
                self.textes.append((a[nom], self.getpos()[0], nom))
        for nom, valeur in attrs:
            if nom.startswith('data-') and nom not in ATTRIBUTS_LUS and valeur and PHRASE.search(valeur):
                self.oublies.append((nom, valeur, self.getpos()[0]))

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


def redaction(texte, langue='en'):
    """Renvoie la première faute de rédaction trouvée dans un texte, ou rien"""
    if langue == 'fr':
        faute = redaction_francaise(texte)
        if faute:
            return faute
    nettoye = ADMIS.sub('', texte)
    for signe, nom in INTERDITS.items():
        if signe in nettoye:
            return nom
    m = FORMULES.search(nettoye) or DECOUVREZ.search(nettoye)
    if m:
        return f'formule « {m.group(0)} »'
    return None


def redaction_francaise(texte):
    if "'" in texte:
        return 'apostrophe droite'
    if re.search(r'[ ][:;?!%€»]|«[ ]', texte):
        return 'espace insécable manquante avant un signe double'
    if re.search(r'[^\s:;?!%€»/][;?!%€»]|\w:(?!//)(?=\s|$)', texte):
        return 'espace manquante avant un signe double'
    if re.search(r'\d[ ](à[ ]\d|mois\b|g\b|\d{3}\b)', texte):
        return 'espace insécable manquante dans un nombre'
    if re.search(r'€[ \u00a0]?\d|\d,\d{3}', texte):
        return 'montant écrit à l\'anglaise'
    droit = TITRES_ANGLAIS.sub('', ADMIS.sub('', texte.replace('’', "'")))
    m = FORMULES_FR.search(droit)
    if m:
        return f'formule « {m.group(0)} »'
    m = ANGLAIS.search(droit)
    if m:
        return f'mot anglais « {m.group(0)} »'
    return None


def controler(page, lecteurs, langue='en'):
    dossier = page.parent
    l = lecteurs[page]
    source = page.read_text(encoding='utf-8')
    soucis = []
    for texte, ligne, origine in l.textes:
        faute = redaction(texte, langue)
        if faute:
            extrait = ' '.join(texte.split())[:90]
            soucis.append(f'ligne {ligne}  rédaction  {faute} dans {origine} : « {extrait} »')
    for nom, valeur, ligne in l.oublies:
        soucis.append(f'ligne {ligne}  attributs  {nom} contient un texte sans être dans ATTRIBUTS de traduire.py : « {valeur[:90]} »')
    if l.langue != langue:
        soucis.append(f'structure  <html lang="{langue}"> attendu')
    attendues = {'en': page.name, 'fr': 'fr/' + page.name} if langue == 'en' else {'en': '../' + page.name, 'fr': page.name}
    for code, adresse in attendues.items():
        if l.alternatives.get(code) != adresse:
            soucis.append(f'structure  hreflang="{code}" absent ou faux, {adresse} attendu')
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
        cible = (dossier / fichier).resolve() if fichier else page
        if not cible.exists():
            soucis.append(f'ligne {ligne}  liens  page absente : {href}')
            continue
        if ancre and '=' not in ancre and cible.suffix == '.html':  # un hash avec = porte un état (constructeur), pas une ancre
            if cible not in lecteurs:
                lecteurs[cible] = lire(cible)
            if ancre not in lecteurs[cible].ids:
                soucis.append(f'ligne {ligne}  liens  ancre absente : {href}')
    for a, ligne in l.images:
        src = a.get('src', '')
        if not src.startswith('http') and not (dossier / src.split('?')[0]).exists():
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
        langue = 'fr' if fichier.name.endswith('.fr.json') else 'en'
        for chemin, texte in textes_json(donnees):
            if fichier.name == 'contenu.json':  # amorce du tableau de bord : les deux langues côte à côte, balises en ligne admises
                langue = 'fr' if re.search(r'(^|\.)fr(\.|$)', chemin) else 'en'
            morceaux = [html.unescape(t) for t in re.split(r'<[^>]+>', texte)] if fichier.name == 'contenu.json' else [texte]
            faute = next(filter(None, (redaction(t, langue) for t in morceaux if t.strip())), None)
            if faute:
                soucis.append(f'{fichier.name}  {chemin}  rédaction  {faute} : « {texte[:90]} »')
    return soucis


if __name__ == '__main__':
    choisies = [a for a in sys.argv[1:] if a.endswith('.html')]
    dossiers = (('en', RACINE), ('fr', RACINE / 'fr'))
    pages = [(langue, p) for langue, d in dossiers for p in sorted(d.glob('*.html')) if not choisies or p.name in choisies]
    lecteurs = {p: lire(p) for _, p in pages}
    total = 0
    for langue, page in pages:
        soucis = controler(page, lecteurs, langue)
        total += len(soucis)
        nom = page.relative_to(RACINE).as_posix()
        print(f'{nom:26s} {"rien à signaler" if not soucis else str(len(soucis)) + " à corriger"}')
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
    traduit = subprocess.run([sys.executable, str(Path(__file__).with_name('traduire.py')), '--verifier', *choisies],
                             capture_output=True, text=True)
    print((traduit.stdout + traduit.stderr).strip())
    sys.exit(1 if total or construit.returncode or traduit.returncode else 0)
