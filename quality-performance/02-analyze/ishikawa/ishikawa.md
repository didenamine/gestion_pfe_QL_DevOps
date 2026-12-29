# Diagramme d'Ishikawa — Causes de dégradation de l'efficacité des performances backend

```text
                                    [PERFORMANCE DÉGRADÉE DU BACKEND]
                                                   ▲
   ┌─────────────────┬─────────────────┬───────────┴──────────┬─────────────────┬─────────────────┐
   │ MÉTHODES        │ LOGICIEL        │ DONNÉES              │ RESSOURCES      │ CHARGE          │ MESURE
   ▼                 ▼                 ▼                      ▼                 ▼                 ▼
```

## 1. Méthodes (Algorithmes et requêtes)
- **Boucle N+1 dans `getPendingValidations`** *(Démontrée — H-01)* : une requête `Validation.find()` par tâche `Done` (243 requêtes DB/appel sur Medium, 463 sur Large).
- **Agrégation `$lookup` imbriquée à 3 niveaux dans `getProgress`** *(Démontrée — H-02)* : sous-pipelines corrélés `$expr` sur `sprints -> userstories -> tasks` empêchant l'utilisation efficace d'index.
- **Double récupération redondante dans `makeFullReport`** *(Démontrée — H-05)* : `.populate('sprints')` suivi immédiatement de `Sprint.find({ projectId })`.
- **Absence de pagination sur les listes volumineuses** *(Démontrée — H-05)* : `getAllTasksForCompSupvisor` retourne l'intégralité des tâches (569 Ko sur Medium, 2,61 Mo sur Large).

## 2. Logiciel (Mongoose / Express / Node.js)
- **Hydratation complète Mongoose sans `.lean()`** *(Démontrée — H-05, H-06)* : confirmée par le profil CPU V8 (`Document.init`, `_changeState`, `$__init`, `applyDefaults`, `$toObject` >1 400 ms).
- **Sérialisation JSON & désérialisation BSON coûteuses** *(Démontrée — `cpuprofile`)* : `bson.cjs:deserializeObject` (5,67 % CPU actif) et `express/response.js:stringify` (3,19 % CPU actif).
- **Défaut fonctionnel `MissingSchemaError` sur `/dashboard/*/timeline`** *(Démontrée lors du smoke test)* : `ref: 'Supervisor'` inexistant dans `validation.model.js`.

## 3. Données (Schémas et indexation MongoDB)
- **Absence d'index sur `tasks.userStoryId`** *(Démontrée — H-03)* : seul `{ title: 1, userStoryId: 1 }` existe, provoquant des `COLLSCAN` systématiques sur 18 000 / 119 200 tâches.
- **Absence d'index composé `validations.{taskId, deletedAt, createdAt}`** *(Démontrée — H-01)* : repli sur `deletedAt_1` + `SORT` mémoire.
- **Absence d'index composé `userstories.{sprintId, deletedAt, ...}`** *(Démontrée — H-04)* : repli sur `deletedAt_1` + `SORT` mémoire.
- **Absence d'index `meetings.{projectId, deletedAt, scheduledDate}` et `sprints.{projectId}`** *(Démontrée — H-07, H-08)*.

## 4. Ressources (CPU, RAM, Event Loop, Connexions)
- **Saturation de l'Event Loop sous charge** *(Démontrée)* : latence P50 passant de ~11–15 ms (repos) à 123,87 ms (moy.) / 338,95 ms (max) en `s5_stress`.
- **Saturation du pool de connexions MongoDB** *(Démontrée)* : montée de 9 à 102 connexions en `s5_stress`.
- **Co-localisation CPU/RAM sur une seule machine Windows** *(Probable — facteur environnemental)* : `k6`, `node` et `mongod` partagent les mêmes 8 cœurs logiques.

## 5. Charge (Concurrence et volume)
- **Accumulation en file d'attente au-delà de ~13–14 req/s** *(Démontrée)* : causée par la durée unitaire de `e03` et `e01`, entraînant des timeouts HTTP (30 s) à 60–100 VUs.
- **Sensibilité super-linéaire au volume de données** *(Démontrée)* : `cap_small` (125,38 req/s) → `cap_medium` (13,57 req/s) → `cap_large` (1,36 req/s) → `cap_large_mega` (1,03 req/s).

## 6. Mesure (Conditions expérimentales)
- **Granularité du timer Windows (~15,6 ms)** *(Démontrée)* : plancher artificiel de `monitorEventLoopDelay` au repos.
- **Log synchrone `morgan("combined")`** *(Hypothétique — impact secondaire)* : ajoute une écriture `stdout` par requête HTTP.
