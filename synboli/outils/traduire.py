#!/usr/bin/env python3
"""Produit la version française de la maquette Synboli : maquette/fr/<page>.html et assets/data/challenge.fr.json

La version française n'est JAMAIS écrite à la main : elle est recalculée depuis les pages anglaises et le dictionnaire
On corrige donc le texte anglais dans maquette/<page>.html ou dans outils/fragments/, et le texte français dans
outils/traductions/ :

    commun.json          chaînes des parties communes, ou présentes sur plusieurs pages
    <page>.json          chaînes propres à une page (elles priment sur commun.json)
    donnees.json         chaînes de assets/data/challenge.json
    inchanges.json       noms propres, adresses et sigles qui restent tels quels (liste)

Ordre des opérations
    1. on modifie l'anglais (page ou fragment) et, si besoin, le dictionnaire
    2. python3 outils/construire.py      met à jour les pages anglaises, puis appelle ce script
    3. python3 outils/verifier.py        contrôle les deux langues

Clés du dictionnaire : le texte anglais d'un bloc entier, apostrophes droites et espaces simples, ses balises internes
numérotées dans l'ordre : « See the <1>privacy policy</1> », et <1/> pour une icône ou un retour à la ligne
La traduction place ces repères où le français le demande ; seul un retour à la ligne (br) peut être supprimé
Dans les titres (h1 à h6), les petits mots (de, la, une, et…) sont liés au mot suivant
Dans les traductions, écrire ' et des espaces simples : les apostrophes courbes et les espaces insécables
(avant : ; ? ! % €, dans les nombres et les durées) sont posées ici

    python3 outils/traduire.py                toutes les pages et les données, puis la liste des manques et des orphelines
    python3 outils/traduire.py index.html     seulement les pages nommées
    python3 outils/traduire.py --verifier     ne rien écrire, signaler ce qui manque ou n'est pas à jour
    python3 outils/traduire.py --manques      écrire en JSON, sur la sortie, les chaînes à traduire, prêtes à compléter
"""
import hashlib
import json
import re
import sys
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent / 'maquette'
SORTIE = RACINE / 'fr'
DICTIONNAIRES = Path(__file__).resolve().parent / 'traductions'
DONNEES = RACINE / 'assets' / 'data' / 'challenge.json'
DONNEES_FR = RACINE / 'assets' / 'data' / 'challenge.fr.json'
FEUILLE = 'assets/css/francais.css'
NBSP = '\u00a0'

JETONS = re.compile(r'<!--.*?-->|<(?:script|style)\b.*?</(?:script|style)>|<!doctype[^>]*>|</?[a-zA-Z](?:"[^"]*"|\'[^\']*\'|[^>"\'])*>', re.S | re.I)
VIDES = {'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr'}
BLOCS = {'address', 'article', 'aside', 'blockquote', 'button', 'dd', 'details', 'dialog', 'div', 'dl', 'dt', 'fieldset', 'figcaption',
         'figure', 'footer', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'input', 'legend', 'li', 'main', 'nav', 'ol', 'option', 'p',
         'section', 'select', 'summary', 'table', 'tbody', 'td', 'textarea', 'tfoot', 'th', 'thead', 'tr', 'ul', 'text'}
TITRES = {'h1', 'h2', 'h3', 'h4', 'h5', 'h6'}
LETTRE = re.compile(r'[^\W\d_]')
# attributs dont la valeur est affichée, lue par un lecteur d'écran ou recopiée dans un courriel
ATTRIBUTS = ('alt', 'title', 'aria-label', 'aria-description', 'aria-roledescription', 'placeholder', 'label', 'data-curseur', 'data-texte', 'data-nom', 'data-detail',
             'data-legende', 'data-libelle', 'data-modele', 'data-un', 'data-plusieurs', 'data-salutation', 'data-signature',
             'data-sujet', 'data-sujet-societe', 'data-date', 'data-titre',
             'data-reference', 'data-famille', 'data-familles', 'data-sans-famille')
METAS = re.compile(r'(?:name="(?:description|twitter:title|twitter:description)"|property="og:(?:title|description)")')
CLES_TECHNIQUES = {'id', 'cle', 'key', 'slug', 'href', 'url', 'icon', 'offer', 'also', 'type', 'ref', 'page', 'industries_ids'}


