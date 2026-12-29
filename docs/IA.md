# Déclaration d'usage de l'intelligence artificielle

> Fichier versionné, mis à jour au fil du projet. Une ligne par usage significatif.
> Un code que vous ne savez pas expliquer est traité comme non déclaré.

## Journal des usages

| Date | Membre | Outil | Tâche | Proposition de l'IA (résumé) | Conservé / modifié / rejeté | Raison | Détecté par |
|---|---|---|---|---|---|---|---|
| 2026-12-23 | Membre 1 | Claude Code | Outillage de mesure Sonar, calcul DORA, règles de contribution | Scripts du manuel adaptés au dépôt, puis exécutés sur `v0-baseline` et `main` | À compléter après relecture | | |
| 2026-12-26 | NourBenRhouma | opencode (big-pickle) | Correction de `test:coverage`, contrôle d'accès `PATCH /status/:id`, tests de sécurité et description de la PR #19 | Terminer `test:coverage` par `npm run test:unit`, ajouter `authorizeTaskAccess` sur `PATCH /status/:id` avec les cas 200/403 dans `ds01.test.js`, générer le mot de passe du test S-03 par `randomUUID()`, remplir la description en français selon le modèle | À compléter après relecture | | `npm run lint`, `npm test`, `npm run test:coverage`, `npm run test:security`, `build-test` |
| 2026-12-26 | Membre 4 | opencode (big-pickle) | Audit d'historique des secrets (Gitleaks) et contrôles de sécurité en CI | Exécution de Gitleaks sur les 47 commits avec `--redact`, qualification des 95 détections (faux positifs / données de test) et exclusion par 52 empreintes exactes dans `.gitleaksignore`, note d'audit, `security.yml` (npm audit informatif + Gitleaks bloquant) et branchement dans `ci.yml` | À compléter après relecture | | Gitleaks local (`--gitleaks-ignore-path`), `npm run lint`, `npm audit --omit=dev` |
| 2026-12-29 | Membre 3 | Claude Code | Conteneurisation et Infrastructure as Code | `compose.yaml`, Dockerfile multi-stage, `bootstrap.sh`, `reset.sh`, `mongo-backup.sh`, `image.yml`, `30-image.sh` et README, adaptés du manuel au dépôt. Écarts proposés : pas de compilateur dans l'étape de build (bcrypt 6 fournit un binaire musl), `docker-compose.yml` désigné explicitement pour le staging | À compléter après relecture | | |

## Exemples concrets d'erreurs de l'IA rattrapées par nos contrôles

- **Analyse Sonar sans `node_modules` (Membre 1, 2026-12-23).** Le premier script annonçait 3 bugs sur
  `v0-baseline`. La mesure historique en donnait 23 pour le même nombre de lignes, et cette comparaison a
  révélé l'erreur : sans les types des bibliothèques, SonarQube ne voit pas les promesses non gérées (S9383).
  Le script installe désormais les dépendances, et le rejeu retrouve 23 bugs.

## Analyse critique

- Situations où l'IA nous a réellement aidés :
- Situations où elle nous a induits en erreur ou fait perdre du temps :
- Ce que nous avons appris en évaluant ses réponses :

## Par membre (chacun renseigne sa section)

### Membre 1

### Membre 2

### Membre 3

### Membre 4
