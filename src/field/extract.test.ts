import { variants } from '../../tests/field/variants';
import { allowedPage, extractMeasures, extractMeasuresForReplay, isSensitiveDocument } from './extract';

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
    const source = transpileModule(readFileSync(`${__dirname}/url.ts`, 'utf8'), { compilerOptions: { module: ModuleKind.CommonJS } }).outputText;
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

describe('contextual capture regressions', () => {
  const capture = (html: string, index = 0) => {
    const root = parse(html);
    // Capture supplies the chosen control; replay deliberately does not.
    return extractMeasures(root, root.querySelectorAll('button')[index]);
  };
  test.each(['Commander', 'Ajouter au panier', 'Passer la commande', 'Valider et payer', 'Procéder au paiement'])('recognizes French offer control %s', label => {
    expect(capture(`<section><p>49,90 €</p><button>${label}</button></section>`)).toEqual({ price: '49.90 EUR' });
  });
  test('selects primary product or recommendation without borrowing global metadata', () => {
    const html = `<section>${ld(product)}<p>49,90 €</p><del>79,90 €</del><button>Acheter maintenant</button></section>
      <section><h2>Vous aimerez aussi</h2><article><p>Câble tressé — 9,90 €</p><button>Acheter</button></article></section>`;
    expect(capture(html)).toMatchObject({ price: '49.90 EUR', product: 'Casque test', crossedPrice: '79.90 EUR' });
    expect(capture(html, 1)).toEqual({ price: '9.90 EUR' });
    expect(extractMeasures(parse(html))).toEqual({});
  });
  test('takes an explicit cart total, never the individual product metadata', () => {
    expect(capture(`<section>${ld(product)}<ul><li>Casque — 49,90 €</li><li>Câble — 9,90 €</li></ul>
      <p>Livraison gratuite</p><p>Total : 59,80 €</p><button>Commander</button></section>`))
      .toEqual({ price: '59.80 EUR', fees: 'Livraison gratuite' });
  });
  test('reads table rows, shipping and return terms independently', () => {
    expect(capture(`<section><table><tr><td>Casque</td><td>49,90 €</td></tr><tr><td>Livraison</td><td>4,90 €</td></tr>
      <tr><td>Total</td><td>54,80 €</td></tr></table><p>Retour gratuit pendant 30 jours</p><button>Payer 54,80 €</button></section>`))
      .toEqual({ price: '54.80 EUR', fees: 'Livraison : 4.90 EUR', terms: 'Retour gratuit pendant 30 jours' });
  });
  test.each(['Frais de retour : 5 €', 'Retour : 5 €', 'Livraison offerte dès 50 €', 'Annulation payante : 8 €', 'Sous-total : 49 €', 'Économisez 10 €'])('does not attribute %s as a product price', line => {
    expect(capture(`<section><p>${line}</p><button>Commander</button></section>`)).not.toHaveProperty('price');
  });
  test.each(['-49 €', '+49 €', '1.249,90 €', '12,345 €', '1234567890 €', '49 € par mois', 'de 49 € à 59 €'])('does not truncate or reinterpret amount %s', value => {
    expect(capture(`<section><p>Prix : ${value}</p><button>Commander</button></section>`)).not.toHaveProperty('price');
  });
  test.each(['Total : 59 €<p>Total : 69 €</p>', 'Total : -59 €', 'Total : 59 € ou 69 €'])('does not fall back to item price when total is ambiguous: %s', total => {
    expect(capture(`<section><p>49 €</p><p>${total}</p><button>Commander</button></section>`)).not.toHaveProperty('price');
  });
  test('does not inherit a sibling recommendation inside the same section', () => {
    expect(capture(`<section><p>49 €</p><button>Commander</button><article><p>9 €</p><button>Acheter</button></article></section>`)).toEqual({ price: '49 EUR' });
  });
  test.each(['hidden', 'style="display:none"', 'style="visibility:hidden"'])('allows an explicitly hidden password dialog: %s', attrs => {
    expect(capture(`<section><p>49 €</p><button>Commander</button></section><div ${attrs}><h2>Connexion</h2><input type="password"></div>`)).toEqual({ price: '49 EUR' });
  });
  test.each(['aria-hidden="true"', 'style="opacity:0"', 'inert'])('does not treat %s alone as proof that a password is absent', attrs => {
    expect(capture(`<section><p>49 €</p><button>Commander</button></section><div ${attrs}><input type="password"></div>`)).toEqual({});
  });
  test('does not relax medical, bank, admin or card exclusions when hidden', () => {
    for (const html of ['<h1 hidden>Espace patient</h1>', '<h1 hidden>Administration</h1>', '<h1 hidden>Banque</h1>', '<input hidden autocomplete="cc-number">']) {
      expect(capture(`<section><p>49 €</p><button>Commander</button></section>${html}`)).toEqual({});
    }
  });
  test('uses live CSS visibility and reevaluates when login opens', () => {
    document.head.innerHTML = '<style>.login { display: none; }</style>';
    document.body.innerHTML = '<section><p>49 €</p><button>Commander</button></section><div class="login"><h2>Connexion</h2><input type="password"></div>';
    expect(extractMeasures(document)).toEqual({ price: '49 EUR' });
    document.querySelector('.login')!.removeAttribute('class');
    expect(extractMeasures(document)).toEqual({});
    document.head.innerHTML = ''; document.body.innerHTML = '';
  });
});

