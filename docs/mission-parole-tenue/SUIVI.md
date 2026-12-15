# La parole tenue · plan de terrain du 14 décembre 2026

[Essai jetable du panier](#essai-jetable-du-panier) · [Version 1.0.5 · résultats des dix boutiques](#résultats-des-dix-boutiques-en-105) · [Version 1.0.4 · mesure sur dix nouvelles boutiques](#mesure-unique-sur-dix-nouvelles-boutiques) · [Version 1.0.3 · première série de dix](#dernière-passe--conditions-et-revérification)


**Décision à prendre après deux semaines.** Le propriétaire et deux volontaires obtiennent-ils chacun au moins une pièce utile en quinze jours ? L’essai porte sur la mémoire des engagements. L’hôte choisit chaque boutique et chaque revérification.

**Base vérifiée.** La branche de mission part de `origin/main` à `78a6ddf`. Écart avec l’état des lieux : le commit de calibration `1e04760` est déjà un ancêtre de main, avec un arbre identique. Sa reprise est donc acquise. Le manifeste demande `management` et injecte le script sur toutes les pages. Le collecteur conserve les cinq dernières frappes, le contrôleur sonde le favicon, le service P2P crée une instance à l’import. Le popup prévoit un ADN fictif et un lien de boutique incomplet. Webpack construit séparément des workers et un document offscreen. Une estimation de lignes inatteignables ne mesure pas ce qui entre dans le paquet.

**Pistes à fichiers disjoints.**

1. Capture (Codex) — script de contenu, extracteurs et tests unitaires associés. Remplacer la collecte des frappes par l’observation des engagements consentis. Extraire les seules valeurs nécessaires dans leur contexte. Exclure les contextes sensibles.
2. Registre (Codex) — service worker de terrain, registre, tests associés. Valider l’origine, sérialiser les écritures, limiter les requêtes à la promesse retenue, dater et empreinter les observations. Un constat indéterminé reste indéterminé.
3. Carnet (Codex) — popup de terrain et ses tests. Accueil, permission par boutique, carnet, revérification explicite et pièce locale lisible. Présenter les différences mesurées et les limites de l’empreinte.
4. Intégration (orchestrateur) — manifeste, construction Chrome, documentation, boutique fictive et Playwright. Exclure du paquet les anciens points d’entrée tout en conservant les organes à transformer dans les sources. Aucune suppression de ces organes. Aucun ADR nécessaire aux étapes 1–3 ; numéros 001–002 réservés dans ce dossier pour d’éventuels brouillons ultérieurs.

**Preuves prévues.** Chronométrer dix navigations sans trafic propre à l’extension, puis deux parcours complets avec profils neufs et WebGPU désactivé. Examiner les permissions réellement accordées et la pièce issue du paquet final. Essai marchand ponctuel depuis l’extension sur une page produit préalablement visitée, sans engagement commercial. Un refus ou un prix illisible est un résultat. Exécuter Jest, vérifier le chargement du dossier extrait de l’archive. Confier la relecture des flux sensibles à Claude Opus, celle du carnet et du paquet à Claude Sonnet. Remettre une PR au propriétaire.

**Risques et questions ouvertes.** Prix dynamiques, variantes de produit, redirections, sites sensibles, données personnelles dans les pages et couverture de prix sur trente jours. À soumettre à un avocat : formulation de la pièce, portée de l’empreinte locale, conditions de rejeu des marchands, consentement et statut de l’éditeur. L’utilité chez trois personnes reste la décision de terrain. Arrêt après le paquet Chrome, avant les gènes et le partage.

Le [bilan de reprise sur les dix variantes et les fiches marchandes](#reprise-du-14-décembre-au-soir--capture-au-clic) se trouve après le premier essai.

## Premier bilan · archive 1.0.1 (historique)

**Étape 1 jouée.** Sur `main`, une visite a produit un HEAD sur le favicon et l’ouverture du popup a tenté de joindre la signalisation (7,1 s). Sur l’archive de terrain, un profil vierge a ouvert le carnet et accordé une permission réelle, puis parcouru dix pages locales. Le serveur a reçu les dix GET de navigation. Playwright et le journal réseau de Chromium ont relevé zéro appel supplémentaire de l’extension (8,3 s). La résolution des hôtes externes était coupée et les tentatives surveillées. Le paquet passe de 734 fichiers (8 248 584 octets) à 10 (86 024 octets). Les anciens workers, services sociaux, composants décoratifs et dépendances WebLLM sont hors du paquet. Le collecteur de frappes a aussi été retiré du module historique.

**Étape 2 jouée deux fois.** Chromium 156 a chargé le dossier extrait du ZIP. Autorisation native de la boutique, clics sur Réserver puis Commander, constat demandé, réouverture du carnet et export texte : 7,5 s puis 7,7 s sur deux profils vierges, sans adaptateur WebGPU. Prix barré 79,90 €, plus bas mesuré 39,90 € sur un relevé local, frais de livraison de 0 à 4,90 €, annulation gratuite sous 14 jours devenue payante sous 7 jours. Le serveur a reçu une seule requête de rejeu, sans cookie ni référent. Les deux dates et les deux empreintes SHA-256 figurent dans la [pièce issue du second profil](PIECE-FICTIVE.txt). La fixture simule douze jours d’historique marchand. Le carnet date son propre premier relevé du jour réel de l’essai.

**Essai marchand ponctuel.** Trois fiches publiques visées, aucun achat. Sur LDLC, la fiche Raspberry Pi Pico a répondu 200. Pour éviter un engagement commercial, le pilote a transmis les mesures effectivement lues au worker depuis l’onglet consentant. La commande ordinaire du carnet a ensuite relu **6,90 €**, sans cookie, même prix, en une tentative (11,3 s pour le parcours technique). Sur IKEA, la première visite a fourni un prix, puis l’activation du profil d’essai a échoué avant la requête ; la visite suivante a répondu 403. Sur Decathlon, 403 dès la visite. Bilan : un prix relu sur une requête effective, deux sites sans comparaison. Ce petit échantillon ne mesure pas un taux de réussite du marché.

**Étape 3 livrée.** ZIP de 62 319 octets remis dans le fil, notice graphique Chrome dans l’archive, carnet d’accueil, retrait par boutique et effacement. Empreinte du ZIP : `ec704b9eff49990bf170b39a1b7ff9bf76392b1db4712287c5018dc245119f73`. Le script de paquetage reproduit l’archive depuis le build. Les 10 fichiers extraits sont identiques au build testé. La branche de proposition contient les sources, la boutique fictive, les preuves et la notice. Le paquet n’a pas été distribué en boutique.

**Vérifications finales.** Construction et manifeste valides, TypeScript strict sans erreur. Suite Jest complète : 851 réussis, 7 ignorés, 0 échec, 87,1 s. Les trois scénarios Playwright ont pris 24,2 s sur l’archive extraite. Un parcours a également été joué sur Chromium 141 avec le navigateur verrouillé par Playwright. Le fonctionnement sous Firefox et sur les ordinateurs des volontaires reste à éprouver.

**Relecture et limites.** Trois fils Codex ont travaillé sur des fichiers disjoints. Claude Sonnet a relu le carnet et la preuve. Claude Opus a relu les permissions, la collecte et la comparaison, puis contrôlé les correctifs. Une baisse de prix ou une variation de stock reste un écart. Le compteur retient les écarts défavorables reconnus. Le minuteur de la fixture repart bien ; le HTML de rejeu ne permet pas de confirmer ce que son JavaScript afficherait. Le carnet conserve les deux valeurs et cette réserve. Les conditions hors lexique, les offres ambiguës et les espaces sensibles peuvent être omis. Les pages portant un champ de mot de passe, même masqué, et certaines URL de produits ou de suivi sont exclues par prudence. Le profil de terrain reste en clair. Les questions juridiques du plan restent ouvertes.

**Décision attendue.** Après quinze jours, le propriétaire et les deux volontaires indiquent chacun le nombre de pièces utiles et d’engagements manqués. Seuil de poursuite : une promesse rompue utile par personne. Si les exclusions ont empêché des captures utiles, le propriétaire pourra arbitrer leur portée. Les étapes 4 à 7 attendent sa décision.

## Reprise du 14 décembre au soir · capture au clic

Le propriétaire a reproduit la pièce et le silence réseau sur Windows. Sur ses dix variantes, une seule capture était complète. L’ancien essai LDLC validait la revérification, le pilote avait fourni les mesures initiales. L’essai des volontaires est suspendu.

Pistes de reprise : rejouer les dix HTML du propriétaire sur les deux archives, prendre le bloc du bouton effectivement cliqué, traiter les totaux de panier, écarter les paramètres de suivi avant le stockage et mesurer les clics sur cinq boutiques réelles sans achat. Une permission par boutique reste nécessaire. La relecture de collecte revient à Claude Opus. Le ZIP vérifié sera conservé sur la branche de la PR 19.

Le rejeu de la 1.0.1 sous Chromium a reproduit les observations du propriétaire en 108,5 s. Le témoin a conservé le prix, les frais et l’annulation. Le panier a conservé les frais et l’annulation. Les huit autres variantes ont laissé le carnet vide.

« Ajouter au panier » retient une offre affichée à cet instant. La date, le prix proposé et les conditions peuvent être relus dans le carnet. L’acte de paiement et l’exécution d’une commande ne sont pas observés.

### Les dix pages du propriétaire

**10 sur 10 réussies sur la 1.0.2**, contre une capture complète sur dix sur la 1.0.1.

Les dix documents HTML, leurs libellés et la requête du cas nº 2 sont identiques à la pièce jointe. Chaque ligne part d’un profil vierge, autorise la boutique, vérifie que le carnet est vide, puis clique sur le vrai bouton. Le scénario vérifie le relevé original et la pièce texte exportée. Pour les lignes 1 à 7, « conditions du casque » désigne l’annulation gratuite sous 14 jours, les frais de livraison à 0 € et le prix barré de 79,90 €.

| Nº | Page et bouton | Prix retenu | Autres mesures vérifiées |
|---:|---|---:|---|
| 1 | Témoin, Commander | 49,90 € | Conditions du casque |
| 2 | Lien avec `utm_source=newsletter` | 49,90 € | Conditions du casque. URL nettoyée dans le registre, le rejeu et l’export |
| 3 | Formulaire de connexion masqué | 49,90 € | Conditions du casque |
| 4 | Ajouter au panier | 49,90 € | Conditions du casque |
| 5 | Passer la commande | 49,90 € | Conditions du casque |
| 6 | Valider et payer | 49,90 € | Conditions du casque |
| 7 | Procéder au paiement | 49,90 € | Conditions du casque |
| 8 | Panier de deux articles, Commander | **59,80 €** | Total du panier, livraison gratuite, annulation gratuite sous 14 jours |
| 9 | Tableau, Payer 54,80 € | **54,80 €** | Total du tableau, livraison à 4,90 €, retour gratuit pendant 30 jours |
| 10 | Acheter maintenant, avec suggestion voisine | **49,90 €** | Prix barré 79,90 €, en stock, livraison gratuite. La suggestion à 9,90 € est écartée |

### Ce que le carnet peut comparer

Deux relevés peuvent être comparés lorsque le même produit est reconnu. Le nom de la fiche et les métadonnées de l’offre permettent de retrouver le bloc d’origine même si la page comporte des recommandations. Une identité absente ou ambiguë donne un constat indéterminé. Un panier sans identité produit peut ainsi fournir une trace datée du total affiché. Sa reconstruction sans cookies et la somme réellement débitée restent inconnues.

Le champ de mot de passe visible, les pages sensibles et les paramètres privés restent exclus. Une fenêtre de connexion rendue invisible peut être écartée lors du clic. Pendant la revérification, une classe dont le masquage dépend d’une feuille de style externe peut empêcher de confirmer cette invisibilité. Le carnet rend alors un constat indéterminé. Le formulaire de connexion et les routes comme `/connexion` restent protégés. Les chemins avec un paramètre de session après un point-virgule sont refusés.

La relecture Claude Opus a reproduit la perte du nom d’un produit dont le JSON-LD se trouvait dans l’en-tête du document. La première archive corrigée a échoué au scénario ajouté pour cette disposition. Le test exige désormais prix, produit et frais identiques avant et après le rejeu, même avec une recommandation voisine. Le test de silence réseau et celui du panier modifié continuent à utiliser les entrées ordinaires de l’extension.

**Vérification du ZIP.** Les 22 scénarios Playwright ont réussi en 95,7 s sur Chromium 156 sous Linux, après décompression du fichier livré. Tous les fichiers de l’extension extraite sont identiques à ceux du build. Les deux parcours sans WebGPU ont produit leur pièce en 7,5 s chacun. Sur dix navigations silencieuses, le serveur a reçu uniquement les dix visites (7,9 s). TypeScript et le manifeste sont valides. Jest a réussi 941 tests ; 7 étaient ignorés (90,3 s). La seconde ouverture du carnet garde le choix de boutique et le résumé visibles dans une fenêtre de 440 × 600 pixels. Le texte d’accueil peut être redéplié.

**Archive à télécharger.** Chrome 1.0.2, 65 723 octets. SHA-256 `c651c24eaeee87d770d6d32f9350e48897f39b42774a1ddc1e5845fdb810c18c`. La notice d’installation est incluse. [Télécharger le ZIP testé](https://raw.githubusercontent.com/pinfada/SYMBIONT/afd92f9c53f513d0596f5208e286cbab83acb0a0/docs/mission-parole-tenue/SYMBIONT-Chrome.zip)

### Cinq fiches marchandes, cinq clics avec le ZIP final

Le 14 décembre 2026, Chromium 141 sous Linux a chargé chaque fiche directement par HTTPS dans un profil vierge. Le JavaScript marchand était désactivé ; les ressources passives de même origine étaient autorisées. Après chargement, le pilote a coupé le réseau, accordé la permission de la boutique par la boîte Chrome et vérifié que le script du ZIP était actif et le carnet vide. Playwright a cliqué sur le bouton d’ajout au panier d’origine. Le pilote a ensuite lu le carnet. Il n’a fourni aucune mesure, aucun achat n’a eu lieu et aucun appel au marchand n’a été autorisé après la coupure. Une seule fiche a été ouverte à la fois.

| Fiche publique | Mesures du carnet après le clic | Omissions et raison observée | Durée du parcours |
|---|---|---|---:|
| [Terre vivante](https://www.terrevivante.org/boutique/livres/permaculture-jardin-bio/potager/je-demarre-mon-potager-bio/) | Aucune capture | Le champ de mot de passe possède une boîte de mise en page dans ce rendu. La protection de la page écarte aussi le prix affiché de 15,00 €. | 12,8 s |
| [Boutique LPO](https://boutique.lpo.fr/produit/JO1198) | 18,90 €, Mangeoire LPO pour pots de nourrissage, En stock | « Livraison en 48h » et « Satisfait ou remboursé » sortent des motifs de frais ou de retour reconnus. | 11,1 s |
| [Bibiche fait son cirque](https://bibichefaitsoncirque.fr/produit/mug-emaille-h2o/) | 14,99 € | Le titre et les métadonnées emploient des tirets différents. Le rapprochement du nom échoue. Le port offert à partir de 79 € reste une condition de seuil. | 15,0 s |
| [Maison Delagarde](https://maisondelagarde.fr/produit/confiture-orange-sanguine/) | 8,90 €, Confiture artisanale Maison Delagarde orange sanguine | « Disponibilité : En stock » et le seuil de livraison offerte dès 60 € sont absents du relevé. Ces formulations sortent des motifs reconnus. | 18,0 s |
| [Les Savons de Joya](https://lessavonsdejoya.com/pack.html) | 22 € | Plusieurs offres et un nom différent figurent dans les métadonnées. Le prix visible est retenu seul. La livraison offerte à partir de 40 € dépend du panier et du mode choisi. | 12,3 s |

Quatre prix retenus sur cinq clics. Deux relevés comportent aussi le nom du produit. Le même ZIP a donné les mêmes mesures au clic sur les cinq copies des corps HTTP, servis à leurs URL avec les ressources déjà reçues. Aucun contenu marchand réel ne figure dans les fixtures du dépôt. Le pilote de mesure est [consultable dans la branche](../../tests/field/merchant-probe.cjs).

**Autres résultats de la reconnaissance sur l’archive intermédiaire.** LDLC a servi la fiche Raspberry Pi Pico (HTTP 200). Les contrôles d’achat présents dans son HTML étaient invisibles dans ce rendu sans JavaScript ; aucun clic. La Semence Bio a répondu HTTP 403 ; aucun clic. Chez Mirette, le clic avec le script actif a laissé le carnet vide. Ces trois boutiques ne comptent pas dans les cinq clics sur le ZIP final. [Fiche LDLC](https://www.ldlc.com/fiche/PB00627355.html) · [Fiche La Semence Bio](https://www.lasemencebio.com/radis/48-semences-bio-reproductibles-radis-de-18-jours-bio.html) · [Fiche Mirette](https://mirette-arts.com/products/mug-froufrou)

**Arrêt à l’étape 3.** Les essais marchands portent sur le clic et la capture. Le prix débité, la revérification de ces cinq boutiques en situation réelle, le fonctionnement de cette version sur Windows ou Firefox et le nombre de pièces utiles en quinze jours restent à éprouver. Le propriétaire décide du départ chez les volontaires. La PR nº 19 reste en brouillon.

## Dernière passe · conditions et revérification

Le propriétaire a confirmé la 1.0.2 sous Windows, y compris les dix variantes. L’essai des volontaires attend les preuves sur les conditions. La piste extraction part des formulations publiques déjà reçues. La piste navigateur joue les clics et le rejeu ordinaire du carnet. La piste échantillon documente les dix boutiques et le champ de Terre vivante. L’intégration vérifie la comparaison, l’export sans suivi, l’archive et le bilan. Une page refusée, un carnet vide ou une donnée omise restent visibles dans les dix lignes. L’exclusion des mots de passe est maintenue.


### Terre vivante et décision réservée au propriétaire

Le champ `input#userpassword` appartient à `form#login` dans le panneau « Se connecter » de l’en-tête, séparé du formulaire d’ajout au panier. Sur la fiche reçue pendant l’essai 1.0.2, le panneau fermé gardait une boîte de mise en page. Ses règles CSS donnaient `opacity: 0` et `pointer-events: none`. Les deux captures d’écran montraient le lien de connexion et le bouton produit, sans champ de mot de passe à l’écran. La présence d’une boîte était établie ; la visibilité du champ avait été surestimée. Aucune valeur de champ n’a été lue.

La 1.0.3 garde l’exclusion. Une option à arbitrer serait d’ignorer uniquement un panneau de connexion fermé, hors du bloc de l’offre, dont tout le sous-arbre est explicitement inerte et inaccessible au clavier, en revérifiant cet état au clic. L’opacité et le blocage de la souris ne suffiraient pas. Le risque serait d’observer une page pendant l’ouverture du panneau, un focus clavier ou un remplissage automatique. Si le site ne fournit pas ces garanties, l’exclusion demeure ; cette option ne garantit donc pas la capture chez Terre vivante.

### Protocole et critère de lecture

Les cinq fiches de la série 1.0.2 sont reprises. Les cinq nouvelles enseignes choisies avant l’essai sont Boulanger, Darty, Fnac, Leroy Merlin et Nature & Découvertes. Les prix et textes des index de recherche ne servent pas de mesures. Le pilote de terrain a d’abord été vérifié sur un serveur local avec JavaScript marchand, un bouton qui tente une commande, un cookie de test et un second profil sans JavaScript. Le serveur a reçu un seul GET de revérification, sans cookie ni référent, et aucune commande. Un clic sur la variante avec mot de passe n’a créé ni relevé ni requête de revérification.

Le dénominateur du bilan est fixé aux dix marchands, refus et exclusions compris. Une comparaison exploitable demande un relevé authentique, puis un second relevé attribuable au même produit avec au moins une même mesure pertinente de frais ou de conditions. Un prix seul, un libellé isolé, un temps de chargement ou un simple HTTP 200 ne suffisent pas. Une variation du seuil ou du délai annoncé décrit un changement dans l’offre affichée. La somme facturée et l’exécution de la livraison ne sont pas observées.

### Preuve de retrait du paramètre de suivi

Sur le cas nº 2, le navigateur a chargé `http://127.0.0.1:34383/v/utm?utm_source=newsletter`. Le script du ZIP a capturé l’offre au vrai clic. Le registre et l’écran du carnet portent `http://127.0.0.1:34383/v/utm`. L’unique ligne source du fichier exporté est `Source : http://127.0.0.1:34383/v/utm`. Le serveur a reçu `GET /v/utm` au rejeu, sans cookie ni référent. Le scénario inspecte également les trois zones de stockage de l’extension. [Pièce UTM exportée](PIECE-UTM.txt)

Sur une autre fiche fictive, le prix est resté à 65 €. Le seuil de port offert en France métropolitaine est passé de 60 à 75 €. Le carnet a mesuré un écart défavorable sur ce seul seuil et conservé le territoire dans les deux observations. Les deux dates, les empreintes et le code HTTP 200 figurent dans la pièce. [Pièce du changement de seuil](PIECE-SEUIL.txt)

**Archive testée.** Chrome 1.0.3, 69 804 octets. SHA-256 `179476fd8aa935a038cf6be4954406170c4ba28ea66934156f13cc59ba189f9e`. [Télécharger le ZIP 1.0.3](https://raw.githubusercontent.com/pinfada/SYMBIONT/e8442d315f265c058b849fa05813dfda01b0fbff/docs/mission-parole-tenue/SYMBIONT-Chrome.zip)

### Validation de la version 1.0.3

La relecture Claude a reproduit une régression sur un bloc commençant par « Livraison » qui masquait un prix concurrent, des frais ou une condition d’annulation. Les neuf reproductions donnent à nouveau le résultat attendu. Le second passage a vérifié la relecture partielle des conditions quand le prix reste ambigu et le verrou qui limite la revérification à l’adresse du relevé. Un test dédié écarte aussi le texte d’une carte de recommandation en pied de page.

Le build, le typage TypeScript et la vérification d’intégrité du ZIP passent. Les 23 scénarios Playwright ont réussi sur le contenu décompressé de cette archive en 108,4 s, dont les dix variantes du propriétaire. La suite Jest compte 1 009 tests réussis et sept ignorés en 89,7 s.

### Clics et revérifications sur les dix fiches

Le pilote ouvre chaque fiche dans un profil vierge avec le JavaScript marchand actif. Les requêtes de lecture ordinaires sont permises au chargement. Les commandes, POST, WebSocket et service workers marchands sont bloqués. Avant le clic sur le bouton d’origine, le pilote coupe le réseau. Chromium atteste le clic et le script de l’extension écrit son propre relevé. Pour la contre-épreuve sans JavaScript, le navigateur sert à la même adresse une copie du corps HTTP et des ressources passives reçus pendant cette visite. Cette copie évite une seconde visite chez le marchand.

Le pilote ferme les onglets marchands avant d’ouvrir le réseau pour le bouton « Revérifier une fois » du carnet. Il compte les GET vers l’adresse exacte du relevé et vérifie les en-têtes réellement sortis. Une fiche refusée ou exclue reste dans le dénominateur. Un carnet vide ne fournit aucune adresse à revérifier. [Pilote de terrain](../../tests/field/merchant-probe.cjs)

| Fiche | Avec JavaScript marchand, au clic | Copie de la visite sans JavaScript, au clic | Revérification réelle du carnet | Mesure manquante ou cause de l’arrêt |
|---|---|---|---|---|
| [Terre vivante](https://www.terrevivante.org/boutique/livres/permaculture-jardin-bio/potager/je-demarre-mon-potager-bio/) | Clic attesté, carnet vide | Même résultat | Impossible, aucun relevé | Le panneau de connexion de l’en-tête conserve une boîte de mise en page dans les deux modes. La protection des mots de passe exclut toute la fiche, y compris le prix affiché à 15 €. |
| [Boutique LPO](https://boutique.lpo.fr/produit/JO1198) | Mangeoire à 18,90 €, en stock. « Livraison en 48h » et « Satisfait ou remboursé » | Même prix, même stock et mêmes deux conditions pour ce produit | HTTP 200, **indéterminé**. Même produit et mêmes deux conditions. Aucun prix ni stock relu. | Dans le HTML sans exécution des scripts ni des feuilles de style, plusieurs prix candidats subsistent. Le prix de la fiche rendue ne peut pas être confirmé. Aucun tarif de port retenu. |
| [Bibiche fait son cirque](https://bibichefaitsoncirque.fr/produit/mug-emaille-h2o/) | Fenêtre newsletter devant le bouton, clic inaccessible | Mug - H2o, 14,99 €, en stock | HTTP 200, **identique** au relevé sans JavaScript. Produit, 14,99 € et stock relus. | Le seuil de 79 € figure sur la page, mais la copie sans JavaScript ne fournit pas une mention visible attribuable à l’offre dans le périmètre lu. |
| [Maison Delagarde](https://maisondelagarde.fr/produit/confiture-orange-sanguine/) | Confiture orange sanguine à 8,90 €, en stock. « Livraison offerte dès 60 € en France métropolitaine » | Mêmes mesures | HTTP 200, **identique**. Produit, prix, stock, seuil de 60 € et territoire relus. | Le seuil ne donne ni le tarif sous 60 € ni le port facturé sur une commande. Aucun autre frais ou délai retenu. |
| [Les Savons de Joya](https://lessavonsdejoya.com/pack.html) | 22 € | 22 € | HTTP 200, **indéterminé**. Aucun champ relu, réponse inexploitable pour le carnet. | Deux libellés de port à 40 € en Mondial Relay diffèrent sur le territoire. Plusieurs offres compliquent l’identification du produit. Le carnet conserve le seul prix et ne donne pas de diagnostic plus précis sur l’échec du rejeu. |
| [Boulanger](https://www.boulanger.com/ref/8010316) | Clic attesté sur la cafetière LISTO, carnet vide | Même résultat | Impossible, aucun relevé | Le bouton de l’offre porte « Ajouter au panier • 10,99€ ». Le contrôle de libellé de la 1.0.3 refuse ce bouton, résultat reproduit sur sa balise. Les 10,99 € et la mention de livraison ne figurent dans aucun relevé. |
| [Darty](https://www.darty.com/nav/achat/petit_electromenager/petit-dejeuner/bouilloire_theiere_chocolatiere/moulinex_by2m0b.html) | HTTP 403 au chargement, aucun clic | Essai arrêté au refus | Impossible, aucun relevé | La fiche et ses conditions n’ont pas pu être lues. |
| [Fnac](https://www.fnac.com/a1956006/Le-Petit-Prince-Le-Petit-Prince-Antoine-de-Saint-Exupery) | HTTP 403 au chargement, aucun clic | Essai arrêté au refus | Impossible, aucun relevé | La fiche et ses conditions n’ont pas pu être lues. |
| [Leroy Merlin](https://www.leroymerlin.fr/produits/arrosoir-en-polypropylene-anthracite-5-l-84430339.html) | HTTP 403 au chargement, aucun clic | Essai arrêté au refus | Impossible, aucun relevé | La fiche et ses conditions n’ont pas pu être lues. |
| [Nature & Découvertes](https://www.natureetdecouvertes.com/deco-maison/cuisine-arts-table/mugs/mug-art-deco-en-porcelaine-jaune-et-bleue-50193110) | HTTP 200, aucun bouton d’achat en ligne visible et activé | Même résultat | Impossible, aucun relevé | La fiche du mug indiquait « Non disponible en ligne » et proposait de choisir un magasin. Aucun prix, frais ou retour capturé. |

Quatre boutiques ont fourni un relevé revérifiable. Les quatre GET ont reçu HTTP 200, avec absence de cookie et de référent vérifiée sur les en-têtes sortis. Le carnet a rendu deux constats identiques et deux indéterminés. Chez Bibiche, le pilote du premier passage cherchait le bouton du carnet avant son affichage. Les journaux ont confirmé zéro GET. Après correction de cette attente, un nouveau clic sur la même copie sans JavaScript, sans revisite du site, a permis son unique GET et son export en 11,6 s.

**Sur ces dix marchands, deux auraient permis à l’hôte de constater un changement défavorable de frais ou de conditions si le texte de l’offre avait changé. Aucun changement défavorable n’a été observé.** Chez Maison Delagarde, un seuil de port offert pouvait être comparé à territoire égal. Chez LPO, le délai de livraison annoncé pouvait être comparé pour le même produit malgré le prix indéterminé au rejeu. La mention de remboursement a également été relue mot pour mot. Aucun frais de port effectivement débité n’a été mesuré.

Avec JavaScript actif, cinq clics sur le bouton d’origine ont pu être attestés et trois ont retenu un prix. Sur les copies sans JavaScript, le clic a abouti dans six boutiques et le carnet a retenu quatre prix, dont celui de Bibiche. Les trois HTTP 403 concernent la visite initiale. Faute de relevé, aucun de ces trois sites n’a reçu de requête de revérification. Le chargement initial et les clics des dix fiches ont pris environ 7 min 10 s sous Chromium 156.0.8078.149, le 14 décembre 2026.

**Limites et décision.** L’essai couvre une fiche par boutique, dans un profil vierge, sans achat, compte ni paiement. Des fonctions marchandes dépendant des POST ou d’un service worker ont pu manquer au rendu avec JavaScript. Le taux de pièces utiles en quinze jours, le montant réellement payé, les délais de livraison réalisés et le fonctionnement de la 1.0.3 sous Windows restent à établir. Le propriétaire a vérifié la 1.0.2 sous Windows. L’étape 3 s’arrête ici. Le départ chez les volontaires et l’éventuelle évolution de l’exclusion des panneaux de connexion relèvent du propriétaire.

<details>
<summary>Horodatages UTC et empreintes des relevés revérifiés</summary>

| Boutique | Clic et empreinte du relevé initial | Constat et empreinte |
|---|---|---|
| Boutique LPO | 2026-12-14T22:28:05.821Z · `24e662bb6d9c3e3aef28a9969039d0100500293f208f02f5b888e932bc049e91` | 2026-12-14T22:28:07.955Z · `17f2d180e9c59023fd84cf62e369edab5b3c064d48fc23e5f7cddf184b031cb5` |
| Maison Delagarde | 2026-12-14T22:29:37.745Z · `e984905bfa48758e7118de8ec79f60250208baef165bd9065ac38c7c955fb3a6` | 2026-12-14T22:29:41.954Z · `a6107c40fd8b2e0f7fdbbd0469c65bf8b01aecf57dbc171ce21986ab0cfad647` |
| Les Savons de Joya | 2026-12-14T22:30:34.211Z · `5a921ecd45d6291b5f42bd9fad51ff5cd3f5b73010ffe6be6fbb25284199e1f1` | 2026-12-14T22:30:36.464Z · `aucune empreinte, réponse inexploitable` |
| Bibiche fait son cirque | 2026-12-14T22:35:25.301Z · `0ed5fa23171c207d4a08bd3f3bc305b0809a506e5b88c01e27f5f58093109eca` | 2026-12-14T22:35:27.468Z · `502087f92bfec8ff35618473bb0d95b41f9b5a1b788bc111097a8bc1248240f4` |

Ces empreintes sont calculées sur l’appareil à partir de l’adresse, de la date et des mesures. Elles permettent de rapprocher les lignes du carnet et les pièces de cet essai.

</details>

## Dernière nuit avant la décision de terrain

Le propriétaire a validé la 1.0.3 sous Windows sur la boutique fictive et reproduit le défaut de libellé chez Boulanger. Darty, Fnac et Leroy Merlin ont également opposé un HTTP 403 au navigateur piloté sur sa connexion domestique. Ces trois sites sont exclus des essais de cette nuit.

Avant choix des nouveaux sites, la piste extraction travaille sur les copies déjà reçues et des cas contrôlés. L’exception des panneaux de connexion fera l’objet d’un commit retirable et d’une relecture Claude. La piste registre précise les raisons d’indétermination. La piste navigateur reproduit une fermeture ordinaire de newsletter et prépare un passage unique avec JavaScript actif. L’intégration prépare la notice, la fiche quotidienne et le message d’envoi, puis vérifie la même archive que celle utilisée pour la mesure. Deux cycles de correction au plus par point.

Les trois chiffres auront pour dénominateur les dix nouvelles boutiques. Le premier compte un prix conservé au clic, le deuxième au moins une condition ou un montant de frais attribuable au même produit et comparable entre les deux lectures, le troisième un statut final identique ou écart mesuré. Les captures avec conditions seulement au clic seront précisées séparément. La sélection des fiches et toute reconnaissance de ces nouvelles boutiques commencent après gel du paquet. Un refus est consigné sans nouvel essai. Aucune modification du produit après le début de la mesure.

**Terre vivante.** Soumise au propriétaire pendant la nuit, l’exception `7f72f4e` a été confirmée le matin du 15 décembre. Son retrait reste isolé par `git revert 7f72f4e`. Sur la base conservatrice `6e4e506`, le retrait restaure les exclusions et conserve le traitement des prix accolés et des mots de passe situés dans le bloc de l’offre. Le commit regroupe l’exception et les tests qui en dépendent. Au clic, elle exige un panneau extérieur rendu invisible, explicitement inerte et fermé, sans focus, dont tous les champs de mot de passe sont désactivés. Le rejeu inerte ne peut pas vérifier son style effectif et garde l’exclusion. Sur la copie de Terre vivante, l’opacité nulle et le blocage de la souris sont les seules garanties observées. Cette fiche reste exclue. Un marchand qui place l’en-tête dans le même article que l’offre peut aussi être exclu, même si les deux paraissent séparés à l’écran.

**Pour les trois participants.** La notice livrée dans le ZIP distingue la demande de notifications du site et la permission d’accès demandée par SYMBIONT. La boutique doit apparaître sous « Collecte active ». La fiche A4 contient quinze lignes pour compter les pièces utiles et les engagements manqués, noter une boutique sans relevé ou la décision aidée. Le texte d’envoi est prêt pour le propriétaire. [Notice](INSTALLER.txt) · [Fiche de quinze jours](FICHE-15-JOURS.pdf) · [Message à copier](MESSAGE-ESSAI.md)

### Ce que les cas connus ont permis de corriger

Sur le paquet précédent, le nouveau scénario Chromium échouait sur deux points. Un mot de passe caché à l’intérieur de l’offre laissait passer une capture, tandis que le bouton portant seul « Ajouter au panier • 10,99€ » ne produisait aucun relevé. Le contrôle négatif avec panneau transparent et champ focalisable passait déjà.

Dans le carnet, le motif d’un constat indéterminé distingue désormais le refus HTTP, le type ou l’encodage illisible, la limite de taille, l’échec réseau et les mesures manquantes. La pièce conserve la même explication. Une contradiction entre deux mentions de port peut être signalée avec un texte fixe. Elle ne constitue ni un tarif ni une preuve d’écart.

Chez Les Savons de Joya, l’ancien relevé ne conservait que 22 €. La réponse du GET historique avait le statut HTTP 200 et le transfert s’est interrompu. Le corps de cette revérification n’avait pas été sauvegardé. Une reproduction hors ligne a servi à la nouvelle routine de lecture la copie de la visite initiale (298 496 octets). Elle contient une séquence UTF-8 invalide à l’octet 172 396. En 33 ms, la routine a produit le motif « La réponse contient du texte UTF-8 invalide ». Cette preuve identifie un problème réel sur la copie et laisse ouverte la cause de l’interruption historique. Aucun nouveau GET n’a été envoyé à Joya.

**Boulanger.** En 15,4 s, le script du ZIP candidat, avec sa vraie permission dans Chromium, a retenu 10,99 € au clic attesté sur le bouton d’origine de la cafetière LISTO (« Ajouter au panier • 10,99€ »). La page et ses ressources provenaient de la copie de la visite précédente. Aucun nouveau contact marchand. Les séparateurs puce, point médian, barre, tiret et parenthèses sont également couverts en unité. Un second prix contradictoire empêche la capture du montant.

**Boutique LPO.** Dans la copie de la fiche, le 0,00 € concurrent était dans un bloc explicitement marqué comme ancien prix et barré. L’extracteur retrouve le produit, son offre, le prix courant de 18,90 €, le stock et les deux conditions. Sur une copie modifiée pour le test, il retrouve le nouveau prix de 23,90 € et un délai de 72 h au lieu de 48 h. Le rapprochement ne repose donc pas sur l’égalité avec le prix initial. Ces modifications sont fictives.

**Joya, port et identité.** Sur la copie rendue, le prix de 22 € est accompagné du message « Deux mentions de port diffèrent sur leurs conditions ; aucun tarif retenu. » Plusieurs variantes subsistent et le relevé ne les distingue pas. L’égalité d’un montant ne suffit pas à attribuer un prix relu à la variante du clic. Le carnet garde cette limite même quand l’essai fournit un HTML lisible.

**Gel de la mesure.** Le 14 décembre 2026 à 23 h 56 UTC, après relecture du code par Claude et réussite des 27 scénarios Playwright en 134,6 s sur l’archive décompressée, le signal de sélection a été donné pour le ZIP 1.0.4 de 71 776 octets. Les dix cas du propriétaire passent. La construction Chrome et le typage strict passent également. Le pilote de la campagne est figé au commit `1c913ee`. Avant ce signal, les travaux portaient uniquement sur des fixtures ou sur les pages de la série précédente. [ZIP retéléchargé et vérifié](https://raw.githubusercontent.com/pinfada/SYMBIONT/c3ff08dbe48bcdb6a573955dde718eb0ea638589/docs/mission-parole-tenue/SYMBIONT-Chrome.zip)

SHA-256 du ZIP : `c1904db1f5cbbe439ae89e6c59e75176cca37df2b2dc8fdee612551d15f50889`.

Claude a vérifié que retirer `7f72f4e` restitue l’arbre de la base conservatrice. Si une page a été capturée uniquement grâce à cette exception et présente encore le panneau au rejeu, la comparaison reste indéterminée. Le carnet indique que les mesures sont absentes ou que le produit n’a pas pu être identifié. Il ne diagnostique pas la présence du panneau à l’écran de l’hôte. Un dépassement de délai ou une redirection peuvent également donner un motif générique d’interruption ou d’échec réseau.

**Bibiche fait son cirque.** Sur la fiche réelle avec JavaScript actif, le pilote a cliqué sur « Fermer » dans la fenêtre newsletter, puis sur « Expédition/Livraison » comme le ferait un visiteur. Le panneau était fermé avant le clic et visible ensuite. Le clic sur le bouton d’ajout au panier a retenu le mug à 14,99 €, son stock et la mention complète « Frais de port offerts à partir de 79€ d’achat (hors pros et commandes spécifiques réalisées sur-mesure hors du eshop). » Le relevé n’ajoute pas la gratuité du port sur ce mug. L’essai a pris 21,6 s. Après coupure du réseau, le nombre de requêtes autorisées est resté à 85. Aucun GET de revérification, aucune inscription à la newsletter. L’ouverture explicite de l’accordéon appartient à cette calibration. Elle n’est pas appliquée à l’échantillon neuf. Un accordéon laissé fermé ne fournit pas cette mesure.

**Contrôle complémentaire décidé avant exécution.** La relecture a relevé que le test Chromium du panneau fermé s’arrêtait au clic. Pour que le propriétaire sache à quoi s’attendre en gardant cette option, nous vérifions aussi le constat affiché par le véritable carnet sur une fiche fictive dont le panneau reste présent. Cette preuve locale utilise le ZIP déjà figé et se situe hors échantillon. En 10,5 s, le clic attesté a retenu la lampe à 25 € et la livraison gratuite. Le GET unique du carnet a obtenu HTTP 200 sans cookie ni référent. Le constat affiché et exporté est « Aucune mesure exploitable dans la réponse ; comparaison non établie. » Le statut est indéterminé.

### Mesure unique sur dix nouvelles boutiques

**1/10** a retenu un prix au clic. **0/10** a retenu des frais ou des conditions comparables. **0/10** a donné un constat déterminé à la revérification. Même en comptant les conditions qui auraient seulement été capturées au clic, le résultat reste 0/10.

Après gel, chaque fiche est chargée avec le JavaScript marchand actif. Le pilote ferme une éventuelle newsletter par un bouton visible, isole le navigateur avant le clic d’engagement et lit le carnet créé par le script du ZIP. En cas de relevé, le bouton « Revérifier une fois » déclenche un seul GET vers son adresse exacte. Les POST, les paiements, les WebSocket et les service workers marchands sont bloqués. Ces restrictions peuvent modifier le rendu par rapport au Chrome personnel d’un volontaire.

Les remplacements prévus avant la première visite ne servent qu’en cas de refus initial. Une fiche accessible qui ne fournit aucun bouton, prix ou constat garde sa place dans les dix. Les sept tests ignorés de la suite historique restent signalés. Sur la révision mesurée, 1 070 tests Jest sont passés en 88,7 s.

Les dix titulaires et quatre réserves ont été enregistrés le 14 décembre à 23 h 59 min 30 s UTC, après le gel. L’ordre, les fiches publiques et les hypothèses de plateforme sont conservés dans le fichier original (SHA-256 `a5f0fa2c8312c263ce0bdebdad4d885d03faca1cd7f6cf422b3a8b683563353f`). Le « GO » du fichier désigne le signal technique de l’orchestrateur, à 23 h 56 min 14 s UTC, en application de la consigne du propriétaire. La recherche d’adresses dans des index publics n’a fourni aucune mesure du carnet. [Liste préenregistrée](COHORTE-1.0.4.json)

| Boutique et fiche testée | Plateforme observée | Clic attesté | Prix retenu | Frais ou conditions retenus | Revérification du carnet | Observation |
|---|---|---|---|---|---|---|
| [1083](https://www.1083.fr/304-t-shirt-coton-bio-broderie-1083-blanc-304-x00-1rco1xxxxxx-blanc.html) | Magento | Non | — | Aucun | Aucun relevé à revérifier | La fiche du t-shirt indiquait « Épuisé ». Aucun bouton d’achat actif. |
| [monbento](https://www.monbento.com/lunch-box-bento-bleu-monbento-mb-original-bleu-natural-made-in-france) | Magento¹ | Non | — | Aucun | Aucun relevé à revérifier | Un dialogue Cookiebot interceptait le clic sur le bouton du MB Original. |
| [Laines Plassard](https://laines-plassard.com/produit/alpaga/) | WooCommerce | Non | — | Aucun | Aucun relevé à revérifier | La fiche Alpaga affichait un bouton de variante désactivé visuellement. Le formulaire interceptait le clic. |
| [Chocolat Weiss](https://www.chocolat-weiss.fr/fr/des-tablettes-de-chocolat-noir-incontournables/100174-tablette-chocolat-noir-ebene-72-90g.html) | PrestaShop | Oui | 5,90 € | Aucun | HTTP 200, **indéterminé**. Identité du produit absente de l’une des observations ; comparaison non établie. | Le clic sur la tablette Ébène 72 % a retenu le prix seul. Le nom du produit manque au relevé initial. |
| [Librairie Mollat](https://www.mollat.com/livres/29956/le-petit-prince) | Non établie | Non | — | Aucun | Aucun relevé à revérifier | La fiche du Petit Prince indiquait « Article indisponible ». Aucun bouton d’achat actif. |
| [La Ferme de Sainte Marthe](https://www.fermedesaintemarthe.com/products/radis-de-18-jours-ab) | Shopify | Oui | — | Aucun | Aucun relevé à revérifier | Clic attesté sur les radis de 18 jours, script actif, carnet vide. Le rendu affichait 3,80 € et le motif exact de l’omission reste indéterminé. |
| [Le Minor](https://leminor.fr/products/bonnet-a-cotes-jaune-100-laine-merinos) | Non établie | Non | — | Aucun | Aucun relevé à revérifier | La fiche a répondu HTTP 200, puis le pilote a échoué à lire le corps de la réponse. Aucun clic. |
| [Bioviva](https://www.bioviva.com/fr/defis-nature/72-defis-nature-france.html) | PrestaShop | Oui | — | Aucun | Aucun relevé à revérifier | Une icône de panier précède « Ajouter au panier ». Le contrôle de libellé de la version figée refuse ce bouton, résultat reproduit sur sa balise. |
| [Emile Henry](https://www.emilehenry.com/fr/263-2214-long-plat-a-tarte.html) | PrestaShop | Non | — | Aucun | Aucun relevé à revérifier | Le dialogue de consentement Axeptio interceptait le clic sur le bouton du plat à tarte. |
| [Le Beau Thé](https://www.lebeauthe.com/products/the-vert-sencha-en-vrac) | Shopify | Oui | — | Aucun | Aucun relevé à revérifier | Clic attesté sur le thé Sencha, script actif, carnet vide. Le seuil de livraison affiché à 75 € n’a pas été retenu. La cause exacte de l’omission reste ouverte. |

Les dix fiches du tableau ont répondu HTTP 200 au chargement. Pour Le Minor, la lecture du corps a échoué dans le pilote après réception du statut. La titulaire Durance a opposé un HTTP 403 initial. Le Minor était sa première réserve préenregistrée. Durance représente une onzième tentative de recrutement, sans clic ni revérification. Aucun site n’a été revisité. [Fiche Durance refusée](https://www.durance.fr/bougie-parfumee-fleur-de-coton.html)

Les signatures de plateforme proviennent des pages déjà reçues : initialisation Magento chez 1083, ressources WooCommerce chez Plassard, objet PrestaShop chez Weiss, Bioviva et Emile Henry, et objet Shopify chez La Ferme de Sainte Marthe et Le Beau Thé. ¹ Chez monbento, le HTML identifie une intégration Magento ; l’architecture complète du site reste inconnue. Aucun moteur maison n’a pu être confirmé.

La mesure a duré 9 min 49 s, du 14 décembre à 23 h 59 min 41 s au 15 décembre à 00 h 09 min 30 s UTC. Sur quatre clics d’engagement attestés par Chromium, trois ont laissé le carnet vide. Chez Weiss, le clic a produit l’unique relevé et le carnet a envoyé l’unique GET de la série. La réponse HTTP 200 est arrivée sans cookie ni référent sur la requête ; un second essai était désactivé. Les neuf autres boutiques n’avaient aucun relevé à revérifier. Les sites sans clic ou sans relevé comptent dans le dénominateur.

Pour retrouver la pièce Weiss dans le journal d’essai, le relevé du 2026-12-15T00:02:59.792Z porte l’empreinte `caabe9e1218d7a0d45d466c6b1ee52ffb84f8dcbda9f3dddc261081e66227577` et le constat du 2026-12-15T00:03:02.107Z porte `7b7c1bb8eb3d143fa18be95db48f19d98daf6eaacbb1bfb2939ab91e548b4b3b`. Ces empreintes sont calculées sur l’appareil.

**Ce qui reste ouvert.** Les prix et conditions visibles chez un marchand peuvent manquer au carnet. La seule comparaison réelle a échoué faute d’identité de produit. L’essai couvre une fiche par boutique sur Chromium piloté, avec les restrictions réseau décrites plus haut. Il ne mesure pas ce que trois personnes rencontreraient pendant quinze jours dans leur Chrome ordinaire. Le propriétaire a vérifié la 1.0.3 sous Windows sur la boutique fictive ; cette nouvelle archive a été vérifiée sous Linux. Aucun achat ni paiement n’a été effectué.

**Décisions du propriétaire.** Confirmer ou retirer l’exception de panneau fermé, puis décider du départ chez les trois personnes. Avec zéro condition comparable sur cet échantillon neuf, l’utilité d’un essai pour détecter les dégradations de frais et de conditions reste à démontrer. La fiche de quinze jours permettra aussi de mesurer les engagements manqués. L’étape 3 se termine ici et le message reste prêt à copier.

## Décisions du 15 décembre et mesure 1.0.5

Le propriétaire confirme l’exception de panneau du commit `7f72f4e`. Terre vivante reste exclue. Les deux volontaires ne sont pas sollicités. Les dix fiches de la série 1.0.4 deviennent des cas de mise au point.

Avant le choix du nouvel échantillon, nous reproduisons sur copies locales l’identité manquante chez Weiss, les omissions chez Sainte Marthe et Le Beau Thé, ainsi que l’icône du bouton Bioviva. Une piste distincte corrige le traitement des bandeaux et variantes par le pilote. Chaque cause a au plus deux cycles de correction. La preuve attendue est un clic Chromium sur la copie avec le script du paquet, et une relecture de la même offre pour Weiss. Les erreurs de pilotage et les indisponibilités sont consignées séparément des captures vides après clic attesté.

La mesure utilise le même dénominateur de dix boutiques, un seul passage et au plus un GET de revérification par boutique. La liste et les réserves sont enregistrées après gel du ZIP. Un produit indisponible peut céder sa place à une réserve selon la règle fixée avant visite ; tous les essais restent consignés. La décision exige simultanément cinq prix au clic, trois comparaisons de frais ou conditions pour le même produit, et deux constats déterminés. Le produit reste figé après le début du choix.

### Version 1.0.5 · mesure du 15 décembre

**Diagnostic avant correction sur les copies 1.0.4.** Chez Weiss, les descriptions JSON-LD répètent la tablette Ébène, le SKU public 1123709, l’offre à 5,90 € et son URL. Des avis citent aussi le produit sans porter d’offre. Le comptage brut rejette cet ensemble. Le bouton principal et le bouton fixe dans le même formulaire empêchent en outre de rattacher le formulaire au titre de la fiche. Le clic de la nuit avait retenu 5,90 € seul.

À La Ferme de Sainte Marthe, l’extracteur reconnaît le bouton des radis et les métadonnées donnent 3,80 €. Sur la copie HTML, le libellé complet « Prix habituel 3,80€ » invalide le prix. Chez Bioviva, un glyphe privé dans une icône décorative précède « Ajouter au panier ». Le premier contrôle du libellé échoue avant le traitement de l’icône. Chez Le Beau Thé, le bandeau d’annonce porte « Livraison offerte dès 75€ ». Les variantes au même prix ne permettent pas d’en identifier une par son montant.

**Quatre copies, avant le choix des nouveaux sites.** Le clic provient du script du ZIP dans Chromium. La page rendue et ses ressources archivées sont locales. Le GET demandé par le carnet reçoit le HTML de la visite de la nuit. Cette preuve ne comporte aucune nouvelle visite ni aucune affirmation sur l’offre actuelle.

| Copie de mise au point | 1.0.4 | 1.0.5 au clic | Revérification locale en 1.0.5 |
|---|---|---|---|
| Chocolat Weiss | 5,90 € seul | Tablette Ébène 72 %, 90 g, 5,90 €, en stock | Même produit, même montant et même stock. **Identique.** Un autre scénario augmente le prix fictif à 6,90 € et obtient un écart. |
| La Ferme de Sainte Marthe | Carnet vide | Radis de 18 jours AB, 3,80 €, en stock | **Indéterminé.** La réponse archivée de 1 732 979 octets dépasse la limite de 1 000 000. Sur le ZIP précédent, retirer seulement les deux libellés « Prix habituel » de la copie rendait le prix au clic. |
| Bioviva | Carnet vide | 9,99 € au clic sur « Ajouter au panier » précédé d’une icône décorative | **Indéterminé.** Le relevé du clic ne contient pas l’identité du jeu. |
| Le Beau Thé | Carnet vide | Carnet vide malgré le seuil de 75 € affiché | Aucun GET. Deux titres SVG « Compte » déclenchent la protection. En aval, le lecteur ne sait pas séparer le seuil de l’annonce de newsletter suivante dans le carrousel. Après deux cycles, le test sur copie reste en échec. |

Les quatre comportements de départ ont été reproduits sur le ZIP 1.0.4 en 16,3 s. Sur le candidat, trois copies sur quatre passent en 24,6 s et les cinq cas synthétiques passent en 20,5 s. Le SKU public et l’URL d’offre aident à reconnaître les déclarations répétées d’une même offre dans un document. Le carnet conserve son schéma antérieur. Si le marchand remplace un produit en conservant exactement l’adresse et le titre entre deux lectures, le carnet ne peut pas toujours distinguer ce remplacement d’une variation de prix. [Scénarios et mode d’exécution](../../tests/field/training.md)

**Gel de la 1.0.5.** L’archive de 73 368 octets jointe au commit `513e4dc` a été retéléchargée et comparée octet par octet. Son SHA-256 est `85c88427abcf01d2422138a7a057bc726c5f62cad8e397d6a3fd0fc3e0b0bd22`. Les 27 scénarios historiques passent en 99,2 s sur le dossier extrait, dont les dix cas du propriétaire. Un premier passage avait échoué au dialogue de permission avant un clic, avec 26 succès. Le parcours complet ci-dessus a été rejoué sans modifier le ZIP. Les cinq scénarios synthétiques supplémentaires passent sur le même paquet. Le pilote de mesure est figé au commit `6a70863`. [Télécharger le ZIP mesuré](https://raw.githubusercontent.com/pinfada/SYMBIONT/513e4dc09a02d9c43a2d910c79930dce229f3a8d/docs/mission-parole-tenue/SYMBIONT-Chrome.zip)

Les scénarios de préparation du pilote ont porté sur onze cas nouveaux et huit témoins. Ils distinguent un clic authentique suivi d’un carnet vide, un bandeau sans refus clair, une variante à sélectionner et un produit indisponible. Le pilote a été mis au point sur des pages locales avec la 1.0.4. La campagne utilise la 1.0.5, avec un profil vierge et le JavaScript marchand actif.

**Lecture des résultats avant la première visite.** Claude Opus a relu `c6e564f` et le pilote `6a70863`. Aucun blocage pour la mesure. Sur une page de variantes au même prix, la variante sélectionnée et celle décrite dans le HTML sans session peuvent différer malgré un titre identique. Un vendeur tiers peut également changer. Nous conserverons le verdict brut du carnet. Pour tout verdict « écart », le rapport indiquera si les preuves locales permettent d’identifier la même variante et le même vendeur. Un bandeau général au clic reste distingué d’une condition comparable et attribuable à la même offre. Le pilote réel limite le geste à l’ajout au panier. Une fiche offrant seulement l’achat immédiat peut donc rester sans clic. Les 1 120 tests Jest passent en 89,7 s ; sept tests historiques sont ignorés.

### Résultats des dix boutiques en 1.0.5

**0/10 prix retenus au clic · 0/10 frais ou conditions comparables · 0/10 constats déterminés.**

| Boutique | Clic attesté | Prix retenu | Frais ou conditions comparables | Revérification | Observation |
|---|---|---:|---|---|---|
| [Dammann Frères](https://www.dammann.fr/fr/christmas-tea-boite-100-g.html) | Oui | — | — | Aucun GET | Trois montants affichés pour le thé, dont 16,00 € la boîte. Le clic attesté laisse le carnet vide. |
| [Maison Empereur](https://empereur.fr/products/2403-savon-de-marseille) | Oui | — | — | Aucun GET | Le bouton affiche « AJOUTER AU PANIER » puis « AJOUTÉ ». Le savon à 9,60 € et le port annoncé dès 89 € sont absents du carnet. |
| [Graines Baumaux](https://www.graines-baumaux.fr/213788-radis-national-2.html) | Oui | — | — | Aucun GET | Le clic sur le radis à 2,00 € laisse le carnet vide. La cause exacte reste inconnue. |
| [Vilac](https://www.vilac.com/premieres-decouvertes-pop-up-en-bois-circus-michelle-carlslund%2C6-2014.htm) | Non | — | — | Aucun GET | Une fenêtre d’information intercepte le bouton du jouet. Aucun clic d’engagement. |
| [Rougier & Plé](https://www.rougier-ple.fr/47862-879251-carnet-de-croquis-kraft-120g-m-a5-20-feuilles.html) | Non | — | — | Aucun GET | Le pilote ne reconnaît aucun refus ni réglage sur le bandeau de cookies. Il s’arrête avant le clic. |
| [Repaire Nomade](https://www.repairenomade.com/papeterie/carnet-rose-poudre-le-papier-fait-de-la-resistance.html) | Non | — | — | Aucun GET | Le fond du bandeau de consentement intercepte le bouton du carnet rose. Aucun clic d’engagement. |
| [Athenaeum](https://athenaeum.com/fr/autres-verres/9738-gobelet-abeille-26cl-la-rochere-3232870161216.html) | Non | — | — | Aucun GET | L’adresse comporte un code produit de 13 chiffres. Le filtre d’URL la refuse, la permission reste indisponible et le pilote ne clique pas. |
| [BienManger.com](https://www.bienmanger.com/1F39012_Biscuits_Tentation_Citron.html) | Non | — | — | Aucun GET | La fenêtre de consentement intercepte le bouton des biscuits après activation de la boutique. Aucun clic d’engagement. |
| [Souvenir Paris / Parici](https://www.souvenirparis.com/products/torchon-la-france-des-pains) | Non | — | — | Aucun GET | Permission ou enregistrement du script absent dans le profil Chromium. Aucun clic, cause exacte indéterminée. |
| [Tradilinge](https://tradilinge.com/boutique/torchon/2388-torchon-ecureuil.html) | Non | — | — | Aucun GET | Première réserve, fiche du torchon HTTP 404. La règle préenregistrée conserve cet emplacement. Aucun clic. |

Les tirets indiquent l’absence de mesure dans le carnet. Les montants dans la colonne « Observation » ont été lus dans les preuves du pilote. Sur les dix emplacements, les trois clics attestés avec le script actif ont tous laissé un carnet vide. Quatre fenêtres ont empêché un clic, deux scripts n’ont pas été activés et une fiche a répondu HTTP 404. Pour la dixième place, La Trésorerie, titulaire, avait répondu HTTP 403. La première réserve, Tradilinge, a répondu HTTP 404. Il n’y a eu ni nouvelle tentative sur ces boutiques, ni appel aux trois réserves suivantes. Les sept emplacements sans clic restent au dénominateur. Leur capacité d’extraction n’a pas été mesurée.

La liste des dix titulaires et des quatre réserves a été figée localement à 06:42:38 UTC, après le gel du ZIP. SHA-256 du préenregistrement `1aa4c79059da3577e1fb34927335c625529449ef1685e7bd131fa2dc7a4602c2`. Le pilote a commencé à 06:43:04 UTC et terminé à 06:52:57 UTC, en 9 min 53 s. La copie Git de la liste a été validée à 06:43:07 UTC. Ses octets concordent avec ceux du fichier verrouillé avant le lancement. Les onze domaines des titulaires et de la réserve effectivement visités sont distincts. [Liste et règles préenregistrées](COHORTE-1.0.5.json)

**Vérification indépendante.** Les journaux du navigateur confirment trois clics d’engagement avec le script actif, zéro relevé dans les onze tentatives et zéro requête du worker. Les dix résultats résultent de l’ordre des réserves prévu. SHA-256 du journal local de la campagne `9c3e511f2dad422a65887a67871f2aacaa385df537cbc7510190e371ed06a1ec`. Aucun achat, compte créé ou envoi aux volontaires. Aucun correctif après le choix des fiches. Cette série ne démontre ni l’acceptation ni le refus d’une revérification par les marchands, puisqu’aucun GET du carnet n’a été déclenché. Elle ne mesure pas non plus ce qu’une personne aurait obtenu en fermant elle-même les quatre fenêtres.

**Décision à l’étape 3.** Il manque cinq boutiques avec un prix, trois avec des frais ou conditions comparables et deux avec un constat déterminé. L’essai des deux volontaires reste suspendu. La lecture de page a produit un constat valable sur une offre clairement identifiable, comme le montre la copie de Weiss. Mon avis pour un essai ouvert sur des boutiques variées est défavorable. Même sur les trois fiches neuves où le clic a abouti, l’extension a perdu le prix affiché. Une comparaison exige en plus de retrouver la même variante, le même vendeur et des conditions de même portée dans le HTML sans session. Une nouvelle série de corrections de libellés, à elle seule, ne fournit pas une base crédible pour atteindre les trois seuils.

## Essai jetable du panier

**15 décembre 2026 · Verdict défavorable à la revérification anonyme du panier.** Dans trois sessions invitées distinctes de Chromium, un clic réel a ajouté un article. Les trois paniers affichaient son prix et sa quantité. Deux affichaient aussi un montant de port et un total TTC ou à payer. À la relecture de la même URL, les trois marchands ont répondu HTTP 200 et aucun n’a renvoyé la ligne du panier. Un panier vide à la relecture ne constitue pas un écart de prix.

| Boutique | Pourquoi le relevé 1.0.5 était vide sur la fiche | Panier en session | Même URL sans session |
|---|---|---|---|
| Dammann Frères | La ligne « 160,00 € le Kg / 0,32 € la tasse » contient deux montants. L’extracteur abandonne aussi le prix de la boîte. Sur la copie, retirer la seule mention à la tasse suffit pour que le script d’origine émette le nom et 16,00 €. | 1 Christmas Tea, boîte de 100 g, 16,00 €. Livraison **estimée** à 3,50 €, total TTC 19,50 €. | Le panneau du panier, sur l’URL de la fiche, perd la ligne, le port et le total. La fiche du thé reste lisible hors du panneau. |
| Maison Empereur | Le script lit aussi le texte d’état « Ajouté ». Le libellé combiné « Ajouter au panier Ajouté » est refusé. Retirer le seul texte d’état rétablit le nom du savon, 9,60 € et le stock. | 1 savon de Marseille Fer à Cheval, sous-total 9,60 €. Format non libellé dans la ligne. La boutique annonce la gratuité dès 89 € en France métropolitaine. Pour ce savon, les frais seront calculés au paiement. | « Votre panier est vide ». Le savon et son sous-total ont disparu. |
| Graines Baumaux | Le pilote avait inspecté « Ajouter au panier ». Son empreinte HTML juste avant le clic correspond uniquement au bouton de liste de souhaits, au libellé vide comme l’événement enregistré. Sur copie, le clic sur la liste de souhaits laisse le carnet vide. Le vrai bouton d’ajout inscrit bien 2,00 € et « En stock » au carnet. L’identité produit manque pour comparer. | 1 Radis National 2, réf. 7130, 2,00 €. Port 7,50 €, total 9,50 €. Aucune variante distincte indiquée. | « Il n’y a plus d’articles dans votre panier ». La référence, la ligne et le total à 9,50 € ont disparu. |

**Portée.** Un seul GET de relecture par boutique, entre 07:17 et 07:20 UTC. Les en-têtes effectivement émis par Chromium confirment l’absence de cookie et de référent. Le test porte sur le HTML servi, avec la politique réseau du carnet. Aucun délai propre aux trois paniers n’a été établi. L’essai s’est arrêté avant la commande, sans compte, adresse ou paiement. Chez Baumaux, le journal historique conserve l’empreinte avant le clic et le texte de l’événement, mais pas le sélecteur au moment de l’événement. Ce recoupement corrige l’attribution des trois carnets vides à l’extension dans le bilan précédent. Le chiffre observé de 0/10 y reste exact.

**Décision proposée au propriétaire.** Si une comparaison en session lui convient, l’hôte pourrait enregistrer localement le panier affiché puis demander un second relevé lorsqu’il le rouvre lui-même. Il faudrait vérifier que les articles, variantes et quantités correspondent et que les frais ont la même portée. Cette option ne ferait aucune requête de revérification propre à l’extension. Sa faisabilité reste à éprouver. Arrêt à l’étape 3, avant développement. La version reste 1.0.5 et l’essai volontaire reste suspendu.
