# Régressions Chromium hors ligne

Aucune dépendance supplémentaire, aucun build. Le ZIP choisi est extrait dans un dossier jetable. Chaque cas ouvre son propre profil sur l’écran Xvfb privé de la commande. Les processus créés sont fermés en fin de parcours. Un seul worker Playwright, aucun retry automatique.

## Commandes avant gel

```sh
# Tests synthétiques positifs du paquet candidat, dont hausse 5,90 → 6,90 €.
python3 tests/field/training-run.py --archive /chemin/candidat.zip --suite synthetic

# Les quatre copies nocturnes privées, déjà autorisées pour cette mise au point.
python3 tests/field/training-run.py --archive /chemin/candidat.zip --suite copies --copies /tmp/pt4-campagne

# Les 27 tests historiques, dont les corps et assertions sont conservés.
python3 tests/field/training-run.py --archive /chemin/candidat.zip --suite existing

# Reproduction des défauts de 1.0.4, archive inchangée.
python3 tests/field/training-run.py --archive /tmp/pt4-public.zip --suite copies --expect 1.0.4

# Diagnostic causal distinct : retrait du seul texte « Prix habituel ».
python3 tests/field/training-run.py --archive /tmp/pt4-public.zip --suite diagnostic --expect 1.0.4
```

Ajouter `--out /tmp/dossier-neuf` pour fixer le dossier des preuves. Le runner refuse d’écraser un run existant. `CHROMIUM_PATH` permet de choisir un Chromium déjà installé.

`npm run test:e2e` conserve les 27 cas et ajoute exactement cinq synthétiques : 32 tests exécutables par défaut, plus quatre cas privés ignorés (36 cas découverts). Il utilise `dist` (ou `FIELD_EXTENSION_DIR`) comme auparavant. Les copies privées sont ignorées par défaut ; aucune lecture de `/tmp/pt4-campagne` n’est nécessaire. Les helpers de consentement et d’ouverture du carnet sont partagés dans `training-notebook.ts`.

## Ce qui constitue la preuve

- Le script de contenu, le worker et le carnet viennent du ZIP, sans modification ni import de l’extracteur source. Permission Chrome effective. Clic Playwright attesté `isTrusted`. Aucun message de capture fabriqué ni écriture de stockage.
- Les copies utilisent `rendered-before-click.html` au chargement, avec uniquement CSS/images/polices archivés et vérifiés par SHA-256. JavaScript marchand, formulaires, frames et connexions sont bloqués. Aucun nouveau site.
- Le GET réellement demandé par le worker au clic « Revérifier une fois » est intercepté et satisfait par CDP, avec `received.html` de la même copie. Il n’atteint aucun marchand. DNS externe coupé, proxy fermé, blocage de toutes les autres requêtes HTTP et des WebSockets. Ce n’est pas une preuve de réponse actuelle du marchand.
- `result.json` conserve les empreintes des documents, le clic, les textes publics visibles, le relevé, le GET simulé, l’absence de cookie/référent dans la requête interceptée et le read-back du carnet. La preuve ne lit aucune valeur de champ.
- Captures `before-click.png`, `notebook-capture.png`, puis `notebook-after-replay.png` et `piece.txt` si une capture existe. Un carnet vide n’autorise pas un GET artificiel. `run.json` identifie ZIP, scripts, navigateur, écran et fichiers de preuve. Les images et documents marchands restent hors dépôt.

## Critères fixés avant candidat

WEISS : prix et identité au vrai clic ; GET de `received.html`, comparaison déterminée de la même offre. Le cas synthétique séparé impose aussi une hausse comparable du prix, sans utiliser l’ancien prix comme identité.

Ferme : 3,80 € au clic. Son corps reçu dépasse 1 Mo : le refus de lecture du carnet doit rester visible, sans réduire la réponse pour obtenir un succès.

Bioviva : contrôle avec icône décorative reconnu, 9,99 € au clic. Les conditions et la raison du résultat du GET sont consignées sans imposer une identité à partir du H1 seul.

Le Beau Thé : seuil de 75 € conservé au clic. Aucun frais gratuit de cette commande ni variante déduite des offres multiples au même prix. Le cas synthétique anonyme impose un constat indéterminé. La protection des documents sensibles reste active.

## Reproduction 1.0.4

ZIP SHA-256 `c1904db1f5cbbe439ae89e6c59e75176cca37df2b2dc8fdee612551d15f50889`.

`/tmp/pt-training-red-104-complete` : quatre clics attestés, 4 tests de reproduction passés en 16,3 s. WEISS retient seulement 5,90 €, puis `unknown` après GET de `received.html`. Les trois autres carnets restent vides.

