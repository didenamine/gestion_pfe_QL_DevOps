#!/usr/bin/env bash
# DESTRUCTIF : supprime les conteneurs et les volumes de la pile locale « gestion-pfe ».
# Le staging (projet gestion-pfe-staging) n'est pas touché.
# Usage : bash infra/scripts/reset.sh
set -euo pipefail
cd "$(dirname "$0")/../.."

# Toujours cette pile, même si l'appelant a défini un autre projet ou un autre fichier Compose.
unset COMPOSE_PROJECT_NAME COMPOSE_FILE
# down n'utilise pas le secret, mais compose.yaml l'exige.
export JWT_SECRET="${JWT_SECRET:-non-utilise}"

cat <<'TXT'
Cette commande supprime définitivement :
  - toutes les données MongoDB de la pile locale (mongo_data, mongo_config) ;
  - tous les rapports téléversés (uploads_data).
Sauvegarde préalable de la base : bash infra/scripts/mongo-backup.sh
TXT
ANSWER=""
read -r -p "Taper OUI pour confirmer : " ANSWER || true
[ "$ANSWER" = "OUI" ] || { echo "Annulé : rien n'a été supprimé."; exit 1; }

docker compose -f compose.yaml -p gestion-pfe down -v --remove-orphans
echo "Pile locale supprimée. Pour la recréer : bash infra/scripts/bootstrap.sh"
