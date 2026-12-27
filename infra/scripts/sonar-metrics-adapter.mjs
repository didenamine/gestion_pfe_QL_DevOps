#!/usr/bin/env node
// Adaptateur M2 : normalise un rapport de mesures SonarQube vers le JSON plat numérique
// attendu par quality-gate.mjs. Formats acceptés :
//   - réponse API /api/measures/component : { component: { measures: [{ metric, value }] } }
//   - objet plat : { "coverage": 12.5, "bugs": 4, ... } (valeurs numériques ou chaînes numériques)
// Usage : node infra/scripts/sonar-metrics-adapter.mjs <source.json> <sortie.json>
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export function toFlatSonarMetrics(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("Rapport Sonar invalide : objet JSON attendu");
  }

  const flat = {};
  const measures = input.component?.measures;

  if (Array.isArray(measures)) {
    for (const measure of measures) {
      if (!measure || typeof measure.metric !== "string") continue;
      if (measure.value === null || measure.value === undefined || measure.value === "") continue;
      const value = Number(measure.value);
      if (Number.isFinite(value)) flat[measure.metric] = value;
    }
    return flat;
  }

  for (const [metric, rawValue] of Object.entries(input)) {
    if (typeof rawValue === "number" && Number.isFinite(rawValue)) {
      flat[metric] = rawValue;
    } else if (
      typeof rawValue === "string"
      && rawValue.trim() !== ""
      && Number.isFinite(Number(rawValue))
    ) {
      flat[metric] = Number(rawValue);
    }
  }
  return flat;
}

export function adaptSonarMetricsFile(inputFile, outputFile) {
  const source = JSON.parse(readFileSync(inputFile, "utf8"));
  const flat = toFlatSonarMetrics(source);
  mkdirSync(path.dirname(path.resolve(outputFile)), { recursive: true });
  writeFileSync(outputFile, `${JSON.stringify(flat, null, 2)}\n`);
  return flat;
}

function main(argv) {
  const [inputFile, outputFile] = argv.slice(2);
  if (!inputFile || !outputFile) {
    console.error("Usage : node infra/scripts/sonar-metrics-adapter.mjs <source.json> <sortie.json>");
    return 2;
  }
  const flat = adaptSonarMetricsFile(inputFile, outputFile);
  console.log(`Mesures Sonar normalisées dans ${outputFile} :`, flat);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exit(main(process.argv));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
