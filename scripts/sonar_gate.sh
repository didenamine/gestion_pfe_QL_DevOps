#!/usr/bin/env bash
# Analyse SonarQube locale, bloquante : échoue si le Quality Gate n'est pas atteint.
# SonarQube tourne sur le poste local, hors de portée des runners GitHub.
# Usage : SONAR_TOKEN dans l'environnement, puis scripts/sonar_gate.sh [version]
set -eu
cd "$(dirname "$0")/.."
: "${SONAR_TOKEN:?variable SONAR_TOKEN absente}"
export SONAR_TOKEN

docker run --rm \
  -e SONAR_HOST_URL="${SONAR_HOST_URL:-http://host.docker.internal:9000}" \
  -e SONAR_TOKEN \
  -v "$PWD:/usr/src" \
  sonarsource/sonar-scanner-cli@sha256:8bb84373f00346f9a579adb7ccb2999f8cd050ab7167fa9ae08a16069de03c84 \
  -Dsonar.projectKey=gestion_pfe \
  -Dsonar.projectVersion="${1:-$(git rev-parse --short HEAD)}" \
  -Dsonar.sources=src,server.js \
  -Dsonar.tests=tests \
  -Dsonar.exclusions='node_modules/**' \
  -Dsonar.scm.disabled=true \
  -Dsonar.qualitygate.wait=true \
  -Dsonar.qualitygate.timeout=300
