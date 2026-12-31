# Contrat de qualité

Ce que l'équipe mesure sur le backend de Gestion PFE, avec quel outil, et à partir de quel seuil le résultat est
acceptable. Modèle : ISO/IEC 25010:2023. Les tableaux reprennent ceux du chapitre Define du rapport qualité, où
se trouvent les objectifs et les justifications détaillées.

**Modifier un seuil** : par une pull request, dont le message de commit justifie la nouvelle valeur. L'historique Git
de ce fichier et de `docs/quality-gate.json` garde la trace de chaque changement.

## Caractéristiques, mesures et seuils

### Maintenabilité

| Sous-caractéristique | Mesure | Outil | Seuil visé |
|---|---|---|---|
| Modularité | M-01 : Nombre de dépendances circulaires. | Madge | 0 cycle |
| Modularité | M-02 : Nombre de dépendances intermodules. | Madge et analyse du graphe | Mesure descriptive ; toutes les dépendances recensées doivent être identifiées et interprétables. |
| Analysabilité | M-03 : Complexité cognitive maximale et nombre de fonctions dépassant le seuil. | ESLint et eslint-plugin-sonarjs | 15 au maximum par fonction |
| Analysabilité | M-04 : Pourcentage de duplication du code. | jscpd | 3 % au maximum sur le nouveau code |
| Testabilité | M-05 : Couverture des lignes. | c8 | 80 % au minimum sur le nouveau code |
| Testabilité | M-06 : Couverture des branches et des fonctions. | c8 | Mesure descriptive ; progression recherchée entre l'état initial et l'état final. |

### Sécurité

| Sous-caractéristique | Mesure | Outil | Seuil visé |
|---|---|---|---|
| Confidentialité | S-01 : Nombre de routes sensibles accessibles sans autorisation ou avec un rôle non autorisé. | Jest et Supertest | 0 route |
| Confidentialité | S-02 : Nombre de secrets détectés dans les fichiers du dépôt. | secretlint | 0 secret |
| Confidentialité | S-03 : Nombre de réponses de l'API exposant un champ sensible (mot de passe haché, jeton). | Jest et Supertest | 0 réponse |
| Authenticité | S-04 : Pourcentage de requêtes sans jeton, ou avec un jeton invalide ou expiré, rejetées (401) sur les routes protégées. | Jest et Supertest | 100 % |
| Authenticité | S-05 : Pourcentage de points conformes d'une liste de contrôle (hachage des mots de passe, secret non codé en dur, durée d'expiration du jeton) et nombre d'alertes de sécurité du code. | Revue de code avec liste de contrôle et ESLint (eslint-plugin-security) | 100 % des points de la liste ; alertes : mesure descriptive |
| Authenticité | S-06 : Nombre de tentatives de connexion échouées avant blocage. | Jest et Supertest | Blocage avant 10 tentatives (à valider) |

### Fiabilité

| Sous-caractéristique | Mesure | Outil | Seuil visé |
|---|---|---|---|
| Absence de défauts | F-01 : Note de fiabilité (A à E) et nombre de problèmes de fiabilité (bugs). | SonarQube Community | Note A sur le nouveau code ; 0 nouveau bug ; total inférieur à v0 |
| Absence de défauts | F-02 : Densité de bugs (bugs pour 1 000 lignes de code). | SonarQube Community | Inférieure à v0 |
| Absence de défauts | F-03 : Taux de réussite de la suite de tests automatisés. | node:test | 100 % |
| Absence de défauts | F-04 : Nombre d'opérations écrivant dans plusieurs collections sans transaction (tâches, validations, réunions). | Revue de code avec liste de contrôle | 0 sur les opérations critiques |
| Tolérance aux fautes | F-05 : Pourcentage de scénarios de défaillance correctement traités (entrée invalide, identifiant mal formé, doublon, fichier refusé, base indisponible, messagerie indisponible). | node:test et Supertest | 100 % |
| Tolérance aux fautes | F-06 : Code HTTP et temps de réponse d'une requête lorsque la base est arrêtée. | Script shell (arrêt du conteneur MongoDB) et curl | Réponse 503 en moins de 1 s |
| Récupérabilité | F-07 : Temps entre le redémarrage de MongoDB et la première réponse correcte de l'API. | Script shell et point de santé (/health) | Moins de 30 s, sans intervention manuelle |
| Récupérabilité | F-08 : Retour à un état sain après un démarrage dans le désordre (API puis base). | Script shell et Docker Compose | Moins de 30 s, sans intervention manuelle |
| Récupérabilité | F-09 : Taux de réussite du test de fumée exécuté après déploiement. | Pipeline CI/CD et curl sur /health | 100 % ; un échec fait échouer le pipeline |

### Efficacité des performances

| Sous-caractéristique | Mesure | Outil | Seuil visé |
|---|---|---|---|
| Comportement temporel | P-01 : 95e centile (p95) du temps de réponse des endpoints représentatifs. | k6 | 500 ms au maximum |
| Comportement temporel | P-02 : Temps de réponse moyen des endpoints testés. | k6 | Mesure descriptive ; évolution recherchée entre l'état initial et l'état final. |
| Capacité | P-03 : Débit de l'API, exprimé en requêtes par seconde (req/s). | k6 | Mesure descriptive dans des conditions de charge définies ; progression recherchée entre l'état initial et l'état final. |
| Capacité | P-04 : Taux de réponses d'erreur HTTP 5xx pendant les tests de charge. | k6 | 1 % au maximum |
| Utilisation des ressources | P-05 : Consommation CPU et mémoire du processus Node.js. | Docker Stats ou outil système | Mesure descriptive ; consommation à comparer entre l'état initial et l'état final. |

## Seuils appliqués automatiquement par le pipeline

Le Quality Gate lit `docs/quality-gate.json`. Un seuil franchi ou une mesure absente rend le pipeline rouge et
bloque la fusion.

| Règle | Mesure | Seuil | Lien avec le contrat |
|---|---|---|---|
| QG-01 | Couverture de lignes (SonarQube) | ≥ 50 % | M-05 : le contrat vise 80 % sur le nouveau code ; le pipeline contrôle la couverture globale, avec un cliquet fixé 2 points sous la valeur mesurée |
| QG-02 | Bugs (SonarQube) | 0 | F-01 |
| QG-03 | Vulnérabilités de code (SonarQube) | 0 | Complète S-05 |
| QG-04 | Erreurs ESLint | 0 | Hors contrat : non-régression des 20 erreurs relevées en v0 |
| QG-05 | Vulnérabilités npm critiques (production) | 0 | Ligne « Vulnérabilités critiques » du tableau de bord |

D'autres étapes bloquent aussi le pipeline sans passer par ce fichier : tests (F-03), test de fumée (F-09), Gitleaks
et analyse de l'image par Trivy.

Les autres mesures du contrat ne sont pas contrôlées par le pipeline : elles sont relevées sur `v0-baseline` et
`v1-final`, puis comparées dans le rapport et dans `docs/tableau-de-bord.md`.
