# Audit de sécurité de l'historique Git (Gitleaks) : étape 2 du guide Membre 4, adaptée au dépôt.
# Date : 2026-12-26 · Outil : zricethezav/gitleaks:v8.21.2 · 47 commits scannés.
# Aucune valeur de secret n'est reproduite dans cette note (rapport généré avec --redact).

## Périmètre et commande
- `docker run --rm -v "$PWD:/repo" -v /tmp/gl:/out -e GIT_CONFIG_COUNT=1 \
  -e GIT_CONFIG_KEY_0=safe.directory -e GIT_CONFIG_VALUE_0=/repo \
  zricethezav/gitleaks:v8.21.2 detect --source /repo --redact --no-banner \
  --report-format json --report-path /out/gitleaks-v0.json --exit-code 0`
- Rapport conservé (sans valeurs) : `/tmp/gl/gitleaks-v0.json` (local, hors dépôt).
- Le commit `3416aa9` cité dans le manuel n'existe pas dans ce dépôt ; `git log --all -- '*.env'`
  ne montre que `430b762`, qui ajoute `.env.example` (placeholders uniquement). Aucun `.env` réel
  n'est commité ; `.env*` est ignoré.

## Résultat brut : 95 détections · 52 empreintes distinctes
| Règle | Nb | Fichiers | Qualification | Décision |
|---|---|---|---|---|
| `jwt` | 48 | `quality-performance/**/k6-summary.json` (commit `d4cd84f`) | Données de tests de charge k6 (tokens de banc d'essai), confirmé par l'équipe | Faux positif / données de test |
| `generic-api-key` | 45 | `docs/mesures/v0/fiabilite/F-01-F-02-sonarqube/issues_fiabilite_v0.json` (31, `5ec5435`), `docs/mesures/main-fe0cb03/fiabilite/issues_fiabilite.json` (14, `723e89e`), `quality-performance/01-measure/time-behaviour/k6-suite.js` (1, `d4cd84f`) | Exports d'issues Sonar (identifiants/hachages) et script de test k6, confirmé par l'équipe | Faux positif / données de mesure et de test |
| `curl-auth-user` | 1 | `infra/scripts/sonar-run.sh` (L44, `23f4949`) | Identifiants par défaut `admin:admin` pour le bootstrap d'une instance Sonar locale ; le script remplace aussitôt le mot de passe par une valeur aléatoire et génère un jeton éphémère | Faux positif / identifiant local par défaut |

## Décision
- Aucun secret réel actif ni clé de production détecté dans l'historique ; aucune réécriture d'historique
  appliquée (interdite sans accord collectif, et `v0-baseline` doit rester rejouable).
- Chaque détection est ignorée **par empreinte exacte** dans `.gitleaksignore` (52 lignes, format
  `<commit>:<fichier>:<règle>:<ligne>`), pas par exclusion de dossiers. Toute nouvelle fuite réelle
  fera échouer Gitleaks en CI.
- Point à confirmer par l'auteur : les fichiers `quality-performance/01-measure/datasets/manifest-*.json`
  (`small`, `medium`, `large`, commit `d4cd84f`) contiennent un champ `passwordPlain` en clair
  (mot de passe de banc d'essai). Gitleaks ne l'a **pas** signalé. À qualifier et, si besoin, remplacer
  par un mot de passe généré à l'exécution.

## Prévention en CI (étape 3)
- `.github/workflows/security.yml` : `npm audit --omit=dev` (rapport JSON, **non bloquant** :
  2 critiques connues `mongodb` / `mongoose` restent à corriger) + Gitleaks sur tout l'historique
  (`fetch-depth: 0`, `--gitleaksignore`, `--redact`, bloquant).
