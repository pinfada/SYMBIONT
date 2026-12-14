import { allowedPage, extractMeasures, isSensitiveDocument } from './extract';

const parse = (html: string): DocumentFragment => {
  const template = document.createElement('template');
  template.innerHTML = html;
  return template.content;
};
const offer = { '@type': 'Offer', price: '49.90', priceCurrency: 'EUR', availability: 'https://schema.org/InStock' };
const product = { '@type': 'Product', name: 'Casque test', offers: offer };
const ld = (value: unknown) => `<script type="application/ld+json">${JSON.stringify(value)}</script>`;
const shop = (body: string) => `<main><section>${body}<button>Commander</button></section></main>`;

describe('field extraction, synthetic documents only', () => {
  test('extracts one JSON-LD product and minimal nearby promises deterministically', () => {
    const root = parse(ld(product) + shop(`<p>49,90 €</p><del>79,90 €</del>
      <p>Offre expire dans 09:59</p><p>Plus que 3 articles en stock</p>
      <p>Annulation gratuite sous 14 jours</p><p>Frais de livraison : 4,90 €</p>`));
    const expected = { product: 'Casque test', price: '49.90 EUR', crossedPrice: '79.90 EUR',
      timer: '09:59', stock: 'Plus que 3 articles en stock', terms: 'Annulation gratuite sous 14 jours', fees: 'Frais de livraison : 4.90 EUR' };
    expect(extractMeasures(root)).toEqual(expected);
    expect(extractMeasures(root)).toEqual(expected);
  });
  test('supports JSON-LD graph and standalone Offer', () => {
    expect(extractMeasures(parse(ld({ '@graph': [product] })))).toMatchObject({ price: '49.90 EUR' });
    expect(extractMeasures(parse(ld(offer)))).toEqual({ price: '49.90 EUR', stock: 'InStock' });
  });
  test('supports microdata without reading form values', () => {
    const root = parse(`<section itemscope itemtype="https://schema.org/Product"><h1 itemprop="name">Casque test</h1>
      <div itemprop="offers" itemscope itemtype="https://schema.org/Offer"><meta itemprop="price" content="49.90">
      <meta itemprop="priceCurrency" content="EUR"></div><button>Acheter</button></section>`);
    expect(extractMeasures(root)).toMatchObject({ price: '49.90 EUR', product: 'Casque test' });
  });
  test('reads visible price only near an engagement button', () => {
    expect(extractMeasures(parse(shop('<p>Prix : 1 249,90 €</p>')))).toEqual({ price: '1249.90 EUR' });
    expect(extractMeasures(parse('<article>Le coût du voyage est de 49 € à 09:59.</article>'))).toEqual({});
    expect(extractMeasures(parse('<p>99 €</p>' + shop('<p>Informations</p>')))).toEqual({});
  });
  test.each([
    ld([product, { ...product, name: 'Autre produit' }]),
    ld({ ...product, offers: [offer, { ...offer, price: '59' }] }),
    '<section itemscope itemtype="https://schema.org/Product"></section><section itemscope itemtype="https://schema.org/Product"></section>',
    '<section><p>40 €</p><button>Acheter</button></section><section><p>90 €</p><button>Acheter</button></section>',
  ])('refuses ambiguous multi-product pages', html => expect(extractMeasures(parse(html))).toEqual({}));
  test('rejects malformed, oversized and invalid offers', () => {
    expect(extractMeasures(parse('<script type="application/ld+json">{broken</script>'))).toEqual({});
    expect(extractMeasures(parse(ld({ ...offer, price: 'contact alice@example.test' })))).toEqual({});
    expect(extractMeasures(parse(ld({ ...offer, priceCurrency: 'alice@example.test' })))).toEqual({});
  });
  test('does not copy personal prose, editable text, field defaults, or hidden prices', () => {
    const root = parse(shop(`<input value="49 €"><textarea>Annulation gratuite Alice</textarea>
      <select><option>49 €</option></select><div contenteditable>Prix : 49 €</div>
      <p hidden>39 €</p><p aria-hidden="true">29 €</p><p style="display:none">19 €</p>
      <p>Livrer à Alice Exemple, 12 rue du Test, alice@example.test</p>
      <p>Annulation pour Alice Exemple : appeler le 0612345678</p>`));
    expect(extractMeasures(root)).toEqual({});
  });
  test('ignores clock times, article stock discussions and newsletter validation', () => {
    expect(extractMeasures(parse(shop('<p>Ouvert à 09:59</p><p>La bourse et son stock</p>')))).toEqual({});
    expect(extractMeasures(parse('<form><p>49 €</p><button>Valider mon adresse email</button></form>'))).toEqual({});
  });
  test('keeps negative cancellation and zero fees promises intact', () => {
    expect(extractMeasures(parse(shop('<p>Annulation non remboursable</p><p>Sans frais</p><p>49 €</p>'))))
      .toMatchObject({ terms: 'Annulation non remboursable', fees: 'Sans frais' });
  });
  test.each(['<input type="password">', '<h1>Espace patient</h1>', '<h1>Mon compte bancaire</h1>',
    '<h1>Dossier fiscal</h1>', '<input autocomplete="cc-number">'])('excludes sensitive documents: %s', html => {
    const root = parse(ld(product) + shop(html));
    expect(isSensitiveDocument(root)).toBe(true);
    expect(extractMeasures(root)).toEqual({});
  });
  test('ordinary product document is not sensitive', () => expect(isSensitiveDocument(parse(shop('<h1>Casque test</h1>')))).toBe(false));
});

