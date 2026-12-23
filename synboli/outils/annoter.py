#!/usr/bin/env python3
"""Rend les pages de la maquette modifiables depuis le tableau de bord

1. Pose une clé sur chaque texte et chaque image de <main>, dans les pages anglaises :

       data-e="k12"          texte modifiable : son contenu n'est que du texte et des balises en ligne (em, strong, a, br, span…)
       data-ei="i3"          image modifiable
       data-e-copie="k12"    double décoratif (aria-hidden) d'un texte de la même section : il suit le texte d'origine
       data-ei-copie="i3"    double décoratif d'une image

   Un texte voisin d'un pictogramme ou d'un numéro est isolé dans un <span data-iso data-e="…">
   traduire.py voit à travers ce span : les clés du dictionnaire ne changent pas, et la page française garde les mêmes clés data-e
   Les clés ne changent jamais : un élément déjà annoté garde la sienne, un nouvel élément reçoit la suivante,
   un numéro libéré n'est jamais redonné (compteurs dans outils/cles.json), et un bloc réécrit sans ses attributs retrouve ses clés
   là où le texte n'a pas bougé (comparé à la dernière amorce)

   Un nombre laissé de côté par défaut devient modifiable avec l'attribut data-edition
   Laissés de côté : numéros (01, Step 02, FIG 03), listes gérées ailleurs dans le tableau de bord (data-liste, data-actus-annee),
   textes écrits par un script, zones data-sans-edition

2. Produit assets/data/contenu.json, l'amorce lue par le tableau de bord : pages, sections, champs en deux langues,
   référencement, actualités, postes et réglages tels qu'ils sont écrits dans les pages

construire.py s'en charge à chaque passage : annoter(source, nom) avant la traduction, produire() après
On peut relancer l'outil à tout moment, sur une page à moitié modifiée comme sur une page neuve

    python3 outils/annoter.py              compte les textes et les images annotés, page par page
    python3 outils/annoter.py index.html   montre le détail d'une page
"""
import functools
import html
import json
import re
import sys
from pathlib import Path

import traduire
from traduire import LETTRE, Noeud

RACINE = Path(__file__).resolve().parent.parent / 'maquette'
REGISTRE = Path(__file__).resolve().parent / 'cles.json'
CONTENU = RACINE / 'assets' / 'data' / 'contenu.json'

# pages du site, dans l'ordre du menu : groupe affiché dans le tableau de bord, nom en français et en anglais
PAGES = [
    ('index', 'Accueil', 'Accueil', 'Home'),
    ('discover', 'Offres', 'Discover', 'Discover'),
    ('perform', 'Offres', 'Perform', 'Perform'),
    ('challenge', 'Offres', 'Constructeur de défi', 'Challenge builder'),
    ('technology', 'Technologie', 'Technologie', 'Technology'),
    ('energy', 'Applications', 'Énergie et batteries', 'Energy and batteries'),
    ('water', 'Applications', 'Traitement de l’eau', 'Water treatment'),
    ('agriculture', 'Applications', 'Agriculture', 'Agriculture'),
    ('construction', 'Applications', 'Construction', 'Construction'),
    ('pharma', 'Applications', 'Pharma', 'Pharma'),
    ('cosmetics', 'Applications', 'Cosmétique', 'Cosmetics'),
    ('company', 'Entreprise', 'Société', 'Company'),
    ('news', 'Entreprise', 'Actualités', 'News'),
    ('careers', 'Entreprise', 'Carrières', 'Careers'),
    ('contact', 'Entreprise', 'Contact', 'Contact'),
    ('legal', 'Pages légales', 'Mentions légales', 'Legal notice'),
    ('privacy', 'Pages légales', 'Confidentialité', 'Privacy'),
    ('404', 'Pages légales', 'Page introuvable', 'Page not found'),
]
# application.html est un modèle rempli par application.js : ses textes viennent de la page créée, pas d'une clé
SANS_ANNOTATION = {'application.html'}

