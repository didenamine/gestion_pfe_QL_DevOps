#!/usr/bin/env bash
# Lance un SonarQube éphémère, analyse un répertoire, exporte les mesures, puis détruit tout.
# Usage : bash infra/scripts/sonar-run.sh <répertoire-source> <sortie.json>
# Prérequis : Docker, curl, openssl, node. Port occupé : SONAR_PORT=9010 bash infra/scripts/sonar-run.sh ...
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
SRC="$(cd "${1:-.}" && pwd -P)"
OUT="${2:-reports/sonar-metrics.json}"
mkdir -p "$(dirname "$OUT")"
OUT="$(cd "$(dirname "$OUT")" && pwd)/$(basename "$OUT")"
export SONAR_PORT="${SONAR_PORT:-9000}"
HOST="http://localhost:$SONAR_PORT"
COMPOSE=(docker compose -f "$ROOT/compose.measure.yaml")

[ -f "$SRC/sonar-project.properties" ] || { echo "sonar-project.properties absent de $SRC" >&2; exit 2; }
KEY="$(sed -n 's/^sonar\.projectKey=//p' "$SRC/sonar-project.properties")"
# Sans node_modules, SonarQube ne connaît pas les types des bibliothèques et ne voit plus les promesses
# non gérées (S9383) : sur v0-baseline il annonce 3 bugs au lieu de 23. On installe donc les dépendances.
if [ -f "$SRC/package-lock.json" ] && [ ! -d "$SRC/node_modules" ]; then
  echo "[0/5] Installation des dépendances (types nécessaires à l'analyse)"
  (cd "$SRC" && npm ci --ignore-scripts --no-audit --no-fund)
fi
rm -f "$OUT" # une ancienne mesure ne doit pas passer pour la nouvelle

# Ne détruit que le projet Compose gestion-pfe-measure.
cleanup() { "${COMPOSE[@]}" --profile analyse down -v >/dev/null 2>&1 || true; }
trap cleanup EXIT
cleanup

echo "[1/5] Démarrage de SonarQube sur le port $SONAR_PORT"
"${COMPOSE[@]}" up -d sonarqube
for i in $(seq 1 300); do
  if curl -fsS "$HOST/api/system/status" 2>/dev/null | grep -q '"status":"UP"'; then break; fi
  if [ "$i" = 300 ]; then
    "${COMPOSE[@]}" logs --tail 40 sonarqube >&2
    echo "SonarQube n'est pas démarré après 15 min" >&2
    exit 1
  fi
  sleep 3
done

echo "[2/5] Jeton d'analyse éphémère"
ADMIN_PW="$(openssl rand -hex 12)Aa1!"
curl -fsS -u admin:admin -X POST "$HOST/api/users/change_password" \
  -d login=admin -d previousPassword=admin --data-urlencode "password=$ADMIN_PW" >/dev/null
SONAR_TOKEN="$(curl -fsS -u "admin:$ADMIN_PW" -X POST "$HOST/api/user_tokens/generate" -d name=analyse \
  | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s).token))')"
export SONAR_TOKEN

echo "[3/5] Analyse de $SRC"
ANALYSE_SRC="$SRC" "${COMPOSE[@]}" run --rm -T analyse

echo "[4/5] Récupération des mesures"
node "$ROOT/infra/scripts/sonar-metrics.mjs" "$HOST" "$KEY" "$OUT"

echo "[5/5] Nettoyage"
