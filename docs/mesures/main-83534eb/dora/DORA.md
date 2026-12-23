# DORA — période DMAIC (dépôt didenamine/gestion_pfe_QL_DevOps)

Période : 04/12/2026 → 22/12/2026, 11 PR fusionnées (#1 à #11).
Les valeurs v0 viennent du dépôt d'origine MA-Hosni/gestion_PFE : autre
équipe, autre période. La comparaison est indicative.

| Indicateur | v0 (dépôt d'origine) | Période DMAIC | Limite |
|---|---|---|---|
| Fréquence de déploiement | 0 traçable | 4 déploiements tracés, 3 réussis, tous le 22/12 | Staging local. 1 seul concerne `main` ; 1 est un échec volontaire |
| Lead time | médiane 25,7 h ; max 56 jours | médiane 275,6 h (PR #1 à #6) ; 2 à 5 min (PR #7 à #11) ; max 332,2 h | Même proxy que v0 : premier commit → fusion dans `main` |
| Change failure rate | 21 à 43 % (proxy) | Non mesurable | Aucun échec réel, trop peu de déploiements ; l'échec volontaire n'est pas compté |
| Time to restore | Non mesurable | Non mesurable | Aucun incident réel |

La médiane des 11 PR (0,08 h) n'est pas représentative : elle mélange deux
situations sans rapport.

- PR #3 à #5 : 13,8 jours, surtout de l'attente avant fusion.
- PR #7 à #11 : préparées et fusionnées dans la même session, sans relecture
  par un pair, avec le contournement administrateur de `protect-main`. Seule la
  PR #6 a reçu une relecture (voir `lead_time_heures.tsv`).

Essai volontaire de retour arrière : version défectueuse détectée et version
précédente remise en 19 s au total. C'est un test, pas un temps de restauration
DORA.

Contrôle de la CI : la PR jetable #12, fermée sans fusion, a mis `build-test` et
`staging` en échec (`ci_runs.json`).

Fichiers : `pull_requests.json`, `lead_time_heures.tsv`,
`deploiements_staging.csv`, `ci_runs.json`.
