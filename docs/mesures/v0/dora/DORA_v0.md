# DORA — état initial (dépôt d'origine MA-Hosni/gestion_PFE)

Période observée : 04/11/2025 → 29/03/2026 (111 commits, 14 PR fusionnées).
Période non couverte : 29/03/2026 → 21/11/2026 (introduction des design
patterns), absente des deux dépôts.

| Indicateur | Valeur v0 | Données | Hypothèse / limite |
|---|---|---|---|
| Fréquence de déploiement | 0 déploiement traçable | gh release list (vide), API deployments = 0, aucun tag | Un éventuel déploiement manuel n'a laissé aucune trace |
| Lead time for changes | Médiane 25,7 h ; max 56 jours ; 4 PR sur 14 > 10 jours | pr_merged.json, lead_time_heures.tsv | Proxy : premier commit de la PR → fusion dans main (pas de production) |
| Change failure rate | 21 % (3/14 PR purement correctives) à 43 % (6/14 en incluant les PR mixtes) | pr_titres.txt | Proxy : part des PR corrigeant un travail antérieur, classées par titre ; sans déploiement, la définition DORA ne s'applique pas strictement |
| Time to restore | Non mesurable | issues.json : 3 issues de test (#18–#20), aucun incident | Aucun enregistrement d'incident |

Observations :
- Les 4 PR les plus lentes (#15, #16, #17, #21) correspondent au travail resté
  en attente pendant l'arrêt de janvier (0 commit).
- PR #6 : « sorry i forgot i m in main (but accept the pr :') ) » — commit fait par
  erreur sur la branche main locale ; la règle de protection a imposé le passage
  par une pull request.
- Les noms de branches ne reflètent pas toujours le contenu (#9 : my-fix-branch,
  ajout de Swagger) ; une même branche (team-d-v2) a servi à trois PR.