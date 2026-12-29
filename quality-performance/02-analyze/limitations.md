# Limites Expérimentales et Méthodologiques

1. **Co-localisation** : `k6`, Node.js et `mongod` s'exécutent sur la même machine Windows (8 threads, 15,79 Go RAM). Les valeurs absolues de latence et de débit dépendent donc du matériel partagé ; en revanche, les **comparaisons relatives avant/après** sur la même machine restent valides.
2. **Requêtes en lecture seule pendant la charge k6** : afin d'éviter la dérive de cardinalité des collections entre scénarios et le déclenchement de `express-rate-limit` sur `/api/auth/login`, la boucle k6 teste 11 endpoints `GET` avec JWT pré-générés en `setup()`.
3. **Endpoints `/api/dashboard/*/timeline` exclus de k6** : ils lèvent systématiquement HTTP 500 sur `v0-baseline` (`MissingSchemaError: Schema hasn't been registered for model "Supervisor"`).
4. **Granularité timer Windows** : `monitorEventLoopDelay` mesure un plancher d'environ 10,9–15,6 ms au repos lié au tick OS Windows.
5. **Reproductibilité `explain`** : `Project.aggregate (getProgress)` retourne dans `explain("executionStats")` le stage racine `$cursor` (1 doc retourné sur `_id_`), tandis que le coût réel des sous-pipelines `$lookup` se lit dans `executionTimeMillis` (1 026 ms Medium, 11 501 ms Large).
6. **Métriques CK en JavaScript** : 17 des 22 classes étant *stateless* (patrons Factory, State, Facade, Observer), la métrique LCOM classique ne s'y applique pas (`N/A`).
