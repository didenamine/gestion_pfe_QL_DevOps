# F-04 — Écritures multi-collections sans transaction (v0-baseline)

Méthode : liste des fonctions d'écriture (commande dans ecritures_v0.txt),
puis lecture de chaque fonction. Une opération est comptée si elle écrit
dans au moins deux collections sans session MongoDB.
Périmètre : task.service.js, meeting.service.js, validation.service.js.

| # | Fonction | Écritures | Conséquence d'un échec intermédiaire |
|---|---|---|---|
| 1 | createTask | Task.create → UserStory.findByIdAndUpdate | Tâche non rattachée à sa user story |
| 2 | deleteTask | Task.findByIdAndDelete → TaskValidator.deleteMany → UserStory $pull | Demandes de validation orphelines ou référence vers une tâche supprimée |
| 3 | validateTaskStatus (branche valid) | task.save → TaskHistory.create → TaskValidator.findByIdAndDelete | Statut modifié sans historique, ou demande de validation restée en attente |
| 4 | createMeeting | Meeting.create → student.save | Réunion non rattachée à l'étudiant |

Résultat v0 : 4 opérations (seuil du contrat : 0).

## Défauts logiques relevés pendant la revue (indépendants d'une panne)

Contexte : Mongoose 8.18.3, aucun réglage strict/strictQuery dans le code
(comportement par défaut : strict = true, strictQuery = false).

1. createMeeting (meeting.service.js:59-74) : la réunion est créée avant la
   vérification de l'étudiant ; si l'étudiant est introuvable, l'API répond
   404 mais la réunion reste en base.
2. deleteTask (task.service.js:123) : deleteMany filtre sur `task_id` alors
   que le modèle TaskValidator définit `taskId` ; le filtre ne correspond à
   aucun document, les demandes de validation de la tâche supprimée ne sont
   jamais supprimées.
3. validateTaskStatus, branche invalide (task.service.js:208-209) : le code
   affecte `taskValidator.status` alors que le champ du modèle est
   `validatorStatus` ; le champ inconnu est ignoré à l'enregistrement, le
   refus d'une validation n'est pas enregistré et la demande reste
   « in progress ».

Statut : confirmés par lecture du code et du modèle, puis démontrés par
exécution des fonctions de service (D1 = défaut 3, D2 = défaut 2,
D3 = défaut 1) : voir ../F-05-scenarios/F-05_defauts_v0.txt.
