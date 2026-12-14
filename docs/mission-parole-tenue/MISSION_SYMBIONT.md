# Mission SYMBIONT — « La parole tenue »

Date : 14 décembre 2026. Dépôt : `pinfada/SYMBIONT` (public). Tu es l'orchestrateur de cette mission.
Le propriétaire tient particulièrement à ce projet. Il juge que le produit actuel « fait très déco » et n'atteint pas son potentiel. Il lira ton bilan, pas ton journal.

Pièces jointes à lire en entier avant d'agir :
- `symbiont-rupture.md` : l'étude d'innovation (raisonnement, sort des 55 organes, grille légale, tests).
- `ETAT_DES_LIEUX.md` : ce que le code fait réellement aujourd'hui, avec fichiers et lignes.
- Page de cap remise au propriétaire : https://claude.ai/artifact/7q5uVSnpN9QYNqNU7yfpUk (privée ; son contenu est repris ci-dessous).

## 1. Le cap (le propriétaire a ordonné le lancement sur cette base le 14/12 ; ne pas le rediscuter, signaler ce qui le contredit)

SYMBIONT devient **un organisme qui tient le web à sa parole envers son hôte, et dont la vie est la comptabilité de ce qu'il a prouvé**. Trois organes, un seul être :

1. **La parole tenue (mémoire).** Au clic d'engagement (payer, réserver, commander, s'abonner, valider), l'organisme capture ce que le site promet : prix, prix barré, conditions d'annulation, minuteur, stock, frais. Il revérifie plus tard et remet une **pièce datée** (promesse d'origine, constat, horodatages, empreintes).
2. **La lésion et la piste (immunité).** Il reconnaît une manipulation au dommage causé à l'hôte (boucle dans un tunnel, retour arrière immédiat, panier qui grossit seul), pas à l'apparence de la page. Les organismes se transmettent la piste de sortie.
3. **La vie comme comptabilité (ADN).** Un gène = un réglage de détecteur (paramètres, jamais du code). Il gagne en vigueur quand il produit un constat confirmé localement, il meurt sinon. L'héritage transmet les gènes prouvés. L'énergie = le vrai budget de calcul. La créature WebGL montre ces grandeurs réelles.

L'ambition d'origine du propriétaire reste entière : un organisme vivant qui se nourrit de la toile, apprend de la navigation, communique avec d'autres organismes et partage son ADN pour détecter les manipulations. Le réseau est nécessaire, pas décoratif (un double sans cookies est refoulé par 17 marchands français sur 20 : seuls de vrais organismes peuvent comparer).

## 2. Règles de conception non négociables

- **Mesurer, ne jamais accuser.** Aucune qualification d'un site (« arnaque », « piège »). Mesure chiffrée et datée, affichée seulement à l'hôte. Aucune page publique, aucun classement.
- **Les gènes et tout ce qui se transmet entre organismes sont des données** (seuils, sélecteurs, classes de valeurs). Aucun interpréteur, aucun code reçu à distance (règle MV3 du Chrome Web Store).
- **Rien ne sort du poste sans consentement explicite.** Ce qui est partagé ne contient ni URL, ni texte de page, ni identifiant stable. Tant que la garantie n'est pas démontrée, le partage sortant est **désactivé par défaut** et ne se prouve qu'entre organismes de test.
- **Expression conditionnelle** : un gène reçu rend attentif ; rien ne s'affiche tant que l'organisme receveur n'a pas constaté le schéma lui-même.
- **Hors champ** : désinformation, faux avis, score de fiabilité des pages, relais anti-censure, chat entre pairs.
- **Exclusions par défaut** : banque, santé, administration, navigation privée, champs de mot de passe.
- **Extracteurs déterministes d'abord** (JSON-LD `Offer`, microdonnées, motifs de minuteur et de stock) ; le modèle de langage local ne sert qu'à classer un bloc et à rédiger la pièce. Tout doit fonctionner sans WebGPU.
- Doctrine du dépôt maintenue : 100 % local, additif, souverain, « moins mais vrai ».

## 3. Le parcours et ses preuves

La mesure de progrès est **une preuve jouée de bout en bout**, pas un nombre de PR.

**Étape 1 — Vérité.**
- Retirer ou masquer le factice : boutons « Nourrir », rituels à barre de progression, codes secrets, ADN `MOCKDNA…`, bloc d'état WebGL à valeurs fixes, lien `[EXTENSION_ID]`.
- Supprimer la collecte des frappes (`src/content/collectors/InteractionCollector.ts`, `sequence: keySequence.slice(-5)`), la permission `management`, la connexion automatique au serveur de signalisation et aux STUN à l'ouverture du popup.
- Sortir le code mort du paquet (environ 32 000 lignes non atteintes ; voir l'état des lieux) sans supprimer ce que les étapes suivantes réutilisent (Cortex, `collective.ts`, rêve, résonance DOM, rituels à transformer).
- Corriger `CLAUDE.md` et le README là où ils affirment ce que le code ne fait pas (chiffrement, « 100 % local »).
- Preuve : sur 10 pages visitées, aucun appel réseau sortant de l'extension hors téléchargement de modèle demandé ; test automatique.

**Étape 2 — La parole tenue sur une boutique d'essai.**
- Une boutique locale de test (fixture) : minuteur qui repart au rechargement, prix barré supérieur au plus bas des 30 jours simulé, conditions qui changent entre panier et confirmation, frais ajoutés au paiement.
- Scénario Playwright avec l'extension chargée : engagement → capture → revérification forcée → « 1 promesse non tenue » à l'ouverture → pièce générée.
- Critère : la pièce contient la promesse d'origine, le constat, les empreintes et les horodatages ; le scénario passe deux fois de suite ; il passe sans WebGPU.
- À mesurer et à rapporter : la revérification lancée depuis l'intérieur de l'extension obtient-elle le prix sur de vrais marchands ? (Mon essai depuis un script : 3 sur 20. Depuis l'extension : non testé.) Respecter un rythme humain : une requête par promesse, pages déjà vues par l'hôte seulement, permission d'hôte optionnelle demandée site par site.

**Étape 3 — Paquet d'essai de terrain. ARRÊT.**
- Produire un paquet que le propriétaire installe sans ligne de commande (Chrome d'abord), avec une page d'accueil qui dit ce que l'organisme observe, retient et ne fait jamais.
- Un carnet local simple : promesses retenues, constats, pièces.
- **Tu t'arrêtes ici et tu attends le propriétaire.** Il portera l'organisme deux semaines avec deux volontaires. Critère de poursuite : au moins une promesse rompue utile par personne et par quinzaine. Les étapes 4 à 7 ne démarrent pas sans son accord.

**Étapes suivantes (préparer, ne pas coder avant accord)** : 4. le gène et sa vie (sélection par constats confirmés, mort, héritage, créature dessinée par ses preuves) ; 5. la transmission entre organismes (mesures mises en classes, relais, quorum, regard synchronisé sur un même produit) ; 6. la lésion et la piste ; 7. mise en service (chiffrement de la mémoire, pacte de consentement, publication signée Firefox et Chrome).
Pendant l'attente de l'étape 3, tu peux rédiger les ADR et les formats (schéma de gène, format d'observation partagée) en brouillon, sans code produit.

## 4. Ce que tu ne fais pas

- Aucune fusion dans `main` sans accord explicite du propriétaire. Tout arrive en PR ; il valide.
- Aucune publication (boutiques, release signée, tag), aucun déploiement, aucune modification du serveur de signalisation sur Render.
- Aucune requête automatisée en masse vers des sites marchands réels ; les essais sur sites réels restent ponctuels et à rythme humain.
- Aucun secret dans le dépôt (il est public), aucune donnée de navigation réelle dans les fixtures.
- Ne réécris pas l'histoire git ; ne supprime pas les branches existantes.

## 5. Manière de travailler

- **Base** : `origin/main`. La branche `agent/fix-cognitive-memory-summary` porte un commit de plus (`1e04760`, calibration de la résonance DOM et rituel anti-empreinte) : évalue s'il faut le reprendre, dis-le dans ton plan.
- **Plan d'abord** : avant tout code, écris `docs/mission-parole-tenue/SUIVI.md` (plan d'une page, découpage en pistes, risques, ce que tu as vérifié dans le code) sur une branche `mission/parole-tenue`, puis enchaîne sans attendre de validation : le cap est décidé.
- **Parallélise** : plusieurs fils enfants en même temps, une piste par fil, **territoires de fichiers disjoints**, numéros d'ADR réservés avant écriture. Ne mets jamais deux agents sur les mêmes fichiers.
- **Celui qui code ne se relit pas** : toi et tes fils de code êtes sur Codex/GPT ; toute relecture se fait par un fil Claude (Sonnet par défaut ; Opus seulement pour ce qui touche à la collecte, au partage ou aux permissions). Le niveau le moins cher qui suffit, jamais le plus récent par défaut. Une passe de relecture, deux au plus.
- **Chaque piste finit par une preuve jouée et chronométrée**, pas par une PR. Si les tests passent, livre et avance : pas de sur-qualification.
- **TDD** là où c'est du code produit ; les tests existants (Jest) doivent rester verts ; les 160 tests Playwright sont aujourd'hui tous ignorés : n'en réactive que ce qui sert le parcours.
- **Archive chaque fil enfant** dès que son travail est livré ou abandonné, après avoir vérifié que tout est poussé (`git status`, `git ls-remote`).
- **Attention aux attentes** : un enfant qui finit par « je reprends après le run en arrière-plan » déclenche une fin prématurée. Vérifie `thread output` avant d'attendre, et surveille un fichier ou un PID de ta mission, jamais un `pgrep` global.
- **Sandbox** : dans `vm run`, tout processus en arrière-plan est tué quand la commande rend la main ; lance les tests au premier plan. Démarre une étape lourde seulement avec 1 Gio libre au moins.
- **Crédits** : le compte en a consommé 46 % sur 30 jours. Pas de boucle récurrente, pas de fil laissé actif sans travail.
- **Compte rendu** : tiens `SUIVI.md` à jour et termine chaque point d'étape par l'état du parcours (étape, preuve jouée ou non, temps mesuré), ce qui reste non vérifié, et les décisions que tu attends du propriétaire. En français, phrases simples, sans jargon interne.

## 6. Points que tu dois signaler, pas trancher

- Tout ce qui touche au droit (dénigrement, RGPD, conditions d'utilisation des sites, règles des boutiques) : applique les règles du § 2 et liste les questions ouvertes pour un avocat ; ne conclus pas à sa place.
- Toute suppression d'un organe que l'étude classe « à transformer » plutôt que « à supprimer ».
- Tout écart entre l'étude et ce que tu constates dans le code.
