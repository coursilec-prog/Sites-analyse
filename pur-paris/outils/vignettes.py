#!/usr/bin/env python3
"""Fabrique les vignettes du rendez vous

Chaque soin du catalogue porte le nom d'une photo (champ « i », voir IMAGES dans construire.py)
Ce script recadre ces photos au format 4:5 et les écrit dans maquette/assets/img/vignettes/
À relancer quand une photo change ou quand une règle d'image désigne une nouvelle photo

    python3 outils/vignettes.py
"""
import json
import pathlib

from PIL import Image

RACINE = pathlib.Path(__file__).resolve().parent.parent / 'maquette'
SOURCE = RACINE / 'assets' / 'img'
SORTIE = SOURCE / 'vignettes'
LARGEUR, HAUTEUR = 200, 250

# Point d'intérêt de chaque photo, en fraction de la largeur puis de la hauteur
# Sans indication, le cadrage se fait au centre, un peu au dessus du milieu
FOYERS = {
    'coiffure-ondule': (0.78, 0.4),
    'coiffure-boucles': (0.5, 0.35),
    'coiffure-ciseaux': (0.5, 0.4),
    'homme-coupe': (0.5, 0.3),
    'univers-homme': (0.5, 0.3),
    'maquillage-naturel': (0.5, 0.35),
    'maquillage-regard': (0.5, 0.35),
}


def recadre(image, foyer):
    largeur, hauteur = image.size
    cible = LARGEUR / HAUTEUR
    if largeur / hauteur > cible:
        l = round(hauteur * cible)
        x = min(max(round(largeur * foyer[0] - l / 2), 0), largeur - l)
        boite = (x, 0, x + l, hauteur)
    else:
        h = round(largeur / cible)
        y = min(max(round(hauteur * foyer[1] - h / 2), 0), hauteur - h)
        boite = (0, y, largeur, y + h)
    return image.crop(boite).resize((LARGEUR, HAUTEUR), Image.LANCZOS)


def noms():
    catalogue = json.loads((RACINE / 'assets' / 'data' / 'catalogue.json').read_text(encoding='utf-8'))
    return sorted({s['i'] for s in catalogue['soins']} | {u['i'] for u in catalogue['univers']})


if __name__ == '__main__':
    SORTIE.mkdir(exist_ok=True)
    voulues = noms()
    for nom in voulues:
        image = Image.open(SOURCE / f'{nom}.webp').convert('RGB')
        recadre(image, FOYERS.get(nom, (0.5, 0.42))).save(SORTIE / f'{nom}.webp', 'WEBP', quality=80, method=6)
    for ancienne in SORTIE.glob('*.webp'):
        if ancienne.stem not in voulues:
            ancienne.unlink()
    poids = sum(f.stat().st_size for f in SORTIE.glob('*.webp'))
    print(f'{len(voulues)} vignettes, {round(poids / 1024)} Ko')
