# SYMBIONT : d'un décor vivant à un être indispensable

Étude de rupture du 14/12/2026. Méthodes : C-K, TRIZ, SIT, analyse morphologique, biomimétisme, grille de liberté d'exploitation.
Conventions : **[S]** = fait sourcé (URL ouverte pendant l'étude) ; **[H]** = hypothèse non vérifiée ; **[C]** = constat dans le code ou la doc du dépôt (lecture seule).

---

## 1. La question et ce qui la rend difficile

**Question** : comment faire d'un organisme numérique qui vit dans le navigateur un être *indispensable*, et non un décor ?

**Pourquoi le produit fait « déco » (diagnostic)**

- Ses états vitaux ne sont reliés à rien qui compte pour l'utilisateur. L'énergie, les traits, les mutations et les générations sont pilotés par du hasard et par des mots-clés d'URL [C, constat transmis]. Pire, cette énergie décorative **conditionne une fonction réelle** : `CognitiveDigestionService` lit `organism_state.energy` pour décider si l'organisme accepte de digérer une page (`decideAgency`) [C, `src/background/CognitiveDigestionService.ts`, l. 41-47]. Un chiffre décoratif gouverne donc un organe vrai.
- L'organe réellement construit, la Cognition (affirmations, delta, journal), sert la **compréhension**. C'est un bénéfice intellectuel, rarement urgent. On ne « rate » rien le jour où on ne l'ouvre pas.
- Ce qui rend un outil indispensable, c'est un enjeu récurrent et coûteux : l'argent, le temps, un litige, une échéance. Aucun organe actuel ne touche ces enjeux.

**Ce qui rend la question difficile**

- Tout ce qu'on peut ajouter à une extension existe déjà sous forme de bloqueur, de résumeur, de vérificateur ou de tableau de bord (voir le mur).
- La doctrine (100 % local, additif, souverain) interdit le raccourci du cloud. Or presque tout ce qu'un collectif peut prouver suppose de mettre en commun des observations.
- Un organisme qui « détecte des manipulations » finit par **accuser des sites**. En droit français, divulguer une information qui discrédite un produit est un dénigrement, sauf sujet d'intérêt général, base factuelle suffisante et « une certaine mesure » [S, Cass. com., 9 janv. 2019, n° 17-18.350, texte lu dans le PDF de la Cour de cassation, via https://www.dalloz-actualite.fr/document/com-9-janv-2019-fs-pb-n-17-18350]. En 2013, la Cour jugeait même l'exactitude indifférente [S, Cass. com. 24 sept. 2013, https://dictionnaire-juridique.com/jurisprudence/2013-09-24-Cass-com-24-septembre-2013-12-19790.php].

**C0 retenu** (formulé sur le besoin, pas sur la performance, leçon 9) : *« un organisme qui tient le web à sa parole envers son hôte, et dont la vie dépend des preuves qu'il produit »*.

---

## 2. Le mur du consensus

Ce que proposeraient un ami, un forum, un consultant ou une IA généraliste, avec les produits ou travaux existants à l'appui.

| # | Réponse consensuelle | Existant |
|---|---|---|
| 1 | Bloqueur de pubs et de traqueurs « vivant » | uBlock Origin, Privacy Badger, Ghostery [H : connaissance générale, non rouverte ici] ; AdNauseam, qui clique sur les pubs pour brouiller le profil, et se dit « Banned by Google » [S, https://adnauseam.io/] |
| 2 | Résumeur ou assistant IA de lecture et de navigation | Copilot, Gemini, Arc Max… [H] ; extensions de vérification qui relaient le texte vers un LLM, comme Fact Spreader, compatible Ollama [S, https://addons.mozilla.org/firefox/addon/fact-spreader/ ; vu via la recherche, page non rouverte] |
| 3 | Score de fiabilité ou de désinformation d'une page | NewsGuard [H] ; le « score de fiabilité » de SYMBIONT lui-même [C] |
| 4 | Tamagotchi de navigation, gamification | Forest et les outils d'autocontrôle : 367 applis et extensions recensées [S, https://arxiv.org/abs/1902.00157v1] |
| 5 | Tableau de bord de vie privée (traqueurs, empreinte) | Privacy Badger, DuckDuckGo [H] ; organes `TrackerInterceptor` et `FingerprintProtection` [C] |
| 6 | Réputation collaborative de sites | WOT, retiré de Firefox en 2016 après la revente d'historiques mal anonymisés : NDR a ré-identifié 50 personnes [S via recherche ; page de The Register inaccessible (redirection payante), donc à traiter comme [H] tant que non relu] |
| 7 | Notes collectives sur les contenus (Community Notes) | Algorithme « bridging » de Birdwatch : une note n'est montrée que si des évaluateurs aux avis habituellement opposés la jugent utile ; moins de repartages mesurés [S, https://arxiv.org/abs/2210.15723] |
| 8 | Comparer les prix entre utilisateurs pour détecter la personnalisation | $heriff : 340 testeurs, écarts de 10 à 30 % chez certains marchands, jusqu'à ×2 [S, https://arxiv.org/abs/1307.4531] ; extension de Northeastern (2016) qui compare le prix vu par l'utilisateur à celui que voient les serveurs des chercheurs (Amazon, Google Flights, Priceline) : peu de discrimination de prix, beaucoup de *steering* [S, https://news.northeastern.edu/?p=71110] |
| 9 | Don de données pour auditer les algorithmes | Mozilla RegretsReporter : 37 380 volontaires, 71 % des regrets venant des recommandations [S via recherche ; page Mozilla en 403, donc [H]] ; NYU Ad Observer, dont les comptes des chercheurs ont été fermés par Facebook en août 2021 [S via recherche ; page NPR en délai dépassé, donc [H]] |
| 10 | Détecteur de dark patterns par la forme des éléments | Crawl de 11 000 sites, 1 818 instances, 183 sites trompeurs, 22 fournisseurs tiers [S, https://arxiv.org/abs/1907.07032v2 ; https://webtransparency.cs.princeton.edu/dark-patterns] ; BERT + LIME/SHAP [S, https://arxiv.org/abs/2401.04119] ; brevet IBM (voir § 8) |
| 11 | Détection de faux avis | Fakespot, fermé le 1er juillet 2025, faute de « model we could sustain » [S, https://blog.mozilla.org/en/mozilla/building-whats-next/] |
| 12 | Suivi des modifications (CGU, articles) | Open Terms Archive, qui archive les CGU plusieurs fois par jour [S, https://opentermsarchive.org/en] ; NewsDiffs, en ligne depuis 2012, qui a montré des changements non signalés [S, https://en.wikipedia.org/wiki/NewsDiffs] |
| 13 | Historique de prix, alerte de baisse | Keepa, CamelCamelCamel, Honey [H] |
| 14 | Apprentissage fédéré de signatures entre extensions | Feuille de route de SYMBIONT elle-même [C, README « Phase 3.0 »] |

### Les deux propositions déjà faites, face au mur

- **Proposition 1, la lecture différentielle** (estomper le déjà-lu, marquer ce qui contredit la mémoire).
  - Je n'ai pas trouvé d'extension qui garde une mémoire des affirmations lues et signale les contradictions (requête « browser extension remembers claims you read and flags contradictions »). La nouveauté est donc « pas trouvé avec ces requêtes ».
  - Mais elle **tombe sur le mur** comme variante des cases 2 et 3 : c'est une aide à la lecture.
  - Elle garde intacts deux attributs d'identité : l'organisme regarde ce que *tu* vois, et sa mémoire sert la *compréhension*.
  - Avec un modèle de 0,5 Md de paramètres, la qualité du jugement « contredit » est le maillon faible [H, non mesurée ; le dépôt le dit aussi, protocole de falsification non lancé, `docs/comprehension-delta.md`].
  - Verdict : utile, pas une rupture. Elle devient un organe secondaire (voir § 6).
- **Proposition 2, l'immunité plasmidique.**
  - Comparer ce que chaque organisme reçoit pour une même page **existe déjà** : $heriff en 2013, Northeastern en 2016.
  - Les « témoins sur profils vierges » existent aussi : ce sont les points de vue serveurs de Northeastern et les configurations de navigateur de $heriff.
  - Le quorum de confirmation est une variante de la case 7 (Community Notes) et des listes communautaires.
  - **Ce qui reste original** : l'expression conditionnelle (le gène ne s'exprime que si le receveur constate lui-même le schéma). C'est la bonne idée du lot, et elle est reprise plus bas comme garde-fou juridique.
  - **Alerte de conformité trouvée** : la politique MV3 du Chrome Web Store interdit de « construire un interpréteur pour des commandes complexes récupérées à distance, même récupérées comme des données » [S, https://developer.chrome.com/docs/webstore/program-policies/mv3-requirements.md.txt]. Un « gène » transmis doit donc être un **jeu de paramètres** (seuils, sélecteurs, classes de valeurs), et non un petit langage exécutable.

---

## 3. Les attributs d'identité, et ceux qui sont cassés

Identité de l'objet « organisme ou compagnon de navigation », c'est-à-dire ce que tout le monde lui prête :

| # | Attribut d'identité | Cassé par |
|---|---|---|
| A1 | Il observe ce que **son** utilisateur voit, d'un seul point de vue | R1 (le jumeau et la parole croisée) |
| A2 | Sa sortie est une **alerte à l'écran** pour l'utilisateur | R1 (sa sortie est une **pièce opposable** à un tiers) |
| A3 | Sa mémoire sert à **comprendre** ou à **se souvenir** | R1 (sa mémoire sert à **tenir le web à sa parole**) |
| A4 | Il reconnaît une manipulation **à sa forme** (règle, signature, classifieur) | R2 (il la reconnaît **à la lésion** qu'elle laisse chez l'hôte) |
| A5 | Sa vie est une **métaphore** (énergie, traits, mutations = décor) | R3 (sa vie **est** sa comptabilité de preuves ; un gène non prouvé meurt) |
| A6 | Le réseau échange des **jugements** (votes, réputations, listes) | R2, R3 (il échange des **mesures**, et chacun les rejoue chez soi) |
| A7 | C'est l'utilisateur qui le **nourrit** | R1 (il se nourrit des promesses du web, et chaque promesse rompue est un repas) |
| A8 | Il agit **au présent**, pendant la lecture | R1 (le rêve est un rejeu différé) |
| A9 | La version **actuelle** d'une page fait foi | R1 (c'est la version vue au moment du clic qui fait foi) |

---

## 4. Ce que chaque méthode a produit (court)

### C-K (arbre, R = restrictif, E = expansif)

```
C0 : un organisme indispensable, vivant du web
├─ C1 (R) qui lit mieux pour toi .......................... résumé, fact-check → mur 2-3
├─ C2 (R) qui te protège mieux ............................ bloqueur, empreinte → mur 1, 5
├─ C3 (E) dont la mémoire n'est pas une connaissance mais un ENGAGEMENT
│   ├─ C3.1 (E) qui retient ce que le web t'a promis (prix, délai, conditions, stock, minuteur)
│   │    C→K : la loi donne-t-elle une prise ? → oui : prix de référence sur 30 jours, prix
│   │          personnalisés à déclarer (Omnibus) ; SignalConso transmet au professionnel
│   ├─ C3.2 (E) qui rejoue la nuit et constate si la parole est tenue
│   │    C→K : rejeu hippocampique ; MV3 permet des requêtes cross-origin avec host_permissions
│   └─ C3.3 (E) dont la sortie est une pièce datée, pas une alerte ................ → R1
├─ C4 (E) qui reconnaît la manipulation à ses EFFETS sur l'hôte, pas à sa forme
│   ├─ C4.1 (E) écart entre intention et action = lésion (DAMP)
│   │    C→K : théorie du danger ; algorithme des cellules dendritiques (existe en détection d'intrusion)
│   ├─ C4.2 (E) attribution collective de la lésion à une étape d'interface
│   └─ C4.3 (E) la piste de sortie laissée par ceux qui s'en sont sortis (stigmergie) ... → R2
└─ C5 (E) dont la vie EST sa comptabilité de preuves
    ├─ C5.1 (E) gène = paramètre de détecteur ; il ne survit que s'il prédit juste
    ├─ C5.2 (E) héritage = transmission de gènes prouvés, pas une moyenne de traits
    └─ C5.3 (E) mort = oubli des gènes accusateurs non confirmés ........................ → R3
```

Six partitions expansives sur huit.

### TRIZ

- **RIF** : le web se trahit lui-même devant toi, sans que tu lises, cherches ou partages quoi que ce soit.
- **Contradiction physique 1** : l'organisme doit mettre ses observations en commun (pour prouver) ET ne rien mettre en commun (vie privée).
  - Séparation **selon la condition** : le collectif ne transmet qu'une *sensibilité*, et la preuve est rejouée localement (c'est l'expression conditionnelle de la proposition 2).
  - Séparation **dans le temps** : valeurs mises en classes, horodatage arrondi, envoi différé.
  - Séparation **d'échelle** : la preuve est une propriété du collectif, aucun individu ne la porte seul.
- **Contradiction physique 2** : il doit accuser (sinon il est inutile) ET ne pas accuser (sinon c'est du dénigrement).
  - Séparation : il **mesure** sans qualifier, et ne parle qu'à son hôte.
  - L'hôte, lui, peut saisir un tiers (marchand, SignalConso).
- **Principes appliqués** :
  - 10, action préalable : capturer la promesse au moment du clic ;
  - 13, inversion : la victime est le détecteur ;
  - 22, nuisible → utile : la manipulation nourrit l'organisme ;
  - 26, copie : le jumeau sans mémoire ;
  - 19, action périodique : le rejeu nocturne ;
  - 23, rétroaction : la sélection des gènes ;
  - 24, intermédiaire : SignalConso et le service client comme destinataires.

### SIT (monde clos : pages, DOM, minuteurs et prix des marchands, bouton Retour, clics, défilement, temps d'inactivité, GPU, autres organismes, LLM local)

- **Soustraction**
  - Retirer l'écran de l'organisme : il n'apparaît que lorsqu'il tient une preuve sur la page.
  - Retirer le réseau : le jumeau local suffit à amorcer.
- **Multiplication** : une copie de l'organisme sans cookies ni mémoire, le jumeau.
- **Division**
  - La page découpée en unités « promesse ».
  - Le temps découpé en « au clic » et « en rejeu ».
- **Unification des tâches**
  - Le minuteur du marchand devient l'horloge du test : s'il repart à zéro, c'est la preuve.
  - Le bouton Retour devient un capteur de lésion.
  - L'inactivité de la machine devient la nuit.
- **Dépendance d'attributs**
  - La visibilité de l'organisme dépend du niveau de preuve.
  - Son énergie dépend des preuves produites.
  - L'héritage dépend de la validité des gènes.
- **Changement qualitatif** : la nuisance (le minuteur trompeur, le tunnel de résiliation) devient l'instrument de mesure.

### Analyse morphologique

| Dimension | Options (les rares en italique) |
|---|---|
| Qui observe | moi, *mon jumeau sans mémoire*, ma lignée, le collectif, des témoins vierges |
| Quoi | contenu, prix, *structure de la page*, *comportement de l'hôte*, *promesse* |
| Quand | en lisant, *au clic*, *en rejeu nocturne*, *en co-observation synchronisée*, *sur 30 jours* |
| Sortie | alerte, score, *pièce datée*, *piste de sortie*, *réglage d'un gène*, rien |
| Destinataire | moi, *le marchand*, *une autorité (SignalConso)*, *ma banque*, *les autres organismes* |
| Régime de preuve | opinion, vote, *mesure répétée*, *rejeu local*, *preuve cryptographique* |

- Combinaisons consensuelles (interdites) :
  - (moi, contenu, en lisant, alerte, moi, opinion) = résumeur ou vérificateur ;
  - (collectif, contenu, –, score, moi, vote) = WOT ou Community Notes.
- Combinaisons retenues :
  - (moi + jumeau + collectif, promesse, au clic + rejeu + 30 jours, pièce datée, marchand ou autorité, mesure répétée) → **R1** ;
  - (collectif, comportement de l'hôte, différé, piste de sortie, moi, mesure répétée) → **R2** ;
  - (lignée, gène, rejeu, réglage, autres organismes, rejeu local) → **R3**.

### Biomimétisme (mécanismes sourcés)

| Organisme ou mécanisme | Problème résolu | Mécanisme | Transposition |
|---|---|---|---|
| CRISPR bactérien | Se souvenir d'un agresseur et transmettre ce souvenir | La cellule insère un court fragment d'ADN de l'envahisseur (« spacer ») dans son génome ; le registre est chronologique et héritable [S, https://en.wikipedia.org/wiki/CRISPR] | R1 : ne garder qu'un **fragment minimal de la promesse** (sélecteur, valeur, empreinte), pas la page ; R3 : l'héritage |
| Théorie du danger (Matzinger, 1994), DAMP | Réagir sans connaître l'agresseur | Le système immunitaire réagit aux signaux de *dommage* émis par les tissus lésés, pas à la distinction soi / non-soi [S, https://en.wikipedia.org/wiki/Danger_model] | R2 : la manipulation est reconnue à la **lésion** de l'hôte |
| Rejeu hippocampique | Consolider la mémoire hors de l'action | Pendant le sommeil, les séquences vécues sont rejouées en accéléré ; c'est lié causalement à la consolidation [S, https://en.wikipedia.org/wiki/Hippocampal_replay] | R1 : le « rêve » rejoue les promesses de la journée |
| Espèce sentinelle (canari) | Prévenir avant que l'humain ne soit atteint | Un organisme plus sensible ou plus exposé avertit plus tôt [S, https://en.wikipedia.org/wiki/Sentinel_species] | L'organisme **pâlit** avant que l'hôte ne paie |
| Quorum sensing | Agir collectivement seulement en nombre | Au-dessus d'une concentration seuil d'autoinducteur, l'expression des gènes bascule [S, https://en.wikipedia.org/wiki/Quorum_sensing] | Un motif ne s'« éveille » qu'au-dessus d'un seuil d'observations indépendantes |
| Plasmides | Partager une capacité, puis la perdre si elle ne sert plus | Gènes accessoires transmis par conjugaison, conservés sous pression de sélection et perdus sinon (coût métabolique) [S, https://en.wikipedia.org/wiki/Plasmid] | R3 : un gène qui ne sert plus disparaît tout seul |
| Stigmergie (fourmis) | Se coordonner sans se parler | La trace laissée dans l'environnement guide les suivants ; mémoire externe de la colonie [S, https://en.wikipedia.org/wiki/Stigmergy] | R2 : la **piste de sortie** |
| Cellules dendritiques artificielles | Détection d'anomalie par signaux de danger | Algorithme des cellules dendritiques (Greensmith, Aickelin, 2005) [S, https://arxiv.org/abs/1004.3196] | **Existe ailleurs** : R2 est une transposition, pas une invention de principe |

### Croisements qui ont produit les concepts

- Principe TRIZ 22 (nuisible → utile) × ressource SIT « minuteur du marchand » × CRISPR → R1.
- Théorie du danger × partition C-K C4 × stigmergie → R2.
- Plasmides × quorum × garde-fou juridique (« mesurer, ne pas qualifier ») → R3.

---

## 5. Les trois concepts de rupture, qui forment un seul être

**L'être en une phrase** : un organisme dont la **mémoire est la parole que le web t'a donnée** (R1), dont l'**immunité se déclenche sur tes lésions et non sur l'apparence des pages** (R2), et dont la **vie, l'hérédité et la mort sont la comptabilité exacte de ce qu'il a prouvé** (R3).

Son corps, c'est ta navigation. Il mange les promesses, il dort en rejouant et il se reproduit en transmettant ce qui s'est avéré.

### R1. La parole tenue (mémoire d'engagement, rejeu nocturne, pièce opposable)

**Principe en une phrase**
L'organisme capture, au moment où tu t'engages (clic sur « Réserver », « Payer », « S'abonner »), ce que le web t'a promis : prix, prix barré, conditions d'annulation, délai, stock, minuteur, garantie, citation d'un article. Il le rejoue pendant l'inactivité du poste et, si la parole n'est pas tenue, il te remet une **pièce datée** prête pour le marchand, ta banque ou SignalConso.

**Attributs cassés** : A2, A3, A7, A8, A9. Ce n'est plus un lecteur, c'est un **greffier**.

**Le mardi ordinaire**
- 9 h 12 : tu réserves un train à 49 €, « plus que 3 places, l'offre expire dans 09:59 ». L'organisme ne dit rien. Il note la promesse comme un « spacer » : valeur, sélecteur, conditions d'annulation copiées, empreinte du texte, heure.
- 9 h 40 : une page de soldes affiche « -40 % » sur un casque. L'organisme sait que tu as vu ce casque à 129 € il y a douze jours, et que le collectif l'a vu à 119 € il y a trois semaines. Sur le prix barré, un murmure discret : « prix le plus bas vu ces 30 derniers jours : 119 € (vous, 1 fois ; 7 organismes, 23 fois) ».
- La nuit : il rejoue ses promesses. Le minuteur du train est reparti à 09:59 au rechargement. Le jumeau (une requête sans cookies) voit le même trajet à 44 €.
- Le lendemain, une seule ligne en tête de l'onglet : « 1 promesse non tenue hier ». Avec un bouton « Préparer la pièce » : captures, horodatages, texte des conditions au moment du clic, et texte légal de référence.

**Pourquoi on ne peut plus s'en passer au bout d'un mois**
- Il retrouve l'argent perdu : fausses réductions, frais apparus entre le panier et le paiement, prix qui baisse après l'achat.
- Surtout, il est **le seul à se souvenir de ce qu'on t'a promis au moment du clic**. Au premier litige (annulation refusée, conditions modifiées, abonnement prolongé), ce registre vaut plus que tout le reste.
- C'est une assurance qui grossit avec le temps, comme une mémoire. L'abandonner, c'est perdre ses preuves.

**Connaissances qui le rendent plausible**
- **Prise juridique sur les fausses réductions.** Le prix de référence d'une réduction est le prix le plus bas pratiqué dans les 30 jours précédents. La CJUE l'a confirmé (C-330/23, Aldi Süd, 26 septembre 2024) [S via recherche, sources primaires non rouvertes : EUR-Lex et CURIA ont renvoyé une page vide ou une erreur 403, Baker McKenzie une erreur 429 ; donc [H] fort, à confirmer sur Légifrance, art. L112-1-1 du Code de la consommation].
- **Prix personnalisés.** L'Omnibus oblige le professionnel à informer le consommateur quand le prix affiché est « personnalisé sur la base d'une prise de décision automatisée » [S, https://www.globalcompliancenews.com/?p=19033 ; texte exact de l'art. 6(1)(ea) de la directive 2011/83 non relu, [H] sur la numérotation].
- **Débouché institutionnel.** SignalConso informe l'entreprise du signalement, qui peut répondre ou corriger sa pratique [S, https://www.service-public.gouv.fr/particuliers/vosdroits/F47157/0_0_0_1_1?idFicheParent=N31138].
- **La fausse urgence est démontrable par l'observation répétée.**
  - 393 minuteurs relevés ; sur justfab.com, « l'offre reste valable après l'expiration du minuteur d'une heure » [S, https://webtransparency.cs.princeton.edu/dark-patterns].
  - Le crawl a enregistré des captures répétées pour voir le comportement des minuteurs dans le temps [S via recherche, PDF arXiv 1907.07032 non rouvert].
- **Une extension MV3 peut joindre un site tiers.** Le service worker peut faire des requêtes cross-origin vers les hôtes déclarés dans `host_permissions` [S, https://developer.chrome.com/docs/extensions/develop/concepts/network-requests]. Le comportement des cookies (`credentials: 'omit'`) n'est pas documenté sur cette page : [H].
- **Ce qui existe dans le code pour le porter** [C] :
  - capteurs : texte de la page, mutations du DOM sans action de l'utilisateur (`DOMResonanceSensor`, le capteur naturel des minuteurs et des stocks qui bougent seuls), clics ;
  - file de navigation (`NavigationLearningQueue`) et digestion en arrière-plan quand le moteur est actif (`CognitiveDigestionService`) ;
  - `ClaimExtractor`, qui devient un extracteur de promesses ;
  - `KnowledgeStore` et `SurfaceJournal`, qui deviennent le registre et le journal « ce qui n'a pas été tenu » ;
  - le cycle de vie du RAG du Cortex (candidate → confirmée → périmée), qui correspond exactement aux états d'une promesse (en attente → tenue / rompue → prescrite) ;
  - `CircadianRhythm` et `DreamProcessor`, qui deviennent l'ordonnanceur du rejeu ;
  - `collective.ts`, qui devient la forme des observations partagées ;
  - le P2P.

**Ce que cela exige techniquement (MV3, local, petit modèle)**
1. **Extracteurs déterministes d'abord**, le LLM ensuite.
   - Prix et devise : JSON-LD `schema.org/Offer`, microdonnées, sélecteurs.
   - Minuteurs : texte de la forme `\d\d:\d\d` qui décroît sans action de l'utilisateur.
   - Stock : « plus que N ».
   - Conditions : bloc de texte proche du bouton d'engagement.
   - Le modèle de 0,5 Md ne sert qu'à **classer** un bloc (« condition d'annulation ? oui/non ») et à rédiger la pièce. [H : faisable à cette taille ; à mesurer.]
2. **Déclencheur** : l'événement « engagement », c'est-à-dire un clic sur un bouton dont le libellé relève d'un petit lexique (payer, réserver, commander, s'abonner, valider). Le registre n'est donc pas un historique de navigation.
3. **Rejeu**, par `chrome.alarms` pendant l'inactivité.
   - Requête du jumeau sans cookies, limitée aux URL du registre.
   - Permission d'hôte **optionnelle**, demandée site par site au premier engagement.
   - Rythme humain : une requête par promesse et par nuit.
4. **Pièce** : HTML ou PDF local. Captures via `captureVisibleTab`, qui demande `activeTab` au moment du clic [H : vérifier la contrainte de geste]. Empreintes SHA-256 et horodatages.
   - Option ultérieure : TLSNotary peut produire une preuve cryptographique de ce qu'un site a servi, mais exige un serveur vérificateur et un proxy WebSocket [S, https://tlsnotary.org/docs/extension/]. C'est donc hors doctrine locale : à garder en option.
5. **Collectif** : une observation partagée = (empreinte(domaine + identifiant produit normalisé), classe de prix, jour arrondi, type d'observation). Pas d'URL, pas de texte, pas d'identifiant d'organisme stable. Seuil k avant toute restitution. [H sur la ré-identification par croisement : à évaluer.]

**Nouveauté**
- Les pièces détachées **existent déjà** :
  - historiques de prix côté serveur (Keepa [H]) ;
  - CGU versionnées (Open Terms Archive [S]) ;
  - articles versionnés (NewsDiffs [S]) ;
  - preuve de contenu (TLSNotary [S]) ;
  - comparaison de prix entre utilisateurs ($heriff, Northeastern [S]) ;
  - détection de minuteurs trompeurs par crawl de recherche (Mathur [S]).
- L'objet « **registre personnel des engagements du web, capturé au clic, rejoué localement, restitué comme pièce opposable avec un appui collectif** » : pas trouvé avec les requêtes « browser extension records what was promised at checkout », « client records web page hash timestamp detect later modification », « crowd price discrimination extension ».
- Classement honnête : **intégration et transposition**. La rupture tient au changement d'objet (de la lecture à l'engagement, de l'alerte à la pièce), pas à une technique nouvelle.

**Grille légale** (détail au § 8) : **à adapter**.
- Dénigrement : ne jamais qualifier (« arnaque »), seulement mesurer. Afficher uniquement à l'hôte.
- Conditions d'utilisation des sites : rejeu limité aux pages vues, à un rythme humain, sans base centrale.
- RGPD : rien ne sort sans consentement, et les observations partagées sont mises en classes.

**Domaine de validité**
- Marche : commerce en ligne, voyage, billetterie, abonnements, presse, CGU.
- Marche mal : prix calculés uniquement en JavaScript, où le jumeau par simple requête ne voit rien [H] ; espaces connectés (banque, santé), à exclure par défaut.
- Ne marche pas : pages derrière authentification pour le jumeau ; contenus éphémères.

**Le test le moins cher qui le tuerait**
1. *(une demi-journée)* Sur 20 pages produits de marchands français, une requête sans cookies renvoie-t-elle le prix dans le HTML ou le JSON-LD ? Si moins de la moitié le fait, le jumeau tombe, et R1 se réduit au registre au clic.
2. *(deux semaines, le propriétaire et deux volontaires)* Le registre capte-t-il **au moins une promesse rompue utile par personne et par quinzaine** ? Sinon, R1 n'est pas indispensable : il est rare.

**Preuve jouable la moins chère (deux à quatre jours pour un agent)**
- Une boutique de test locale (fixture) : minuteur qui repart au rechargement, prix barré supérieur au plus bas des 30 jours simulé, conditions qui changent entre le panier et la confirmation.
- Playwright pilote l'extension :
  1. engagement ;
  2. capture ;
  3. rejeu forcé ;
  4. « 1 promesse non tenue » ;
  5. génération de la pièce.
- Puis deux profils reliés par le P2P existant : la classe de prix du second fait monter le compteur collectif.
- Critère de réussite : la pièce contient la promesse d'origine, la constatation et les empreintes, sans URL dans le message partagé.

---

### R2. La lésion et la piste (immunité par le dommage, sortie par stigmergie)

**Principe en une phrase**
L'organisme ne reconnaît pas une manipulation à son apparence. Il la reconnaît au **dommage qu'elle laisse chez son hôte** : écart entre intention et action, retour arrière immédiat après un clic, boucle dans un tunnel de résiliation, panier qui grossit d'une étape à l'autre, consentement donné après plusieurs refus. Le collectif attribue ces lésions à une **étape d'interface** et transmet la **piste de sortie** laissée par ceux qui s'en sont sortis.

**Attributs cassés** : A4 et A6.
- Le détecteur est la victime : il n'y a ni règle ni catalogue de formes.
- Le réseau échange des trajectoires et des taux, pas des jugements.

**Le mardi ordinaire**
- 18 h : tu veux résilier une salle de sport en ligne. Troisième passage sur la même page « êtes-vous sûr ? ».
- Ton organisme reconnaît la boucle (même gabarit de page, même enchaînement, retour arrière).
- Il sait que, sur ce gabarit, 31 organismes ont bouclé et que 9 en sont sortis. Leur piste, une suite d'étapes *structurelles* et non de textes, passe par « Gérer mon contrat → Autres options → lien en bas de page ».
- Il surligne doucement le lien. Tu sors en 40 secondes.
- Sur un comparateur d'hôtels, il ne dit rien : aucune lésion constatée chez toi ni chez les autres.

**Pourquoi on ne peut plus s'en passer au bout d'un mois**
- Il fait gagner du temps et de l'argent aux moments les plus irritants : résiliations, refus de cookies, options pré-cochées, tunnels de paiement.
- Il le fait **sans jamais t'avoir demandé de lire un avertissement**.
- Et il apprend de **ta** façon de te faire piéger.

**Connaissances qui le rendent plausible**
- **Définition légale par l'effet.** L'article 25(1) du DSA interdit aux plateformes de concevoir leurs interfaces d'une manière qui « trompe ou manipule » ou qui « altère substantiellement ou compromet la capacité […] à prendre des décisions libres et éclairées » [S, https://www.springlex.eu/en/packages/dsa/dsa-regulation/article-25/]. La loi définit donc la manipulation par son **effet** sur la décision, et R2 mesure exactement cet effet.
  - Limite : l'article 25 ne vise que les plateformes en ligne, et le 25(2) l'écarte pour ce que couvrent la directive sur les pratiques commerciales déloyales (2005/29) et le RGPD.
- **L'effet est mesurable sur le terrain par une extension.** Une expérience avec une extension (Webmunk) a fait varier les bannières de cookies : cacher « tout refuser » réduit le refus d'environ 9 % en navigation réelle [S via recherche, https://sics.haas.berkeley.edu/pdf_2025/paper_ffl.pdf non rouvert, donc [H]].
- **Principe immunologique** : la théorie du danger [S] ; l'algorithme des cellules dendritiques, déjà appliqué à la détection d'intrusion [S, https://arxiv.org/abs/1004.3196].
- **Stigmergie** : la trace dans l'environnement comme mémoire externe d'une colonie [S, https://en.wikipedia.org/wiki/Stigmergy].
- **Ce qui existe dans le code** [C] :
  - les capteurs `InteractionCollector`, `AttentionMonitor`, `ScrollTracker` et `NavigationObserver` ;
  - les prédicteurs `ActionPredictor`, `ClickPredictor` et `NavigationPredictor`, qui deviennent des **estimateurs d'intention** : l'écart entre la prédiction et l'action est le signal de lésion ;
  - `StructureInstinctRitual` et `DOMAnalyzer`, pour la signature structurelle d'une étape ;
  - le comptage des pop-ups ;
  - la défense contre l'empoisonnement du Cortex ;
  - le clustering ARC du rêve, pour regrouper les sites qui partagent la même machinerie (les 22 fournisseurs tiers de dark patterns identifiés par Mathur [S]).

**Ce que cela exige techniquement**
- Un petit vocabulaire de lésions **mesurables localement** sans LLM : retour arrière en moins de 2 s après un clic ; N passages par le même gabarit ; montant du panier qui augmente sans ajout explicite ; temps passé très supérieur à l'intention déclarée par la requête d'entrée.
- Une **signature structurelle d'étape** : empreinte de l'arbre DOM appauvri (balises, profondeur, positions relatives), sans texte.
- Un **partage** de couples (signature d'étape, type de lésion, issue : sorti ou bloqué) et, pour les issues « sorti », de la suite de signatures d'étapes.
- Une **attribution** par comparaison des taux de lésion à une référence, avec un quorum minimal d'organismes **indépendants**.
- La piste n'est montrée que si **ta** page courante correspond structurellement à une étape de la piste : c'est l'expression conditionnelle.

**Nouveauté**
- Détection de dark patterns par la forme : existe déjà (Mathur, BERT, brevet IBM).
- Détection par signaux de danger : **existe ailleurs** (intrusion réseau).
- Collecte de « regrets » déclarés : existe déjà (RegretsReporter [H]).
- Lésion **automatique** de l'hôte, attribuée collectivement à une étape d'interface, avec restitution de la **piste de sortie** des autres : pas trouvé avec les requêtes « dark pattern detection based on user behavior intent deviation patent », « measuring dark pattern effect in the wild browser extension ». La recherche note elle-même ce manque : aucune étude ne mesure l'écart entre intention déclarée et action en conditions réelles (synthèse de recherche, à confirmer).

**Grille légale** (détail au § 8) : **à adapter**.
- Les données comportementales sont plus sensibles que des prix.
- Ne partager que des signatures structurelles et des issues ; jamais de durée par site associée à un identifiant.
- Analyse d'impact (AIPD) probable.
- Le brevet IBM vise une classification d'éléments a priori suivie d'une mitigation immédiate : R2 n'en fait ni l'un ni l'autre (voir § 8).

**Domaine de validité**
- Marche : tunnels répétitifs et partagés par beaucoup (résiliation, cookies, paiement, inscription).
- Ne marche pas : sites rares (pas de quorum) ; lésions non comportementales (désinformation) ; utilisateurs atypiques (personnes en situation de handicap, dont le parcours lent ressemble à une boucle) [H, risque de faux positifs].
- **Exige une population** : quelques dizaines d'organismes par gabarit [H].

**Le test le moins cher qui le tuerait**
- Dans deux semaines de traces du propriétaire, enregistrées sans rien afficher, compter les lésions détectées et demander chaque soir « était-ce un piège ? ».
- Si la précision est inférieure à 50 %, ou s'il y a moins d'un vrai piège par semaine, R2 meurt dans sa forme individuelle.
- La part collective ne se teste qu'avec environ 30 utilisateurs. Tant qu'aucune version n'est publiée, c'est le **verrou principal** de R2.

**Preuve jouable**
- Une fixture « résiliation en labyrinthe » (4 gabarits, 1 sortie cachée).
- Dix hôtes scriptés : 7 bouclent, 3 trouvent la sortie.
- Un onzième profil réel arrive : l'organisme détecte la boucle au deuxième passage et surligne la sortie.
- Deux à trois jours. Limite : la preuve démontre la mécanique, pas la valeur réelle.

---

### R3. La vie comme comptabilité de preuves (gènes paramétriques, sélection, héritage, mort)

**Principe en une phrase**
Le génome de l'organisme est l'ensemble de ses détecteurs et extracteurs, sous forme de **paramètres et non de code** : seuils, sélecteurs, classes de valeurs. Chaque gène gagne ou perd de la vigueur selon qu'il produit des constats **confirmés par rejeu local**. Les gènes vigoureux se transmettent (lignées, transfert horizontal), les gènes accusateurs non confirmés meurent. L'énergie, la taille, la couleur et les cicatrices de la créature sont l'affichage littéral de cette comptabilité.

**Attributs cassés** : A5 et A6.
- La vie n'est plus une métaphore : c'est l'état du système.
- Il n'y a ni éditeur de listes ni vote : la sélection se fait par prédiction vérifiée.

**Le mardi ordinaire**
- L'utilisateur ne « soigne » pas sa créature. Il voit qu'elle a grossi cette semaine (12 promesses vérifiées, 1 rompue) et qu'elle porte une cicatrice (une fausse réduction prouvée).
- Un gène reçu de sa lignée (« minuteur qui repart, gabarit de type Shopify ») s'est exprimé deux fois et a été confirmé : il s'épaissit.
- Un autre gène, jamais confirmé localement, s'est éteint.
- Le soir, il invite une amie avec le code `SYMB1-…`. Elle hérite des gènes prouvés de son organisme, **pas de la moyenne de ses traits**.

**Pourquoi on ne peut plus s'en passer**
- R3 n'est pas une fonction à part : c'est ce qui rend R1 et R2 **dignes de confiance** et capables de s'améliorer sans éditeur central.
- Il transforme aussi le décor en tableau de bord vivant et sans chiffres.
- Ce qu'on perd en désinstallant, c'est une immunité acquise et héritée.

**Connaissances qui le rendent plausible**
- Plasmides conservés sous pression de sélection et perdus sinon [S].
- CRISPR : mémoire héritable d'agresseurs [S].
- Quorum sensing [S].
- Contrainte des boutiques : pas d'interpréteur de commandes distantes [S, Chrome MV3]. Elle *impose* la forme paramétrique des gènes, ce qui est une bonne chose.
- **Ce qui existe dans le code** [C] :
  - le cycle de vie du RAG du Cortex et `AdversarialDefense` ;
  - `DynamicThresholdEngine` (un seuil adaptatif est un gène) ;
  - `SoftwareEpigenetics`, qui met des fonctions en sommeil sous contrainte de ressources : c'est un vrai métabolisme ;
  - les codes d'invitation et les lignées ;
  - `SharedMutationRitual`, qui devient le transfert horizontal ;
  - `CollectiveWakeRitual`, qui devient l'éveil par quorum ;
  - `GenomeVisualizer` et `TransmissionGraph`, qui montrent les vrais gènes et d'où ils viennent ;
  - `OrganismRenderer`, déterministe à partir de l'ADN et des traits, qui fournit un phénotype prêt à refléter de vrais états ;
  - `recordMurmurFeedback` et `getCalibratedSurfaceThreshold`, la vérité terrain de l'hôte.

**Ce que cela exige techniquement**
- Un schéma de gène :

  ```
  {id, famille, paramètres, vigueur, origine, constats_confirmés, constats_infirmés, date}
  ```

- Un **backtest local** : avant d'exprimer un gène reçu, le rejouer sur ses propres observations stockées.
- Mutation = variation d'un paramètre, évaluée hors ligne.
- Mort = vigueur sous un seuil, ou plus aucune expression depuis N jours.
- Énergie = budget réel de calcul (minutes de GPU et nombre de rejeux par nuit), qui remplace le nombre décoratif.

**Nouveauté**
- Les systèmes immunitaires artificiels et la programmation génétique **existent ailleurs** [S pour le DCA ; H pour le reste].
- La proposition 2 contenait déjà le transfert et l'expression conditionnelle.
- Apport propre : sélection par **rejeu local confirmé**, mort des gènes accusateurs, phénotype = comptabilité. C'est incrémental par rapport à la proposition 2. **R3 n'est pas une rupture autonome** : c'est la physiologie qui rend l'être cohérent, et je le présente comme tel.

**Grille légale** : **feu vert**, sous condition que les gènes restent des données non exécutables (Chrome) et ne contiennent ni URL ni texte.

**Domaine de validité** : partout où R1 et R2 produisent des constats. Inutile sans eux.

**Le test qui le tuerait** : sur les journaux de la preuve R1, la sélection (seuils mutés puis retenus) n'améliore pas la précision par rapport à des seuils fixes. Alors R3 n'est qu'une animation : il faut le réduire au phénotype.

**Preuve jouable** : un jour. Simulation hors navigateur sur les observations produites par la fixture R1 : 20 générations, courbe de précision.

---

### Matrice de robustesse (✓ marche, ✗ ne marche pas, ? inconnu ; source ou « raisonnement »)

| Situation | R1 parole | R2 lésion | R3 vie |
|---|---|---|---|
| Petit site marchand français, rendu côté serveur | ✓ (raisonnement) | ? (quorum) | ✓ |
| Site où le prix n'apparaît qu'après exécution du JavaScript | ✗ pour le jumeau, ✓ pour la capture au clic (raisonnement) | ✓ | ✓ |
| Compagnie aérienne (prix dynamiques en temps réel) | ? (bruit temporel : exige une co-observation synchronisée) | ✓ | ✓ |
| Grande plateforme connectée (Meta, Amazon) | ? (risque de compte, cf. Ad Observer [H]) | ? | ✓ |
| Banque, santé, administration | ✗ (exclusion par défaut) | ✗ | – |
| Utilisateur seul (réseau vide) | ✓ (registre et jumeau suffisent) | ✗ (pas d'attribution) | ✓ (gènes de base) |
| Réseau infiltré par des faux organismes (sybil) | ✓ si tout constat est rejoué localement | ? (fausses pistes possibles) | ✓ (les gènes non confirmés meurent) |
| Firefox | ? (P2P refusé aujourd'hui [C] ; consentement obligatoire [S]) | ? | ✓ |
| Poste sans WebGPU | ✓ (extracteurs déterministes) | ✓ | ✓ |
| Navigation privée | ✗ par défaut (raisonnement : ne rien retenir) | ✗ | – |
| Utilisateur novice | ✓ (une ligne par jour) | ✓ (surlignage) | ✓ |
| Personne en situation de handicap (parcours lent) | ✓ | ✗ risque de faux positifs [H] | ✓ |
| Mineur | ? (achats rares ; vigilance RGPD) | ? | ✓ |
| Site qui détecte l'extension et sert une version propre | ✗ partiel (le jumeau n'est pas l'extension, donc la différence devient elle-même un indice [H]) | ✓ | ✓ |

Les ✗ ont été transformés en domaines de validité explicites. Les ? deviennent les tests listés plus haut.

---

## 6. Passage en revue de CHAQUE fonctionnalité ou organe

Sorts possibles : G = garder, T = transformer, F = fusionner, S = supprimer. « Au sens propre » = ce que l'organe signifie si la biologie est prise littéralement.

| Organe ou fonctionnalité | Identité actuelle | Attribut cassable | Au sens propre, il devient | Sort |
|---|---|---|---|---|
| Rendu WebGL fractal (popup) | Décor unique par ADN | « l'apparence est esthétique » | **Phénotype** : masse = promesses vérifiées, cicatrices = manipulations prouvées, pâleur = jeûne de preuves (canari) | T |
| Organisme injecté en bas de chaque page | Présence permanente | « il est toujours là » | N'apparaît sur une page que s'il y tient un constat (dépendance d'attributs) | T |
| ADN « MOCKDNA… » | Graine visuelle factice | « l'ADN est un identifiant » | **Génome** = gènes-paramètres actifs (R3) | T |
| Traits (curiosité, empathie, mémoire, intuition…) | Hasard, mots-clés d'URL | « les traits décrivent un caractère » | Paramètres mesurés : méfiance = seuil, mémoire = durée de rétention des promesses, curiosité = part du budget de rejeu | T |
| Énergie | Jauge qui conditionne déjà la digestion [C] | « l'énergie est un score » | **Métabolisme** : budget réel de calcul (GPU, rejeux par nuit) | T |
| Faim | Implicite | « la faim est un état d'humeur » | Promesses non vérifiées en attente de rejeu | T |
| Conscience | Jauge sans référent | – | Rien de mesurable : à fondre dans « vigilance » = couverture des engagements | F (énergie) |
| Mutations | Hasard | « la mutation est aléatoire et gratuite » | Variation d'un paramètre de gène, évaluée par backtest | T (R3) |
| Générations, lignées, codes SYMB1, héritage = moyenne | Généalogie cosmétique | « hériter = faire la moyenne » | Héritage des gènes prouvés ; lignée = cercle d'observation de confiance | T (R3) |
| Mort (absente) | – | « l'organisme est immortel » | Mort des gènes non confirmés ; testament = export des gènes prouvés | Ajout dans R3 |
| Nutrition (boutons « Nourrir ») | Décor | « l'utilisateur nourrit » | Contredit le principe : la nourriture est l'observation vérifiable | S |
| Rituels à barre de progression (Méditation quantique, Collecte d'énergie, Synchronisation neurale, Rituel de mutation) | Factices | – | Aucun référent | S |
| Rituel de brouillage canvas/WebGL (réel, 10 min, un onglet) | Défense | « la défense est un rituel » | **Réflexe** silencieux ; sert aussi à donner au jumeau l'empreinte d'un inconnu | T (secondaire, consensuel) |
| `FingerprintProtection` (monde isolé, sans effet [C]) | Inopérant | – | Doublon du précédent | F puis S |
| Déphasage temporel (micro-latences) | Débranché | – | Aucun effet prouvé, risque de casser les sites | S |
| Communion de fréquence | Débranché | – | **Co-observation synchronisée** : une lignée observe le même produit à la même minute pour écarter les variations dans le temps (prérequis d'une comparaison de prix honnête) | T |
| Instinct de structure | Débranché | – | Signature structurelle d'étape sans texte (R2) | T |
| Murmures dédupliqués | Messages de « friction » | « le murmure informe » | Unique canal de sortie, réservé aux constats, avec un budget quotidien (moins mais vrai) | T |
| Résonance DOM (mutations sans action) | Capteur non montré | « friction = surveillance » | Capteur des minuteurs, stocks et prix qui bougent seuls (R1) | T |
| Comptage des traqueurs et pop-ups chaque seconde | Non montré | – | Entrée du détecteur de lésions (pop-up après refus) ; le comptage seul est consensuel | F (R2) |
| Temps de chargement | Non montré | – | Pas de valeur | S |
| Clics, défilement, attention | Collectés, non montrés | « mesurer l'attention » | Capteurs d'intention et de lésion (R2) | T |
| Prédicteurs (Action, Click, Navigation, Attention), `BehaviorPatterns`, `PredictionPanel` | Prédiction pour le spectacle | « prédire pour montrer » | Estimateurs d'intention : l'écart est le signal (R2) ; supprimer `PredictionPanel` | T |
| Cortex (8 états, DraftModel 19 règles, Oracle, seuil adaptatif, RAG, anti-empoisonnement, télémétrie) | Débranché | « détecter des scripts malveillants » | Le **système immunitaire** des gènes : cycle de vie, seuil, défense contre l'empoisonnement. Les 19 règles de sécurité restent silencieuses (antimalware = consensus) | F (R3) puis brancher |
| NeuralMesh (graphe nourri de latence) | Repli sans WebGPU | – | La latence n'a pas de sens ; le repli devient les extracteurs déterministes | S |
| `TrackerInterceptor` | Observation réseau, débranché | « compter des traqueurs » | Indice : présence de scripts de personnalisation ou d'urgence de fournisseurs connus (Mathur : 22 fournisseurs [S]) | T (capteur mineur) |
| Archéologie du DOM / Vision spectrale | Rituel | « révéler pour révéler » | Capteur d'options cachées ou pré-cochées et de frais masqués, au moment de l'engagement | F (R1/R2) |
| Détecteur d'autres extensions | Débranché | – | Intrusif, sans valeur pour l'hôte | S |
| Backend Express/Prisma | Débranché | – | Contraire à la doctrine | S (sauf relais muet, ci-dessous) |
| WebRTC P2P (énergie, conscience, mutations, chat ; popup ouvert ; Firefox refusé) | Échanges cosmétiques | « partager son état » | Transport d'observations mises en classes et de gènes ; asynchrone ; relais seulement (voir § 8) | T |
| Chat P2P | Réel | – | Risque de contenus illicites relayés et d'hébergement ; aucune nécessité | S (ou limité à la lignée) |
| Signalisation sur Render | Réelle | – | Boîte aux lettres muette qui ne garde que des agrégats k-anonymes [H] | T |
| Mutation partagée | Débranchée | – | Transfert horizontal de gène prouvé | T (R3) |
| Éveil collectif | Débranché | – | Quorum sensing : un motif ne s'affiche qu'au-dessus d'un seuil d'organismes indépendants | T (R2/R3) |
| Pacte de symbiose | Débranché | – | Contrat explicite : ce qu'il observe, ce qu'il partage, ce qu'il ne fera jamais ; c'est aussi l'écran de consentement exigé par les boutiques | T |
| Codes secrets, Konami, easter eggs, rituels saisonniers, pleine lune, éclipses (doc mystique) | Fiction | – | Aucun | S |
| Relais de résilience « pour contourner les censures » (README) | Annoncé | – | Relayer le trafic de tiers = risque juridique majeur | S |
| Intelligence collective par vote distribué, réseau d'organismes, événements mystiques, backup communautaire (`src/social`) | Débranchés | « voter » | On partage des mesures, pas des votes ; le backup communautaire expose des données | S |
| Neuromodulation (dopamine, cortisol) | Simulation | – | « Inflammation » = nombre de lésions du jour (R2) ; le reste est à supprimer | T (minime) |
| Épigénétique logicielle, backpressure | Technique | – | Vrai métabolisme : met des gènes en sommeil sous contrainte | G |
| `QuorumSensing` inter-contextes | Verrous IndexedDB | – | Infrastructure ; garder, et réserver le nom au vrai quorum | G |
| `ThoughtSynthesizer`, bulles de pensée | Mortes | – | Aucun | S |
| LLM local WebLLM | Réel, opt-in | « le LLM lit et juge » | Classifieur de blocs et rédacteur de pièces ; jamais juge de véracité | T |
| Extraction de 3 à 6 affirmations, classement de relation | Réel | « la mémoire sert à comprendre » | Extraction de **promesses** et d'affirmations datées ; le classement « contredit » sert R1 pour les articles modifiés | T |
| Mémoire de croyances (500, non chiffrée) | Réelle | – | Registre des engagements + croyances datées ; **chiffrer** | T |
| Journal « ce qui a bougé aujourd'hui » | Réel | – | « Ce qui n'a pas été tenu / ce qui a changé depuis que tu l'as vu » | T |
| Chat sur la mémoire | Réel | – | « Qu'est-ce qu'on m'avait promis chez X ? » | G |
| Score de fiabilité d'une page | Réel | – | Jugement d'opinion, faible à 0,5 Md, risque de dénigrement, consensuel | S |
| Fourrage (questions de curiosité) | Réel | « chercher pour comprendre » | La faim porte sur les promesses à vérifier : le rejeu est le fourrage | T |
| Grammaire d'agentivité (régime, chambre d'écho, fatigue ; toujours contournable) | Réelle | « résister à ton régime de lecture » | Résister sur une **lésion mesurée** (« la dernière fois dans ce tunnel, tu es reparti avec 2 options en plus ») ; toujours contournable | T |
| Rêve, `DreamProcessor`, `CircadianRhythm`, clustering ARC des domaines | Réel / débranché | « le rêve synthétise » | Rejeu hippocampique des promesses ; l'ARC regroupe les sites qui partagent la même machinerie de manipulation | T |
| Export, effacement, exclusion de domaines | Réels | – | Obligatoires (RGPD, boutiques) | G |
| Embedding sémantique opt-in | Réel | – | Dédoublonnage des promesses et des affirmations | G |
| `MeaningFragment` / `CollectiveSignal` | Logique sans transport | « partager du sens » | Observation partagée : clé hachée + classe de valeur + jour arrondi + type | T |
| Lecture différentielle (proposition 1) | Proposée | – | Organe secondaire : « cet article a changé depuis que tu l'as lu » (R1) plutôt que « tu l'as déjà lu » | F (R1) |
| Immunité plasmidique (proposition 2) | Proposée | – | Son expression conditionnelle devient la règle de sécurité générale ; la comparaison de personnalisation devient un organe de R1 | F (R1/R3) |
| Statistiques, métriques, `EvolutionHistory`, `NetworkGraph`, `GlobalNetworkGraph`, `DataStreamMonitor`, `ResiliencePanel`, `RelationshipMap` | Tableaux | – | Une seule vue « carnet » (promesses, constats, pièces, gènes) | F / S |
| `GenomeVisualizer`, `TransmissionGraph` | Décor | – | Montrent les vrais gènes, leur vigueur et leur origine | T |
| Onboarding, invitations | Réels | – | Recentrés sur le pacte et la lignée | G |
| Paramètres (animations, qualité) | Réels | – | Inchangés | G |
| « Noyau Sentinel », `PatternDetector` (ébauche) | Ébauche | – | Remplacé par le détecteur de lésions | F (R2) |

---

## 7. Les manipulations de la toile : ce qu'un collectif peut prouver et qu'un navigateur seul ne peut pas

| Manipulation | Navigateur seul | Collectif d'organismes | Démontrable ? | Limite |
|---|---|---|---|---|
| Minuteur qui repart, « offre » qui survit à l'échéance | Partiel (il peut recharger lui-même) | Oui : répétition sur plusieurs organismes et plusieurs jours | **Oui** (méthode de Mathur [S]) | Ne prouve pas l'intention |
| Stock « plus que N » qui ne baisse jamais | Faible | Oui, si la même valeur est vue sur des semaines par plusieurs organismes | **Oui**, par la durée | Le stock peut être réapprovisionné |
| Fausse réduction (prix barré au-dessus du plus bas des 30 jours) | Seulement si l'utilisateur a vu le prix | Oui : mémoire de prix distribuée sur 30 jours | **Oui**, au regard de la règle des 30 jours [S/H] | Couverture du collectif ; exceptions légales (denrées périssables, produits récents) |
| Prix personnalisé (même produit, même minute, prix différents) | Avec le jumeau sans cookies : partiel | Oui : co-observation synchronisée, distribution des prix | **Oui** pour l'écart ; **non** pour la cause | « Difficile de prouver la discrimination sans accès au code de tarification » ($heriff [S]) ; fiscalité, livraison, tests A/B |
| *Steering* (ordre des résultats selon l'utilisateur) | Non | Oui | **Oui** (Northeastern [S]) | La personnalisation est souvent légale |
| Frais qui apparaissent entre panier et paiement | Oui (capture au clic) | Renforce (fréquence) | **Oui** | – |
| Conditions modifiées après engagement (CGU, annulation) | Oui, si capturées au clic | Renforce | **Oui** (version datée) | Le droit applicable dépend de la date d'acceptation [H] |
| Article réécrit après publication, sans mention | Oui, si lu | Oui (versions vues par d'autres) | **Oui** pour la modification (NewsDiffs [S]) | Pas l'intention ; les mises à jour légitimes sont fréquentes |
| Obstruction (tunnel de résiliation, refus de cookies plus difficile) | Une lésion isolée | Oui : taux de lésion par étape | **Oui**, par l'effet (R2) | Exige un quorum |
| Contenu différent selon le profil (titre, mise en avant) | Avec le jumeau : partiel | Distribution | Écart **oui**, motif **non** | Les tests A/B sont légitimes |
| Campagne coordonnée (mêmes formulations, simultanément, sur plusieurs domaines) | Non | Co-occurrence de quasi-doublons | **Indice seulement** | Les dépêches d'agence produisent le même signal |
| Faux avis | Non | Rafales temporelles observées | **Faible** | Fakespot, outil spécialisé, a fermé [S] ; écarter |
| Pistage, empreinte | **Oui, seul** | N'ajoute rien | Oui | Sans valeur collective : consensus |
| Désinformation (« vrai / faux ») | Non | Non | **Non**, c'est un jugement | Hors champ : risque de dénigrement et de diffamation |
| Visibilité réduite de tes propres contenus (« shadow ban ») | Non | En théorie, les organismes d'amis vérifient | **Non vérifié** [H] | Touche à la vie privée des tiers ; à explorer plus tard |

Règle de restitution qui découle du tableau : l'organisme **ne montre jamais un verdict**, seulement une **mesure** (« vu 14 fois, 9 organismes, du 2 au 13 décembre ») que l'hôte peut rejouer.

---

## 8. Nouveauté et liberté d'exploitation

### Brevets trouvés

| Brevet | Objet | Statut, territoire | Risque pour… | Contournement |
|---|---|---|---|---|
| **US 12542796 B2** (IBM), « Dark pattern detection and mitigation » [S, https://patents.google.com/patent/US12542796B2/en] | Détecte la navigation vers une page, identifie les éléments web, les score par un réseau de neurones (CNN), puis applique une mitigation « substantiellement immédiatement » | Actif aux États-Unis, priorité 16/12/2021, expiration indiquée juin 2044 ; famille WO2023109261A1 ; **pas d'EP vu** [S] ; revendication 1 lue seulement en partie | R2 : moyen aux États-Unis, faible en France tant qu'aucun EP n'est délivré [H] | R2 ne classe pas les éléments a priori et ne mitige pas à la navigation : il agit après une lésion constatée, et à partir d'un quorum. À faire confirmer par un conseil |
| **US 11386181** (Webroot, puis Open Text) [S, https://patents.google.com/patent/US11386181] | Empreinte côté serveur comparée à une empreinte côté client calculée par un script injecté, pour détecter une page altérée | Actif aux États-Unis jusqu'en 2035 ; pas d'EP vu | R1 : faible (pas d'empreinte côté serveur ni de script fourni par le site) | – |
| US 5978842, US 6012087 (détection de changement de pages par signatures) [S via recherche] | Changement de page côté client | Années 1990, donc expirés par l'âge (20 ans maximum) [H : statut non rouvert] | Aucun ; c'est de l'**art antérieur libre** | – |

Requêtes sans résultat pertinent : « patent detecting price discrimination comparing prices displayed to different users browser plugin crowdsourced ».

### Grille légale par concept

| Rubrique | R1 parole tenue | R2 lésion et piste | R3 vie et gènes |
|---|---|---|---|
| **RGPD** | Moyen. Registre local = traitement pour l'usage personnel de l'hôte [H : l'éditeur reste-t-il responsable de traitement ? à qualifier par un avocat]. Partage = clé hachée + classe de prix + jour arrondi : risque de ré-identification par croisement, d'où k-anonymat, aucun identifiant stable et un consentement explicite | **Élevé**. Données comportementales : AIPD probable ; ne partager que des signatures structurelles et des issues | Faible (gènes sans URL ni texte) |
| **ePrivacy art. 5(3)** | Accès au terminal par une extension installée volontairement : consentement à l'installation et par fonction. Lignes directrices 2/2023 de l'EDPB repérées, non lues pour les extensions [H] | Idem | Idem |
| **Dénigrement / diffamation** | Moyen. Afficher « minuteur qui repart » sur une page marchande, c'est divulguer une information discréditante. Il faut une base factuelle suffisante, un sujet d'intérêt général (protection des consommateurs) et de la mesure [S, Cass. com. 9 janv. 2019]. Adaptation : mesure chiffrée et datée, jamais de qualification, affichage **seulement à l'hôte**, aucune page publique de classement. Diffamation (loi de 1881, personnes) : non vérifiée [H] | Moyen. Idem pour la « piste » : formuler « 9 organismes sont sortis par ici », pas « ce site piège » | Faible ; la mort des gènes non confirmés est en soi un garde-fou |
| **DSA** | SYMBIONT n'est pas une plateforme tant qu'il ne diffuse pas de contenus de tiers au public [H]. D'où la suppression du chat et l'absence de texte libre dans le P2P. L'art. 25 vise les plateformes [S] : il sert d'argument, pas d'obligation pour SYMBIONT | Idem | Idem |
| **Conditions d'utilisation, bases de données** | Moyen. Une interdiction contractuelle de l'extraction automatisée est opposable même à des données non protégées par le droit des bases de données (CJUE, Ryanair c. PR Aviation, C-30/14) [S, https://www.pinsentmasons.com/out-law/news/website-operators-can-prohibit-screen-scraping-of-unprotected-data-via-terms-and-conditions-says-eu-court-in-ryanair-case]. Adaptation : rejeu limité aux pages vues par l'hôte, une requête par promesse, aucun usage commercial, aucune base centrale | Faible (rien n'est extrait des sites) | Faible |
| **Concurrence / pratiques commerciales** | Les pièces servent l'hôte et SignalConso, ce qui est un usage prévu [S]. Ne jamais monétiser par affiliation (conflit d'intérêts) | – | – |
| **Chrome Web Store** | Usage unique étroit [S] : formuler « tenir les sites à leurs promesses envers vous ». Activité de navigation seulement pour une fonction visible, divulgation visible et consentement [S]. Pas de code distant ; les poids WebLLM sont des données, probablement admis mais ambigus [S] : demander à l'équipe de revue | Idem ; la collecte comportementale doit être visible | **Gènes = données, pas de mini-langage** [S] |
| **Firefox AMO** | `data_collection_permissions` obligatoire pour toute nouvelle extension depuis le 3 novembre 2025 [S, https://blog.mozilla.org/addons/2025/10/23/data-collection-consent-changes-for-new-firefox-extensions/] ; activité de navigation seulement comme fonction principale ; politique de confidentialité hébergée sur AMO [S via recherche] | Idem | Idem |
| **Risque propre au P2P** | **IP visible des pairs** : ICE expose les adresses (RFC 8828 : le mode 1 « MUST NOT » sans consentement) [S, https://www.rfc-editor.org/rfc/rfc8828.html]. Adaptation : relais seul (TURN) ou boîte aux lettres asynchrone ; coût : plus d'échecs de connexion sans candidats « host » (environ ×10 selon une présentation W3C, [S via recherche, non rouvert]). **Contenus illicites** : supprimer le chat. **Empoisonnement / sybil** : rien ne s'affiche sans rejeu local ; quorum d'organismes d'âges et de lignées différents | Idem ; une fausse piste est le risque principal : n'afficher que si la page courante correspond structurellement | Défense du Cortex et mort des gènes |
| **Comptes utilisateurs** | Les plateformes peuvent fermer les comptes des utilisateurs d'extensions d'observation (Ad Observer [H]) : exclure par défaut les espaces connectés de grandes plateformes | Idem | – |
| **Marque « SYMBIONT »** | Non vérifiée (INPI, EUIPO) [H] | | |
| **Verdict** | **À adapter** | **À adapter** (AIPD, quorum) | **Feu vert** |

*À faire valider par un conseil en propriété industrielle et un avocat avant tout lancement.*

---

## 9. Concepts écartés et pourquoi

| Concept | Raison |
|---|---|
| Proposition 1 telle quelle (lecture différentielle) | Variante du mur (aide à la lecture) ; attributs A1 et A3 intacts. Gardée comme organe secondaire de R1 (« l'article a changé depuis ta lecture ») |
| Proposition 2, comparaison de personnalisation et témoins vierges | Existe déjà ($heriff 2013, Northeastern 2016). Seule l'expression conditionnelle est gardée, comme règle de sécurité |
| Jumeau naïf comme concept autonome | Le principe du point de vue de contrôle existe déjà (serveurs de Northeastern). Devient un organe de R1 |
| Score de fiabilité ou de désinformation | Jugement d'opinion, consensuel, faible avec un petit modèle, risque de dénigrement |
| Réputation partagée des sites (votes) | Mur, case 6 ; précédent WOT |
| Brouillage du profil publicitaire (clics fictifs) | Existe (AdNauseam) ; problème avec Chrome [S] |
| Détection de faux avis | Indémontrable côté client ; Fakespot a fermé [S] |
| Relais de résilience contre la censure | Relayer le trafic de tiers : risque juridique et de boutique |
| Preuve cryptographique TLSNotary intégrée | Exige un vérificateur et un proxy serveur [S] : hors doctrine. Option future pour les pièces à fort enjeu |
| Apprentissage fédéré de signatures de traqueurs | Consensus (listes de blocage) ; valeur marginale pour l'hôte |
| Organisme « sentinelle » qui vit sur un profil vierge permanent | Pas d'accès MV3 à un profil séparé [H] ; remplacé par le jumeau sans cookies |
| Vérification de « shadow ban » par des organismes amis | Vie privée des tiers ; non vérifié ; à reprendre plus tard |
| Tout le registre mystique non transformé (codes secrets, saisons, éclipses, Konami) | Aucun référent réel |

**Ce qu'il faudrait savoir pour aller plus loin**
- La part réelle de pages marchandes françaises qui exposent le prix sans JavaScript (test R1-1).
- La fréquence réelle des promesses rompues dans une navigation ordinaire (test R1-2). C'est la donnée qui décide si l'être est indispensable ou simplement intéressant.
- La position d'un avocat sur le statut de l'éditeur (responsable de traitement ou non) quand tout reste local.

---

## 10. Leçons de méthode à ajouter à `lecons.md`

1. **Diagnostiquer pourquoi un produit fait « décor » avant de lui chercher des fonctions.** Le symptôme typique : un état affiché qui n'est relié à rien, ou pire, un nombre décoratif qui gouverne une fonction réelle. Le remède : relier chaque état à une grandeur mesurée (métabolisme = budget réel). Erreur d'origine : les propositions précédentes ajoutaient des organes sans toucher au découplage. 14/12/2026, étude SYMBIONT.
2. **« Indispensable » se cherche du côté des enjeux récurrents et coûteux** (argent, temps, litige, échéance), pas du côté de la compréhension. Demander : « que perd l'utilisateur le jour où il désinstalle ? ». Si la réponse est « rien d'urgent », le concept est un confort. 14/12/2026.
3. **Pour un concept qui « détecte », vérifier tôt le droit de dire.** Accuser un tiers (dénigrement, diffamation) peut tuer un concept juste. La parade de conception, « mesurer sans qualifier, rejouer localement, ne parler qu'à l'hôte », se pense dès l'arbre C, pas au contrôle légal final. 14/12/2026.
4. **Lire les règles des boutiques comme des contraintes de forme, pas seulement comme un filtre.** L'interdiction des interpréteurs distants a imposé que les « gènes » soient des paramètres, et cette contrainte a rendu le concept plus sûr. 14/12/2026.
5. **Quand l'utilisateur fournit déjà des idées, les passer au mur et à la nouveauté en premier.** La comparaison de personnalisation existait depuis 2013 ; il fallait le dire avant de construire dessus. Complète les leçons 6 et 8. 14/12/2026.
6. **Une page payante (redirection « tollbit ») ou en 403 se contourne par une autre source primaire**, par exemple un PDF de la Cour de cassation enregistré localement puis lu avec Read. Sinon, le fait reste [H] dans le rapport. 14/12/2026.
