#!/usr/bin/env python3
"""Assemble les pages de la maquette

Deux choses sont écrites dans chaque page de maquette/ :

1. Les parties communes, tenues dans outils/fragments/

    <!-- tete -->  <!-- /tete -->      feuille de style, police, icône du site
    <!-- entete --> <!-- /entete -->   en tête, navigation, panneau des soins, menu mobile
    <!-- pied -->  <!-- /pied -->      pied de page et script

   On modifie le fragment, on relance le script, toutes les pages suivent
   Le lien de la page en cours reçoit aria-current="page"

2. Les tarifs, tenus dans assets/data/tarifs.json
   Un repère désigne l'endroit où la carte doit apparaître :

    <!-- carte univers="visage" -->
    <!-- /carte -->

    <!-- carte univers="visage" groupes="Soins Janssen Cosmetics|Soins Dermalogica" niveau="4" -->
    <!-- /carte -->

Un second repère écrit les cartes avec un crédit de soins (150 € payée 140 €, etc.) :

    <!-- cartes-credit -->
    <!-- /cartes-credit -->

Options du repère carte
    univers   identifiant de l'univers dans tarifs.json (obligatoire)
    groupes   noms de groupes à garder, séparés par une barre verticale (tous par défaut)
    lignes    noms de soins à garder, séparés par une barre verticale, pour un extrait de la carte
    niveau    niveau du titre de groupe, 3 par défaut
    titres    "non" pour ne pas écrire les titres de groupe

Tout ce qui se trouve entre les deux repères est remplacé à chaque passage :
on corrige un prix dans tarifs.json, on relance le script, toutes les pages suivent

    python3 outils/construire.py            met à jour toutes les pages de maquette/
    python3 outils/construire.py visage.html  met à jour seulement les pages nommées
    python3 outils/construire.py --verifier signale les pages qui ne sont pas à jour, sans rien écrire
    python3 outils/construire.py --prix     affiche le premier prix de chaque univers

Le script écrit aussi assets/data/catalogue.json, la liste à plat de tous les tarifs
que le rendez vous utilise pour la recherche et pour ses calculs
"""
import hashlib
import html
import json
import re
import sys
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent / 'maquette'
NBSP = ' '
DONNEES = json.loads((RACINE / 'assets/data/tarifs.json').read_text(encoding='utf-8'))
UNIVERS = {u['id']: u for u in DONNEES['univers']}


def euros(n):
    return f'{n:,}'.replace(',', NBSP) + NBSP + '€'


def duree(minutes):
    if not minutes:
        return ''
    h, m = divmod(minutes, 60)
    if not h:
        return f'{m}{NBSP}min'
    return f'{h}{NBSP}h' + (f'{NBSP}{m:02d}' if m else '')


def prix(t):
    plus = '+' + NBSP if t.get('supplement') else ''
    mode = t['mode']
    if mode == 'devis':
        return 'sur devis'
    if mode == 'offert':
        return 'offert'
    if mode == 'des':
        return 'à partir de ' + euros(t['prix'])
    if mode == 'plage':
        if t.get('supplement'):
            return f"{plus}{t['prix']} à {euros(t['max'])}"
        return f"de {t['prix']} à {euros(t['max'])}"
    return plus + euros(t['prix'])


def detail(t):
    morceaux = [t.get('libelle') or '', duree(t.get('duree'))]
    return ', '.join(m for m in morceaux if m)


def tarifs_affiches(ligne):
    """Un forfait au même prix pour elle et pour lui s'affiche sur une seule ligne"""
    ts = ligne['tarifs']
    if len(ts) == 2 and ts[0].get('libelle') == 'Pour elle' and ts[0]['prix'] == ts[1]['prix']:
        return [{'mode': 'fixe', 'prix': ts[0]['prix']}]
    return ts


def doublons(u):
    """Noms de soins portés par plusieurs lignes d'un même univers"""
    noms = {}
    for g in u['groupes']:
        for l in g['lignes']:
            noms[l['nom']] = noms.get(l['nom'], 0) + 1
    return noms


