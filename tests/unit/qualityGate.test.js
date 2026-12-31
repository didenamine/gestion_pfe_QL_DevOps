import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync, unlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { collectMetrics, evaluate, renderMarkdown } from "../../infra/scripts/quality-gate.mjs";
import { toFlatSonarMetrics } from "../../infra/scripts/sonar-metrics-adapter.mjs";

const rootDir = fileURLToPath(new URL("../../", import.meta.url));
const gateScript = path.join(rootDir, "infra/scripts/quality-gate.mjs");
const adapterScript = path.join(rootDir, "infra/scripts/sonar-metrics-adapter.mjs");
const gateContract = path.join(rootDir, "docs/quality-gate.json");

// Sans GITHUB_STEP_SUMMARY : ces verdicts « BLOQUÉ » de test ne doivent pas s'afficher dans le résumé du pipeline.
const runGate = (reportsDir) => {
  const env = { ...process.env };
  delete env.GITHUB_STEP_SUMMARY;
  return spawnSync(process.execPath, [gateScript, gateContract, reportsDir], { encoding: "utf8", env });
};

const rules = [
  { id: "QG-01", label: "Couverture", metric: "sonar.coverage", op: ">=", limit: 50 },
  { id: "QG-04", label: "Erreurs ESLint", metric: "eslint.errors", op: "<=", limit: 0 },
];

test("Quality Gate : toutes les règles respectées => aucune en échec", () => {
  const results = evaluate(rules, { "sonar.coverage": 55, "eslint.errors": 0 });
  assert.ok(results.every((r) => r.ok));
});

test("Quality Gate : un seuil franchi est signalé en échec", () => {
  const results = evaluate(rules, { "sonar.coverage": 4, "eslint.errors": 0 });
  assert.equal(results.find((r) => r.id === "QG-01").ok, false);
  assert.equal(results.find((r) => r.id === "QG-04").ok, true);
});

test("Quality Gate : une mesure absente fait échouer la règle (échec par défaut)", () => {
  const results = evaluate(rules, { "eslint.errors": 0 });
  const missing = results.find((r) => r.id === "QG-01");
  assert.equal(missing.ok, false);
  assert.equal(missing.value, null);
});

test("Quality Gate : un opérateur inconnu est une erreur de configuration", () => {
  assert.throws(
    () => evaluate([{ id: "X", label: "x", metric: "m", op: "~", limit: 1 }], { m: 1 }),
    /Opérateur inconnu/,
  );
});

test("Quality Gate : le rapport Markdown affiche le verdict bloqué", () => {
  const md = renderMarkdown(evaluate(rules, { "sonar.coverage": 1, "eslint.errors": 3 }));
  assert.match(md, /BLOQUÉ \(2 règle\(s\) en échec\)/);
});

test("Quality Gate : le script retourne 0 si tous les seuils sont respectés, puis 1 sinon", () => {
  const reportsDir = mkdtempSync(path.join(tmpdir(), "quality-gate-"));
  try {
    writeFileSync(path.join(reportsDir, "sonar-metrics.json"), JSON.stringify({
      coverage: 55, bugs: 0, vulnerabilities: 0,
    }));
    writeFileSync(path.join(reportsDir, "eslint.json"), JSON.stringify([
      { errorCount: 0, warningCount: 3 },
    ]));
    writeFileSync(path.join(reportsDir, "npm-audit.json"), JSON.stringify({
      metadata: { vulnerabilities: { critical: 0, high: 2 } },
    }));

    const passing = runGate(reportsDir);
    assert.equal(passing.status, 0, passing.stderr);

    writeFileSync(path.join(reportsDir, "sonar-metrics.json"), JSON.stringify({
      coverage: 3, bugs: 0, vulnerabilities: 0,
    }));
    const failingThreshold = runGate(reportsDir);
    assert.equal(failingThreshold.status, 1);

    unlinkSync(path.join(reportsDir, "eslint.json"));
    const missingMeasure = runGate(reportsDir);
    assert.equal(missingMeasure.status, 1);
  } finally {
    rmSync(reportsDir, { recursive: true, force: true });
  }
});

test("Quality Gate : normalise les mesures SonarQube component.measures en nombres réels", () => {
  const reportsDir = mkdtempSync(path.join(tmpdir(), "quality-gate-sonar-"));
  try {
    writeFileSync(path.join(reportsDir, "sonar-metrics.json"), JSON.stringify({
      component: {
        key: "gestion_pfe",
        measures: [
          { metric: "coverage", value: "12.5" },
          { metric: "bugs", value: "0" },
          { metric: "vulnerabilities", value: "2" },
          { metric: "ncloc", value: "7789" },
          { metric: "suspect", value: "non-numérique" },
        ],
      },
    }));

    const metrics = collectMetrics(reportsDir);
    assert.equal(metrics["sonar.coverage"], 12.5);
    assert.equal(metrics["sonar.bugs"], 0);
    assert.equal(metrics["sonar.vulnerabilities"], 2);
    assert.equal(metrics["sonar.ncloc"], 7789);
    assert.equal(metrics["sonar.suspect"], undefined);
  } finally {
    rmSync(reportsDir, { recursive: true, force: true });
  }
});

test("Adaptateur Sonar : convertit component.measures en JSON plat et refuse une forme invalide", () => {
  const reportsDir = mkdtempSync(path.join(tmpdir(), "sonar-adapter-"));
  try {
    const source = path.join(reportsDir, "source.json");
    const output = path.join(reportsDir, "out", "sonar-metrics.json");
    writeFileSync(source, JSON.stringify({
      component: { measures: [{ metric: "coverage", value: "87.25" }, { metric: "bugs", value: "4" }] },
    }));

    const result = spawnSync(process.execPath, [adapterScript, source, output], { encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(JSON.parse(readFileSync(output, "utf8")), {
      coverage: 87.25,
      bugs: 4,
    });
    assert.throws(() => toFlatSonarMetrics(["invalide"]), /objet JSON attendu/);
  } finally {
    rmSync(reportsDir, { recursive: true, force: true });
  }
});

test("Quality Gate : une mesure npm audit absente n'est pas remplacée par zéro", () => {
  const reportsDir = mkdtempSync(path.join(tmpdir(), "quality-gate-audit-"));
  try {
    writeFileSync(path.join(reportsDir, "npm-audit.json"), JSON.stringify({
      metadata: { vulnerabilities: { high: 2 } },
    }));
    const metrics = collectMetrics(reportsDir);
    assert.equal(metrics["audit.critical"], undefined);
    assert.equal(metrics["audit.high"], 2);
  } finally {
    rmSync(reportsDir, { recursive: true, force: true });
  }
});
