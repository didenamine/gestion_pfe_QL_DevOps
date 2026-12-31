# DORA : mesure v1 (dépôt didenamine/gestion_pfe_QL_DevOps)

Période : 04/12/2026 → 31/12/2026 inclus (UTC), jour de `v1-final` (37a635f). Relevé fait le 31/12 à 18:03 UTC.
34 PR fusionnées dans `develop` ou `main` ; les PR de livraison #22, #30, #36, #38, #40 et #42 (`develop` → `main`) sont exclues,
ainsi que la PR #35, démonstration volontairement rouge et jamais fusionnée.
Les valeurs v0 viennent du dépôt d'origine, avec une autre équipe et une autre période : la comparaison est indicative.

| Indicateur | v0 (dépôt d'origine) | v1 | Limite |
|---|---|---|---|
| Fréquence de déploiement | 0 traçable | 10 déploiements réussis sur 11 tentatives, soit 2,5 par semaine ; avec un seul déploiement par version livrée, 7 sur 8, soit 1,75 par semaine | Staging, pas une production. Répartis sur deux jours, le 22/12 et le 31/12 ; l'échec est volontaire |
| Lead time | médiane 25,7 h ; max 56 jours | médiane 0,23 h (13,5 min) ; max 532,1 h (22,2 jours) | Premier commit → fusion, pas une mise en production |
| Taux d'échec des changements | 21 à 43 % (proxy) | 17,6 % (6 PR `fix` sur 34) | 5 PR (#3, #4, #7, #8, #9) corrigent des défauts déjà présents en v0 ; #41 corrige notre test de fumée en ligne. Aucune ne répond à une panne due à un déploiement |
| Temps de rétablissement | non mesurable | non mesurable | 21 exécutions du pipeline sur `main`, aucune en échec : rien à rétablir |

## Lecture

- Les 11 tentatives de déploiement :

  | Environnement | Date | Tentatives | Réussies | Source |
  |---|---|---|---|---|
  | Staging local | 22/12 | 4 | 3 | `deploiements_staging.csv` |
  | Staging du pipeline (09363f7, 6fb4db9, 75712e5, 37a635f) | 31/12 | 4 | 4 | déploiements GitHub, environnement `staging` |
  | Staging en ligne, Vercel (6fb4db9, 75712e5, 37a635f) | 31/12 | 3 | 3 | `deploiements_staging.csv`, heure de fin du job |

- `dora.mjs` lit déjà les déploiements GitHub de l'environnement `staging` : ils ne sont pas recopiés dans le CSV, sinon
  ils compteraient deux fois. Il ne lit pas l'environnement `staging-en-ligne`, d'où les trois lignes Vercel ajoutées au CSV.
- 6fb4db9, 75712e5 et 37a635f comptent deux fois, une par environnement. Avec un seul déploiement par version livrée,
  le total serait de 7 réussis sur 8 tentatives, soit 1,75 par semaine.
- Le retour arrière en ligne du 31/12 à 17:37 UTC est un essai prévu : il n'est compté ni comme déploiement, ni comme incident.
- La médiane du lead time décrit surtout des PR ouvertes puis fusionnées en quelques minutes. 9 PR sur 34
  dépassent 24 h (#3, #4, #5, #6, #13, #17, #19, #29, #34), dont 4 dépassent 10 jours (#3, #4, #5, #19).
- Le job « Staging éphémère » de la CI teste le retour arrière : il n'est pas compté comme déploiement.

## Fichiers et commande

`dora.json`, `lead_time_heures.tsv`, `deploiements_staging.csv` (staging local et staging en ligne). Méthode : `docs/mesures/dora-methode.md`.

```bash
node infra/scripts/dora.mjs --repo didenamine/gestion_pfe_QL_DevOps \
  --since 2026-12-04 --until 2026-12-31 --out docs/mesures/v1/dora \
  --deploiements docs/mesures/v1/dora/deploiements_staging.csv
```
