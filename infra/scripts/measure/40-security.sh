#!/usr/bin/env bash
# Mesure SÉCURITÉ sur le worktree $1 : vulnérabilités npm (production) et secrets dans l'historique.
# Sorties dans $2/security/. Appelé par measure.sh, ou seul depuis la racine du dépôt.
# npm audit interroge la base publique du jour : v0 et v1 ne se comparent que mesurées à la même date.
set -euo pipefail
WT="$1"
OUT="$2/security"
REPO_ROOT="${REPO_ROOT:-$(cd "$(dirname "$0")/../../.." && pwd)}"
GITLEAKS_IMAGE="zricethezav/gitleaks:v8.21.2"
mkdir -p "$OUT"
OUT="$(cd "$OUT" && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
COMMIT="$(git -C "$WT" rev-parse HEAD)"

# npm audit sort en erreur dès qu'une vulnérabilité existe : seul un rapport inexploitable est un échec.
(cd "$WT" && npm audit --omit=dev --package-lock-only --json) > "$OUT/npm-audit.json" || true
node -e 'if (!JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).metadata?.vulnerabilities) process.exit(1)' \
  "$OUT/npm-audit.json" || { echo "rapport npm audit inexploitable (réseau ?)" >&2; exit 1; }

# Historique complet jusqu'au commit mesuré, dans une copie nue : ni l'arbre de travail ni les
# branches voisines ne comptent. Les exclusions, qualifiées une à une, sont celles du dépôt courant.
git clone -q --bare "$REPO_ROOT" "$TMP/depot.git"
cp "$REPO_ROOT/.gitleaksignore" "$TMP/exclusions"
: > "$TMP/aucune"
scan() { # scan <fichier d'exclusions> <rapport>
  docker run --rm -v "$TMP:/mesure" -e GIT_CONFIG_COUNT=1 -e GIT_CONFIG_KEY_0=safe.directory \
    -e GIT_CONFIG_VALUE_0='*' "$GITLEAKS_IMAGE" detect --source /mesure/depot.git --log-opts="$COMMIT" \
    --gitleaks-ignore-path "/mesure/$1" --redact --no-banner --exit-code 0 \
    --report-format json --report-path "/mesure/$2" 2>&1
}
scan aucune brut.json > "$OUT/gitleaks.log"
scan exclusions restant.json >> "$OUT/gitleaks.log"

# Seuls les comptes sont conservés : le détail ferait à son tour réagir Gitleaks.
node -e '
const { readFileSync } = require("fs");
const [commit, outil, commits, ...fichiers] = process.argv.slice(1);
const [audit, brut, restant] = fichiers.map((f) => JSON.parse(readFileSync(f, "utf8")));
console.log(JSON.stringify({
  commit, date_mesure: new Date().toISOString(), npm_audit_production: audit.metadata.vulnerabilities,
  gitleaks: { outil, commits_historique: Number(commits), detections_brutes: brut.length, detections_non_qualifiees: restant.length },
}, null, 2));
' "$COMMIT" "$GITLEAKS_IMAGE" "$(git -C "$WT" rev-list --count HEAD)" "$OUT/npm-audit.json" "$TMP/brut.json" "$TMP/restant.json" \
  | tee "$OUT/resume_securite.json"