EN_LIGNE = {'em', 'strong', 'b', 'i', 'br', 'span', 'a', 'sup', 'sub'}
ATTRIBUTS_ADMIS = {'class', 'lang', 'href', 'target', 'rel'}   # les autres seraient retirés par Magasin.nettoyer
IGNOREES = {'#brut', 'svg', 'canvas', 'template', 'select', 'option', 'textarea', 'input', 'iframe', 'noscript', 'video', 'picture'}
TITRES = {'h1', 'h2', 'h3', 'h4', 'h5', 'h6'}
# attributs posés sur un texte que les scripts réécrivent
ECRITS = {'data-ref', 'data-date', 'data-valeur', 'data-compte', 'data-compteur-texte', 'data-notes-compte', 'data-suivant-texte', 'data-statut',
          'data-recommencer', 'data-offre-num', 'data-copier-texte', 'data-frise-offre', 'data-actus-compte', 'data-actus-annee-compte', 'data-actus-etat',
          'data-ch3-n', 'data-ch3-description', 'data-cr-n', 'data-cr-total', 'data-rc-pc', 'data-erreur', 'data-cas', 'data-modele'}
NUMERO = re.compile(r'^(0\d|[A-Z]|(?:Step|Offer|FIG|Fig|PLATE|Use case|Innovation|Candidate|Application) \d\d(?: of \d\d)?)$')
CLASSE_NUMERO = re.compile(r'(?:__|-)(?:num|n|lettre|indice)(?=\s|"|$)')


def attributs(n):
    """Attributs d'une balise ouvrante, valeurs décodées"""
    trouves = re.findall(r'\s([\w:-]+)(?:\s*=\s*("[^"]*"|\'[^\']*\'|[^\s>"\']+))?', n.ouvre)
    return {nom: html.unescape(v[1:-1] if v[:1] in '"\'' else v) for nom, v in trouves}


def poser(n, nom, valeur):
    """Ajoute, remplace ou retire (valeur None) un attribut, sans toucher au reste de la balise"""
    motif = re.compile(rf'\s{re.escape(nom)}(?:="[^"]*")?(?=[\s/>])')
    if valeur is None:
        n.ouvre = motif.sub('', n.ouvre, count=1)
    elif motif.search(n.ouvre):
        n.ouvre = motif.sub(f' {nom}="{valeur}"', n.ouvre, count=1)
    else:
        n.ouvre = re.sub(r'\s*(/?)>$', rf' {nom}="{valeur}"\1>', n.ouvre)


def rendre(n):
    return n if isinstance(n, str) else n.ouvre + ''.join(rendre(e) for e in n.enfants) + n.ferme


def interieur(n):
    return ''.join(rendre(e) for e in n.enfants)


def texte(n):
    if isinstance(n, str):
        return html.unescape(n)
    if n.balise in ('#brut', 'svg'):
        return ''
    return ''.join(texte(e) for e in n.enfants)


def texte_titre(n):
    """Texte d'un titre sur une ligne : un retour, ou deux lignes posées dans des balises voisines, valent une espace"""
    if isinstance(n, str):
        return html.unescape(n)
    if n.balise in ('#brut', 'svg'):
        return ''
    if n.balise == 'br':
        return ' '
    morceaux = []
    for avant, e in zip([None, *n.enfants], n.enfants):
        if avant is not None and not isinstance(avant, str) and not isinstance(e, str):
            morceaux.append(' ')
        if not numerote(e):
            morceaux.append(texte_titre(e))
    return ''.join(morceaux)


def net(t):
    return re.sub(r'\s+', ' ', t.replace('\u00a0', ' ').replace('’', "'")).strip()


def compte(t):
    """Vrai si le texte mérite une clé : des mots, ou un vrai nombre, pas une numérotation"""
    t = net(t)
    return bool(t) and not NUMERO.match(t) and bool(LETTRE.search(t) or re.search(r'\d{2}', t))