# ---------- Typographie française ----------

UNITES = r'(mois|semaines?|ans?|années?|jours?|heures?|minutes?|secondes?|kg|g|mg|mL|L|t|K|MPa|GPa|nm|µm|mm|cm|m|postes?|personnes|polymères|euros?|ml)'


def typographie(t):
    """Apostrophes courbes et espaces insécables, sur un texte sans balises ou avec les repères <1>"""
    t = t.replace("'", '’')
    t = re.sub(r'€(\d{1,3}(?:,\d{3})*)', lambda m: m.group(1).replace(',', ' ') + ' €', t)
    t = re.sub(r'[ \u00a0]+(?=[:;?!%€»])', NBSP, t)
    t = re.sub(r'(?<=«)[ \u00a0]+', NBSP, t)
    t = re.sub(r'(?<=\d)[ \u00a0](?=\d{3}(?!\d))', NBSP, t)
    t = re.sub(r'(?<=\d{3})[ \u00a0](?=\d{5}(?!\d))', NBSP, t)  # SIRET
    t = re.sub(r'(?<=\d)[ \u00a0]+à[ \u00a0]+(?=\d)', NBSP + 'à' + NBSP, t)
    t = re.sub(r'(?<=\d)[ \u00a0]+' + UNITES + r'(?![\w²³])', NBSP + r'\1', t)
    t = re.sub(r'(?<=\d)[ \u00a0]+(?=°C)', NBSP, t)
    t = re.sub(r'\b(Convergence|en|France|BIG|Slush)[ ](?=IA\b|20\d\d\b)', r'\1' + NBSP, t)
    return t


PETITS_MOTS = re.compile(r'(?<![\w’])(de|du|des|la|le|les|un|une|à|et|en|ou|au|aux|par|sur|sa|ses|qui|ne|se)[ ](?=\S)', re.I)


def lier(t):
    """Dans un titre, un petit mot reste avec le mot suivant : pas de « de » ni de « une » seul en fin de ligne"""
    return PETITS_MOTS.sub(r'\1' + NBSP, t)


def cle(t):
    """Forme de référence d'une chaîne anglaise : espaces simples, apostrophes droites"""
    return re.sub(r'\s+', ' ', t.replace('\u00a0', ' ').replace('&nbsp;', ' ').replace('’', "'")).strip()


# ---------- Dictionnaire ----------

class Dictionnaire:
    def __init__(self):
        self.tables, self.utilisees, self.manques = {}, set(), {}
        for f in sorted(DICTIONNAIRES.glob('*.json')):
            try:
                contenu = json.loads(f.read_text(encoding='utf-8'))
            except ValueError as e:
                sys.exit(f'{f.name} illisible : {e}')
            self.tables[f.stem] = {c: c for c in contenu} if isinstance(contenu, list) else contenu

    def chercher(self, texte, page, repli=None):
        """Traduit une chaîne ; à défaut la rend telle quelle et la signale"""
        k = cle(texte)
        if not LETTRE.search(re.sub(r'</?\d+/?>', '', k)):
            return repli if repli is not None else texte
        for nom in (page, 'commun', 'inchanges'):
            table = self.tables.get(nom, {})
            if table.get(k):
                self.utilisees.add((nom, k))
                return typographie(table[k])
        self.manques.setdefault(k, [])
        if page not in self.manques[k]:
            self.manques[k].append(page)
        return None

    def orphelines(self):
        return [(nom, k) for nom, table in self.tables.items() for k in table if (nom, k) not in self.utilisees]


# ---------- Lecture d'une page : un arbre qui garde la source de chaque balise ----------

class Noeud:
    def __init__(self, balise, ouvre='', ferme=''):
        self.balise, self.ouvre, self.ferme, self.enfants = balise, ouvre, ferme, []

    def a_du_texte(self):
        return any(LETTRE.search(e) if isinstance(e, str) else e.a_du_texte() for e in self.enfants)

    def descendants(self):
        for e in self.enfants:
            if isinstance(e, Noeud):
                yield e
                yield from e.descendants()


def enveloppe(n):
    """Span posé par annoter.py autour d'un texte voisin d'un pictogramme : invisible pour le dictionnaire"""
    return isinstance(n, Noeud) and n.balise == 'span' and re.fullmatch(r'<span data-iso(?: data-e(?:-copie)?="[^"]*")*>', n.ouvre) is not None