const suppliedVariants = Object.entries(variants).map(([name, variant]) => ({
  name, html: variant.html, query: 'query' in variant ? variant.query : '',
}));

test.each(suppliedVariants)('supplied shop: $name captures its chosen offer', ({ name, html, query }) => {
  const root = parse(html);
  expect(allowedPage('http://localhost:8123/produit' + query)).toBe(true);
  const measures = extractMeasures(root, root.querySelector('button')!);
  if (name === 'panier-deux-articles') {
    expect(measures).toEqual({ price: '59.80 EUR', fees: 'Livraison gratuite', terms: 'Annulation gratuite sous 14 jours' });
  } else if (name === 'mise-en-page-tableau') {
    expect(measures).toEqual({ price: '54.80 EUR', fees: 'Livraison : 4.90 EUR', terms: 'Retour gratuit pendant 30 jours' });
  } else {
    expect(measures).toMatchObject({ price: '49.90 EUR', crossedPrice: '79.90 EUR', product: 'Casque Atelier' });
  }
  if (name === 'fiche-produit-classique') expect(extractMeasures(root)).toEqual({});
  else expect(extractMeasures(root)).toEqual(measures);
});

describe('selected offer attribution boundaries', () => {
  const capture = (html: string, index = 0) => {
    const root = parse(html);
    return extractMeasures(root, root.querySelectorAll('button')[index]);
  };
  test('does not borrow a global product name just because its price matches', () => {
    expect(capture(`${ld(product)}<section><p>49,90 €</p><button>Acheter</button></section>`)).toEqual({ price: '49.90 EUR' });
  });
  test('keeps the selected root microdata product name', () => {
    expect(capture(`<section itemscope itemtype="https://schema.org/Product"><h1 itemprop="name">Casque test</h1>
      <div itemscope itemtype="https://schema.org/Offer"><meta itemprop="price" content="49.90"><meta itemprop="priceCurrency" content="EUR"></div>
      <button>Acheter</button></section>`)).toEqual({ price: '49.90 EUR', product: 'Casque test' });
  });
  test('refuses controls sharing an undifferentiated multi-offer block', () => {
    const html = `<section>${ld(product)}<div><p>49,90 €</p><button>Acheter</button></div><div><p>9 €</p><button>Acheter</button></div></section>`;
    expect(capture(html, 1)).toEqual({});
    expect(extractMeasures(parse(html))).toEqual({});
  });
  test('does not attribute one item crossed price or stock to the basket total', () => {
    expect(capture(`<section><ul><li>49 € <del>79 €</del><p>Plus que 3 articles en stock</p></li><li>9 €</li></ul>
      <p>Total : 58 €</p><button>Commander</button></section>`)).toEqual({ price: '58 EUR' });
  });
  test.each(['Retour gratuit sauf produits soldés', 'Livraison gratuite dès 50 €'])('does not shorten qualified promises: %s', line => {
    expect(capture(`<section><p>49 €</p><p>${line}</p><button>Commander</button></section>`)).toEqual({ price: '49 EUR', [line.startsWith('Retour') ? 'returns' : 'shippingOffer']: line });
  });
  test('CSS can make hidden attributes visible again, so the password still blocks', () => {
    document.head.innerHTML = '<style>[hidden] { display: block; }</style>';
    document.body.innerHTML = '<section><p>49 €</p><button>Commander</button></section><div hidden><input type="password"></div>';
    expect(extractMeasures(document)).toEqual({});
    document.head.innerHTML = ''; document.body.innerHTML = '';
  });
  test('a visible child overriding hidden visibility still blocks', () => {
    expect(capture('<section><p>49 €</p><button>Commander</button></section><div style="visibility:hidden"><input type="password" style="visibility:visible"></div>')).toEqual({});
  });
});

