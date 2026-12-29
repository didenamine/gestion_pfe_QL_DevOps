#!/usr/bin/env bash
# Rend relatifs les chemins des rapports lcov : le scanner voit le projet dans /usr/src,
# où les chemins absolus de l'hôte n'existent pas. Fonctionne avec sed GNU et BSD (macOS).
# Usage : bash infra/scripts/prepare-coverage.sh [racine-du-projet]
set -euo pipefail
ROOT="$(cd "${1:-.}" && pwd)"
REAL="$(cd "$ROOT" && pwd -P)" # macOS : /var est un lien vers /private/var
for f in "$ROOT"/coverage/*/lcov.info; do
  [ -f "$f" ] || continue
  sed -e "s#^SF:${REAL}/#SF:#" -e "s#^SF:${ROOT}/#SF:#" "$f" > "$f.tmp"
  mv "$f.tmp" "$f"
  echo "chemins relatifs : $f"
done
