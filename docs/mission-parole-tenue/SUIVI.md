# La parole tenue · plan de terrain du 14 décembre 2026

**Décision à prendre après deux semaines.** Le propriétaire et deux volontaires obtiennent-ils chacun au moins une pièce utile en quinze jours ? L’essai porte sur la mémoire des engagements. L’hôte choisit chaque boutique et chaque revérification.

**Base vérifiée.** La branche de mission part de `origin/main` à `78a6ddf`. Écart avec l’état des lieux : le commit de calibration `1e04760` est déjà un ancêtre de main, avec un arbre identique. Sa reprise est donc acquise. Le manifeste demande `management` et injecte le script sur toutes les pages. Le collecteur conserve les cinq dernières frappes, le contrôleur sonde le favicon, le service P2P crée une instance à l’import. Le popup prévoit un ADN fictif et un lien de boutique incomplet. Webpack construit séparément des workers et un document offscreen. Une estimation de lignes inatteignables ne mesure pas ce qui entre dans le paquet.

**Pistes à fichiers disjoints.**

1. Capture (Codex) — script de contenu, extracteurs et tests unitaires associés. Remplacer la collecte des frappes par l’observation des engagements consentis. Extraire les seules valeurs nécessaires dans leur contexte. Exclure les contextes sensibles.
2. Registre (Codex) — service worker de terrain, registre, tests associés. Valider l’origine, sérialiser les écritures, limiter les requêtes à la promesse retenue, dater et empreinter les observations. Un constat indéterminé reste indéterminé.
3. Carnet (Codex) — popup de terrain et ses tests. Accueil, permission par boutique, carnet, revérification explicite et pièce locale lisible. Présenter les différences mesurées et les limites de l’empreinte.
4. Intégration (orchestrateur) — manifeste, construction Chrome, documentation, boutique fictive et Playwright. Exclure du paquet les anciens points d’entrée tout en conservant les organes à transformer dans les sources. Aucune suppression de ces organes. Aucun ADR nécessaire aux étapes 1–3 ; numéros 001–002 réservés dans ce dossier pour d’éventuels brouillons ultérieurs.

**Preuves prévues.** Chronométrer dix navigations sans trafic propre à l’extension, puis deux parcours complets avec profils neufs et WebGPU désactivé. Examiner les permissions réellement accordées et la pièce issue du paquet final. Essai marchand ponctuel depuis l’extension sur une page produit préalablement visitée, sans engagement commercial. Un refus ou un prix illisible est un résultat. Exécuter Jest, vérifier le chargement du dossier extrait de l’archive. Confier la relecture des flux sensibles à Claude Opus, celle du carnet et du paquet à Claude Sonnet. Remettre une PR au propriétaire.

**Risques et questions ouvertes.** Prix dynamiques, variantes de produit, redirections, sites sensibles, données personnelles dans les pages et couverture de prix sur trente jours. À soumettre à un avocat : formulation de la pièce, portée de l’empreinte locale, conditions de rejeu des marchands, consentement et statut de l’éditeur. L’utilité chez trois personnes reste la décision de terrain. Arrêt après le paquet Chrome, avant les gènes et le partage.
