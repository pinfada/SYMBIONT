# Travailler sur SYMBIONT

La branche de terrain implémente les étapes 1 à 3 de « La parole tenue ». Lire les trois documents de mission et le suivi avant de modifier le parcours. Le propriétaire décide de la suite après l’essai. [Mission et preuves](docs/mission-parole-tenue/SUIVI.md)

## Entrées livrées

Webpack construit le script de capture, le service worker et le carnet depuis `src/field/`. Le manifeste racine décrit les permissions Chrome. Les sources historiques sous `src/cortex/`, `src/background/`, `src/content/` et `src/popup/` conservent les organes utilisés ou envisagés par l’ancien prototype.

Le registre réside dans `chrome.storage.local`, en clair. Une revérification explicite peut contacter la page déjà visitée. Documenter chaque nouveau flux, la permission demandée et ses conséquences avant de modifier ces limites. Garder les observations privées et les formulations mesurables.

## Vérification

- Installer les dépendances verrouillées avec `npm ci`.
- Construire le paquet Chrome avec `npm run build:full`.
- Exécuter Jest avec `npm test -- --runInBand`.
- Jouer le parcours avec `npm run test:e2e`. Le pilote Linux utilise Python 3, Xvfb, libX11 et libXtst pour ouvrir le popup et accepter la permission dans un écran jetable. Installer Chromium avec `npx playwright install chromium` ou indiquer son exécutable avec `CHROMIUM_PATH`.
- Garder chaque piste sur des fichiers disjoints et la faire relire par le fil Claude prévu dans la mission.

## Conventions du dépôt

Garder TypeScript strict et les propriétés optionnelles exactes. Les alias historiques sont définis dans `tsconfig.json`. Les tests unitaires vont avec le module ou dans `__tests__/`. Les seuils de non-régression exécutés par Jest figurent dans `jest.config.js`. Les objectifs historiques de couverture sont de 80 % globalement, 85 % dans le cœur et 90 % dans les utilitaires.

Pour les modules historiques, réutiliser les mécanismes de gestion des erreurs et de journalisation du dépôt. Ne jamais journaliser de texte de page, de saisie ou de mesure personnelle. Le backend Express/Prisma et le serveur de signalisation possèdent leurs propres points d’entrée et ne sont pas requis pour cet essai Chrome.