def lire(source, nom):
    racine = Noeud('#page')
    pile = [racine]
    fin = 0
    for m in JETONS.finditer(source):
        if m.start() > fin:
            pile[-1].enfants.append(source[fin:m.start()])
        fin = m.end()
        jeton = m.group(0)
        if jeton.startswith('</'):
            balise = re.match(r'</([\w-]+)', jeton).group(1).lower()
            if pile[-1].balise != balise:
                ligne = source.count('\n', 0, m.start()) + 1
                sys.exit(f'{nom} ligne {ligne} : </{balise}> ferme <{pile[-1].balise}>')
            pile.pop().ferme = jeton
        elif jeton.startswith('<!') or re.match(r'<(script|style)\b', jeton, re.I):
            pile[-1].enfants.append(Noeud('#brut', jeton))
        else:
            balise = re.match(r'<([\w-]+)', jeton).group(1).lower()
            n = Noeud(balise, jeton)
            pile[-1].enfants.append(n)
            if balise not in VIDES and not jeton.endswith('/>'):
                pile.append(n)
    if fin < len(source):
        pile[-1].enfants.append(source[fin:])
    if len(pile) > 1:
        sys.exit(f'{nom} : balise <{pile[-1].balise}> jamais fermée')
    return racine


# ---------- Traduction d'une page ----------

