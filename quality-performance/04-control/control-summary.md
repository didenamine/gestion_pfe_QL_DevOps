# Synthèse de la Phase CONTROL — Comparaison Avant / Après

Toutes les mesures CONTROL ont été exécutées sur la même machine, avec les mêmes bases isolées (`small`, `medium`, `large`, **mêmes documents et ObjectIds**), les mêmes scripts `k6 v2.4.0`, et les mêmes scénarios que la phase MEASURE.

## 1. Comportement Temporel (Medium — 35 482 docs)
| Scénario | VUs | Débit Avant (req/s) | Débit Après (req/s) | Gain Débit | Moy Avant (ms) | Moy Après (ms) | Gain Moy | P95 Avant (ms) | P95 Après (ms) | Gain P95 | Erreur Avant → Après |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| `s1_baseline_medium` | 2 | 5,19 | 31,98 | +516,19 % | 322,97 | 11,32 | -96,49 % | 2 264,82 | 29,53 | -98,70 % | 0 % → 0 % |
| `s2_normal_medium` | 10 | 12,12 | 119,65 | +887,21 % | 626,95 | 18,51 | -97,05 % | 4 722,21 | 48,40 | -98,98 % | 0 % → 0 % |
| `s3_high_medium` | 30 | 13,94 | 177,01 | +1 169,80 % | 1 732,23 | 89,89 | -94,81 % | 14 960,13 | 172,89 | -98,84 % | 0 % → 0 % |
| `s4_ramp_medium` | 60 | 12,88 | 169,73 | +1 217,78 % | 2 439,13 | 128,73 | -94,72 % | 19 941,26 | 305,79 | -98,47 % | 0,96 % → 0,00 % |
| `s5_stress_medium` | 100 | 13,33 | 184,55 | +1 284,47 % | 3 900,07 | 276,32 | -92,92 % | 30 027,89 | 587,33 | -98,04 % | 7,56 % → 0,00 % |
| `s6_soak_medium` | 15 | 14,60 | 194,48 | +1 232,05 % | 953,25 | 26,38 | -97,23 % | 7 199,37 | 55,36 | -99,23 % | 0 % → 0 % |
| `s7_concurrency_medium` | 40 | 13,55 | 184,09 | +1 258,60 % | 2 590,66 | 213,94 | -91,74 % | 20 878,34 | 351,76 | -98,32 % | 0 % → 0 % |

## 2. Capacité Multi-Volumes (10 VUs, 35 s)
| Profil | Débit Avant → Après | Gain | Moy Avant → Après (ms) | P95 Avant → Après (ms) | Erreurs Avant → Après |
|---|---|---:|---|---|---|
| `cap_small_primary` (446 docs) | 125,38 → 148,58 req/s | +18,50 % | 17,18 → 6,66 | 70,77 → 13,03 | 0 % → 0 % |
| `cap_medium_primary` (35 482 docs) | 13,57 → 130,03 req/s | +858,22 % | 568,12 → 14,59 | 4 244,02 → 31,33 | 0 % → 0 % |
| `cap_large_primary` (228 860 docs) | 1,36 → 70,76 req/s | +5 102,94 % | 4 939,83 → 69,41 | 30 004,41 → 180,10 | 9,52 % → 0,00 % |
| `cap_large_mega` (4 000 tâches / 1 projet) | 1,03 → 55,02 req/s | +5 241,75 % | 5 729,91 → 103,61 | 30 050,67 → 259,89 | 18,46 % → 0,00 % |

## 3. Utilisation des Ressources & MongoDB
- **Event Loop Delay P50 (`s5_stress`)** : 123,87 ms → 37,98 ms (**-69,34 %**), pic max : 403,18 ms → 125,76 ms (**-68,81 %**).
- **Connexions MongoDB pic (`s5_stress`)** : 102 → 79 (**-22,55 %**).
- **Efficacité CPU par unité de débit (`s5_stress`)** : 2,90 % CPU/(req/s) → 0,62 % CPU/(req/s) (**-78,6 %**). *(Le CPU absolu passe de 38,65 % à 115,22 % d'un cœur car le serveur traite 13,8× plus de requêtes/s au lieu d'attendre MongoDB.)*
- **Mémoire soak (`s6_soak`, 180s)** : plateau stable RSS ~374–375 Mo (mid=373,76 / late=374,96 Mo), `heapUsed` moyen stable à 111,05 Mo (fin = 65,75 Mo), aucune fuite mémoire sur 35 098 requêtes.
- **Compromis stockage index** : +6 index MongoDB (37 → 43 index) : taille index `Large` passant de 12,51 Mo à 15,03 Mo (+20,1 %).
- **Plans `explain("executionStats")`** : **0 `COLLSCAN`** sur les 20 requêtes (contre 5 `COLLSCAN` en baseline). `getProgress` (`Task.aggregate` couvert) : 1 026 ms → 5 ms (Medium), 11 501 ms → 2 ms (Large).

## 4. Métriques Orientées Objet (Recalcul CONTROL)
- **Strictement inchangées** (aucune modification artificielle des 22 classes ES6) : 22 classes, 74 méthodes (moyenne 3,36), 17 classes *stateless*, 5 classes *stateful*, `DIT` max = 2, `NOC` max = 4, **0 cycle de dépendances**, 179 fonctions de modules.

## 5. Non-Régression
- `npm test` : 6/6 tests unitaires passés.
- Smoke test HTTP (`19` endpoints) : 19/19 statuts identiques et 19/19 tailles de réponses JSON exactement identiques à `v0-baseline`.
- Fichier complet des 407 comparaisons : [before-after-comparison.csv](before-after-comparison.csv).