test('navigation links do not trigger computed-style inspection', () => {
  document.body.innerHTML = '<nav>' + '<a href="/p">Découvrir les produits</a>'.repeat(500) + '</nav>';
  const styles = jest.spyOn(window, 'getComputedStyle');
  expect(extractMeasures(document)).toEqual({});
  expect(styles).not.toHaveBeenCalled();
  document.body.innerHTML = '';
});

test('ignores editable descendants before reading their text or metadata', () => {
  const root = parse('<section><p>49 €</p><button>Commander</button></section><div contenteditable><h2>Texte saisi</h2><button>Acheter</button><script type="application/ld+json">{}</script></div>');
  for (const element of root.querySelectorAll('[contenteditable] *')) {
    Object.defineProperty(element, 'textContent', { get: () => { throw new Error('Editable text read'); } });
    Object.defineProperty(element, 'childNodes', { get: () => { throw new Error('Editable nodes read'); } });
  }
  expect(extractMeasures(root)).toEqual({ price: '49 EUR' });
});

test.each(['<p>49,90 €</p><p>59 €</p>', '<p>Prix : -49 €</p>', '<p>99 €</p>'])('rejects conflicting visible prices even with valid metadata: %s', visible => {
  const root = parse(`<section>${ld(product)}${visible}<button>Commander</button></section>`);
  expect(extractMeasures(root, root.querySelector('button')!)).toEqual({});
});


describe('head metadata binding and identified replay', () => {
  const page = (body: string, value: unknown = product) => new DOMParser().parseFromString(`<html><head>${ld(value)}</head><body>${body}</body></html>`, 'text/html');
  const primary = (action = '<button>Ajouter au panier</button>', price = '<p>49,90 €</p>') => `<section><h1>Casque test</h1>${price}${action}</section>`;
  const recommendation = '<article><h2>Câble</h2><p>9 €</p><button>Acheter</button></article>';
  const replay = extractMeasuresForReplay;
  test('binds a unique visible H1 and a head Product/Offer with corroborated price', () => {
    const root = page(primary());
    expect(extractMeasures(root, root.querySelector('button')!)).toMatchObject({ product: 'Casque test', price: '49.90 EUR' });
  });
  test('head + two contexts: captures and replays only the identified product', () => {
    const root = page(primary() + recommendation);
    const original = extractMeasures(root, root.querySelector('button')!);
    expect(original).toMatchObject({ product: 'Casque test', price: '49.90 EUR' });
    const changed = page(primary(undefined, '<p>59,90 €</p>') + recommendation, { ...product, offers: { ...offer, price: '59.90' } });
    expect(replay(changed, original)).toMatchObject({ product: 'Casque test', price: '59.90 EUR' });
    expect(extractMeasures(root, root.querySelectorAll('button')[1]!)).toEqual({ price: '9 EUR' });
    expect(extractMeasures(root)).toEqual({});
  });
  test.each([
    '<form><label>Quantité<input type="number" value="2"></label><button>Ajouter au panier</button></form>',
    '<div class="actions"><button>Ajouter au panier</button></div>',
  ])('expands primary action container safely: %s', action => {
    const root = page(primary(action) + recommendation);
    expect(extractMeasures(root, root.querySelector('button')!)).toMatchObject({ product: 'Casque test', price: '49.90 EUR' });
  });
  test('supports a div product container around H1, price and action wrapper', () => {
    const root = page('<main><div><h1>Casque test</h1><p>49,90 €</p><div class="actions"><button>Acheter</button></div></div>' + recommendation + '</main>');
    expect(extractMeasures(root, root.querySelector('button')!)).toMatchObject({ product: 'Casque test', price: '49.90 EUR' });
  });
  test('does not expand a recommendation form to the primary product', () => {
    const root = page('<main>' + primary() + '<article><form><label>Quantité<input></label><p>9 €</p><button>Acheter</button></form></article></main>');
    expect(extractMeasures(root, root.querySelectorAll('button')[1]!)).toEqual({ price: '9 EUR' });
  });
  test('rejects a head/visible price disagreement', () => {
    const root = page(primary(undefined, '<p>59,90 €</p>'));
    expect(extractMeasures(root, root.querySelector('button')!)).toEqual({});
  });
  test('does not borrow a head product for a different or duplicate H1', () => {
    const root = page('<section><h1>Câble</h1><p>49,90 €</p><button>Acheter</button></section>');
    expect(extractMeasures(root, root.querySelector('button')!)).not.toHaveProperty('product');
    const duplicate = page(primary() + primary());
    expect(replay(duplicate, { product: 'Casque test', price: '49.90 EUR' })).toEqual({});
  });
  test('does not associate a detached Offer with an unrelated Product', () => {
    const root = page(primary(), [{ '@type': 'Product', name: 'Casque test' }, offer]);
    expect(extractMeasures(root, root.querySelector('button')!)).not.toHaveProperty('product');
  });
  test('keeps anonymous cart replay and partial-name matches unknown', () => {
    const root = page(primary() + recommendation);
    expect(replay(root, { price: '49.90 EUR' })).toEqual({});
    expect(replay(root, { product: 'Casque', price: '49.90 EUR' })).toEqual({});
  });
  test('refuses two separately corroborated blocks carrying the original name', () => {
    const root = page(primary() + `<article>${ld(product)}<p>49,90 €</p><button>Acheter</button></article>`);
    expect(replay(root, { product: 'Casque test', price: '49.90 EUR' })).toEqual({});
  });
  test.each(['<p>Prix TTC : 49,90 €</p>', '<p>49,90 € TTC</p>', '<p><span>49</span><sup>,90</sup><span>€</span></p>'])('recognizes simple TTC/split prices: %s', price => {
    const root = page(primary(undefined, price));
    expect(extractMeasures(root, root.querySelector('button')!)).toMatchObject({ product: 'Casque test', price: '49.90 EUR' });
  });
  test.each(['<p><span>49,90 €</span><span>59,90 €</span></p>', '<p>49,90 €</p><p>59,90 €</p>'])('never approximates competing prices: %s', price => {
    const root = page(primary(undefined, price));
    expect(extractMeasures(root, root.querySelector('button')!)).toEqual({});
  });
  test('replay with an external stylesheet stays inert and rejects a password of unknown visibility', () => {
    const root = page(primary());
    root.head.insertAdjacentHTML('beforeend', '<link rel="stylesheet" href="https://external.invalid/style.css">');
    root.body.insertAdjacentHTML('beforeend', '<div class="hidden-login"><input type="password"></div>');
    expect(replay(root, { product: 'Casque test', price: '49.90 EUR' })).toEqual({});
  });
});

