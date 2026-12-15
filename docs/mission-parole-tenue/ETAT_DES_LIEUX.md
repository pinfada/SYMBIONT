# SYMBIONT — état des lieux du 14 décembre 2026

Sources : un essai réel (extension `dist/` chargée dans un Chromium isolé, trois pages visitées, chaque onglet du popup relevé) et deux lectures du code de la branche `agent/fix-cognitive-memory-summary` (HEAD `1e04760`). Les numéros de ligne datent de cette lecture : vérifie-les avant de t'y fier.

## Constats de l'essai réel

- Après trois pages (Wikipédia, Le Monde, Hacker News) : « Pages visitées : 1, Connaissances : 0 », signature ADN `MOCKDNA123456789ABCDEF`.
- Sur les pages : seul un canvas `#symbiont-organism-container` de 120 px en bas à droite.
- Onglet Cognition : rien sans téléchargement d'un modèle (350 Mo à 2,2 Go) puis clics « Analyser » / « Digérer » page par page. Dans le Chromium de Playwright le chargement échoue (`dxil.dll`, limite probable du navigateur de test) : la qualité des sorties du modèle n'a pas été évaluée.
- Aucune version publiée : pas de tag, pas de release, `.xpi` local non signé, rien sur le Chrome Web Store ; `updates.json` pointe vers une release inexistante.
- Serveur de signalisation `wss://symbiont-ytla.onrender.com` : en ligne (HTTP 200).
- Double sans cookies (simple requête depuis un script) sur 20 marchands français : prix obtenu chez 3 (Ikea, Castorama, Electro Dépôt), refus chez 17. Non testé depuis l'intérieur de l'extension.
- Deux profils vierges sur la même page : identiques à 100 % sur la BBC ; 11 % de blocs communs sur Wikipédia entre ordinateur et mobile (la mise en page écrase le contenu) ; Amazon et Booking refoulent le navigateur de test.

## Points d'entrée réels

`src/popup/index.tsx` → `src/popup/App.tsx` ; `src/content/index.ts` ; `src/background/index.ts` ; `src/background/offscreen-entry.ts`. Workers compilés : `cortex-worker`, `neural-worker`, `resonance-worker` (les deux premiers jamais lancés par du code atteint). 356 fichiers, 77 420 lignes hors tests ; environ 32 200 lignes non atteintes depuis les points d'entrée. Dossiers jamais importés : `behavioral`, `generative`, `neural`, `ml`, `intelligence`, `optimization`, `optimizers`, `ui`, `components`, `integration`, `mystical`, `services`.

## Réel et branché

- LLM local WebLLM/WebGPU (`src/shared/llm/modelCatalog.ts`), document offscreen sur Chrome, popup sur Firefox.
- Chaîne « mémoire cognitive » : file de lecture (`NavigationLearningQueue.ts`, 12 pages × 12 000 caractères, texte brut), digestion (`src/background/CognitiveDigestionService.ts`), extraction de 3 à 6 affirmations (`src/shared/comprehension/ClaimExtractor.ts`), croyances (`KnowledgeStore.ts`, 500 max, `chrome.storage.local`, non chiffré), journal de surface, pastille sur l'icône (`CognitiveEffects.ts`), chat sur la mémoire, export / effacement / exclusion (`CognitiveMemoryControls.tsx`).
- Capteur de mutations du DOM sans action de l'utilisateur (`src/content/observers/DOMResonanceSensor.ts`) : mesure et journal, aucune action.
- WebRTC pair-à-pair (`src/popup/services/P2PService.ts`) : instancié à l'ouverture du popup, vit seulement popup ouvert ; échange énergie, conscience, mutation de trait, chat. Le serveur n'accepte que les origines `chrome-extension://` (`signaling-server/server-production.js`).
- Un rituel à effet réel : « Synchronisation Neurale », brouillage canvas/WebGL injecté en `world: 'MAIN'` (`src/popup/components/MysticalPanel.tsx`), 10 min, un onglet.

## Existe mais débranché

- `src/cortex` en entier (machine à états, DraftModel 19 règles, OracleModel, seuil adaptatif, RAG de signatures avec cycle candidate → confirmée → périmée, défense contre l'empoisonnement) : aucun import hors du dossier, `CORTEX_SIGNAL` jamais émis.
- `src/shared/comprehension/collective.ts` (`MeaningFragment`, `CollectiveSignal`) : logique sans transport.
- `src/background/TrackerInterceptor.ts`, rituels de fond (`TemporalDephasing`, `FrequencyCommunion`, `StructureInstinct`) : ne démarrent jamais (condition `symbiont_activated` jamais écrite en pratique).
- Onboarding (`OnboardingScreen`, `OnboardingWizard`…), `InvitationLanding`, `MurmureNotification`, `PredictionPanel`, `SystemStatusDashboard` : jamais affichés.
- `backend/` et `deployment/` : aucun client atteint.

## Cassé ou factice

- « Vision Spectrale » : le content script répond `{ elements }` (`src/content/rituals/CountermeasureHandler.ts`), le popup lit `response.hiddenElements` (`MysticalPanel.tsx`) → toujours « aucune anomalie ».
- Écouteurs mal nommés dans `src/content/index.ts` : `'scroll'` contre `'scroll_event'` émis, `'attentionChange'` contre `'attention'` → la distance de défilement reste à 0 dans le critère de lecture.
- Messages `PAGE_ANALYSIS_COMPLETE`, `INTERACTIONS_BATCH`, `PAGE_SESSION_COMPLETE`, `ATTENTION_UPDATE`, `VISIBILITY_CHANGE`, `FOCUS_CHANGE` : aucun récepteur.
- Lecture de fond : la règle « tu tournes en rond » (4 lectures sans surface) bloquerait la file après environ 4 pages, puisque les premières lectures sont toutes « nouveau » et ne font jamais surface (déduit du code, non vérifié à l'exécution).
- Un nombre décoratif gouverne une fonction réelle : `CognitiveDigestionService` lit `organism_state.energy` pour décider de digérer.
- Contre-mesures du content script (`CountermeasureHandler`, `FingerprintProtection`) : appliquées dans le monde isolé, sans effet sur les scripts des pages.
- `src/content/observers/DOMAnalyzer.ts` renvoie des valeurs fixes ; `useOrganism.tsx` crée l'ADN `MOCKDNA…` ; `OrganismControl.tsx` affiche un état codé en dur ; `SocialPanel.tsx` contient le lien `[EXTENSION_ID]` ; nutrition sans condition (`OrganismNutrition.tsx`).
- Traits : valeurs aléatoires puis mots-clés d'URL et mutations aléatoires (`src/background/index.ts`).

## Écarts à la promesse « 100 % local, rien ne sort »

- Connexion au serveur de signalisation et aux STUN Google à chaque ouverture du popup.
- `src/content/collectors/InteractionCollector.ts` : à chaque Entrée, Tab, Échap ou raccourci, les 5 derniers caractères tapés sont joints à l'événement, sans exclure les champs mot de passe (vérifié à la main). Personne ne reçoit ces messages aujourd'hui.
- Texte des pages et croyances stockés en clair, alors que `CLAUDE.md` affirme que tout est chiffré.
- Permission `management` demandée, appelée depuis le content script où l'API n'existe pas.
- Une requête `HEAD /favicon.ico` toutes les 5 s sur le site visité (`ConsciousOrganismController.ts`).

## Tests d'après les rapports présents (non relancés)

Jest : 769 tests, 0 échec, 7 ignorés (août). Couverture affichée 3,86 % (exécution peut-être partielle). Playwright : 160 tests, tous ignorés.
