import { extractMeasures, extractMeasuresForReplay, isCommitmentControl } from './extract';

// Synthetic structures reduced from the four already received calibration copies.
const name = 'Tablette test - Noir 72% - 90g';
const offer = (price: string | number = '5.9', overrides = {}) => ({ '@type': 'Offer', price, priceCurrency: 'EUR', url: 'https://shop.test/tablette', sku: '1123709', availability: 'http://schema.org/InStock', ...overrides });
const product = (price: string | number = '5.9', overrides = {}) => ({ '@type': 'Product', name, sku: '1123709', offers: offer(price), ...overrides });
const ld = (value: unknown) => `<script type="application/ld+json">${JSON.stringify(value)}</script>`;
const parse = (body: string, metadata: unknown = []) => new DOMParser().parseFromString(`<head>${ld(metadata)}</head><body>${body}</body>`, 'text/html');
const actions = '<form><button type="submit">Ajouter au panier</button><div><button>Ajouter au panier</button></div></form>';
const primary = (price = '5,90', action = actions) => `<section><h1>${name}</h1><p>${price} €</p>${action}</section>`;
const capture = (root: Document) => extractMeasures(root, root.querySelector('button')!);

describe('one demonstrated offer, repeated metadata and action controls', () => {
  test('binds duplicate Product/Offer with identical SKU and offer URL, ignoring matching review subjects', () => {
    const root = parse(primary(), [product(), product(5.9), { '@type': 'Review', itemReviewed: { '@type': 'Product', name } }]);
    const original = capture(root);
    expect(original).toMatchObject({ product: name, price: '5.90 EUR' });
    expect(extractMeasuresForReplay(root, original)).toMatchObject({ product: name, price: '5.90 EUR' });
  });
  test('replays a higher price without matching against the original amount', () => {
    const root = parse(primary('7,90'), [product('7.90'), product(7.9)]);
    expect(extractMeasuresForReplay(root, { product: name, price: '5.90 EUR' })).toMatchObject({ product: name, price: '7.90 EUR' });
  });
  test.each([
    { sku: '1123708' }, { name: name.replace('90g', '100g') },
    { offers: offer('5.9', { url: 'https://shop.test/tablette?variant=other' }) },
    { offers: offer('5.9', { sku: '1123708' }) },
    { offers: offer('6.9') }, { offers: offer('5.9', { priceCurrency: 'USD' }) },
    { offers: offer('5.9', { availability: 'https://schema.org/OutOfStock' }) },
    { offers: [offer(), offer('5.9', { url: 'https://shop.test/other' })] },
  ])('does not collapse a nearby or contradictory offer: %#', change => {
    const root = parse(primary(), [product(), product('5.9', change)]);
    expect(capture(root)).not.toHaveProperty('product');
    expect(extractMeasuresForReplay(root, { product: name, price: '5.90 EUR' })).toEqual({});
  });
  test.each(['color', 'size', 'model'])('rejects three declarations when the first omits %s', key => {
    const root = parse(primary(), [product(), product('5.9', { [key]: 'A' }), product('5.9', { [key]: 'B' })]);
    expect(capture(root)).not.toHaveProperty('product');
  });
  test.each(['seller', 'gtin13', 'priceSpecification'])('rejects conflicting defined offer %s beyond a missing first field', key => {
    const root = parse(primary(), [product(), product('5.9', { offers: offer('5.9', { [key]: 'A' }) }), product('5.9', { offers: offer('5.9', { [key]: 'B' }) })]);
    expect(capture(root)).not.toHaveProperty('product');
  });
  test('keeps bounded metadata parsing and refuses a partial traversal', () => {
    const root = parse(primary(), [product(), product(5.9), ...Array.from({ length: 2001 }, () => ({}))]);
    expect(capture(root)).not.toHaveProperty('product');
  });
  test('reads small repeated declarations spread over 18 scripts, including review subjects', () => {
    const root = parse(primary(), product());
    root.head.insertAdjacentHTML('beforeend', ld(product(5.9)) + ld({ '@type': 'Product', name }).repeat(16));
    expect(capture(root)).toMatchObject({ product: name, price: '5.90 EUR' });
  });
  test('permits a repeated matching title and empty discount section in one action form', () => {
    const action = `<form><section class="discounts"></section><button>Ajouter au panier</button><div><h2>${name}</h2><p>5,90 €</p><button>Ajouter au panier</button></div></form>`;
    const root = parse(primary('5,90', action), [product(), product(5.9)]);
    expect(capture(root)).toMatchObject({ product: name, price: '5.90 EUR' });
  });
  test('never deduplicates on name and price alone', () => {
    const weak = { '@type': 'Product', name, offers: { '@type': 'Offer', price: 5.9, priceCurrency: 'EUR' } };
    const root = parse(primary(), [weak, weak]);
    expect(capture(root)).not.toHaveProperty('product');
  });
  test('does not ignore conflicting body metadata when head identifies a product', () => {
    const root = parse(primary() + ld(product('5.9', { sku: 'other' })), product());
    expect(capture(root)).not.toHaveProperty('product');
  });
  test.each([
    '<form><button>Ajouter au panier</button></form><form><button>Ajouter au panier</button></form>',
    '<form><button>Ajouter au panier</button><article><h2>Autre offre</h2><button>Ajouter au panier</button></article></form>',
    '<form><button>Ajouter au panier</button><button>Commander</button></form>',
    '<form><button>Ajouter au panier</button><select><option>Autre variante</option></select><button>Ajouter au panier</button></form>',
  ])('keeps ambiguous action groups unidentified: %#', action => {
    const root = parse(primary('5,90', action), [product(), product(5.9)]);
    expect(capture(root)).not.toHaveProperty('product');
  });
  test('does not attach the primary identity to a recommendation with the same price', () => {
    const root = parse(primary() + '<article><h2>Autre tablette</h2><p>5,90 €</p><form><button>Ajouter au panier</button></form></article>', [product(), product(5.9)]);
    expect(extractMeasures(root, root.querySelector('article button')!)).toEqual({ price: '5.90 EUR' });
  });
  test('a basket total erases product identity', () => {
    const root = parse(primary().replace('<p>5,90 €</p>', '<p>Total : 5,90 €</p>'), [product(), product(5.9)]);
    expect(capture(root)).toEqual({ price: '5.90 EUR' });
  });
});

