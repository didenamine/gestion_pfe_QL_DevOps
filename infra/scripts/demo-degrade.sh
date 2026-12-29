#!/usr/bin/env bash
# Démonstration du Quality Gate : crée (ou retire) du code VOLONTAIREMENT non testé pour faire chuter
# la couverture sous le seuil QG-01. Le fichier créé ne doit JAMAIS être fusionné dans develop ou main.
# Usage, sur une branche demo/* : bash infra/scripts/demo-degrade.sh on|off [nombre_de_lignes]
set -euo pipefail
cd "$(dirname "$0")/../.."
FILE="src/shared/utils/degradation.js"
LINES="${2:-1500}"

case "${1:-}" in
  on)
    [[ "$LINES" =~ ^[1-9][0-9]*$ ]] || { echo "Nombre de lignes invalide : $LINES" >&2; exit 2; }
    BRANCH="$(git branch --show-current)"
    [[ "$BRANCH" == demo/* ]] || { echo "Refus : se placer sur une branche demo/* (actuelle : ${BRANCH:-aucune})" >&2; exit 2; }
    {
      echo "// DÉGRADATION VOLONTAIRE (démonstration du Quality Gate). Ne jamais fusionner."
      echo "export function degrade(x) {"
      for ((i = 0; i < LINES; i += 1)); do echo "  if (x === $i) { return $((i * 2)); }"; done
      echo "  return x;"
      echo "}"
    } > "$FILE"
    echo "Créé : $FILE ($LINES lignes non testées)" ;;
  off)
    rm -f "$FILE"
    echo "Retiré : $FILE" ;;
  *)
    echo "Usage : demo-degrade.sh on|off [nombre_de_lignes]" >&2
    exit 2 ;;
esac
