#!/usr/bin/env bash
# Déploie sur le staging (Docker Compose, port 3001) : poste local ou runner du pipeline.
# Sans IMAGE_REF : construit et déploie le commit courant.
# Avec IMAGE_REF (ex. ghcr.io/didenamine/gestion_pfe_ql_devops:sha-abc1234) : déploie cette image publiée,
# sans la reconstruire. Sert aussi au retour arrière manuel vers une version donnée.
# En cas d'échec du démarrage ou du test de fumée, l'image précédente est remise.
# Usage : [IMAGE_REF=...] scripts/deploy.sh        Code de sortie : 0 succès, 1 échec.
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
TARGET="${IMAGE_REF:-gestion-pfe-api:$COMMIT}"
VERSION="${TARGET##*:}"

record() { # record <resultat> <detail>
  mkdir -p "$(dirname "$LOG")"
  [ -s "$LOG" ] || echo "date_utc,commit,duree_s,resultat,detail" > "$LOG"
  echo "$START_ISO,$VERSION,$(($(date +%s) - START_S)),$1,$2" >> "$LOG"
}

start() { # start <image> : démarre l'image et lance le test de fumée
  IMAGE_REF="$1" docker compose up -d --no-build --wait --wait-timeout 60 \
    && scripts/smoke_test.sh "$URL"
}

if [ ! -f "$ENV_FILE" ]; then
  echo "Création de $ENV_FILE avec un secret JWT aléatoire"
  (umask 077; sed "s/^JWT_SECRET=.*/JWT_SECRET=$(openssl rand -hex 32)/" .env.example > "$ENV_FILE")
fi

CONTAINER="$(docker compose ps -q api 2>/dev/null)"
PREVIOUS=""
[ -z "$CONTAINER" ] || PREVIOUS="$(docker inspect -f '{{.Config.Image}}' "$CONTAINER")"

echo "== Déploiement de $TARGET (version précédente : ${PREVIOUS:-aucune})"
if [ -n "${IMAGE_REF:-}" ]; then
  # Image publiée : téléchargée, ou déjà présente sur la machine.
  if ! docker pull -q "$TARGET" && ! docker image inspect "$TARGET" >/dev/null 2>&1; then
    record echec "image introuvable ; version en place inchangee"
    exit 1
  fi
elif ! IMAGE_REF="$TARGET" docker compose build -q api; then
  record echec "construction ; version en place inchangee"
  exit 1
fi

if start "$TARGET"; then
  record succes "test de fumee reussi"
  echo "== Succès : $TARGET sur $URL"
  exit 0
fi

if [ -z "$PREVIOUS" ]; then
  docker compose stop api
  record echec "aucune version precedente ; API arretee"
elif start "$PREVIOUS"; then
  record echec "retour a ${PREVIOUS##*:} reussi"
  echo "== Échec : retour à $PREVIOUS"
else
  record echec "retour a ${PREVIOUS##*:} en echec"
  echo "== Échec, et le retour à $PREVIOUS a aussi échoué"
fi
exit 1