def nom_selection(g, l, noms):
    """Nom d'un soin hors de sa page : précédé de son groupe si le nom seul est ambigu"""
    nom = l['nom']
    if noms[l['nom']] > 1 and g['nom']:
        nom = f"{g['nom']}, {l['nom'][0].lower() + l['nom'][1:] if l['nom'].startswith('Séance') else l['nom']}"
    if l.get('code'):
        nom = f"Forfait {l['code']}, {l['nom'][0].lower() + l['nom'][1:]}"
    return nom


# Une image par soin, pour le rendez vous
# Pour chaque univers, la première règle qui correspond à « groupe | nom du soin » donne l'image
# Une règle peut donner plusieurs images : les soins voisins d'un même groupe les prennent tour à tour
# Les vignettes sont fabriquées par outils/vignettes.py à partir de ces noms
IMAGES = {
    'mains-et-pieds': [
        (r'4 mains', 'quatre-mains'),
        (r'^Beauté des pieds', ['pieds-rouge', 'pieds-chaise']),
        (r'Soin spa|japonaise|base réparatrice', 'mains-croisees'),
        (r'Design|Ombré|French|Extension|ongles longs|Remplissage', 'mains-longs'),
        (r'Dépose|Réparation|Renforcement', 'mains-nude'),
        (r'', ['mains-nude-2', 'univers-mains']),
    ],
    'regard': [
        (r'^Extensions de cils', ['univers-regard', 'regard-cils', 'regard-duo']),
        (r'Lash|Soin botox', 'regard-cils'),
        (r'cils (ou|et) des sourcils', 'regard-duo'),
        (r'Maquillage jour', 'maquillage-naturel'),
        (r'^Maquillage', 'maquillage-regard'),
        (r'', 'regard-brow'),
    ],
    'coiffure': [
        (r'Chignon|mariée', 'coiffure-boucles'),
        (r'Extensions de cheveux', 'coiffure-cuivre'),
        (r'Lissage', 'coiffure-noir'),
        (r'Botox', ['coiffure-lisse', 'coiffure-cuivre', 'coiffure-noir']),
        (r'\| Brushing$', 'coiffure-ondule'),
        (r'^Coupes et brushings|Coupe en supplément', 'coiffure-ciseaux'),
        (r'^Spa du cheveu', ['coiffure-soin', 'coiffure-brillance']),
        (r'Balayage|AirTouch', 'coiffure-meche'),
        (r'Patine', 'coiffure-brillance'),
        (r'Coloration entière', 'univers-coiffure'),
        (r'', 'coiffure-couleur'),
    ],
    'visage': [
        (r'Nettoyage du dos', 'corps-dos-nb'),
        (r'anti âge des mains', 'mains-croisees'),
        (r'Massage', 'visage-massage'),
        (r'Masque|collagène', 'visage-masque'),
        (r'[Pp]eeling|BioRePeel|PRX', 'visage-creme'),
        (r'Hydrafacial', 'visage-appareil'),
        (r'Oxygen', 'visage-eclat'),
        (r'[Rr]adiofréquence|microcourants', 'visage-voile'),
        (r'LED|Photo', 'visage-ombre'),
        (r'[Mm]icroneedling|Exosomes|Retinol|ampoules', 'visage-serum'),
        (r'comédons|Nettoyage', 'visage-nb'),
        (r'Tapis Rouge', 'univers-visage'),
        (r'', 'visage-eclat'),
    ],
    'corps-et-minceur': [
        (r'Cryolipolyse|^Lipo', 'corps-nb'),
        (r'CelluSLIM|pressothérapie à infrarouge|Drainage', 'corps-jambes'),
        (r'Massage minceur', 'corps-assise'),
        (r'EMS|Enveloppement', 'corps-allongee'),
        (r'dos', 'corps-dos-nb'),
        (r'Massage bien être', 'massage'),
        (r'', 'univers-corps'),
    ],
    # L'épilation montre la zone ; pour le visage, la matière : cire, sucre ou peau nue
    'epilation': [
        (r'Aisselles|[Bb]ras', 'epilation-bras'),
        (r'Demi jambes', 'corps-jambes'),
        (r'Cuisses', 'univers-corps'),
        (r'Jambes', 'univers-epilation'),
        (r'Maillot', 'corps-nb'),
        (r'Ventre|dos', 'corps-dos-nb'),
        (r'sucre', 'epilation-sucre'),
        (r'cire', 'epilation-cire'),
        (r'', 'visage-nb'),
    ],
    'homme': [
        (r'^Coiffure', 'homme-coupe'),
        (r'^Mains et pieds', 'univers-mains'),
        (r'Sourcils|Nez|Cou', 'homme-rasage'),
        (r'', 'univers-homme'),
    ],
    'forfaits': [
        (r'coupe|cheveux|brushing|coloration', 'coiffure-trio'),
        (r'lash|brow|cils', 'regard-duo'),
        (r'nettoyage|visage|Dermalogica|Hydrafacial', 'univers-visage'),
        (r'manucure|pieds', 'quatre-mains'),
        (r'massage|corps|minceur|drainage|épilation', 'univers-corps'),
        (r'', 'univers-forfaits'),
    ],
}
IMAGE_UNIVERS = {
    'mains-et-pieds': 'univers-mains', 'regard': 'univers-regard', 'coiffure': 'univers-coiffure', 'visage': 'univers-visage',
    'corps-et-minceur': 'univers-corps', 'epilation': 'univers-epilation', 'homme': 'univers-homme', 'forfaits': 'univers-forfaits',
}


