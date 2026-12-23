#!/usr/bin/env python3
"""Aperçu local de la maquette Synboli

    python3 outils/serveur.py          puis ouvrir http://localhost:8790
    python3 outils/serveur.py 8000     pour choisir le port

Les pages inconnues reçoivent 404.html, comme sur le lien de démonstration, et fr/404.html sous fr/
"""
import http.server
import sys
from pathlib import Path

RACINE = Path(__file__).resolve().parent.parent / 'maquette'


class Serveur(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      '.webp': 'image/webp', '.woff2': 'font/woff2', '.mjs': 'text/javascript',
                      '.js': 'text/javascript', '.json': 'application/json', '.mp4': 'video/mp4', '.svg': 'image/svg+xml'}

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(RACINE), **kwargs)

    def send_error(self, code, message=None, explain=None):
        if code == 404 and (RACINE / '404.html').exists():
            francaise = RACINE / 'fr' / '404.html'
            page = francaise if self.path.startswith('/fr/') and francaise.exists() else RACINE / '404.html'
            corps = page.read_bytes()
            self.send_response(404)
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Content-Length', str(len(corps)))
            self.end_headers()
            self.wfile.write(corps)
            return
        super().send_error(code, message, explain)

    def log_message(self, *args):
        pass


if __name__ == '__main__':
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8790
    http.server.ThreadingHTTPServer.allow_reuse_address = True
    print(f'Maquette Synboli sur http://localhost:{port}')
    http.server.ThreadingHTTPServer(('127.0.0.1', port), Serveur).serve_forever()
