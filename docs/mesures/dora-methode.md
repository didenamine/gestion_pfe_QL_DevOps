# Méthode de calcul des indicateurs DORA

Script : `infra/scripts/dora.mjs` (tests : `tests/unit/dora.test.js`). Il lit GitHub avec `gh` et n'invente
aucune valeur : sans donnée, l'indicateur vaut `null`.

| Indicateur | Source | Calcul | Limites |
|---|---|---|---|
| Fréquence de déploiement | API GitHub *deployments* (environnement `staging`) et, avec `--deploiements`, le journal du staging local écrit par `scripts/deploy.sh` | déploiements réussis / durée de la période, par semaine ; `attempts` donne aussi les échecs | v0 : 0 déploiement traçable. Le staging local n'est pas une production |
| Délai de mise en production (*lead time*) | PR fusionnées vers `develop` ou `main` | médiane de (premier commit de la PR → fusion) | Même proxy qu'en v0 ; s'arrête à la fusion. Date d'écriture du commit (`authoredDate`), car un rebase réécrit l'autre. Les PR `develop` → `main` sont exclues : elles regroupent des PR déjà comptées |
| Taux d'échec des changements | PR fusionnées | part des PR dont le titre commence par `fix:` ou `hotfix:` | Voir ci-dessous |
| Temps de rétablissement | Exécutions sur `main` de `pipeline.yml`, ou de `ci.yml` tant qu'il n'existe pas | du premier échec au premier succès suivant, médiane | Un échec de pipeline n'est pas toujours un incident. v0 : non mesurable |

La période est en UTC et le jour de fin est inclus.

## Lire le taux d'échec avec prudence

Du 4 au 22 décembre 2026, 5 PR sur 11 (n° 3, 4, 7, 8 et 9) commencent par `fix`, soit 45 %. Elles corrigent des
défauts déjà présents dans l'application à l'état v0, et non des pannes provoquées par nos déploiements : ce
chiffre mesure donc surtout l'effort de correction du projet. En v0, les PR avaient été classées à la main
(21 % à 43 %) car leurs titres ne suivaient pas cette convention.

## Lire le délai avec prudence

Sur la même période, la médiane (0,08 h) mélange deux situations : des PR ouvertes puis fusionnées en quelques
minutes, et quatre PR restées 9 à 14 jours en attente. Citer aussi le maximum et `lead_time_heures.tsv`.

## Comparabilité v0 / v1

Les valeurs v0 viennent de `docs/mesures/v0/dora/DORA_v0.md` (dépôt d'origine, 04/11/2025 → 29/03/2026) et ne sont
pas recalculées. L'équipe et la période diffèrent : la comparaison est indicative.

## Commande

```bash
node infra/scripts/dora.mjs --repo didenamine/gestion_pfe_QL_DevOps \
  --since 2026-12-04 --until 2026-12-31 --out docs/mesures/v1/dora \
  --deploiements deploiements/staging.csv
```
