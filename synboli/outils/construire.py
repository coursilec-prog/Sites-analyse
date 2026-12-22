#!/usr/bin/env python3
"""Assemble les pages anglaises de la maquette Synboli, puis relance la traduction française

Les parties communes sont tenues dans outils/fragments/ et recopiées dans chaque page de maquette/ :

    <!-- tete -->    <!-- /tete -->      icône, polices préchargées, feuille de style commune, adresses des deux langues
    <!-- entete -->  <!-- /entete -->    en tête, navigation, panneaux Offers et Applications, sélecteur de langue, menu mobile
    <!-- pied -->    <!-- /pied -->      appel final, pied de page, pictogrammes et script commun

On modifie le fragment, on relance le script, toutes les pages suivent
Le lien de la page en cours reçoit aria-current="page" ; le bouton Offers est marqué sur les deux pages d'offre,
le bouton Applications sur les six pages d'application, et le lien « FR » du sélecteur de langue mène à fr/<même page>

Le script pose aussi les apostrophes typographiques, les espaces insécables entre un nombre et son unité
(2 to 3 months, 6 to 9 months), et ajoute à chaque feuille de style et à chaque script l'empreinte
de son contenu (?v=...) pour que le navigateur reprenne toujours la dernière version
Il appelle enfin annoter.py : clés data-e et data-ei des textes et images modifiables, puis assets/data/contenu.json,
l'amorce du tableau de bord, une fois la version française à jour

    python3 outils/construire.py              met à jour toutes les pages de maquette/
    python3 outils/construire.py index.html   met à jour seulement les pages nommées
    python3 outils/construire.py --verifier   signale les pages qui ne sont pas à jour, sans rien écrire

Ordre : construire.py travaille sur l'anglais (maquette/*.html), puis appelle traduire.py, qui recalcule toute la version
française (maquette/fr/*.html et assets/data/challenge.fr.json) à partir des pages anglaises à jour et du dictionnaire
outils/traductions/*.json ; verifier.py se lance en dernier. Ne rien modifier à la main dans maquette/fr/
"""
import fcntl
import hashlib
import re
import sys
from pathlib import Path

import annoter
import traduire

RACINE = Path(__file__).resolve().parent.parent / 'maquette'
FRAGMENTS = Path(__file__).resolve().parent / 'fragments'
NBSP = '\u00a0'
PAGES_OFFRES = {'discover.html', 'perform.html'}
PAGES_APPLICATIONS = {'energy.html', 'water.html', 'agriculture.html', 'construction.html', 'pharma.html', 'cosmetics.html'}


def commun(texte, page):
    """Écrit les parties communes et marque le lien de la page en cours"""
    for nom in ('tete', 'entete', 'pied'):
        chemin = FRAGMENTS / f'{nom}.html'
        if not chemin.exists():
            continue
        fragment = chemin.read_text(encoding='utf-8').rstrip()
        fragment = fragment.replace('{page}', page)
        if nom != 'tete':
            fragment = re.sub(rf'<a ([^>]*?)href="{re.escape(page)}"', rf'<a \1href="{page}" aria-current="page"', fragment)
            if page in PAGES_OFFRES:
                fragment = fragment.replace('data-mega="offres" ', 'data-mega="offres" data-courant ')
            if page in PAGES_APPLICATIONS:
                fragment = fragment.replace('data-mega="applications" ', 'data-mega="applications" data-courant ')
        repere = re.compile(rf'([ \t]*)<!-- {nom} -->.*?<!-- /{nom} -->', re.S)

        def remplace(m, fragment=fragment, nom=nom):
            retrait = m.group(1)
            corps = '\n'.join(retrait + l if l else l for l in fragment.split('\n'))
            return f'{retrait}<!-- {nom} -->\n{corps}\n{retrait}<!-- /{nom} -->'
        texte = repere.sub(remplace, texte)
    return texte


HORS_TEXTE = re.compile(r'(<script\b.*?</script>|<style\b.*?</style>|<!--.*?-->|<[^>]+>)', re.S)
UNITES = r'(months?|weeks?|years?|days?|hours?|minutes?|kg|g|mg|t|°C|K|MPa|GPa|nm|µm|mm|cm|m)'


def typographie(texte):
    """Apostrophes typographiques et espaces insécables anglaises, sans toucher aux balises"""
    def soigne(t):
        t = re.sub(r'(\d)[ \u00a0]+to[ \u00a0]+(\d)', r'\1' + NBSP + 'to' + NBSP + r'\2', t)
        t = re.sub(r'(\d)[ \u00a0]+' + UNITES + r'(?![\w²³])', r'\1' + NBSP + r'\2', t)
        t = re.sub(r'\b(No)[ ](\d)', r'\1' + NBSP + r'\2', t)
        return t.replace("'", '’')
    morceaux = HORS_TEXTE.split(texte)
    return ''.join(m if i % 2 else soigne(m) for i, m in enumerate(morceaux))


FICHIER_VERSIONNE = re.compile(r'(href|src|data-edition-js|data-edition-css|data-pages-js)="(assets/(?:css|js)/[^"?#]+\.(?:css|js))(?:\?v=[0-9a-f]+)?"')


def versionne(texte):
    """Ajoute à chaque feuille de style et à chaque script l'empreinte de son contenu"""
    def remplace(m):
        fichier = RACINE / m.group(2)
        if not fichier.exists():
            return m.group(0)
        empreinte = hashlib.sha1(fichier.read_bytes()).hexdigest()[:8]
        return f'{m.group(1)}="{m.group(2)}?v={empreinte}"'
    return FICHIER_VERSIONNE.sub(remplace, texte)


if __name__ == '__main__':
    verifier = '--verifier' in sys.argv
    # Une seule construction à la fois : la suivante attend que la précédente ait tout écrit
    verrou = open(Path(__file__).resolve(), 'rb')
    fcntl.flock(verrou, fcntl.LOCK_EX)
    choisies = [a for a in sys.argv[1:] if a.endswith('.html')]
    pas_a_jour = []
    cles = annoter.lire_registre()
    for page in sorted(RACINE.glob('*.html')):
        if choisies and page.name not in choisies:
            continue
        # Plusieurs personnes peuvent travailler sur la même page : si elle change pendant le calcul, on recommence
        for _ in range(5):
            marque = page.stat().st_mtime_ns
            avant = page.read_text(encoding='utf-8')
            apres = versionne(typographie(annoter.annoter(commun(avant, page.name), page.name, cles)))
            if apres == avant or verifier or page.stat().st_mtime_ns == marque:
                break
        if apres != avant:
            pas_a_jour.append(page.name)
            if not verifier:
                page.write_text(apres, encoding='utf-8')
    if verifier:
        if not choisies and annoter.produire(ecrit=False):
            pas_a_jour.append('assets/data/contenu.json')
        print('Pages à mettre à jour :', ', '.join(pas_a_jour) if pas_a_jour else 'aucune')
        sys.exit(1 if pas_a_jour else 0)
    print('Pages mises à jour :', ', '.join(pas_a_jour) if pas_a_jour else 'aucune, tout était à jour')

    annoter.ecrire_registre(cles)
    changes, manques, orphelines = traduire.executer()
    print('Version française :', ', '.join(changes) if changes else 'aucun changement')
    print('Amorce du tableau de bord :', 'assets/data/contenu.json mis à jour' if annoter.produire() else 'aucun changement')
    if manques or orphelines:
        print(f'{len(manques)} chaînes sans traduction, {len(orphelines)} traductions orphelines : détail avec python3 outils/traduire.py')
        sys.exit(1)
