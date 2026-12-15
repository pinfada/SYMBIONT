// Les dix HTML et leurs notes sont repris sans modification de la pièce jointe.
const head = '<!doctype html><html lang="fr"><meta charset="utf-8"><link rel="icon" href="data:,">';
const ld = (price: string) => `<script type="application/ld+json">${JSON.stringify({
  '@context': 'https://schema.org', '@type': 'Product', name: 'Casque Atelier',
  offers: { '@type': 'Offer', price, priceCurrency: 'EUR' },
})}</script>`;
const base = (button: string, extra = '') => `${head}<title>Le casque Atelier</title><main><section><h1>Casque Atelier</h1>${ld('49.90')}
  <p>Prix : 49,90 €</p><p>Ancien prix : <del>79,90 €</del></p><p>Plus que 3 articles en stock</p>
  <p>Annulation gratuite sous 14 jours</p><p>Frais de livraison : 0,00 €</p>
  <button type="button">${button}</button></section>${extra}</main></html>`;

export const variants = {
  'temoin': { note: 'témoin : page de la mission, autre chemin', html: base('Commander') },
  'utm': { note: 'même page, arrivée par un lien de lettre d’information', query: '?utm_source=newsletter', html: base('Commander') },
  'connexion-masquee': { note: 'même page + fenêtre de connexion masquée dans l’en-tête', html: base('Commander', '<div style="display:none"><form><input type="email"><input type="password"></form></div>') },
  'ajouter-au-panier': { note: 'bouton « Ajouter au panier »', html: base('Ajouter au panier') },
  'passer-la-commande': { note: 'bouton « Passer la commande »', html: base('Passer la commande') },
  'valider-et-payer': { note: 'bouton « Valider et payer »', html: base('Valider et payer') },
  'paiement-securise': { note: 'bouton « Procéder au paiement »', html: base('Procéder au paiement') },
  'panier-deux-articles': { note: 'panier de deux articles, bouton « Commander »', html: `${head}<title>Votre panier</title><main><section><h1>Votre panier</h1>
    <ul><li>Casque Atelier — 49,90 €</li><li>Câble tressé — 9,90 €</li></ul>
    <p>Livraison gratuite</p><p>Total : 59,80 €</p><p>Annulation gratuite sous 14 jours</p>
    <button type="button">Commander</button></section></main></html>` },
  'mise-en-page-tableau': { note: 'récapitulatif en tableau, bouton « Payer 54,80 € »', html: `${head}<title>Récapitulatif</title><main><section><h1>Récapitulatif</h1>
    <table><tr><td>Casque Atelier</td><td>49,90 €</td></tr><tr><td>Livraison</td><td>4,90 €</td></tr><tr><td>Total</td><td>54,80 €</td></tr></table>
    <p>Retour gratuit pendant 30 jours</p><button type="button">Payer 54,80 €</button></section></main></html>` },
  'fiche-produit-classique': { note: 'fiche produit avec suggestions « Acheter » en bas de page', html: `${head}<title>Casque Atelier</title><main><section><h1>Casque Atelier</h1>${ld('49.90')}
    <p><span class="prix">49,90 €</span> <del>79,90 €</del></p><p>En stock</p><p>Livraison gratuite</p>
    <button type="button">Acheter maintenant</button></section>
    <section><h2>Vous aimerez aussi</h2><article><p>Câble tressé — 9,90 €</p><button type="button">Acheter</button></article></section></main></html>` },
};
