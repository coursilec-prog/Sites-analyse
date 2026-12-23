#!/usr/bin/env python3
"""Aperçu local de la maquette, avec la police Geometria

    python3 outils/serveur.py          puis ouvrir http://localhost:8000
    python3 outils/serveur.py 8770     pour choisir le port

Geometria est la police du site actuel de PUR : c'est une police sous licence commerciale,
ses fichiers ne sont donc pas dans ce dépôt. Ce serveur les relaie depuis pur-paris.com,
comme le fait le lien de démonstration sur Vercel. Sans relais, la maquette s'affiche en Montserrat
"""
import http.server
import os
import sys
import urllib.request
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent / 'maquette'
PREFIXE = '/assets/fonts/geometria/'
SOURCE = 'https://pur-paris.com/wp-content/themes/pur-paris-new/css/fonts/Geometria/'
memoire = {}


class Relais(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(RACINE), **kwargs)

    def do_GET(self):
        chemin = self.path.split('?')[0]
        if chemin.startswith(PREFIXE):
            nom = os.path.basename(chemin)
            if not nom.endswith('.woff') or '/' in nom:
                return self.send_error(404)
            if nom not in memoire:
                try:
                    requete = urllib.request.Request(SOURCE + nom, headers={'User-Agent': 'Mozilla/5.0'})
                    memoire[nom] = urllib.request.urlopen(requete, timeout=20).read()
                except Exception:
                    return self.send_error(404)
            self.send_response(200)
            self.send_header('Content-Type', 'font/woff')
            self.send_header('Content-Length', str(len(memoire[nom])))
            self.send_header('Cache-Control', 'max-age=86400')
            self.end_headers()
            self.wfile.write(memoire[nom])
            return
        return super().do_GET()

    def log_message(self, *args):
        pass


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    http.server.ThreadingHTTPServer.allow_reuse_address = True
    print(f'Maquette PUR sur http://localhost:{port}')
    http.server.ThreadingHTTPServer(('127.0.0.1', port), Relais).serve_forever()
