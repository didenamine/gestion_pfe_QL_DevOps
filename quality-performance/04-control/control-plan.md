# Plan de Contrôle Continu — Performance Efficiency & Structure OO

## 1. Objectif
Maintenir dans la durée les gains obtenus après la phase IMPROVE et détecter précocement toute régression liée à l'évolution des fonctionnalités, du volume de données ou des requêtes MongoDB.

## 2. Indicateurs à surveiller et seuils proposés
> *Note méthodologique* : les seuils ci-dessous sont des **objectifs opérationnels proposés** pour un jeu *Medium* (35 000+ docs, 10–30 VUs) sur environnement équivalent ; ils sont distincts des valeurs réellement mesurées en CONTROL.

| Indicateur | Sous-caractéristique | Endpoints / Périmètre | Fréquence | Seuil d'alerte proposé | Action corrective |
|---|---|---|---|---|---|
| Latence P95 (`http_req_duration`) | Comportement temporel | Mix 11 endpoints (`s2_normal`) | À chaque release majeure / mensuel | > 250 ms | Vérifier `explain("executionStats")` des requêtes modifiées |
| Latence P95 `GET /api/dashboard/:projectId` | Comportement temporel | `e01_dashboard_progress` | Hebdomadaire / CI perf | > 150 ms | Contrôler l'usage de l'index `{ userStoryId: 1, status: 1 }` |
| Latence P95 `GET /api/dashboard/supervisor/validations/:projectId` | Comportement temporel | `e03_pending_validations` | Hebdomadaire / CI perf | > 200 ms | Vérifier l'absence de N+1 et l'usage de `{ taskId: 1, deletedAt: 1, createdAt: -1 }` |
| Taux d'erreur HTTP | Capacité / Fiabilité | Tous endpoints en `s4_ramp` / `s5_stress` | Mensuel | > 0,5 % | Inspecter logs serveur, timeouts et saturation du pool |
| Plans `COLLSCAN` | Utilisation des ressources | 20 requêtes critiques | À chaque PR modifiant `models/` ou `services/` | ≥ 1 `COLLSCAN` non justifié | Ajouter l'index composé approprié ou revoir le filtre |
| Event Loop Delay P50 | Utilisation des ressources | Serveur Node.js sous charge | En continu (APM/Prometheus) | > 50 ms soutenu | Capturer un `.cpuprofile` via `node:inspector` |
| Mémoire RSS (dérive soak) | Utilisation des ressources | Endurance 3–10 min | Mensuel / pré-release | Croissance > +20 % après warm-up | Capturer un heap snapshot V8 et vérifier les caches/listeners |
| Connexions MongoDB actives | Capacité | `serverStatus.connections.current` | En continu | > 80 % de `maxPoolSize` | Auditer les requêtes lentes bloquant les slots |
| Métriques OO (`CBO`, cycles, `CC`) | Structure / Maintenabilité | `src/` (`analyze-static.mjs`) | À chaque sprint | Nouveau cycle de dépendances ou classe > 25 méthodes | Revue d'architecture ciblée |

## 3. Procédure de contrôle automatisable
1. Vérifier les plans MongoDB via `node quality-performance/04-control/explain-control.mjs` (0 `COLLSCAN` attendu).
2. Exécuter le smoke test de non-régression HTTP (`sync-indexes-and-verify.mjs` ou suite d'intégration).
3. Rejouer `k6-suite.js` en mode `s2_normal` et `s5_stress` sur un jeu *Medium* isolé.
4. En cas de dépassement d'un seuil, ouvrir un ticket de régression performance avec la comparaison `before-after`, le plan `explain` et le profil CPU V8.
