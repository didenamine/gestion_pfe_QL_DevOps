# Tableau de bord avant / après

Mesures rejouées avec `infra/scripts/measure.sh` sur `v0-baseline` puis `v1-final` : mêmes outils, mêmes paramètres.
Ne renseigner que des valeurs présentes dans un rapport de `docs/mesures/`.

| Caractéristique ISO | Métrique | Responsable | v0-baseline | v1-final | Cible | Atteinte ? (justification) |
|---|---|---|---|---|---|---|
| Maintenabilité | Dette technique (SonarQube, `sqale_index`) | M1 | 20 min [1] | | | |
| Fiabilité | Bugs (SonarQube) | M1 | 23 [1] | | | |
| (processus) | Fréquence de déploiement | M1 | 0 traçable [2] | | | |
| (processus) | Délai de mise en production (lead time) | M1 | médiane 25,7 h [2] | | | |
| (processus) | Taux de déploiements problématiques | M1 | 21 % à 43 % (proxy) [2] | | | |
| (processus) | Temps de rétablissement | M1 | non mesurable [2] | | | |
| Fiabilité | Couverture de tests (SonarQube) | M2 | | | | |
| Fiabilité | Nombre de tests (unitaires / intégration) | M2 | | | | |
| Maintenabilité | Erreurs ESLint | M2 | | | | |
| (processus) | Taille de l'image Docker (naïve → multi-stage) | M3 | 414,1 → 62,8 Mio (−84,8 %) [3] | | multi-stage < naïve | |
| (processus) | Reconstruction sur poste vierge (réussie ?) | M3 | impossible (aucun Dockerfile ni Compose) | | réussie en une commande | |
| Sécurité | Vulnérabilités critiques (npm audit) | M4 | | | | |
| Sécurité | Secrets détectés dans l'historique (Gitleaks) | M4 | | | | |
| Fiabilité | Smoke test après déploiement | M4 | | | | |

Sources : [1] `docs/mesures/v0/devops/sonar/sonar-metrics.json` ; [2] `docs/mesures/v0/dora/DORA_v0.md` ; [3] `docs/mesures/v0/devops/image/image.json`.

## Point intermédiaire (M1) : `main` au commit 83534eb

Ce n'est pas la mesure v1, qui portera sur le tag `v1-final`.

| Métrique SonarQube | v0-baseline | main 83534eb |
|---|---|---|
| Bugs | 23 | 3 |
| Problèmes de fiabilité (`software_quality_reliability_issues`) | 33 | 13 |
| Vulnérabilités | 4 | 4 |
| Dette technique | 20 min | 20 min |
| Lignes de code | 7 789 | 7 910 |

Source : `docs/mesures/main-83534eb/devops/sonar/`. La valeur `coverage: 0` de ces deux rapports ne veut pas dire
« aucun test » : la mesure des tests (M2) n'est pas encore branchée sur `measure.sh`, donc SonarQube n'a reçu aucun
rapport de couverture.

## Point intermédiaire (M3) : `develop` au commit d937611

Ce n'est pas la mesure v1, qui portera sur le tag `v1-final`. Les deux commits sont construits avec les mêmes
Dockerfiles et le même `.dockerignore`, sur la même machine (stockage Docker : overlayfs linux/x86_64).

| Mesure | v0-baseline | develop d937611 |
|---|---|---|
| Image naïve | 414,1 Mio | 429,4 Mio |
| Image multi-stage | 62,8 Mio | 64,4 Mio |
| Réduction | 84,8 % | 85 % |
| Construction naïve, sans cache | 15 s | 20 s |
| Construction multi-stage, sans cache | 11 s | 12 s |
| Utilisateur du conteneur multi-stage | node | node |

Reconstruction sur poste vierge : réussie en 46 s (job Image de GitHub Actions, machine neuve : https://github.com/didenamine/gestion_pfe_QL_DevOps/actions/runs/52625517999/job/162852119369).

Sources : `docs/mesures/v0/devops/image/image.json`, `docs/mesures/develop-d937611/devops/image/image.json`.

## Lecture et analyse

<!-- Pour chaque ligne : ce que révèle l'écart et, pour une cible non atteinte, pourquoi et ce qu'il aurait fallu. -->
