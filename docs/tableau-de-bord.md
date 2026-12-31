# Tableau de bord avant / après

Mesures rejouées avec `infra/scripts/measure.sh` sur `v0-baseline` puis `v1-final` : mêmes outils, mêmes paramètres.
Ne renseigner que des valeurs présentes dans un rapport de `docs/mesures/`.

| Caractéristique ISO | Métrique | Responsable | v0-baseline | v1-final | Cible | Atteinte ? (justification) |
|---|---|---|---|---|---|---|
| Maintenabilité | Dette technique (SonarQube, `sqale_index`) | M1 | 20 min [1] | 0 min [4] | non fixée | Baisse de 20 min : SonarQube ne relève plus aucun `code_smell` (10 en v0) |
| Fiabilité | Bugs (SonarQube) | M1 | 23 [1] | 0 [4] | 0 (règle QG-02) | Oui : les 23 bugs sont corrigés et le Quality Gate bloque toute régression |
| (processus) | Fréquence de déploiement | M1 | 0 traçable [2] | 10 réussis sur 11 tentatives, 2,5 par semaine ; 7 sur 8, 1,75 par semaine, avec un seul déploiement par version [5] | non fixée | 4 tentatives en staging local le 22/12 (dont l'échec, volontaire), 4 déploiements en staging par le pipeline et 3 en ligne sur Vercel le 31/12. `v1-final` est déployé en staging et en ligne |
| (processus) | Délai de mise en production (lead time) | M1 | médiane 25,7 h [2] | médiane 0,23 h, max 532,1 h [5] | non fixée | Comparaison indicative : beaucoup de PR fusionnées en quelques minutes, 9 sur 34 au-delà de 24 h |
| (processus) | Taux de déploiements problématiques | M1 | 21 % à 43 % (proxy) [2] | 17,6 % (proxy, 6 PR sur 34) [5] | non fixée | 5 PR corrigent des défauts déjà présents en v0 ; la 6e (#41) corrige notre test de fumée en ligne. Aucune ne répond à une panne de déploiement |
| (processus) | Temps de rétablissement | M1 | non mesurable [2] | non mesurable [5] | non fixée | Aucun échec du pipeline sur `main` (21 exécutions), donc aucun rétablissement à mesurer |
| Fiabilité | Couverture de tests (SonarQube) | M2 | non mesurée par SonarQube ; 1,32 % avec c8 [7] | 53,4 % [4] | ≥ 50 % (règle QG-01) | Oui. Le contrat vise aussi 80 % sur le nouveau code, non mesuré |
| Fiabilité | Nombre de tests (unitaires / intégration) | M2 | 6 / 0 [8] | 82 / 18, tous réussis [9] | ≥ 5 / ≥ 2 | Oui |
| Maintenabilité | Erreurs ESLint | M2 | 20 [10] | 0 [11] | 0 (règle QG-04) | Oui |
| (processus) | Taille de l'image Docker (naïve → multi-stage) | M3 | 414,1 → 62,8 Mio (−84,8 %) [3] | 1 731,4 → 288,4 Mio (−83,3 %) [6] | multi-stage < naïve | Oui. Stockages Docker différents : comparer les réductions, pas les Mio. Sur le runner GitHub, l'image finale fait 69 Mio [14] |
| (processus) | Reconstruction sur poste vierge (réussie ?) | M3 | impossible (aucun Dockerfile ni Compose) | réussie, job Image en 46 s sur une machine neuve [14] | réussie en une commande | Oui |
| Sécurité | Vulnérabilités critiques (npm audit) | M4 | 3 [12] | 0 [13] | 0 (règle QG-05) | Oui. Il reste 3 vulnérabilités modérées et aucune haute. L'image Docker est aussi analysée par Trivy, bloquant sur les critiques corrigeables : 0 critique, 3 hautes corrigeables (une même faille, paquets busybox) [14] |
| Sécurité | Secrets détectés dans l'historique (Gitleaks) | M4 | 0 [12] | 0 non qualifié, 95 détections examinées [13] | 0 non qualifié | Oui. Les 95 détections sont des données de test ou de mesure (`docs/mesures/v0/devops/security/audit-secrets-v0.md`) |
| Fiabilité | Smoke test après déploiement | M4 | absent | 3/3 en staging et 3/3 en ligne [14] | 100 %, bloquant | Oui : un échec rend le pipeline rouge. En ligne, `/health` doit annoncer la version qui vient d'être déployée |

Sources : [1] `docs/mesures/v0/devops/sonar/sonar-metrics.json` ; [2] `docs/mesures/v0/dora/DORA_v0.md` ; [3] `docs/mesures/v0/devops/image/image.json` ;
[4] `docs/mesures/v1/devops/sonar/sonar-metrics.json` ; [5] `docs/mesures/v1/dora/DORA.md` ;
[6] `docs/mesures/v1/devops/image/image.json` ; [7] `docs/dmaic/control/control-log.md`, C5 ;
[8] `docs/mesures/v0/fiabilite/F-03-tests/npm_test.txt` ; [9] `docs/mesures/v1/devops/tests/tests_unitaires.txt` et `tests_integration.txt` ;
[10] `docs/audit-devops/eslint_v0.txt` ; [11] `docs/mesures/v1/devops/tests/eslint_resume.json` ;
[12] `docs/mesures/v0/devops/security/resume_securite.json` ; [13] `docs/mesures/v1/devops/security/resume_securite.json`, mesurés le même jour (31/12/2026) ;
[14] pipeline de `v1-final` : https://github.com/didenamine/gestion_pfe_QL_DevOps/actions/runs/53012304335.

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

- **Ce qui progresse nettement** : les 23 bugs, les 20 erreurs ESLint et les 3 vulnérabilités critiques sont corrigés, et
  le Quality Gate refuse leur retour.
- **Ce qui reste fragile** : la couverture dépasse à peine le seuil de 50 %. Les services métier sont peu testés ; la
  relever demande surtout des tests d'intégration.
- **Ce qui ne se compare pas directement** : les indicateurs DORA viennent de deux périodes et de deux équipes
  différentes, et les tailles d'image de deux stockages Docker. Seules les réductions en pourcentage se comparent.
- **Ce que la mesure ne dit pas** : le temps de rétablissement reste inconnu, car le pipeline n'a jamais échoué sur `main`.
  7 des 10 déploiements réussis datent du 31/12 : la fréquence moyenne ne décrit pas un rythme régulier.
- **Ce qui est déployé** : `v1-final` tourne en staging dans le pipeline, puis en ligne sur Vercel
  (https://gestion-pfe-staging.vercel.app/health). C'est un environnement de staging, pas une production utilisée.
  Le retour à la version précédente a été vérifié en ligne le 31/12 à 17:37 UTC, depuis le tableau de bord Vercel : version
  précédente à 3/3 après environ 1 s de 503 au démarrage, puis dernière version remise en ligne, 3/3.
  Cet essai a montré que l'adresse publique sert encore l'ancienne version quelques secondes après la bascule : le test de
  fumée en ligne exige depuis la version déployée (PR #41).
