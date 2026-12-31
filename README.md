# Gestion PFE - Backend

Backend Express/MongoDB pour une application de suivi de PFE inspiree de Jira :
projets, sprints, user stories, taches, validations par encadrants, reunions,
versions de rapports et dashboard d'avancement.

## Sommaire

- [Contexte](#contexte)
- [Stack technique](#stack-technique)
- [Fonctionnalites](#fonctionnalites)
- [Architecture](#architecture)
- [Design patterns et principes](#design-patterns-et-principes)
- [Structure du projet](#structure-du-projet)
- [Installation](#installation)
- [Regles de contribution et de branches](#regles-de-contribution-et-de-branches)
- [Execution et tests](#execution-et-tests)
- [Docker Compose](#docker-compose-application-et-mongodb)
- [Pipeline, securite et deploiement](#pipeline-securite-et-deploiement)
- [Staging local et deploiement](#staging-local-et-deploiement)
- [Documentation](#documentation)

## Contexte

Le projet couvre le suivi complet d'un stage PFE :

- un etudiant cree et gere son projet, ses sprints, ses user stories, ses taches,
  ses reunions et ses rapports ;
- un encadrant entreprise consulte l'avancement et valide/invalide les taches ;
- un encadrant universitaire consulte l'avancement, valide/invalide les taches et
  valide le contenu des reunions.

## Stack technique

- **Runtime** : Node.js avec modules ES
- **Framework API** : Express.js
- **Base de donnees** : MongoDB avec Mongoose
- **Authentification** : JWT, hash de mots de passe avec bcrypt/bcryptjs
- **Validation d'entrees** : Joi via un middleware commun
- **Upload** : Multer pour les rapports
- **Documentation API** : Swagger UI sur `/docs`
- **Tests** : `node:test`
- **Lint** : ESLint

## Fonctionnalites

- Authentification et gestion des utilisateurs :
  inscription et connexion des etudiants, encadrants entreprise et encadrants
  universitaires, verification email, reset password, JWT access/refresh tokens.
- Projets et contributeurs :
  creation, lecture, modification, suppression logique, ajout/retrait de
  contributeurs et recherche d'etudiants sans projet.
- Sprints :
  creation dans la periode du projet, modification, suppression logique et
  reordonnancement.
- User stories :
  CRUD, rattachement a un sprint, contraintes de dates et story points.
- Taches :
  CRUD partiel, workflow de statuts, demandes de changement de statut,
  validation par encadrant, historique des changements et rapports projet/sprint.
- Rapports :
  upload de versions, consultation par etudiant ou encadrant, unicite des
  versions par projet, suppression logique.
- Reunions et validations :
  planification, compte rendu, validation universitaire du contenu, validations
  de taches liees ou hors reunion.
- Dashboard :
  progression projet, timeline et vues superviseur/etudiant.

## Architecture

L'application est organisee par modules fonctionnels dans `src/modules/`.
Chaque module suit une separation simple :

- `routes/` expose les endpoints Express et applique les middlewares.
- `controllers/` traduit HTTP vers les services.
- `services/` porte les regles metier et l'orchestration Mongoose.
- `models/` contient les schemas Mongoose.
- `validators/` contient les schemas Joi.
- `index.js` monte les routes du module.

Les elements transverses sont isoles hors modules :

- `src/shared/` : configuration, connexion DB, middlewares, email service et
  templates.
- `src/factories/` : creation controlee des entites metier.
- `src/states/` : workflow de statuts de tache.
- `src/validators/` : strategies de validation superviseur.
- `src/events/` : bus d'evenements et observers.
- `src/modules/facades/` : facade applicative autour des workflows projet.
- `src/repositories/` : interfaces de repository preparees pour l'inversion de
  dependance.

Les routes sont montees dans `server.js` avec le prefixe `/api` :

- `/api/auth`
- `/api/project`
- `/api/project/sprints`
- `/api/dashboard`
- `/api/user-story`
- `/api/report`
- `/api/tasks`
- `/api/meetings`
- `/api/validations`

## Design Patterns Et Principes

### Factory Method

Les factories centralisent la creation et les invariants de base des objets :

- `src/factories/ProjectFactory.js`
  - `create()` pour les projets ;
  - `createSprint()` pour les sprints, avec verification des dates par rapport
    au projet ;
  - `createReport()` pour les versions de rapport.
- `src/factories/TaskFactory.js`
  - `createUserStory()` pour les user stories ;
  - `create()` fournit la meme logique de creation controlee pour les taches.

Elles evitent de disperser les validations de construction dans les services.
Aujourd'hui, `ProjectFactory` est utilisee par les services projet, sprint et
rapport, tandis que `TaskFactory.createUserStory()` est utilisee par le service
des user stories.

### State Pattern

Le workflow des taches est gere dans `src/states/` :

- `ITaskState` definit le contrat commun ;
- `ToDoState`, `InProgressState`, `StandbyState`, `DoneState` representent les
  etats concrets ;
- `TaskStateManager` joue le role de contexte et controle les transitions.

Transitions autorisees :

```text
ToDo -> InProgress
InProgress -> Standby
InProgress -> Done
Standby -> InProgress
Done -> aucun changement
```

Le service de taches valide la transition avant de creer une demande de
validation, puis applique reellement la transition uniquement apres validation
d'un encadrant.

### Facade

`src/modules/facades/ProjectFacade.js` fournit une entree simplifiee pour les
workflows projet :

- creation de projet ;
- ajout de sprint ;
- creation de tache ;
- validation de statut ;
- generation de rapport ;
- operations de consultation, mise a jour, suppression et contribution.

Les controllers appellent la facade pour eviter de connaitre directement tous
les services impliques.

### Strategy + Factory

La validation par encadrant utilise une strategie par role :

- `IValidator` definit l'algorithme commun de validation ;
- `CompanyValidator` gere les regles de l'encadrant entreprise ;
- `UniversityValidator` gere les regles de l'encadrant universitaire ;
- `ValidatorFactory` choisit la strategie selon le role (`CompSupervisor` ou
  `UniSupervisor`).

Ce design applique le polymorphisme GRASP et prepare l'ajout de nouveaux types
de validateurs sans modifier les services de taches ou de validations.

### Observer

Le module d'authentification ne contacte plus directement le service email.
Il publie des evenements via `src/events/EventBus.js` :

- `USER_REGISTERED`
- `EMAIL_VERIFICATION_REQUESTED`
- `PASSWORD_RESET_REQUESTED`

`EmailNotificationObserver` ecoute ces evenements et delegue l'envoi au service
email. Le demarrage des observers se fait dans `server.js`.

### ISP, DIP et LSP

- Les interfaces d'observers (`IEmailObserver`, `ILogObserver`,
  `INotificationObserver`) separent les contrats au lieu d'imposer une grosse
  interface unique.
- `IProjectRepository` et `IUserRepository` documentent les contrats attendus
  pour isoler les services de details de persistence quand des implementations
  concretes seront ajoutees.
- `tests/taskStateLsp.test.js` verifie que tous les etats concrets restent
  substituables a `ITaskState` et que `TaskStateManager` refuse les transitions
  invalides.

### Contraintes OCL

Certaines regles metier sont formalisees comme contraintes OCL puis appliquees
dans le code :

- une user story doit avoir `dueDate > startDate` ;
- `storyPointEstimate` doit appartenir a la suite `{1, 2, 3, 5, 8, 13}` ;
- un sprint doit rester dans la periode de son projet.

## Structure Du Projet

```text
.
├── server.js
├── package.json
├── docs/
│   ├── Cahier de charges 2025-2026.pdf
│   └── Class diagram.png
├── tests/
│   └── taskStateLsp.test.js
└── src/
    ├── events/
    │   ├── EventBus.js
    │   ├── interfaces/
    │   └── observers/
    ├── factories/
    │   ├── ProjectFactory.js
    │   └── TaskFactory.js
    ├── modules/
    │   ├── Authentication/
    │   ├── Team_A/
    │   ├── Team_B/
    │   ├── Team_C/
    │   ├── Team_D/
    │   └── facades/
    ├── repositories/
    ├── shared/
    │   ├── config/
    │   ├── db/
    │   ├── middlewares/
    │   ├── services/
    │   └── utils/
    ├── states/
    └── validators/
```

## Installation

### Prerequis

- Node.js 22 (version fixee dans `.nvmrc`)
- npm
- MongoDB en replica set (l'application utilise des transactions), local ou distant

### Etapes

```bash
npm install
```

Creer un fichier `.env` a la racine :

```env
NODE_ENV=development
PORT=3000
MONGO_URI=mongodb://localhost:27017/gestion_pfe
JWT_SECRET=change_me
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d
BCRYPT_SALT_ROUNDS=12
CORS_ORIGIN=http://localhost:5173
NODEMAILER_EMAIL=
NODEMAILER_PASSWORD=
APP_NAME=PFE Management System
FRONTEND_URL=http://localhost:5173
EMAIL_FROM_NAME=PFE Management Team
```

## Regles De Contribution Et De Branches

`main` est protegee et `develop` sert d'integration. Une branche `feature/*` ou
`refactor/*` par action, des messages au format Conventional Commits, une pull
request relue par un autre membre et un pipeline vert avant la fusion. Le detail
est dans [CONTRIBUTING.md](CONTRIBUTING.md), et l'usage de l'IA se declare dans
[docs/IA.md](docs/IA.md).

## Execution Et Tests

Demarrer en developpement :

```bash
npm run dev
```

Demarrer en mode standard :

```bash
npm start
```

Lancer les tests unitaires (aucune base de donnees requise) :

```bash
npm test
npm run test:unit
```

Generer les rapports de couverture et JUnit :

```bash
npm run cov:unit
npm run cov:integration
```

Les rapports sont produits dans `coverage/unit/lcov.info`,
`coverage/integration/lcov.info`, `reports/unit-junit.xml` et
`reports/integration-junit.xml`.

Lancer ESLint ou produire son rapport JSON :

```bash
npm run lint
npm run lint:report
```

Lancer les tests d'integration (MongoDB en replica set sur le port 27017, base
`gestion_pfe_itest` videe a chaque execution) :

```bash
npm run test:integration
```

Le pipeline GitHub Actions rejoue ces controles : voir
[Pipeline, securite et deploiement](#pipeline-securite-et-deploiement).
Pour une analyse sur un serveur SonarQube local, avec `SONAR_TOKEN` dans l'environnement :

```bash
scripts/sonar_gate.sh
```

## Quality Gate

Les seuils sont definis dans `docs/quality-gate.json` (reference :
[docs/contrat-qualite.md](docs/contrat-qualite.md)) et appliques par `infra/scripts/quality-gate.mjs`.
Le gate est fail-closed : une mesure absente fait echouer la regle.

```bash
npm run quality-gate
```

| Regle | Mesure | Seuil |
|---|---|---|
| QG-01 | Couverture de lignes (SonarQube) | >= 50 |
| QG-02 | Bugs de fiabilite (SonarQube) | <= 0 |
| QG-03 | Vulnerabilites de code (SonarQube) | <= 0 |
| QG-04 | Erreurs ESLint | <= 0 |
| QG-05 | Vulnerabilites npm critiques (production) | <= 0 |

Le script attend dans `reports/` les fichiers `sonar-metrics.json`,
`eslint.json` et `npm-audit.json` (et `image.json` si une mesure de taille
d'image est fournie). Les seuils QG-01 et QG-02 sont cales sur les valeurs
mesurees en v1. Changer un seuil passe par une pull request qui le justifie.

## Docker Compose (Application Et MongoDB)

Seul Docker (avec Compose v2) est requis sur le poste : ni Node.js ni MongoDB. Sous
Windows, lancer les commandes dans Git Bash.

```bash
bash infra/scripts/bootstrap.sh
curl http://localhost:3000/health
```

`bootstrap.sh` cree `.env` a partir de `.env.example` avec un `JWT_SECRET`
aleatoire (un `.env` existant est conserve), construit l'image, demarre la pile
decrite par `compose.yaml` et attend que tout soit sain. Avec `--no-start`, il
prepare seulement `.env`.

- **`/health`** : 200 et `"db":"up"` si MongoDB repond, 503 et `"db":"down"` sinon.
  Avec `APP_VERSION`, la reponse contient aussi la version deployee.
- **MongoDB** tourne en replica set `rs0` a un noeud, initialise par le
  healthcheck, car l'inscription utilise des transactions. Il n'est publie que sur
  `127.0.0.1` et n'a pas d'authentification : usage local uniquement.
- **Image** : multi-stage, sur Node.js 22 Alpine, executee par l'utilisateur `node`.
- **Ports** : `APP_PORT` et `MONGO_PORT` dans `.env` si 3000 ou 27017 est occupe.
- **Volumes** : `mongo_data` et `mongo_config` (base), `uploads_data` (rapports).

| Action | Commande |
|---|---|
| Etat et journaux | `docker compose ps`, `docker compose logs app` |
| Arreter en gardant les donnees | `docker compose down` |
| Sauvegarder la base dans `backups/` | `bash infra/scripts/mongo-backup.sh` |
| Restaurer une sauvegarde | `docker compose exec -T mongo mongorestore --archive --gzip --drop < backups/<fichier>` |
| **Destructif** : tout supprimer, volumes compris | `bash infra/scripts/reset.sh` (demande de taper `OUI`) |

`docker compose` utilise `compose.yaml` par defaut. Le staging ci-dessous garde son
propre fichier, `docker-compose.yml`, et ses propres volumes.

Dans la CI, le workflow `image.yml` reconstruit et demarre cette pile sur une
machine neuve, puis publie l'image testee (`image-tar`) et sa taille
(`report-image`). Mesure locale : `infra/scripts/measure/30-image.sh`.

## Pipeline, Securite Et Deploiement

`.github/workflows/pipeline.yml` se lance a chaque pull request, a chaque push sur
`develop` ou `main`, et a la main depuis l'onglet Actions.

| Etape | Contenu | Bloquant |
|---|---|---|
| Build et packaging | installation, chargement de l'application, artefact `build-artifact` | oui |
| Lint, tests unitaires et de securite, tests d'integration | ESLint, `node:test`, Jest, MongoDB en replica set, couverture publiee | oui |
| Securite | `npm audit` (regle QG-05) et Gitleaks sur tout l'historique | oui |
| Analyse statique | SonarQube, demarre dans le runner | par les seuils |
| Staging ephemere | `scripts/deploy.sh`, puis retour arriere verifie avec une image defectueuse | oui |
| Image et scan | image multi-stage, pile Compose, Trivy (CRITICAL corrigeable) | oui |
| **Quality Gate** | toutes les etapes ci-dessus ; check exige pour fusionner dans `main` | oui |
| CD, sur `main` seulement | publication dans GHCR, deploiement en staging, test de fumee | oui |

Le CD ne reconstruit rien : il publie l'image testee et scannee par le pipeline.

- `ghcr.io/didenamine/gestion_pfe_ql_devops:sha-<7>` : le commit ;
- `...:1.0.<n>` : le numero d'execution du pipeline ;
- `...:staging` : la derniere version qui a passe le test de fumee.

Chaque deploiement est enregistre dans l'environnement GitHub `staging`, lu par
`infra/scripts/dora.mjs`. Le runner est detruit a la fin : ce staging verifie la
livraison, mais ne reste pas en ligne.

### Staging en ligne (Vercel)

Si la variable de depot `VERCEL_URL` existe, le CD deploie ensuite la meme image sur Vercel,
relance le test de fumee sur l'adresse publique et revient a la version precedente en cas
d'echec. Sans cette variable, l'etape est sautee.

| Ou | Nom | Valeur |
|---|---|---|
| GitHub, variables | `VERCEL_URL`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID` | adresse publique (sans `/` final) et identifiants du projet |
| GitHub, secrets | `VERCEL_TOKEN` | jeton cree dans le compte Vercel |
| Vercel | `MONGODB_URI` | ajoutee par l'integration MongoDB Atlas |
| Vercel | `JWT_SECRET` | valeur aleatoire (`openssl rand -hex 32`) |
| Vercel | `PORT=3000`, `DB_NAME=gestion_pfe`, `TRUST_PROXY=1`, `NODE_ENV=production` | reglages |
| Vercel | `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN`, `BCRYPT_SALT_ROUNDS`, `CORS_ORIGIN` | comme dans `.env.example` |

Limites : les fichiers deposes dans `uploads/` ne sont pas conserves, et la premiere requete
apres une periode d'inactivite est plus lente.

Aucun secret n'est stocke dans le depot. GHCR utilise le jeton temporaire du workflow,
et `deploy.sh` cree un `JWT_SECRET` aleatoire.

## Staging Local Et Deploiement

Le staging tourne sur le poste local avec Docker Compose (API sur le port 3001,
MongoDB 7.0 en replica set, non expose). Ce n'est pas un serveur distant.

```bash
scripts/deploy.sh
```

Le script cree `.env.staging` au premier lancement (secret aleatoire, fichier
ignore par Git), construit une image etiquetee avec le commit, la demarre et
lance `scripts/smoke_test.sh`. En cas d'echec, il remet l'image precedente.
Chaque deploiement est ajoute a `deploiements/staging.csv`.

Deployer une image deja publiee, ou revenir a une version precise, sans rien
reconstruire :

```bash
IMAGE_REF=ghcr.io/didenamine/gestion_pfe_ql_devops:sha-<7> scripts/deploy.sh
```

Verifier le retour arriere sur un staging en service :

```bash
infra/scripts/verify-rollback.sh
```

Arreter le staging en gardant ses donnees :

```bash
ENV_FILE=.env.example docker compose -f docker-compose.yml down
```

## Documentation

- Swagger UI : `http://localhost:3000/docs` si `PORT=3000`
- Cahier des charges : `docs/Cahier de charges 2025-2026.pdf`
- Diagramme de classe : `docs/Class diagram.png`

Les fichiers uploades des rapports sont stockes sous `uploads/reports/`.
