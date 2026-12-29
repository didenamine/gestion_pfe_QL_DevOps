#!/usr/bin/env bash
# Reconstruit l'environnement local : vérifie Docker, crée .env, construit et démarre la pile.
# Un .env existant n'est jamais modifié.
# Usage : bash infra/scripts/bootstrap.sh [--no-start]
set -euo pipefail
cd "$(dirname "$0")/../.."

die() { echo "ERREUR : $*" >&2; exit 1; }

START=1
case "${1:-}" in
  "") ;;
  --no-start) START=0 ;;
  *) die "option inconnue : $1 (seule option : --no-start)" ;;
esac

command -v docker >/dev/null || die "Docker est requis : https://docs.docker.com/get-started/get-docker/"
docker compose version >/dev/null 2>&1 || die "Docker Compose v2 est requis."
[ -f .env.example ] || die ".env.example est introuvable."

if [ -f .env ]; then
  echo ".env existe déjà : conservé tel quel."
  ! grep -q '^JWT_SECRET=a-remplacer' .env || die "JWT_SECRET vaut encore « a-remplacer » dans .env : y mettre le résultat de openssl rand -hex 32."
else
  command -v openssl >/dev/null || die "openssl est requis pour générer JWT_SECRET."
  SECRET="$(openssl rand -hex 32)"
  (umask 077; sed "s/^JWT_SECRET=.*/JWT_SECRET=$SECRET/" .env.example > .env)
  echo ".env créé avec un JWT_SECRET aléatoire (ignoré par Git)."
fi

docker compose config -q
[ "$START" -eq 1 ] || exit 0

docker info >/dev/null 2>&1 || die "Le moteur Docker ne répond pas : démarrer Docker Desktop ou le service docker."
docker compose up -d --build --wait --wait-timeout 180 || {
  docker compose ps -a
  die "la pile n'est pas saine : voir docker compose logs"
}

URL="http://$(docker compose port app 3000)"
echo "Pile démarrée :"
echo "  Santé   : $URL/health"
echo "  Swagger : $URL/docs/"