describe('decorative control labels without erasing significant text', () => {
  test.each(['<i class="material-icons" aria-hidden="true">\ue547</i>', '<svg aria-hidden="true"><path /></svg>'])('accepts a decorative icon: %s', icon => {
    const root = parse(`<section><p>9,99 €</p><button>${icon} Ajouter au panier</button></section>`);
    expect(isCommitmentControl(root.querySelector('button')!)).toBe(true);
    expect(capture(root)).toEqual({ price: '9.99 EUR' });
  });
  test.each(['<span aria-hidden="true">Ne pas</span> Ajouter au panier', 'Ajouter au panier <span aria-hidden="true">par abonnement</span>', '<i class="material-icons" aria-hidden="true">Ne pas</i> Ajouter au panier'])('does not drop meaningful hidden wording: %s', label => {
    expect(capture(parse(`<section><p>9,99 €</p><button>${label}</button></section>`))).toEqual({});
  });
});

describe('Ferme price wording and Beau Thé amount isolation', () => {
  test('accepts the complete regular price line alongside the same button amount', () => {
    const root = parse('<section><h1>Graines test</h1><div><span class="visually-hidden">Prix habituel</span><span>3,80€</span></div><form><button>Ajouter au panier <span>3,80€</span></button></form></section>');
    expect(capture(root)).toEqual({ price: '3.80 EUR' });
  });
  test('never treats an isolated regular price as current', () => {
    expect(capture(parse('<section><p>Prix habituel 3,80€</p><button>Ajouter au panier</button></section>'))).not.toHaveProperty('price');
  });
  test('accepts a regular price corroborated by the uniquely bound current Offer', () => {
    const root = parse(primary('5,90', '<button>Ajouter au panier</button>').replace('<p>5,90 €</p>', '<p>Prix habituel 5,90 €</p>'), product());
    expect(capture(root)).toMatchObject({ product: name, price: '5.90 EUR' });
  });
  test.each(['Prix habituel 4,80€', 'Prix habituel dès 3,80€', 'Prix habituel 3,80€ par mois', 'Prix unitaire 3,80€ / kg'])('does not ignore conflicting or qualified wording: %s', line => {
    expect(capture(parse(`<section><p>${line}</p><button>Ajouter au panier 3,80€</button></section>`))).not.toHaveProperty('price');
  });
  test('reads a currency prefix through custom product containers without using inactive templates', () => {
    const root = parse(`<section><h1>Thé test</h1><product-block><template><p>€35,00</p></template><div><span>€14,90</span></div></product-block>${actions}</section>`);
    expect(capture(root)).toEqual({ price: '14.90 EUR' });
    expect(extractMeasuresForReplay(root, capture(root))).toEqual({});
  });
  test.each(['€-14,90', '€14,90 par mois', '€14,90 ou €35', '€1.234,56'])('does not salvage malformed prefix amounts: %s', price => {
    expect(capture(parse(`<section><p>${price}</p><button>Ajouter au panier</button></section>`))).not.toHaveProperty('price');
  });
  test('keeps a public shop threshold on click without inventing a variant or charged fee', () => {
    const metadata = { '@type': 'Product', name: 'Thé test', offers: [offer(14.9, { url: 'https://shop.test/tea?a' }), offer(14.9, { url: 'https://shop.test/tea?b' })] };
    const root = parse(`<div class="announcement-bar"><p>Livraison offerte dès 75€</p></div><section>${ld(metadata)}<h1>Thé test</h1><p>Prix : indécidable</p><button>Ajouter au panier</button></section>`);
    expect(capture(root)).toEqual({ shippingOffer: 'Livraison offerte dès 75€' });
    expect(extractMeasuresForReplay(root, capture(root))).toEqual({});
  });
  test.each([
    '<article><div class="announcement-bar"><p>Livraison offerte dès 75€</p></div></article>',
    '<div class="announcement-bar"><h2>Autre vendeur</h2><p>Livraison offerte dès 75€</p></div>',
    '<div class="announcement-bar"><p>Livraison offerte dès 75€</p><p>Seulement pour certains clients</p></div>',
    '<div class="announcement-bar"><p>Livraison offerte dès 75€</p><p>Livraison offerte dès 90€</p></div>',
  ])('does not manufacture a site-wide threshold: %#', outside => {
    const root = parse(`${outside}<section><h1>Thé test</h1><button>Ajouter au panier</button></section>`);
    expect(capture(root)).not.toHaveProperty('shippingOffer');
    expect(capture(root)).not.toHaveProperty('price');
    expect(capture(root)).not.toHaveProperty('fees');
  });
  test('does not read any form values', () => {
    const root = parse(`<section><h1>Thé test</h1><p>€14,90</p><input><textarea></textarea><select><option>private</option></select><button>Ajouter au panier</button></section>`);
    for (const element of Array.from(root.querySelectorAll('input,textarea,select,option'))) Object.defineProperty(element, 'value', { get: () => { throw Error('field read'); } });
    expect(capture(root)).toEqual({ price: '14.90 EUR' });
  });
});
