#!/usr/bin/env bash
# Rejoue TOUTES les mesures sur un commit ou un tag, dans une copie isolée (git worktree).
# Usage : bash infra/scripts/measure.sh <git-ref> <label>    ex. : measure.sh v0-baseline v0
# Écrit dans docs/mesures/<label>/devops/, sans toucher aux mesures historiques voisines.
# Code de sortie : 0 si toutes les mesures ont abouti, 1 sinon (voir echecs.txt).
set -euo pipefail
REF="${1:?référence Git (ex. v0-baseline)}"
LABEL="${2:?label (ex. v0 ou v1)}"
[[ "$LABEL" =~ ^[A-Za-z0-9._-]+$ && "$LABEL" != .* ]] || { echo "Label invalide : $LABEL" >&2; exit 2; }
REPO_ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$REPO_ROOT"
COMMIT="$(git rev-parse --verify --quiet "${REF}^{commit}")" || { echo "Référence introuvable : $REF" >&2; exit 2; }

OUT="$REPO_ROOT/docs/mesures/$LABEL/devops"
TMP="$(mktemp -d)"
WT="$TMP/wt"
trap 'git worktree remove --force "$WT" >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT
git worktree add --detach "$WT" "$COMMIT" >/dev/null
mkdir -p "$OUT"

{
  echo "ref=$REF"
  echo "commit=$COMMIT"
  echo "outillage=$(git rev-parse HEAD)$([ -z "$(git status --porcelain -- infra compose.measure.yaml sonar-project.properties)" ] || echo ' (modifié)')"
  echo "date_mesure=$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  echo "node=$(node -v)"
  echo "docker=$(docker --version)"
} > "$OUT/contexte_mesure.txt"
: > "$OUT/echecs.txt"

export REPO_ROOT MEASURE_LABEL="$LABEL" MEASURE_REF="$REF"
for script in "$REPO_ROOT"/infra/scripts/measure/[0-9][0-9]-*.sh; do
  echo "=== $(basename "$script")"
  bash "$script" "$WT" "$OUT" || echo "ÉCHEC : $(basename "$script")" | tee -a "$OUT/echecs.txt"
done

echo "Mesures écrites dans $OUT"
if [ -s "$OUT/echecs.txt" ]; then
  echo "Au moins une mesure a échoué : voir $OUT/echecs.txt" >&2
  exit 1
fi
