# Analyse des Causes Racines (Phase ANALYZE)

## 1. H-01 : Effondrement de `GET /api/dashboard/supervisor/validations/:projectId`
- **Preuve** : 65,43 % du temps d'attente cumulé en `s2_normal_medium`, 100 % des 98 timeouts HTTP (30 s) en `s4_ramp` + `s5_stress`, et timeout 100 % sur `Large` et `Mega-Project`.
- **Cause démontrée** : combinaison multiplicative de :
  1. Un `COLLSCAN` initial sur `tasks` (18 000 / 119 200 docs) faute d'index `{ userStoryId: 1, status: 1 }`.
  2. Une boucle séquentielle `for (const task of doneTasks)` exécutant un `Validation.find({ taskId, deletedAt: null }).sort({ createdAt: -1 }).limit(1)` par tâche `Done` (240 itérations sur Medium, 460 sur Large).
  3. L'absence d'index sur `Validation.taskId` forçant MongoDB à scanner **l'index `deletedAt_1` entier** (5 412 / 35 760 docs) + un `SORT` en mémoire à **chaque itération**.

## 2. H-02 : Latence critique de `GET /api/dashboard/:projectId` (`getProgress`)
- **Preuve** : 27,26 % du temps d'attente cumulé en `s2_normal_medium`, **1 026 ms** en `explain` Medium, **11 501 ms** en `explain` Large, **20,45 s** sous 10 VUs Large et timeout 100 % sur `Mega-Project`.
- **Cause démontrée** : pipeline d'agrégation `$lookup` imbriqué à 3 niveaux (`projects -> sprints -> userstories -> tasks`) utilisant des expressions `$expr` corrélées **sans index** sur `userstories.sprintId` ni `tasks.userStoryId`. Chaque User Story déclenche un scan complet de la collection `tasks`.

## 3. H-03, H-04, H-07, H-08 : Indexation MongoDB insuffisante
- **Cause démontrée** : les modèles `Task`, `UserStory`, `Validation`, `Meeting` et `Sprint` reposaient soit sur des index partiels inutilisés par les requêtes réelles, soit sur `deletedAt_1` (très faible sélectivité puisque la majorité des documents ont `deletedAt: null`), soit sur un index composé dont la clé de tête ne correspondait pas aux filtres (`{ title: 1, userStoryId: 1 }` sur `Task`).

## 4. H-05 & H-06 : Overhead CPU / Mémoire Mongoose et charges utiles volumineuses
- **Preuve** : profil V8 CPU (`s2_normal_medium_cpuprof`) montrant `bson.cjs:deserializeObject` (5,67 %), `mongoose/query.js:exec` (4,28 %), `express/response.js:stringify` (3,19 %), et >1 400 ms cumules en hydratation `Document` Mongoose.
- **Cause démontrée** : absence de `.lean()` et de projections sur les routes de lecture intensives et les middlewares d'authentification (`authenticateToken`, `authorizeStudent`, `authorizeSupervisor`), combinée à un `.populate('sprints')` redondant dans `makeFullReport`.

## 5. Synthèse des priorités
| Priorité | IDs | Action envisagée | Impact attendu | Risque | Effort |
|---|---|---|---|---|---|
| **P1** | H-01, H-02, H-03 | Suppression N+1 (`getPendingValidations`), refonte `getProgress` en requêtes plates + `Map`, index `Task` & `Validation` | Très élevé (>90 % de latence sur `s2`) | Faible (contrats JSON identiques) | Moyen |
| **P2** | H-04, H-05 | Index `UserStory`, suppression `.populate` redondant, `.lean()` + `.select()` sur services de lecture | Élevé (CPU, mémoire, latence) | Faible | Faible |
| **P3** | H-06, H-07, H-08 | `.lean()` + `.select()` sur `auth.middleware.js`, index `Meeting` & `Sprint` | Moyen (toutes routes + réunions/rapports) | Faible | Faible |
