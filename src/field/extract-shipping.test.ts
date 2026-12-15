import { extractMeasures, extractMeasuresForReplay } from './extract';
const conflict = 'Deux mentions de port diffèrent sur leurs conditions ; aucun tarif retenu.';
const threshold = 'Frais de port offerts à partir de 79€ d’achat (hors pros et commandes spécifiques réalisées sur-mesure hors du eshop).';
const metadata = '<script type="application/ld+json">{"@type":"Product","name":"Mug test","offers":{"@type":"Offer","price":"14.99","priceCurrency":"EUR"}}</script>';
const parse = (body: string) => new DOMParser().parseFromString(`<head>${metadata}</head><body>${body}</body>`, 'text/html');
const capture = (body: string) => { const root = parse(body); return extractMeasures(root, root.querySelector('button')!); };
const offer = (inside: string, outside = '') => `<div class="product-info-main"><section><h1>Mug test</h1><p>14,99 €</p>${inside}<button>Ajouter au panier</button></section>${outside}</div>`;
const accordion = (state: string, condition = threshold) => `<div class="et_pb_toggle_${state}"><h5>Expédition/Livraison</h5><div class="et_pb_toggle_content"><p><b>Pour des questions logistiques, votre commande peut être livrée en plusieurs colis.</b><b><br></b><b>${condition}</b></p></div></div>`;
describe('complete visible shipping conditions and fixed ambiguity signal', () => {
  test('keeps the complete final line of an open delivery accordion, including every exception', () => {
    expect(capture(offer(accordion('open')))).toMatchObject({ price: '14.99 EUR', shippingOffer: threshold });
    expect(capture(offer(accordion('open')))).not.toHaveProperty('fees');
  });
  test('does not read a closed accordion or hidden personal prose', () => {
    expect(capture(offer(accordion('close')))).not.toHaveProperty('shippingOffer');
    expect(capture(offer(accordion('open', '<span hidden>alice@example.test</span>' + threshold)))).toHaveProperty('shippingOffer', threshold);
    expect(JSON.stringify(capture(offer(accordion('open', '<span hidden>alice@example.test</span>' + threshold))))).not.toContain('alice');
    expect(capture(offer(accordion('open', threshold + '<br>Uniquement pour Madame Dupont')))).not.toHaveProperty('shippingOffer');
    expect(capture(offer(`<p>Offre réservée aux professionnels.<br>${threshold}</p>`))).not.toHaveProperty('shippingOffer');
  });
  test('omits both Joya-like conditions and emits only the fixed signal alongside the price', () => {
    const body = offer('', '<div class="jy_product_reassurance"><ul><li><p>Livraison offerte à partir de 40 € en Mondial Relay</p></li><li><p>100% made in normandie</p></li><li><p>Paiement sécurisé</p></li></ul></div>') + '<footer><p>Livraison offerte en France dès 40 € avec Mondial Relay.</p></footer>';
    const actual = capture(body);
    expect(actual).toMatchObject({ price: '14.99 EUR', shippingConflict: conflict });
    expect(actual).not.toHaveProperty('shippingOffer');
    expect(actual).not.toHaveProperty('fees');
    expect(extractMeasuresForReplay(parse(body), actual)).toEqual(actual);
  });
  test('does not invent a conflict from hidden, personal or unknown prose', () => {
    for (const second of ['<p hidden>Livraison offerte dès 50 €</p>', '<p>Livraison offerte pour Madame Dupont</p>']) {
      expect(capture(offer('<p>Livraison offerte dès 40 €</p>' + second))).not.toHaveProperty('shippingConflict');
    }
  });
  test('never returns only an identity and conflict without a comparable measure', () => {
    const body = '<section><h1>Mug test</h1><p>Livraison offerte dès 40 €</p><p>Livraison offerte dès 50 €</p><button>Ajouter au panier</button></section>';
    const root = parse(body); root.head.innerHTML = '';
    expect(extractMeasures(root, root.querySelector('button')!)).toEqual({});
  });
  test('never interprets 1/5 as a delivery range', () => {
    expect(capture(offer('<p>Expédition 1/5 jours ouvrés selon produit.</p>'))).not.toHaveProperty('deliveryTime');
  });
});
