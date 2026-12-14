import { webcrypto, createHash } from 'crypto';
import { Ledger, compareMeasures, MAX_RECORDS, STORAGE_KEY } from './ledger';

const url = 'https://shop.example/product/a';
const measures = { product: 'SKU-A', price: '49 EUR', timer: '09:59' };
let now: number;
let data: Record<string, unknown>;
let storage: { get: jest.Mock; set: jest.Mock };
let ledger: Ledger;
beforeEach(() => {
  Object.defineProperty(globalThis, 'crypto', { value: webcrypto, configurable: true });
  now = Date.parse('2026-12-14T10:00:00Z');
  data = {};
  storage = {
    get: jest.fn(async () => JSON.parse(JSON.stringify(data))),
    set: jest.fn(async (value) => { data = JSON.parse(JSON.stringify(value)); }),
  };
  ledger = new Ledger(storage, () => now);
});

test('serializes concurrent captures, timestamps and hashes canonical URL plus measures', async () => {
  const rows = await Promise.all(Array.from({ length: 12 }, () => ledger.capture(url, measures)));
  expect(new Set(rows.map(r => r.id)).size).toBe(12);
  expect(await ledger.list()).toHaveLength(12);
  const row = rows[0]!;
  expect(row.original.at).toBe('2026-12-14T10:00:00.000Z');
  const canonical = JSON.stringify({ url, at: row.original.at, measures: { price: '49 EUR', timer: '09:59', product: 'SKU-A' } });
  expect(row.original.hash).toBe(createHash('sha256').update(canonical).digest('hex'));
  expect(JSON.stringify(data)).not.toContain('html');
});

test('one persisted fetch reservation survives concurrency and worker restart', async () => {
  const row = await ledger.capture(url, measures);
  const results = await Promise.allSettled([ledger.beginFetch(row.id), ledger.beginFetch(row.id)]);
  expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1);
  ledger = new Ledger(storage, () => now);
  await expect(ledger.beginFetch(row.id)).rejects.toThrow();
  expect((await ledger.list())[0]?.check?.status).toBe('unknown');
  await expect(ledger.check(row.id, measures)).rejects.toThrow();
});

test('failed fetch remains unknown; empty parsing is unknown and cannot be overwritten', async () => {
  const row = await ledger.capture(url, measures);
  await ledger.beginFetch(row.id);
  await ledger.failFetch(row.id, 'Réponse inaccessible.');
  await expect(ledger.check(row.id, measures)).rejects.toThrow();
  expect((await ledger.list())[0]?.check).toMatchObject({ status: 'unknown', reason: 'Réponse inaccessible.' });
  const other = await ledger.capture(url, measures);
  await ledger.beginFetch(other.id);
  await ledger.finishFetch(other.id);
  await ledger.check(other.id, {});
  await expect(ledger.check(other.id, measures)).rejects.toThrow();
  expect((await ledger.list()).find(r => r.id === other.id)?.check?.status).toBe('unknown');
});

test('clock for comparison is fetch completion, not the later popup parse', async () => {
  const row = await ledger.capture(url, measures);
  now += 60_000;
  await ledger.beginFetch(row.id);
  await ledger.finishFetch(row.id);
  now += 3_600_000;
  const result = await ledger.check(row.id, { ...measures, timer: '08:59' });
  expect(result.check?.status).toBe('same');
  expect(result.check?.at).toBe('2026-12-14T10:01:00.000Z');
});

test('compares timer elapsed time, not raw strings; missing data and product mismatch are unknown', () => {
  expect(compareMeasures(measures, { ...measures, timer: '08:59' }, 60_000).status).toBe('same');
  expect(compareMeasures(measures, measures, 60_000).status).toBe('unknown');
  expect(compareMeasures(measures, { product: 'SKU-A' }, 60_000).status).toBe('unknown');
  expect(compareMeasures(measures, { ...measures, product: 'SKU-B', price: '99 EUR' }, 60_000).status).toBe('unknown');
  expect(compareMeasures({ price: '49 EUR' }, { price: '99 EUR' }, 0).status).toBe('unknown');
  expect(compareMeasures({ product: 'A', timer: '09:59' }, { product: 'A', timer: '09:58' }, 0).status).toBe('same');
  expect(compareMeasures({ product: 'A', price: '49,00 €' }, { product: 'A', price: '49.00 EUR' }, 0).status).toBe('same');
});