def image_du_soin(u, g, l, rang):
    texte = f"{g['nom'] or u['nom']} | {l['nom']}"
    for regle, image in IMAGES[u['id']]:
        if re.search(regle, texte):
            return image if isinstance(image, str) else image[rang % len(image)]
    return IMAGE_UNIVERS[u['id']]


def catalogue():
    """Liste à plat de tous les tarifs, pour la recherche et les calculs du rendez vous
    Les clés sont celles des boutons d'ajout écrits dans les pages"""
    soins = []
    for u in DONNEES['univers']:
        noms = doublons(u)
        for gi, g in enumerate(u['groupes']):
            for li, l in enumerate(g['lignes']):
                for ti, t in enumerate(tarifs_affiches(l)):
                    s = {'c': f"{u['id']}/{gi}/{li}/{ti}", 'g': g['nom'] or u['nom'], 'n': nom_selection(g, l, noms), 'm': t['mode'], 'i': image_du_soin(u, g, l, li)}
                    if detail(t):
                        s['d'] = detail(t)
                    if t.get('prix') is not None:
                        s['p'] = t['prix']
                    if t.get('max') is not None:
                        s['x'] = t['max']
                    if t.get('duree'):
                        s['t'] = t['duree']
                    if t.get('supplement'):
                        s['s'] = 1
                    if g.get('options'):
                        s['o'] = 1
                    soins.append(s)
    return {
        'maj': DONNEES.get('maj', ''),
        'univers': [{'id': u['id'], 'nom': u['nom'], 'page': u['page'], 'i': IMAGE_UNIVERS[u['id']]} for u in DONNEES['univers']],
        'cartes': UNIVERS['forfaits'].get('cartes', []),
        'soins': soins,
    }