describe('identified replay without controls', () => {
  test('keeps a unique matching JSON-LD product and offer when no button is served', () => {
    expect(extractMeasuresForReplay(parse(ld(product)), { product: 'Casque test', price: '39 EUR' }))
      .toEqual({ product: 'Casque test', price: '49.90 EUR', stock: 'InStock' });
  });
  test('rejects missing, different, or multiple identities without controls', () => {
    expect(extractMeasuresForReplay(parse(ld(product)), { price: '39 EUR' })).toEqual({});
    expect(extractMeasuresForReplay(parse(ld(product)), { product: 'Autre produit' })).toEqual({});
    expect(extractMeasuresForReplay(parse(ld([product, product])), { product: 'Casque test' })).toEqual({});
  });
  test('binds a body Product identity without treating an untaxed price specification as the visible price', () => {
    const named = { ...product, offers: { '@type': 'Offer', priceSpecification: { '@type': 'UnitPriceSpecification', price: '40', priceCurrency: 'EUR', valueAddedTaxIncluded: false } } };
    const root = new DOMParser().parseFromString(`<head>${ld({ '@type': 'WebPage', name: 'Fiche inventée' })}</head><body>
      <div><h1>Casque test</h1><p>49,90 € TTC</p><form><label>Quantité<input value="2"></label><button>Ajouter au panier</button></form></div>
      <article><p>9 €</p><button>Acheter</button></article>${ld(named)}</body>`, 'text/html');
    expect(extractMeasures(root, root.querySelector('button')!)).toEqual({ product: 'Casque test', price: '49.90 EUR' });
    expect(extractMeasuresForReplay(root, { product: 'Casque test', price: '39 EUR' })).toEqual({ product: 'Casque test', price: '49.90 EUR' });
  });
});

