# F-04 — Écritures multi-collections sans transaction (main 83534eb)

Méthode : identique à v0 (commande grep dans `ecritures.txt`, puis lecture de
chaque fonction). Le motif `runInTransaction` a été ajouté au grep.

| Fonction | Écritures | Transaction |
|---|---|---|
| createTask | Task, UserStory | oui |
| deleteTask | Task, TaskValidator, UserStory | oui |
| validateTaskStatus (branche valide, `applyApprovedStatus`) | Task, TaskHistory, TaskValidator | oui |
| createMeeting | Meeting, Student | oui |

Toutes les écritures de ces fonctions reçoivent la session. Les autres
fonctions des trois fichiers n'écrivent que dans une collection.

**Résultat : 0 opération** (v0 : 4, seuil du contrat : 0).

Preuve par exécution : `npm_test_integration.txt`, 13/13. Sur les services de
fe0cb03, 4 de ces 13 tests échouaient (un par opération).
