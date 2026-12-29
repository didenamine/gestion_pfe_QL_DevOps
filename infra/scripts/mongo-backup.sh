#!/usr/bin/env bash
# Sauvegarde compressée de MongoDB (mongodump). La pile doit être démarrée.
# Usage : bash infra/scripts/mongo-backup.sh [fichier_sortie]
#
# Restauration (remplace les collections présentes dans la sauvegarde) :
#   docker compose exec -T mongo mongorestore --archive --gzip --drop < backups/<fichier>.archive.gz
set -euo pipefail
cd "$(dirname "$0")/../.."

OUT="${1:-backups/mongo-$(date +%Y%m%d-%H%M%S).archive.gz}"
[ ! -e "$OUT" ] || { echo "ERREUR : $OUT existe déjà." >&2; exit 1; }
mkdir -p "$(dirname "$OUT")"

# Écriture dans un fichier temporaire : une sauvegarde interrompue ne passe pas pour valide.
TMP="$OUT.partiel"
trap 'rm -f "$TMP"' EXIT
(umask 077; docker compose exec -T mongo mongodump --quiet --archive --gzip > "$TMP")

# Relit toute l'archive sans rien écrire dans la base.
docker compose exec -T mongo mongorestore --quiet --archive --gzip --dryRun < "$TMP"
[ -s "$TMP" ] || { echo "ERREUR : sauvegarde vide." >&2; exit 1; }

mv "$TMP" "$OUT"
echo "Sauvegarde vérifiée : $OUT ($(wc -c < "$OUT" | tr -d ' ') octets)"
