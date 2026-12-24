# Journal d'exécution — Phase MEASURE

| Horodatage | Étape | Commande / Script | Résultat |
|---|---|---|---|
| 2026-12-24 15:36 | Inspection Git & création branche | `git switch --detach v0-baseline; git switch -c feature/mohamed-amine-yeferni-quality` | Branche créée sur `5372e3d410a0b11da84d08ea04a1ec9ac25836fa` |
| 2026-12-24 15:46 | Installation dépendances | `npm ci` | 268 paquets installés en 7s ; `npm test` : 6/6 réussis |
| 2026-12-24 15:50 | Analyse statique AST OO & routes | `node quality-performance/01-measure/oo-metrics/analyze-static.mjs` | 22 classes, 68 endpoints, 179 fonctions, 0 cycle |
| 2026-12-24 15:52 | Génération jeux de données (S/M/L) | `node quality-performance/01-measure/datasets/seed-datasets.mjs` | Small (446), Medium (35 482), Large (228 860) docs |
| 2026-12-24 15:53 | Smoke test fonctionnel 19 routes | `node quality-performance/01-measure/smoke-verify.mjs` | 17/19 HTTP 200 ; `/dashboard/*/timeline` HTTP 500 (`Supervisor` manquant) |
| 2026-12-24 15:57 | Smoke k6 faible charge | `node quality-performance/01-measure/run-measure-campaign.mjs smoke` | 292 req, 0 % erreur, 27,65 req/s |
| 2026-12-24 15:59 | Plans d'exécution MongoDB | `node quality-performance/01-measure/mongodb-analysis/explain-queries.mjs` | 19 requêtes analysées sur Medium et Large |
| 2026-12-24 16:00–16:10 | Campagne k6 (7 scénarios Medium) | `run-measure-campaign.mjs scenarios-part1` & `scenarios-part2` | `s1` à `s7` archivés (`k6-summary.json` + `node-metrics.ndjson`) |
| 2026-12-24 16:10–16:15 | Capacité multi-volumes + CPU profile | `run-measure-campaign.mjs capacity-and-cpuprof` | `cap_small`, `cap_medium`, `cap_large`, `cap_large_mega` + `.cpuprofile` |
| 2026-12-24 16:16 | Agrégation CSV & profil V8 | `summarize-measure.mjs` & `parse-cpuprofile.mjs` | Tableaux CSV et synthèse CPU générés |
