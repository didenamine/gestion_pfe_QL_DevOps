#!/usr/bin/env bash
# Mesure TESTS / COUVERTURE / LINT sur le répertoire de travail $1. Sorties dans $2/tests/.
# Les commandes sont indépendantes des scripts npm pour rester valables sur le tag v0-baseline.
set -uo pipefail
WT="$1"; OUT="$2/tests"; mkdir -p "$OUT"
cd "$WT"
npm ci --no-audit --no-fund > "$OUT/npm_ci.log" 2>&1 || { echo "npm ci a échoué (voir npm_ci.log)"; exit 1; }
mkdir -p coverage/unit coverage/integration

# Tests unitaires + couverture native de Node (lcov exploité ensuite par SonarQube).
node --test --test-force-exit --experimental-test-coverage \
  --test-reporter=spec --test-reporter-destination=stdout \
  --test-reporter=lcov --test-reporter-destination=coverage/unit/lcov.info \
  "tests/*.test.js" "tests/unit/**/*.test.js" > "$OUT/tests_unitaires.txt" 2>&1
echo "code_sortie=$?" >> "$OUT/tests_unitaires.txt"

# Tests d'intégration seulement si un MongoDB de test est fourni (MONGO_URI) et si le dossier existe.
if [ -n "${MONGO_URI:-}" ] && [ -d tests/integration ]; then
  node --test --test-force-exit --experimental-test-coverage \
    --test-reporter=spec --test-reporter-destination=stdout \
    --test-reporter=lcov --test-reporter-destination=coverage/integration/lcov.info \
    "tests/integration/**/*.int.js" > "$OUT/tests_integration.txt" 2>&1
  echo "code_sortie=$?" >> "$OUT/tests_integration.txt"
else
  echo "non exécutés (MONGO_URI absent ou aucun test d'intégration à ce commit)" > "$OUT/tests_integration.txt"
fi

# Lint : JSON complet (le code de sortie non nul est NORMAL s'il y a des erreurs).
npx eslint . -f json -o "$OUT/eslint.json" > /dev/null 2>&1
node -e '
const r=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));
console.log(JSON.stringify({errors:r.reduce((n,f)=>n+f.errorCount,0),warnings:r.reduce((n,f)=>n+f.warningCount,0),files:r.length}));
' "$OUT/eslint.json" > "$OUT/eslint_resume.json"

# Les lcov sont conservés dans le worktree pour l'étape Sonar (20-sonar.sh) ; copie pour preuve.
cp -r coverage "$OUT/coverage" 2>/dev/null || true
