# Synthèse de la Phase ANALYZE

L'analyse croisée des mesures temporelles (`k6`), des plans MongoDB (`explain("executionStats")`), des ressources Node.js et du profil CPU V8 établit que **92,69 % du temps d'attente HTTP en charge normale (`s2_normal_medium`)** et **100 % des 98 timeouts en stress/montée en charge** proviennent de deux endpoints :
1. **`GET /api/dashboard/supervisor/validations/:projectId` (H-01)** : **65,43 %** du temps cumulé en `s2` (N+1 sur `Validation` sans index + `COLLSCAN` sur `Task`).
2. **`GET /api/dashboard/:projectId` (H-02)** : **27,26 %** du temps cumulé en `s2` (agrégation `$lookup` 3 niveaux sans index sur `userstories.sprintId` ni `tasks.userStoryId`).

Le volume réseau est dominé à **81,37 %** par `GET /api/tasks/compsupervisor/:compSupervisorId` (569 Ko Medium / 2,61 Mo Large) et `GET /api/tasks/report/:projectId` (86,7 Ko Medium).
Au niveau CPU Node.js, l'hydratation complète des documents Mongoose (sans `.lean()`) et la sérialisation/désérialisation BSON/JSON représentent la part dominante du temps actif.

Le plan d'action IMPROVE cible exclusivement ces causes démontrées (**P1 : H-01, H-02, H-03** ; **P2 : H-04, H-05** ; **P3 : H-06, H-07, H-08**), sans refactoring artificiel des classes ES6.
