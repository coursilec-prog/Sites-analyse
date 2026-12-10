#!/usr/bin/env python3
"""Assemble les pages de la maquette GCM

Les parties communes sont tenues dans outils/fragments/ et recopiées dans chaque page de maquette/ :

    <!-- tete -->    <!-- /tete -->      icône, polices préchargées, feuille de style commune
    <!-- entete -->  <!-- /entete -->    en tête, navigation, panneau des métiers, menu mobile
    <!-- pied -->    <!-- /pied -->      appel à projet, pied de page, pictogrammes et script commun

On modifie le fragment, on relance le script, toutes les pages suivent
Le lien de la page en cours reçoit aria-current="page", et le bouton Métiers est marqué
sur les pages des trois sociétés

Le script pose aussi les espaces insécables du français (devant € ? ! ; : et entre un nombre et son unité)
et ajoute à chaque feuille de style et à chaque script l'empreinte de son contenu (?v=...)
pour que le navigateur reprenne toujours la dernière version

    python3 outils/construire.py              met à jour toutes les pages de maquette/
    python3 outils/construire.py index.html   met à jour seulement les pages nommées
    python3 outils/construire.py --verifier   signale les pages qui ne sont pas à jour, sans rien écrire
"""
import hashlib
import re
import sys
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent / 'maquette'
FRAGMENTS = Path(__file__).resolve().parent / 'fragments'
NBSP = ' '
PAGES_METIERS = {'travaux-publics.html', 'demolition.html', 'environnement.html'}


def commun(texte, page):
    """Écrit les parties communes et marque le lien de la page en cours"""
    for nom in ('tete', 'entete', 'pied'):
        fragment = (FRAGMENTS / f'{nom}.html').read_text(encoding='utf-8').rstrip()
        if nom != 'tete':
            fragment = re.sub(rf'<a ([^>]*?)href="{re.escape(page)}"', rf'<a \1href="{page}" aria-current="page"', fragment)
            if page in PAGES_METIERS:
                fragment = fragment.replace('data-mega ', 'data-mega data-courant ')
        repere = re.compile(rf'([ \t]*)<!-- {nom} -->.*?<!-- /{nom} -->', re.S)

        def remplace(m, fragment=fragment, nom=nom):
            retrait = m.group(1)
            corps = '\n'.join(retrait + l if l else l for l in fragment.split('\n'))
            return f'{retrait}<!-- {nom} -->\n{corps}\n{retrait}<!-- /{nom} -->'
        texte = repere.sub(remplace, texte)
    return texte


HORS_TEXTE = re.compile(r'(<script\b.*?</script>|<style\b.*?</style>|<!--.*?-->|<[^>]+>)', re.S)
UNITES = r'(h|min|km|m|m²|m³|ml|cm|mm|t|kg|%|ans|an|jours?|semaines?|mois|heures?|minutes?|tonnes?|collaborateurs|sociétés|engins|camions|rotations|€)'


def typographie(texte):
    """Pose les espaces insécables du français dans le texte des pages, sans toucher aux balises"""
    def soigne(t):
        t = re.sub(r'[  ]+([€?!;%])', NBSP + r'\1', t)
        t = re.sub(r'(?<=\w)[  ]+:(?=\s|$)', NBSP + ':', t)
        t = re.sub(r'(\d)[  ]+' + UNITES + r'(?![\w²³])', r'\1' + NBSP + r'\2', t)
        t = re.sub(r'(\d' + NBSP + r'h)[  ]+(\d{2})\b', r'\1' + NBSP + r'\2', t)
        t = re.sub(r'(\d)[  ]+à[  ]+(\d)', r'\1' + NBSP + 'à' + NBSP + r'\2', t)
        t = re.sub(r'(?<!\d)(\d{1,3})[  ](\d{3})(?!\d)', r'\1' + NBSP + r'\2', t)
        t = re.sub(r'\b(0\d)[ ](\d{2})[ ](\d{2})[ ](\d{2})[ ](\d{2})\b', NBSP.join([r'\1', r'\2', r'\3', r'\4', r'\5']), t)
        t = re.sub(r'\b(n°|N°)[ ]', r'\1' + NBSP, t)
        return t.replace("'", '’')
    morceaux = HORS_TEXTE.split(texte)
    return ''.join(m if i % 2 else soigne(m) for i, m in enumerate(morceaux))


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


if __name__ == '__main__':
    verifier = '--verifier' in sys.argv
    choisies = [a for a in sys.argv[1:] if a.endswith('.html')]
    pas_a_jour = []
    for page in sorted(RACINE.glob('*.html')):
        if choisies and page.name not in choisies:
            continue
        avant = page.read_text(encoding='utf-8')
        apres = versionne(typographie(commun(avant, page.name)))
        if apres != avant:
            pas_a_jour.append(page.name)
            if not verifier:
                page.write_text(apres, encoding='utf-8')
    if verifier:
        print('Pages à mettre à jour :', ', '.join(pas_a_jour) if pas_a_jour else 'aucune')
        sys.exit(1 if pas_a_jour else 0)
    print('Pages mises à jour :', ', '.join(pas_a_jour) if pas_a_jour else 'aucune, tout était à jour')
