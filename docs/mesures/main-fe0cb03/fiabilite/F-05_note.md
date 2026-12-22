# F-05 — Total corrigé pour main (fe0cb03)

Le script `f05_scenarios_http.mjs` ne teste pas S5 : il inscrit en dur le
résultat v0 (ECHEC, HTTP 500, 30 010 ms). Le total imprimé dans
`F-05_scenarios.txt` (2/6, 33,3 %) n'est donc pas valable pour main.
Ni le script ni la sortie brute n'ont été modifiés.

S5 est repris de la mesure F-06 (`F-06.txt`) : HTTP 503 aux 3 essais
(1,1 à 1,9 ms), aucun détail interne dans la réponse, processus toujours
actif. Verdict S5 : OK.

| Scénario | Attendu | Obtenu | Détail interne | Verdict |
|---|---|---|---|---|
| S1 Entrée invalide | 400 | 400 | non | OK |
| S2 Identifiant mal formé | 400/404 | 500 | oui | ECHEC |
| S3 Doublon | 409 | 500 | non | ECHEC |
| S4 Fichier refusé | 400/415 | 500 | non | ECHEC |
| S5 Base indisponible (via F-06) | 503 | 503 | non | OK |
| S6 Messagerie indisponible | 201 | 201 | non | OK |

**Total corrigé : 3/6 (50 %)** — v0 : 2/6 (33,3 %) — seuil du contrat : 100 %.

Complément hors décompte : identifiants incorrects, attendu 401, obtenu 500
(identique à v0).