test('changed is not unkept: only established adverse price, fee or cancellation differences count', () => {
  const compare = (a: any, b: any) => compareMeasures({ product: 'A', ...a }, { product: 'A', ...b }, 60_000);
  expect(compare({ price: '49 EUR' }, { price: '39 EUR' })).toMatchObject({ status: 'changed', unkept: false });
  expect(compare({ stock: '3 places' }, { stock: '2 places' })).toMatchObject({ status: 'changed', unkept: false });
  expect(compare({ crossedPrice: '49 EUR' }, { crossedPrice: '79 EUR' })).toMatchObject({ status: 'changed', unkept: false });
  expect(compare({ price: '49 EUR' }, { price: '59 EUR' })).toMatchObject({ status: 'changed', unkept: true });
  expect(compare({ price: '49 EUR' }, { price: '59 USD' })).toMatchObject({ status: 'unknown', unkept: false });
  expect(compare({ fees: 'Livraison gratuite' }, { fees: 'Frais de livraison : 4.90 EUR' })).toMatchObject({ status: 'changed', unkept: true });
  expect(compare({ terms: 'Annulation gratuite' }, { terms: 'Annulation non remboursable' })).toMatchObject({ status: 'changed', unkept: true });
  expect(compare({ terms: 'Annulation payante' }, { terms: 'Annulation gratuite' })).toMatchObject({ status: 'changed', unkept: false });
  expect(compare({ timer: '09:59' }, { timer: '09:59' })).toMatchObject({ status: 'unknown', unkept: false });
  expect(compare({ timer: '09:59', price: '49 EUR' }, { timer: '09:59', price: '39 EUR' })).toMatchObject({ status: 'changed', unkept: false });
});

test('compares extracted shipping fee labels and free shipping factually in French', () => {
  expect(compareMeasures({ product: 'A', fees: 'Livraison gratuite' }, { product: 'A', fees: 'Frais de livraison : 4.90 EUR' }, 0))
    .toMatchObject({ status: 'changed', reason: expect.stringContaining('Frais') });
  expect(compareMeasures({ product: 'A', fees: 'Livraison gratuite' }, { product: 'A', fees: 'Livraison : 4.90 EUR' }, 0)).toMatchObject({ status: 'changed', unkept: true });
  expect(compareMeasures({ product: 'A', fees: 'Livraison gratuite' }, { product: 'A', fees: 'Frais de retour : 4.90 EUR' }, 0).status).toBe('unknown');
  expect(compareMeasures({ product: 'A', fees: 'Frais de livraison : 0 EUR' }, { product: 'A', fees: 'Frais de livraison : 4.90 EUR' }, 0).status).toBe('changed');
  expect(compareMeasures({ product: 'A', fees: 'Frais de livraison : 4.90 EUR' }, { product: 'A', fees: 'Frais de livraison : 4,90 EUR' }, 0).status).toBe('same');
  expect(compareMeasures({ product: 'A', fees: 'Sans frais' }, { product: 'A', fees: 'Frais de service : 4.90 EUR' }, 0).status).toBe('changed');
  expect(compareMeasures({ product: 'A', fees: 'Frais de livraison : 2 EUR' }, { product: 'A', fees: 'Frais de service : 4.90 EUR' }, 0).status).toBe('unknown');
});

test('slow response does not turn a natural countdown into an alleged reset', async () => {
  const row = await ledger.capture(url, measures);
  now += 60_000;
  await ledger.beginFetch(row.id);
  now += 10_000;
  await ledger.finishFetch(row.id);
  const result = await ledger.check(row.id, { ...measures, timer: '08:59' });
  expect(result.check?.status).toBe('same');
  expect(result).not.toHaveProperty('attemptStartedAt');
});