def rendre(univers_id, groupes=None, niveau=3, titres=True, retrait='      ', lignes=None):
    u = UNIVERS[univers_id]
    noms = doublons(u)
    e = html.escape
    out = [f'<div class="carte" data-univers="{univers_id}">']
    trouve = False
    for gi, g in enumerate(u['groupes']):
        if groupes and g['nom'] not in groupes:
            continue
        if lignes and not any(l['nom'] in lignes for l in g['lignes']):
            continue
        trouve = True
        out.append('  <div class="carte__groupe">')
        if titres and g['nom']:
            out.append(f'    <h{niveau} class="carte__titre">{e(g["nom"])}</h{niveau}>')
        out.append('    <ul class="carte__lignes">')
        for li, l in enumerate(g['lignes']):
            if lignes and l['nom'] not in lignes:
                continue
            ts = tarifs_affiches(l)
            classe = 'ligne ligne--variantes' if len(ts) > 1 else 'ligne'
            nom_choisi = nom_selection(g, l, noms)
            code = f'<span class="ligne__code">{e(l["code"])}</span> ' if l.get('code') else ''
            out.append(f'      <li class="{classe}">')
            out.append(f'        <span class="ligne__nom">{code}{e(l["nom"])}</span>')
            out.append('        <span class="ligne__tarifs">')
            for ti, t in enumerate(ts):
                d = detail(t)
                attrs = [f'data-cle="{univers_id}/{gi}/{li}/{ti}"', f'data-nom="{e(nom_choisi)}"', f'data-mode="{t["mode"]}"']
                if d:
                    attrs.append(f'data-detail="{e(d)}"')
                if t.get('prix') is not None:
                    attrs.append(f'data-prix="{t["prix"]}"')
                if t.get('max') is not None:
                    attrs.append(f'data-max="{t["max"]}"')
                if t.get('duree'):
                    attrs.append(f'data-duree="{t["duree"]}"')
                if t.get('supplement'):
                    attrs.append('data-supp="1"')
                libelle = e(f"Ajouter {nom_choisi}{' ' + d if d else ''} à ma sélection")
                det = f'<span class="tarif__detail">{e(d)}</span>' if d else ''
                out.append(f'          <span class="tarif">{det}<span class="tarif__prix">{e(prix(t))}</span>'
                           f'<button type="button" class="tarif__ajout" aria-pressed="false" aria-label="{libelle}" {" ".join(attrs)}></button></span>')
            out.append('        </span>')
            out.append('      </li>')
        out.append('    </ul>')
        for n in ([] if lignes else g.get('notes', [])):
            out.append(f'    <p class="carte__note">{e(n)}</p>')
        out.append('  </div>')
    if not trouve:
        raise SystemExit(f'Aucun groupe trouvé pour {univers_id} {groupes}')
    if not groupes and not lignes:
        for n in u.get('notes', []):
            out.append(f'  <p class="carte__note">{e(n)}</p>')
    out.append('</div>')
    return '\n'.join(retrait + ligne for ligne in out)


def rendre_credits(retrait='      '):
    """Les cartes avec un crédit de soins, vendues moins cher que leur valeur"""
    cartes = UNIVERS['forfaits'].get('cartes', [])
    out = ['<div class="carte" data-univers="forfaits">', '  <div class="carte__groupe">', '    <ul class="carte__lignes">']
    for carte in cartes:
        out.append('      <li class="ligne">')
        out.append(f'        <span class="ligne__nom">Carte créditée de {euros(carte["credit"])}</span>')
        out.append(f'        <span class="ligne__tarifs"><span class="tarif"><span class="tarif__detail">payée</span>'
                   f'<span class="tarif__prix">{euros(carte["prix"])}</span></span></span>')
        out.append('      </li>')
    out += ['    </ul>', '  </div>', '</div>']
    return '\n'.join(retrait + ligne for ligne in out)


CREDITS = re.compile(r'([ \t]*)<!-- cartes-credit -->.*?<!-- /cartes-credit -->', re.S)
REPERE = re.compile(r'([ \t]*)<!-- carte ([^>]*?)-->.*?<!-- /carte -->', re.S)
FRAGMENTS = Path(__file__).resolve().parent / 'fragments'
UNIVERS_PAGES = {u['page'] for u in DONNEES['univers']}


def commun(texte, page):
    """Écrit les parties communes et marque le lien de la page en cours"""
    for nom in ('tete', 'entete', 'pied'):
        fragment = (FRAGMENTS / f'{nom}.html').read_text(encoding='utf-8').rstrip()
        if nom != 'tete':
            fragment = re.sub(rf'<a ([^>]*?)href="{re.escape(page)}"', rf'<a \1href="{page}" aria-current="page"', fragment)
            if page in UNIVERS_PAGES:
                fragment = fragment.replace('data-panneau ', 'data-panneau data-courant ')
        repere = re.compile(rf'([ \t]*)<!-- {nom} -->.*?<!-- /{nom} -->', re.S)

        def remplace(m, fragment=fragment, nom=nom):
            retrait = m.group(1)
            corps = '\n'.join(retrait + l if l else l for l in fragment.split('\n'))
            return f'{retrait}<!-- {nom} -->\n{corps}\n{retrait}<!-- /{nom} -->'
        texte = repere.sub(remplace, texte)
    return texte


HORS_TEXTE = re.compile(r'(<script\b.*?</script>|<style\b.*?</style>|<!--.*?-->|<[^>]+>)', re.S)


