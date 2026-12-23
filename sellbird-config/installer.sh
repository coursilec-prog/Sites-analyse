#!/usr/bin/env bash
# Installe Sellbird avec la configuration « installateurs de pergolas & vérandas ».
# Usage (Mac ou Linux) : bash installer.sh [dossier]     → par défaut ~/sellbird
set -euo pipefail

CIBLE="${1:-$HOME/sellbird}"
ICI="$(cd "$(dirname "$0")" && pwd)"

# Python 3.11+ (sur Mac, python3 système = 3.9 : installer python@3.13 avec Homebrew)
PY=""
for p in python3.13 python3.12 python3.11 python3; do
  if command -v "$p" >/dev/null 2>&1 && "$p" -c 'import sys; sys.exit(0 if sys.version_info >= (3, 11) else 1)'; then
    PY="$p"; break
  fi
done
if [ -z "$PY" ]; then
  echo "✗ Python 3.11 ou plus est nécessaire. Sur Mac : brew install python@3.13"; exit 1
fi

if ! command -v claude >/dev/null 2>&1; then
  echo "✗ Claude Code n'est pas installé. Installe-le (https://code.claude.com), puis lance : claude login"; exit 1
fi

if [ -d "$CIBLE/.git" ]; then
  echo "→ Sellbird déjà présent dans $CIBLE : mise à jour"
  git -C "$CIBLE" pull --ff-only
else
  echo "→ Téléchargement de Sellbird dans $CIBLE"
  git clone https://github.com/ethanplusai/sellbird.git "$CIBLE"
fi

cd "$CIBLE"
[ -d .venv ] || "$PY" -m venv .venv
# shellcheck disable=SC1091
source .venv/bin/activate
pip install -q --upgrade pip
pip install -q -e .
[ -n "${SELLBIRD_SKIP_BROWSER:-}" ] || python -m playwright install chromium >/dev/null 2>&1 || true

# Configuration : ne jamais écraser un fichier que tu as déjà modifié
if [ -f sellbird.local.yaml ]; then
  echo "→ sellbird.local.yaml existe déjà : conservé (nouvelle version copiée en sellbird.local.yaml.nouveau)"
  cp "$ICI/sellbird.local.yaml" sellbird.local.yaml.nouveau
else
  cp "$ICI/sellbird.local.yaml" sellbird.local.yaml
fi
for f in "$ICI"/skills/*.md; do
  cp "$f" "skills/$(basename "$f")"
done
[ -f .env ] || cp .env.example .env

echo
echo "✓ Sellbird est installé dans $CIBLE"
echo
echo "Il reste à faire (voir INSTALLATION.md) :"
echo "  1. Compléter les champs « À REMPLIR » de $CIBLE/sellbird.local.yaml"
echo "  2. Mettre tes clés dans $CIBLE/.env (Gmail, Reoon, DataForSEO)"
echo "  3. cd $CIBLE && source .venv/bin/activate && sellbird gmail auth"
echo "  4. sellbird signals --confirm free && sellbird discover --provider dataforseo_maps --estimate"
echo "  5. sellbird dashboard   puis   sellbird run"
