#!/usr/bin/env bash
# Déploie le commit courant sur le staging LOCAL (Docker Compose, port 3001).
# En cas d'échec du démarrage ou du test de fumée, l'image précédente est remise.
# Usage : scripts/deploy.sh        Code de sortie : 0 succès, 1 échec.
set -u
cd "$(dirname "$0")/.." || exit 1

export API_PORT="${API_PORT:-3001}"
export ENV_FILE="${ENV_FILE:-.env.staging}"
# Staging : à désigner explicitement, sinon Compose choisit compose.yaml (pile locale).
export COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.yml}"
LOG="${DEPLOY_LOG:-deploiements/staging.csv}"
URL="http://localhost:$API_PORT"
START_ISO="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
START_S="$(date +%s)"
COMMIT="$(git rev-parse --short HEAD)"
[ -z "$(git status --porcelain)" ] || COMMIT="$COMMIT-dirty"

record() { # record <resultat> <detail>
  mkdir -p "$(dirname "$LOG")"
  [ -s "$LOG" ] || echo "date_utc,commit,duree_s,resultat,detail" > "$LOG"
  echo "$START_ISO,$COMMIT,$(($(date +%s) - START_S)),$1,$2" >> "$LOG"
}

start() { # start <tag> : démarre l'image et lance le test de fumée
  IMAGE_TAG="$1" docker compose up -d --no-build --wait --wait-timeout 60 \
    && scripts/smoke_test.sh "$URL"
}

if [ ! -f "$ENV_FILE" ]; then
  echo "Création de $ENV_FILE avec un secret JWT aléatoire"
  (umask 077; sed "s/^JWT_SECRET=.*/JWT_SECRET=$(openssl rand -hex 32)/" .env.example > "$ENV_FILE")
fi

CONTAINER="$(docker compose ps -q api 2>/dev/null)"
PREVIOUS=""
[ -z "$CONTAINER" ] || PREVIOUS="$(docker inspect -f '{{.Config.Image}}' "$CONTAINER" | sed 's/.*://')"

echo "== Déploiement de $COMMIT (version précédente : ${PREVIOUS:-aucune})"
if ! IMAGE_TAG="$COMMIT" docker compose build -q api; then
  record echec "construction ; version en place inchangee"
  exit 1
fi

if start "$COMMIT"; then
  record succes "test de fumee reussi"
  echo "== Succès : $COMMIT sur $URL"
  exit 0
fi

if [ -z "$PREVIOUS" ]; then
  docker compose stop api
  record echec "aucune version precedente ; API arretee"
elif start "$PREVIOUS"; then
  record echec "retour a $PREVIOUS reussi"
  echo "== Échec : retour à $PREVIOUS"
else
  record echec "retour a $PREVIOUS en echec"
  echo "== Échec, et le retour à $PREVIOUS a aussi échoué"
fi
exit 1