describe('rendered versus inert price visibility', () => {
  const body = '<div><h1>Lampe Atelier</h1><p><span class="old-price">0,00 €</span><span>18,90 € TTC</span></p><form><label>Quantité<input value="1"></label><button>Ajouter au panier</button></form></div><article><p>9 €</p><button>Acheter</button></article>';
  const metadata = ld({ ...product, name: 'Lampe Atelier', offers: { ...offer, price: '18.9' } });
  test('reads 18.90 from the rendered primary wrapper when CSS actually hides the other price', () => {
    document.head.innerHTML = metadata + '<style>.old-price {display:none}</style>';
    document.body.innerHTML = body;
    try {
      expect(extractMeasures(document, document.querySelector('button')!)).toMatchObject({ product: 'Lampe Atelier', price: '18.90 EUR' });
    } finally { document.head.innerHTML = ''; document.body.innerHTML = ''; }
  });
  test('does not infer an external stylesheet rule from a class name during replay', () => {
    const root = new DOMParser().parseFromString(`<head>${metadata}<link rel="stylesheet" href="https://external.invalid/style.css"></head><body>${body}</body>`, 'text/html');
    expect(extractMeasuresForReplay(root, { product: 'Lampe Atelier', price: '18.90 EUR' })).toEqual({});
  });
});

