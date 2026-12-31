# DORA : mesure v1 (dépôt didenamine/gestion_pfe_QL_DevOps)

Période : 04/12/2026 → 29/12/2026 inclus (UTC), jour où `v1-final` a été posé sur 7f5a2e9.
27 PR fusionnées dans `develop` ou `main` ; les PR de livraison #22 et #30 (`develop` → `main`) sont exclues.
Les valeurs v0 viennent du dépôt d'origine, avec une autre équipe et une autre période : la comparaison est indicative.

| Indicateur | v0 (dépôt d'origine) | v1 | Limite |
|---|---|---|---|
| Fréquence de déploiement | 0 traçable | 3 déploiements réussis sur 4 tentatives, soit 0,81 par semaine | Staging local, tous le 22/12 ; l'échec est volontaire. Aucun déploiement de `v1-final` n'est tracé |
| Lead time | médiane 25,7 h ; max 56 jours | médiane 0,19 h (12 min) ; max 532,1 h (22,2 jours) | Premier commit → fusion, pas une mise en production |
| Taux d'échec des changements | 21 à 43 % (proxy) | 18,5 % (5 PR `fix` sur 27) | Les 5 PR (#3, #4, #7, #8, #9) corrigent des défauts déjà présents en v0, pas des pannes dues à nos déploiements |
| Temps de rétablissement | non mesurable | non mesurable | 17 exécutions du pipeline sur `main`, aucune en échec : rien à rétablir |

## Lecture

- La médiane du lead time décrit surtout des PR ouvertes puis fusionnées en quelques minutes. 8 PR sur 27
  dépassent 24 h (#3, #4, #5, #6, #13, #17, #19, #29), dont 4 dépassent 10 jours (#3, #4, #5, #19).
- Le job `staging` de la CI déploie sur une machine éphémère : il n'est pas compté comme déploiement.

## Fichiers et commande

`dora.json`, `lead_time_heures.tsv`, `deploiements_staging.csv` (journal du staging local). Méthode : `docs/mesures/dora-methode.md`.

```bash
node infra/scripts/dora.mjs --repo didenamine/gestion_pfe_QL_DevOps \
  --since 2026-12-04 --until 2026-12-29 --out docs/mesures/v1/dora \
  --deploiements docs/mesures/v1/dora/deploiements_staging.csv
```