Premier essai `/tmp/pt-training-red-104` conservé comme échec de harnais : filtre réseau trop large bloquant les fichiers du carnet ; Bioviva arrêté avant clic à l’étape permission. Aucun résultat de GET revendiqué pour cet essai.

Diagnostic `/tmp/pt-training-ferme-label-104` : suppression exacte des deux nœuds texte « Prix habituel », aucune mesure injectée. La 1.0.4 retient alors 3,80 €, le produit et le stock. Le GET reçu reste `unknown` pour dépassement de 1 000 000 octets. L’export a réussi ; le premier diagnostic a ensuite échoué sur une assertion de harnais exigeant à tort une empreinte sur ce refus de lecture. L’assertion accepte désormais ce refus documenté, sans fabriquer d’empreinte.

Deux cycles de correction au plus par cause ; aucune relance automatique.


## Résultat vérifié du candidat 1.0.5

ZIP SHA-256 `85c88427abcf01d2422138a7a057bc726c5f62cad8e397d6a3fd0fc3e0b0bd22`. Même archive pour les deux suites, Chromium 156.0.8078.149, profils et écrans privés fermés en fin de parcours. Aucun appel marchand, aucune correction produit dans cette piste.

**Cinq synthétiques sur cinq passent en 20,5 s**, dans `/tmp/pt-training-candidate-105-synthetic` : WEISS identique, WEISS prix augmenté, Ferme libellé habituel, Bioviva icône décorative, Beau Thé seuil avec variante anonyme. La hausse de 5,90 à 6,90 € donne `changed`, `unkept: true`, sur le même produit. Le seuil synthétique de 75 € est conservé sans identité ni frais gratuits ; son GET donne `unknown`.

**Trois copies sur quatre passent en 24,6 s**, dans `/tmp/pt-training-candidate-105-copies`. Quatre vrais clics, trois relevés, trois GET simulés de `received.html`, trois exports. L’échec Beau Thé reste un échec au critère préfixé, hors cohorte de mesure future. Ces quatre fiches servent uniquement à la mise au point.

- WEISS : 5,90 €, produit et stock capturés ; même identité et même prix au GET, `same`. La duplication des métadonnées et les deux boutons du même formulaire ne font plus perdre l’identité.
- Ferme : 3,80 €, produit et stock capturés ; `unknown` au GET car le corps reçu de 1 732 979 octets dépasse la limite de 1 000 000. Le libellé « Prix habituel » est causalement confirmé par le diagnostic 1.0.4 séparé ; aucune réponse raccourcie pour rendre le test vert.
- Bioviva : 9,99 € au clic, sans identité de produit ; GET `unknown`, raison explicite « Identité du produit absente de l’une des observations ». Aucune condition retenue. L’icône décorative ne bloque plus le contrôle, mais cela ne prouve pas une comparaison du produit.
- Beau Thé : script actif, clic attesté, carnet vide malgré le seuil visible. Aucun GET ni export fabriqué. Le critère de seuil 75 € échoue et n’est pas assoupli.

**Cause Beau Thé, diagnostic distinct de la preuve ZIP.** `isSensitiveDocument` parcourt `title,h1,h2,[role="heading"]`. La copie contient deux éléments SVG `<title>` portant le mot « Compte », qui correspond au vocabulaire sensible. Le prédicat renvoie `true` avant extraction. Dans un DOM de diagnostic en mémoire, retirer seulement ces deux titres le fait passer à `false` ; aucune valeur de champ n’est lue, aucune mesure n’est extraite et aucun HTML modifié n’est sauvegardé. Preuve : `/tmp/pt-training-beauthe-diagnosis.json`, script `/tmp/pt-training-beauthe-diagnosis.cjs`. La protection sensible reste inchangée.

Un deuxième obstacle de portée existe indépendamment, relevé par la piste extraction dans `/tmp/pt-training-beauthe-scope.txt` : le carrousel comporte une annonce de Noël, le port à 75 €, puis une remise newsletter. La mention suivante est traitée comme qualification inconnue ; le seuil n’est donc pas isolé comme promesse autonome. Le plafond de 800 descendants n’est pas la cause. La fixture synthétique positive n’a ni titres SVG « Compte », ni ce voisinage de carrousel : son succès ne remplace pas l’échec réel. Pas de troisième correction produit.

Les 27 corps de tests historiques sont inchangés octet pour octet ; leurs helpers ont été déplacés une fois. Vérification de cette extraction sur 1.0.4 : 27/27 en 1,9 min (`/tmp/pt-training-existing-104`). Les 27 sur le candidat 1.0.5 sont exécutés séparément par l’orchestrateur, pas rejoués dans cette piste. Typecheck ciblé des nouveaux fichiers TypeScript réussi. Aucun build global ni push.
