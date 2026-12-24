# Contribution DMAIC — Efficacité des Performances Backend & Métriques Orientées Objet

- **Auteur** : Mohamed Amine Yeferni
- **Dépôt** : `gestion_pfe_QL_DevOps`
- **Référence Git initiale** : tag `v0-baseline` (`5372e3d410a0b11da84d08ea04a1ec9ac25836fa`)
- **Branche de travail** : `feature/mohamed-amine-yeferni-quality`
- **Norme qualité ciblée** : ISO/IEC 25010 — *Performance Efficiency* (Comportement temporel, Utilisation des ressources, Capacité) + étude structurelle orientée objet (métriques CK et complexité).
- **Rapport PDF final** : [`05-report/Contribution_DMAIC_Efficacite_Performances_Backend.pdf`](05-report/Contribution_DMAIC_Efficacite_Performances_Backend.pdf) (15 pages, compilé depuis `report.tex` + `references.bib`).

## Structure complète
- `00-scope/` : Architecture backend et inventaire des 68 endpoints (`endpoint-inventory.csv`).
- `01-measure/` : Environnement, jeux de données (Small/Medium/Large), métriques OO (CK + dépendances), 7 scénarios k6, ressources Node/MongoDB, capacité multi-volumes, `explain("executionStats")`, profil CPU V8 et données brutes.
- `02-analyze/` : `hotspots.csv`, tableaux `pareto/`, diagramme `ishikawa/`, `root-causes.md`, `oo-analysis.md`, `limitations.md`, `analysis-summary.md`.
- `03-improve/` : `improvement-plan.md`, `code-changes.md`, `before-after-code/` (9 fichiers sauvegardés avant/après), `test-results/indexes-synced.json`, `improvement-summary.md`.
- `04-control/` : `final-measurements/` (k6, ressources, `explain`, profil CPU V8), `oo-metrics/`, `before-after-comparison.csv` (407 lignes), `regression-tests/smoke-regression-small.json`, `control-plan.md`, `control-summary.md`.
- `05-report/` : `Contribution_DMAIC_Efficacite_Performances_Backend.pdf`, `report.tex`, `references.bib`, `tables/*.tex`, `figures/*.csv`.
- `06-evidence/` : `execution-log.md`, `git-diffs/improve-changes.diff`, `test-logs/`.
