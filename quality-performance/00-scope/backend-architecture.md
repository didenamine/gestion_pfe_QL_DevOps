# Compréhension du projet & Architecture Backend (`v0-baseline`)

## 1. Contexte Git vérifié
- Commit de référence : `5372e3d410a0b11da84d08ea04a1ec9ac25836fa` (`first commit`, tag annoté `v0-baseline` SHA `79a9497990cb81bac1ed4dcbc511f8dfa792f9eb`).
- Branche de travail : `feature/mohamed-amine-yeferni-quality`, créée directement depuis `v0-baseline` sur arbre propre.
- Aucun fichier source (`src/`, `server.js`, `package.json`, `package-lock.json`) n'a été modifié durant la phase MEASURE.

## 2. Stack technique et structure
- **Runtime** : Node.js `v24.19.0` (`"type": "module"`, ESM), npm `11.17.0`.
- **Framework HTTP** : Express `^5.1.0`, middleware `morgan("combined")`, `cors`, `cookie-parser`, `express-rate-limit ^8.1.0`, `multer ^2.0.2`.
- **ODM & Base de données** : Mongoose `^8.18.3`, MongoDB `v8.3.4` (instance locale isolée sur port `27019`, replica set `rs0` pour support des transactions).
- **Point d'entrée** : `server.js` — initialise le bus d'événements (`EventBus` + observateurs), exécute `await connectDB()`, monte Swagger `/docs` puis les routeurs `/api` (`Authentication`, `Team_A`, `Team_B`, `Team_C`, `Team_D`) et `errorMiddleware`.

## 3. Cartographie des couches et modules (`src/`)
- **98 fichiers `.js`** sous `src/` (plus `server.js`), **13 schémas Mongoose**, **68 endpoints HTTP actifs** (voir `endpoint-inventory.csv`).
- Flux d'exécution standard :
  ```text
  Requête HTTP
     ↓ Express middlewares (json, urlencoded, cookieParser, morgan, cors)
     ↓ Routeur module (/api/auth, /api/project, /api/dashboard, /api/user-story, /api/report, /api/tasks, /api/meetings, /api/validations)
     ↓ Middlewares sécurité/validation (authenticateToken -> User.findById, authorizeStudent/Supervisor -> Student/CompSupervisor/UniSupervisor.findOne, validate Joi)
     ↓ Controller (ou ProjectFacade pour Team_A/Team_C)
     ↓ Service métier (requêtes Mongoose, agrégations, StateManager, Factories, Validators)
     ↓ MongoDB (WiredTiger)
     ↓ Réponse JSON (Express res.json)
  ```
- **22 classes ES6** identifiées dans `src/` :
  - `src/events/` (8 classes) : `EventBus`, `IEventObserver`, `IEmailObserver`, `ILogObserver`, `INotificationObserver`, `EmailNotificationObserver`, `LogObserver`, `SMSObserver`.
  - `src/factories/` (2 classes) : `ProjectFactory`, `TaskFactory`.
  - `src/modules/facades/` (2 classes) : `ProjectFacade`, `ArchivableProjectFacade`.
  - `src/states/` (6 classes) : `ITaskState`, `TaskStateManager`, `ToDoState`, `InProgressState`, `StandbyState`, `DoneState`.
  - `src/validators/` (4 classes) : `IValidator`, `ValidatorFactory`, `CompanyValidator`, `UniversityValidator`.

## 4. Parcours sélectionnés pour les mesures (11 endpoints)
Les 4 endpoints historiques demandés existent sur `v0-baseline` et sont inclus avec 7 autres endpoints représentatifs :
1. `e01_dashboard_progress` — `GET /api/dashboard/:projectId` (agrégation `$lookup` 3 niveaux `projects -> sprints -> userstories -> tasks`)
2. `e02_dashboard_projects` — `GET /api/dashboard/projects` (agrégation liste projets d'un encadrant)
3. `e03_pending_validations` — `GET /api/dashboard/supervisor/validations/:projectId` (tâches `Done` + boucle sur `Validation`)
4. `e04_standby_tasks` — `GET /api/dashboard/student/tasks/standby` (tâches `Standby` d'un projet étudiant)
5. `e05_userstory_sprint` — `GET /api/user-story/sprint/:sprintId` (User Stories d'un sprint)
6. `e06_userstory_all` — `GET /api/user-story` (toutes les User Stories du projet)
7. `e07_task_report_project` — `GET /api/tasks/report/:projectId` (rapport complet projet)
8. `e08_task_report_sprint` — `GET /api/tasks/sprintreport/:sprintId` (rapport de sprint)
9. `e09_tasks_compsup` — `GET /api/tasks/compsupervisor/:compSupervisorId` (toutes les tâches d'un encadrant entreprise)
10. `e10_tasks_userstory` — `GET /api/tasks/userstory/:userStoryId` (tâches d'une User Story)
11. `e11_task_by_id` — `GET /api/tasks/:id` (lookup unitaire par `_id`, référence rapide)

> **Anomalie fonctionnelle relevée lors du smoke test** : `GET /api/dashboard/student/timeline` et `GET /api/dashboard/supervisor/timeline` retournent **HTTP 500** sur `v0-baseline` (`MissingSchemaError: Schema hasn't been registered for model "Supervisor"` dans `dashboard.service.js:370` lors du `.populate('validatorId', 'userId')` sur `Validation`). Ces deux routes ont donc été documentées comme défaillantes et remplacées dans la boucle de charge k6 par `e04_standby_tasks` et `e09_tasks_compsup` afin de ne pas biaiser artificiellement le taux d'erreur de performance.
