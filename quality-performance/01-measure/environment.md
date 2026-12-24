# Environnement et Protocole Expérimental — Phase MEASURE

## 1. Machine et logiciels
- **OS** : Windows 11/10 (`win32`, release `10.0.26300`, `x64`)
- **CPU** : `11th Gen Intel(R) Core(TM) i5-11320H @ 3.20GHz` (8 processeurs logiques)
- **RAM** : `15.79 Go` totale (`~3.87 Go` libres au démarrage de la session)
- **Node.js** : `v24.19.0` | **npm** : `11.17.0`
- **Express** : `^5.1.0` | **Mongoose** : `^8.18.3`
- **MongoDB** : `mongod.exe v8.3.4` (instance locale dédiée, port `27019`, replica set `rs0`, `--wiredTigerCacheSizeGB 1`, `--dbpath C:\Users\yefer\Desktop\qualité - project\.bench-mongo\data`)
- **Outil de charge** : `k6 v2.4.0` (`windows/amd64`)
- **Outil AST** : `espree` (issu de `eslint ^9.36.0` installé via `npm ci`)
- **Sonde Node.js non intrusive** : `--import probe-preload.mjs` (`process.memoryUsage()`, `process.cpuUsage()`, `perf_hooks.monitorEventLoopDelay({ resolution: 10 })`, `admin().command({ serverStatus: 1 })`) + `node:inspector` (`Profiler.start/stop`, intervalle `1000 µs`).

## 2. Jeux de données isolés (`seed-datasets.mjs`)
| Profil | Base MongoDB | Projets | Sprints | User Stories | Tâches | Validations | TaskHistories | Meetings | Reports | Total Docs | Taille données (BSON) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| **Small** | `gestion_pfe_bench_small` | 2 | 8 | 40 | 200 | 64 | 104 | 10 | 6 | **446** | 104 576 o |
| **Medium** | `gestion_pfe_bench_medium` | 30 | 180 | 1 800 | 18 000 | 5 412 | 9 000 | 600 | 300 | **35 482** | 8 214 497 o |
| **Large** | `gestion_pfe_bench_large` | 101 *(dont 1 Mega)* | 810 | 9 800 | 119 200 *(4 000 dans Mega)* | 35 760 | 59 600 | 2 060 | 1 025 | **228 860** | 52 843 804 o |

## 3. Scénarios exécutés
1. `s0_smoke_small` : Validation fonctionnelle (2 VUs, 10s, Small).
2. `s1_baseline_medium` : Référence faible charge (2 VUs, 30s, Medium).
3. `s2_normal_medium` : Charge normale (ramp 0→10→0 VUs, 60s, Medium) + run dédié `s2_normal_medium_cpuprof` pour capture `.cpuprofile`.
4. `s3_high_medium` : Charge élevée (ramp 0→30→0 VUs, 60s, Medium).
5. `s4_ramp_medium` : Montée progressive (0→10→25→40→60→0 VUs, 90s, Medium).
6. `s5_stress_medium` : Stress (0→50→80→100→0 VUs, 60s + drain, Medium).
7. `s6_soak_medium` : Endurance longue durée (15 VUs constants, 180s, Medium).
8. `s7_concurrency_medium` : Concurrence sans temps de réflexion (`sleep` désactivé, 40 VUs constants, 30s, Medium).
9. `cap_*` (Capacité / Volume de données) : Profil `cap_volume` (10 VUs, 35s) rejoué sur `cap_small_primary`, `cap_medium_primary`, `cap_large_primary` et `cap_large_mega`.

## 4. Limites expérimentales documentées
- Co-localisation sur une seule machine Windows (`k6`, `node`, `mongod` partagent les 8 cœurs logiques et la RAM).
- `monitorEventLoopDelay` au repos affiche ~10,9 à 15,5 ms en raison de la granularité par défaut du timer OS Windows (~15,6 ms). Les valeurs élevées sous charge (`>100 ms`) traduisent un blocage réel de l'event loop.
- Les requêtes testées en charge k6 sont exclusivement des requêtes de lecture authentifiées (`GET` avec JWT pré-généré en `setup()` afin de ne pas déclencher `express-rate-limit` sur `/api/auth/login` ni altérer la cardinalité des jeux de données).
- `morgan("combined")` écrit chaque ligne HTTP sur `stdout` (redirigé vers fichier log), ce qui ajoute un léger coût I/O fidèle au comportement de production de `server.js`.
