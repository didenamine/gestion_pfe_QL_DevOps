#!/usr/bin/env bash
# Mesure SonarQube (ISO/IEC 5055 : fiabilité, sécurité, maintenabilité) sur $1. Sorties dans $2/sonar/.
# Appelé par measure.sh. Échoue si l'analyse échoue, pour que echecs.txt le signale.
set -euo pipefail
WT="$1"
OUT="$2/sonar"
mkdir -p "$OUT"
# Mêmes paramètres pour tous les commits mesurés, y compris v0 qui n'a pas ce fichier.
cp "$REPO_ROOT/sonar-project.properties" "$WT/sonar-project.properties"
bash "$REPO_ROOT/infra/scripts/prepare-coverage.sh" "$WT"
bash "$REPO_ROOT/infra/scripts/sonar-run.sh" "$WT" "$OUT/sonar-metrics.json" 2>&1 | tee "$OUT/sonar_run.log"
docker compose -f "$REPO_ROOT/compose.measure.yaml" --profile analyse config --images | sort > "$OUT/images.txt"
