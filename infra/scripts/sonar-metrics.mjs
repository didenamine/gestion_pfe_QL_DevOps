#!/usr/bin/env node
// Attend que SonarQube ait traité l'analyse, puis exporte les mesures en JSON plat { métrique: nombre }.
// Écrit à côté sonar-issues.json : la liste des bugs et vulnérabilités ouverts, pour savoir quoi corriger.
// Usage : SONAR_TOKEN=... node infra/scripts/sonar-metrics.mjs <urlServeur> <cléProjet> <sortie.json>
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const [host, projectKey, out] = process.argv.slice(2);
const token = process.env.SONAR_TOKEN;
if (!out || !token) {
  console.error("Usage : SONAR_TOKEN=... sonar-metrics.mjs <urlServeur> <cléProjet> <sortie.json>");
  process.exit(2);
}

const METRICS = [
  // Taille, dette et mesures lues par le Quality Gate
  "ncloc", "files", "bugs", "vulnerabilities", "code_smells", "security_hotspots", "coverage",
  "duplicated_lines_density", "sqale_index", "reliability_rating", "security_rating", "sqale_rating",
  // Les trois caractéristiques ISO/IEC 5055 couvertes par SonarQube (« software qualities »)
  "software_quality_reliability_issues", "software_quality_security_issues",
  "software_quality_maintainability_issues", "software_quality_reliability_rating",
  "software_quality_security_rating", "software_quality_maintainability_rating",
];

async function getJson(route, params) {
  const url = `${host}${route}?${new URLSearchParams(params)}`;
  const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!res.ok) throw new Error(`HTTP ${res.status} sur ${route} : ${await res.text()}`);
  return res.json();
}

const deadline = Date.now() + 180_000;
for (;;) {
  const { queue, current } = await getJson("/api/ce/component", { component: projectKey });
  if (queue.length === 0 && current?.status === "SUCCESS") break;
  if (["FAILED", "CANCELED"].includes(current?.status)) throw new Error(`Analyse Sonar : ${current.status}`);
  if (Date.now() > deadline) throw new Error("Délai dépassé en attendant le traitement Sonar");
  await new Promise((r) => setTimeout(r, 3000));
}

const { component } = await getJson("/api/measures/component", {
  component: projectKey, metricKeys: METRICS.join(","),
});
const values = new Map(component.measures.map((m) => [m.metric, Number(m.value)]));
// Une métrique que SonarQube ne fournit pas reste absente : elle n'est jamais remplacée par 0.
const result = Object.fromEntries(METRICS.filter((m) => values.has(m)).map((m) => [m, values.get(m)]));
const missing = METRICS.filter((m) => !values.has(m));

const { issues, paging } = await getJson("/api/issues/search", {
  components: projectKey, types: "BUG,VULNERABILITY", resolved: "false", ps: "500",
});
if (paging.total > issues.length) console.warn(`Liste tronquée : ${issues.length} sur ${paging.total}`);
const issueList = issues
  .map((i) => ({
    type: i.type, rule: i.rule, severity: i.severity,
    file: i.component.replace(`${projectKey}:`, ""), line: i.line ?? null, message: i.message,
  }))
  .sort((a, b) => `${a.type}${a.file}`.localeCompare(`${b.type}${b.file}`) || a.line - b.line);

mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
writeFileSync(out, `${JSON.stringify(result, null, 2)}\n`);
writeFileSync(path.join(path.dirname(out), "sonar-issues.json"), `${JSON.stringify(issueList, null, 2)}\n`);
console.log(`Mesures Sonar écrites dans ${out} :`, result);
if (missing.length) console.log("Non fournies par SonarQube :", missing.join(", "));