describe('complete delivery and return statements (synthetic DOMs)', () => {
  const page = (body: string, outside = '') => `<html><head>${ld(product)}</head><body>${outside}<section><h1>Casque test</h1><p>49,90 €</p>${body}<button>Ajouter au panier</button></section></body></html>`;
  const capture = (html: string) => {
    const root = new DOMParser().parseFromString(html, 'text/html');
    return extractMeasures(root, root.querySelector('button')!);
  };
  test.each([
    'Livraison offerte dès 60 € en France métropolitaine',
    'Livraison offerte en France dès 40 € avec Mondial Relay.',
    'Frais de port offerts à partir de 79€ d’achat (hors pros et commandes spécifiques réalisées sur-mesure hors du eshop).',
    'Livraison gratuite dès 50 € sauf produits volumineux',
  ])('keeps the complete shipping statement: %s', shippingOffer => {
    const html = page(`<p>${shippingOffer}</p>`);
    expect(capture(html)).toMatchObject({ price: '49.90 EUR', shippingOffer });
    expect(capture(html)).not.toHaveProperty('fees');
    expect(extractMeasuresForReplay(new DOMParser().parseFromString(html, 'text/html'), capture(html))).toEqual(capture(html));
  });
  test('keeps link text, nested blocks and line-break qualifications together', () => {
    expect(capture(page('<div><p>Livraison gratuite</p><p>dès <b>60 €</b></p><p>en <a href="/conditions">France métropolitaine</a> sauf îles</p></div>')))
      .toMatchObject({ shippingOffer: 'Livraison gratuite dès 60 € en France métropolitaine sauf îles' });
    const result = capture(page('<p>Livraison offerte<br>dès 60 €<br>en France métropolitaine</p>'));
    expect(result).toHaveProperty('shippingOffer', 'Livraison offerte dès 60 € en France métropolitaine');
    expect(result).not.toHaveProperty('fees');
  });
  test('reads a unique explicit shop reassurance strip without borrowing product data', () => {
    const html = page('', '<div class="reassurance"><ul><li><a href="/conditions"><img alt="icon"><p></p><span>Satisfait ou remboursé</span></a></li><li><a href="/conditions"><span>Livraison en 48h</span></a></li></ul></div>');
    expect(capture(html)).toMatchObject({ deliveryTime: 'Livraison en 48h', returns: 'Satisfait ou remboursé', price: '49.90 EUR' });
    expect(extractMeasuresForReplay(new DOMParser().parseFromString(html, 'text/html'), capture(html))).toEqual(capture(html));
  });
  test('preserves return exceptions and does not duplicate legacy terms', () => {
    expect(capture(page('<p>Retour gratuit pendant 30 jours</p>'))).toMatchObject({ terms: 'Retour gratuit pendant 30 jours' });
    expect(capture(page('<p>Retour gratuit pendant 30 jours</p>'))).not.toHaveProperty('returns');
    expect(capture(page('<p>Retour gratuit pendant 30 jours sauf produits soldés</p>'))).toHaveProperty('returns', 'Retour gratuit pendant 30 jours sauf produits soldés');
    expect(capture(page('<div><p>Retour gratuit</p><p>sauf produits soldés</p></div>'))).not.toHaveProperty('terms');
    expect(capture(page('<p>Satisfait ou remboursé sous 30 jours hors frais de retour</p>'))).toHaveProperty('returns', 'Satisfait ou remboursé sous 30 jours hors frais de retour');
  });
  test('reads a labelled stock status as stock, without changing its value convention', () => {
    expect(capture(page('<p><span>Disponibilité :</span> <span>En stock</span></p>'))).toHaveProperty('stock', 'En stock');
  });
  test.each([
    '<div><p>Livraison en 48h</p><p>Satisfait ou remboursé</p></div>',
    '<article><p>Livraison en 48h</p><p>Satisfait ou remboursé</p></article>',
    '<footer><div><p>Théière</p><p>Livraison offerte dès 30 €</p></div></footer>',
    '<footer><article><p>Livraison en 48h</p><p>Satisfait ou remboursé</p></article></footer>',
    '<header><p>Livraison en 48h pour le vendeur voisin</p></header>',
    '<footer><div><h3>Vendeur partenaire</h3><div><p>Livraison en 48h</p><p>Satisfait ou remboursé</p></div></div></footer>',
  ])('does not attribute an unproven global statement: %s', outside => {
    const result = capture(page('', outside));
    expect(result).not.toHaveProperty('shippingOffer');
    expect(result).not.toHaveProperty('deliveryTime');
    expect(result).not.toHaveProperty('returns');
  });
  test('omits competing policies, including local/global disagreement and differing qualifiers', () => {
    for (const [body, outside] of [
      ['<p>Livraison en 48h</p><p>Livraison en 72h</p>', ''],
      ['<p>Livraison offerte dès 40 € en Mondial Relay</p>', '<footer><p>Livraison offerte en France dès 40 € avec Mondial Relay.</p></footer>'],
      ['<p>Satisfait ou remboursé</p>', '<footer><p>Satisfait ou remboursé sauf articles soldés</p></footer>'],
    ]) {
      const result = capture(page(body, outside));
      for (const key of ['shippingOffer', 'deliveryTime', 'returns']) expect(result).not.toHaveProperty(key);
      expect(result.price).toBe('49.90 EUR');
    }
  });
  test.each([
    '<p>Livraison gratuite*</p><p>* uniquement en retrait magasin</p>',
    '<p>Livraison offerte dès 60 € — voir conditions</p>',
    '<p>Livraison offerte dès 60 € ' + 'qualification '.repeat(60) + '</p>',
    '<div contenteditable><p>Livraison offerte dès 60 €</p></div>',
    '<p hidden>Livraison offerte dès 60 €</p>',
  ])('does not salvage an incomplete or ineligible promise: %s', body => {
    const result = capture(page(body));
    expect(result).not.toHaveProperty('shippingOffer');
    expect(result).not.toHaveProperty('fees');
  });
  test('does not turn thresholds, refund amounts or paid delivery into product prices', () => {
    const result = capture(page('<p>Livraison offerte dès 60 € sinon 5 €</p><p>Remboursement de 20 € hors frais de retour de 5 €</p>'));
    expect(result).toMatchObject({ price: '49.90 EUR', shippingOffer: 'Livraison offerte dès 60 € sinon 5 €', returns: 'Remboursement de 20 € hors frais de retour de 5 €' });
    expect(result).not.toHaveProperty('fees');
  });
  test.each([
    'Livraison offerte à Madame Dupont pour son anniversaire',
    'Satisfait ou remboursé, message libre',
    'Livraison pas offerte dès 60 €',
    'Livraison offerte dès 40 € dès 60 €',
    'Livraison offerte dès 40 € en France en Europe',
    'Livraison offerte dès 40 € en Mondial Relay avec Colissimo',
    'Livraison offerte dès 60 € pour Madame Dupont',
    'Livraison en 48h pour mon anniversaire',
    'Livraison prévue le 14 décembre chez Madame Dupont',
    'Retour gratuit pendant 30 jours sauf exceptions',
    'Livraison offerte dès 60 € sauf les clients indésirables',
  ])('omits unsupported prose rather than storing it: %s', text => {
    const result = capture(page(`<p>${text}</p>`));
    expect(result).toEqual({ price: '49.90 EUR', product: 'Casque test', stock: 'InStock' });
  });
  test.each([
    '<div><p>Livraison offerte dès 60 €</p><p>Madame Dupont fête son anniversaire</p></div>',
    '<p>Livraison offerte dès 60 €</p><p>Uniquement pour Madame Dupont</p>',
    '<div><p>Satisfait ou remboursé</p><p>Message libre</p></div>',
  ])('an unknown adjacent qualification cancels the statement: %s', body => {
    const result = capture(page(body));
    expect(result).not.toHaveProperty('shippingOffer');
    expect(result).not.toHaveProperty('returns');
  });
  test('never invents a variant identity to make policy replay possible', () => {
    const root = new DOMParser().parseFromString(page('<p>Livraison en 48h</p>').replace('Casque test</h1>', 'Casque test bleu</h1>'), 'text/html');
    const result = extractMeasures(root, root.querySelector('button')!);
    expect(result).not.toHaveProperty('product');
    expect(extractMeasuresForReplay(root, result)).toEqual({});
  });
  test('live CSS hides policies while inert HTML cannot infer external rules', () => {
    const html = page('<p class="old-policy">Livraison en 72h</p><p>Livraison en 48h</p>');
    expect(capture(html)).not.toHaveProperty('deliveryTime');
    const inert = new DOMParser().parseFromString(html, 'text/html');
    document.head.innerHTML = inert.head.innerHTML + '<style>.old-policy { display:none }</style>';
    document.body.innerHTML = inert.body.innerHTML;
    try {
      const result = extractMeasures(document, document.querySelector('button')!);
      expect(result).toHaveProperty('deliveryTime', 'Livraison en 48h');
      expect(extractMeasuresForReplay(document, result)).toEqual(result);
    } finally { document.head.innerHTML = ''; document.body.innerHTML = ''; }
  });
});

