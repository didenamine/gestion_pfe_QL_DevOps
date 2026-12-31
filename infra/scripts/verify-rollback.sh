#!/usr/bin/env bash
# Prouve le retour arrière du staging : déploie une image volontairement défectueuse, que deploy.sh doit
# refuser, puis vérifie que la version précédente est de nouveau en service.
# L'image défectueuse passe le healthcheck : seul le test de fumée peut la détecter.
# Prérequis : un déploiement réussi (scripts/deploy.sh). Usage : infra/scripts/verify-rollback.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
export COMPOSE_FILE="${COMPOSE_FILE:-docker-compose.yml}" ENV_FILE="${ENV_FILE:-.env.staging}"
BROKEN="gestion-pfe-api:defectueuse"

in_service() { docker inspect -f '{{.Config.Image}}' "$(docker compose ps -q api)"; }

BEFORE="$(in_service)" || { echo "Aucun staging en service : lancer d'abord scripts/deploy.sh" >&2; exit 2; }

docker build -q -t "$BROKEN" - <<EOF
FROM $BEFORE
CMD ["node", "-e", "require('node:http').createServer((q, r) => r.end('{}')).listen(3000)"]
EOF

if IMAGE_REF="$BROKEN" scripts/deploy.sh; then
  echo "ÉCHEC : l'image défectueuse a été acceptée." >&2
  exit 1
fi

AFTER="$(in_service)"
[ "$AFTER" = "$BEFORE" ] || { echo "ÉCHEC : $AFTER en service au lieu de $BEFORE." >&2; exit 1; }
scripts/smoke_test.sh "http://localhost:${API_PORT:-3001}"
echo "Retour arrière vérifié : $BEFORE est de nouveau en service."