class Page:
    def __init__(self, nom, dictionnaire):
        self.fichier, self.nom, self.dico = nom, nom[:-5], dictionnaire

    def balise(self, source):
        """Balise ouvrante : chemins vers ../assets et attributs affichés"""
        if source.startswith('<!--') or re.match(r'<script(?![^>]*\bsrc=)', source, re.I):
            return source
        source = re.sub(r'(?<=[\s"\'(,])assets/', '../assets/', source)
        source = source.replace('assets/img/partage.jpg', 'assets/img/partage-fr.jpg')
        source = re.sub(r'(?<=href=")dashboard/', '../dashboard/', source)

        def attribut(m):
            fr = self.dico.chercher(m.group(3), self.nom, m.group(3))
            return m.group(0) if fr is None else f'{m.group(1)}{m.group(2)}="{fr.strip()}"'
        noms = '|'.join(ATTRIBUTS)
        source = re.sub(rf'(\s)({noms})="([^"]+)"', attribut, source)
        if source.startswith('<meta') and METAS.search(source):
            source = re.sub(r'(\s)(content)="([^"]+)"', attribut, source)
        return source

    def tel_quel(self, n):
        return n if isinstance(n, str) else self.rendre(n)

    def rendre(self, n):
        if n.balise == '#brut':
            return self.balise(n.ouvre)
        return self.balise(n.ouvre) + self.contenu(n) + n.ferme

    def contenu(self, n):
        direct = any(LETTRE.search(e) if isinstance(e, str) else enveloppe(e) and any(isinstance(x, str) and LETTRE.search(x) for x in e.enfants) for e in n.enfants)
        entier = (direct or (n.balise in TITRES and n.a_du_texte())) and not any(d.balise in BLOCS for d in n.descendants())
        if entier:
            return self.bloc(n)
        return ''.join(self.phrase(e) if isinstance(e, str) else self.rendre(e) for e in n.enfants)

    def phrase(self, t):
        """Texte isolé, sans balise interne"""
        if not LETTRE.search(t):
            return typographie(t)
        fr = self.dico.chercher(t, self.nom)
        if fr is None:
            return t
        return re.match(r'\s*', t).group(0) + fr + re.search(r'\s*$', t).group(0)

    def bloc(self, n):
        """Bloc avec ses balises internes : le français range les repères comme il veut"""
        reperes = {}

        def modele(noeud):
            morceaux = []
            for e in noeud.enfants:
                if isinstance(e, str):
                    morceaux.append(e)
                elif e.balise == '#brut':
                    continue
                elif enveloppe(e):
                    morceaux.append(modele(e))
                else:
                    num = len(reperes) + 1
                    reperes[num] = e
                    morceaux.append(f'<{num}>{modele(e)}</{num}>' if e.a_du_texte() else f'<{num}/>')
            return ''.join(morceaux)
        anglais = modele(n)
        fr = self.dico.chercher(anglais, self.nom)
        if fr is None:
            return ''.join(e if isinstance(e, str) else self.rendre(e) for e in n.enfants)
        presents = {int(x) for x in re.findall(r'<(\d+)/?>', fr)}
        perdus = [k for k in reperes if k not in presents and reperes[k].balise != 'br']
        inconnus = [k for k in presents if k not in reperes]
        if perdus or inconnus:
            sys.exit(f'{self.fichier} : repères {perdus or inconnus} perdus ou inconnus dans « {fr} »')

        def pose(m):
            ferme, num, seul = m.group(1), int(m.group(2)), m.group(3)
            e = reperes[num]
            if seul:
                return self.rendre(e)
            return e.ferme if ferme else self.balise(e.ouvre)
        if n.balise in TITRES:
            fr = lier(fr)
        if any(enveloppe(d) for d in n.descendants()):
            fr = self.envelopper(fr, n, reperes)
        fr = re.sub(r'<(/?)(\d+)(/?)>', pose, fr)
        brut = ''.join(e for e in n.enfants if isinstance(e, str)) if n.enfants else ''
        debut = re.match(r'\s*', n.enfants[0]).group(0) if isinstance(n.enfants[0], str) else ''
        fin = re.search(r'\s*$', n.enfants[-1]).group(0) if isinstance(n.enfants[-1], str) and brut.strip() else ''
        return debut + fr + fin

    def envelopper(self, fr, n, reperes):
        """Remet les spans d'isolement autour des suites de texte de la phrase française, dans le même ordre qu'en anglais"""
        def garnir(contenu, noeud):
            # morceaux du même niveau : textes, et repères avec leur contenu
            morceaux, i = [], 0
            for m in re.finditer(r'<(\d+)/>|<(\d+)>(.*?)</\2>', contenu, re.S):
                if m.start() > i:
                    morceaux.append((contenu[i:m.start()], None))
                i = m.end()
                num = int(m.group(1) or m.group(2))
                morceaux.append((m.group(0) if m.group(1) else f'<{num}>{garnir(m.group(3), reperes[num])}</{num}>', reperes[num]))
            if i < len(contenu):
                morceaux.append((contenu[i:], None))
            spans = [e for e in noeud.enfants if enveloppe(e)]
            if not spans:
                return ''.join(t for t, _ in morceaux)
            dedans = {id(x) for s in spans for x in s.enfants if isinstance(x, Noeud)}
            suites = []
            for t, repere in morceaux:
                interne = repere is None or id(repere) in dedans
                if suites and suites[-1][1] == interne:
                    suites[-1][0] += t
                else:
                    suites.append([t, interne])
            pleines = [s for s in suites if s[1] and LETTRE.search(re.sub(r'</?\d+/?>', '', s[0]))]
            if len(pleines) != len(spans):
                print(f'{self.fichier} : {len(spans)} textes modifiables en anglais, {len(pleines)} en français dans « {fr} »')
            for s, span in zip(pleines, spans):
                avant, coeur, apres = re.fullmatch(r'(\s*)(.*?)(\s*)', s[0], re.S).groups()
                s[0] = avant + span.ouvre + coeur + '</span>' + apres
            return ''.join(s[0] for s in suites)
        return garnir(fr, n)

    def traduire(self, source):
        source = re.sub(r'<html\b([^>]*)\blang="en"', r'<html\1lang="fr"', source)
        source = source.replace('content="en_GB"', 'content="fr_FR"')
        # sélecteur de langue : le français devient la langue courante
        source, n = re.subn(
            r'<span class="langues__courant" lang="en" aria-current="true">EN</span>(\s*)<a class="langues__lien" href="fr/([^"]+)"[^>]*>FR</a>',
            r'<a class="langues__lien" href="../\2" hreflang="en" lang="en" aria-label="English">EN</a>\1'
            r'<span class="langues__courant" lang="fr" aria-current="true">FR</span>', source)
        if n != 2:
            print(f'{self.fichier} : sélecteur de langue trouvé {n} fois au lieu de 2')
        # adresses des deux versions, réciproques
        source = re.sub(r'(<link rel="alternate" hreflang="(?:en|x-default)" href=")(?!\.\./)', r'\1../', source)
        source = re.sub(r'(<link rel="alternate" hreflang="fr" href=")fr/', r'\1', source)
        feuille = RACINE / FEUILLE
        if feuille.exists():
            empreinte = hashlib.sha1(feuille.read_bytes()).hexdigest()[:8]
            source = source.replace('</head>', f'<link rel="stylesheet" href="{FEUILLE}?v={empreinte}">\n</head>', 1)
        source = re.sub(r'(<!doctype html>\s*)', r'\1<!-- Page produite par outils/traduire.py : ne pas la modifier à la main -->\n', source, count=1, flags=re.I)
        racine = lire(source, self.fichier)
        return ''.join(self.tel_quel(e) for e in racine.enfants)


