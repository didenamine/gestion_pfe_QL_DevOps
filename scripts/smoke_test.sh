#!/usr/bin/env bash
# F-09 : test de fumée après déploiement. Code de sortie différent de 0 en cas d'échec.
# Usage : scripts/smoke_test.sh [url_api]
# SMOKE_VERSION (facultatif) : version que /health doit annoncer, pour ne pas tester l'ancienne.
set -u
BASE="${1:-http://localhost:3001}"
WAIT_S="${SMOKE_WAIT_S:-30}"
BODY="$(mktemp)"
trap 'rm -f "$BODY"' EXIT
SANTE='"db":"up"'
[ -n "${SMOKE_VERSION:-}" ] && SANTE="$SANTE.*\"version\":\"$SMOKE_VERSION\""
passed=0
total=0

# check <libellé> <code attendu> <texte attendu dans la réponse> <options curl...>
check() {
  local label="$1" expected="$2" pattern="$3" code
  shift 3
  total=$((total + 1))
  code="$(curl -s -m 10 -o "$BODY" -w '%{http_code}' "$@")"
  if [ "$code" = "$expected" ] && grep -q "$pattern" "$BODY"; then
    passed=$((passed + 1))
    echo "OK    | $label | HTTP $code"
  else
    echo "ECHEC | $label | attendu $expected, obtenu $code | $(head -c 200 "$BODY")"
  fi
}

# L'API peut répondre 503 pendant que la base démarre, ou servir encore l'ancienne version
for _ in $(seq 1 "$WAIT_S"); do
  curl -sf -m 2 "$BASE/health" | grep -q "$SANTE" && break
  sleep 1
done

check "/health, base connectée" 200 "$SANTE" "$BASE/health"
check "connexion avec des identifiants incorrects" 401 'Invalid email or password' \
  -X POST "$BASE/api/auth/login" -H 'content-type: application/json' \
  -d '{"email":"smoke@example.com","password":"Incorrect!1"}'
check "route protégée sans jeton" 401 'Access token is required' "$BASE/api/tasks/000000000000000000000000"

echo "F-09 : $passed/$total vérifications réussies"
[ "$passed" -eq "$total" ]
