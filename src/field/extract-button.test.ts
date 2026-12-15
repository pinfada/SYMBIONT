import { extractMeasures } from './extract';
const parse = (html: string) => { const template = document.createElement('template'); template.innerHTML = html; return template.content; };
const offer = { '@type': 'Offer', price: '49.90', priceCurrency: 'EUR' };
const ld = (value: unknown) => `<script type="application/ld+json">${JSON.stringify(value)}</script>`;

describe('price displayed on the commitment control', () => {
  const capture = (label: string, extra = '') => {
    const root = parse(`<section>${extra}<button>${label}</button></section>`);
    return extractMeasures(root, root.querySelector('button')!);
  };
  test.each(['• 10,99€', '· 10,99 €', '| 10,99 EUR', '- 10,99€', '– 10,99€', '— 10,99€', '(10,99€)', ': 10,99€', '10,99€'])('reads the complete button amount: %s', suffix => {
    expect(capture(`Ajouter au panier ${suffix}`)).toEqual({ price: '10.99 EUR' });
  });
  test.each(['• -10,99€', '(10,99€', '10,99€)', '| 10,99€ ou 11€', '• dès 10,99€', '• 10,99€ par mois', '--- 10,99€'])('never salvages an invalid suffix: %s', suffix => {
    expect(capture(`Ajouter au panier ${suffix}`)).toEqual({});
  });
  test('does not hide another price or metadata conflict', () => {
    expect(capture('Acheter • 10,99€', '<p>12 €</p>')).toEqual({});
    expect(capture('Acheter • 10,99€', ld(offer))).toEqual({});
    expect(capture('Acheter • 10,99€', '<p>10,99 €</p>')).toEqual({ price: '10.99 EUR' });
  });
});