def simple(n):
    """Balise en ligne qu'un texte modifiable peut contenir telle quelle"""
    if isinstance(n, str):
        return True
    a = attributs(n)
    return (n.balise in EN_LIGNE and set(a) - {'data-e', 'data-e-copie', 'data-iso'} <= ATTRIBUTS_ADMIS and all(simple(e) for e in n.enfants)
            and 'visuellement-cache' not in a.get('class', ''))


def numerote(n):
    """Numéro ou repère posé devant un texte : <span class="surtitre__num">01</span>"""
    return not isinstance(n, str) and n.balise != 'br' and (not net(texte(n)) or (bool(CLASSE_NUMERO.search(attributs(n).get('class', ''))) and not compte(texte(n))) or bool(NUMERO.match(net(texte(n)))))


class Page:
    def __init__(self, source, nom, registre, anciennes=None):
        self.nom, self.id = nom, nom[:-5]
        self.arbre = traduire.lire(source, nom)
        principales = [d for d in self.arbre.descendants() if d.balise == 'main']
        self.main = principales[0] if principales else None
        memoire = registre.get(self.id, {})
        self.dernier = {'k': memoire.get('k', 0), 'i': memoire.get('i', 0)}
        self.anciennes = anciennes or {}             # texte net : clés, pour rendre sa clé à un texte réécrit sans son attribut
        self.prises = set()
        self.caches = []
        self.textes, self.images = {}, {}            # clé : (nœud, section)

    # ---------- Clés ----------

    def cle(self, lettre, contenu=None):
        if contenu is not None:
            for ancienne in self.anciennes.get(net(contenu), ()):
                if ancienne[0] == lettre and ancienne not in self.prises:
                    self.prises.add(ancienne)
                    return ancienne
        self.dernier[lettre] += 1
        neuve = f'{lettre}{self.dernier[lettre]}'
        self.prises.add(neuve)
        return neuve

    def annoter(self):
        if not self.main:
            return
        # clés déjà posées : jamais deux fois la même, même après un copier coller de bloc
        for n in self.main.descendants():
            a = attributs(n)
            for nom, lettre in (('data-e', 'k'), ('data-ei', 'i')):
                if nom not in a:
                    continue
                v = a[nom]
                if v in self.prises or not re.fullmatch(rf'{lettre}\d+', v):
                    poser(n, nom, None)
                else:
                    self.prises.add(v)
                    self.dernier[lettre] = max(self.dernier[lettre], int(v[1:]))
        self.marcher(self.main, None, False)
        for n, section in self.caches:
            self.doubler(n, section)

    # ---------- Parcours ----------

    def marcher(self, n, section, cache):
        a = attributs(n) if n is not self.main else {}
        if n.balise in IGNOREES:
            return
        if 'data-sans-edition' in a or 'data-liste' in a or 'data-actus-annee' in a:
            self.effacer(n)
            return
        if n.balise == 'section' and section is None:
            section = n
        if 'data-edition' in a:
            self.retenir(n, section, False)
            return
        ecrit = any(x in a and not (x == 'data-date' and a[x]) for x in ECRITS)
        if (ecrit or 'hidden' in a) and all(simple(e) for e in n.enfants):
            self.effacer(n)
            return
        cache = cache or a.get('aria-hidden') == 'true'
        if n.balise == 'img':
            self.image(n, section, cache)
            return
        direct = any(isinstance(e, str) and net(e) and (LETTRE.search(e) or re.search(r'\d', e)) for e in n.enfants)
        if not direct:
            # l'élément annoté l'an dernier n'a plus de texte à lui : sa clé redescend si un seul enfant le porte
            if 'data-e' in a and n is not self.main:
                poser(n, 'data-e', None)
                self.prises.discard(a['data-e'])
            for e in n.enfants:
                if not isinstance(e, str):
                    self.marcher(e, section, cache)
            return
        if not compte(texte(n)):
            self.effacer(n)
            return
        entier = all(simple(e) for e in n.enfants) and not any(numerote(e) for e in n.enfants)
        if entier:
            self.retenir(n, section, cache)
        else:
            self.isoler(n, section, cache)

    def effacer(self, n):
        """Zone qui n'est plus modifiable ici : ses clés sont retirées"""
        self.dissoudre(n)
        for d in [n, *n.descendants()]:
            if d.balise != '#brut':
                for nom in ('data-e', 'data-e-copie', 'data-ei', 'data-ei-copie'):
                    poser(d, nom, None)

    def dissoudre(self, n):
        """Retire les spans d'isolement devenus inutiles sous un élément"""
        enfants = []
        for e in n.enfants:
            if not isinstance(e, str):
                self.dissoudre(e)
            enfants.extend(e.enfants if traduire.enveloppe(e) else [e])
        n.enfants = enfants

    def retenir(self, n, section, cache):
        """L'élément entier devient un texte modifiable"""
        self.dissoudre(n)
        for d in n.descendants():
            if d.balise != '#brut':
                poser(d, 'data-e', None)
        if cache:
            self.caches.append((n, section))
            return
        a = attributs(n)
        k = a.get('data-e') or self.cle('k', interieur(n))
        poser(n, 'data-e-copie', None)
        poser(n, 'data-e', k)
        self.textes[k] = (n, section)

    def isoler(self, n, section, cache):
        """Texte mêlé à un pictogramme, un numéro ou une image : chaque suite de texte passe dans son propre span"""
        propre = attributs(n).get('data-e')
        if propre:
            poser(n, 'data-e', None)
            self.prises.discard(propre)
        suites, courante = [], []
        for e in n.enfants:
            if isinstance(e, str) or e.balise == 'br' or (simple(e) and not numerote(e) and (e.balise != 'span' or traduire.enveloppe(e))):
                courante.append(e)
            else:
                if courante:
                    suites.append(courante)
                suites.append(e)
                courante = []
        if courante:
            suites.append(courante)
        enfants = []
        for s in suites:
            if not isinstance(s, list):
                enfants.append(s)
                self.marcher(s, section, cache)
                continue
            reel = [e for e in s if not isinstance(e, str) or e.strip()]
            if not compte(''.join(texte(e) for e in s)):
                enfants.extend(s)
                continue
            seul = reel[0] if len(reel) == 1 and not isinstance(reel[0], str) else None
            if seul is not None:
                enfants.extend(s)
                self.marcher(seul, section, cache)
                continue
            # espaces de bord hors du span, pour ne rien changer au rendu
            debut = fin = ''
            if isinstance(s[0], str):
                debut = re.match(r'\s*', s[0]).group(0)
                s[0] = s[0][len(debut):]
            if isinstance(s[-1], str):
                fin = re.search(r'\s*$', s[-1]).group(0)
                s[-1] = s[-1][:len(s[-1]) - len(fin)] if fin else s[-1]
            enveloppe = next((e for e in s if traduire.enveloppe(e)), None)
            contenu = []
            for e in s:
                contenu.extend(e.enfants if traduire.enveloppe(e) else [e])
            span = Noeud('span', enveloppe.ouvre if enveloppe else '<span data-iso>', '</span>')
            span.enfants = contenu
            if propre and not enveloppe:
                poser(span, 'data-e', propre)
                self.prises.add(propre)
                propre = None
            enfants.extend([debut, span, fin])
            self.retenir(span, section, cache)
        n.enfants = [e for e in enfants if e != '']

    def image(self, n, section, cache):
        a = attributs(n)
        if re.search(r'assets/img/(logo|symbole)', a.get('src', '')):
            return
        if cache:
            self.caches.append((n, section))
            return
        k = a.get('data-ei') or self.cle('i', a.get('src'))
        poser(n, 'data-ei-copie', None)
        poser(n, 'data-ei', k)
        self.images[k] = (n, section)

    def doubler(self, n, section):
        """Élément décoratif : il suit le texte ou l'image identique de sa section, sinon il a sa propre clé"""
        a = attributs(n)
        if n.balise == 'img':
            table, nom, lettre, contenu = self.images, 'data-ei', 'i', a.get('src')
            pareil = [k for k, (m, s) in table.items() if s is section and attributs(m).get('src') == a.get('src')]
        else:
            table, nom, lettre, contenu = self.textes, 'data-e', 'k', interieur(n)
            pareil = [k for k, (m, s) in table.items() if s is section and net(texte(m)) == net(texte(n))]
        if pareil:
            if a.get(nom):
                self.prises.discard(a[nom])
            poser(n, nom, None)
            poser(n, nom + '-copie', pareil[0])
            return
        k = a.get(nom) or self.cle(lettre, contenu)
        poser(n, nom + '-copie', None)
        poser(n, nom, k)
        table[k] = (n, section)

    def memoire(self):
        return dict(self.dernier)