describe('allowedPage, pure URL guard', () => {
  test.each(['https://shop.example/produit/casque', 'http://localhost:8123/shop', 'https://shop.example/p?id=42'])('allows public commerce URL %s', url => expect(allowedPage(url)).toBe(true));
  test.each(['not a URL', 'file:///shop', 'chrome://extensions', 'https://alice:secret@shop.example/',
    'https://shop.example/account/orders', 'https://shop.example/%61dmin', 'https://shop.example/login',
    'https://shop.example/p?email=alice%40example.test', 'https://shop.example/p?token=secret',
    'https://shop.example/p#access_token=secret', 'https://banque.example/', 'https://www.bnpparibas.fr/',
    'https://ameli.fr/', 'https://doctolib.fr/', 'https://impots.gouv.fr/', 'https://shop.example/private/profile'])
    ('excludes sensitive URL %s', url => expect(allowedPage(url)).toBe(false));
});

describe('extraction ambiguity and privacy boundaries', () => {
  test('refuses JSON-LD versus microdata disagreement', () => {
    const root = parse(ld(product) + `<div itemscope itemtype="https://schema.org/Offer">
      <meta itemprop="price" content="88"><meta itemprop="priceCurrency" content="EUR"></div>`);
    expect(extractMeasures(root)).toEqual({});
  });
  test('does not turn a negated cancellation promise into a positive one', () => {
    expect(extractMeasures(parse(shop('<p>Annulation gratuite sauf pour Alice Exemple</p><p>49 €</p>')))).not.toHaveProperty('terms');
  });
  test('does not read microdata values from input/textarea elements', () => {
    expect(extractMeasures(parse(`<div itemscope itemtype="https://schema.org/Offer">
      <input itemprop="price" value="49"><textarea itemprop="priceCurrency">EUR</textarea></div>`))).toEqual({});
  });
  test('refuses multiple price candidates in one commerce block', () => {
    expect(extractMeasures(parse(shop('<p>49 €</p><p>59 €</p>')))).toEqual({});
  });
  test('captures only a minimally recognised condition, never customer prose', () => {
    const actual = extractMeasures(parse(shop('<p>Annulation gratuite sous 14 jours</p><p>Alice Exemple, 12 rue du Test</p><p>Prix 49 €</p>')));
    expect(actual).toEqual({ price: '49 EUR', terms: 'Annulation gratuite sous 14 jours' });
  });
  test('does not extract an advertised price from a disabled checkout block', () => {
    expect(extractMeasures(parse('<section><p>49 €</p><button disabled>Commander</button></section>'))).toEqual({});
  });
  test('limits structured input size', () => {
    expect(extractMeasures(parse(ld({ ...product, description: 'x'.repeat(200001) })))).toEqual({});
  });
  test('refuses CSS-hidden promises on live pages', () => {
    document.head.innerHTML = '<style>.invisible-price { display: none; }</style>';
    document.body.innerHTML = shop('<p class="invisible-price">49 €</p>');
    expect(extractMeasures(document)).toEqual({});
    document.head.innerHTML = ''; document.body.innerHTML = '';
  });
  test('refuses visible versus structured price disagreement', () => {
    expect(extractMeasures(parse(ld(product) + shop('<p>99 €</p>')))).toEqual({});
  });
  test('ignores a product name that contains direct contact information', () => {
    expect(extractMeasures(parse(ld({ ...product, name: 'Casque alice@example.test' })))).not.toHaveProperty('product');
  });
});

describe('live document and worker parity', () => {
  test('reads live microdata meta values even though meta is not rendered', () => {
    document.head.innerHTML = '<style>meta { display: none; }</style>';
    document.body.innerHTML = `<section itemscope itemtype="https://schema.org/Offer"><meta itemprop="price" content="49.00"><meta itemprop="priceCurrency" content="EUR"><button>Commander</button></section>`;
    const actual = extractMeasures(document);
    document.head.innerHTML = ''; document.body.innerHTML = '';
    expect(actual).toEqual({ price: '49 EUR' });
  });
  test('loads and validates URL in a worker-like environment without DOM', () => {
    const { readFileSync } = require('fs');
    const { transpileModule, ModuleKind } = require('typescript');
    const { runInNewContext } = require('vm');
    const exports: Record<string, any> = {};
    const source = transpileModule(readFileSync(`${__dirname}/extract.ts`, 'utf8'), { compilerOptions: { module: ModuleKind.CommonJS } }).outputText;
    runInNewContext(source, { exports, URL });
    expect(exports.allowedPage('https://shop.example/produit')).toBe(true);
    expect(exports.allowedPage('https://shop.example/account')).toBe(false);
  });
});

test('parent shop fixture: promise block surrounds the checkout form', () => {
  const root = parse(ld(product) + `<main><section><p>49,90 €</p><del>79,90 €</del>
    <p>Offre expire dans <time>09:59</time></p><p>Plus que 3 articles en stock</p>
    <p>Annulation payante sous 7 jours</p><p>Frais de livraison : 4,90 €</p>
    <form method="post" action="/confirmer"><button>Commander</button></form></section></main>`);
  expect(extractMeasures(root)).toEqual({ price: '49.90 EUR', product: 'Casque test', crossedPrice: '79.90 EUR',
    timer: '09:59', stock: 'Plus que 3 articles en stock', terms: 'Annulation payante sous 7 jours', fees: 'Frais de livraison : 4.90 EUR' });
});
