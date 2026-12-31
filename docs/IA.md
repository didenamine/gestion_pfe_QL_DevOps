# Déclaration d'usage de l'intelligence artificielle

> Fichier versionné, mis à jour au fil du projet. Une ligne par usage significatif.
> Un code que vous ne savez pas expliquer est traité comme non déclaré.

## Journal des usages

| Date | Membre | Outil | Tâche | Proposition de l'IA (résumé) | Conservé / modifié / rejeté | Raison | Détecté par |
|---|---|---|---|---|---|---|---|
| 2026-12-23 | Membre 1 | Claude Code | Outillage de mesure Sonar, calcul DORA, règles de contribution | Scripts du manuel adaptés au dépôt, puis exécutés sur `v0-baseline` et `main` | Conservé : `measure.sh`, `sonar-run.sh`, `dora.mjs`, `CONTRIBUTING.md` ; modifié : `sonar-run.sh` (installation des dépendances), `dora.mjs` (une requête par PR, date d'écriture des commits) | Sans `node_modules`, SonarQube trouvait 3 bugs au lieu de 23 sur v0 ; la requête groupée dépassait la limite de l'API GitHub et un rebase faussait le délai calculé | Comparaison avec la mesure v0 historique, erreur de l'API GitHub, `dora.test.js` |
| 2026-12-26 | NourBenRhouma | opencode (big-pickle) | Correction de `test:coverage`, contrôle d'accès `PATCH /status/:id`, tests de sécurité et description de la PR #19 | Terminer `test:coverage` par `npm run test:unit`, ajouter `authorizeTaskAccess` sur `PATCH /status/:id` avec les cas 200/403 dans `ds01.test.js`, générer le mot de passe du test S-03 par `randomUUID()`, remplir la description en français selon le modèle | À compléter après relecture | | `npm run lint`, `npm test`, `npm run test:coverage`, `npm run test:security`, `build-test` |
| 2026-12-26 | Membre 4 | opencode (big-pickle) | Audit d'historique des secrets (Gitleaks) et contrôles de sécurité en CI | Exécution de Gitleaks sur les 47 commits avec `--redact`, qualification des 95 détections (faux positifs / données de test) et exclusion par 52 empreintes exactes dans `.gitleaksignore`, note d'audit, `security.yml` (npm audit informatif + Gitleaks bloquant) et branchement dans `ci.yml` | À compléter après relecture | | Gitleaks local (`--gitleaks-ignore-path`), `npm run lint`, `npm audit --omit=dev` |
| 2026-12-30 | Membre 4 | opencode (big-pickle) | Scan Trivy de l'image (partie M4 etape 5) | Ajout de `.github/workflows/image-scan.yml` (scan de l'artefact `image-tar`, bloque seulement sur CRITICAL avec correctif via `--ignore-unfixed --exit-code 1`, rapport HIGH informatif), branchement dans `pipeline.yml` et ajout du resultat du scan aux dependances du verrou `Quality Gate` (nom inchange). Version Trivy choisie apres verification des advisories officiels (GHSA-69fq-xp46-6x23/CVE-2026-33634 supply-chain, GHSA-mcj4-mphf-j9ff path traversal) : `aquasec/trivy:0.71.1` epinglee par digest. | A completer apres relecture | Eviter versions compromisees/non patchees ; garder le scan sur l'artefact deja construit ; ne pas renommer le check `Quality Gate`. | Lecture advisories GitHub Aqua Security + verification digest Docker Hub (amd64) ; scan local non executable ici (build/pull Docker en timeout sur la machine) |
| 2026-12-29 | Membre 3 | Claude Code et Codex | Conteneurisation et Infrastructure as Code | compose.yaml, Dockerfile multi-stage, scripts IaC, workflow Image, mesures et documentation proposés puis adaptés au dépôt | Conservé : API existante, /health, uptime ; adapté : staging explicitement sur docker-compose.yml et fumée avec scripts/smoke_test.sh ; écarté : Python, make et g++ dans l'image Alpine | Préserver les changements déjà livrés par l'équipe ; isoler le staging de la pile Compose locale ; bcrypt 6 fournit un binaire Alpine | Vérifications locales : /health 200/503, uid=1000(node), persistance après down/up, sauvegarde relue, reset annulé ; CI et job Image verts |
| 2026-12-27 | Membre 1 | Claude Code | Orchestration du pipeline et relecture de PR | `pipeline.yml` qui appelle `ci.yml`, `demo-degrade.sh`, commentaires de relecture sur les PR #13, #19 et #20 | Conservé ; choix du membre : rendre le check `Quality Gate` obligatoire sur `main` | Une PR rouge ne doit pas pouvoir être fusionnée | CI de la PR #21 ; essai local de dégradation : couverture 45,6 %, Quality Gate bloqué |
| 2026-12-31 | Membre 1 | Claude Code | Correction des vulnérabilités critiques de l'image Docker (PR #31) | Mise à jour de l'image Node Alpine et retrait de npm de l'image finale | Conservé | npm n'est pas utilisé à l'exécution et apportait ses propres dépendances vulnérables | Scan Trivy : 6 vulnérabilités critiques corrigeables avant, 0 après ; test de fumée 3/3 |
| 2026-12-31 | Membre 1 | Claude Code | Lisibilité du pipeline, déploiement continu et staging en ligne (PR #32, #33, #34, #37, #41) | Étapes nommées, publication de l'image dans GHCR, staging avec test de fumée et retour arrière, déploiement de la même image sur Vercel avec MongoDB Atlas, mesures v1 | Conservé ; modifié : le retour arrière en ligne ne se lance que si le test de fumée échoue, la nouvelle version est promue explicitement et le test attend que `/health` annonce la version déployée, défaut trouvé pendant l'essai de retour arrière en ligne ; choix du membre : Vercel comme hébergeur, `Quality Gate` obligatoire aussi sur `develop`, jetons saisis par le membre et jamais par l'IA | Un déploiement raté ne doit pas annuler une version saine ; après un retour arrière, Vercel n'attribue plus l'adresse publique automatiquement | `npm run lint`, `npm test`, actionlint, PR de démonstration #35 (couverture 47,5 %, bloquée), run de `main` sur la PR #38 : 15 jobs verts, test de fumée en ligne 3/3 |

## Exemples concrets d'erreurs de l'IA rattrapées par nos contrôles

- **Analyse Sonar sans `node_modules` (Membre 1, 2026-12-23).** Le premier script annonçait 3 bugs sur
  `v0-baseline`. La mesure historique en donnait 23 pour le même nombre de lignes, et cette comparaison a
  révélé l'erreur : sans les types des bibliothèques, SonarQube ne voit pas les promesses non gérées (S9383).
  Le script installe désormais les dépendances, et le rejeu retrouve 23 bugs.

## Analyse critique

- Situations où l'IA nous a réellement aidés : outillage de mesure, workflows CI/CD, conteneurisation et contrôles de sécurité (voir le journal), chaque fois avec un résultat vérifiable par une commande ou par le pipeline.
- Situations où elle nous a induits en erreur ou fait perdre du temps : le script Sonar qui annonçait 3 bugs au lieu de 23, et de faux tableaux « BLOQUÉ » dans le résumé de runs verts.
- Ce que nous avons appris en évaluant ses réponses : un script qui se termine sans erreur ne prouve pas que son résultat est juste ; ces deux erreurs ont été trouvées en comparant avec une mesure de référence ou avec l'état réel du pipeline.

## Par membre (chacun renseigne sa section)

### Membre 1

Claude Code a servi à l'outillage de mesure (Sonar, DORA), aux règles Git, au pipeline, au déploiement continu et à la relecture de PR. Les propositions passent par une PR et par les mêmes contrôles que le reste du code : lint, tests, SonarQube, Gitleaks, Trivy et Quality Gate.

L'erreur la plus parlante est celle des 3 bugs au lieu de 23 : le script se terminait sans erreur, et seule la comparaison avec la mesure v0 l'a révélée. Autre cas : les tests de `quality-gate.mjs` écrivaient des tableaux « BLOQUÉ » dans le résumé de runs pourtant verts ; ils ont été isolés du résumé (PR #32).

Les décisions qui engagent le projet sont restées au membre : règles de protection des branches, choix de l'hébergeur, acceptation des conditions de MongoDB Atlas, création des jetons et autorisation des fusions vers `main`.

### Membre 2

### Membre 3

La contribution conserve `src/app.js`, `server.js`, `/health` et le champ `uptime`, déjà livrés par l’équipe. Le staging désigne `docker-compose.yml` explicitement pour ne pas être remplacé par la pile locale `compose.yaml`. Le test de fumée réutilise `scripts/smoke_test.sh`. L’image Alpine n’installe pas Python, make ou g++ car bcrypt 6 fournit un binaire précompilé.

Vérifications exécutées dans cette session : pile saine ; `/health` répond 200 avec MongoDB actif et 503 quand MongoDB est arrêté ; le conteneur tourne en `uid=1000(node)` ; une donnée Mongo survit à `docker compose down` puis `up` ; la sauvegarde est relue par `mongorestore --dryRun` ; `reset.sh` avec `non` n’efface rien. Les checks CI des PR 23 à 26 et le job Image de la PR 26 sont verts. Les mesures sont dans `docs/mesures/v0/devops/image/` et `docs/mesures/develop-d937611/devops/image/`.

### Membre 4