def lire_registre():
    try:
        return json.loads(REGISTRE.read_text(encoding='utf-8'))
    except (OSError, ValueError):
        return {}


def ecrire_registre(registre):
    neuf = '{\n' + ',\n'.join(f' {json.dumps(k)}: {json.dumps(v)}' for k, v in sorted(registre.items())) + '\n}\n'
    if not REGISTRE.exists() or REGISTRE.read_text(encoding='utf-8') != neuf:
        REGISTRE.write_text(neuf, encoding='utf-8')


@functools.lru_cache(maxsize=1)
def anciens_textes():
    """Textes et clés de la dernière amorce écrite : page, texte net, clés"""
    try:
        pages = json.loads(CONTENU.read_text(encoding='utf-8'))['pages']
    except (OSError, ValueError, KeyError):
        return {}
    memoire = {}
    for p in pages:
        for s in p['sections']:
            for c in s['champs']:
                memoire.setdefault(p['id'], {}).setdefault(net(c.get('src') or c['en']), []).append(c['cle'])
    return memoire


def annoter(source, nom, registre):
    """Rend la page annotée et met à jour le registre des clés"""
    if nom in SANS_ANNOTATION:
        return source
    page = Page(source, nom, registre, anciens_textes().get(nom[:-5]))
    page.annoter()
    registre[page.id] = page.memoire()
    return ''.join(rendre(e) for e in page.arbre.enfants)


