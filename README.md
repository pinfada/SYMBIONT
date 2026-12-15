# SYMBIONT · La parole tenue

SYMBIONT tient un carnet des engagements que vous prenez dans les boutiques que vous autorisez. Au clic sur un bouton d’engagement reconnu, il relève les conditions lisibles de l’offre. Vous pouvez ensuite demander une nouvelle lecture de la page et conserver les deux observations dans une pièce datée.

Le projet vise un organisme dont la vie dépend des constats qu’il confirme. La première étape est sa mémoire. L’immunité par les effets observés et l’héritage des détecteurs attendent la décision de terrain. [Cap du projet](docs/mission-parole-tenue/MISSION_SYMBIONT.md)

## Essai Chrome

1. Téléchargez le [ZIP Chrome depuis la branche de mission](https://github.com/pinfada/SYMBIONT/raw/refs/heads/mission/parole-tenue/docs/mission-parole-tenue/SYMBIONT-Chrome.zip) et décompressez-le dans un dossier que vous garderez pendant l’essai.
2. Ouvrez `chrome://extensions`, activez le **Mode développeur**, puis cliquez sur **Charger l’extension non empaquetée**. Choisissez le dossier contenant `manifest.json`.
3. Ouvrez une fiche produit, puis le carnet depuis l’icône SYMBIONT dans le menu des extensions. Autorisez la boutique avant votre engagement. Un ajout au panier retient le prix proposé au clic.

La notice accompagne l’archive. [Notice complète](docs/mission-parole-tenue/INSTALLER.txt) · [Chargement d’une extension locale dans Chrome](https://developer.chrome.com/docs/extensions/get-started/tutorial/hello-world#load-unpacked)

Le carnet fonctionne sans modèle, sans compte et sans WebGPU. Une revérification demandée contacte le marchand et lui révèle notamment l’adresse IP du poste. Les observations et la pièce restent dans votre profil. Le stockage de l’extension est en clair. Les empreintes permettent de comparer des relevés locaux. La boutique peut servir une autre variante, changer un tarif ou refuser la lecture.

La construction Chrome se fait avec `npm ci` et `npm run build`. Les fichiers chargeables se trouvent dans `dist/`. Après la construction, `python3 scripts/package-field.py` reproduit le ZIP de terrain. Les preuves de terrain se jouent avec `npm run test:e2e` après la construction. Le bilan décrit les conditions de l’essai et les limites observées. [Suivi de la mission](docs/mission-parole-tenue/SUIVI.md) · [Données du carnet](PRIVACY.md)

Le Cortex, le rêve, la résonance DOM, la cognition WebLLM et les prototypes de transmission restent disponibles dans les sources pour les étapes ultérieures. Leurs anciens points d’entrée sont documentés dans [l’état des lieux](docs/mission-parole-tenue/ETAT_DES_LIEUX.md).

Les notes sur le moteur WebGL, le démarrage du modèle local et les expériences Firefox décrivent le prototype antérieur. [README historique à la révision de référence](https://github.com/pinfada/SYMBIONT/blob/78a6ddf9bb5ea11597298bdf2f3a4a79c5cd7e4a/README.md)
