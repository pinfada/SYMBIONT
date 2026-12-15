import { extractMeasuresForReplay } from './extract';
const original = { product: 'Mangeoire test', price: '18.90 EUR' };
const page = (old = '0,00', price = '18,90', metadata = '18.90', extra = '', classes = 'd-none text-decoration-line-through product-price--old') => new DOMParser().parseFromString(`<head><script type="application/ld+json">${JSON.stringify({ '@type': 'Product', name: original.product, offers: { '@type': 'Offer', price: metadata, priceCurrency: 'EUR' } })}</script></head><body><header><p>0,00 €</p></header><section><h1>${original.product}</h1><div><span class="${classes}"><span>${old} €</span></span><span>${price} €</span></div>${extra}<button>Ajouter au panier</button></section><div class="reassurance"><p>Livraison en 48h</p></div></body>`, 'text/html');
describe('identified replay separates doubly annotated old prices from current prices', () => {
  test.each(['0,00', '29,90'])('ignores old price %s without asserting it was visible or capturing a crossed price', old => {
    expect(extractMeasuresForReplay(page(old), original)).toEqual({ product: original.product, price: '18.90 EUR', deliveryTime: 'Livraison en 48h' });
  });
  test('reads an actual changed price independently of the original price', () => {
    expect(extractMeasuresForReplay(page('29,90', '23,90', '23.90'), original)).toEqual({ product: original.product, price: '23.90 EUR', deliveryTime: 'Livraison en 48h' });
  });
  test('metadata must corroborate the current price independently', () => {
    expect(extractMeasuresForReplay(page('29,90', '23,90', '18.90'), original)).toEqual({});
  });
  test('a second current price still prevents any price selection', () => {
    expect(extractMeasuresForReplay(page('29,90', '23,90', '23.90', '<p>18,90 €</p>'), original)).not.toHaveProperty('price');
  });
  test.each(['d-none', 'product-price--old', 'text-decoration-line-through'])('does not trust %s alone', classes => {
    expect(extractMeasuresForReplay(page('0,00', '18,90', '18.90', '', classes), original)).not.toHaveProperty('price');
  });
  test('a different or duplicated product identity cannot unlock the old-price exception', () => {
    const root = page(); root.querySelector('h1')!.textContent = 'Autre mangeoire';
    expect(extractMeasuresForReplay(root, original)).toEqual({});
    const duplicate = page(); duplicate.head.append(duplicate.querySelector('script')!.cloneNode(true));
    expect(extractMeasuresForReplay(duplicate, original)).toEqual({});
  });
});