# ---------- Amorce du tableau de bord ----------

def par_cle(racine):
    textes, images = {}, {}
    for n in racine.descendants():
        if n.balise == '#brut':
            continue
        a = attributs(n)
        if a.get('data-e'):
            textes[a['data-e']] = n
        if a.get('data-ei'):
            images[a['data-ei']] = n
    return textes, images


def trouver(racine, test):
    return next((d for d in racine.descendants() if d.balise != '#brut' and test(d)), None)


def classe(n, nom):
    return n.balise != '#brut' and nom in attributs(n).get('class', '').split()


def tous(racine, test):
    return [d for d in racine.descendants() if d.balise != '#brut' and test(d)]


def propre(t):
    """Contenu d'un champ : une ligne, sans indentation ni clé interne"""
    return re.sub(r'[ \t\r\n]+', ' ', t.replace('&nbsp;', '\u00a0')).strip(' ')


def type_de(chemin):
    balises = [n.balise for n in chemin]
    if any(b in TITRES for b in balises):
        return 'titre'
    if any(n.balise == 'button' or n.balise == 'a' and re.search(r'\b(bouton|lien-fleche|defi-bouton)', attributs(n).get('class', '')) for n in chemin):
        return 'bouton'
    return 'texte'


def racine_page(chemin):
    source = chemin.read_text(encoding='utf-8')
    return traduire.lire(source, chemin.name)


def referencement(arbre):
    titre = trouver(arbre, lambda n: n.balise == 'title')
    meta = trouver(arbre, lambda n: n.balise == 'meta' and attributs(n).get('name') == 'description')
    return {'titre': net_affiche(texte(titre)) if titre else '', 'description': attributs(meta).get('content', '') if meta else ''}


def net_affiche(t):
    return re.sub(r'[ \t\r\n]+', ' ', t).strip()


def id_section(s, rang):
    a = attributs(s)
    return a.get('id') or a.get('aria-labelledby') or f's{rang}'


