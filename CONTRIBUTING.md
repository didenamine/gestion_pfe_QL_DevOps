# Contribuer à Gestion PFE

Un nouveau développeur doit comprendre ces règles en dix minutes.

## Branches

- `main` : stable et protégée. Aucun push direct ; fusion par pull request uniquement.
- `develop` : intégration. Toute branche de travail part de `develop` et y revient par pull request.
- `feature/<sujet>` et `refactor/<sujet>` : une branche par action du plan, de courte durée.
- `demo/<sujet>` : démonstration d'un pipeline rouge. Jamais fusionnée.

Les tags `v0-baseline` et `v1-final` sont annotés et ne sont jamais déplacés.
Exception du 31/12/2026 : `v1-final` a été reposé une dernière fois sur la version finale de `main`, puis les mesures v1 rejouées.

## Commits (Conventional Commits)

`type(portée): résumé`, avec `type` parmi `fix`, `refactor`, `test`, `ci`, `docs`, `chore`.
Exemple : `ci(pipeline): ajouter le job d'analyse Sonar`.
Aucune fonctionnalité métier nouvelle : le type `feat` n'est donc pas utilisé.

Le préfixe du titre compte : le calcul DORA classe comme correctif toute pull request
dont le titre commence par `fix:` ou `hotfix:`.

## Pull requests

1. Pousser la branche, ouvrir la pull request, remplir le modèle.
2. Une autre personne de l'équipe relit, commente et approuve.
3. Le pipeline doit être vert, étape « Quality Gate » comprise.
4. Fusionner (squash), supprimer la branche.

Une pull request porte une seule intention et reste courte (moins de 400 lignes si possible,
hors rapports de mesure). Chaque fichier a un propriétaire : on ne modifie pas celui d'un
autre membre sans son accord.

## Mesures

Les rapports de `docs/mesures/v0/` sont la référence : ne jamais les modifier à la main.
Les chiffres cités dans la documentation viennent toujours d'un fichier de `docs/mesures/`.

## Secrets

Jamais dans Git. Le fichier `.env` (contenu dans le README, « Installation ») est ignoré. Un secret commité par erreur doit
être révoqué : le retirer dans un commit ultérieur ne l'efface pas de l'historique.

## Usage de l'IA

Déclarer chaque usage dans `docs/IA.md`. Ne présentez jamais un code que vous ne savez pas expliquer.