test('30 day lowest observed price excludes another product, old observations and other currency', async () => {
  await ledger.capture(url, { product: 'SKU-A', price: '1 EUR' });
  now += 31 * 86400_000;
  await ledger.capture(url, { product: 'SKU-B', price: '2 EUR' });
  await ledger.capture(url, { product: 'SKU-A', price: '3 USD' });
  await ledger.capture(url, { product: 'SKU-A', price: '39 EUR' });
  now += 1000;
  const row = await ledger.capture(url, { product: 'SKU-A', price: '49 EUR', crossedPrice: '79 EUR' });
  expect(row.priceHistory).toMatchObject({ lowest: '39 EUR', samples: 1, days: 30 });
  expect(row.check).toBeUndefined();
});

test('a different product returned by a check never enters the original product price history', async () => {
  const first = await ledger.capture(url, { product: 'SKU-A', price: '39 EUR' });
  await ledger.beginFetch(first.id);
  await ledger.finishFetch(first.id);
  await ledger.check(first.id, { product: 'SKU-B', price: '1 EUR' });
  now += 1000;
  const next = await ledger.capture(url, { product: 'SKU-A', price: '49 EUR', crossedPrice: '79 EUR' });
  expect(next.priceHistory).toMatchObject({ lowest: '39 EUR', samples: 1 });
});

test('bounds storage, validates payloads, and clear removes only its own namespace', async () => {
  await expect(ledger.capture(url, { price: 'x'.repeat(3000) })).rejects.toThrow();
  await expect(ledger.capture(url, { unknown: 'value' } as any)).rejects.toThrow();
  await expect(ledger.capture(url, {})).rejects.toThrow();
  await Promise.all(Array.from({ length: MAX_RECORDS + 2 }, () => ledger.capture(url, measures)));
  expect(await ledger.list()).toHaveLength(MAX_RECORDS);
  await ledger.consent('https://shop.example');
  await ledger.clear();
  expect(await ledger.list()).toEqual([]);
  expect(await ledger.origins()).toEqual([]);
  expect(Object.keys(data)).toEqual([STORAGE_KEY]);
});

test('une livraison gratuite et des frais sans catégorie restent non comparables', () => {
  expect(compareMeasures({ product: 'A', fees: 'Livraison gratuite' }, { product: 'A', fees: 'Frais : 2.99 EUR' }, 1000))
    .toMatchObject({ status: 'unknown', unkept: false });
});

test('stores conditional shipping, delivery and refund wording without changing historic hashes', async () => {
  const conditions = { shippingOffer: 'Livraison offerte dès 60 € en France métropolitaine', deliveryTime: 'Livraison en 48h', returns: 'Satisfait ou remboursé' };
  const row = await ledger.capture(url, { product: 'A', ...conditions });
  expect(row.original.measures).toMatchObject(conditions);
  await ledger.beginFetch(row.id);
  await ledger.finishFetch(row.id, 200);
  expect((await ledger.check(row.id, { product: 'A', ...conditions })).check).toMatchObject({ status: 'same', httpStatus: 200, measures: conditions });
});

test('a higher free-shipping threshold is only comparable under the same conditions', () => {
  const compare = (a: string, b: string) => compareMeasures({ product: 'A', shippingOffer: a }, { product: 'A', shippingOffer: b }, 0);
  const a = 'Livraison offerte dès 60 € en France métropolitaine';
  expect(compare(a, a.replace('60', '70'))).toMatchObject({ status: 'changed', unkept: true });
  expect(compare(a, a.replace('60', '50'))).toMatchObject({ status: 'changed', unkept: false });
  expect(compare(a, a.replace('60 €', '60,00 €'))).toMatchObject({ status: 'same', unkept: false });
  expect(compare(a, 'Livraison offerte dès 70 € en Mondial Relay')).toMatchObject({ status: 'unknown', unkept: false });
  expect(compareMeasures({ product: 'A', shippingOffer: a }, { product: 'A', fees: 'Livraison : 4.90 EUR' }, 0)).toMatchObject({ status: 'unknown', unkept: false });
});