def sections_de(principal):
    """Sections de premier niveau, dans l'ordre ; le contenu hors section revient à la section qui le précède"""
    trouvees = []

    def marcher(n):
        for e in n.enfants:
            if isinstance(e, str) or e.balise == '#brut':
                continue
            if e.balise == 'section':
                trouvees.append(e)
            else:
                marcher(e)
    marcher(principal)
    return trouvees


def champs_page(en, fr):
    """Sections et champs d'une page, avec les deux langues"""
    main_en = trouver(en, lambda n: n.balise == 'main')
    textes_fr, images_fr = par_cle(trouver(fr, lambda n: n.balise == 'main'))
    secs = sections_de(main_en)
    secs_fr = sections_de(trouver(fr, lambda n: n.balise == 'main'))
    sorties = []

    def titre_de(s):
        t = trouver(s, lambda n: n.balise in TITRES and net(texte(n)))
        return net_affiche(texte_titre(t)) if t else attributs(s).get('aria-label', '')

    def collecter(n, chemin, champs):
        for e in n.enfants:
            if isinstance(e, str) or e.balise in IGNOREES:
                continue
            a = attributs(e)
            suite = chemin + [e]
            if a.get('data-e'):
                k = a['data-e']
                f = textes_fr.get(k)
                champs.append({'cle': k, 'type': type_de(suite), 'fr': propre(interieur(f)) if f else '', 'en': propre(interieur(e))})
            if a.get('data-ei'):
                k = a['data-ei']
                f = images_fr.get(k)
                champs.append({'cle': k, 'type': 'image', 'fr': attributs(f).get('alt', '') if f else '', 'en': a.get('alt', ''), 'src': a.get('src', '')})
            if not a.get('data-e'):
                collecter(e, suite, champs)

    vus = set()
    for rang, s in enumerate(secs, 1):
        champs = []
        collecter(s, [], champs)
        vus.update(c['cle'] for c in champs)
        f = secs_fr[rang - 1] if rang <= len(secs_fr) else s
        sorties.append({'id': id_section(s, rang), 'titre': {'fr': titre_de(f), 'en': titre_de(s)}, 'champs': champs})
    reste = []
    collecter(main_en, [], reste)
    reste = [c for c in reste if c['cle'] not in vus]
    if reste:
        sorties.append({'id': 'content', 'titre': {'fr': 'Autres textes de la page', 'en': 'Other texts on the page'}, 'champs': reste})
    return [s for s in sorties if s['champs']]


def lire_actualites(en, fr):
    def lignes(arbre):
        return {attributs(n).get('id'): n for n in tous(arbre, lambda n: n.balise == 'li' and 'data-actu-type' in attributs(n))}

    def langue(li):
        lien = trouver(li, lambda n: classe(n, 'actu__source'))
        return {
            'titre': net_affiche(texte(trouver(li, lambda n: classe(n, 'actu__titre')))),
            'texte': net_affiche(texte(trouver(li, lambda n: classe(n, 'actu__texte')))),
            'etiquette': net_affiche(texte(trouver(li, lambda n: classe(n, 'actu__type')))),
            'lienTexte': net_affiche(texte(lien)) if lien else ''}
    francais = lignes(fr)
    liste = []
    for ident, li in lignes(en).items():
        lien = trouver(li, lambda n: classe(n, 'actu__source'))
        o = {'id': ident, 'date': attributs(trouver(li, lambda n: n.balise == 'time')).get('datetime', ''), 'type': attributs(li)['data-actu-type'],
             'lien': attributs(lien).get('href', '') if lien else '', 'statut': 'publie', 'fr': langue(francais[ident]), 'en': langue(li)}
        if classe(li, 'actu--forte'):
            o['forte'] = True
        liste.append(o)
    return liste


