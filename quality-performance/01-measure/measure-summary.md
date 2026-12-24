# Synthèse des Mesures Initiales (Phase MEASURE — `v0-baseline`)

## 1. Métriques Orientées Objet & Structurelles (`src/`)
- **Périmètre** : 98 fichiers JS sous `src/` + `server.js` analysés par AST `espree`.
- **Classes ES6 identifiées** : **22 classes** (74 méthodes constructeur inclus, 68 hors constructeur ; moyenne : **3,36 méthodes/classe**).
- **Spécificité architecturale JavaScript** :
  - **17 classes sur 22 (77,3 %)** sont *stateless* / abstraites / statiques (`0` attribut d'instance `this.*`, ex. `ProjectFacade`, `ProjectFactory`, `TaskFactory`, `TaskStateManager`, `ToDoState`..`DoneState`, `EmailNotificationObserver`, `LogObserver`, `SMSObserver`). La métrique LCOM classique (fondée sur le partage d'attributs d'instance) n'y est pas applicable (`N/A`).
  - **5 classes à état (*stateful*)** : `EventBus` (LCOM1=0, LCOM4=1), `ITaskState` (LCOM1=1, LCOM4=1), `IValidator` (LCOM1=6, LCOM4=3), `CompanyValidator` (LCOM1=3, LCOM4=2), `UniversityValidator` (LCOM1=3, LCOM4=2).
  - **Héritage** : `DIT` max = **2** (`IEventObserver` → `IEmailObserver` → `EmailNotificationObserver`), `NOC` max = **4** (`ITaskState` → 4 états concrets).
  - **WMC & RFC notables** : `ProjectFacade` (WMC_1 = 21 méthodes, WMC_CC = 21, RFC = 42, CBO interne = 5 modules), `ProjectFactory` (WMC_CC = 22, Cognitive = 19, RFC = 16), `IValidator` (WMC_CC = 22, Cognitive = 18, LCOM1 = 6, LCOM4 = 3).
  - **Dépendances & Cycles** : **0 cycle de dépendances** détecté (algorithme de Tarjan sur le graphe ESM).
  - **Fonctions de modules (services/contrôleurs/middlewares)** : 179 fonctions analysées ; les plus complexes structurellement sont `UserStory.service.js:updateUserStory` (CC=28, Cognitive=30), `meeting.service.js:updateMeeting` (CC=14, Cognitive=25), `meeting.service.js:createMeeting` (CC=14, Cognitive=21) et `project.service.js:createProject` (CC=13, Cognitive=20).

## 2. Comportement Temporel (7 scénarios k6 sur Medium — 35 482 docs)
Voir [scenarios-summary.csv](time-behaviour/scenarios-summary.csv) et [endpoints-by-scenario.csv](time-behaviour/endpoints-by-scenario.csv) :
- `s1_baseline_medium` (2 VUs) : 165 req, 0 % erreur, **5,19 req/s**, moy **322,97 ms**, méd **20,21 ms**, P95 **2 264,82 ms**.
  - `e03_pending_validations` : **2 307,64 ms** en moyenne dès 2 VUs !
  - `e01_dashboard_progress` : **1 031,04 ms** en moyenne dès 2 VUs !
- `s2_normal_medium` (10 VUs) : 742 req, 0 % erreur, **12,12 req/s**, moy **626,95 ms**, P95 **4 722,21 ms**.
- `s3_high_medium` (30 VUs) : 874 req, 0 % erreur, **13,94 req/s**, moy **1 732,23 ms**, P95 **14 960,13 ms**.
- `s4_ramp_medium` (0→60 VUs) : 1 248 req, **0,96 % erreur (12 timeouts 30s)**, **12,88 req/s**, moy **2 439,13 ms**, P95 **19 941,26 ms**.
- `s5_stress_medium` (0→100 VUs) : 1 137 req, **7,56 % erreur (86 timeouts 30s)**, **13,33 req/s**, moy **3 900,07 ms**, P95 **30 027,89 ms**.
- `s6_soak_medium` (15 VUs, 180s) : 2 689 req, 0 % erreur, **14,60 req/s**, moy **953,25 ms**, P95 **7 199,37 ms**.
- `s7_concurrency_medium` (40 VUs sans sleep) : 513 req, 0 % erreur, **13,55 req/s**, moy **2 590,66 ms**, P95 **20 878,34 ms**.

## 3. Utilisation des Ressources
Voir [resources-summary.csv](resource-utilization/resources-summary.csv) et [soak-memory-series.csv](resource-utilization/soak-memory-series.csv) :
- **CPU Node.js** : ~22–27 % d'un cœur au repos (surveillance + GC/event loop idle), ~37–41 % en moyenne sur Medium (plafonné par l'attente I/O MongoDB et la saturation synchrone BSON/Mongoose), pics jusqu'à **93,15 %** (`s6`) et **109,54 %** (`cap_small`, haut débit 125 req/s).
- **Mémoire Node.js** : RSS au repos ~120–134 Mo (HeapUsed ~40 Mo). En charge : pic RSS **492,65 Mo** et pic HeapUsed **265,87 Mo** en `s5_stress`. En endurance `s6_soak` (3 min), RSS se stabilise autour de **358–373 Mo** (HeapUsed moyen ~110 Mo, pic 198 Mo) sans dérive monotone (pas de fuite mémoire avérée, mais forte pression d'allocations/GC).
- **Event Loop Delay** : P50 passe de ~11–15 ms (seuil timer Windows) à **123,87 ms** en moyenne (**338,95 ms** max) sous `s5_stress` (pic max **403,18 ms**).
- **Connexions MongoDB** : 9 connexions au repos → **13** (`s2`), **33** (`s3`), **60** (`s4`), **102** (`s5`, saturation du pool Mongoose).
- **Volumes de réponse** : `e09_tasks_compsup` transfère **569 188 o** (~556 Ko) par requête sur Medium et **2 738 434 o** (~2,61 Mo) sur Large.

## 4. Capacité (Multi-volumes à 10 VUs)
Voir [capacity-volumes.csv](capacity/capacity-volumes.csv) :
- **Small (446 docs)** : **125,38 req/s**, moy 17,18 ms, P95 70,77 ms, 0 % erreur.
- **Medium (35 482 docs)** : **13,57 req/s**, moy 568,12 ms, P95 4 244,02 ms, 0 % erreur.
- **Large Primary (228 860 docs)** : **1,36 req/s**, moy 4 939,83 ms, **9,52 % erreur** (`e01` à 20,4 s ; `e03` à >30 s timeout).
- **Large Mega-Project (4 000 tâches dans 1 projet)** : **1,03 req/s**, moy 5 729,91 ms, **18,46 % erreur** (`e01` et `e03` en timeout 100 %).

## 5. Analyse MongoDB (`explain("executionStats")`) & Profilage CPU V8
- **MongoDB** ([explain-medium.csv](mongodb-analysis/explain-medium.csv), [explain-large.csv](mongodb-analysis/explain-large.csv)) :
  - `getProgress` (`Project.aggregate`) : **1 026 ms** (Medium) / **11 501 ms** (Large) à cause des `$lookup` imbriqués sans index sur `tasks.userStoryId` ni `userstories.sprintId`.
  - `getPendingValidations` : `COLLSCAN` sur `tasks` (18 000 / 119 200 docs) + boucle N+1 sur `Validation.find({ taskId, deletedAt: null })` examinant **5 412** (Medium) / **35 760** (Large) clés + `SORT` en mémoire par tâche `Done`.
  - `COLLSCAN` sur `tasks` pour `TasksForUserStory`, `StandbyTasks`, `MakeFullReport` (18 000 / 119 200 docs).
  - `IXSCAN` sous-optimal sur `deletedAt_1` + `SORT` en mémoire pour `UserStory` (`1 800` / `9 800` clés) et `Meeting` (`600` / `2 060` clés).
- **Profilage V8 CPU (`s2_normal_medium_cpuprof`)** ([cpuprofile-summary.json](profiling/s2_normal_medium_cpuprof/cpuprofile-summary.json)) :
  - Durée capturée : `35 114,86 ms` (`14 214,94 ms` CPU actif, `256,90 ms` GC = 1,81 %).
  - Fonctions dominantes : `bson.cjs:deserializeObject` (**805,78 ms**, 5,67 %), `writeBuffer` (715,60 ms, 5,03 %), `mongoose/query.js:exec` (608,37 ms, 4,28 %), `express/response.js:stringify` (454,03 ms, 3,19 %), `defaultPrepareStackTrace` (345,11 ms, 2,43 %), et l'hydratation Mongoose (`Document.init`, `_changeState`, `$__init`, `Document`, `applyDefaults`, `$toObject` totalisant >1 400 ms soit ~10 % du CPU actif).
