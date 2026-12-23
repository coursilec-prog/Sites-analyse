#!/usr/bin/env python3
"""Liste les images d'origine du site pour la médiathèque du tableau de bord

    python3 outils/images.py

Lit maquette/assets/img/{presse,photos,partenaires}, reprend les textes alternatifs des pages françaises et anglaises,
et écrit maquette/dashboard/donnees/images-site.json : une entrée par image, ses tailles, ses dimensions, son poids
À relancer quand une image est ajoutée dans ces dossiers
"""
import json
import re
from pathlib import Path

from PIL import Image

RACINE = Path(__file__).resolve().parent.parent / 'maquette'
GROUPES = [('presse', 'labo'), ('photos', 'application'), ('partenaires', 'partenaire')]
TAILLE = re.compile(r'-(640|800|1200|1440|1600|2400)$')

# nom lisible, et texte alternatif des images que les pages n'emploient pas encore
NOMS = {
    'equipe': 'Équipe en extérieur', 'equipe-serre': 'Équipe, cadrage serré', 'labo-flacon-blanc': 'Erlenmeyer, liquide blanc',
    'labo-flacon-bleu': 'Erlenmeyer, lumière bleue', 'labo-flacon-violet': 'Erlenmeyer, lumière violette', 'labo-paillasse': 'Chimiste à la paillasse',
    'labo-tubes': 'Tubes à essai verts', 'portrait-fondateur': 'Portrait en veste Synboli', 'avion-furtif': 'Avion en vol', 'batterie-chassis': 'Châssis et batterie',
    'batterie-vehicule': 'Batterie de véhicule', 'bloc-beton': 'Bloc de béton', 'circuit-flexible': 'Module souple', 'comprimes': 'Comprimés',
    'creme-solaire': 'Spray solaire', 'creme-visage': 'Crème pour le visage', 'fibre-carbone': 'Fibre de carbone', 'film-composite-vert': 'Film composite vert',
    'habitacle-voiture': 'Habitacle de voiture', 'hall-industriel': 'Hall industriel', 'isolants': 'Isolants', 'laboratoire-chimistes': 'Deux chimistes sous sorbonne',
    'laboratoire-equipe': 'Trois chimistes au travail', 'laque-cheveux': 'Laque pour cheveux', 'led': 'Rangée de diodes', 'mastic': 'Cordon de mastic', 'micelles': 'Micelles et vésicules',
    'modelisation-ecran': 'Modélisation à l’écran', 'mousse-poreuse': 'Mousse poreuse', 'nanoparticule': 'Nanoparticule', 'patch-transdermique': 'Patch transdermique',
    'peinture-auto': 'Peinture automobile', 'rouge-a-levres': 'Rouge à lèvres', 'smartphone': 'Téléphone', 'soldat-protection': 'Bouclier de protection',
    'aquitaine-science-transfert': 'Aquitaine Science Transfert', 'bordeaux-technowest': 'Bordeaux Technowest', 'cnrs': 'CNRS', 'france-2030': 'France 2030',
    'region-nouvelle-aquitaine': 'Région Nouvelle Aquitaine', 'universite-bordeaux': 'Université de Bordeaux',
}
ALTS = {
    'avion-furtif': ('Avion à aile volante en vol au dessus d’un désert', 'Flying wing aircraft over a desert'),
    'batterie-chassis': ('Châssis de véhicule électrique avec ses modules de batterie', 'Electric vehicle chassis with its battery modules'),
    'batterie-vehicule': ('Châssis de véhicule électrique, modules de batterie et circuit de refroidissement visibles', 'Electric vehicle chassis with its battery modules and cooling circuit exposed'),
    'fibre-carbone': ('Couches de fibre de carbone tressée, vues de près', 'Layers of woven carbon fibre seen up close'),
    'laboratoire-chimistes': ('Deux chimistes en blouse devant un montage de verrerie', 'Two chemists in lab coats in front of a glassware setup'),
    'laboratoire-equipe': ('Trois chimistes en blouse autour d’un écran et de verrerie', 'Three chemists in lab coats around a screen and glassware'),
    'led': ('Rangée de diodes bleues allumées sur une carte électronique', 'Row of lit blue diodes on a circuit board'),
    'modelisation-ecran': ('Un homme regarde des structures moléculaires sur deux écrans', 'A man looking at molecular structures on two screens'),
    'peinture-auto': ('Pot de peinture automobile bleue et sa goutte laquée', 'Can of blue car paint next to a glossy drop'),
    'soldat-protection': ('Personne de dos tenant un bouclier de protection au coucher du soleil', 'Person seen from behind holding a protective shield at sunset'),
    'portrait-fondateur': ('Portrait d’un homme souriant en veste Synboli, en extérieur', 'Portrait of a smiling man in a Synboli jacket, outdoors'),
    'habitacle-voiture': ('Habitacle de voiture au tableau de bord éclairé en bleu', 'Car interior with a dashboard lit in blue'),
    'smartphone': ('Téléphone allumé, posé sur une surface claire', 'Phone switched on, lying on a light surface'),
}


def alternatifs():
    """Texte alternatif le plus long trouvé dans les pages, par image et par langue"""
    trouve = {}
    for langue, dossier in (('en', RACINE), ('fr', RACINE / 'fr')):
        for page in sorted(dossier.glob('*.html')):
            for balise in re.findall(r'<img\b[^>]*>', page.read_text(encoding='utf-8'), re.S):
                src, alt = re.search(r'src="([^"]+)"', balise), re.search(r'alt="([^"]*)"', balise)
                if not src or not alt or not alt.group(1):
                    continue
                nom = TAILLE.sub('', Path(src.group(1)).stem)
                actuel = trouve.setdefault(nom, {}).get(langue, '')
                if len(alt.group(1)) > len(actuel):
                    trouve[nom][langue] = alt.group(1)
    return trouve


if __name__ == '__main__':
    alts, sortie = alternatifs(), []
    for dossier, groupe in GROUPES:
        series = {}
        for f in sorted((RACINE / 'assets/img' / dossier).glob('*.webp')):
            series.setdefault(TAILLE.sub('', f.stem), []).append(f)
        for nom, fichiers in series.items():
            tailles = []
            for f in fichiers:
                with Image.open(f) as im:
                    tailles.append((im.width, im.height, f))
            tailles.sort(key=lambda t: t[0])
            principale = next((t for t in tailles if t[0] >= 1200), tailles[-1])
            chemins = [{'src': t[2].relative_to(RACINE).as_posix(), 'l': t[0], 'h': t[1]} for t in tailles]
            fr, en = ALTS.get(nom, (alts.get(nom, {}).get('fr', ''), alts.get(nom, {}).get('en', '')))
            if nom not in NOMS:
                print('Nom à ajouter :', nom)
            sortie.append({'nom': NOMS.get(nom, nom), 'groupe': groupe, 'src': principale[2].relative_to(RACINE).as_posix(), 'l': principale[0], 'h': principale[1],
                           'taille': principale[2].stat().st_size, 'vignette': chemins[0]['src'], 'tailles': chemins, 'alt': {'fr': fr, 'en': en}})
            if not fr or not en:
                print('Texte alternatif à écrire :', nom)
    cible = RACINE / 'dashboard/donnees/images-site.json'
    cible.parent.mkdir(parents=True, exist_ok=True)
    cible.write_text(json.dumps(sortie, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
    print(len(sortie), 'images écrites dans', cible.relative_to(RACINE.parent))
