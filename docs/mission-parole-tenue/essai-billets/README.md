# Deux témoins · billets du 15 décembre 2026

1. Utiliser Node 18.3+ et le Chromium de Playwright déjà installé, avec un écran disponible. Synchroniser l’horloge et garder le poste éveillé. Choisir un fichier neuf dans un dossier existant.
2. Depuis tout dossier, lancer sous Windows : `node "C:\chemin\temoin.mjs" --temoin B --sortie "C:\mesures\B.jsonl" --creneaux 18 --playwright "C:\projet\node_modules"`.
3. Le prochain multiple UTC de dix minutes ouvre le premier créneau. Profil neuf, un aller simple par vendeur, un adulte, sans carte, français, euros.
4. Les quatre combinaisons tournent sur l’horloge UTC : principal puis secondaire, chacun les 18/12/2026 et 14/01/2027. Chaque combinaison revient toutes les 40 minutes.
5. FlixBus : Paris–Lyon / Rennes–Nantes. OUIGO : Paris–Lyon / Paris–Le Mans. Ryanair : Paris-Beauvais–Dublin / Marseille–Porto.
6. Le JSONL conserve les cinq premières offres tarifées dans l’ordre et le minimum de toutes les cartes tarifées affichées. Prix final indisponible : null avec motif.
7. Un refus ou captcha ferme la mesure du vendeur pour ce témoin. Les créneaux suivants portent la mention du refus antérieur. Aucune réservation.
8. Après les deux passages : `node "C:\chemin\comparer.mjs" "C:\mesures\A.jsonl" "C:\mesures\B.jsonl"`. Comparer les créneaux communs. Écart = B − A, pourcentage relatif à A, null = indéterminé.