test('compares dated delivery wording within one mode and does not infer a delivery failure', () => {
  const compare = (a: string, b: string) => compareMeasures({ product: 'A', deliveryTime: a }, { product: 'A', deliveryTime: b }, 0);
  expect(compare('Livraison en 48h', 'Livraison en 72h')).toMatchObject({ status: 'changed', unkept: true });
  expect(compare('Livraison en 48h', 'Livraison en 48 jours')).toMatchObject({ status: 'unknown', unkept: false });
  expect(compare('Mondial Relay : Livraison en 5 à 6 jours ouvrés en France.', 'Mondial Relay : Livraison en 3 à 5 jours ouvrés en France.')).toMatchObject({ status: 'changed', unkept: false });
  expect(compareMeasures({ product: 'A', returns: 'Remboursement sous 30 jours' }, { product: 'A', returns: 'Remboursement sous 14 jours' }, 0)).toMatchObject({ status: 'changed', unkept: false });
  expect(compareMeasures({ product: 'A', returns: 'Satisfait ou remboursé' }, { product: 'A' }, 0)).toMatchObject({ status: 'unknown', unkept: false });
});

test('reading an equivalent Schema.org stock label does not create a stock discrepancy', () => {
  const compare = (a: string, b: string) => compareMeasures({ product: 'A', stock: a }, { product: 'A', stock: b }, 0);
  expect(compare('En stock', 'InStock').status).toBe('same');
  expect(compare('OutOfStock', 'Rupture de stock').status).toBe('same');
  expect(compare('Plus que 2 articles en stock', 'InStock').status).toBe('changed');
});

const shippingConflict = 'Deux mentions de port diffèrent sur leurs conditions ; aucun tarif retenu.';

test('shipping conflict is a fixed annotation, never a capture on its own or with identity only', async () => {
  for (const input of [{ shippingConflict }, { product: 'A', shippingConflict }]) {
    await expect(ledger.capture(url, input)).rejects.toThrow('Aucune mesure à retenir.');
  }
  await expect(ledger.capture(url, { price: '22 EUR', shippingConflict: 'secret remote detail' })).rejects.toThrow();
  const row = await ledger.capture(url, { price: '22 EUR', shippingConflict });
  expect(row.original.measures).toEqual({ price: '22 EUR', shippingConflict });
  await expect(new Ledger(storage).list()).resolves.toEqual([row]);
});

test('shipping ambiguity cannot establish sameness or a shipping discrepancy, but independent price changes survive', () => {
  const original = { product: 'A', price: '22 EUR', shippingConflict };
  for (const [before, after] of [
    [original, original],
    [original, { product: 'A', price: '22 EUR' }],
    [{ product: 'A', price: '22 EUR' }, original],
    [{ product: 'A', shippingConflict }, { product: 'A', shippingConflict }],
    [{ product: 'A', shippingConflict, shippingOffer: 'Livraison offerte dès 40 €' }, { product: 'A', shippingOffer: 'Livraison offerte dès 60 €' }],
  ]) expect(compareMeasures(before, after, 0)).toEqual({ status: 'unknown', unkept: false, reason: 'Les conditions de port sont ambiguës ; comparaison complète non établie.' });
  expect(compareMeasures(original, { ...original, price: '24 EUR' }, 0)).toMatchObject({ status: 'changed', unkept: true });
});

test('unknown reasons distinguish absent measures, price, identity and differing products in one factual sentence', () => {
  expect(compareMeasures({ product: 'A', price: '22 EUR' }, {}, 0).reason).toBe('Aucune mesure exploitable dans la réponse ; comparaison non établie.');
  expect(compareMeasures({ product: 'A', price: '22 EUR' }, { product: 'A' }, 0).reason).toBe('Prix absent de l’une des observations ; comparaison complète non établie.');
  expect(compareMeasures({ price: '22 EUR' }, { price: '22 EUR' }, 0).reason).toBe('Identité du produit absente de l’une des observations ; comparaison non établie.');
  expect(compareMeasures({ price: '22 EUR' }, {}, 0).reason).toBe('Identité du produit absente de l’une des observations ; comparaison non établie.');
  expect(compareMeasures({ product: 'A', price: '22 EUR' }, { product: 'B', price: '22 EUR' }, 0).reason).toBe('Les identités de produit diffèrent ; comparaison non établie.');
  const lpo = { product: 'A', price: '18.90 EUR', deliveryTime: 'Livraison en 48h' };
  expect(compareMeasures(lpo, { product: 'A', deliveryTime: 'Livraison en 48h' }, 0).reason).toContain('Prix absent');
  expect(compareMeasures(lpo, { product: 'A', deliveryTime: 'Livraison en 72h' }, 0)).toMatchObject({ status: 'changed', unkept: true });
});