def typographie(texte):
    """Pose les espaces insécables du français dans le texte des pages
    devant € ? ! ; : et dans les durées et les horaires, sans toucher aux balises"""
    def soigne(t):
        t = re.sub(r'[ \u00a0]+([€?!;])', NBSP + r'\1', t)
        t = re.sub(r'(?<=\w)[ \u00a0]+:(?=\s|$)', NBSP + ':', t)
        t = re.sub(r'(\d)[ \u00a0]+(h|min|m²|%|séances?|semaines?|zones?|ans|jours?|heures?)\b', r'\1' + NBSP + r'\2', t)
        t = re.sub(r'(\d' + NBSP + r'h)[ \u00a0]+(\d{2})\b', r'\1' + NBSP + r'\2', t)
        t = re.sub(r'(\d)[ \u00a0]+à[ \u00a0]+(\d)', r'\1' + NBSP + 'à' + NBSP + r'\2', t)
        t = re.sub(r'(\d{2})[ ](\d{2})(?=[ ]\d{2})', r'\1' + NBSP + r'\2', t)
        t = re.sub(r'(\d{2})[ ](\d{2})(?!\d)', r'\1' + NBSP + r'\2', t)
        return t.replace("'", '’')
    morceaux = HORS_TEXTE.split(texte)
    return ''.join(m if i % 2 else soigne(m) for i, m in enumerate(morceaux))


def traiter(texte):
    def remplace(m):
        retrait, options = m.group(1), dict(re.findall(r'([\w-]+)="([^"]*)"', m.group(2)))
        groupes = options['groupes'].split('|') if options.get('groupes') else None
        lignes = options['lignes'].split('|') if options.get('lignes') else None
        rendu = rendre(options['univers'], groupes, int(options.get('niveau', 3)), options.get('titres') != 'non', retrait, lignes)
        return f'{retrait}<!-- carte {m.group(2).strip()} -->\n{rendu}\n{retrait}<!-- /carte -->'
    texte = CREDITS.sub(lambda m: f'{m.group(1)}<!-- cartes-credit -->\n{rendre_credits(m.group(1))}\n{m.group(1)}<!-- /cartes-credit -->', texte)
    return REPERE.sub(remplace, texte)


FICHIER_VERSIONNE = re.compile(r'(href|src)="(assets/(?:css|js)/[^"?#]+\.(?:css|js))(?:\?v=[0-9a-f]+)?"')


def versionne(texte):
    """Ajoute à chaque feuille de style et à chaque script l'empreinte de son contenu"""
    def remplace(m):
        fichier = RACINE / m.group(2)
        if not fichier.exists():
            return m.group(0)
        empreinte = hashlib.sha1(fichier.read_bytes()).hexdigest()[:8]
        return f'{m.group(1)}="{m.group(2)}?v={empreinte}"'
    return FICHIER_VERSIONNE.sub(remplace, texte)


def premier_prix(univers_id):
    valeurs = [t['prix'] for g in UNIVERS[univers_id]['groupes'] if not g.get('options') for l in g['lignes'] for t in l['tarifs']
               if t.get('prix') and not t.get('supplement')]
    return min(valeurs)


if __name__ == '__main__':
    verifier = '--verifier' in sys.argv
    if '--prix' in sys.argv:
        for u in DONNEES['univers']:
            print(f"{u['id']:18s} à partir de {premier_prix(u['id'])} €")
        sys.exit()
    pas_a_jour = []
    fichier = RACINE / 'assets/data/catalogue.json'
    contenu = json.dumps(catalogue(), ensure_ascii=False, separators=(',', ':')) + '\n'
    if not fichier.exists() or fichier.read_text(encoding='utf-8') != contenu:
        pas_a_jour.append('catalogue.json')
        if not verifier:
            fichier.write_text(contenu, encoding='utf-8')
    choisies = [a for a in sys.argv[1:] if a.endswith('.html')]
    for page in sorted(RACINE.glob('*.html')):
        if choisies and page.name not in choisies:
            continue
        avant = page.read_text(encoding='utf-8')
        apres = versionne(typographie(traiter(commun(avant, page.name))))
        if apres != avant:
            pas_a_jour.append(page.name)
            if not verifier:
                page.write_text(apres, encoding='utf-8')
    if verifier:
        print('Pages à mettre à jour :', ', '.join(pas_a_jour) if pas_a_jour else 'aucune')
        sys.exit(1 if pas_a_jour else 0)
    print('Pages mises à jour :', ', '.join(pas_a_jour) if pas_a_jour else 'aucune, tout était à jour')
