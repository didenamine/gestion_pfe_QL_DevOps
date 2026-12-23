#!/usr/bin/env node
// Quality Gate bloquant : compare les mesures du pipeline aux seuils du contrat de qualité.
// Usage : node infra/scripts/quality-gate.mjs [docs/quality-gate.json] [reports]
// Code de sortie : 0 = tous les seuils respectés ; 1 = au moins un seuil franchi OU mesure absente.
import { readFileSync, existsSync, appendFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

import { toFlatSonarMetrics } from "./sonar-metrics-adapter.mjs";

const OPS = {
  "<=": (value, limit) => value <= limit,
  ">=": (value, limit) => value >= limit,
  "<": (value, limit) => value < limit,
  ">": (value, limit) => value > limit,
  "==": (value, limit) => value === limit,
};

export function readJsonIfExists(file) {
  if (!existsSync(file)) return null;
  return JSON.parse(readFileSync(file, "utf8"));
}

export function collectMetrics(dir) {
  const metrics = {};

  const sonar = readJsonIfExists(path.join(dir, "sonar-metrics.json"));
  if (sonar) {
    for (const [key, value] of Object.entries(toFlatSonarMetrics(sonar))) {
      metrics[`sonar.${key}`] = value;
    }
  }

  const eslint = readJsonIfExists(path.join(dir, "eslint.json"));
  if (
    Array.isArray(eslint)
    && eslint.length > 0
    && eslint.every((f) => typeof f?.errorCount === "number" && Number.isFinite(f.errorCount))
  ) {
    metrics["eslint.errors"] = eslint.reduce((n, f) => n + f.errorCount, 0);
    if (eslint.every((f) => typeof f?.warningCount === "number" && Number.isFinite(f.warningCount))) {
      metrics["eslint.warnings"] = eslint.reduce((n, f) => n + f.warningCount, 0);
    }
  }

  const audit = readJsonIfExists(path.join(dir, "npm-audit.json"));
  const vulns = audit?.metadata?.vulnerabilities;
  if (vulns && typeof vulns === "object") {
    for (const level of ["critical", "high"]) {
      if (typeof vulns[level] === "number" && Number.isFinite(vulns[level])) {
        metrics[`audit.${level}`] = vulns[level];
      }
    }
  }

  const image = readJsonIfExists(path.join(dir, "image.json"));
  if (image && typeof image.size_mb === "number") metrics["image.size_mb"] = image.size_mb;

  return metrics;
}

export function evaluate(rules, metrics) {
  return rules.map((rule) => {
    const op = OPS[rule.op];
    if (!op) throw new Error(`Opérateur inconnu dans ${rule.id} : ${rule.op}`);
    const value = metrics[rule.metric];
    if (typeof value !== "number") {
      return { ...rule, value: null, ok: false, reason: "mesure absente (échec par défaut)" };
    }
    return { ...rule, value, ok: op(value, rule.limit) };
  });
}

export function renderMarkdown(results) {
  const lines = [
    "## Quality Gate",
    "",
    "| Règle | Mesure | Valeur | Seuil | Verdict |",
    "|---|---|---|---|---|",
  ];
  for (const r of results) {
    const value = r.value === null ? "absente" : String(r.value);
    lines.push(`| ${r.id} — ${r.label} | \`${r.metric}\` | ${value} | ${r.op} ${r.limit} | ${r.ok ? "OK" : "ÉCHEC"} |`);
  }
  const failed = results.filter((r) => !r.ok).length;
  lines.push("", failed === 0 ? "**Verdict : PASSÉ**" : `**Verdict : BLOQUÉ (${failed} règle(s) en échec)**`);
  return lines.join("\n");
}

export function main(argv, env = process.env) {
  const rulesFile = argv[2] ?? "docs/quality-gate.json";
  const reportsDir = argv[3] ?? "reports";
  const contract = JSON.parse(readFileSync(rulesFile, "utf8"));
  const results = evaluate(contract.rules, collectMetrics(reportsDir));
  const markdown = renderMarkdown(results);
  console.log(markdown);
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, `${markdown}\n`);
  return results.every((r) => r.ok) ? 0 : 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(main(process.argv));
}
