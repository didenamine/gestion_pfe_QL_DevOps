# Analyse des Métriques Orientées Objet & Relation avec les Hotspots

## 1. Constats principaux sur les 22 classes ES6 (`src/`)
- **Distribution des méthodes** : 74 méthodes au total (moyenne 3,36/classe), mais fortement asymétrique : `ProjectFacade` concentre **21 méthodes** (28,4 % des méthodes de classes) et `RFC = 42`, `CBO interne = 5`.
- **Héritage maîtrisé** : `DIT` max = **2** (chaîne Observer `IEventObserver -> IEmailObserver -> EmailNotificationObserver`), `NOC` max = **4** (`ITaskState` -> 4 états).
- **Cohésion (`LCOM1` / `LCOM4`)** :
  - 17/22 classes sont sans état d'instance (*stateless* / abstraites / statiques) — le pattern JavaScript dominant dans ce projet est fonctionnel/modulaire plutôt qu'orienté objet classique.
  - Les 5 classes à état montrent une cohésion parfaite pour `EventBus` (`LCOM1=0, LCOM4=1`) et `ITaskState` (`LCOM1=1, LCOM4=1`), et une faible cohésion modérée sur `IValidator` (`LCOM1=6, LCOM4=3`) et ses deux sous-classes `CompanyValidator`/`UniversityValidator` (`LCOM1=3, LCOM4=2`), expliquée par la méthode utilitaire pure `getType()` qui ne lit pas `this.supervisorId`.
- **Dépendances & Cycles** : **0 cycle** détecté dans le graphe ESM (`src/` + `server.js`).

## 2. Relation avec les hotspots de performance (distinction rigoureuse)
- **Aucun des deux hotspots critiques (`H-01` `getPendingValidations` et `H-02` `getProgress`) n'est une classe ES6.** Ce sont des fonctions asynchrones exportées par le module `src/modules/Team_A/services/dashboard.service.js` dont la complexité cyclomatique est faible (`CC = 6` pour `getPendingValidations`, `CC = 5` pour `getProgress`).
- À l'inverse, `UserStory.service.js:updateUserStory` est la fonction la plus complexe statiquement (`CC = 28, Cognitive = 30`), et `ProjectFacade` a le plus grand `WMC`/`RFC`, mais **ni l'un ni l'autre n'explique la lenteur mesurée** (de simples délégations `async` dans `ProjectFacade` ont un coût négligeable à l'exécution).
- **Décision méthodologique** : conformément aux règles scientifiques (pas de refactoring artificiel uniquement pour améliorer une métrique statique), **aucune modification artificielle des 22 classes ES6 n'est justifiée** dans la phase IMPROVE. Les métriques OO seront toutefois recalculées en CONTROL pour vérifier la non-régression structurelle.
