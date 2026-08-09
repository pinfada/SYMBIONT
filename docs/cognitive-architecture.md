# Colonne vertébrale cognitive active

La cognition utilisateur repose désormais sur une seule chaîne active :

1. `content/index.ts` détecte une lecture significative et respecte pause/exclusions.
2. `NavigationLearningQueue` conserve localement les pages en attente.
3. `CognitiveDigestionService` orchestre le moteur LLM offscreen.
4. `readPage` écrit dans `KnowledgeStore` et `SurfaceJournal`.
5. `applyReadingEffects` nourrit l'état `organism_state` et produit les murmures.
6. `CognitiveMurmurs` et `CognitiveMemoryControls` sont les surfaces utilisateur.

Les modules historiques de simulation (`context-aware-organism`, certains réseaux et
rituels simulés, anciens NeuralMesh et bus parallèles) ne font pas autorité pour la
mémoire cognitive. Ils ne doivent plus être raccordés à cette chaîne sans migration
explicite. Leur suppression demande un audit de dépendances distinct afin de ne pas
casser les rendus, rituels ou tests hérités.

## Invariants

- aucun contenu de page ne quitte l'appareil ;
- un domaine exclu n'entre pas dans la file ;
- toute révision visible possède une provenance inspectable ;
- la nouveauté seule ne produit pas de murmure ;
- le feedback utilisateur relève le seuil après une majorité de faux positifs ;
- toute digestion autonome respecte l'agentivité et journalise le régime ;
- la mémoire peut être inspectée, exportée et effacée par l'utilisateur.