describe('space-delimited typographic separators in a unique product identity', () => {
  const page = (heading: string, name: string, offers: unknown = offer) => new DOMParser().parseFromString(
    `<head>${ld({ ...product, name, offers })}</head><body><section><h1>${heading}</h1><p>49,90 €</p><button>Ajouter au panier</button></section></body>`, 'text/html');
  test.each(['Mug – H2o', 'Mug — H2o', 'Mug - H2o'])('binds %s and preserves the original metadata spelling', heading => {
    const root = page(heading, 'Mug - H2o');
    const captured = extractMeasures(root, root.querySelector('button')!);
    expect(captured).toMatchObject({ price: '49.90 EUR', product: 'Mug - H2o' });
    expect(extractMeasuresForReplay(page('Mug — H2o', 'Mug – H2o'), captured)).toEqual(captured);
  });
  test.each([
    ['Mug - Bleu', 'Mug – Rouge'], ['Mug - 250 ml', 'Mug – 350 ml'],
    ['Mug - H2o', 'Mug – H20'], ['SKU-123', 'SKU–123'], ['SKU - 123', 'SKU – 124'],
    ['Mug- H2o', 'Mug – H2o'], ['Mug -H2o', 'Mug – H2o'], ['MUG - H2O', 'Mug – H2o'],
  ])('does not equate distinct variants %s / %s', (heading, name) => {
    const root = page(heading, name);
    expect(extractMeasures(root, root.querySelector('button')!)).not.toHaveProperty('product');
    expect(extractMeasuresForReplay(root, { product: heading, price: '49.90 EUR' })).toEqual({});
  });
  test('does not lift multiple offers or products through typography equivalence', () => {
    const root = page('Mug – H2o', 'Mug - H2o', [offer, { ...offer, sku: 'other' }]);
    expect(extractMeasures(root, root.querySelector('button')!)).not.toHaveProperty('product');
    expect(extractMeasuresForReplay(root, { product: 'Mug - H2o', price: '49.90 EUR' })).toEqual({});
    root.head.innerHTML = ld([{ ...product, name: 'Mug - H2o' }, { ...product, name: 'Mug – H2o' }]);
    expect(extractMeasures(root, root.querySelector('button')!)).not.toHaveProperty('product');
  });
});

describe('replay of global conditions when the product price is ambiguous', () => {
  const strip = '<div class="reassurance"><ul><li>Satisfait ou remboursé</li><li>Livraison en 48h</li></ul></div>';
  const page = (outside = strip, h1 = 'Casque test', metadata: unknown = product) => new DOMParser().parseFromString(
    `<head>${ld(metadata)}</head><body><section><h1>${h1}</h1><p><span>0 €</span><span>49,90 € TTC</span></p><button>Ajouter au panier</button></section>${outside}</body>`, 'text/html');
  const original = { product: 'Casque test', price: '49.90 EUR' };
  test('returns only the identity and explicit shop conditions, never the ambiguous price or stock', () => {
    const root = page();
    expect(extractMeasures(root, root.querySelector('button')!)).toEqual({});
    expect(extractMeasuresForReplay(root, original)).toEqual({ product: 'Casque test', deliveryTime: 'Livraison en 48h', returns: 'Satisfait ou remboursé' });
  });
  test.each([
    ['', 'Casque test', product],
    [strip, 'Casque test bleu', product],
    [strip, 'Casque test', [product, product]],
    [strip, 'Casque test', { ...product, offers: [offer, offer] }],
    [strip, 'Casque test', { ...product, offers: { ...offer, price: '99' } }],
    ['<header><div><h3>Autre vendeur</h3><p>Livraison en 48h</p></div></header>', 'Casque test', product],
    [strip + '<footer><p>Livraison en 72h</p></footer>', 'Casque test', product],
    [strip + '<input type="password">', 'Casque test', product],
    ['<footer><p>Livraison en 48h<span hidden> sauf produits soldés</span></p></footer>', 'Casque test', product],
  ])('does not salvage an unproven partial replay: %#', (outside, h1, metadata) => {
    expect(extractMeasuresForReplay(page(outside as string, h1 as string, metadata), original)).toEqual({});
  });
  test('CSS hiding a qualification cannot create a partial replay', () => {
    const root = page('<footer><p>Livraison en 48h<span class="qualification"> sauf produits soldés</span></p></footer>');
    document.head.innerHTML = root.head.innerHTML + '<style>.qualification {display:none}</style>';
    document.body.innerHTML = root.body.innerHTML;
    try { expect(extractMeasuresForReplay(document, original)).toEqual({}); }
    finally { document.head.innerHTML = ''; document.body.innerHTML = ''; }
  });
});