def lire_postes(en, fr):
    def lignes(arbre):
        zone = trouver(arbre, lambda n: 'data-postes' in attributs(n))
        return [li for li in zone.enfants if not isinstance(li, str) and li.balise == 'li'] if zone else []

    def details(li):
        return attributs(trouver(li, lambda n: n.balise == 'details')).get('id')

    def langue(li):
        corps = trouver(li, lambda n: classe(n, 'car-poste__texte'))
        paragraphes = [net_affiche(texte(p)) for p in tous(corps, lambda n: n.balise == 'p' and not classe(n, 'car-poste__etiquette'))]
        paragraphes += [net_affiche(texte(x)) for x in tous(corps, lambda n: n.balise == 'li')]
        return {'titre': net_affiche(texte(trouver(li, lambda n: classe(n, 'poste__titre')))), 'texte': paragraphes[0] if paragraphes else '', 'missions': paragraphes[1:], **infos(li)}

    def infos(li):
        colonnes = [n for n in trouver(li, lambda n: classe(n, 'poste__infos')).enfants if not isinstance(n, str)]
        # tout le texte de la colonne, isolé ou non dans un span, sauf l'étiquette lue par les lecteurs d'écran
        valeurs = [net_affiche(''.join(e if isinstance(e, str) else texte(e) for e in c.enfants if isinstance(e, str) or not classe(e, 'visuellement-cache'))) for c in colonnes]
        lieu, debut = valeurs[2], ''
        if 'data-debut' in attributs(li):
            lieu, debut = '', valeurs[2]
        return {'contrat': valeurs[1], 'lieu': lieu, 'debut': debut}
    francais = {details(li): li for li in lignes(fr)}
    return [{'id': details(li), 'equipe': attributs(li).get('data-equipe', ''), 'statut': 'ouvert', 'fr': langue(francais[details(li)]), 'en': langue(li)} for li in lignes(en)]


REGLAGES = {
    'theme': 'clair',
    'themeBouton': True,
    'contact': {'email': 'contact@synboli.com', 'emploi': 'jobs@synboli.com', 'adresse': '10 Rue Joule', 'ville': '33700 Mérignac', 'pays': 'France',
                'linkedin': 'https://www.linkedin.com/company/synboli/'},
    'annonce': {'active': False, 'fr': {'texte': '', 'lienTexte': ''}, 'en': {'texte': '', 'lienTexte': ''}, 'lien': ''},
    'masquees': [],
}


def composer():
    pages = []
    actualites, postes = [], []
    for ident, groupe, nom_fr, nom_en in PAGES:
        en, fr = RACINE / f'{ident}.html', RACINE / 'fr' / f'{ident}.html'
        if not en.exists() or not fr.exists():
            continue
        a, f = racine_page(en), racine_page(fr)
        pages.append({'id': ident, 'groupe': groupe, 'chemin': en.name, 'titre': {'fr': nom_fr, 'en': nom_en},
                      'seo': {'fr': referencement(f), 'en': referencement(a)}, 'sections': champs_page(a, f)})
        if ident == 'news':
            actualites = lire_actualites(a, f)
        if ident == 'careers':
            postes = lire_postes(a, f)
    return {'pages': pages, 'actualites': actualites, 'postes': postes, 'reglages': REGLAGES}


def produire(ecrit=True):
    """Écrit contenu.json ; renvoie vrai s'il a changé"""
    neuf = json.dumps(composer(), ensure_ascii=False, indent=1) + '\n'
    if CONTENU.exists() and CONTENU.read_text(encoding='utf-8') == neuf:
        return False
    if ecrit:
        CONTENU.write_text(neuf, encoding='utf-8')
    return True


if __name__ == '__main__':
    choisies = [Path(a).name for a in sys.argv[1:] if a.endswith('.html')]
    for chemin in sorted(RACINE.glob('*.html')):
        if choisies and chemin.name not in choisies or chemin.name in SANS_ANNOTATION:
            continue
        p = Page(chemin.read_text(encoding='utf-8'), chemin.name, lire_registre())
        p.annoter()
        print(f'{chemin.name:20s} {len(p.textes):4d} textes  {len(p.images):3d} images')
        if choisies:
            for k, (n, _) in p.textes.items():
                print(f'    {k:5s} <{n.balise}>  {net(texte(n))[:110]}')
            for k, (n, _) in p.images.items():
                print(f'    {k:5s} {attributs(n).get("src")}')
