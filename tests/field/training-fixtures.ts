// Invented products and markup. No merchant HTML, tokens, or browsing data.
const page = (name: string, body: string, head = '') => `<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${name}</title><link rel="icon" href="data:,">${head}</head><body>${body}</body></html>`;
const offer = (name: string, price: string, slug: string) => `<script type="application/ld+json">${JSON.stringify({
  '@type': 'Product', name, sku: 'training-' + slug,
  offers: { '@type': 'Offer', sku: 'training-' + slug, price, priceCurrency: 'EUR', url: 'https://training.invalid/' + slug },
})}</script>`;
export const tablet = (price = '5.90') => page('Tablette Atelier', `<main><section><div class="product-container">
  <h1>Tablette Atelier</h1><div class="product-information"><form id="purchase">
    <div class="product-price"><span>${price.replace('.', ',')} €</span></div>
    <button id="buy" type="submit">Ajouter au panier</button>
    <div><p>Tablette Atelier</p><p>${price.replace('.', ',')} €</p><button type="submit">Ajouter au panier</button></div>
  </form></div></div><aside><h2>Autres produits</h2><article><h3>Tablette Citron</h3><p>8,20 €</p><button>Acheter</button></article></aside></section></main>`,
  offer('Tablette Atelier', price, 'weiss') + offer('Tablette Atelier', price, 'weiss'));
export const trainingFixtures = [
  { name: 'synthetic-weiss-same', url: 'https://training.invalid/weiss', html: tablet(), selector: '#buy', price: '5.90 EUR', product: 'Tablette Atelier' },
  { name: 'synthetic-weiss-changed', url: 'https://training.invalid/weiss', html: tablet(), replayHtml: tablet('6.90'), selector: '#buy', price: '5.90 EUR', product: 'Tablette Atelier', changed: '6.90 EUR' },
  { name: 'synthetic-ferme', url: 'https://training.invalid/seeds', selector: '#buy', price: '3.80 EUR', product: 'Graines Atelier',
    html: page('Graines Atelier', `<main><section class="product__info-container"><h1>Graines Atelier</h1>
      <div class="price"><span>Prix habituel</span> <span>3,80€</span></div>
      <product-form><form><button id="buy" type="submit"><span>Ajouter au panier</span><span>3,80€</span><svg aria-hidden="true"></svg></button></form></product-form>
      </section></main>`, offer('Graines Atelier', '3.80', 'seeds')) },
  { name: 'synthetic-bioviva', url: 'https://training.invalid/game', selector: '#buy', price: '9.99 EUR', product: 'Jeu Atelier',
    html: page('Jeu Atelier', `<main><section><h1>Jeu Atelier</h1><p>9,99 €</p><p>Livraison offerte dès 35 €</p>
      <form><button id="buy" type="submit"><i aria-hidden="true">&#xe547;</i> Ajouter au panier</button></form></section></main>`,
      offer('Jeu Atelier', '9.99', 'game')), shipping: '35' },
  { name: 'synthetic-beauthe', url: 'https://training.invalid/tea', selector: '#buy', price: '14.90 EUR', product: '', anonymous: true,
    html: page('Infusion Atelier', `<header><div class="announcement-bar">Livraison offerte dès 75€</div></header>
      <main><section><h1>Infusion Atelier</h1><product-block><div class="product-price">€14,90</div></product-block>
        <product-form><form><button id="buy" type="submit">Ajouter au panier</button><button type="submit">Ajouter au panier</button></form></product-form>
      </section></main>`, `<script type="application/ld+json">{"@type":"Product","name":"Infusion Atelier","offers":[{"@type":"Offer","price":"14.90","priceCurrency":"EUR","url":"https://training.invalid/tea?variant=a"},{"@type":"Offer","price":"14.90","priceCurrency":"EUR","url":"https://training.invalid/tea?variant=b"}]}</script>`), shipping: '75' },
];