describe('review regression: policy wrappers never swallow existing measures', () => {
  const capture = (body: string) => {
    const root = parse(`<section><h1>Casque</h1>${body}<button>Commander</button></section>`);
    return extractMeasures(root, root.querySelector('button')!);
  };
  test('keeps charged delivery after a delivery-time line', () => {
    expect(capture('<p>49,90 €</p><div><p>Livraison en 48h</p><p>Frais de livraison : 4,90 €</p></div>'))
      .toMatchObject({ price: '49.90 EUR', fees: 'Frais de livraison : 4.90 EUR' });
  });
  test('keeps cancellation terms after a delivery-time line', () => {
    expect(capture('<p>49,90 €</p><div><p>Livraison en 48h</p><p>Annulation gratuite sous 14 jours</p></div>'))
      .toMatchObject({ price: '49.90 EUR', terms: 'Annulation gratuite sous 14 jours' });
  });
  test('keeps the crossed price and price after an unsupported shipping badge', () => {
    expect(capture('<div><p>Livraison offerte</p><del>79,90 €</del><p>49,90 €</p></div>'))
      .toEqual({ price: '49.90 EUR', crossedPrice: '79.90 EUR' });
  });
  test('a policy wrapper does not hide a competing product price', () => {
    expect(capture('<p>49,90 €</p><div><p>Livraison en 48h</p><p>Version Pro</p><p>99,90 €</p></div>')).toEqual({});
  });
  test('keeps an existing timer without salvaging a truncated policy', () => {
    expect(capture('<p>49,90 €</p><div><p>Livraison en 48h</p><p>Offre valable encore 09:59</p></div>'))
      .toEqual({ price: '49.90 EUR', timer: '09:59' });
  });
});

describe('removable closed external login panel exception', () => {
  const page = (panel: string, inside = false) => parse(`<section><h1>Casque</h1><p>49 €</p>${inside ? panel : ''}<button>Commander</button></section>${inside ? '' : panel}`);
  const panel = '<div inert aria-hidden="true" style="opacity:0;pointer-events:none"><h2>Connexion</h2><input type="password" disabled></div>';
  test('allows only an explicitly closed inert external panel with disabled password', () => {
    const root = page(panel);
    expect(isSensitiveDocument(root)).toBe(false);
    expect(extractMeasures(root)).toEqual({ price: '49 EUR' });
  });
  test.each(['hidden', 'style="display:none"', 'style="visibility:hidden"'])('always excludes passwords inside the offer even %s', attrs => {
    expect(extractMeasures(page(`<div ${attrs}><input type="password"></div>`, true))).toEqual({});
  });
  test('does not exempt a closed inert panel inside the offer', () => expect(extractMeasures(page(panel, true))).toEqual({}));
  test.each([
    panel.replace(' disabled', ''), panel.replace(' inert', ''), panel.replace(' aria-hidden="true"', ''),
    panel.replace('opacity:0', 'opacity:1'), panel.replace(' disabled', ' tabindex="-1" autocomplete="off"'),
  ])('stays cautious when any proof is absent: %#', html => expect(extractMeasures(page(html))).toEqual({}));
  test('reads neither field values nor default values', () => {
    const root = page(panel);
    const field = root.querySelector('input')!;
    for (const key of ['value', 'defaultValue']) Object.defineProperty(field, key, { get: () => { throw new Error('Field read forbidden'); } });
    expect(extractMeasures(root)).toEqual({ price: '49 EUR' });
  });
});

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