def traduire_donnees(valeur, dico, nom_cle=''):
    if isinstance(valeur, dict):
        return {k: traduire_donnees(v, dico, k) for k, v in valeur.items()}
    if isinstance(valeur, list):
        # les listes d'identifiants (industries, must…) ne portent que des mots minuscules sans espace
        return [traduire_donnees(v, dico, nom_cle + '[]') for v in valeur]
    if not isinstance(valeur, str) or not LETTRE.search(valeur):
        return valeur
    # une même clé (offer, also) porte tantôt un identifiant, tantôt un libellé affiché : la forme de la valeur tranche
    if nom_cle in CLES_TECHNIQUES and re.fullmatch(r'[a-z0-9_]+(?:\.html)?', valeur):
        return valeur
    if nom_cle.endswith('[]') and re.fullmatch(r'[a-z0-9_]+', valeur):
        return valeur
    fr = dico.chercher(valeur, 'donnees')
    return valeur if fr is None else fr


def ecrire(chemin, contenu, ecrit):
    if chemin.exists() and chemin.read_text(encoding='utf-8') == contenu:
        return False
    if ecrit:
        chemin.parent.mkdir(parents=True, exist_ok=True)
        chemin.write_text(contenu, encoding='utf-8')
    return True


def executer(choisies=(), ecrit=True, bavard=True):
    """Traduit et renvoie (fichiers changés, manques, orphelines)"""
    dico = Dictionnaire()
    changes = []
    pages = sorted(RACINE.glob('*.html'))
    for page in pages:
        # toutes les pages sont lues, pour connaître les traductions qui ne servent plus ; seules les pages choisies sont écrites
        fr = Page(page.name, dico).traduire(page.read_text(encoding='utf-8'))
        if not choisies or page.name in choisies:
            if ecrire(SORTIE / page.name, fr, ecrit):
                changes.append('fr/' + page.name)
    donnees = traduire_donnees(json.loads(DONNEES.read_text(encoding='utf-8')), dico)
    if ecrire(DONNEES_FR, json.dumps(donnees, ensure_ascii=False, indent=2) + '\n', ecrit):
        changes.append('assets/data/' + DONNEES_FR.name)
    if SORTIE.exists():
        for vieille in SORTIE.glob('*.html'):
            if not (RACINE / vieille.name).exists():
                print(f'fr/{vieille.name} : la page anglaise a disparu, page à supprimer')
    return changes, dico.manques, dico.orphelines()


if __name__ == '__main__':
    options = [a for a in sys.argv[1:] if a.startswith('--')]
    choisies = [Path(a).name for a in sys.argv[1:] if a.endswith('.html')]
    changes, manques, orphelines = executer(choisies, ecrit=not options)
    if '--manques' in options:
        rangees = {}
        for k, pages in manques.items():
            rangees.setdefault(pages[0] if len(pages) == 1 else 'commun', {})[k] = ''
        print(json.dumps(rangees, ensure_ascii=False, indent=1))
        sys.exit(0)
    if '--verifier' in options:
        print('Version française à régénérer :', ', '.join(changes) if changes else 'aucune page')
    else:
        print('Version française écrite :', ', '.join(changes) if changes else 'aucun changement, tout était à jour')
    print(f'Chaînes sans traduction : {len(manques)}')
    for k, pages in manques.items():
        print(f'    {", ".join(pages)} : « {k} »')
    print(f'Traductions orphelines : {len(orphelines)}')
    for nom, k in orphelines:
        print(f'    {nom}.json : « {k} »')
    sys.exit(1 if manques or orphelines or ('--verifier' in options and changes) else 0)
