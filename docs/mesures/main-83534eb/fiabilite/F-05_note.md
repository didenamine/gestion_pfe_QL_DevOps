# F-05 — Total corrigé pour main (83534eb)

Le script `f05_scenarios_http.mjs` ne teste pas S5 : il inscrit en dur le
résultat v0 (ECHEC). Le total imprimé dans `F-05_scenarios.txt` (5/6, 83,3 %)
n'est donc pas valable pour main. Ni le script ni la sortie n'ont été modifiés.

S5 est repris de `F-06.txt` : HTTP 503 aux 3 essais, aucun détail interne,
processus toujours actif. Verdict S5 : OK.

| Scénario | v0 | fe0cb03 | 83534eb |
|---|---|---|---|
| S1 Entrée invalide | 400 OK | 400 OK | 400 OK |
| S2 Identifiant mal formé | 500 ECHEC | 500 ECHEC | 404 OK |
| S3 Doublon | 500 ECHEC | 500 ECHEC | 409 OK |
| S4 Fichier refusé | 500 ECHEC | 500 ECHEC | 415 OK |
| S5 Base indisponible (via F-06) | 500 ECHEC | 503 OK | 503 OK |
| S6 Messagerie indisponible | 201 OK | 201 OK | 201 OK |

**Total corrigé : 6/6 (100 %)** — v0 : 2/6 — seuil du contrat : 100 %.

Complément hors décompte : identifiants incorrects, 401 (v0 : 500).
