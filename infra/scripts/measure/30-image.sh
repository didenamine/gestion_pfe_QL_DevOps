#!/usr/bin/env bash
# Mesure IMAGE DOCKER : naïve (avant) et multi-stage (après) sur le code du worktree $1.
# Sorties dans $2/image/. Appelé par measure.sh, ou seul depuis la racine du dépôt.
# Le code vient de git archive : ni node_modules ni les autres fichiers non suivis ne comptent,
# et le worktree n'est pas modifié. Les deux Dockerfiles et .dockerignore sont ceux du dépôt courant,
# donc v0 (qui n'en avait pas) et v1 sont mesurées avec les mêmes paramètres.
set -euo pipefail
WT="$1"
OUT="$2/image"
REPO_ROOT="${REPO_ROOT:-$(cd "$(dirname "$0")/../../.." && pwd)}"
mkdir -p "$OUT"
CONTEXT="$(mktemp -d)"
trap 'rm -rf "$CONTEXT"' EXIT
git -C "$WT" archive HEAD | tar -x -C "$CONTEXT"
cp "$REPO_ROOT/.dockerignore" "$CONTEXT/.dockerignore"

# Images de base téléchargées avant le chronomètre : seul le build est mesuré.
grep -hoE '^FROM (--[^ ]+ )?node:[^ ]+' "$REPO_ROOT/Dockerfile" "$REPO_ROOT/infra/docker/Dockerfile.naive" \
  | awk '{print $NF}' | sort -u | while read -r base; do docker pull -q "$base" >/dev/null; done

# measure <Dockerfile> <tag> : affiche « octets secondes »
measure() {
  local start
  start="$(date +%s)"
  docker build --no-cache -f "$1" -t "$2" "$CONTEXT" > "$OUT/build_${2##*:}.log" 2>&1 || {
    tail -n 20 "$OUT/build_${2##*:}.log" >&2
    return 1
  }
  echo "$(docker image inspect -f '{{.Size}}' "$2") $(($(date +%s) - start))"
}

NAIVE="$(measure "$REPO_ROOT/infra/docker/Dockerfile.naive" gestion-pfe-measure:naive)"
MULTI="$(measure "$REPO_ROOT/Dockerfile" gestion-pfe-measure:multistage)"
RUNTIME_USER="$(docker run --rm gestion-pfe-measure:multistage id -un)"

# La taille annoncée dépend du stockage de Docker : ne comparer que des mesures au même « stockage ».
STORAGE="$(docker info -f '{{.Driver}}') $(docker info -f '{{.OSType}}/{{.Architecture}}')"

node -e '
const [naive, multi, user, storage, commit] = process.argv.slice(1);
const [nb, ns] = naive.split(" ").map(Number);
const [mb, ms] = multi.split(" ").map(Number);
const mo = (b) => Math.round(b / 1048576 * 10) / 10;
console.log(JSON.stringify({
  commit, naive_bytes: nb, naive_mb: mo(nb), naive_build_s: ns,
  multistage_bytes: mb, multistage_mb: mo(mb), multistage_build_s: ms,
  size_mb: mo(mb), utilisateur: user, stockage: storage,
}, null, 2));
' "$NAIVE" "$MULTI" "$RUNTIME_USER" "$STORAGE" "$(git -C "$WT" rev-parse HEAD)" | tee "$OUT/image.json"
